// The mountain over the Heart breaking open (final_death_rent_fx.ts), its two
// programs. No pow anywhere (every falloff a product or a smoothstep).
//  - The shell: the vault's dark rock seen from under it, in yards. Its hole
//    is cut on the chunks' own jagged edge (`rentEdge`, final_death_rent_core.ts),
//    gold cracks race out from the middle in jagged lines (radial forks and
//    broken arcs, never a cell mosaic), the stone behind the chunks about to
//    fall glows through their seams, and the hole's lip catches the sky.
//  - The chunks: thick faceted rock (flat facets off the screen derivatives),
//    instanced. Dark stone, the faces turned to the hole lit gold by the edge,
//    the falling ones lit from above by the sky as they pass under the hole,
//    the far ones sinking into the dark. Opaque; faded in and out by a
//    screen-door dither so they keep their depth.

import { RENT_EDGE_GLSL } from './final_death_rent_core';

export const RENT_SHELL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const RENT_SHELL_FRAG = /* glsl */ `
  uniform float uAlpha;
  uniform float uOpenR;
  uniform float uCrackR;
  uniform float uHoleR;
  uniform float uRim;
  uniform float uR;
  uniform float uTime;
  varying vec2 vUv;
  ${RENT_EDGE_GLSL}
  float rh1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float rn(vec2 p) {
    vec2 i = floor(p);
    vec2 g = fract(p);
    g = g * g * (3.0 - 2.0 * g);
    return mix(mix(rh1(i), rh1(i + vec2(1.0, 0.0)), g.x), mix(rh1(i + vec2(0.0, 1.0)), rh1(i + vec2(1.0, 1.0)), g.x), g.y);
  }
  float wrapA(float a) { return mod(a + 3.14159265, 6.2831853) - 3.14159265; }
  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * uR;
    float r = length(p);
    if (r > uR) discard;
    float a = atan(p.y, p.x);
    float edge = rentEdge(a);
    // The hole, cut on the chunks' own edge.
    if (r < uOpenR * edge) discard;
    // Dark stone, a slow mottle and a fine grain (no cells, no plates).
    float mott = rn(p * 0.09) * 0.6 + rn(p * 0.31) * 0.4;
    float grain = rn(p * 2.3);
    vec3 col = mix(vec3(0.018, 0.017, 0.022), vec3(0.06, 0.052, 0.05), mott) * (0.8 + 0.4 * grain);
    // The cracks: forks running out from the middle, each wandering, each
    // stopping at its own reach behind the front.
    float line = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float th = fi * 0.6981317 + (rh1(vec2(fi, 3.1)) - 0.5) * 0.5;
      float wob = (rn(vec2(r * 0.07, fi * 3.7)) - 0.5) * 0.9 + (rn(vec2(r * 0.33, fi * 5.1)) - 0.5) * 0.22;
      float dA = abs(wrapA(a - th - wob)) * r;
      float reach = uCrackR * (0.7 + 0.3 * rh1(vec2(fi, 7.7)));
      float on = 1.0 - smoothstep(reach - 3.0, reach, r);
      float w = 0.18 + 0.55 * (1.0 - smoothstep(0.0, uR, r));
      line = max(line, (1.0 - smoothstep(0.0, w, dA)) * on);
    }
    // ...and broken arcs between them.
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float rr = uHoleR * (0.55 + 0.42 * fk) + 2.0 * (rn(vec2(a * 3.0, fk * 9.0)) - 0.5);
      float seg = smoothstep(0.42, 0.5, rn(vec2(a * 2.6 + fk * 4.0, fk)));
      float on = 1.0 - smoothstep(uCrackR * 0.8 - 2.0, uCrackR * 0.8, rr);
      line = max(line, (1.0 - smoothstep(0.0, 0.3, abs(r - rr))) * seg * on);
    }
    vec3 gold = vec3(1.0, 0.7, 0.32);
    float nearHole = 1.0 - smoothstep(uHoleR * 0.6, uR * 0.9, r);
    line *= 1.0 - smoothstep(30.0, 42.0, r);
    col += gold * line * (0.5 + 2.2 * nearHole) * (0.85 + 0.15 * sin(uTime * 11.0 + r));
    // Behind the chunks that will fall, the stone glows through their seams.
    float zone = 1.0 - smoothstep(uHoleR * edge - 3.0, uHoleR * edge - 0.5, r);
    float lit = 1.0 - smoothstep(uCrackR - 5.0, uCrackR, r);
    col += gold * zone * lit * (0.55 + 0.45 * rn(p * 0.6));
    // The lip catches the sky in broken patches (never a clean ring).
    float lip = (1.0 - smoothstep(0.0, 3.0, r - uOpenR * edge)) * step(0.001, uOpenR);
    col += gold * lip * uRim * 0.7 * smoothstep(0.3, 0.75, rn(vec2(a * 7.0, r * 0.2)));
    // The far shell sinks into the dark, its outline broken, never a disc.
    col *= 1.0 - 0.55 * smoothstep(0.5, 1.0, r / uR);
    float outline = 0.82 + 0.1 * rentEdge(a * 2.0 + 1.3) + 0.08 * rn(p * 0.05);
    float alpha = uAlpha * (1.0 - smoothstep(0.6 * outline, outline, r / uR));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

export const RENT_CHUNK_VERT = /* glsl */ `
  attribute vec2 aRock;
  varying vec3 vW;
  varying vec3 vL;
  varying vec2 vRock;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vL = position;
    vRock = aRock;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const RENT_CHUNK_FRAG = /* glsl */ `
  uniform vec3 uCenter;
  uniform float uOpenR;
  uniform float uCrackR;
  uniform float uRim;
  uniform float uSky;
  uniform float uAlpha;
  uniform float uR;
  varying vec3 vW;
  varying vec3 vL;
  varying vec2 vRock;
  ${RENT_EDGE_GLSL}
  void main() {
    // Faded by a screen-door dither (opaque, so the chunks keep their depth).
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (ign > uAlpha) discard;
    // Flat facets: the face's own normal.
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
    vec2 h = uCenter.xz - vW.xz;
    float d = length(h);
    vec2 hd = h / max(d, 0.001);
    float edgeR = uOpenR * rentEdge(atan(-h.y, -h.x));
    float toward = max(0.0, dot(n.xz, hd));
    float under = max(0.0, -n.y);
    float topf = max(0.0, n.y);
    float lipNear = 1.0 - smoothstep(0.0, 6.0, d - edgeR);
    float below = clamp((uCenter.y - vW.y) / 6.0, 0.0, 1.0);
    // Dark stone, each chunk its own value, a grain over its faces.
    float grain = fract(sin(dot(floor(vL * 5.0 + vRock.y * 17.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec3 rock = mix(vec3(0.022, 0.021, 0.026), vec3(0.075, 0.066, 0.062), vRock.x) * (0.8 + 0.4 * grain);
    vec3 col = rock * (0.5 + 0.5 * under);
    vec3 gold = vec3(1.0, 0.68, 0.3);
    // Only the broken faces turned to the hole, up at the vault, catch its
    // gold; the rest of the rim stays dark rock, and what falls loses it.
    float atVault = 1.0 - smoothstep(6.0, 16.0, uCenter.y - vW.y);
    col += gold * toward * toward * lipNear * atVault * uRim * 1.5 * (1.0 - 0.7 * under);
    col += gold * under * lipNear * atVault * uRim * 0.04;
    // The cracks' heat on their sides before they break (gone once open).
    float hot = (1.0 - smoothstep(uCrackR - 4.0, uCrackR, d)) * (1.0 - abs(n.y));
    col += gold * hot * 0.3 * (1.0 - uRim);
    // The sky on the tops of what falls under the hole; a warm edge facing in.
    float inHole = 1.0 - smoothstep(edgeR * 0.7, edgeR * 1.15, d);
    col += vec3(0.85, 0.8, 0.72) * topf * inHole * below * uSky * 0.45;
    col += gold * toward * toward * inHole * below * (1.0 - atVault) * uSky * 0.12;
    // The far ones sink into the dark.
    col *= 1.0 - 0.75 * smoothstep(0.4, 0.8, d / uR);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
