import argparse
import base64
import json
import math
import subprocess
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import tifffile
from PIL import Image
from scipy.ndimage import map_coordinates

OUTPUT = Path('explainers/solar-eclipse/src/scene/geometry')
Image.MAX_IMAGE_PIXELS = None

WHOLE = dict(width=1536, height=768, quality=42)
TRACK_BOX = (-25, 6, 63, 50)
CLOUDS = dict(width=1536, height=768, quality=34)
CLEAR_SKY, FULL_CLOUD = 0.26, 0.86
SNOW = 0.72

TRACK = dict(width=1536, height=768, quality=42)

TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
TILE = 256
STANDPOINT = (36.0012, -5.6097)
EARTH_M = 6_371_000
AZIMUTHS = 1440
RINGS = 112
NEAREST_M = 60
FARTHEST_M = 120_000
NEAR_ZOOM, FAR_ZOOM = 13, 10
ZOOM_CHANGE_M = 32_000
SAMPLES_PER_RING = 24
EYE_M = 14
CURVE = 6 / 7 / (2 * EARTH_M)

MOON_KM = 1737.4
SUB_OBSERVER = (1.1177, -0.0399)
POLE_ANGLE = 14.0134
SITE_TO_MOON_KM = 353_408
RIM_STEPS = 2880
RIM_FINE = 6
RIM_LOWEST_KM = -6.5
RIM_KM_PER_STEP = 0.06


def encoded(picture, quality):
    with tempfile.TemporaryDirectory() as folder:
        source, target = Path(folder, 'a.png'), Path(folder, 'a.webp')
        picture.save(source)
        subprocess.run(
            ['cwebp', '-quiet', '-m', '6', '-q', str(quality), source, '-o', target], check=True
        )
        return target.read_bytes()


def cloud_picture(clouded, clear):
    above, below = (
        np.asarray(Image.open(name).convert('RGB'), dtype=float) / 255 for name in (clouded, clear)
    )
    cover = np.median((above - below) / np.maximum(1 - below, 0.08), axis=2)
    cover[below.min(axis=2) > SNOW] = 0
    share = np.clip((cover - CLEAR_SKY) / (FULL_CLOUD - CLEAR_SKY), 0, 1)
    picture = Image.fromarray(np.round(share * 255).astype(np.uint8))
    return picture.resize((CLOUDS['width'], CLOUDS['height']), Image.Resampling.LANCZOS)


def earth_pictures(west, east, clouded, clear):
    halves = [Image.open(name).convert('RGB') for name in (west, east)]
    size = halves[0].width
    world = Image.new('RGB', (2 * size, size))
    for order, half in enumerate(halves):
        world.paste(half, (order * size, 0))
    degree = 2 * size / 360
    left, bottom, right, top = TRACK_BOX
    crop = tuple(
        round(edge * degree) for edge in (left + 180, 90 - top, right + 180, 90 - bottom)
    )
    fit = Image.Resampling.LANCZOS
    whole = world.resize((WHOLE['width'], WHOLE['height']), fit)
    track = world.crop(crop).resize((TRACK['width'], TRACK['height']), fit)
    return dict(
        whole=text_of(encoded(whole, WHOLE['quality'])),
        track=text_of(encoded(track, TRACK['quality'])),
        clouds=text_of(encoded(cloud_picture(clouded, clear), CLOUDS['quality'])),
        trackBox=list(TRACK_BOX),
    )


class Heights:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.tiles = {}

    def tile(self, z, x, y):
        key = (z, x, y)
        if key not in self.tiles:
            path = self.folder / f'{z}-{x}-{y}.png'
            if not path.exists():
                with urllib.request.urlopen(TILES.format(z=z, x=x, y=y), timeout=60) as answer:
                    path.write_bytes(answer.read())
            red, green, blue = np.moveaxis(
                np.asarray(Image.open(path).convert('RGB'), dtype=float), -1, 0
            )
            self.tiles[key] = red * 256 + green + blue / 256 - 32768
        return self.tiles[key]

    def at(self, latitude, longitude, z):
        side = 2**z * TILE
        px = (longitude + 180) / 360 * side
        sin = np.sin(np.radians(latitude))
        py = (0.5 - np.log((1 + sin) / (1 - sin)) / (4 * np.pi)) * side
        result = np.empty(px.shape)
        tx, ty = (px // TILE).astype(int), (py // TILE).astype(int)
        for x, y in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
            here = (tx == x) & (ty == y)
            inside = [py[here] - y * TILE - 0.5, px[here] - x * TILE - 0.5]
            where = np.clip(inside, 0, TILE - 1)
    
            result[here] = map_coordinates(self.tile(z, x, y), where, order=1)
        return result


def away_from(standpoint, azimuth, distance):
    latitude, longitude = map(math.radians, standpoint)
    arc = distance / EARTH_M
    lat = np.arcsin(math.sin(latitude) * np.cos(arc) + math.cos(latitude) * np.sin(arc) * np.cos(azimuth))
    lon = longitude + np.arctan2(
        np.sin(azimuth) * np.sin(arc) * math.cos(latitude), np.cos(arc) - math.sin(latitude) * np.sin(lat)
    )
    return np.degrees(lat), np.degrees(lon)


def strait(folder):
    source = Heights(folder)
    azimuth = np.radians(np.arange(AZIMUTHS) * 360 / AZIMUTHS)
    growth = (FARTHEST_M / NEAREST_M) ** (1 / (RINGS - 1))
    rings = NEAREST_M * growth ** np.arange(RINGS)
    grid = np.zeros((RINGS, AZIMUTHS))
    for order, ring in enumerate(rings):
        spans = ring * growth ** np.linspace(-0.5, 0.5, SAMPLES_PER_RING)
        across, along = np.meshgrid(azimuth, spans)
        lat, lon = away_from(STANDPOINT, across, along)
        heights = source.at(lat, lon, NEAR_ZOOM if ring < ZOOM_CHANGE_M else FAR_ZOOM)
        rise = (heights - along**2 * CURVE - EYE_M) / along
        best = np.argmax(np.where(heights > 0.5, rise, -np.inf), axis=0)
        top = np.take_along_axis(heights, best[None], 0)[0]
        land = np.mean(heights > 0.5, axis=0)
        grid[order] = np.where(land > 0.3, top, 0)
    highest = float(np.ceil(grid.max() / 10) * 10)
    shades = np.round(np.sqrt(np.clip(grid, 0, None) / highest) * 255).astype(np.uint8)
    steps = np.diff(shades.astype(int), axis=1, prepend=0).astype(np.int8)
    return dict(
        heights=text_of(steps.tobytes()),
        azimuths=AZIMUTHS,
        rings=RINGS,
        nearestM=NEAREST_M,
        farthestM=FARTHEST_M,
        highestM=highest,
        eyeM=EYE_M,
    )


def moon_rim(relief):
    samples = tifffile.imread(relief).astype(float) / 2000 - 10
    rows, columns = samples.shape

    def height(direction):
        x, y, z = direction
        lat, lon = np.degrees(np.arcsin(z)), np.degrees(np.arctan2(y, x))
        where = [(90 - lat) / 180 * rows - 0.5, ((lon + 180) / 360 * columns - 0.5) % columns]
        return map_coordinates(samples, where, order=1, mode='grid-wrap')

    lon, lat = map(math.radians, SUB_OBSERVER)
    toward = np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)])
    pole = np.array([0, 0, 1.0])
    up = pole - toward * toward.dot(pole)
    up /= np.linalg.norm(up)
    east = -np.cross(up, toward)
    fine = RIM_STEPS * RIM_FINE
    position = np.radians(np.arange(fine) * 360 / fine)
    turned = position - math.radians(POLE_ANGLE)
    sky = np.cos(turned)[:, None] * up + np.sin(turned)[:, None] * east
    mean = math.asin(MOON_KM / SITE_TO_MOON_KM)
    best = np.full(fine, -np.inf)
    for lift in np.radians(np.arange(-6, 6.001, 0.04)):
        direction = (math.cos(lift) * sky + math.sin(lift) * toward).T
        radius = MOON_KM + height(direction)
        angle = np.arctan2(radius * math.cos(lift), SITE_TO_MOON_KM - radius * math.sin(lift))
        best = np.maximum(best, (angle - mean) * SITE_TO_MOON_KM)
    smooth = np.roll(best, RIM_FINE // 2).reshape(RIM_STEPS, RIM_FINE).mean(axis=1)
    steps = np.clip(np.round((smooth - RIM_LOWEST_KM) / RIM_KM_PER_STEP), 0, 255).astype(np.uint8)
    return dict(
        heights=text_of(steps.tobytes()),
        steps=RIM_STEPS,
        lowestKm=RIM_LOWEST_KM,
        kmPerStep=RIM_KM_PER_STEP,
    )


def text_of(content):
    return base64.b64encode(content).decode()


def write(name, kind, reader, data):
    path = OUTPUT / f'{name}.data.ts'
    path.write_text(
        f"import type {{ {kind} }} from './{reader}';\n\nexport const {name}Data: {kind} = {json.dumps(data)};\n"
    )
    subprocess.run(['npx', 'prettier', '--write', '--log-level', 'warn', str(path)], check=True)
    print(name, {key: len(value) for key, value in data.items() if isinstance(value, str)})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--earth', nargs=4, metavar=('WEST', 'EAST', 'CLOUDED', 'CLEAR'))
    parser.add_argument('--strait', metavar='TILE_FOLDER')
    parser.add_argument('--rim', metavar='LDEM_16_UINT')
    given = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if given.earth:
        write('earth', 'EarthPictures', 'earthPictures', earth_pictures(*given.earth))
    if given.strait:
        write('strait', 'StraitData', 'straitData', strait(given.strait))
    if given.rim:
        write('moonRim', 'MoonRimData', 'moonRimData', moon_rim(given.rim))


if __name__ == '__main__':
    main()
