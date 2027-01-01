"""Writes the pictures of the volcano explainer, see README.md."""

import base64
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).parents[2] / "explainers/volcano/src/scene/geometry/pictures.data.ts"
SKY_SIZE = (4096, 1024)
SKY_BRIGHTEST = 8.0
SKY_GAMMA = 2.6
LUMINANCE = np.array([0.2126, 0.7152, 0.0722], np.float32)
ROCK_LIGHT = np.array([0.3, 0.55, 0.15], np.float32)
GLOW_LIGHT = np.array([0.6, 1.4, 0.3], np.float32)


def read_hdr(path):
    data = path.read_bytes()
    at = data.index(b"\n\n") + 2
    end = data.index(b"\n", at)
    size = data[at:end].split()
    height, width = int(size[1]), int(size[3])
    at = end + 1
    out = np.zeros((height, width, 4), np.uint8)
    codes = np.frombuffer(data, np.uint8)
    for y in range(height):
        at += 4
        for channel in range(4):
            row = out[y, :, channel]
            x = 0
            while x < width:
                count = int(codes[at])
                at += 1
                if count > 128:
                    row[x : x + count - 128] = codes[at]
                    at += 1
                    x += count - 128
                else:
                    row[x : x + count] = codes[at : at + count]
                    at += count
                    x += count
    share = np.ldexp(1.0, out[..., 3].astype(int) - 136)[..., None]
    return out[..., :3].astype(np.float32) * share.astype(np.float32)


def sky(path):
    """The upper half, with more rows near the horizon and the sun softened."""
    light = read_hdr(path)
    up = light[: light.shape[0] // 2][::-1]
    up = up / np.median(up @ LUMINANCE)
    up = up / (1 + up.max(-1, keepdims=True) / 10)
    width, height = SKY_SIZE
    shares = np.linspace(0, 1, 4001)
    wanted = (np.arange(height) + 0.5) / height
    rows = np.interp(wanted, shares * (1.5 - 0.5 * shares), shares) * up.shape[0] - 0.5
    low = np.clip(np.floor(rows).astype(int), 0, up.shape[0] - 1)
    high = np.clip(low + 1, 0, up.shape[0] - 1)
    part = (rows - low)[:, None, None]
    spread = up[low] * (1 - part) + up[high] * part
    coded = np.power(np.clip(spread / SKY_BRIGHTEST, 0, 1), 1 / SKY_GAMMA) * 255
    picture = Image.fromarray(coded[::-1].astype(np.uint8))
    return picture.resize(SKY_SIZE, Image.LANCZOS) if picture.width != width else picture


def pixels(path, size):
    picture = Image.open(path).convert("RGB").resize((size, size), Image.LANCZOS)
    return np.asarray(picture).astype(np.float32)


def grey(values):
    return Image.fromarray(np.clip(values, 0, 255).astype(np.uint8))


def levelled(values):
    low, high = np.percentile(values, [1, 99.3])
    return grey((values - low) / (high - low) * 235 + 10)


def glow(path):
    light = np.power(pixels(path, 1024) / 255, 2.2) @ GLOW_LIGHT
    heat = np.power(np.clip(light, 0, None), 0.42)
    return grey(np.clip(heat / np.percentile(heat, 99.8), 0, 1) * 250)


def webp_of(picture, folder, *options):
    png, webp = folder / "picture.png", folder / "picture.webp"
    picture.save(png)
    subprocess.run(
        ["cwebp", "-quiet", "-m", "6", *options, str(png), "-o", str(webp)], check=True
    )
    return webp.read_bytes()


def saved(picture, folder, quality):
    webp = folder / "picture.webp"
    picture.save(webp, quality=quality, method=6)
    return webp.read_bytes()


def main():
    source = Path(sys.argv[1])
    lava = source / "Lava001_2K-JPG"
    with tempfile.TemporaryDirectory() as name:
        work = Path(name)

        def sky_of(asset):
            return webp_of(sky(source / f"{asset}_4k.hdr"), work, "-q", "90", "-sharp_yuv")

        def rock_of(asset):
            tone = levelled(pixels(source / f"{asset}_diff_2k.jpg", 1024) @ ROCK_LIGHT)
            height = levelled(pixels(source / f"{asset}_disp_2k.jpg", 512)[..., 0])
            return saved(tone, work, 45), saved(height, work, 60)

        layers, layers_height = rock_of("cliff_side")
        blocks, blocks_height = rock_of("marble_cliff_06")
        crust_height = levelled(pixels(lava / "Lava001_2K-JPG_Displacement.jpg", 1024)[..., 0])
        pictures = {
            "day": sky_of("table_mountain_2_puresky"),
            "dusk": sky_of("belfast_sunset_puresky"),
            "layers": layers,
            "layersHeight": layers_height,
            "blocks": blocks,
            "blocksHeight": blocks_height,
            "crust": saved(glow(lava / "Lava001_2K-JPG_Emission.jpg"), work, 50),
            "crustHeight": saved(crust_height, work, 45),
            "melt": saved(
                glow(source / "Lava004_2K-JPG" / "Lava004_2K-JPG_Emission.jpg"), work, 50
            ),
        }
    lines = [f"  {key}:\n    '{base64.b64encode(webp).decode()}',\n" for key, webp in pictures.items()]
    OUT.write_text(
        "import type { PictureData } from './pictures';\n\n"
        "export const PICTURES: PictureData = {\n" + "".join(lines) + "};\n"
    )
    print(f"{OUT.name}: {sum(map(len, pictures.values()))} bytes of webp")


if __name__ == "__main__":
    main()
