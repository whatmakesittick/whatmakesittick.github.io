#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

slug=ge9x-turbofan
phase=500
quality=88
output=.github/readme

shots=$(mktemp -d)
trap 'rm -rf "$shots"' EXIT

mkdir -p "$output"
for scheme in dark light; do
  QA_SCHEME=$scheme node e2e/tools/readme-hero.ts "$slug" "$phase" "$shots/$scheme.png"
  cwebp -quiet -q "$quality" -alpha_q 100 -o "$output/hero-$scheme.webp" "$shots/$scheme.png"
done
