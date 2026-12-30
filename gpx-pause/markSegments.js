const DEG_TO_RAD = Math.PI / 180;
const EARTH_RADIUS = 6371000;

const fastDistance = (lat1, lon1, lat2, lon2) => {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD * Math.cos((lat1 + lat2) * 0.5 * DEG_TO_RAD);
  return EARTH_RADIUS * Math.sqrt(dLat * dLat + dLon * dLon);
};

const getMedian = (arr) => {
  arr.sort((a, b) => a - b);
  return arr[arr.length >> 1];
};

/**
 * Разбивает трек на чередующиеся сегменты движения и паузы.
 * @param {Array<[number, number, Date|string|number, number|undefined, number|undefined, number|undefined]>} latLonDateEleHrTempArray
 * @param {object} options
 * @returns {Array<{
 *   id: string,
 *   kind: 'segment' | 'pause',
 *   dateStart: Date,
 *   dateEnd: Date,
 *   duration: number,
 *   distance: number,
 *   points: Array<{ globalIndex: number, lat: number, lon: number, time: number, speedMps: number, elevation?: number,
heartRate?: number,
temperature?: number, }>
 * }>}
 */
function buildTrackTimeline(latLonDateEleHrTempArray = [], options = {}) {
  const {
    maxRadiusMeters = 10,
    coreRadiusMeters = 4,
    maxIdleSpeedMps = 0.6,
    minStopSeconds = 120,
    minCandidateSeconds = 30,
    mergeGapSeconds = 60,
    mergeDistanceMeters = 25,
  } = options;

  const len = latLonDateEleHrTempArray.length;
  if (len === 0) return [];

  const points = new Array(len);
  const stepDist = new Float64Array(len); // дистанция от предыдущей точки (м)
  const rawStops = [];
  let anchor = null;

  // ПРОХОД 1: Нормализация точек, расчёт дистанций/скорости и поиск кандидатов в паузы
  for (let i = 0; i < len; i++) {
    const [lat, lon, rawTime, ele, hr, temp] = latLonDateEleHrTempArray[i];
    const timeMs =
      rawTime instanceof Date
        ? rawTime.getTime()
        : typeof rawTime === "number"
          ? rawTime
          : rawTime
            ? new Date(rawTime).getTime()
            : 0;

    let dist = 0;
    let speedMps = 0;

    if (i > 0) {
      dist = fastDistance(points[i - 1].lat, points[i - 1].lon, lat, lon);
      stepDist[i] = dist;
      const dt = (timeMs - points[i - 1].time) * 0.001;
      if (dt > 0) speedMps = dist / dt;
    }

    const pt = {
      globalIndex: i,
      lat,
      lon,
      time: timeMs,
      speedMps,
      elevation: ele,
      heartRate: hr,
      temperature: temp,
    };
    points[i] = pt;

    if (!timeMs) continue;

    if (!anchor) {
      anchor = pt;
      continue;
    }

    if (fastDistance(anchor.lat, anchor.lon, lat, lon) > maxRadiusMeters) {
      const endIdx = i - 1;
      const durationSec = (points[endIdx].time - anchor.time) * 0.001;
      if (endIdx > anchor.globalIndex && durationSec >= minCandidateSeconds) {
        rawStops.push({
          startIndex: anchor.globalIndex,
          endIndex: endIdx,
          startTime: anchor.time,
          endTime: points[endIdx].time,
          lat: anchor.lat,
          lon: anchor.lon,
        });
      }
      anchor = pt;
    }
  }

  // Хвост трека
  if (anchor && anchor.globalIndex < len - 1) {
    const endIdx = len - 1;
    const durationSec = (points[endIdx].time - anchor.time) * 0.001;
    if (durationSec >= minCandidateSeconds) {
      rawStops.push({
        startIndex: anchor.globalIndex,
        endIndex: endIdx,
        startTime: anchor.time,
        endTime: points[endIdx].time,
        lat: anchor.lat,
        lon: anchor.lon,
      });
    }
  }

  // Склейка близких кандидатов
  const mergedStops = [];
  for (let i = 0; i < rawStops.length; i++) {
    const current = rawStops[i];
    const prev = mergedStops[mergedStops.length - 1];
    if (
      prev &&
      (current.startTime - prev.endTime) * 0.001 <= mergeGapSeconds &&
      fastDistance(prev.lat, prev.lon, current.lat, current.lon) <= mergeDistanceMeters
    ) {
      prev.endIndex = current.endIndex;
      prev.endTime = current.endTime;
    } else {
      mergedStops.push(current);
    }
  }

  // Подрезка границ пауз (медианный центр + скорость)
  const validPauses = [];
  for (let i = 0; i < mergedStops.length; i++) {
    const s = mergedStops[i];
    const sliceLen = s.endIndex - s.startIndex + 1;
    const lats = new Array(sliceLen);
    const lons = new Array(sliceLen);

    for (let k = 0; k < sliceLen; k++) {
      const p = points[s.startIndex + k];
      lats[k] = p.lat;
      lons[k] = p.lon;
    }

    const centerLat = getMedian(lats);
    const centerLon = getMedian(lons);

    let trimmedStart = s.startIndex;
    let trimmedEnd = s.endIndex;

    while (
      trimmedStart < trimmedEnd &&
      (fastDistance(centerLat, centerLon, points[trimmedStart].lat, points[trimmedStart].lon) > coreRadiusMeters ||
        points[trimmedStart + 1].speedMps > maxIdleSpeedMps)
    ) {
      trimmedStart++;
    }

    while (
      trimmedEnd > trimmedStart &&
      (fastDistance(centerLat, centerLon, points[trimmedEnd].lat, points[trimmedEnd].lon) > coreRadiusMeters ||
        points[trimmedEnd].speedMps > maxIdleSpeedMps)
    ) {
      trimmedEnd--;
    }

    const durationSec = (points[trimmedEnd].time - points[trimmedStart].time) * 0.001;
    if (trimmedEnd > trimmedStart && durationSec >= minStopSeconds) {
      validPauses.push({ startIndex: trimmedStart, endIndex: trimmedEnd });
    }
  }

    // ПРОХОД 2: Сборка итоговой хронологической ленты с общими граничными точками
  const result = [];
  let segmentCounter = 0;
  let pauseCounter = 0;

  const createItem = (kind, startIdx, endIdx) => {
    const count = endIdx - startIdx + 1;
    const itemPoints = new Array(count);
    let distance = 0;

    for (let k = 0; k < count; k++) {
      const idx = startIdx + k;
      itemPoints[k] = points[idx];
      if (k > 0) distance += stepDist[idx];
    }

    const startMs = points[startIdx].time;
    const endMs = points[endIdx].time;
    const id = kind === "pause" ? `pause-${++pauseCounter}` : `segment-${++segmentCounter}`;

    return {
      id,
      kind,
      dateStart: new Date(startMs),
      dateEnd: new Date(endMs),
      duration: (endMs - startMs) * 0.001,
      distance: Math.round(distance * 100) / 100,
      points: itemPoints,
    };
  };

  let cursor = 0;
  for (let i = 0; i < validPauses.length; i++) {
    const { startIndex, endIndex } = validPauses[i];

    // Сегмент до паузы тянем включительно до первой точки паузы (startIndex)
    if (cursor < startIndex) {
      result.push(createItem("segment", cursor, startIndex));
    }

    result.push(createItem("pause", startIndex, endIndex));

    // Следующий сегмент начинаем с последней точки паузы (endIndex)
    cursor = endIndex;
  }

  // Если после последней паузы трек продолжился — добавляем финальный сегмент
  if (cursor < len - 1) {
    result.push(createItem("segment", cursor, len - 1));
  }

  return result;
}
