import base64
import subprocess
import sys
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

SURVEY = Path(sys.argv[1])
OLDER_SURVEY = Path(sys.argv[2])
WORK = Path(sys.argv[3])
GEOMETRY = Path(__file__).resolve().parents[2] / 'explainers/volcano/src/scene/geometry'

GRID = 'EPSG:32605'
EASTING, NORTHING = 259391, 2147273
WEST, EAST, NORTH, SOUTH = 3500, 4500, 4600, 3400
BOUNDS = (EASTING - WEST, NORTHING - SOUTH, EASTING + EAST, NORTHING + NORTH)
CELL = 5
SIDE = (WEST + EAST) // CELL

LAVA_LEVEL = 990
VENT_LEVEL = 1100
VENTS = ((0, 0), (50, -150))
CONE_HEIGHT = 52
INSIDE_CRATER = (1100, -340)

FINE_SIDE, FINE_LEVELS = 512, 2048
SMALL_SIDE = 41
PICTURE_SIDE = 800
PICTURE_QUALITY = 78

SCENES = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/5/Q/KB'
MAIN_SCENE = '2026/1/S2C_5QKB_20260116_0_L2A'
CLEAN_UP_SCENES = ('2025/12/S2B_5QKB_20251212_0_L2A', '2026/1/S2B_5QKB_20260101_0_L2A')


def read_survey():
    with rasterio.open(SURVEY) as source:
        window = from_bounds(*BOUNDS, source.transform)
        heights = source.read(
            1,
            window=window,
            out_shape=(SIDE, SIDE),
            resampling=Resampling.average,
            boundless=True,
            fill_value=source.nodata,
        )
        heights = np.where(heights == source.nodata, np.nan, heights)
    older = np.full_like(heights, np.nan)
    with rasterio.open(OLDER_SURVEY) as source:
        band = np.where(source.read(1) < -1000, np.nan, source.read(1)).astype('float32')
        reproject(
            band,
            older,
            src_transform=source.transform,
            src_crs=source.crs,
            dst_transform=from_origin(BOUNDS[0], BOUNDS[3], CELL, CELL),
            dst_crs=GRID,
            resampling=Resampling.bilinear,
            src_nodata=np.nan,
            dst_nodata=np.nan,
        )
    offset = np.nanmedian((heights - older)[:200])
    return np.where(np.isnan(heights), older + offset, heights).astype('float64')


def cell_middles():
    x = (np.arange(SIDE) + 0.5) * CELL - WEST
    z = (np.arange(SIDE) + 0.5) * CELL - NORTH
    return np.meshgrid(x, z)


def crater_basin(heights):
    labels, _ = ndimage.label(heights < LAVA_LEVEL)
    x, z = INSIDE_CRATER
    inside = labels[int((z + NORTH) / CELL), int((x + WEST) / CELL)]
    return ndimage.binary_fill_holes(labels == inside)


def ripples(random, size_m):
    field = ndimage.gaussian_filter(random.standard_normal((SIDE, SIDE)), size_m / CELL)
    return field / field.std()


def with_lava(heights, x, z):
    random = np.random.default_rng(42)
    relief = 1.6 * ripples(random, 60) + 0.7 * ripples(random, 22)
    basin = crater_basin(heights)
    (_, _), (north_x, north_z) = VENTS
    along = np.clip((x * north_x + z * north_z) / (north_x**2 + north_z**2), 0, 1)
    away = np.hypot(x - along * north_x, z - along * north_z)
    rise = np.clip(1 - (away - 30) / 760, 0, 1)
    slope = VENT_LEVEL - LAVA_LEVEL
    apron = LAVA_LEVEL + slope * (0.55 * rise + 0.45 * rise**2.2) + 0.8 * relief * (1 - rise)
    ground = np.where(basin, np.maximum(heights, LAVA_LEVEL + relief), heights)
    fanned = np.maximum(ground, np.where(away < 820, apron, 0))
    return np.where((x > -60) | basin, fanned, ground)


def with_cone(ground, x, z):
    (_, _), (north_x, north_z) = VENTS
    east, south = x - north_x / 2, z - north_z / 2
    distance = np.hypot(east, south)
    bearing = np.degrees(np.arctan2(south, -east))
    turned = (bearing - 38 + 180) % 360 - 180
    ridge = 255
    inner = np.exp(-(((distance - ridge) / 95) ** 2))
    outer = 0.72 * np.exp(-(distance - ridge) / 210) + 0.28 * np.exp(-(distance - ridge) / 800)
    share = np.exp(-((turned / 62) ** 2)) * np.where(distance < ridge, inner, outer)
    buried = np.clip(share * 3.2, 0, 1)
    smooth = ndimage.gaussian_filter(ground, 70 / CELL)
    return ground * (1 - buried) + smooth * buried + CONE_HEIGHT * share


def with_vent_pads(ground, x, z):
    for vent_x, vent_z in VENTS:
        share = np.clip((95 - np.hypot(x - vent_x, z - vent_z)) / 55, 0, 1)
        share = share * share * (3 - 2 * share)
        ground = ground * (1 - share) + VENT_LEVEL * share
    return ndimage.gaussian_filter(ground, 0.6)


def shrink(field, side):
    picture = Image.fromarray(field.astype('float32'))
    return np.array(picture.resize((side, side), Image.Resampling.BOX))


def webp(name, pixels, *options):
    source, target = WORK / f'{name}.png', WORK / f'{name}.webp'
    Image.fromarray(pixels).save(source)
    subprocess.run(['cwebp', '-quiet', *options, str(source), '-o', str(target)], check=True)
    return base64.b64encode(target.read_bytes()).decode()


def read_scene(name):
    with rasterio.open(f'{SCENES}/{name}/TCI.tif') as source:
        pixels = source.read(
            window=from_bounds(*BOUNDS, source.transform),
            out_shape=(3, PICTURE_SIDE, PICTURE_SIDE),
            resampling=Resampling.bilinear,
        )
    return np.moveaxis(pixels, 0, 2).astype('float64')


def ground_colours():
    main = read_scene(MAIN_SCENE)
    down, across = np.mgrid[0:PICTURE_SIDE, 0:PICTURE_SIDE]
    start, end = np.array([352, 468.0]), np.array([110, 800.0])
    way = end - start
    along = ((across - start[0]) * way[0] + (down - start[1]) * way[1]) / (way @ way)
    aside = np.abs((across - start[0]) * way[1] - (down - start[1]) * way[0]) / np.hypot(*way)
    width = 22 + along * 70
    cloud = np.clip((width - aside) / 16, 0, 1) * np.clip((along + 0.03) / 0.05, 0, 1)
    beside = (cloud == 0) & (aside < width + 60) & (along > 0.1) & (along < 1)

    def matched(name):
        other = read_scene(name)
        gain = np.median(main[beside], 0) / np.maximum(np.median(other[beside], 0), 1)
        return other * gain

    scenes = np.stack([main, *(matched(name) for name in CLEAN_UP_SCENES)])
    light = scenes.sum(-1)
    middle = np.argsort(np.where(light < 30, 1e9, light), 0)[1]
    clean = np.take_along_axis(scenes, middle[None, ..., None], 0)[0]
    clean = np.where((aside < width + 60)[..., None], clean, main)
    clean = ndimage.gaussian_filter(clean, (5, 5, 0))
    colours = main * (1 - cloud[..., None]) + clean * cloud[..., None]

    vents = np.clip(2.2 * np.clip(1 - np.hypot(across - 352, down - 455) / 38, 0, 1), 0, 1)
    colours = colours * (1 - vents[..., None]) + np.array([34, 31, 31.0]) * vents[..., None]
    light = np.clip(colours, 0, 255).mean(-1, keepdims=True)
    around = ndimage.gaussian_filter(light, (14, 14, 0))
    lift = np.clip(26 / np.maximum(around, 8), 1, 1.7)
    return np.clip(colours * lift, 0, 235).astype('uint8')


def packed_steps(steps):
    surprises = np.diff(np.diff(steps, axis=0, prepend=0), axis=1, prepend=0)
    folded = np.where(surprises < 0, -2 * surprises - 1, 2 * surprises)
    halves = np.stack([folded & 255, folded >> 8]).astype('uint8')
    return base64.b64encode(zlib.compress(halves.tobytes(), 9)).decode()


def write(name, text):
    (GEOMETRY / name).write_text(text)


BOX = f'box: {{ westM: {WEST}, eastM: {EAST}, northM: {NORTH}, southM: {SOUTH} }}'
TYPES = "import type {{ {0} }} from './summitGround';\n\n"


def write_fine(ground, colours):
    heights = shrink(ground, FINE_SIDE)
    lowest, highest = np.floor(heights.min()), np.ceil(heights.max())
    steps = np.round((heights - lowest) / (highest - lowest) * (FINE_LEVELS - 1)).astype(int)
    packed = packed_steps(steps)
    picture = webp('colours', colours, '-q', str(PICTURE_QUALITY), '-m', '6')
    write(
        'summit.data.ts',
        TYPES.format('SummitData')
        + f"export const SUMMIT: SummitData = {{ {BOX}, lowestM: {int(lowest)}, "
        + f"highestM: {int(highest)}, levels: {FINE_LEVELS}, heights: '{packed}', colours: '{picture}' }};\n",
    )


def write_small(ground):
    heights = shrink(ground, SMALL_SIDE)
    lowest, highest = np.floor(heights.min()), np.ceil(heights.max())
    steps = np.round((heights - lowest) / (highest - lowest) * 255).astype('uint8')
    packed = base64.b64encode(steps.tobytes()).decode()
    write(
        'summitSmall.ts',
        TYPES.format('SummitSmall')
        + f"export const SUMMIT_SMALL: SummitSmall = {{ {BOX}, lowestM: {int(lowest)}, "
        + f"highestM: {int(highest)}, heights: '{packed}' }};\n",
    )


def write_pit(survey):
    row = NORTH // CELL
    step = 10
    line = ndimage.uniform_filter1d(survey[row - 2 : row + 3].mean(0), step)[step // 2 :: step]
    elevations = [int(round(height)) for height in line]
    write(
        'pitProfile.ts',
        f'export const PIT_PROFILE = {{ fromM: {CELL * step // 2 - WEST}, stepM: {CELL * step}, '
        + f'elevationsM: {elevations} }} as const;\n',
    )


def main():
    survey = read_survey()
    x, z = cell_middles()
    ground = with_vent_pads(with_cone(with_lava(survey, x, z), x, z), x, z)
    write_fine(ground, ground_colours())
    write_small(ground)
    write_pit(survey)


main()
