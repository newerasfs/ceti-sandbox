> Документ исходной версии. Текущие результаты приведены в [UPDATE.md](UPDATE.md), каталог карт находится в [MAPS.md](MAPS.md).

# Renderer assets

This inventory covers the new renderer. The original catalogue and notices remain in [CREDITS.txt](assets/CREDITS.txt). Source URLs, byte counts and SHA-256 are in [the transfer log](tools/source-log.tsv). The game reads local files. The release excludes raw working copies, the encoder binary and intermediates. From the project root, create `assets/sources` and use `python3 tools/source.py tools/<list>.txt` to retrieve originals from the lists in `tools`.

## Global data

* [Solar System Scope, INOVE](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 8192 × 4096 Earth day, cloud, night and specular maps and Mars mosaic are from `worlds.txt`. Specular TIFF converted to a grayscale JPEG. A 2048 × 1024 grayscale cloud derivative supplies the advected fronts on generated worlds. The 8K Mercury, Moon and Venus maps, 4K Venus atmosphere and 2K Uranus are from `planets.txt`. The Uranus preview was replaced with a reduced copy of the CC BY map.
* [NASA Earth Observatory](https://earthobservatory.nasa.gov/), Jesse Allen, GEBCO_08, GEBCO/BODC, IHO and IOC. Earth elevation at 5400 × 2700. [GEBCO terms](https://www.gebco.net/data-products/gridded-bathymetry-data/gebco-terms-of-use). Heights and synthetic depths below the mask are for visualization, unsuitable for navigation.
* NASA Mars Global Surveyor, Mars Orbiter Laser Altimeter, Neumann et al. (2003), distributed by the [Generic Mapping Tools data service](https://oceania.generic-mapping-tools.org/server/mars/mars_relief/mars_relief_04m_p/). Public NASA science data. Two pixel-registered 4 arcminute JP2 tiles, Gaussian filtered by GMT. `tools/elevation.py` joins west to east, decodes the scale of 0.5 m and the 6000 m offset, rounds to metres, and writes north-up signed little-endian 16-bit `mola.i16` at 5400 × 2700. The decoded range is −8270 to 21086 m. [NASA use guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/).
* CelestiaContent revision 85134337e37480251055615bc1a3ead763c64312. Unmodified Jupiter and Saturn JPEGs by Askaniy Anpilogov et al. under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), Neptune by ItzImcool et al. under CC BY 4.0. Titan by Askaniy Anpilogov, Pedro Garcia, AstroChara et al. under CC BY 3.0, transcoded to JPEG. See individual entries and the mission and instrument attributions in the original credits. None of the authors or agencies endorse this project.
* No rights to unrelated items from the input ZIP have been changed. In particular its Pluto and Charon previews carry noncommercial share-alike restrictions and the original credits flag some satellite maps without explicit licenses. This build retains them as user-supplied content. Commercial redistribution of the whole sandbox has not been cleared.

## Scans and meshes

[Poly Haven](https://polyhaven.com/license) releases the assets below under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See `tools/library.txt` and `tools/aerial.txt` for direct data URLs. Geometry is normalized to local space with vertex pigment sampled from the diffuse photographs. The runtime does not need Blender or any third-party model service.

| Resource | Artist |
| --- | --- |
| [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) | Amal Kumar |
| [Coast Sand 01](https://polyhaven.com/a/coast_sand_01), [Snow 02](https://polyhaven.com/a/snow_02), [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02), [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | Rob Tuytel |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04), [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), [Nettle Plant](https://polyhaven.com/a/nettle_plant) | Rob Tuytel and Rico Cilliers |
| [Tree Small 02](https://polyhaven.com/a/tree_small_02) | Rico Cilliers |
| [Moon Rock 01](https://polyhaven.com/a/moon_rock_01) | Greg Zaal, Rico Cilliers, Jenelle van Heerden and Dario Barresi |
| [Rock 07](https://polyhaven.com/a/rock_07) | Jenelle van Heerden |

### Local model library

There are seven glTF 2.0 binary containers in `assets/models/`. The base containers hold two distance levels. Each `-near` file holds the detailed geometry. `grove-compact.glb` supplies lighter near meshes for Low and Medium. Each named scene is an indexed model. `_FRAME` stores a normalized normal and tissue mask. `_PARENT` carries a lower detail sample for geology or an axis or centre for contracting individual plant components, with `_COARSE` for the stone normals.

* `geology` combines Moon Rock 01 and Rock 07 with two original stone forms.
* `grove` contains 17 Earth forms. The scanned grass and nettle are indexed meshes. The scanned tree supplies the trunk, branches and measured leaf attachment distribution for a crown of curved leaves. Other species use individually modelled stems, branches, flowers and blades. The scans and their processed geometry are covered by the CC0 credits above.
* `alien` contains eight original species created for this project. Pinna, lantern, helix, vessel, fan, coil, flute and sail use a separate mesh library with ribbed photosynthetic organs, spirals, bifurcated stalks and fronds. The authored shapes and weather volume have no third-party model or texture inputs.

To rebuild the geometry from the listed originals, use `python3 tools/scan_meshes.py` (NumPy, SciPy and Pillow) then `node tools/arboretum.cjs`. For the Mars grid use `python3 tools/elevation.py` with the two tiles from `mola.txt`. The URLs ending in .img and .lbl in `worlds.txt` are historical failed requests. The working build does not depend on them.

### Textures and libraries

The three 2048 × 2048 Basis Universal files have 12 mip levels. The first two pack albedo with roughness, and tangent normal with height. Each scan has wrapped edge texels. The third packs the two aerial luma and displacement pairs. See `tools/materials.cjs` and `tools/regional.cjs` (Node, sharp, basisu 1.16.3). The offline periodic cloud volume is generated by `node tools/weather.cjs` and stored as 64³ unsigned RGBA. No remote texture requests are required at runtime.

[Three.js r128](https://github.com/mrdoob/three.js/tree/r128) BasisTextureLoader is MIT, see [THREE.txt](assets/licenses/THREE.txt). [Basis Universal](https://github.com/BinomialLLC/basis_universal) by Binomial LLC is [Apache 2.0](assets/licenses/BasisUniversal.txt). The bundled transcoder and WASM come from the same Three.js release. Encoder package 1.16.3 was verified against npm SHA-1 cbfd87117028094381070b9a5f1cce9c6e2a796b.

## Download errors

All failed retrievals in this work are recorded below with the original curl messages. The day map came from Solar System Scope and both MOLA tiles came from GMT. Neither map is a procedural replacement.

* https://eoimages.gsfc.nasa.gov/images/imagerecords/74000/74218/world.200412.3x5400x2700.jpg — `curl: (7) Failed to connect to proxy port 8080 after 1 ms: Could not connect to server`
* https://eoimages.gsfc.nasa.gov/images/imagerecords/74000/74218/world.200412.3x5400x2700.jpg — `curl: (22) The requested URL returned error: 503`
* https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.img — `curl: (22) The requested URL returned error: 500`
* https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/megt90n000eb.lbl — `curl: (22) The requested URL returned error: 500`
* https://planetarydata.jpl.nasa.gov/img/data/mola/mgsl_300x/meg016/megt90n000eb.img — `curl: (22) The requested URL returned error: 404`
* https://oceania.generic-mapping-tools.org/server/mars/mars_relief/mars_relief_04m_g.grd — `curl: (22) The requested URL returned error: 404`
* https://gmtserver.generic-mapping-tools.org/server/mars/mars_relief/mars_relief_04m_g.grd — `curl: (22) The requested URL returned error: 503`
* https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg004/megt90n000cb.img — `curl: (22) The requested URL returned error: 500`
* https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg032/megt90n000fb.img — `curl: (22) The requested URL returned error: 500`
* https://planetarymaps.usgs.gov/mosaic/Mars_MGS_MOLA_DEM_mola_128ppdE_clon_0.jpg — `curl: (22) The requested URL returned error: 403`
* https://pds-geosciences.wustl.edu/mgs/mgs-m-mola-5-megdr-l3-v1/mgsl_300x/meg016/ — `curl: (22) The requested URL returned error: 500`
