# Ceti Sandbox · Planet renderer

## Поверхность, флора и сглаживание в этой сборке

Игра работает с локальной Three.js r128. Для запуска распакуйте всю папку CetiSandbox и используйте штатный файл START для своей системы. Для Linux подходит и команда `sh START_LINUX.sh`. Нужен локальный HTTP-сервер, его запускает сценарий. Настройки хранятся в `localStorage` под ключом `os3d` и привязаны к адресу сервера.

### Этапы и проверка

1. **Аудит.** В исходной версии общая карта задавала цвет и высоту на сфере и на вложенных сетках. Уже работали трипланарная проекция, параллакс, карты материалов, два уровня мешей, карточки, тени и отбор по местообитанию. В 34 наземных каталогах каждого мира есть по 30 организмов, 30 пород и 30 формаций. Для проверки откройте `js/atlas.js`, `js/terrain.js`, `js/scatter.js` и манифест нужного мира. Настройки на этом этапе не менялись.
2. **Сглаживание.** В настройках графики появились «Сглаживание» и «MSAA». Оставьте «По качеству» для привязки к пресету. Сравните края диска при смене режимов, поверните камеру, перезагрузите страницу и проверьте сохранённый выбор. MSAA применён к буферу сцены до свечения и тональной компрессии. После коррекции цвета доступны FXAA, SMAA 1x и TAA. При отсутствии поддержки нужного формата WebGL 2 недоступные режимы MSAA заблокированы.
3. **Слои грунта.** При посадке проследите за берегом и крутым склоном. Макрокарта общая с орбитой. Для локальных отложений используются трипланарные проекции, две частоты с шумовым смешиванием и объёмное поле. Цвет, пористость, рельеф, параллакс, шероховатость и блики зависят от дистанции. Заросли и влажность интерполируются по сетке. Порог детализации задаёт пресет.
4. **Типы миров.** Сравните в дневное время Землю, Марс, солёный и ледяной миры, затем осмотрите лавовые разломы ночью. В `surfaceTypes` заданы 34 наземных профиля и 3 профиля гигантов. Смена климата и класса обновляет параметры материала. У гигантов видны облачные течения. Посадка на них сохраняет штатную границу облачного слоя. Дополнительных настроек нет.
5. **Биология.** Проверьте лес, луг и мелководье с разной «Плотностью объектов». На экстремальных планетах переключите «Гипотезы о жизни». В `FieldGrowth.registry` каждый из 34 типов связывает 30 экологических ролей со своей формой роста, расположением побегов и органами. Геометрия строится из сплайнов, поверхностей вращения, листовых пластинок и рекурсивных ветвей. Основа меша общая для экземпляров вида на одном мире. Вершинный шейдер, матрица и параметры экземпляра меняют пропорции, наклон, деформацию, повреждения, окраску и реакцию на ветер.
6. **Геология.** Подойдите к скалам, осмотрите уступы, сростки, жеоды и кальдеры под боковым светом. Минералы зависят от угла напластования, гранности и выветривания. Правила размещения, размеры и параметры препятствий берутся из исходных манифестов. Отдельных настроек нет.
7. **Дальность.** Пройдите мимо группы растений, взлетите на несколько десятков метров и вернитесь. Три уровня индексированных мешей переходят в карточки через дизеринг. Расстояния, плотность и пределы инстансов зависят от пресета. В рабочем потоке из LOD1 запекаются ракурсы с цветом, нормалью и глубиной. При смене набора или seed старый поток останавливается, атласы и пул освобождаются. При ошибке Worker используются сохранённые GLB и исходные карточки с одним ракурсом.
8. **Проверка.** Поочерёдно смените качество на поверхности, вернитесь на орбиту и повторите посадку на другой планете. Для автоматических проверок из папки игры доступны приведённые ниже команды. Новых обязательных зависимостей для самой игры нет.

### Значения пресетов

| Качество | Постобработка | Запрос MSAA | Анизотропия до | Дальность деталей | Дальность LOD | Ракурсы |
|---|---|---|---|---|---|---|
| Низкое / Low | FXAA | выкл. | 2× | 0,55× | 0,66× | 4 × 32² |
| Среднее / Medium | FXAA | 2× | 4× | 0,85× | 0,88× | 4 × 64² |
| Высокое / High | SMAA | 4× | 8× | 1,20× | 1,15× | 8 × 64² |
| Ультра / Ultra | TAA | 4× | 16× | 1,75× | 1,54× | 8 × 64² |

Если устройство предлагает только 4×, автоматический режим может выбрать его вместо 2×. При большой площади кадра автоматический MSAA выключается для экономии памяти. Явный выбор MSAA сохраняет приоритет. Размер плитки ограничен максимальным размером текстуры. Для визуальных карт используются mip-уровни и трилинейная фильтрация. Для упакованных высот, индексов, таблиц поиска, теней и данных симуляции оставлено требуемое алгоритмом чтение. Усреднение старшего и младшего байтов высоты по отдельности повреждает результат.

### Воспроизводимые проверки

Для браузерных тестов нужны Node.js, Playwright и Chromium. Задайте путь к своему Chromium переменной окружения CHROMIUM. Команды для Linux выполняются в каталоге CetiSandbox.

```sh
node tests/habitats.cjs
python3 tests/biospheres.py
CHROMIUM=/usr/bin/chromium node tests/field.cjs
CHROMIUM=/usr/bin/chromium node tests/check.cjs
CHROMIUM=/usr/bin/chromium TIER=balanced TYPES=Earth,habitable,Mars VIEWS=ground LIGHTS=day GLIDE=1 CAPTURES=out node tests/surface.cjs
```

Сценарий Python проверяет исходный запасной набор и использует NumPy и Pillow. Браузерный сценарий `field.cjs` дополнительно проверяет генерацию и запекание в Worker. Значение `medianPrepareMs` в тесте поверхности учитывает подготовку данных на CPU, полный кадр включает также рисование, тени и постобработку.

### Ограничения

TAA использует смещения проекции, угловую репроекцию и ограничение истории диапазоном цветов соседних пикселей. Отдельных векторов движения каждого объекта нет. У быстро движущихся контрастных деталей возможен короткий след. Карточки используют азимутальные ракурсы, поэтому отвесный вид сверху воспроизводят приближённо. Визуальный микрорельеф сохраняет исходную физическую высоту контакта. Снимки в каталоге `tests/captures` и печатный атлас относятся к исходным моделям.

---


## Архивное описание исходной сборки


> Разделы ниже отражают исходную сборку Biospheres. Обновлённые модули разрушения, параметры и результаты проверок описаны в [DESTRUCTION.md](DESTRUCTION.md) и [tests/destruction-results.json](tests/destruction-results.json).

Extract the complete folder and use the original platform launcher (`START_LINUX.sh`, `START_MAC.command` or `START_WINDOWS.bat`). Alternatively start `python3 -m http.server 8000` in this directory and open `http://localhost:8000/`. All game assets are local. File URLs cannot load the workers. Use a WebGL 2 browser for volume textures and a device with float color attachments for the HDR path.

The existing **Графика** selector now offers Авто, Низкое, Среднее, Высокое and Ультра. No menus or gestures were added. Automatic selection never forces Ultra. The global terrain generator, seed handling for continents, physics integrator and collision solver come from the input project. The display of Solar System bodies changes because the input archive contained thumbnail imagery. The measured maps now supply their original geographic coordinates. On generated worlds the same `sd` and `tv` still drive the terrain kernel. Scenery uses separate seeded placement streams.

## What changed

**Atmosphere.** The input used a preset tint in `limbAir`, a size multiplier for each catalogue body, separate haze geometry and different sampling rules for the surface and sky. This produced a saturated outline on Earth and a discontinuity just inside the Martian silhouette. Additional screen haze reduced terrain contrast. The original code could also enlarge a small preview with synthetic fine noise if its full map was missing.

In `js/atmosphere.js` and `js/planets.js`, ground, objects, clouds and the sky call the same front-to-back transfer integral. It models molecular Rayleigh scattering, Henyey–Greenstein aerosol scattering, absorption, exponential density, a spherical solar-column lookup and a finite solar horizon. Multiple scattering is a diffuse approximation. The far side of the atmospheric chord is integrated only where visible. The old haze carrier remains available to the simulation but draws no color. Profile parameters depend on composition, temperature, gravity and pressure. The outer cutoff is a visual scale, distinct from the physical height used by the simulation.

| Atmospheric cutoff | Original High fixture | Revised High fixture |
| --- | ---: | ---: |
| Earth | 7.112% | 3.153% |
| Mars | 7.606% | 1.859% |

These are shell radii above the solid sphere, expressed as fractions of the planet radius. The visible extent varies with sunlight and optical depth. Airless bodies have zero height. Dust, temperate, ammonia, giant and high-gravity profiles share the transfer code.

**Clouds.** The former shell used a surface coverage sample. The current shader integrates a finite interval from either side of the cloud volume. Low stratus, cumulus with convective turrets and upper cirrus have different vertical density profiles. The synoptic field combines observed coverage, advected fronts and the periodic 3D volume. Secondary light samples attenuate the direct beam and terrain receives a projected column shadow. Forward scattering brightens sunlit edges. At low sample counts the shadows and the effective scattering depth are approximations. The solid-looking lower decks of giants combine measured band textures with evolving storms.

**Ground.** The common orbital and surface atlas supplies albedo, biome and elevations. A camera-relative mesh refines toward the viewer and morphs from parent triangles. Local, body-fixed height displacement is rendered in geometry. Near surfaces use triplanar projections, parallax occlusion, slope relief, GGX reflection, normal and roughness maps. Four CC0 ground scans and two aerial scans carry detail between scales. Pressure and material state affect water, dust and frost. Normal and displacement data are packed as linear channels. Surface scans use UASTC Basis files with 12 mip levels. The loader transcodes them to a format supported by the GPU. The planet color mosaics use trilinear filtering and anisotropy. Packed integer height channels are reconstructed without automatic color mip filtering.

**Life and geology.** Instanced indexed GLBs include 17 terrestrial plant forms, eight separate alien morphologies and four stone forms. Worlds must pass the biosphere, solvent, pressure, composition, gravity, temperature, water and light checks. The local biome narrows the species mix. Ground contact follows the displaced triangles. Stones move toward a coarser vertex set. Vegetation blades and woody segments contract or expand during distance transitions. Sun and eye passes use the same deformation under wind. Thin foliage receives transmitted sunlight and a local shadow map. Instance budgets, occlusion range and detail depend on quality. The renderer uses no plant billboards.

**Image.** The composer uses half-float scene and bloom buffers where supported and an 8-bit compatibility path elsewhere. The final pass meters luminance, adapts exposure over time, grades by scene, applies a filmic shoulder, attenuates subpixel aliasing and dithers. High and Ultra can supersample close surfaces within a pixel budget. Lower mobile presets adapt the orbital resolution to measured frame time. Flight retains adaptive resolution.

## Timing

<!-- timings -->
| Preset | Catalogue width limit | Air samples | Base cloud samples | Median frame |
| --- | ---: | ---: | ---: | ---: |
| Low | 1024 | 4 | 5 | 642.1 ms |
| Medium | 2048 | 6 | 9 | 793.3 ms |
| High | 4096 | 10 | 15 | 1415.8 ms |
| Ultra | 8192 | 16 | 26 | 1873.6 ms |
<!-- end timings -->

The table measures the fixed Earth orbital fixture on two virtual CPU cores, using headless Chromium and ANGLE Vulkan SwiftShader. The environment had no hardware GPU. Touch layout, pixel ratio 1, 320 × 320 target, identical camera, HDR and bloom, one initial draw, two warm-ups and seven timed draws with synchronous pixel readback. The renderer uses early exit on opaque clouds. Oblique paths can take additional samples. The width limit applies to Earth and Mars. The focused procedural atlas uses the original device-dependent limit of 4096. Giant maps are bounded by their source resolution.

These are CPU software-rendering timings. They include synchronization, omit live simulation work and cannot establish sustained speed, memory pressure or thermal behavior on a phone. See [raw samples](tests/frame-times.txt). Ultra uses considerable additional memory for the 8K atlas.

## Reproducing the checks

These are developer tests. They require Node with Playwright available and Chromium installed. The fixture binds a temporary loopback HTTP server. `CHROMIUM` may point to a system browser. Set `GPU=native` to omit the software-rendering flags. Check the renderer ID in the benchmark output.

```sh
export CHROMIUM=/usr/bin/chromium CAPTURES=out
mkdir -p out
node tests/check.cjs
node tests/sky.cjs
MOBILE=1 node tests/appearance.cjs
TIER=high FILM=1 SIZE=896 SEEDS=12 TYPES=Earth,Mars VIEWS=reference node tests/planets.cjs
TIER=balanced FILM=1 SIZE=512 SEEDS=12 TYPES=Earth,Mars VIEWS=orbit,terminator,night node tests/planets.cjs
TIER=balanced FILM=1 SIZE=384 SEEDS=3 ATLAS=1024 TYPES=gas,ice,habitable,ocean,ammonia,super,mars,desert,frost,airless VIEWS=orbit,far node tests/planets.cjs
TIER=high SIZE=768 TYPES=habitable,Earth,Mars VIEWS=ground,low LIGHTS=day,terminator,night node tests/surface.cjs
LANDMARKS=1 TIER=high SIZE=768 TYPES=Mars,Earth VIEWS=low LIGHTS=day,terminator,night node tests/surface.cjs
LANDMARKS=1 TIER=high SIZE=768 TYPES=Earth VIEWS=clear LIGHTS=day node tests/surface.cjs
TIER=all SIZE=320 FILM=1 SEEDS=12 TYPES=Earth VIEWS=orbit BENCH=7 node tests/planets.cjs
```

The orbit fixtures use fixed time and lighting, no HUD, and a single subject to isolate the limb. The catalogue uses its existing identity logic. The number 12 in those filenames is a fixture argument. The generated examples use seed 3 and terrain variant 124. The descent test uses controlled lighting at 12.5 km and 1.78 m. Flight adaptation can lower the native drawing buffer below the requested 768 CSS pixels. The standalone gallery reports each file's actual dimensions. Its day flights over Earth and Mars and all six mountain and canyon flights use the final scale of the aerial scans. The other descent tests were recorded immediately before widening the intermediate-distance projection. The walking camera and the detail within 85 m are unaffected. Its original-build frames use the same test camera and the supplied build's renderer. The separate capture archive also contains earlier stage checks made before the new global maps and GLBs were installed.

The final regression run found zero differences across 32,768 shared base-color samples, no elevation sign changes in the terrain check and a maximum 0.489 m CPU/GPU elevation discrepancy across 64 probes. It loaded 29 model types across 87 geometry levels, checked landing and takeoff, four giant sources, 35 haze profiles and 10 HUD viewport sizes. The mobile-emulated reload matched 120 sampled giant appearances and 10 terrain samples. The light versus dense haze test attenuated the sun, ring and moon in the expected direction. The day fixtures drew 3,448 instances on Earth, 664 on Mars and 2,586 on a habitable generated world. Mars admitted zero plant species.

## Remaining limits

* The requested reference images were visible inline. The attachment directory contained only the original project ZIP. The offline viewer supports placing local originals beside the renders. No reference was synthesized.
* The Earth cloud field and specular highlight differ from the reference. Mars shows brighter Tharsis dust deposits. A thin sunlit crescent may remain visible along backlit limbs. Cloud heights use the visually scaled atmosphere and can obscure mountains at 12.5 km. The clear control disables cloud density only for that test. At ground level, branch silhouettes and repeated plant shapes remain distinguishable. At intermediate altitude some surfaces look soft. Stills cannot rule out every temporal artifact or LOD transition.
* Ten catalogue bodies have full color mosaics. The 23 remaining satellites and minor bodies only have the supplied previews. Their missing full maps no longer trigger a synthetic repaint. Terrain where global height data are absent uses image-derived relief. Earth ocean depths are approximate and local sub-grid landforms are illustrative.
* The rendering checks do not establish parity with commercial PC renderers. Image quality and sustained Medium performance on physical phones remain to be evaluated.
* Read [ASSETS.md](ASSETS.md) for all new sources, license notices, the exact failed downloads and the legacy redistribution caveats. The original REPORT.md, VERIFICATION.md and CHECKSUMS.txt describe earlier builds. SHA256SUMS.txt covers this release.
