window.opts = {
  maxRadiusMeters: 10, // общий радиус захвата кластера стоянки (м)
  coreRadiusMeters: 4, // плотный радиус самой стоянки без «подлёта» (м)
  maxIdleSpeedMps: 0.6, // порог скорости на месте (~2.1 км/ч)
  minStopSeconds: 60, // минимальная длительность стоянки (сек)
  mergeGapSeconds: 30, // макс. разрыв для склейки стоянок (сек)
  mergeDistanceMeters: 25, // макс. расстояние для склейки стоянок (м)
};

const timeOffs = new Date().getTimezoneOffset() * 60000;

const allCoordinates = [];
let doc;
let filename;

const handleClickPolyline = (polyline) => () => {
  map.fitBounds(polyline.getBounds(), { paddingBottomRight: [20, 20] });
};

function draw() {
  tableBody.innerHTML = "";
  tableFooter.innerHTML = "";
  const result = buildTrackTimeline(allCoordinates, opts);

  console.log("result:", result);

  polylines2Layer.clearLayers();
  polylines3Layer.clearLayers();

  let pausesDuration = 0;
  let pausesDistance = 0;

  let segmentsDistance = 0;
  let segmentsDuration = 0;

  let segmentIndex = 0;
  let pointIndex = 0;

  /*
{
 *   id: string,
 *   kind: 'segment' | 'pause',
 *   dateStart: Date,
 *   dateEnd: Date,
 *   duration: number,
 *   distance: number,
 *   points: Array<{ globalIndex: number, lat: number, lon: number, time: number, speedMps: number }>
 * }
*/

  result.forEach((trackPart) => {
    const points = trackPart.points.map((p) => [p.lat, p.lon]);

    if (trackPart.kind === "segment") {
      segmentIndex++;
      segmentsDistance += trackPart.distance;
      segmentsDuration += trackPart.duration;

      const color = distinctColorByIndex(segmentIndex);

      const polyline = new L.polyline(points, {
        color,
        weight: 3,
        opacity: 0.9,
        smoothFactor: 1,
      }).addTo(polylines3Layer);

      polyline.bindPopup(
        `<li>` +
          [
            `Segment #${segmentIndex}`,
            new Date(trackPart.dateStart).toLocaleTimeString(),
            new Date(trackPart.dateEnd).toLocaleTimeString(),
            new Date(trackPart.duration * 1000 + timeOffs).toLocaleTimeString(),
          ].join("<li>"),
      );

      tableBody.append(
        crEl(
          "tr",
          {
            e: {
              click: handleClickPolyline(polyline),
            },
          },
          crEl(
            "td",
            { s: { textAlign: "end" } },
            `Segment #${segmentIndex}`,
            crEl("span", { c: "segment", s: { borderColor: color } }, " "),
          ),
          crEl("td", {}, new Date(trackPart.dateStart).toLocaleTimeString()),
          crEl("td", {}, new Date(trackPart.dateEnd).toLocaleTimeString()),
          crEl(
            "td",
            {},
            new Date(trackPart.duration * 1000 + timeOffs).toLocaleTimeString(),
          ),
          crEl("td", {}, trackPart.distance.toFixed(1)),
          crEl(
            "td",
            {},
            ((trackPart.distance / trackPart.duration) * 3.6).toFixed(1),
          ),
        ),
      );
    } else {
      pointIndex++;
      pausesDuration += trackPart.duration;
      pausesDistance += trackPart.distance;

      const polyline = new L.polyline(points, {
        color: `#ff0000`,
        weight: 6,
        opacity: 0.5,
        smoothFactor: 1,
      }).addTo(polylines2Layer);

      tableBody.append(
        crEl(
          "tr",
          {
            e: {
              click: handleClickPolyline(polyline),
            },

            c: "pauseRow",
          },
          crEl(
            "td",
            { s: { textAlign: "end" } },
            `Stop #${pointIndex}`,
            crEl(
              "span",
              { c: "pause", s: { borderColor: `rgba(255,0,0,0.5)` } },
              " ",
            ),
          ),
          crEl("td", {}, new Date(trackPart.dateStart).toLocaleTimeString()),
          crEl("td", {}, new Date(trackPart.dateEnd).toLocaleTimeString()),
          crEl(
            "td",
            {},
            new Date(trackPart.duration * 1000 + timeOffs).toLocaleTimeString(),
          ),
          crEl("td", {}, trackPart.distance.toFixed(1)),
          crEl(
            "td",
            {},
            ((trackPart.distance / trackPart.duration) * 3.6).toFixed(1),
          ),
        ),
      );
    }
  });

  tableFooter.append(
    crEl(
      "tr",
      crEl("th", { colspan: 3, s: { textAlign: "end" } }, "Итого в перерывах"),
      crEl(
        "th",
        new Date(pausesDuration * 1000 + timeOffs).toLocaleTimeString(),
      ),
      crEl("th", Math.round(pausesDistance).toLocaleString()),
      crEl("th", {}, ((pausesDistance / pausesDuration) * 3.6).toFixed(1)),
    ),
  );

  tableFooter.append(
    crEl(
      "tr",
      crEl("th", { colspan: 3, s: { textAlign: "end" } }, "Итого в движении"),
      crEl(
        "th",
        new Date(segmentsDuration * 1000 + timeOffs).toLocaleTimeString(),
      ),
      crEl("th", Math.round(segmentsDistance).toLocaleString()),
      crEl("th", {}, ((segmentsDistance / segmentsDuration) * 3.6).toFixed(1)),
    ),
  );
  asideHeader.innerHTML = "";
  asideHeader.append(
    crEl(
      "button",
      {
        e: {
          click: () => {
            const allTrkPts = Array.from(doc.getElementsByTagName("trkpt"));
            const segments = Array.from(doc.getElementsByTagName("trkseg"));

            const gpxNs = doc.documentElement.namespaceURI; // "http://www.topografix.com/GPX/1/1"

            segments.forEach((seg) => seg.remove());

            result.forEach((trackPart) => {
              if (trackPart.kind === "segment") {
                const segment = doc.createElementNS(gpxNs, "trkseg");

                const arr = allTrkPts.slice(
                  trackPart.points[0].globalIndex,
                  trackPart.points[trackPart.points.length - 1].globalIndex + 1, // +1, так как slice не включает конечный индекс
                );

                arr.forEach((p) => segment.appendChild(p));

                doc.getElementsByTagName("trk")[0].appendChild(segment);
              }
            });

            const xml = new XMLSerializer().serializeToString(doc);

            // Добавляем XML-заголовок, если сериализатор его опустил
            if (!xml.startsWith("<?xml")) {
              xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xml;
            }

            const blob = new Blob([xml], {
              type: "application/gpx+xml;charset=utf-8",
            });
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;
            const newPart = "_без_пауз";
            link.download = filename
              ? filename
                  .split(".")
                  .map((x, i, all) =>
                    i == all.length - 2 && !filename.includes(newPart)
                      ? x + newPart
                      : x,
                  )

                  .join(".")
              : "track_cleaned.gpx";
            document.body.appendChild(link);
            link.click();

            document.body.removeChild(link);
            URL.revokeObjectURL(url);
          },
        },
      },
      "Скачать GPX без пауз",
    ),
  );

  asideHeader.append(
    crEl(
      "button",
      {
        e: {
          click: () => {
            const gpxTitle =
              doc?.querySelector("trk > name")?.textContent?.trim() ||
              doc?.querySelector("metadata > name")?.textContent?.trim() ||
              doc?.querySelector("rte > name")?.textContent?.trim() ||
              "";

            const cleanFileName = filename
              ? filename.replace(/\.gpx$/i, "")
              : "";

            openShareCardModal(result, map, {
              title: gpxTitle || cleanFileName || "Тренировка",
              filename: filename || "track.gpx",
                copyrightText1:  document.title,
                copyrightText2: location.href,
                copyrightImage: `https://htmlweb.ru/api/service/qr/?html&url=${encodeURI(location.href)}&level=L&size=4`,
            });
          },
        },
      },
      "Карточка для соцсетей",
    ),
  );
}

async function getPointsFromGpxFile(file) {
  const parser = new DOMParser();
  const blob = file?.getFile ? await file.getFile() : file;
  filename = file.name;
  const fileContent = await blob.text();

  doc = parser.parseFromString(fileContent, "text/xml");
  allCoordinates.length = 0;

  const getNumTag = (parent, tagName) => {
    const el =
      parent.getElementsByTagNameNS("*", tagName)[0] ||
      parent.getElementsByTagName(tagName)[0];
    if (!el) return undefined;
    const val = parseFloat(el.textContent?.trim());
    return Number.isNaN(val) ? undefined : val;
  };

  const segments = Array.from(doc.getElementsByTagName("trkseg"));
  segments.forEach((seg) => {
    const segmentTrkPts = Array.from(seg.getElementsByTagName("trkpt"));

    segmentTrkPts.forEach((p) => {
      const timeText = p.getElementsByTagName("time")[0]?.textContent?.trim();

      const elevation = getNumTag(p, "ele");
      const heartRate = getNumTag(p, "hr");
      // В Garmin TrackPointExtension температура пишется как atemp, но иногда встречается temp
      const temperature = getNumTag(p, "atemp") ?? getNumTag(p, "temp");

      const d = [
        parseFloat(p.getAttribute("lat")),
        parseFloat(p.getAttribute("lon")),
        timeText ? new Date(timeText) : null,
        elevation,
        heartRate,
        temperature,
      ];

      allCoordinates.push(d);
    });
  });

  polylinesLayer.clearLayers();

  polyline = new L.polyline(
    allCoordinates.map(([a, b]) => [a, b]),
    {
      weight: 2,
      opacity: 1,
      smoothFactor: 1,
    },
  ).addTo(polylinesLayer);

  map.fitBounds(polylinesLayer.getBounds(), { paddingBottomRight: [20, 20] });
  draw();
}

fileInput.onchange = async (e) => {
  Array.from(e.target.files).forEach(getPointsFromGpxFile);
};
