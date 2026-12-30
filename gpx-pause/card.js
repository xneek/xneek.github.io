const CARD_FONTS = {
  display: '"Russo One", Arial, sans-serif',
  body: '"Prosto One", Arial, sans-serif',
};

const BRAND_PRIMARY = "#fe4542";
const BRAND_RGB = "254, 69, 66";

const getFont = (sizePx, family = CARD_FONTS.body, weight = "") =>
  `${weight ? weight + " " : ""}${Math.round(sizePx)}px ${family}`;

if (document.fonts?.ready) {
  document.fonts.ready.then(() => {
    if (cardModal.classList.contains("open")) renderShareCard();
  });
}

const cardModal = crEl("div", { id: "cardModal" });
const shareCanvas = crEl("canvas", { id: "shareCanvas" });
const shareCtx = shareCanvas.getContext("2d");

let cardBgImage = null;
let isCustomPhoto = false;
let cardPoints = [];
let cardCleanStats = null;
let cardDate = "";
let currentFilename = "";
let activeLeafletMap = null;

// Настройки брендирования и копирайта по умолчанию
const DEFAULT_BRAND_CONFIG = {
  logoUrl: "./pohodnik.svg",
  logoText1: "Походники",
  logoText2: "Пензы",
  copyrightText1: "Тренировки на сайте Походники Пензы",
  copyrightText2: "pohodnik58.ru/workouts",
  copyrightImage: null,
};

let brandConfig = { ...DEFAULT_BRAND_CONFIG };

const brandLogoImg = new Image();
brandLogoImg.crossOrigin = "anonymous";
brandLogoImg.onload = () => {
  if (cardModal.classList.contains("open")) renderShareCard();
};

const copyrightSideImg = new Image();
copyrightSideImg.crossOrigin = "anonymous";
copyrightSideImg.onload = () => {
  if (cardModal.classList.contains("open")) renderShareCard();
};

let bgZoom = 1;
let bgPanX = 0;
let bgPanY = 0;
let isDraggingBg = false;
let dragStartX = 0;
let dragStartY = 0;

// Масштабирование колёсиком мыши к точке под курсором
shareCanvas.addEventListener(
  "wheel",
  (e) => {
    if (!cardBgImage) return;
    e.preventDefault();

    const rect = shareCanvas.getBoundingClientRect();
    const cursorX =
      (e.clientX - rect.left) * (shareCanvas.width / rect.width) -
      shareCanvas.width / 2;
    const cursorY =
      (e.clientY - rect.top) * (shareCanvas.height / rect.height) -
      shareCanvas.height / 2;

    const prevZoom = bgZoom;
    const zoomFactor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    bgZoom = Math.max(1, Math.min(5, bgZoom * zoomFactor));

    if (bgZoom !== prevZoom) {
      const ratio = bgZoom / prevZoom;
      bgPanX = cursorX - (cursorX - bgPanX) * ratio;
      bgPanY = cursorY - (cursorY - bgPanY) * ratio;
      renderShareCard();
    }
  },
  { passive: false },
);

// Двойной клик сбрасывает зум и центрирует фото
shareCanvas.addEventListener("dblclick", () => {
  if (!cardBgImage) return;
  bgZoom = 1;
  bgPanX = 0;
  bgPanY = 0;
  renderShareCard();
});

shareCanvas.addEventListener("pointerdown", (e) => {
  if (!cardBgImage) return;
  isDraggingBg = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  shareCanvas.setPointerCapture(e.pointerId);
});

shareCanvas.addEventListener("pointermove", (e) => {
  if (!isDraggingBg || !cardBgImage) return;

  const rect = shareCanvas.getBoundingClientRect();
  const ratioX = shareCanvas.width / rect.width;
  const ratioY = shareCanvas.height / rect.height;

  bgPanX += (e.clientX - dragStartX) * ratioX;
  bgPanY += (e.clientY - dragStartY) * ratioY;

  dragStartX = e.clientX;
  dragStartY = e.clientY;

  renderShareCard();
});

const stopBgDrag = (e) => {
  if (!isDraggingBg) return;
  isDraggingBg = false;
  if (e.pointerId !== undefined && shareCanvas.hasPointerCapture(e.pointerId)) {
    shareCanvas.releasePointerCapture(e.pointerId);
  }
};

shareCanvas.addEventListener("pointerup", stopBgDrag);
shareCanvas.addEventListener("pointercancel", stopBgDrag);

const cardTitleInput = crEl("input", {
  type: "text",
  placeholder: "Название тренировки",
  value: "Тренировка",
  e: { input: renderShareCard },
});

const cardFormatSelect = crEl(
  "select",
  { e: { change: renderShareCard } },
  crEl("option", { value: "1080x1080" }, "Квадрат (1:1)"),
  crEl("option", { value: "1080x1350" }, "Пост (4:5)"),
  crEl("option", { value: "1080x1920" }, "Сторис (9:16)"),
  crEl("option", { value: "original" }, "Оригинал фото"),
);

const cardMetricSelect = crEl(
  "select",
  { e: { change: renderShareCard } },
  crEl("option", { value: "speed" }, "Скорость (км/ч)"),
  crEl("option", { value: "pace" }, "Темп (мин/км)"),
);

const resetPhotoBtn = crEl(
  "button",
  {
    s: { display: "none" },
    e: {
      click: () => {
        isCustomPhoto = false;
        cardBgInput.value = "";
        cardBgImage = captureCurrentLeafletMap(
          activeLeafletMap,
          cardPoints,
          cardMetricsState.routeTrack,
        );
        bgZoom = 1;
        bgPanX = 0;
        bgPanY = 0;
        resetPhotoBtn.style.display = "none";
        renderShareCard();
      },
    },
  },
  "Вернуть карту",
);

const cardBgInput = crEl("input", {
  type: "file",
  accept: "image/*",
  e: {
    change: (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          cardBgImage = img;
          isCustomPhoto = true;
          bgZoom = 1;
          bgPanX = 0;
          bgPanY = 0;
          resetPhotoBtn.style.display = "inline-block";
          renderShareCard();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    },
  },
});

const cardMetricsState = {
  distance: true,
  elevGain: true,
  elevLoss: false,
  movingTime: true,
  pauseTime: false,
  movingSpeed: true,
  temperature: false,
  routeTrack: true,
  elevationProfile: true,
  heartRateProfile: false,
  tempProfile: false,
};

const metricCheckboxes = [
  { key: "distance", label: "Дистанция" },
  { key: "elevGain", label: "Набор высоты" },
  { key: "elevLoss", label: "Сброс высоты" },
  { key: "movingTime", label: "В движении" },
  { key: "pauseTime", label: "Время в паузах" },
  { key: "movingSpeed", label: "Скорость / темп" },
  { key: "temperature", label: "Температура" },
  { key: "routeTrack", label: "Нитка маршрута" },
  { key: "elevationProfile", label: "График высот" },
  { key: "heartRateProfile", label: "График пульса" },
  { key: "tempProfile", label: "График темп." },
];

const cardOptionsBar = crEl(
  "div",
  { c: "card-options" },
  ...metricCheckboxes.map(({ key, label }) =>
    crEl(
      "label",
      {},
      crEl("input", {
        type: "checkbox",
        checked: cardMetricsState[key],
        e: {
          change: (e) => {
            cardMetricsState[key] = e.target.checked;
            if (key === "routeTrack" && !isCustomPhoto) {
              cardBgImage = captureCurrentLeafletMap(
                activeLeafletMap,
                cardPoints,
                cardMetricsState.routeTrack,
              );
            }
            renderShareCard();
          },
        },
      }),
      label,
    ),
  ),
);

const cardToolbar = crEl(
  "div",
  { c: "card-toolbar" },
  crEl("label", {}, "Фотка", cardBgInput),
  resetPhotoBtn,
  cardTitleInput,
  cardFormatSelect,
  cardMetricSelect,
  crEl(
    "button",
    {
      c: "accent",
      e: {
        click: () => {
          const link = document.createElement("a");
          const baseName = currentFilename
            ? currentFilename.replace(/\.gpx$/i, "")
            : "track";
          link.download = `${baseName}_card.png`;
          link.href = shareCanvas.toDataURL("image/png");
          link.click();
        },
      },
    },
    "Скачать PNG",
  ),
  crEl(
    "button",
    {
      c: "accent",
      e: {
        click: async () => {
          const titleText = cardTitleInput.value.trim() || "Тренировка";
          const shareText = `${titleText}\n#походникипензы #походники_пензы`;
          const baseName = currentFilename
            ? currentFilename.replace(/\.gpx$/i, "")
            : "track";
          const fileName = `${baseName}_card.png`;

          const blob = await new Promise((resolve) =>
            shareCanvas.toBlob(resolve, "image/png"),
          );
          if (!blob) return;

          const file = new File([blob], fileName, { type: "image/png" });

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                title: titleText,
                text: shareText,
                files: [file],
              });
              return;
            } catch (err) {
              if (err.name === "AbortError") return;
            }
          }

          try {
            if (navigator.clipboard && window.ClipboardItem) {
              await navigator.clipboard.write([
                new ClipboardItem({ "image/png": blob }),
              ]);
              alert(
                `Картинка скопирована в буфер обмена! Вставьте её (Ctrl+V) в мессенджер или соцсеть.
                Текст для поста:\n${shareText}`,
              );
              return;
            }
          } catch (_) { }

          const link = document.createElement("a");
          link.download = fileName;
          link.href = URL.createObjectURL(blob);
          link.click();
          URL.revokeObjectURL(link.href);
        },
      },
    },
    "Поделиться",
  ),
  crEl(
    "button",
    {
      e: { click: () => cardModal.classList.remove("open") },
    },
    "Закрыть",
  ),
);

cardModal.append(cardToolbar, cardOptionsBar, shareCanvas);
document.body.append(cardModal);

cardModal.addEventListener("click", (e) => {
  if (e.target === cardModal) cardModal.classList.remove("open");
});

function formatSeconds(sec) {
  if (!sec || sec <= 0) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}ч ${String(m).padStart(2, "0")}м`
    : `${m}:${String(s).padStart(2, "0")}`;
}

function captureCurrentLeafletMap(leafletMap, points, showRoute = true) {
  if (!leafletMap) return null;
  const mapEl = leafletMap.getContainer();
  const rect = mapEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const snap = document.createElement("canvas");
  snap.width = Math.round(rect.width);
  snap.height = Math.round(rect.height);
  const sCtx = snap.getContext("2d");
  sCtx.fillStyle = "#1d1e22";
  sCtx.fillRect(0, 0, snap.width, snap.height);
  const tiles = mapEl.querySelectorAll(
    ".leaflet-tile-pane img.leaflet-tile-loaded",
  );
  tiles.forEach((img) => {
    if (!img.complete || !img.naturalWidth) return;
    const tRect = img.getBoundingClientRect();
    const dx = tRect.left - rect.left;
    const dy = tRect.top - rect.top;
    sCtx.drawImage(img, dx, dy, tRect.width, tRect.height);
  });
  sCtx.fillStyle = "rgba(15, 17, 21, 0.25)";
  sCtx.fillRect(0, 0, snap.width, snap.height);
  if (showRoute && points.length > 1) {
    sCtx.save();
    sCtx.shadowColor = "rgba(0, 0, 0, 0.75)";
    sCtx.shadowBlur = 8;
    sCtx.lineJoin = "round";
    sCtx.lineCap = "round";
    sCtx.beginPath();
    points.forEach((p, i) => {
      const pt = leafletMap.latLngToContainerPoint([p.lat, p.lon]);
      i === 0 ? sCtx.moveTo(pt.x, pt.y) : sCtx.lineTo(pt.x, pt.y);
    });
    sCtx.strokeStyle = "#ffffff";
    sCtx.lineWidth = 7;
    sCtx.stroke();
    sCtx.shadowBlur = 0;
    sCtx.strokeStyle = BRAND_PRIMARY;
    sCtx.lineWidth = 4;
    sCtx.stroke();
    const startPt = leafletMap.latLngToContainerPoint([
      points[0].lat,
      points[0].lon,
    ]);
    const endPt = leafletMap.latLngToContainerPoint([
      points[points.length - 1].lat,
      points[points.length - 1].lon,
    ]);
    sCtx.fillStyle = "#ffffff";
    sCtx.beginPath();
    sCtx.arc(startPt.x, startPt.y, 6, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.strokeStyle = BRAND_PRIMARY;
    sCtx.lineWidth = 2.5;
    sCtx.stroke();
    sCtx.fillStyle = BRAND_PRIMARY;
    sCtx.beginPath();
    sCtx.arc(endPt.x, endPt.y, 6, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.strokeStyle = "#ffffff";
    sCtx.lineWidth = 2.5;
    sCtx.stroke();
    sCtx.restore();
  }
  return snap;
}
/**
• @param {Array} timeline - массив сегментов и пауз (buildTrackTimeline)
• @param {L.Map} leafletMap - инстанс карты Leaflet
• @param {Object} [meta] - опциональные метаданные и настройки брендирования:
• { title, filename, logoUrl, logoText1, logoText2, copyrightText1, copyrightText2, copyrightImage }
*/
function openShareCardModal(timeline = [], leafletMap = null, meta = {}) {
  if (!timeline.length) return;
  activeLeafletMap = leafletMap;
  currentFilename = meta.filename || "";
  cardTitleInput.value =
    meta.title ||
    (currentFilename ? currentFilename.replace(/.gpx$/i, "") : "Тренировка");

  brandConfig = {
    logoUrl: meta.logoUrl ?? DEFAULT_BRAND_CONFIG.logoUrl,
    logoText1: meta.logoText1 ?? DEFAULT_BRAND_CONFIG.logoText1,
    logoText2: meta.logoText2 ?? DEFAULT_BRAND_CONFIG.logoText2,
    copyrightText1: meta.copyrightText1 ?? DEFAULT_BRAND_CONFIG.copyrightText1,
    copyrightText2: meta.copyrightText2 ?? DEFAULT_BRAND_CONFIG.copyrightText2,
    copyrightImage: meta.copyrightImage ?? DEFAULT_BRAND_CONFIG.copyrightImage,
  };
  if (brandConfig.logoUrl) {
    brandLogoImg.src = brandConfig.logoUrl;
  } else {
    brandLogoImg.removeAttribute("src");
  }
  if (brandConfig.copyrightImage) {
    copyrightSideImg.src = brandConfig.copyrightImage;
  } else {
    copyrightSideImg.removeAttribute("src");
  }
  const flatPoints = [];
  let movingDist = 0;
  let movingDurationSec = 0;
  let pauseDurationSec = 0;
  for (const part of timeline) {
    if (part.kind === "segment") {
      movingDist += part.distance;
      movingDurationSec += part.duration;
    } else if (part.kind === "pause") {
      pauseDurationSec += part.duration;
    }
    for (const pt of part.points) {
      const last = flatPoints[flatPoints.length - 1];
      if (!last || last.globalIndex !== pt.globalIndex) {
        flatPoints.push(pt);
      }
    }
  }
  if (!flatPoints.length) return;
  const startDate = timeline[0]?.dateStart;
  const endDate = timeline[timeline.length - 1]?.dateEnd;
  if (
    startDate instanceof Date &&
    !isNaN(startDate) &&
    endDate instanceof Date &&
    !isNaN(endDate)
  ) {
    const isSameDay =
      startDate.getFullYear() === endDate.getFullYear() &&
      startDate.getMonth() === endDate.getMonth() &&
      startDate.getDate() === endDate.getDate();
    const dateOpts = { day: "numeric", month: "long", year: "numeric" };
    const timeOpts = { hour: "2-digit", minute: "2-digit" };
    const startD = startDate.toLocaleDateString("ru-RU", dateOpts);
    const startT = startDate.toLocaleTimeString("ru-RU", timeOpts);
    const endD = endDate.toLocaleDateString("ru-RU", dateOpts);
    const endT = endDate.toLocaleTimeString("ru-RU", timeOpts);
    cardDate = isSameDay
      ? `${startD}, ${startT} — ${endT}`
      : `${startD}, ${startT} — ${endD}, ${endT}`;
  } else {
    cardDate = "";
  }
  const rawElevations = flatPoints.map((pt) => pt.elevation ?? 0);
  const rawHeartRates = flatPoints.map((pt) =>
    typeof pt.heartRate === "number" && pt.heartRate > 0 ? pt.heartRate : null,
  );
  const rawTemperatures = flatPoints.map((pt) =>
    typeof pt.temperature === "number" && !isNaN(pt.temperature)
      ? pt.temperature
      : null,
  );
  const smoothSeries = (arr) =>
    arr.map((val, i) => {
      if (val === null) return null;
      let sum = 0;
      let count = 0;
      for (
        let j = Math.max(0, i - 2);
        j <= Math.min(arr.length - 1, i + 2);
        j++
      ) {
        if (arr[j] !== null) {
          sum += arr[j];
          count++;
        }
      }
      return count > 0 ? sum / count : val;
    });
  const smoothedElevations = smoothSeries(rawElevations);
  const smoothedHeartRates = smoothSeries(rawHeartRates);
  const smoothedTemperatures = smoothSeries(rawTemperatures);
  let cumDist = 0;
  let elevGain = 0;
  let elevLoss = 0;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let minHr = Infinity;
  let maxHr = -Infinity;
  let hrSum = 0;
  let hrCount = 0;
  let minTemp = Infinity;
  let maxTemp = -Infinity;
  let tempSum = 0;
  let tempCount = 0;
  cardPoints = flatPoints.map((pt, i) => {
    const ele = smoothedElevations[i] ?? 0;
    const hr = smoothedHeartRates[i];
    const temp = smoothedTemperatures[i];
    if (ele < minEle) minEle = ele;
    if (ele > maxEle) maxEle = ele;
    if (hr !== null) {
      if (hr < minHr) minHr = hr;
      if (hr > maxHr) maxHr = hr;
      hrSum += hr;
      hrCount++;
    }
    if (temp !== null) {
      if (temp < minTemp) minTemp = temp;
      if (temp > maxTemp) maxTemp = temp;
      tempSum += temp;
      tempCount++;
    }
    if (i > 0) {
      const prev = flatPoints[i - 1];
      cumDist += fastDistance(prev.lat, prev.lon, pt.lat, pt.lon);
      const diff = ele - (smoothedElevations[i - 1] ?? 0);
      if (diff > 0) elevGain += diff;
      else if (diff < 0) elevLoss += Math.abs(diff);
    }
    return { lat: pt.lat, lon: pt.lon, ele, hr, temp, cumDist };
  });
  let durationStr = null;
  let paceStr = null;
  let speedStr = null;
  if (movingDurationSec > 0 && movingDist > 0) {
    durationStr = formatSeconds(movingDurationSec);
    const km = movingDist / 1000;
    const minPerKm = movingDurationSec / 60 / km;
    const pMin = Math.floor(minPerKm);
    const pSec = Math.round((minPerKm - pMin) * 60);
    paceStr =
      pSec === 60
        ? `${pMin + 1}:00 /км`
        : `${pMin}:${String(pSec).padStart(2, "0")} /км`;
    speedStr = `${((movingDist / movingDurationSec) * 3.6).toFixed(1)} км/ч`;
  }
  let tempValueStr = null;
  let tempRangeStr = null;
  let tempLabelStr = "";
  if (tempCount > 0) {
    const avgT = Math.round(tempSum / tempCount);
    const minT = Math.round(minTemp);
    const maxT = Math.round(maxTemp);
    const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
    tempValueStr = `${sign(avgT)}°C`;
    tempRangeStr = `${sign(minT)}° / ${sign(maxT)}°`;
    tempLabelStr = `🌡 Ср. ${sign(avgT)}°C   Макс. ${sign(maxT)}°C   Мин. ${sign(minT)}°C`;
  }
  cardCleanStats = {
    distanceKm: (movingDist / 1000).toFixed(2),
    elevGain: Math.round(elevGain),
    elevLoss: Math.round(elevLoss),
    minEle: minEle === Infinity ? 0 : minEle,
    maxEle: maxEle === -Infinity ? 0 : maxEle,
    hasHr: hrCount > 1 && maxHr > minHr,
    minHr: minHr === Infinity ? 0 : minHr,
    maxHr: maxHr === -Infinity ? 0 : maxHr,
    avgHr: hrCount > 0 ? Math.round(hrSum / hrCount) : 0,
    hasTemp: tempCount > 1 && maxTemp > minTemp,
    minTemp: minTemp === Infinity ? 0 : minTemp,
    maxTemp: maxTemp === -Infinity ? 0 : maxTemp,
    tempValueStr,
    tempRangeStr,
    tempLabelStr,
    totalRawDist: cumDist || 1,
    durationStr,
    pauseStr: pauseDurationSec > 0 ? formatSeconds(pauseDurationSec) : null,
    paceStr,
    speedStr,
  };
  resetPhotoBtn.style.display = isCustomPhoto ? "inline-block" : "none";
  if (!isCustomPhoto) {
    cardBgImage = captureCurrentLeafletMap(
      activeLeafletMap,
      cardPoints,
      cardMetricsState.routeTrack,
    );
    bgZoom = 1;
    bgPanX = 0;
    bgPanY = 0;
  }
  cardModal.classList.add("open");
  renderShareCard();
}
function drawBrandLogoWithText(ctx, x, y, totalHeight) {
  let iconWidth = 0;
  if (
    brandConfig.logoUrl &&
    brandLogoImg.complete &&
    brandLogoImg.naturalWidth > 0
  ) {
    const aspect = brandLogoImg.naturalWidth / brandLogoImg.naturalHeight;
    iconWidth = Math.round(totalHeight * aspect);
    ctx.drawImage(brandLogoImg, x, y, iconWidth, totalHeight);
  }
  const fontSize = Math.round(totalHeight * 0.42);
  const gap = iconWidth > 0 ? Math.round(totalHeight * 0.16) : 0;
  const textX = x + iconWidth + gap;
  const centerY = y + totalHeight / 2;
  const lineOffset = fontSize * 0.45;
  ctx.save();
  ctx.fillStyle = "#6c8894";
  ctx.font = getFont(fontSize, CARD_FONTS.display);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  if (brandConfig.logoText1 && brandConfig.logoText2) {
    ctx.fillText(brandConfig.logoText1, textX, centerY - lineOffset);
    ctx.fillText(brandConfig.logoText2, textX, centerY + lineOffset);
  } else if (brandConfig.logoText1 || brandConfig.logoText2) {
    ctx.fillText(
      brandConfig.logoText1 || brandConfig.logoText2,
      textX,
      centerY,
    );
  }
  ctx.restore();
}
function drawMetricChart(
  ctx,
  { points, getValue, minVal, maxVal, x, y, w, h, k, label },
) {
  const span = maxVal - minVal || 1;
  const usableH = h - 16 * k;
  ctx.save();
  ctx.beginPath();
  let started = false;
  let firstX = x;
  let lastX = x;
  for (const p of points) {
    const val = getValue(p);
    if (val === null || val === undefined) continue;
    const px = x + (p.cumDist / cardCleanStats.totalRawDist) * w;
    const py = y + h - ((val - minVal) / span) * usableH;
    if (!started) {
      ctx.moveTo(px, py);
      firstX = px;
      started = true;
    } else {
      ctx.lineTo(px, py);
    }
    lastX = px;
  }
  if (!started) {
    ctx.restore();
    return;
  }
  ctx.strokeStyle = BRAND_PRIMARY;
  ctx.lineWidth = 2.5 * k;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.lineTo(lastX, y + h);
  ctx.lineTo(firstX, y + h);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, `rgba(${BRAND_RGB}, 0.38)`);
  grad.addColorStop(0.75, `rgba(${BRAND_RGB}, 0.12)`);
  grad.addColorStop(1, `rgba(${BRAND_RGB}, 0)`);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.font = getFont(18 * k, CARD_FONTS.body);
  ctx.fillText(label, x, y - Math.round(8 * k));
  ctx.restore();
}
function renderShareCard() {
  if (!cardPoints.length || !cardCleanStats) return;
  let w, h;
  if (cardFormatSelect.value === "original" && cardBgImage) {
    w = cardBgImage.naturalWidth || cardBgImage.width;
    h = cardBgImage.naturalHeight || cardBgImage.height;
  } else {
    const fallback =
      cardFormatSelect.value === "original"
        ? "1080x1080"
        : cardFormatSelect.value;
    [w, h] = fallback.split("x").map(Number);
  }
  shareCanvas.width = w;
  shareCanvas.height = h;
  const ctx = shareCtx;
  const k = Math.min(w, h) / 1080;
  const pad = Math.round(64 * k);
  // 1. Фон с учётом зума и перетаскивания
  if (cardBgImage) {
    const baseScale = Math.max(w / cardBgImage.width, h / cardBgImage.height);
    const scale = baseScale * bgZoom;
    const imgW = cardBgImage.width * scale;
    const imgH = cardBgImage.height * scale;
    const maxPanX = Math.max(0, (imgW - w) / 2);
    const maxPanY = Math.max(0, (imgH - h) / 2);
    bgPanX = Math.max(-maxPanX, Math.min(maxPanX, bgPanX));
    bgPanY = Math.max(-maxPanY, Math.min(maxPanY, bgPanY));
    const drawX = (w - imgW) / 2 + bgPanX;
    const drawY = (h - imgH) / 2 + bgPanY;
    ctx.drawImage(cardBgImage, drawX, drawY, imgW, imgH);
    shareCanvas.classList.toggle("draggable", maxPanX > 0 || maxPanY > 0);
  } else {
    shareCanvas.classList.remove("draggable");
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, "#1d1e22");
    bgGrad.addColorStop(1, "#0d0e11");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }
  // 2. Затемняющие градиенты
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.25);
  topGrad.addColorStop(0, "rgba(0, 0, 0, 0.78)");
  topGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.25);
  const botGrad = ctx.createLinearGradient(0, h * 0.42, 0, h);
  botGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
  botGrad.addColorStop(0.5, "rgba(0, 0, 0, 0.74)");
  botGrad.addColorStop(1, "rgba(0, 0, 0, 0.94)");
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.42, w, h * 0.58);
  // 3. Заголовок и дата
  const maxHeaderTextWidth = Math.max(100, w - pad * 2);
  ctx.fillStyle = "#ffffff";
  ctx.font = getFont(46 * k, CARD_FONTS.display);
  ctx.fillText(
    cardTitleInput.value || "Активность",
    pad,
    pad + Math.round(40 * k),
    maxHeaderTextWidth,
  );
  if (typeof cardDate === "string" && cardDate.trim()) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.font = getFont(24 * k, CARD_FONTS.body);
    ctx.fillText(
      cardDate.trim(),
      pad,
      pad + Math.round(82 * k),
      maxHeaderTextWidth,
    );
  }
  // 4. Нитка маршрута (опционально, поверх пользовательского фото)
  if (isCustomPhoto && cardMetricsState.routeTrack) {
    const mapSize = Math.round((h > w ? 380 : 300) * k);
    const mapX = w - pad - mapSize;
    const mapY = pad + Math.round(115 * k);
    let minLat = Infinity,
      maxLat = -Infinity,
      minLon = Infinity,
      maxLon = -Infinity;
    for (const p of cardPoints) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const lonScale = Math.cos(((minLat + maxLat) / 2) * DEG_TO_RAD);
    const spanLat = maxLat - minLat || 0.0001;
    const spanLon = (maxLon - minLon) * lonScale || 0.0001;
    const scale = Math.min(mapSize / spanLon, mapSize / spanLat);
    const offX = mapX + (mapSize - spanLon * scale) / 2;
    const offY = mapY + (mapSize - spanLat * scale) / 2;
    const toXY = (p) => [
      offX + (p.lon - minLon) * lonScale * scale,
      offY + spanLat * scale - (p.lat - minLat) * scale,
    ];
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 10 * k;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    cardPoints.forEach((p, i) => {
      const [px, py] = toXY(p);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6 * k;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = BRAND_PRIMARY;
    ctx.lineWidth = 3 * k;
    ctx.stroke();
    const [sx, sy] = toXY(cardPoints[0]);
    const [ex, ey] = toXY(cardPoints[cardPoints.length - 1]);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sx, sy, 8 * k, 0, Math.PI * 2);
    ctx.fill();
    sCtxStroke(ctx, BRAND_PRIMARY, 3 * k);
    ctx.fillStyle = BRAND_PRIMARY;
    ctx.beginPath();
    ctx.arc(ex, ey, 8 * k, 0, Math.PI * 2);
    ctx.fill();
    sCtxStroke(ctx, "#ffffff", 3 * k);
    ctx.restore();
  }
  // 5. Опциональные графики (высот, пульса, температуры) в цвете бренда
  const eleSpan = cardCleanStats.maxEle - cardCleanStats.minEle;
  const activeCharts = [];
  if (cardMetricsState.elevationProfile && eleSpan > 0) {
    activeCharts.push({
      getValue: (p) => p.ele,
      minVal: cardCleanStats.minEle,
      maxVal: cardCleanStats.maxEle,
      label: `▲ ${Math.round(cardCleanStats.maxEle)} м   ▼ ${Math.round(cardCleanStats.minEle)} м`,
    });
  }
  if (cardMetricsState.heartRateProfile && cardCleanStats.hasHr) {
    activeCharts.push({
      getValue: (p) => p.hr,
      minVal: cardCleanStats.minHr,
      maxVal: cardCleanStats.maxHr,
      label: `♥ Ср. ${cardCleanStats.avgHr}   Макс. ${Math.round(cardCleanStats.maxHr)}   Мин. ${Math.round(cardCleanStats.minHr)} уд/мин`,
    });
  }
  if (cardMetricsState.tempProfile && cardCleanStats.hasTemp) {
    activeCharts.push({
      getValue: (p) => p.temp,
      minVal: cardCleanStats.minTemp,
      maxVal: cardCleanStats.maxTemp,
      label: cardCleanStats.tempLabelStr,
    });
  }
  if (activeCharts.length > 0) {
    let bottomStackY = h - Math.round(285 * k);
    const profW = w - pad * 2;
    const baseChartH =
      activeCharts.length >= 3 ? 65 : activeCharts.length === 2 ? 85 : 120;
    const chartH = Math.round(baseChartH * k);
    const chartGap = Math.round(36 * k);
    for (const chart of activeCharts) {
      const chartY = bottomStackY - chartH;
      drawMetricChart(ctx, {
        points: cardPoints,
        getValue: chart.getValue,
        minVal: chart.minVal,
        maxVal: chart.maxVal,
        x: pad,
        y: chartY,
        w: profW,
        h: chartH,
        k,
        label: chart.label,
      });
      bottomStackY = chartY - chartGap;
    }
  }
  // 6. Блок метрик
  const items = [];
  if (cardMetricsState.distance) {
    items.push({
      label: "ДИСТАНЦИЯ",
      value: `${cardCleanStats.distanceKm} км`,
    });
  }
  if (cardMetricsState.elevGain && eleSpan > 0) {
    items.push({
      label: "НАБОР ВЫСОТЫ",
      value: `${cardCleanStats.elevGain} м`,
    });
  }
  if (cardMetricsState.elevLoss && eleSpan > 0) {
    items.push({
      label: "СБРОС ВЫСОТЫ",
      value: `${cardCleanStats.elevLoss} м`,
    });
  }
  if (cardMetricsState.movingTime && cardCleanStats.durationStr) {
    items.push({ label: "В ДВИЖЕНИИ", value: cardCleanStats.durationStr });
  }
  if (cardMetricsState.pauseTime) {
    items.push({
      label: "В ПАУЗАХ",
      value: cardCleanStats.pauseStr || "0:00",
    });
  }
  if (
    cardMetricsState.movingSpeed &&
    cardCleanStats.speedStr &&
    cardCleanStats.paceStr
  ) {
    const isSpeed = cardMetricSelect.value === "speed";
    items.push({
      label: isSpeed ? "СК. В ДВИЖЕНИИ" : "ТЕМП В ДВИЖ.",
      value: isSpeed ? cardCleanStats.speedStr : cardCleanStats.paceStr,
    });
  }
  if (cardMetricsState.temperature && cardCleanStats.tempValueStr) {
    items.push({
      label: `ТЕМП. (${cardCleanStats.tempRangeStr})`,
      value: cardCleanStats.tempValueStr,
    });
  }
  if (items.length > 0) {
    const statsY = h - Math.round(210 * k);
    const colW = (w - pad * 2) / items.length;
    const baseFont =
      items.length >= 6
        ? 28
        : items.length === 5
          ? 34
          : items.length === 4
            ? 42
            : 52;
    const valSize = baseFont * k;
    const labelSize = (items.length >= 5 ? 14 : 18) * k;
    items.forEach((item, i) => {
      const cx = pad + i * colW;
      if (i > 0) {
        ctx.fillStyle = `rgba(${BRAND_RGB}, 0.45)`;
        ctx.fillRect(
          cx - Math.round(14 * k),
          statsY - Math.round(35 * k),
          Math.max(1, Math.round(2 * k)),
          Math.round(95 * k),
        );
      }
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.font = getFont(labelSize, CARD_FONTS.body);
      ctx.fillText(item.label, cx, statsY, colW - Math.round(22 * k));
      ctx.fillStyle = "#ffffff";
      ctx.font = getFont(valSize, CARD_FONTS.display);
      ctx.fillText(
        item.value,
        cx,
        statsY + Math.round(56 * k),
        colW - Math.round(22 * k),
      );
    });
  }
  // 7. Нижний колонтитул: логотип слева и копирайт (с опциональной квадратной картинкой) справа
  const logoTotalH = Math.round(48 * k);
  const footerCenterY = h - Math.round(44 * k);
  const logoTopY = Math.round(footerCenterY - logoTotalH / 2);
  drawBrandLogoWithText(ctx, pad, logoTopY, logoTotalH);
  const hasCopyImg =
    Boolean(brandConfig.copyrightImage) &&
    copyrightSideImg.complete &&
    copyrightSideImg.naturalWidth > 0;
  let copyTextRightX = w - pad;
  if (hasCopyImg) {
    const copyImgSize = logoTotalH; // квадрат высотой в две строки (по аналогии с логотипом)
    const copyImgX = w - pad - copyImgSize;
    ctx.save();
    ctx.drawImage(
      copyrightSideImg,
      copyImgX,
      logoTopY,
      copyImgSize,
      copyImgSize,
    );
    ctx.restore();
    copyTextRightX = copyImgX - Math.round(copyImgSize * 0.2);
  }
  ctx.save();
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const copyFontSize = 17 * k;
  const copyLineOffset = Math.round(12 * k);
  if (brandConfig.copyrightText1 && brandConfig.copyrightText2) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = getFont(copyFontSize, CARD_FONTS.body);
    ctx.fillText(
      brandConfig.copyrightText1,
      copyTextRightX,
      footerCenterY - copyLineOffset,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.font = getFont(copyFontSize, CARD_FONTS.body);
    ctx.fillText(
      brandConfig.copyrightText2,
      copyTextRightX,
      footerCenterY + copyLineOffset,
    );
  } else if (brandConfig.copyrightText1 || brandConfig.copyrightText2) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = getFont(copyFontSize, CARD_FONTS.body);
    ctx.fillText(
      brandConfig.copyrightText1 || brandConfig.copyrightText2,
      copyTextRightX,
      footerCenterY,
    );
  }
  ctx.restore();
}
function sCtxStroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
