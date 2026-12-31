# City lights, snow, sea ice and stars for the northern lights

Two data files under `explainers/northern-lights/src/scene/geometry/`, both loaded after the first picture.

| File                 | What it holds                                                                                                                                                                                     | Source                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nightEarth.data.ts` | The land with its February snow and the sea ice of 25 February 2008, the city lights of the whole Earth, and a sharper piece of the lights from 130° to 60° W and 36° to 68° N, as WebP in base64 | Blue Marble Next Generation, February 2004, `world.200402.3x5400x2700.jpg`, and Black Marble 2016, `BlackMarble_2016_3km.jpg`, both NASA Earth Observatory; Sea Ice Index, NSIDC, `N_20080225_concentration_v4.0.tif`, https://nsidc.org/data/g02135 |
| `stars.data.ts`      | 3,993 stars: right ascension, declination, magnitude and colour in 6 bytes each. Down to magnitude 6.0, and to 4.6 for stars that never rise in Churchill                                         | Yale Bright Star Catalogue, 5th edition, `bsc5.dat`, http://tdc-www.harvard.edu/catalogs/bsc5.html                                                                                                                                                   |

To rebuild, install Python 3 and `requirements.txt`, download the files and run any of:

```
python scripts/northern-lights-data/build.py --earth <marble.jpg> <night.jpg> <ice.tif>
python scripts/northern-lights-data/build.py --stars <bsc5.dat>
```
