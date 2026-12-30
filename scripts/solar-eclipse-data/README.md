# Earth, Strait and Moon rim for the solar eclipse

Three data files under `explainers/solar-eclipse/src/scene/geometry/`, all loaded after the first picture.

| File              | What it holds                                                                                                                                             | Source                                                                                                                                                                                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `earth.data.ts`   | The whole Earth and a sharper piece from 25° W to 63° E and 6° to 50° N, as WebP in base64                                                                | Blue Marble, NASA's Scientific Visualization Studio, https://svs.gsfc.nasa.gov/2915, files `bluemarble-west-4096.png` and `bluemarble-east-4096.png`                                                                                                                      |
| `strait.data.ts`  | Heights round the viewer on Isla de las Palomas at Tarifa (36.0012° N, 5.6097° W): 1,440 directions, 112 rings from 60 m to 120 km, growing with distance | Terrain Tiles on AWS, https://registry.opendata.aws/terrain-tiles/, Terrarium tiles at zoom 13 up to 32 km and zoom 10 beyond                                                                                                                                             |
| `moonRim.data.ts` | Height of the Moon's rim over a radius of 1,737.4 km for every eighth of a degree, counted from celestial north through east                              | Height map `ldem_16_uint.tif` of the CGI Moon Kit, https://svs.gsfc.nasa.gov/4720. The Moon is turned as JPL Horizons gives it for Tarifa at 08:47:30 UT on 2 August 2027: middle of the disc at 1.118° E, 0.040° S, north pole at position angle 14.01°, 353,408 km away |

Each cell of the Strait keeps the point that stands highest against the sky, so the skyline stays true. A height is
`highestM · (shade / 255)²`, and the shades are stored as steps along each ring.

To rebuild, install `cwebp`, Python 3 and `requirements.txt`, download the maps and run any of:

```
python scripts/solar-eclipse-data/build.py --earth <west.png> <east.png>
python scripts/solar-eclipse-data/build.py --strait <folder for the tiles>
python scripts/solar-eclipse-data/build.py --rim <ldem_16_uint.tif>
```
