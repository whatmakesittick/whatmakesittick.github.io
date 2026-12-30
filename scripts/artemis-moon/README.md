# Moon maps

`explainers/artemis/src/scene/geometry/moon.data.ts` holds the colour and the relief of the whole Moon as two small WebP
images in base64. The page draws the Moon from them when Orion passes behind it. Both come from the CGI Moon Kit of
NASA's Scientific Visualization Studio, https://svs.gsfc.nasa.gov/4720, made by Ernie Wright (USRA) with
Noah Petro (NASA/GSFC) from data of the Lunar Reconnaissance Orbiter. NASA content is generally not subject to copyright in
the United States (https://www.nasa.gov/nasa-brand-center/images-and-media/).

| Source file         | What it is                                                                                    | What was done                                                       |
| ------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `lroc_color_2k.jpg` | colour from the wide camera (LROC), 2,048 × 1,024                                             | reduced to 1,024 × 512, WebP at quality 30                          |
| `ldem_4_uint.tif`   | height from the laser altimeter (LOLA), 1,440 × 720, half metres above a radius of 1,727.4 km | black at −9 km and white at 10.75 km, 256 steps, WebP at quality 30 |

Both maps run from 180° W on the left to 180° E on the right and from the north pole down to the south pole. The middle of
the picture is the middle of the near side. Heights count from a radius of 1,737.4 km.

The files are listed on the page of the kit and can be fetched from
`https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/<file>`. To rebuild, install `cwebp`
(1.3.2 was used), download the two files and run:

```
node scripts/artemis-moon/build.ts <lroc_color_2k.jpg> <ldem_4_uint.tif>
```
