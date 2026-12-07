import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VISUALS } from '../src/render/characters/manifest';

// The main-map mob pass bodies (models/creatures/woc_*.glb behind the mob_woc_*
// visual keys) carry ETC1S base colours on purpose, a deliberate exception to the
// Tripo baseColor rule in scripts/assets/compress_glb_textures.mjs. Their owning
// encode step is scripts/assets/mob_pass/encode_mob_ktx2.mjs: it encodes from the
// pristine Tripo texture, where the build's webp clamp had left the UASTC pass
// preserving webp artefacts at 265 to 315 KB a texture (ETC1S scored equal PSNR and
// higher SSIM at 64 to 103 KB). A rebuild through the shared script would route
// them back to UASTC; these pins catch that, and a body growing back past the
// ceiling.

const MOB_PASS_KEYS = Object.keys(VISUALS).filter((k) => k.startsWith('mob_woc_'));
const files = [...new Set(MOB_PASS_KEYS.map((k) => VISUALS[k]!.url))];
const path = (url: string) => new URL(`../public/${url}`, import.meta.url);

function glbJson(buf: Buffer): {
  images?: { bufferView: number; mimeType: string }[];
  bufferViews: { byteOffset?: number }[];
} {
  return JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
}

describe('main-map mob pass textures', () => {
  it('covers every mob pass body', () => {
    expect(files.length).toBeGreaterThanOrEqual(56);
  });

  it('ships each base colour as ETC1S KTX2 (BasisLZ supercompression)', () => {
    for (const url of files) {
      const buf = readFileSync(path(url));
      const json = glbJson(buf);
      const bin = 20 + buf.readUInt32LE(12) + 8;
      expect(json.images?.length, url).toBe(1);
      for (const im of json.images ?? []) {
        expect(im.mimeType, url).toBe('image/ktx2');
        const at = bin + (json.bufferViews[im.bufferView]!.byteOffset ?? 0);
        // KTX2 header: supercompressionScheme sits at byte 44; 1 is BasisLZ (ETC1S).
        expect(buf.readUInt32LE(at + 44), url).toBe(1);
      }
    }
  });

  it('keeps every body under 320 KB on disk', () => {
    for (const url of files) {
      expect(statSync(path(url)).size, url).toBeLessThan(320 * 1024);
    }
  });
});
