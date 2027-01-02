import base64
import json
import subprocess
import sys
import urllib.request
import zlib
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject
from rasterio.windows import from_bounds
from scipy import ndimage

WORK = Path(sys.argv[1])
GEOMETRY = Path(__file__).resolve().parents[2] / 'explainers/tornado/src/scene/geometry'

GRID = 'EPSG:32613'
EASTING, NORTHING = 562491.25 + 130, 4606748.06 + 700
SCENES = 'https://earth-search.aws.element84.com/v1/search'
DAYS = '2019-06-01T00:00:00Z/2019-06-25T00:00:00Z'
CLOUDIEST = 30
LAYERS = 5
ELEVATIONS = (
    'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/{0}/TIFF/current/{1}/USGS_{0}_{1}.tif'
)
GRASS = np.array([[0.05, 0.066, 0.024], [0.185, 0.185, 0.095]])
WEIGHTS = np.array([0.3, 0.55, 0.15])

PATCHES = {
    'near': {
        'middle': (0, 0), 'half': 4000, 'heights': 320, 'step': 0.25, 'pixels': 672,
        'quality': 72, 'grass': 0.9, 'source': '13', 'tiles': ('n42w105',),
        'day': '20190606',
    },
    'around': {
        'middle': (4000, 4000), 'half': 32000, 'heights': 256, 'step': 1, 'pixels': 1024,
        'quality': 58, 'grass': 0.45, 'source': '1',
        'tiles': ('n42w105', 'n42w104', 'n43w105', 'n43w104'),
    },
    'outside': {
        'middle': (0, 0), 'half': 100000, 'heights': 128, 'step': 4, 'pixels': 384,
        'quality': 55, 'grass': 0.45, 'source': '1',
        'tiles': tuple(f'n{n}w{w}' for n in (41, 42, 43) for w in (104, 105, 106)),
    },
}


def bounds_of(patch):
    (east, south), half = patch['middle'], patch['half']
    x, y = EASTING + east, NORTHING - south
    return (x - half, y - half, x + half, y + half)


def heights_of(patch):
    side, half = patch['heights'], patch['half']
    left, _, _, top = bounds_of(patch)
    cell = 2 * half / side
    whole = np.full((side, side), np.nan, 'float32')
    for tile in patch['tiles']:
        part = np.full((side, side), np.nan, 'float32')
        with rasterio.open(ELEVATIONS.format(patch['source'], tile)) as source:
            reproject(
                rasterio.band(source, 1),
                part,
                dst_transform=from_origin(left, top, cell, cell),
                dst_crs=GRID,
                resampling=Resampling.average,
                dst_nodata=np.nan,
            )
        whole = np.where(np.isnan(whole), part, whole)
    return np.where(np.isnan(whole), np.nanmedian(whole), whole)


def scenes(day):
    body = {
        'collections': ['sentinel-2-l2a'],
        'bbox': [-105.6, 40.6, -102.9, 42.6],
        'datetime': DAYS,
        'query': {'eo:cloud_cover': {'lt': CLOUDIEST}},
        'limit': 200,
    }
    request = urllib.request.Request(
        SCENES, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}
    )
    found = json.load(urllib.request.urlopen(request, timeout=60))['features']
    found.sort(key=lambda scene: scene['properties']['eo:cloud_cover'])
    return [scene['assets']['visual']['href'] for scene in found if scene['id'].endswith('_0_L2A') and day in scene['id']]


def colours_of(name, patch):
    kept = WORK / f'{name}.npy'
    if kept.exists():
        return np.load(kept)
    side, bounds = patch['pixels'], bounds_of(patch)
    layers = [np.full((side, side, 3), np.nan, 'float32') for _ in range(LAYERS)]
    for href in scenes(patch.get('day', '')):
        if not any(np.isnan(layer).any() for layer in layers):
            break
        with rasterio.open(href) as source:
            box = source.bounds
            if box.right < bounds[0] or box.left > bounds[2] or box.top < bounds[1] or box.bottom > bounds[3]:
                continue
            pixels = source.read(
                window=from_bounds(*bounds, source.transform),
                out_shape=(3, side, side),
                resampling=Resampling.average,
                boundless=True,
                fill_value=0,
            )
        pixels = np.moveaxis(pixels, 0, 2).astype('float32')
        fresh = pixels.min(-1) > 0
        for layer in layers:
            take = fresh & np.isnan(layer[..., 0])
            layer[take] = pixels[take]
            fresh &= ~take
    stack = np.stack(layers)
    light = np.where(np.isnan(stack), np.inf, stack).sum(-1)
    known = np.isfinite(light).sum(0)
    rank = np.clip((known - 1) // 3, 0, None)
    chosen = np.take_along_axis(np.argsort(light, 0), rank[None], 0)
    colours = np.take_along_axis(stack, chosen[..., None], 0)[0]
    lost = np.isnan(colours[..., 0])
    if 'day' not in patch:
        white = (colours.min(-1) > 165) & (np.ptp(colours, -1) < 30)
        lost |= ndimage.binary_dilation(ndimage.binary_opening(white, iterations=2), iterations=5)
    colours[lost] = np.nanmedian(colours.reshape(-1, 3), 0)
    np.save(kept, colours)
    return colours


def graded(colours, share):
    light = (colours / 255) ** 2.2
    grey = light @ WEIGHTS
    middle = np.median(grey)
    along = np.clip(0.42 + 0.3 * np.log2(np.maximum(grey, 1e-3) / middle), 0, 1)[..., None]
    grass = GRASS[0] * (1 - along) + GRASS[1] * along
    lifted = light * (GRASS.mean(0) @ WEIGHTS) / middle * 0.9
    bright = np.clip((grey / middle - 2.2) / 2, 0, 1)[..., None]
    held = share * (1 - 0.75 * bright)
    mixed = lifted * (1 - held) + grass * held
    return (np.clip(mixed, 0, 0.6) ** (1 / 2.2) * 255).round().astype('uint8')


def webp(name, pixels, quality):
    source, target = WORK / f'{name}.png', WORK / f'{name}.webp'
    Image.fromarray(pixels).save(source)
    command = ['cwebp', '-quiet', '-q', str(quality), '-m', '6', str(source), '-o', str(target)]
    subprocess.run(command, check=True)
    print(name, 'colours', target.stat().st_size)
    return base64.b64encode(target.read_bytes()).decode()


def packed(name, steps):
    surprises = np.diff(np.diff(steps, axis=0, prepend=0), axis=1, prepend=0)
    folded = np.where(surprises < 0, -2 * surprises - 1, 2 * surprises)
    halves = np.stack([folded & 255, folded >> 8]).astype('uint8')
    squeezed = zlib.compress(halves.tobytes(), 9)
    print(name, 'heights', len(squeezed))
    return base64.b64encode(squeezed).decode()


def write(file, name, kind, entries):
    (GEOMETRY / file).write_text(
        f"import type {{ {kind} }} from './prairie';\n\n"
        + f'export const {name}: {kind} = {{\n'
        + ''.join(entries)
        + '};\n'
    )


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    near = heights_of(PATCHES['near'])
    side = near.shape[0]
    level = float(ndimage.gaussian_filter(near, 4)[side // 2, side // 2])
    print('level', level)
    heights_of_patches = []
    tones = []
    for name, patch in PATCHES.items():
        heights = (near if name == 'near' else heights_of(patch)) - level
        steps = np.round(heights / patch['step']).astype(int)
        lowest = int(steps.min())
        picture = webp(name, graded(colours_of(name, patch), patch['grass']), patch['quality'])
        heights_of_patches.append(
            f"  {name}: {{ lowestM: {lowest * patch['step']}, stepM: {patch['step']}, "
            + f"heights: '{packed(name, steps - lowest)}' }},\n"
        )
        tones.append(f"  {name}: '{picture}',\n")
        np.save(WORK / f'{name}-heights.npy', heights)
    write('prairie.data.ts', 'PRAIRIE', 'PrairieData', heights_of_patches)
    write('prairieTones.data.ts', 'PRAIRIE_TONES', 'PrairieTones', tones)


main()
