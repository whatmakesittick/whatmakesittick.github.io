import argparse
import base64
import io
import json
import struct
import subprocess
import warnings
from pathlib import Path

import numpy as np
from PIL import Image

OUTPUT = Path('explainers/northern-lights/src/scene/geometry')
Image.MAX_IMAGE_PIXELS = None

LAND = dict(size=(2048, 1024), quality=50)
LIGHTS = dict(size=(3072, 1536), quality=55)
NEAR = dict(width=2400, quality=62)
NEAR_BOX = (-130, 36, -60, 68)

ICE_COLOUR = (205, 218, 232)
ICE_FROM, ICE_RANGE = 0.15, 0.6
DARK_FROM, DARK_RANGE = 95, 45
LIGHT_FLOOR, LIGHT_RANGE, LIGHT_CURVE, BLUE_SHARE = 14, 170, 0.7, 0.75

POLAR_AXIS_M, ECCENTRICITY = 6_378_273.0, 0.081816153
GRID = dict(west_m=-3_850_000, north_m=5_850_000, cell_m=25_000, meridian=-45, true_latitude=70)
POLE_HOLE, FULL_ICE = 2510, 1000
COAST_ROUNDS = 4

FAINTEST, FAINTEST_FAR_SOUTH, FAR_SOUTH = 6.0, 4.6, -33
UNKNOWN_COLOUR = 0.5


def webp(picture, quality):
    content = io.BytesIO()
    picture.save(content, 'WEBP', quality=quality, method=6)
    return base64.b64encode(content.getvalue()).decode()


def tiff_values(path):
    content = Path(path).read_bytes()
    start = struct.unpack('<I', content[4:8])[0]
    tags = {}
    for index in range(struct.unpack('<H', content[start : start + 2])[0]):
        entry = content[start + 2 + 12 * index : start + 14 + 12 * index]
        tag, kind, count, value = struct.unpack('<HHII', entry)
        letter, size = {3: ('H', 2), 4: ('I', 4)}.get(kind, (None, 0))
        if not letter:
            continue
        if size * count > 4:
            tags[tag] = struct.unpack(f'<{count}{letter}', content[value : value + size * count])
        else:
            tags[tag] = (value if size == 4 else value & 0xFFFF,)
    data = b''.join(content[at : at + size] for at, size in zip(tags[273], tags[279]))
    return np.frombuffer(data, '<u2').reshape(tags[257][0], tags[256][0]).astype(float)


def spread_over_coast(share):
    for _ in range(COAST_ROUNDS):
        rows, columns = share.shape
        padded = np.pad(share, 1, constant_values=np.nan)
        steps = [(y, x) for y in range(3) for x in range(3)]
        near = np.stack([padded[y : y + rows, x : x + columns] for y, x in steps])
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')
            share = np.where(np.isnan(share), np.nanmean(near, 0), share)
    return np.nan_to_num(share)


def ice_on_globe(path, width, height):
    raw = tiff_values(path)
    share = np.where(raw <= FULL_ICE, raw / FULL_ICE, np.nan)
    share[raw == POLE_HOLE] = 1
    share = spread_over_coast(share)
    lon, lat = np.meshgrid(
        (np.arange(width) + 0.5) / width * 360 - 180, 90 - (np.arange(height) + 0.5) / height * 180
    )

    def cone(angle):
        bent = ECCENTRICITY * np.sin(angle)
        return np.tan(np.pi / 4 - angle / 2) / ((1 - bent) / (1 + bent)) ** (ECCENTRICITY / 2)

    true = np.radians(GRID['true_latitude'])
    scale = np.cos(true) / np.sqrt(1 - (ECCENTRICITY * np.sin(true)) ** 2)
    reach = POLAR_AXIS_M * scale * cone(np.radians(np.maximum(lat, 30))) / cone(true)
    turn = np.radians(lon - GRID['meridian'])
    column = (reach * np.sin(turn) - GRID['west_m']) / GRID['cell_m'] - 0.5
    row = (GRID['north_m'] + reach * np.cos(turn)) / GRID['cell_m'] - 0.5
    left, top = np.floor(column).astype(int), np.floor(row).astype(int)
    rows, columns = share.shape
    inside = (left >= 0) & (left < columns - 1) & (top >= 0) & (top < rows - 1) & (lat > 31)
    right_share, low_share = column - left, row - top
    left, top = np.clip(left, 0, columns - 2), np.clip(top, 0, rows - 2)
    upper = share[top, left] * (1 - right_share) + share[top, left + 1] * right_share
    lower = share[top + 1, left] * (1 - right_share) + share[top + 1, left + 1] * right_share
    return np.where(inside, upper * (1 - low_share) + lower * low_share, 0)


def land_picture(marble, ice):
    picture = Image.open(marble).convert('RGB').resize(LAND['size'], Image.LANCZOS)
    colour = np.asarray(picture).astype(float)
    dark = np.clip((DARK_FROM - colour.max(-1)) / DARK_RANGE, 0, 1)
    share = np.clip((ice_on_globe(ice, *LAND['size']) - ICE_FROM) / ICE_RANGE, 0, 1) * dark
    colour = colour * (1 - share[..., None]) + np.array(ICE_COLOUR) * share[..., None]
    return Image.fromarray(colour.clip(0, 255).astype('uint8'))


def lights_picture(night):
    colour = np.asarray(Image.open(night).convert('RGB')).astype(float)
    bright = np.clip((colour[..., 0] - colour[..., 2] * BLUE_SHARE - LIGHT_FLOOR) / LIGHT_RANGE, 0, 1)
    return Image.fromarray((255 * bright**LIGHT_CURVE).astype('uint8'))


def night_earth(marble, night, ice):
    lights = lights_picture(night)
    width, height = lights.size
    west, south, east, north = NEAR_BOX
    near = lights.crop(
        (
            round((west + 180) / 360 * width),
            round((90 - north) / 180 * height),
            round((east + 180) / 360 * width),
            round((90 - south) / 180 * height),
        )
    )
    near_height = round(NEAR['width'] * (north - south) / (east - west))
    return {
        'land': webp(land_picture(marble, ice), LAND['quality']),
        'lights': webp(lights.resize(LIGHTS['size'], Image.BOX), LIGHTS['quality']),
        'nearLights': webp(
            near.resize((NEAR['width'], near_height), Image.LANCZOS), NEAR['quality']
        ),
        'nearBox': NEAR_BOX,
    }


def star(line):
    hours, minutes, seconds = int(line[75:77]), int(line[77:79]), float(line[79:83])
    degrees = int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600
    colour = line[109:114].strip()
    return (
        float(line[102:107]),
        15 * (hours + minutes / 60 + seconds / 3600),
        -degrees if line[83] == '-' else degrees,
        float(colour) if colour else UNKNOWN_COLOUR,
    )


def catalogue(path):
    lines = Path(path).read_text(encoding='latin1').splitlines()
    stars = [star(line) for line in lines if line[75:77].strip() and line[102:107].strip()]
    shown = sorted(
        entry
        for entry in stars
        if entry[0] <= (FAINTEST if entry[2] > FAR_SOUTH else FAINTEST_FAR_SOUTH)
    )
    packed = b''.join(
        struct.pack(
            '<HhBB',
            round(right_ascension / 360 * 65535),
            round(declination / 90 * 32767),
            min(255, max(0, round((magnitude + 1.5) * 30))),
            min(255, max(0, round((colour + 0.4) * 100))),
        )
        for magnitude, right_ascension, declination, colour in shown
    )
    return {'count': len(shown), 'stars': base64.b64encode(packed).decode()}


def write(name, kind, reader, data):
    path = OUTPUT / f'{name}.data.ts'
    path.write_text(
        f"import type {{ {kind} }} from './{reader}';\n\nexport const {name}Data: {kind} = {json.dumps(data)};\n"
    )
    subprocess.run(['npx', 'prettier', '--write', '--log-level', 'warn', str(path)], check=True)
    print(name, {key: len(value) for key, value in data.items() if isinstance(value, str)})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--earth', nargs=3, metavar=('MARBLE', 'NIGHT', 'ICE'))
    parser.add_argument('--stars', metavar='CATALOGUE')
    given = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    if given.earth:
        write('nightEarth', 'NightEarthPictures', 'nightEarthData', night_earth(*given.earth))
    if given.stars:
        write('stars', 'StarData', 'starData', catalogue(given.stars))


if __name__ == '__main__':
    main()
