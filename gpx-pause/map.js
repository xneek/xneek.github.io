const osm = new L.TileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  crossOrigin: true,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
});

const osmHOT = new L.TileLayer(
  "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    crossOrigin: true,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/" target="_blank">Humanitarian OpenStreetMap Team</a> hosted by <a href="https://openstreetmap.fr/" target="_blank">OpenStreetMap France</a>',
  },
);

const openTopoMap = new L.TileLayer(
  "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    maxNativeZoom: 17,
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
  },
);
const esriSatUrl = [
  "https://server.arcgisonline",
  ".com/ArcGIS/rest/services/",
  "World_Imagery/MapServer/tile/{z}/{y}/{x}",
].join("");
const esriSatellite = L.tileLayer(esriSatUrl, {
  maxZoom: 19,
  crossOrigin: true,
  attribution:
    "Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",
});

// Прозрачный слой подписей и границ Esri

const googleSat = L.tileLayer(
  "https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
  {
    maxZoom: 20,
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
    crossOrigin: true,
    attribution: "&copy; Google",
  },
);

const googleHybrid = L.tileLayer(
  "https://{s}.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}",
  {
    maxZoom: 20,
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
    crossOrigin: true,
    attribution: "&copy; Google",
  },
);

const baseMaps = {
  OpenStreetMap: osm,
  "OpenStreetMap.HOT": osmHOT,
  openTopoMap: openTopoMap,
  esriSatellite: esriSatellite,
  googleSat: googleSat,
  googleHybrid: googleHybrid,
};

const map = L.map("map", { attributionControl: false, layers: [osm] });

const polylines3Layer = L.featureGroup().addTo(map);
const polylines2Layer = L.featureGroup().addTo(map);
const polylinesLayer = L.featureGroup().addTo(map);

const overlayMaps = {
  Трек: polylinesLayer,
  Паузы: polylines2Layer,
  Сегменты: polylines3Layer,
};

const layerControl = L.control.layers(baseMaps, overlayMaps).addTo(map);

map.setView({ lat: 52.74721, lon: 45.19569 }, 12);

L.control.scale().addTo(map);
