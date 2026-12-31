# Summit data of the volcano explainer

`build.py` writes the ground of the volcano explainer: `summit.data.ts` (heights and colours), `summitSmall.ts` (the coarse
heights of the first picture) and `pitProfile.ts` (the crater of 2019 along the cut), all in
`explainers/volcano/src/scene/geometry/`.

Sources:

- `kil_2019dem.tif`: digital elevation model of Kīlauea from the lidar survey of July 2019,
  https://doi.org/10.5066/P9F1ZU8O (1.8 GB zipped).
- `summit.tif`: the 3D Elevation Program of the US Geological Survey, for the north-west corner that the survey leaves out:
  `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?bbox=-155.33,19.36,-155.22,19.46&bboxSR=4326&imageSR=32605&size=1100,1060&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image`
- Sentinel-2 pictures of 16 January 2026, 12 December 2025 and 1 January 2026, read from the public archive on AWS.

What is changed: the lava floor is raised to 990 m, its level of February 2026 worked out from the surveys of the US
Geological Survey. The lava apron, the cone and the vents are shaped by hand from its figures and photos. The gas over the
ground is taken out of the picture with the two other dates.

```sh
pip install -r scripts/volcano-data/requirements.txt
python3 scripts/volcano-data/build.py <kil_2019dem.tif> <summit.tif> <work folder>
npx prettier --write explainers/volcano/src/scene/geometry
```

It needs `cwebp`.
