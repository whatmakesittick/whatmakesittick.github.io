# Starlink coastlines and cities

`explainers/starlink/src/scene/geometry/earth.data.ts` holds the coastlines and the 2,500 largest cities of the Earth as
two short texts. The page draws the land and the city lights from them. Both come from Natural Earth, which is in the
public domain.

| Source file                              | Where from                                                                                        | What was done                                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `land-50m.json`                          | npm package `world-atlas` 2.0.2, `https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz` | simplified to 0.06° over the North Atlantic (82° W to 16° E, 26° to 67° N) and to 0.3° elsewhere, small islands dropped, positions rounded to 0.04° |
| `ne_10m_populated_places_simple.geojson` | `https://github.com/nvkelso/natural-earth-vector`, folder `geojson`                               | the 2,500 largest cities kept, positions rounded to 0.1°, populations sorted into 16 steps, four for each factor of ten from 10,000 people upwards  |

Both texts are base64. A coastline is a list of rings: the number of points, then the steps from point to point, east
and north, as zigzag varints. A city is its step east, its step north and one byte for the population.

To rebuild, download the two source files and run:

```
node scripts/starlink-earth/build.ts <land-50m.json> <ne_10m_populated_places_simple.geojson>
```
