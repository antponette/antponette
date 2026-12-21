/* Antponette · living paintings (WebGL2). The static <img> stays underneath as the LCP image and the fallback:
   the canvas fades in on top only after its first frame is drawn, renders only while visible, and is skipped for
   prefers-reduced-motion, Save-Data, or no WebGL2. Everything moves by a few pixels of the 1536 px art: subtle on purpose.
   Key points + depth/masks come from tools/living_prep.py (brand/living/features.json). */

const V2 = (p) => `vec2(${(+p[0]).toFixed(1)},${(+p[1]).toFixed(1)})`;
const EYE = (e) => `s = eye(s, ${V2(e.c)}, ${V2(e.r)}, ${V2(e.lid.c)}, ${V2(e.lid.ab)}, ${(+e.lid.a).toFixed(4)}, shade, lid);`;
const ARR = (pts) => `vec2[${pts.length}](${pts.map(V2).join(',')})`;

// ---------------- scene specs (art pixel coordinates) ----------------
const HERO = {
  art: [1536, 960],
  crops: { 'hero-m-720': [560, 0, 900, 960] },          // mobile source = crop of the art (images.py)
  eyes: [{ c: [906, 278], r: [25, 22], lid: { c: [903.5, 274.8], ab: [29.5, 26.4], a: .5 } },
         { c: [1030, 276], r: [29, 22], lid: { c: [1028, 275.2], ab: [42.5, 25.3], a: -.347 } }],
  head: { c: [985, 225], r: [230, 215], nose: [942, 352], neck: [990, 430] },
  ears: [{ base: [884, 188], tip: [822, 64] }, { base: [1112, 190], tip: [1160, 55] }],
  whiskers: [{ root: [915, 372], dir: -1, len: 150 }, { root: [976, 376], dir: 1, len: 200 }],
  torso: { c: [1040, 560], r: [330, 250] },
  ant: {
    box: [470, 370, 812, 612], body: [690, 540], bodyR: [125, 64],
    up: [[702, 498], [695, 480], [686, 462], [675, 444], [661, 426], [647, 408], [629, 390], [625, 385]],
    left: [[674, 521], [650, 494], [626, 478], [602, 467], [578, 458], [554, 452], [530, 448], [492, 448]],
    legL: [[662, 527], [646, 517], [630, 520], [614, 524], [598, 526], [588, 524]],
    legR: [[722, 538], [738, 535], [754, 545], [770, 556], [788, 565]],
  },
  beam: { a: [150, 40], b: [960, 430], w: 175 },
};
const VAULT = {
  art: [1280, 1024],
  crops: {},
  eyes: [{ c: [583, 248], r: [22, 17], lid: { c: [583, 249], ab: [25.5, 18], a: .505 } },
         { c: [681, 246], r: [21, 16.5], lid: { c: [682, 245.5], ab: [24.5, 18.5], a: -.19 } }],
  flame: { base: [202, 188], tip: [200, 104], core: [201, 152] },
  halo: [200, 160],
};

// ---------------- shaders ----------------
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = vec2(aPos.x * .5 + .5, .5 - aPos.y * .5); gl_Position = vec4(aPos, 0., 1.); }`;

const COMMON = (S) => `#version 300 es
precision highp float;
in vec2 vUv; out vec4 outColor;
uniform sampler2D uImg; uniform sampler2D uData;
uniform vec4 uMap; uniform vec4 uCrop;
uniform float uT, uOn, uBreath, uBlink, uGlint, uFlick, uGlow, uSway, uCss, uStepL, uStepR, uHasData;
uniform vec2 uPar, uHead, uLook, uEar;
const vec2 ART = ${V2(S.art)};
vec2 R2(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
vec3 img(vec2 p){ vec2 uv = (p - uCrop.xy) / uCrop.zw; return texture(uImg, clamp(uv, vec2(.0006), vec2(.9994)), -.35).rgb; }
vec3 dat(vec2 p){ return uHasData > .5 ? texture(uData, p / ART).rgb : vec3(.4, 0., 0.); }
float edgeF(vec2 p){ vec2 a = p - uCrop.xy, b = uCrop.xy + uCrop.zw - p; return smoothstep(0., 42., min(min(a.x, a.y), min(b.x, b.y))); }
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
// eyelids + gaze. Each eye has a lid frame fitted to the painted eye, dark rim included (centre, half-axes, tilt of
// the corner line). A blink brings down an opaque upper lid (fur mirrored from above the brow fold, so the fold leaves no seam) and
// lifts a short lower lid; both margins are crisp dark lines, and shut they meet in one thin, gently curved seam.
// Gaze (c, r) only shifts the iris + highlight; the lid samples the un-shifted fur.
vec2 eye(vec2 s, vec2 c, vec2 r, vec2 ec, vec2 ab, float ang, inout float shade, inout vec3 lid){
  vec2 g = uLook * 1.7 * (1. - smoothstep(.42, .9, length((s - c) / r)));
  if (uBlink > .002){
    vec2 q = R2(s - ec, -ang) / ab;
    if (abs(q.x) < 1. && abs(q.y) < 1.6){
      float px = 1. / ab.y;                                   // one art pixel in lid units
      float hc = sqrt(1. - q.x * q.x), top = -hc, bot = hc, meet = mix(top, bot, .64);
      float b = uBlink, on = smoothstep(0., .2, b), shut = smoothstep(.8, 1., b);
      float U = mix(top, meet, b), D = mix(bot, meet, b), y = q.y, w, off;
      if (y < .5 * (U + D)){
        float e = U + 1.2 * px * shut;                        // when shut the lids overlap: no gap at the seam
        w = smoothstep(top - .12, top + .015, y) * (1. - smoothstep(e - .8 * px, e + .8 * px, y));
        off = 2. * (top - y) - .03;                           // lid fur = the fur above, mirrored at the brow fold: no seam there
        shade += on * w * (.015 + .07 * smoothstep(.25, 1., (y - top) / max(meet - top, .01)));   // rounder toward the margin
      } else {
        float e = D - 1.2 * px * shut;
        w = smoothstep(e - .8 * px, e + .8 * px, y) * (1. - smoothstep(bot - .015, bot + .12, y));
        off = 2. * (bot - y) + .03;
        shade += on * w * (.01 + .05 * smoothstep(.25, 1., (bot - y) / max(bot - meet, .01)));
      }
      if (w > lid.z) lid = vec3(R2(vec2(0., off * ab.y), ang) + g, w);
      // lid margins: crisp dark lines (the upper one a little fuller mid-lid), one seam when shut
      float dU = (y - U) * ab.y, dD = (y - D) * ab.y;
      float line = max(exp(-pow((dU + .6) / (.85 + .45 * hc), 2.)) * smoothstep(2. * px, 6. * px, U - top), .6 * exp(-pow((dD - .55) / .75, 2.)) * smoothstep(1. * px, 4. * px, bot - D));
      // a margin only shows once it has left the fold / passed the painted rim (no dark arc on the brow at blink start)
      float tip = (1. - smoothstep(.88, 1., abs(q.x))) * smoothstep(2. * px, 6. * px, max(U - top, bot - D));
      shade += tip * (.44 * line + .1 * (1. - shut) * smoothstep(0., .8, dU) * exp(-max(dU, 0.) / 2.) * step(y, D));
    }
  }
  return s - g;
}
`;

const HERO_FRAG = (S) => {
  const A = S.ant;
  const poly = (name, pts) => `
float ${name}(vec2 p, out float u){
  const int N = ${pts.length};
  vec2 P[N] = ${ARR(pts)};
  float best = 1e9, acc = 0., tot = 0., bu = 0.;
  for (int i = 0; i < N - 1; i++) tot += length(P[i + 1] - P[i]);
  for (int i = 0; i < N - 1; i++){
    vec2 a = P[i], b = P[i + 1], pa = p - a, ba = b - a;
    float l = length(ba), h = clamp(dot(pa, ba) / (l * l), 0., 1.), d = length(pa - ba * h);
    if (d < best){ best = d; bu = (acc + h * l) / tot; }
    acc += l;
  }
  u = bu; return best;
}`;
  return COMMON(S) + poly('pUp', A.up) + poly('pLeft', A.left) + poly('pLegL', A.legL) + poly('pLegR', A.legR) + `
vec2 limb(vec2 s, vec2 base, float d, float u, float ang, float w0, float w1){
  float w = (1. - smoothstep(w0, w1, d)) * smoothstep(0., .38, u);
  vec2 v = s - base; return s - (R2(v, ang) - v) * w;
}
vec3 hash3(vec2 p){ return fract(sin(vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)))) * 43758.5453); }
float motes(vec2 p){
  float acc = 0.;
  for (int L = 0; L < 3; L++){
    float fl = float(L), cell = 52. + fl * 26.;
    vec2 q = (p + uPar * (5. + fl * 7.) - vec2(5. + fl * 2.5, -2.6 - fl * 1.4) * uT) / cell;
    vec2 id = floor(q), f = fract(q);
    vec3 h = hash3(id + fl * 17.31);
    if (h.z > .36) continue;
    vec2 c = .25 + .5 * h.xy + .1 * vec2(sin(uT * .31 + h.x * 6.28), cos(uT * .27 + h.y * 6.28));
    float d = length((f - c) * cell) / uCss;
    float r = .55 + .8 * h.x + fl * .25;
    float tw = .5 + .5 * sin(uT * (.5 + h.y) + h.z * 40.);
    acc += smoothstep(r + .9, r - .35, d) * tw * (.45 + .55 * h.y);
  }
  return acc;
}
void main(){
  vec2 p = vUv * uMap.xy + uMap.zw;
  vec2 s = p;
  float shade = 0.; vec3 lid = vec3(0.);
  // 1 · 2.5D parallax from the depth map
  float depth = dat(p).r;
  s -= uPar * (depth - .42) * 8.;
  // 2 · breathing: torso + ruff rise and widen a touch
  vec2 tq = (s - ${V2(S.torso.c)}) / ${V2(S.torso.r)};
  float wt = exp(-dot(tq, tq) * 1.15);
  s -= vec2(tq.x * .8, -1.35) * uBreath * wt;
  // 3 · head: turn (nose moves more than the skull) + tilt around the neck
  float hd = length((s - ${V2(S.head.c)}) / ${V2(S.head.r)});
  if (hd < 1.5){
    float wh = 1. - smoothstep(.75, 1.3, hd);
    vec2 nq = (s - ${V2(S.head.nose)}) / 125.;
    vec2 D = vec2(uHead.x, uHead.y * .55) * (2. + 3.2 * exp(-dot(nq, nq)));
    vec2 v = s - ${V2(S.head.neck)};
    D += (R2(v, uHead.x * .011) - v);
    s -= D * wh;
    // 4 · ears: quick flicks rotating around the ear base
    ${S.ears.map((e, i) => `{
      vec2 b = ${V2(e.base)}, ax = ${V2(e.tip)} - b, v2 = s - b; float L = length(ax);
      float u = dot(v2, ax) / (L * L), side = abs(dot(v2, vec2(-ax.y, ax.x))) / L;
      float w = smoothstep(-.05, .4, u) * (1. - smoothstep(1.12, 1.4, u)) * (1. - smoothstep(.5 * L, .85 * L, side));
      s -= (R2(v2, uEar.${'xy'[i]}) - v2) * w;
    }`).join('\n    ')}
    // 5 · whiskers sway
    ${S.whiskers.map((w, i) => `{
      vec2 v2 = s - ${V2(w.root)}; float ax = v2.x * ${w.dir.toFixed(1)}, u = clamp(ax / ${w.len.toFixed(1)}, 0., 1.);
      float slope = abs(v2.y) / max(ax, 1.);
      float w = smoothstep(.05, .3, u) * (1. - smoothstep(.5, .78, slope)) * (1. - smoothstep(1., 1.25, ax / ${w.len.toFixed(1)}));
      float a = (.7 * sin(uT * 1.25 + ${(i * 1.9).toFixed(1)}) + .3 * sin(uT * 2.3 + ${(i * 0.7 + 0.4).toFixed(1)})) * 1.3 * uOn;
      s.y -= a * u * u * w;
    }`).join('\n    ')}
    // 6 · eyes
    ${S.eyes.map(EYE).join('\n    ')}
  }
  // 7 · the golden ant
  float glint = 0.;
  if (s.x > ${A.box[0].toFixed(1)} && s.x < ${A.box[2].toFixed(1)} && s.y > ${A.box[1].toFixed(1)} && s.y < ${A.box[3].toFixed(1)}){
    float u, d;
    d = pUp(s, u);   s = limb(s, ${V2(A.up[0])}, d, u, uOn * (.022 * sin(uT * 2.7) + .009 * sin(uT * 6.1 + 1.)), 8., 16.);
    d = pLeft(s, u); s = limb(s, ${V2(A.left[0])}, d, u, uOn * (.016 * sin(uT * 2.2 + 2.1) + .007 * sin(uT * 5.3)), 8., 16.);
    d = pLegL(s, u); s = limb(s, ${V2(A.legL[0])}, d, u, uOn * (-.055 * uStepL + .006 * sin(uT * 9.)), 8., 14.);
    d = pLegR(s, u); s = limb(s, ${V2(A.legR[0])}, d, u, uOn * (-.045 * uStepR + .006 * sin(uT * 8.3 + 1.)), 8., 14.);
    vec2 bq = (s - ${V2(A.body)}) / ${V2(A.bodyR)};
    float wb = (1. - smoothstep(.6, 1.15, length(bq))) * smoothstep(596., 572., s.y);
    s.y -= uOn * (.65 * sin(uT * 2.3) + .18 * sin(uT * 5.1)) * wb;
    if (uGlint > -.5){
      vec2 gd = normalize(vec2(1., -.62));
      float pr = dot(s - ${V2([A.box[0], A.box[3]])}, gd) / 330.;
      glint = exp(-pow((pr - uGlint) / .05, 2.));
    }
  }
  s = p + (s - p) * edgeF(p);
  vec3 col = img(s);
  if (lid.z > 0.) col = mix(col, img(s + lid.xy), lid.z);
  // CSS filter of the static <img>: saturate(1.04) contrast(1.04)
  float l0 = dot(col, vec3(.213, .715, .072)); col = l0 + (col - l0) * 1.04; col = (col - .5) * 1.04 + .5;
  vec3 dd = dat(s);
  // 8 · warm window light: a slow flicker in the beam, gold glint, dust motes
  vec2 ba = ${V2(S.beam.b)} - ${V2(S.beam.a)}, pa = p - ${V2(S.beam.a)};
  float bt = dot(pa, ba) / dot(ba, ba), bd = length(pa - ba * clamp(bt, 0., 1.));
  float beam = exp(-pow(bd / ${S.beam.w.toFixed(1)}, 2.)) * smoothstep(0., .2, bt) * (1. - smoothstep(.85, 1.1, bt));
  float L = lum(col);
  col *= 1. + uFlick * (.010 + .03 * beam + .02 * smoothstep(.35, .85, L)) * vec3(1., .93, .8);
  col += vec3(1., .88, .62) * glint * dd.b * (.18 + .7 * L) * .6;
  col += vec3(1., .86, .64) * motes(p) * beam * (1. - dd.g) * (1. - dd.b) * .5 * uOn;
  col *= 1. - shade;
  outColor = vec4(clamp(col, 0., 1.), 1.);
}`;
};

const VAULT_FRAG = (S) => COMMON(S) + `
void main(){
  vec2 p = vUv * uMap.xy + uMap.zw;
  vec2 s = p;
  float shade = 0.; vec3 lid = vec3(0.);
  ${S.eyes.map(EYE).join('\n  ')}
  // candle flame: sways more toward the tip, stretches when it flares
  vec2 fb = ${V2(S.flame.base)}, ft = ${V2(S.flame.tip)};
  float u = (fb.y - s.y) / (fb.y - ft.y);
  float w = exp(-pow((s.x - fb.x) / 19., 2.)) * smoothstep(-.25, .05, u) * (1. - smoothstep(1.12, 1.45, u));
  s.x -= uSway * 2.6 * u * u * w;
  s.y += (fb.y - s.y) * .05 * uFlick * w * smoothstep(0., .4, u);
  s = p + (s - p) * edgeF(p);
  vec3 col = img(s);
  if (lid.z > 0.) col = mix(col, img(s + lid.xy), lid.z);
  vec2 cq = (p - ${V2(S.flame.core)}) / vec2(13., 42.);
  col *= 1. + .10 * uFlick * exp(-dot(cq, cq));
  float halo = exp(-pow(length(p - ${V2(S.halo)}) / 150., 2.));
  float lit = exp(-pow(length(p - ${V2(S.halo)}) / 700., 2.));
  col *= 1. + ((.05 * uFlick + .03 * uGlow) * halo + (.028 * uGlow + .01 * uFlick) * lit) * vec3(1., .9, .76);
  col *= 1. - shade;
  outColor = vec4(clamp(col, 0., 1.), 1.);
}`;

// ---------------- timing (deterministic schedules, so QA frames are repeatable) ----------------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function schedule(first, gap, seed, extra) {
  const r = rng(seed), ev = first.slice();
  let t = ev.length ? ev[ev.length - 1].t : 0;
  while (t < 3600) { t += gap[0] + r() * (gap[1] - gap[0]); ev.push(Object.assign({ t }, extra ? extra(r) : {})); }
  return ev;
}
const find = (ev, t, span) => { let lo = 0, hi = ev.length - 1, out = []; while (lo <= hi) { const m = (lo + hi) >> 1; if (ev[m].t < t - span) lo = m + 1; else hi = m - 1; } for (let i = lo; i < ev.length && ev[i].t <= t; i++) out.push(ev[i]); return out; };
const ease = (x) => x * x * (3 - 2 * x);
function blinkAt(ev, t) {
  let b = 0;
  for (const e of find(ev, t, 1)) {
    for (const st of e.double ? [e.t, e.t + .3] : [e.t]) {
      const x = t - st;
      const v = x < 0 ? 0 : x < .075 ? ease(x / .075) : x < .11 ? 1 : x < .25 ? 1 - ease((x - .11) / .14) : 0;
      b = Math.max(b, v);
    }
  }
  return b;
}
function pulseAt(ev, t, dur, shape) { let v = 0; for (const e of find(ev, t, dur + .5)) { for (const st of e.double ? [e.t, e.t + .2] : [e.t]) { const x = (t - st) / dur; if (x >= 0 && x <= 1) v += shape(x, e); } } return v; }
const wave = (t, f) => f.reduce((a, [amp, fr, ph]) => a + amp * Math.sin(t * fr + ph), 0);

function makeClock(kind) {
  if (kind === 'vault') {
    const blinks = schedule([{ t: 2.6 }], [4, 8], 7, (r) => ({ double: r() < .15 }));
    return (T) => {
      const t = T % 3600;
      const fl = wave(t, [[.45, 7.3, 0], [.3, 11.1, 1.3], [.25, 2.3, .4]]) + (Math.sin(t * 1.7) > .97 ? -.4 : 0);
      return { uBlink: blinkAt(blinks, t), uFlick: Math.max(-1, Math.min(1, fl)), uSway: wave(t, [[.6, 1.9, 0], [.4, 3.7, 2]]), uGlow: Math.sin(t * 2 * Math.PI / 5.5) * .7 + fl * .3 };
    };
  }
  const blinks = schedule([{ t: 2.15 }, { t: 5.2, double: true }], [3, 7], 11, (r) => ({ double: r() < .22 }));
  const ears = schedule([{ t: 4.05, side: 1 }], [5, 11], 23, (r) => ({ side: r() < .5 ? 0 : 1, double: r() < .35 }));
  const glints = schedule([{ t: 3.0 }], [6, 10], 31);
  const steps = schedule([{ t: 1.35, leg: 0 }, { t: 4.6, leg: 1 }], [2.5, 5], 47, (r) => ({ leg: r() < .55 ? 0 : 1 }));
  const sacc = schedule([], [.8, 2.2], 59, (r) => ({ x: (r() - .5) * .5, y: (r() - .5) * .35 }));
  return (T) => {
    const t = T % 3600;
    const e = find(ears, t, .7);
    let eL = 0, eR = 0;
    for (const x of e) for (const st of x.double ? [x.t, x.t + .19] : [x.t]) {
      const k = (t - st) / .24; if (k < 0 || k > 1) continue;
      const a = Math.sin(Math.PI * k) * (1 - k * .35) * .052;
      if (x.side === 0) eL -= a; else eR += a;
    }
    let gl = -1; for (const g of find(glints, t, 1.3)) { const k = (t - g.t) / 1.15; if (k >= 0 && k <= 1) gl = -.15 + 1.3 * k; }
    const lift = (leg) => pulseAt(steps.filter((s) => s.leg === leg), t, .42, (x) => Math.sin(Math.PI * x) ** 2);
    const sc = find(sacc, t, 2.3); const last = sc[sc.length - 1] || { x: 0, y: 0 };
    return {
      uBlink: blinkAt(blinks, t), uEar: [eL, eR], uGlint: gl, uStepL: lift(0), uStepR: lift(1),
      uFlick: wave(t, [[.55, 1.31, 0], [.3, 2.73, 1.1], [.15, 6.1, .4]]),
      uBreath: Math.sin(t * 2 * Math.PI / 4.2 - 1.2) + .18 * Math.sin(t * 4 * Math.PI / 4.2),
      drift: [.30 * Math.sin(t * .21) + .12 * Math.sin(t * .47 + 1.3), .22 * Math.sin(t * .17 + .6) + .08 * Math.sin(t * .39)],
      idle: [.2 * Math.sin(t * .33) + .08 * Math.sin(t * .71 + 1), .14 * Math.sin(t * .27 + 2)],
      sacc: [last.x, last.y],
    };
  };
}

// ---------------- WebGL plumbing ----------------
function compile(gl, type, src) {
  const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
  return sh;
}
function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  return p;
}
function texture(gl, src, mips, raw) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, raw ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i)); i.onerror = rej; i.src = url; });
function objPos(el) {
  const v = (getComputedStyle(el).objectPosition || '50% 50%').split(/\s+/);
  const f = (x) => (x && x.endsWith('%') ? parseFloat(x) / 100 : x === 'left' || x === 'top' ? 0 : x === 'right' || x === 'bottom' ? 1 : .5);
  return [f(v[0]), f(v[1])];
}

const ALL = [];
let FROZEN = null;
const mobile = () => matchMedia('(max-width: 760px), (pointer: coarse)').matches;

export async function mountLiving(box, kind = 'hero') {
  const imgEl = box && box.querySelector('img');
  if (!imgEl || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if (navigator.connection && navigator.connection.saveData) return null;
  const S = kind === 'vault' ? VAULT : HERO;
  const canvas = document.createElement('canvas');
  canvas.className = 'living'; canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default' });
  if (!gl) return null;
  let prog;
  try { prog = program(gl, kind === 'vault' ? VAULT_FRAG(S) : HERO_FRAG(S)); } catch (e) { console.warn('living:', e.message); return null; }
  const U = {}; const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(prog, i); U[a.name] = gl.getUniformLocation(prog, a.name); }
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // textures: the colour image is whatever the <img> already shows (cached), the data map is optional
  let src = '', crop = [0, 0, S.art[0], S.art[1]], texImg = null, natW = 1, natH = 1;
  async function loadColour() {
    if (!imgEl.complete || !imgEl.naturalWidth) await new Promise((r) => imgEl.addEventListener('load', r, { once: true }));
    const url = imgEl.currentSrc || imgEl.src; if (url === src) return; src = url;
    const im = await loadImg(url);
    const key = Object.keys(S.crops).find((k) => url.includes(k));
    crop = key ? S.crops[key] : [0, 0, S.art[0], S.art[1]];
    natW = im.naturalWidth; natH = im.naturalHeight;
    gl.activeTexture(gl.TEXTURE0); if (texImg) gl.deleteTexture(texImg); texImg = texture(gl, im, true, false);
  }
  await loadColour();
  let texData = null;
  const dataUrl = box.dataset.depth;
  if (dataUrl) { try { const di = await loadImg(dataUrl); gl.activeTexture(gl.TEXTURE1); texData = texture(gl, di, false, true); } catch { texData = null; } }
  if (!texData) { gl.activeTexture(gl.TEXTURE1); texData = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texData); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([100, 0, 0, 255])); }
  gl.useProgram(prog);
  gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uData, 1); gl.uniform1f(U.uHasData, dataUrl ? 1 : 0);

  const clock = makeClock(kind);
  const st = { ptr: [0, 0], ptrH: [0, 0], par: [0, 0], head: [0, 0], look: [0, 0], scale: 1, w: 0, h: 0, map: [1, 1, 0, 0], css: 1, vis: false, raf: 0, t0: performance.now(), last: 0, frames: [], drawn: 0, dead: false };
  box.appendChild(canvas);

  function layout() {
    const w = imgEl.clientWidth || box.clientWidth, h = imgEl.clientHeight || box.clientHeight;
    if (!w || !h) return;
    const mob = mobile();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cap = mob ? 0.7e6 : 2.4e6;   // phones: at most 2× and 0.7 MP (3× screens render at 2×)
    const k = Math.min(1, Math.sqrt(cap / (w * h * dpr * dpr))) * st.scale;
    canvas.width = Math.max(2, Math.round(w * dpr * k)); canvas.height = Math.max(2, Math.round(h * dpr * k));
    const sc = Math.max(w / natW, h / natH), sw = natW * sc, sh = natH * sc;
    const [px, py] = objPos(imgEl);
    const ox = (w - sw) * px, oy = (h - sh) * py;
    const cw = crop[2] / sw, ch = crop[3] / sh;         // art px per css px
    st.map = [w * cw, h * ch, crop[0] - ox * cw, crop[1] - oy * ch];
    st.css = cw; st.w = w; st.h = h;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  // pointer: parallax from the viewport centre, head + eyes toward the cursor around the face
  const headArt = kind === 'hero' ? S.head.c : [S.art[0] / 2, S.art[1] * .3];
  function onMove(e) {
    st.ptr = [Math.max(-1, Math.min(1, (e.clientX / innerWidth) * 2 - 1)), Math.max(-1, Math.min(1, (e.clientY / innerHeight) * 2 - 1))];
    const r = box.getBoundingClientRect();
    const hx = r.left + ((headArt[0] - st.map[2]) / st.map[0]) * r.width, hy = r.top + ((headArt[1] - st.map[3]) / st.map[1]) * r.height;
    st.ptrH = [Math.max(-1, Math.min(1, (e.clientX - hx) / (innerWidth * .45))), Math.max(-1, Math.min(1, (e.clientY - hy) / (innerHeight * .5)))];
  }
  let g0 = null;
  function onTilt(e) {
    if (e.gamma == null || e.beta == null) return;
    if (!g0) g0 = [e.gamma, e.beta];
    const x = Math.max(-1, Math.min(1, (e.gamma - g0[0]) / 22)), y = Math.max(-1, Math.min(1, (e.beta - g0[1]) / 22));
    st.ptr = [x, y]; st.ptrH = [x * .8, y * .6];
  }
  addEventListener('pointermove', onMove, { passive: true });
  if (mobile()) addEventListener('deviceorientation', onTilt, { passive: true });

  function uniforms(t, dt, frozen) {
    const c = clock(t);
    const on = frozen ? Math.min(1, t / 1.6) : ease(Math.min(1, (performance.now() - st.t0) / 1600));
    const k = (rate) => (frozen ? 1 : 1 - Math.exp(-dt * rate));
    const d = c.drift || [0, 0];
    const tgtPar = [st.ptr[0] * .85 + d[0], st.ptr[1] * .6 + d[1]];
    st.par = st.par.map((v, i) => v + (tgtPar[i] - v) * k(2.2));
    const idle = c.idle || [0, 0];
    st.head = st.head.map((v, i) => v + (st.ptrH[i] * .85 + idle[i] - v) * k(1.6));
    const sc = c.sacc || [0, 0];
    st.look = st.look.map((v, i) => v + (st.ptrH[i] * .9 + sc[i] - v) * k(9));
    gl.uniform1f(U.uT, t); gl.uniform1f(U.uOn, on);
    if (U.uPar) gl.uniform2f(U.uPar, st.par[0] * on, st.par[1] * on);
    if (U.uHead) gl.uniform2f(U.uHead, st.head[0] * on, st.head[1] * on);
    if (U.uLook) gl.uniform2f(U.uLook, kind === 'hero' ? st.look[0] * on : 0, kind === 'hero' ? st.look[1] * on : 0);
    if (U.uBreath) gl.uniform1f(U.uBreath, (c.uBreath || 0) * on);
    gl.uniform1f(U.uBlink, c.uBlink * on);
    if (U.uEar) gl.uniform2f(U.uEar, c.uEar[0] * on, c.uEar[1] * on);
    if (U.uGlint) gl.uniform1f(U.uGlint, on > .5 ? c.uGlint : -1);
    if (U.uStepL) gl.uniform1f(U.uStepL, c.uStepL || 0);
    if (U.uStepR) gl.uniform1f(U.uStepR, c.uStepR || 0);
    gl.uniform1f(U.uFlick, c.uFlick * on);
    if (U.uGlow) gl.uniform1f(U.uGlow, (c.uGlow || 0) * on);
    if (U.uSway) gl.uniform1f(U.uSway, (c.uSway || 0) * on);
    if (U.uCss) gl.uniform1f(U.uCss, st.css);
    gl.uniform4f(U.uMap, ...st.map);
    gl.uniform4f(U.uCrop, ...crop);
  }
  function draw(t, dt, frozen) {
    if (st.dead) return;
    uniforms(t, dt, frozen);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!st.drawn++) requestAnimationFrame(() => canvas.classList.add('on'));
  }
  function frame(now) {
    st.raf = 0;
    if (!st.vis || document.hidden || FROZEN) return;
    const dt = st.last ? Math.min(.1, (now - st.last) / 1000) : 1 / 60;
    if (st.last) { st.frames.push(now - st.last); if (st.frames.length > 240) st.frames.shift(); }
    st.last = now;
    draw((now - st.t0) / 1000, dt, false);
    adapt();
    st.raf = requestAnimationFrame(frame);
  }
  // performance guard: if frames are slow (and not just a 30 Hz display cap), render fewer pixels
  let checked = 0;
  function adapt() {
    if (st.frames.length < 90 || ++checked % 90) return;
    const f = st.frames.slice(-90), avg = f.reduce((a, b) => a + b, 0) / f.length;
    const sd = Math.sqrt(f.reduce((a, b) => a + (b - avg) ** 2, 0) / f.length);
    if (avg > 24 && !(Math.abs(avg - 33.3) < 2 && sd < 2) && st.scale > .56) { st.scale *= .85; layout(); }
  }
  const play = () => { if (!st.raf && st.vis && !document.hidden && !FROZEN) { st.last = 0; st.raf = requestAnimationFrame(frame); } };
  const io = new IntersectionObserver((es) => { st.vis = es[es.length - 1].isIntersecting; if (st.vis) play(); }, { rootMargin: '80px' });
  io.observe(box);
  const onVis = () => play();
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(() => { loadColour().then(() => { layout(); if (!st.raf) draw((performance.now() - st.t0) / 1000, 0, false); }).catch(() => {}); });
  ro.observe(box);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); kill(); });
  function kill() {
    st.dead = true; cancelAnimationFrame(st.raf); io.disconnect(); ro.disconnect();
    removeEventListener('pointermove', onMove); removeEventListener('deviceorientation', onTilt); document.removeEventListener('visibilitychange', onVis);
    canvas.remove();
  }
  layout();
  draw(0, 0, false);
  const api = {
    kind, canvas, kill, map: () => st.map.slice(),
    freeze(t, px = 0, py = 0) { st.ptr = [px, py]; st.ptrH = [px, py]; draw(t, 0, true); },
    stats() { const f = st.frames.slice(-120); const avg = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 0; return { kind, fps: avg ? +(1000 / avg).toFixed(1) : 0, frames: st.drawn, scale: +st.scale.toFixed(2), px: [canvas.width, canvas.height], css: [st.w, st.h] }; },
    resume() { play(); },
    bench(n = 120) { const px = new Uint8Array(4); const t0 = performance.now(); for (let i = 0; i < n; i++) { draw(3 + i / 60, 1 / 60, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t0) / n).toFixed(2); },  // forces each frame to finish on the GPU
  };
  ALL.push(api);
  return api;
}

// QA hook (headless frame capture + fps): freeze every living canvas at time t with a fixed pointer
window.__living = {
  list: ALL,
  freeze(t, px, py) { FROZEN = true; ALL.forEach((a) => a.freeze(t, px, py)); return ALL.length; },
  resume() { FROZEN = null; ALL.forEach((a) => a.resume()); },
  stats() { return ALL.map((a) => a.stats()); },
  bench(n) { return ALL.map((a) => ({ kind: a.kind, msPerFrame: a.bench(n), px: a.stats().px })); },
};
