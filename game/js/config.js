// Главный атлас. Все адреса отсчитываются от index.html.
// RGB хранится в sRGB, скалярные маски и высоты читаются без коррекции.
// unit — метры на отсчёт относительно 128. У Земли своя шкала GEBCO.
const DETAIL_MAP='assets/textures/detail/regolith.png';
const SOLAR_MAPS=
{
  "Mercury": {
    "painted": false,
    "base": "#848383",
    "preview": "assets/textures/preview/mercury.jpg",
    "color": "assets/textures/mercury.jpg",
    "unit": 29,
    "nativeWidth": 8192
  },
  "Venus": {
    "painted": false,
    "base": "#c47027",
    "preview": "assets/textures/preview/venus.jpg",
    "color": "assets/textures/venus.jpg",
    "unit": 55,
    "clouds": "assets/textures/venus_clouds.jpg",
    "nativeWidth": 8192
  },
  "Earth": {
    "painted": false,
    "base": "#546581",
    "preview": "assets/textures/preview/earth_color.jpg",
    "color": "assets/textures/earth_color.jpg",
    "night": "assets/textures/earth_night.jpg",
    "spec": "assets/textures/earth_spec.jpg",
    "clouds": "assets/textures/earth_clouds.jpg",
    "height": "assets/textures/earth_height.jpg",
    "nativeWidth": 8192
  },
  "Moon": {
    "painted": false,
    "base": "#969392",
    "preview": "assets/textures/preview/moon.jpg",
    "color": "assets/textures/moon.jpg",
    "unit": 96,
    "nativeWidth": 8192
  },
  "Mars": {
    "painted": false,
    "base": "#b76348",
    "preview": "assets/textures/preview/mars.jpg",
    "color": "assets/textures/mars.jpg",
    "height": "assets/textures/mola.i16",
    "gridWidth": 5400,
    "nativeWidth": 8192
  },
  "Io": {
    "painted": false,
    "base": "#bfb287",
    "preview": "assets/textures/preview/io.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/io.jpg",
    "spec": "assets/textures/io_spec.png"
  },
  "Titan": {
    "painted": false,
    "base": "#6b5d50",
    "preview": "assets/textures/preview/titan.jpg",
    "color": "assets/textures/titan.jpg",
    "nativeWidth": 4096,
    "spec": "assets/textures/titan_spec.png"
  },
  "Phobos": {
    "painted": false,
    "base": "#626262",
    "preview": "assets/textures/preview/phobos.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/phobos.jpg"
  },
  "Deimos": {
    "painted": false,
    "base": "#686868",
    "preview": "assets/textures/preview/deimos.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/deimos.jpg"
  },
  "Jupiter": {
    "painted": false,
    "base": "#d4cebe",
    "preview": "assets/textures/preview/jupiter.jpg",
    "color": "assets/textures/jupiter.jpg",
    "nativeWidth": 4096
  },
  "Ganymede": {
    "painted": false,
    "base": "#b4b1ad",
    "preview": "assets/textures/preview/ganymede.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/ganymede.jpg"
  },
  "Saturn": {
    "painted": false,
    "base": "#e5d4b7",
    "preview": "assets/textures/preview/saturn.jpg",
    "color": "assets/textures/saturn.jpg",
    "nativeWidth": 4096
  },
  "Uranus": {
    "painted": false,
    "base": "#bac7cd",
    "preview": "assets/textures/preview/uranus.jpg",
    "color": "assets/textures/uranus.jpg",
    "nativeWidth": 4096
  },
  "Neptune": {
    "painted": true,
    "base": "#4f8dce",
    "preview": "assets/textures/preview/neptune.jpg",
    "color": "assets/textures/neptune.jpg",
    "nativeWidth": 4096
  },
  "Triton": {
    "painted": true,
    "base": "#a8a6a0",
    "preview": "assets/textures/preview/triton.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/triton.jpg"
  },
  "Charon": {
    "painted": false,
    "base": "#858382",
    "preview": "assets/textures/preview/charon.jpg",
    "unit": 29,
    "nativeWidth": 4096,
    "color": "assets/textures/charon.jpg"
  },
  "Pluto": {
    "painted": false,
    "base": "#ccc4b5",
    "preview": "assets/textures/preview/pluto.jpg",
    "unit": 24,
    "nativeWidth": 4096,
    "color": "assets/textures/pluto.jpg"
  },
  "Titania": {
    "painted": true,
    "base": "#9d9d9d",
    "preview": "assets/textures/preview/titania.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/titania.jpg"
  },
  "Oberon": {
    "painted": true,
    "base": "#929292",
    "preview": "assets/textures/preview/oberon.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/oberon.jpg"
  },
  "Пан": {
    "painted": true,
    "base": "#c4c0ad",
    "preview": "assets/textures/preview/pan.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/pan.jpg"
  },
  "Дафнис": {
    "painted": true,
    "base": "#d6d6d6",
    "preview": "assets/textures/preview/daphnis.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/daphnis.jpg"
  },
  "Атлас": {
    "painted": true,
    "base": "#bebaaf",
    "preview": "assets/textures/preview/atlas.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/atlas.jpg"
  },
  "Прометей": {
    "painted": true,
    "base": "#e6e6e6",
    "preview": "assets/textures/preview/prometheus.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/prometheus.jpg"
  },
  "Пандора": {
    "painted": true,
    "base": "#d1d0c7",
    "preview": "assets/textures/preview/pandora.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/pandora.jpg"
  },
  "Янус": {
    "painted": true,
    "base": "#bebbb2",
    "preview": "assets/textures/preview/janus.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/janus.jpg"
  },
  "Эпиметей": {
    "painted": true,
    "base": "#ececec",
    "preview": "assets/textures/preview/epimetheus.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/epimetheus.jpg"
  },
  "Europa": {
    "painted": true,
    "base": "#cdcac2",
    "preview": "assets/textures/preview/europa.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/europa.jpg"
  },
  "Callisto": {
    "painted": true,
    "base": "#9c9790",
    "preview": "assets/textures/preview/callisto.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/callisto.jpg"
  },
  "Ceres": {
    "painted": true,
    "base": "#6b6966",
    "preview": "assets/textures/preview/ceres.jpg",
    "unit": 40,
    "nativeWidth": 4096,
    "color": "assets/textures/ceres.jpg"
  },
  "Vesta": {
    "painted": true,
    "base": "#7d7b77",
    "preview": "assets/textures/preview/vesta.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/vesta.jpg"
  },
  "Rhea": {
    "painted": true,
    "base": "#cdccc4",
    "preview": "assets/textures/preview/rhea.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/rhea.jpg"
  },
  "Мимас": {
    "painted": true,
    "base": "#cacac8",
    "preview": "assets/textures/preview/mimas.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/mimas.jpg"
  },
  "Enceladus": {
    "painted": true,
    "base": "#e6e6e5",
    "preview": "assets/textures/preview/enceladus.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/enceladus.jpg"
  },
  "Miranda": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/miranda.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/miranda.jpg"
  },
  "Ariel": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/ariel.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/ariel.jpg"
  },
  "Umbriel": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/umbriel.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/umbriel.jpg"
  },
  "Tethys": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/tethys.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/tethys.jpg"
  },
  "Dione": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/dione.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/dione.jpg"
  },
  "Iapetus": {
    "painted": true,
    "base": "#b0aaa3",
    "preview": "assets/textures/preview/iapetus.jpg",
    "nativeWidth": 4096,
    "color": "assets/textures/iapetus.jpg"
  }
};
