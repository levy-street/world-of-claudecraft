#!/bin/sh
# Packs the six neutral tiles build.py wrote into one ETC1S texture array.
# Layer order must match LAYERS in build.py and LOW_GROUND_LAYERS in src/render/low_ground_core.ts.
set -e
cd "$(dirname "$0")/../../.."
KTX="${KTX:-$HOME/.local/bin/ktx}"
T=tmp/low_ground
"$KTX" create --format R8G8B8_SRGB --assign-tf srgb --assign-primaries bt709 --layers 6 \
  --generate-mipmap --mipmap-wrap wrap --encode basis-lz --clevel 5 --qlevel "${QLEVEL:-180}" \
  "$T/meadow.png" "$T/earth.png" "$T/rock.png" "$T/sand.png" "$T/snow.png" "$T/scorch.png" \
  "${1:-public/textures/terrain/LowGround_Array.ktx2}"
ls -l "${1:-public/textures/terrain/LowGround_Array.ktx2}"
