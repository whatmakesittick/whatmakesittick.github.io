# Data of the tornado explainer

`build.py` writes `prairie.data.ts` (heights) and `prairieTones.data.ts` (colours) in
`explainers/tornado/src/scene/geometry/`: the real land around 41.616 N, 104.248 W in Goshen County, Wyoming, where the
tornado of 5 June 2009 crossed US Highway 85. Three squares lie inside each other: 8 km (`near`), 64 km (`around`) and 200
km (`outside`). Their middles and sizes are also in `PATCHES` in `land.ts`. The height 0 is the land under the tornado,
1,474.6 m above sea level.

Sources:

- Heights: the 3D Elevation Program of the US Geological Survey, 1/3 and 1 arc-second, public domain.
- Colours: Sentinel-2 pictures of June 2019, read from the public archive on AWS. Credit: contains modified Copernicus
  Sentinel data 2019.

What is changed: clouds are taken out with other days of the same month, and the colours are pulled towards fresh June grass,
as in the photos of that day. The line of the highway in `road.ts` is read off the same picture.

```sh
pip install -r scripts/tornado-data/requirements.txt
python3 scripts/tornado-data/build.py <work folder>
npx prettier --write explainers/tornado/src/scene/geometry
```

It needs `cwebp`. The grass in `pictures.data.ts` is `grass_ground` from Poly Haven (CC0), 1024 pixels wide, webp.
