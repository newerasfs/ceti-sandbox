> Документ исходной версии. Текущие результаты приведены в [UPDATE.md](UPDATE.md), каталог карт находится в [MAPS.md](MAPS.md).

# Ceti Sandbox · World generation and rendering

> Разделы ниже отражают исходную сборку Biospheres. Обновлённые модули разрушения, параметры и результаты проверок описаны в [DESTRUCTION.md](DESTRUCTION.md) и [tests/destruction-results.json](tests/destruction-results.json).

Extract the entire folder and start the launcher for your operating system. The game runs from its local web server. The interface and the player guide in README.txt are in Russian. REPORT.md and CHECKSUMS.txt describe the earlier build. SHA256SUMS.txt covers this build.

## Планеты в этой сборке

### Как воспроизвести

Запустите команды из папки игры. Для тестов нужны Node.js, Playwright и Chromium. При использовании браузера Playwright можно убрать `CHROMIUM`. В самой игре этих зависимостей нет. Папки для снимков лучше создавать вне каталога игры.

```sh
export CHROMIUM=/usr/bin/chromium
DESKTOP=1 CAPTURES=../desktop node tests/check.cjs
CAPTURES=../touch node tests/check.cjs
MOBILE=1 CAPTURES=../mobile node tests/appearance.cjs
DESKTOP=1 SIZE=352 CAPTURES=../worlds node tests/planets.cjs
DESKTOP=1 SIZE=352 TYPES=opal,beltsea,airless SEEDS=1,2,3,4,5,6 CAPTURES=../extra node tests/planets.cjs
DESKTOP=1 SIZE=460 TYPES=gas,ice SEEDS=17,9,14 VIEWS=rings CAPTURES=../rings node tests/planets.cjs
MOBILE=1 SIZE=258 SEEDS=2 TYPES=gas,ice,habitable,ammonia,super,mars,desert,ocean,frost,airless VIEWS=orbit,north,south,seam,far,close,crescent CAPTURES=../mobile node tests/planets.cjs
BENCH=7 SIZE=256 TYPES=gas,ice,habitable,ammonia,super,mars,desert,ocean SEEDS=2 node tests/planets.cjs
```

* `tests/planets.cjs` выводит параметры каждого кадра. Камера, освещение и время фиксированы. Снимки используют игровые материалы WebGL и карту 1024 × 512 для процедурной суши. Разрешение карты задаётся переменной `ATLAS`. В отдельном тесте `check.cjs` проверяется штатная загрузка 4096 × 2048 через фоновые потоки.
* Для атласа выбраны шесть значений sd на группу. В тесте tv = (37 × sd + 13) mod 240. Для гигантов подобраны примеры всех одиннадцати палитр. В группе аммиачных миров чередуются два состава воды с аммиаком. В группе суперземель каждый третий пример содержит много водорода. В игре классы и условия меняются со временем.
* При перезагрузке страницы и повторном создании тел по sd совпали палитры, параметры облачных поясов, вихрей, полярных областей и оттенки колец у 60 газовых и 60 ледяных гигантов. Для двух каменистых тел проверены высоты с обеих сторон меридиана 180° на пяти широтах. Игра по-прежнему генерирует новую систему при случайном запуске.
* В режимах обычного и сенсорного ввода прогнаны проверки посадки и взлёта, колец, координат, расположения интерфейса в десяти размерах окна и орбит в системах с чёрными дырами. Проверены 128 отсчётов на стыках полос карты 4К. В 64 точках высоты на CPU и GPU различались менее чем на полметра после округления до метра. Граница воды и суши совпала во всех пробах.
* В Chromium с эмуляцией Pixel 5 сняты 70 кадров для десяти типов. Проверены крупный и дальний планы, вид с орбиты, оба полюса, меридиан 180° и серп. При повороте на 0,001 радиана на дальнем плане среднее абсолютное изменение внутри диска составило от 0,07 до 1,03 уровня из 255 на канал. Это проверка короткого движения при замороженной погоде.
* В орбитальных кадрах при sd 2 видимый край дневного ореола на пяти целевых типах находился на 5–6% радиуса за поверхностью. Измерена медиана по 69 радиальным лучам с порогом 6 уровней над фоном хотя бы в одном канале. У безвоздушного тела и на противоположной стороне ночного полушария сигнал за диском оставался ниже порога.
* У ледяных полей узкий порог шума давал тёмные замкнутые линии. Цвет теперь зависит от областей льда и вкраплений разного размера. В океане цвет зависит от глубины и шельфа, рельеф бассейнов формирует трёхмерный шум. Зелёный фрагмент на ночном краю удалось воспроизвести на ледяном гиганте и изолировать при отключении полярного сияния. Теперь ширина свечения учитывает размер пикселя, а косой луч затухает в атмосфере. Исправления относятся к генератору. Имена из снимков не использовались как условия.

### Время отрисовки

Сравнение в локальном Chromium со SwiftShader, с сенсорным вводом. Для обеих версий использовались одинаковая сцена, sd 2, tv 87 и буфер 256 × 256. Приведена медиана семи отрисовок после прогрева с синхронным чтением пикселей. Полный интерфейс, физика и расчёт карты в замер не входят.

| Сцена | Исходная версия, мс | Новая версия, мс |
|---|---:|---:|
| Газовый гигант | 214,6 | 220,1 |
| Ледяной гигант | 226,6 | 216,9 |
| Обитаемый мир | 498,7 | 328,1 |
| Аммиачный мир | 408,1 | 345,0 |
| Суперземля | 528,0 | 345,4 |
| Марсоподобный мир | 366,3 | 337,0 |
| Пустынный мир | 359,6 | 366,3 |
| Островной мир | 434,2 | 389,4 |
| Среднее восьми медиан | 379,5 | 318,5 |

В этом прогоне время увеличилось на 2,6% для газового гиганта и на 1,9% для пустыни. Результаты зависят от загрузки машины. Эмуляция проверяет мобильный путь шейдеров и компоновку интерфейса. Частота кадров на физическом телефоне и работа в Safari не проверялись.

---

Следующие разделы сохраняют описание проверок предыдущей сборки. Значения для старых шейдеров и комплект карт относятся к той версии. В текущем архиве есть миниатюры 512 × 256 для всех четырёх гигантов. Если доступна полноразмерная карта, тест проверяет её выбор и размеры. Палитры процедурных гигантов задаются в `js/bodies.js`.

## Обновление текстур в предыдущей сборке

* Игра рассчитывает рельеф и биомы выбранного процедурного мира в разрешении 4096 × 2048 при поддержке 4К на устройстве. Для каждого из 8 388 608 отсчётов вычисляются высота, горные гряды, эрозия и условия для растительности. На безатмосферных телах добавлены мелкие ударные кратеры. В шейдере уточнены светотень, границы растительности и снега, окраска шельфа и глубокого океана.
* На время подготовки используются карты 512 × 256 и 1024 × 512. Обработка идёт полосами по 32 строки в фоновых потоках. Проверены переход от уже загруженной карты 512 к 4096, размеры обеих текстур и совпадение 128 отсчётов на границах полос с прямым вычислением. На тестовой машине подготовка 4К из предварительной карты в режиме с сенсорным вводом заняла 5,62 с. На других устройствах время зависит от процессора и нагрузки.
* У газовых и ледяных гигантов уменьшена частота поясов, смягчены границы вихрей и убраны резкие высокочастотные полосы. Карты реальных гигантов сохраняют исходное разрешение. Для одной экзопланеты с картой Сатурна средняя абсолютная разница яркости соседних строк в пробе шейдера 256 × 128 снизилась с 26,72 до 1,72 из 255 при одинаковых параметрах камеры и генерации. Измерение относится к цвету облачного слоя до освещения.

## 1. Dense Titan-like worlds

Open **Создать**, choose **Титаноподобная** under **Класс**, then use **Дымка**. The first entry randomizes the profile. Seven aerosol palettes each have five optical depths, with different pressure, cloud cover, circulation and liquid basin levels. The Solar System's Titan retains its own settings. The atmospheric editor and simulated gas loss can still change a world's initial conditions.

The automated fixture constructed all 35 profiles on a one-Earth-mass, one-Earth-radius body. Initial pressure spanned 1.15–2.60 bar. Direct overhead transmission in the green channel ranged from 0.148% to 18.0% before cloud cover. This measures the optical model, independently of display exposure.

In a second test, the game rendered the same 512 × 256 sky with and without each celestial object. The lighter amber profile showed peak 8-bit channel changes of 12 for the moon, 20 for the rings and 61 for the sun. Under the densest amber profile those peaks fell to 0, 1 and 0. Angle, weather and orbital position still affect visibility.

## 2. Black holes and compact systems

The only disk palette now progresses from blue through white to amber and red. The creator ignores legacy hue overrides. All 512 sampled colors had ordered RGB channels. None had a green peak or a purple trough. The disk, critical curve and far flare share the temperature ramp.

The generator starts at 0.59 times the irradiation reference distance and requests successive semimajor axis ratios of 1.17–1.29. The former generator started at or beyond 1.6 times that distance and used ratios of 1.36–2.38. The generator expands individual gaps as needed for periapsis, physical clearance and mutual Hill separation. The three seeded touch-mode cases gave the following results.

| Host mass in solar masses | Planets | First orbit in AU | Minimum gap in mutual Hill radii |
|---:|---:|---:|---:|
| 8 | 6 | 0.935 | 9.00 |
| 5,000 | 9 | 8.895 | 60.79 |
| 100,000 | 8 | 25.381 | 115.52 |

Every first orbit was less than half the previous starting distance. These checks cover initial orbital geometry. They do not predict long-term stability.

The resolved image uses a Schwarzschild ray table with up to 2,048 impact parameters and 160 angular samples, improved disk shear, inner-edge emission, Doppler beaming and filtering around the lens. With a projected radius of 28.04 pixels, the touch test showed the resolved disk with its flare off. At 0.016 pixels, the disk was hidden and the stellar glare was active with gain 0.660. The handoff fades over a 1.1–6 pixel radius range.

## 3. Flight controls

The supplied screenshot has no marked defect. The fix addresses the floating flight panel, joystick clearance, coordinate wrapping and a speed readout that displayed a limit even at rest. In compact landscape the time control and flight panel share a bottom baseline. The joystick hit area follows its visible circle. **Лимит** shows the selected maximum speed. Latitude and longitude have separate lines.

The ringed-giant fixture opens the coordinate dialog and the ring observation controls, closes both and takes off. It checks visibility, control bounds, pairwise overlap, text overflow, corner alignment and cleanup after takeoff. It also tests the widest negative coordinate strings and the maximum speed. The viewport set covers 1280 × 587, 1215 × 500, 884 × 364, 720 × 340, 640 × 320, 568 × 320, 524 × 272, 390 × 844, 320 × 568 and 1280 × 720 CSS pixels.

## 4. Flora

The 16 new forms include reeds, papyrus, firs, dwarf pines, water-storing plants and light-collecting leaves. Moisture, coast proximity, altitude, temperature, wind and stellar spectrum affect their distribution. Earth uses the terrestrial families. Generated habitable worlds also have the alien forms. The test built all 32 near and medium detail meshes, checked finite vertex positions and indices, and landed in a populated forest.

## 5. Gas exoplanets

Gas giants use Jupiter or Saturn. Ice giants use Uranus or Neptune. The bundled original JPEGs come from CelestiaContent revision 85134337e37480251055615bc1a3ead763c64312. Credits, source URLs and licenses appear in assets/CREDITS.txt. The Uranus, Pluto and Charon assets carry CC BY-NC-SA 3.0 restrictions. Check all asset terms before redistribution.

The browser loaded Jupiter, Saturn and Uranus at 4096 × 2048 and Neptune at 2048 × 1024. The shader warps the sample coordinates on a sphere. It reads the native texture with seam-aware gradients, mipmapping and up to 8× anisotropy. No reduced intermediate image is baked into the exoplanet. The display still follows the selected graphics quality and device limits.

Four noise octaves rank storm candidates. Two four-octave shader fields control circulation and belt placement, with finer streaks and spiral storm interiors. We rendered a full longitude and latitude grid with the actual weather function and changed one input per pass. The table counts pixels where an RGB channel changed by more than one 8-bit step out of 32,768 samples on a Saturn-based exoplanet.

| Change to the test shader | Touch | Desktop |
|---|---:|---:|
| Reduce the cascades from four octaves to one | 9,158 | 9,166 |
| Disable the original map | 32,768 | 32,768 |
| Disable the vortices | 357 | 403 |

These comparisons establish that the map, higher octaves and storms contribute to the rendered colors. They are not measurements of photographic realism.

## 6. Orbit to ground

**Посадка** preserves the point directly below the camera, including water or the night side. Tap the coordinates and choose **Найти площадку** to request a different landing site. Gas and ice giants stop in the optical cloud layer.

The globe, surface mesh and collision sampler use the same body-fixed signed height chart and sea level. The two material paths share the terrain and habitat textures, base color function, ice, slope shading and water highlights. The local mesh adds small-scale relief with a shoreline constraint.

* On one generated temperate world, 4,096 distributed samples gave zero land–water disagreements. The underlying height matched the atlas plus the terrain edit residual within 0.000001 m.
* The GPU sampled the packed height texture at 64 positions, including both sides of the longitude seam. The maximum difference from the CPU was 0.51 m or less, including rounding the GPU output to whole metres. No elevation signs flipped.
* The ground and orbital materials used the same texture and parameter objects. Comparing their unlit base colors at 32,768 identical coordinates and sample footprints gave zero differing RGB samples.
* A forest landing preserved the camera's body-fixed direction within 1e-8 in unit-vector distance and ended 1.78 m above the local surface. The ringed giant reached the same offset above its cloud reference level.

The alignment claim covers coordinates, mapped geography and base color. Perspective, atmospheric path length, evolving weather, water reflections, plant geometry and close-range relief change the final pixels. The tests do not cover every planet seed or transient collision effect.

## 7. Regional biomes

Continuous moisture, elevation and cold exposure fields drive soil color, erosion and plant placement. The coordinate dialog reports the local region. The sampled temperate planet contained six land biomes plus sea. Touch-mode counts were 234 wet forest, 617 meadow, 54 wetland, 392 semi-desert, 145 tundra, 808 highland and 1,846 sea. Barren and methane worlds have their own surface types. Climate and water inventory determine which habitats are possible.

## Reproducing the checks

The game needs no npm packages. Only the optional browser tests require Playwright and Chromium. Run these commands from the extracted game folder with Playwright available to Node. Omit CHROMIUM when using Playwright's own browser.

```sh
CHROMIUM=/usr/bin/chromium node tests/check.cjs
DESKTOP=1 CHROMIUM=/usr/bin/chromium node tests/check.cjs
CHROMIUM=/usr/bin/chromium node tests/sky.cjs
sha256sum -c SHA256SUMS.txt
```

Set CAPTURES to an output directory for screenshots. The harness serves the local files on a temporary loopback port and blocks service workers so that cached assets cannot mask a change. The supplied archive contains previews for many other Solar System maps. Absent optional full-size files fall back to the existing procedural reconstruction. The earlier gas tests required all four full-size files to load. The current version checks the available maps and the preview fallback.

Checks ran on Linux with Node 24.22.3, Playwright 1.62.1 and Chromium 156 using SwiftShader. The browser exercised coarse-pointer and desktop render paths. Device performance, physical Android cutouts and iOS Safari remain untested. Exact sample counts can vary with renderer, graphics tier and simulation timing.
