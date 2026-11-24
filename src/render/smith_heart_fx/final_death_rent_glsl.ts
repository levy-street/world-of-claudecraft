// The vault over the Heart tearing open (final_death_rent_fx.ts): a disc
// of dark stone seen from under it, broken into jagged plates. Cracks of
// gold light race out from its middle (uCrack, a share of the radius), then
// whole plates fall away from the middle out (uOpen), so the gap's edge is
// the plates' own broken edges, never a soft circle; the plates on the lip
// catch the sky's light through the gap (uRim). Normal blending (the gap is
// discarded: the sky shows through it). No pow (every falloff a product).

export const RENT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const RENT_FRAG = /* glsl */ `
  uniform float uAlpha;
  uniform float uOpen;
  uniform float uCrack;
  uniform float uRim;
  uniform float uTime;
  varying vec2 vUv;
  vec2 rh2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  float rh1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float rn(vec2 p) {
    vec2 i = floor(p);
    vec2 g = fract(p);
    g = g * g * (3.0 - 2.0 * g);
    return mix(mix(rh1(i), rh1(i + vec2(1.0, 0.0)), g.x), mix(rh1(i + vec2(0.0, 1.0)), rh1(i + vec2(1.0, 1.0)), g.x), g.y);
  }
  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;
    // The plates: a Voronoi of the disc, warped so no two are alike.
    vec2 q = c * 7.0 + (vec2(rn(c * 3.1), rn(c * 3.1 + 7.7)) - 0.5) * 1.4;
    vec2 qi = floor(q);
    vec2 qf = fract(q);
    float f1 = 8.0;
    float f2 = 8.0;
    vec2 cell = vec2(0.0);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 s = o + rh2(qi + o);
        float d = length(s - qf);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          cell = qi + o;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
    float id = rh1(cell);
    // The plate's own place on the disc (its seed), ragged by its id.
    vec2 seed = (cell + rh2(cell)) / 7.0;
    float cr = length(seed) * (0.85 + 0.3 * id);
    // Gone: the plates inside the gap have fallen.
    if (cr < uOpen) discard;
    float edge = f2 - f1;
    // The cracks of light racing out from the middle, then the lip's glow.
    float reach = uCrack * 1.25;
    float crackOn = 1.0 - smoothstep(reach - 0.12, reach, cr);
    // The seams glow only near the tear (cooling to dark rock further out).
    float near = 1.0 - smoothstep(uOpen, uOpen + 0.4, cr);
    float line = (1.0 - smoothstep(0.0, 0.04, edge)) * crackOn * (0.15 + 0.85 * near);
    float lip = (1.0 - smoothstep(0.0, 0.13, cr - uOpen)) * step(0.001, uOpen);
    // Dark slate, each plate its own value, a little grain.
    float grain = rn(c * 40.0) * 0.5 + rn(c * 13.0) * 0.5;
    vec3 rock = mix(vec3(0.016, 0.016, 0.022), vec3(0.06, 0.055, 0.058), id * 0.7 + grain * 0.3);
    // Lit from the tear: the plates near it catch the sky, the far ones sink
    // into the dark (no hard rim to the disc).
    rock *= 0.45 + 1.1 * (1.0 - smoothstep(uOpen, uOpen + 0.55, cr)) * uRim;
    // Each plate shaded from its edge in (a bevel of broken stone).
    rock *= 0.55 + 0.45 * smoothstep(0.0, 0.25, edge);
    vec3 gold = vec3(1.0, 0.72, 0.34);
    vec3 col = rock;
    col += gold * line * (1.6 + 0.6 * sin(uTime * 9.0 + id * 20.0));
    col += gold * lip * uRim * (0.25 + 0.75 * (1.0 - smoothstep(0.0, 0.12, edge)));
    float a = uAlpha * (1.0 - smoothstep(0.72, 1.0, r));
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;
