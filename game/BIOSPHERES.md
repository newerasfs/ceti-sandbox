# Ceti Sandbox | Planetary field survey

The 34 solid-surface catalogs provide **3,060 separate GLBs**, split evenly across organisms, rocks and landforms. Each has a transparent PNG preview. Each catalog includes one impostor sheet, three material maps and a manifest. No placeholder assets are included.

Gas, ice and oceanic giants have **zero** surface catalogs, specimens and ground instances. The flight controller keeps their optical cloud boundary and weather. It bypasses the terrain map and model loader even in reconstruction mode.

## Play

Extract the complete archive. Use the existing Windows, Linux or Mac launcher in the game folder, or run `python3 launch.py` or `node launch.cjs`. The game uses a local HTTP server. A browser file URL cannot load the game. Existing save and settings keys, time controls, flight controls and simulation units are unchanged.

Choose a planet and enter surface view. The Russian loading indicator counts the files in the current landscape. Under **Настройки**, **Плотность объектов** controls density including an off setting. **Графика** controls overall quality. **Гипотезы о жизни** enables speculative reconstructions in environments that fail the original terrestrial viability test. This option starts enabled to make all catalogs explorable. The flight readout says **Реконструкция** on these visits. Disable that option to see the geology alone on hostile bodies. The coordinate dialog also identifies the hypothesis mode.

Open **Field-Atlas.pdf** to compare specimens. Each plate has three numbered sections corresponding to the ordinal suffixes in its manifest. Artwork is scaled to fit each cell. The numbers below the pictures give model heights in metres.

## Project analysis and interpretation

The game uses classic browser scripts, Three.js r128, custom GLSL, a CPU terrain kernel shared with workers, a geographic atlas, and a local ground mesh. The original seven model packs provide 17 terrestrial plants, eight alien plants and four stone families. The original packs remain available to the compatibility test. Live placement uses the climate-filtered catalogs exclusively. Their numbers are excluded from the new totals. Thermal evolution, atmospheric optics, tidal simulation, body collisions, terrain edits, planet creation and the camera remain in the original game.

The field catalogs cover the 15 solid-surface keys of `LK` and all 17 keys of `WORLD_TYPES`. Named variants take priority over a changing thermal classification. Catalogued Io has its own volcanic profile and present-day Marine-class Earth has its own temperate profile. A change to Earth's climate class selects the new class. The six creation choices are physical body kinds. The 35 Titan haze presets, dry provinces, rock swatches, stars and random generation seeds modify the resulting environment rather than creating further planet classes.

The game computes gravity as mass in Earth masses divided by squared radius in Earth radii. Its local profile limits effective gravity to 0.025–50 g and effective pressure to 0–12 bar. The underlying body can exceed those limits. Wet climate transitions occur near 235, 270, 325 and 400 K with 2 K hysteresis. Temperate ocean coverage thresholds are 0.2, 0.5 and 0.9. Radius separates the largest ocean worlds. The dry branches use pressure, kind, temperature, size and melt state. Stellar flux follows inverse square distance. The brightest star maps 2,700–9,300 K into a bounded spectral index. Temperatures, water inventories, atmospheric composition, pressure and stars can all change in play.

## Completion checklist

Each row includes **90 GLBs, 90 transparent PNGs, one PNG atlas, albedo, normal and roughness textures and one JSON manifest**. The g, bar and K values are reference conditions used to design the assets. The game samples the current planet at runtime.

| World ID | Flora | Minerals | Formations | Files | Placeholders | g | bar | K | Solvent or refuge |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `earth` | 30 | 30 | 30 | 185 | 0 | 1 | 1 | 288 | water |
| `super_earth` | 30 | 30 | 30 | 185 | 0 | 2.26 | 1.8 | 269 | pore water |
| `island` | 30 | 30 | 30 | 185 | 0 | 0.83 | 1.12 | 296 | water |
| `lacustrine` | 30 | 30 | 30 | 185 | 0 | 0.76 | 0.91 | 284 | fresh water |
| `marine` | 30 | 30 | 30 | 185 | 0 | 1.05 | 1 | 289 | seawater |
| `oceanic` | 30 | 30 | 30 | 185 | 0 | 1.26 | 1.3 | 292 | seawater |
| `superoceanic` | 30 | 30 | 30 | 185 | 0 | 1.67 | 2.1 | 298 | seawater |
| `venusian` | 30 | 30 | 30 | 185 | 0 | 0.91 | 92 | 735 | hypothetical cloud droplets |
| `martian` | 30 | 30 | 30 | 185 | 0 | 0.38 | 0.006 | 213 | protected brine |
| `titan_like` | 30 | 30 | 30 | 185 | 0 | 0.138 | 1.5 | 94 | methane and ethane |
| `glacial` | 30 | 30 | 30 | 185 | 0 | 0.93 | 0.84 | 258 | seasonal meltwater |
| `hothouse` | 30 | 30 | 30 | 185 | 0 | 1.16 | 3 | 347 | hot water |
| `frozen` | 30 | 30 | 30 | 185 | 0 | 0.62 | 0.21 | 198 | subglacial water |
| `lava` | 30 | 30 | 30 | 185 | 0 | 1.22 | 0.3 | 1640 | former water refugia |
| `desert` | 30 | 30 | 30 | 185 | 0 | 0.73 | 0.42 | 323 | groundwater |
| `airless` | 30 | 30 | 30 | 185 | 0 | 0.17 | 0 | 218 | sealed subsurface ice |
| `locked` | 30 | 30 | 30 | 185 | 0 | 1.1 | 0.98 | 278 | water |
| `beltsea` | 30 | 30 | 30 | 185 | 0 | 0.89 | 0.9 | 282 | water |
| `brine` | 30 | 30 | 30 | 185 | 0 | 0.58 | 0.055 | 252 | chloride brine |
| `mixed` | 30 | 30 | 30 | 185 | 0 | 0.96 | 0.97 | 243 | 23% ammonia in water |
| `ammonia` | 30 | 30 | 30 | 185 | 0 | 0.79 | 1.29 | 207 | 32.5% ammonia in water |
| `azure` | 30 | 30 | 30 | 185 | 0 | 0.92 | 1 | 294 | carbonate seawater |
| `scarlet` | 30 | 30 | 30 | 185 | 0 | 1.25 | 0.95 | 285 | NaCl and MgCl2 brine |
| `olive` | 30 | 30 | 30 | 185 | 0 | 1 | 1.04 | 287 | phosphate-rich shallows |
| `purple` | 30 | 30 | 30 | 185 | 0 | 1.04 | 1.07 | 297 | anoxic sulfide water |
| `copper` | 30 | 30 | 30 | 185 | 0 | 1.13 | 1.18 | 302 | acidic copper waters |
| `saffron` | 30 | 30 | 30 | 185 | 0 | 0.95 | 1.21 | 310 | sulfate lakes |
| `indigo` | 30 | 30 | 30 | 185 | 0 | 1.34 | 1.37 | 283 | methane seep seawater |
| `jade` | 30 | 30 | 30 | 185 | 0 | 0.94 | 1.09 | 291 | alkaline carbonate water |
| `rose` | 30 | 30 | 30 | 185 | 0 | 0.87 | 0.96 | 289 | chloride brine |
| `rust` | 30 | 30 | 30 | 185 | 0 | 1.23 | 1.2 | 277 | iron-rich water |
| `opal` | 30 | 30 | 30 | 185 | 0 | 1.17 | 1.02 | 290 | lime-rich seawater |
| `ink` | 30 | 30 | 30 | 185 | 0 | 1.09 | 1.14 | 293 | organic-rich anoxic water |
| `io` | 30 | 30 | 30 | 185 | 0 | 0.183 | 0 | 115 | former sheltered fluid |

## File layout

```text
CetiSandbox/
  index.html, interface.html, css/style.css, sw.js
  js/
    bodies.js, data.js           existing classifications and presets
    terrain.js                   local ground and water
    scatter.js                   FieldModels, SurveyScatter, CanopyShadow
    controls.js, settings.js     lifecycle, contact test, graphics choices
    species.js                   original catalog
  assets/
    models/                      original seven GLB packs
    planets/<world>/
      manifest.json
      flora/<world>_flora_001.glb and .png
      rocks/<world>_rocks_001.glb and .png
      formations/<world>_formations_001.glb and .png
      textures/albedo.png, normal.png, roughness.png
      textures/impostors.png
  data/planet_biospheres.json    consolidated rules, entries and rationales
  tools/biospheres/
    catalog.py                   profiles, habits, processes and mineral tables
    shapes.py, architecture.py   offline morphology and lithology
    ecology.py                   biome rules, textures and material responses
    mesh.py                      glTF writer and sprite rasterizer
    build.py                     deterministic catalog compiler
    plates.py                    printable field atlas
  tests/
    biospheres.py, habitats.cjs, field.cjs, surface.cjs, check.cjs
  BIOSPHERES.md, Field-Atlas.pdf, TREE.txt, SHA256SUMS.txt
```

## Loading and placement

The compiler emits both the aggregate JSON and independent manifest slices. The runtime only requests the current slice. `FieldModels` loads six models at a time, verifies the streams, shares the decoded arrays and loads the four textures. The service worker caches requested files for later offline visits. Leaving a body aborts its pending loads, releases decoded arrays and textures, and disposes the instanced meshes, shadows and materials. The disk cache persists. Failed models log their ID and are skipped. A failed atlas keeps medium-distance meshes available.

`SurveyScatter` streams seeded 16, 80 and 336 metre cells. The center selects a weighted species pool. Each root must pass the habitat rules again on the local mesh. The tests combine atlas material, interpolated wetness and terrain edits, temperature, humidity, slope, latitude, elevation, vents and terminator light. Rare patches on a boundary can be missed if the cell center belongs to another biome. The snow mask is conservative near the visible snowline. Frost and polar deposits have their own specimens.

Only designated worlds allow vegetation on sheltered shelves. A coastal mask, a noise gate and a wind exposure proxy restrict the area. Depth starts at 12 cm and ends at 1.5 m for reefs or 3.8 m for rafts. Visible aquatic colonies are positioned at the water interface. The game has no seabed exploration or wave-resolving hydrodynamics. Bare water remains free of ground props.

Architecture varies by world through branching order, joint placement, support thickness, lobes, fronds, tissue and mineral fabric. Each archetype has its own palette, dip, transmission and roughness. The shader uses derivative-based normal mapping, baked vertex shading, approximate backlighting, a rim term and a weak night emission for selected hypothetical luminous colonies. These are real-time approximations.

The engine culls cells against the frustum, retains a buffer beyond the active area and fills instanced draws incrementally. Mesh, reduced mesh and atlas cards use complementary screen-space dither intervals. A history-dependent threshold reduces oscillation between detail levels. Distance, age and the number of available draw slots control coverage. Large nearby objects use approximate horizontal swept collision tests with a height cutoff. Small cover remains traversable.

## Add content

1. To change one asset, edit its entry in `tools/biospheres/catalog.py` and its shape in `shapes.py`. For a new asset, append a row to the corresponding category and implement the additional index in its offline builder. Keep existing indices stable. Add the relevant mineral association or flora pool in `ecology.py` and extend the corresponding index logic. Update the compiler's 90-entry assertion and the fixed 30-item plate layout when expanding the sets. The current 16 by 8 atlas has 38 free slots per planet.
2. To add a planet, append a profile in `worlds` and its matching trait tuple in `traits`. Register the ID in `ecology.profiles` and select architecture and lithology. Set the reference environment, liquid, palette, cover curve and scientific context. Add the variant to `WORLD_TYPES` or register the physical class in the existing game classifier. A variant ID is used verbatim. Climate labels are lowercased with spaces and hyphens replaced by underscores and a final `_world` removed.
3. From the game folder run `python3 -B tools/biospheres/build.py earth` for one catalog, substituting its ID, or omit the ID to rebuild all in order. NumPy and Pillow are required. Run `python3 -B tools/biospheres/plates.py` with ReportLab installed for the print index. The launchers never call these tools.
4. Keep glTF positions in metres, Y up, with the base at zero. Each GLB contains the detailed mesh, the reduced mesh and a unit billboard in three scenes. Mesh names are the ID followed by `-0`, `-1` or `-2`. Supply indexed triangles with separate tightly packed POSITION, NORMAL, COLOR_0, TEXCOORD_0 and _TISSUE streams using the exporter. For edited art, preserve or regenerate the matching atlas tile and card dimensions. The dedicated decoder supports this static format only.
5. The manifest contains `profile`, `rules`, `albedo`, `normal`, `roughness`, `atlas` and ordered `assets`. Each entry supplies its name, ID, category, paths, height, card dimensions, scale range, rationale and spawn rules. Use `spawn.biomes` for the whitelist, `cluster` for group size and `spacing` for same-species separation within a cell. Density is a relative weight. Altitude, light and humidity are normalized optima. Temperature and tolerance use kelvin. Slope uses degrees with a precomputed cosine. Collision is a radius per metre of height. The ordinal in the manifest determines the atlas slot.
6. Rerun the tests and refresh checksums after changing generated files. Bump the service-worker cache version for a distributed update.

## Scientific scope

The designs use terrestrial analogs, physical constraints and the game's own climate and materials data. Only terrestrial organisms are known. Alien physiology, pigmentation and productivity are design hypotheses. No metabolism has been demonstrated in liquid methane or concentrated ammonia. Aerial communities would need suitable temperature, buoyancy and solvent activity. A molten or airless surface cannot host an exposed terrestrial forest. In these cases the reconstruction shows a possible sheltered habitat, a cooler epoch or a counterfactual community at the accessible survey location. It does not change the simulation's habitability, heat or chemistry.

The geology uses representative mineral associations and processes. The models are surface features. A crater rim or cave can be seen as relief, but does not excavate the simulation mesh. Local groundwater, underground life, atmospheric circulation around each particle, mineral stability, UV flux and radiation dose are not resolved independently. The single-view impostors and simple collision volumes can differ from silhouettes at close range. Some related worlds share growth habits or geological processes. The geometry check only identifies exact matches of normalized vertex streams.

Useful background includes the NASA Solar System overviews of [Titan](https://science.nasa.gov/saturn/moons/titan/facts/), [Io](https://science.nasa.gov/jupiter/moons/io/facts/), [Venus](https://science.nasa.gov/venus/venus-facts/) and [Jupiter](https://science.nasa.gov/jupiter/jupiter-facts/), the [USGS volcano glossary](https://www.usgs.gov/programs/VHP/volcanoes-glossary), and Kiang and colleagues on [stellar spectra and photosynthetic pigments](https://doi.org/10.1089/ast.2006.0108). These are background references for the mechanisms. The invented species and their exact numerical growth curves have no observational calibration.

## Verification

Run the following checks from the game folder. The browser fixtures use Node.js, Playwright and a local Chromium executable. They use a temporary loopback HTTP server and suppress service workers.

```sh
python3 tests/biospheres.py
node tests/habitats.cjs
export CHROMIUM=/usr/bin/chromium
node tests/field.cjs
DESKTOP=1 node tests/check.cjs
GLIDE=1 TYPES=Earth,Polar,Sea,Mars,habitable TIER=balanced VIEWS=ground SIZE=480 LIGHTS=day node tests/surface.cjs
```

### Test scope

- The offline check covers all 34 manifests and 3,060 GLBs. It checks height, pivot, finite streams, normal lengths, indices, atlas cells, PNG transparency, biome constraints and agreement with the aggregate JSON.
- The loader fixture creates 9,180 detail geometries, simulates a failed request and changes planets during loading. It also checks the absence of surface requests and instances in the three giant classes.
- The surface fixture captures selected landings, checks polar and ocean placement and probes available obstacles. GLIDE samples object coverage and LOD history over 90 camera steps. See `tests/captures` for sample frames.
- The browser fixtures use software rendering. A hardware frame-rate target, on-device mobile performance and a visual walk through every habitat remain unverified. Rapid teleports, density changes and large terrain edits can still rebuild a visible set. Cards use one view per model. The same archetypal motifs recur among related species.

### Recorded checks

The updated models average 1,756 triangles at high detail and 721 at medium detail. No two normalized high-detail vertex streams matched. The loader test successfully switched between 34 packs, disposed the old model maps and skipped one simulated missing file. Gas, ice and oceanic giants made zero field requests on the tested orbit and entry paths.

The synthetic habitat tests cover all 34 world profiles. Twelve permit a coastal pool. None permit deep or highly exposed water. The browser test recorded 217 snow instances and zero flora at 86° S on Earth. It recorded zero instances at 0°, 155° W. Other captures show the Earth meadow, Mars with hypothetical life enabled, and a wet exoplanet. The captures illustrate the placement tests during development. The final understory detail pass changed some mesh silhouettes.
