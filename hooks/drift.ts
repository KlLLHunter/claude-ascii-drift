// The ascii-drift backdrop on the GPU. The Svg under it is a still field of
// glyphs; this reads it as a texture, gives every cell a glyph borrowed from a
// random other cell that changes now and then, lays a slow prism glint over the
// field, and swims a hammerhead shark made of the same cells through it. The
// chat column is kept darker so its words stay clear.
import {
  abs,
  atan,
  range,
  table,
  buffer,
  clamp,
  composer,
  cos,
  dot,
  exp,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  picture,
  pointers,
  px,
  scene,
  shader,
  sin,
  size,
  smoothstep,
  step,
  time,
  dt,
  turn,
  vec2,
  vec3,
  values,
  vec4,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// The atlas, as gen_atlas.py lays it out in the Svg's own units: big glyphs,
// so they stay sharp when drawn smaller on screen.
const AW = 3200
const AH = 1800
const ACW = 16.2
const ACH = 30
// The screen grid, in points: each cell draws one atlas glyph shrunk to fit.
// A cell is 8 points tall, and never under MIN_CELL_PX of the screen's own
// pixels: at 100% scaling 8 points is 8 pixels, too few to read a glyph, so
// there the cells grow (see cellH).
const DCW = 4.32
const DCH = 8
const MIN_CELL_PX = 11
// The space the shark swims in: a 4800 x 2700 page sliced to fill the window.
const VW = 4800
const VH = 2700
// The atlas colors: page and glyph, as gen_atlas.py paints them.
const FG_LUM = 0.44
// The shark's scale: 1 is about 640 page units nose to tail.
const S = 2.175
// The atlas rows that hold dense glyphs only (gen_atlas.py), for the shark.
const DENSE_ROW = 25
const DENSE_ROWS = 10
// The atlas rows of water glyphs, one glyph each: ~ = - . (gen_atlas.py).
const WATER_ROW = 21
// The settings pane's knobs (register.tsx sends them). A shader takes 8
// numbers, so most hold two: a high part that changes now and then and a low
// part, value = high * K + low. A change of the low part alone eases within
// its band; a change of the high part sweeps the low one for a moment, so the
// low part is always the one that shows least.
// form: (mode * 10 + page) * 13 + pace quarters. mode: how many sharks swim
// (0 to 2), plus 3 when the water is glass that bends the grid and catches
// light instead of being drawn in glyphs; page: the page's colour, 0 for the
// palette's own, 1 to 8 a hue, 9 grey; pace (0 to 3): how fast the field's
// glyphs change.
// tone: (palette * 11 + shade tenths) * 11 + sheen tenths. palette: which set
// of PALETTES rows; shade (0 to 1): how calm the page is kept under the text;
// sheen (0 to 1): how much of the prism's colours ripple over the sharks.
// waves: ripple tenths * 21 + splash tenths. ripple: how much a moving cursor
// stirs the water; splash: how big a press is. Each 0 to 2.
// lamp: light tenths * 21 + glint twentieths. light (0 to 2): how strong the
// light is, the pool on the page, the glow and the flash of a press; glint
// (0 to 1): the prism glint.
// shape: bright twentieths * 21 + outline tenths. bright (0.5 to 1.5, as
// 0.5 + twentieths): the field's glyphs; outline (0 to 2): how wide the dark
// border round each shark is, 1 as first drawn.
// body: shark lightness tenths * 26 + swim tenths. The lightness (1 to 10, 0
// for the part's own) of a picked shark colour, 10 white for grey; swim (0 to
// 2.5): how fast the sharks swim, 1 as the routes were made.
// tintA: glyph * 32 + light, tintB: shark * 32 + tail: each part's colour, 0
// for the palette's own, 1 to 28 a hue round the wheel, 29 grey (see tint).
// tail: the colour the sharks shade into toward the tail, 0 for none.
const knob = values({
  form: [0, 779],
  tone: [0, 604],
  waves: [0, 440],
  lamp: [0, 440],
  shape: [0, 440],
  body: [0, 285],
  tintA: [0, 1023],
  tintB: [0, 1023],
})
function high(v: number, k: number): number {
  return floor(v / k + 0.01)
}
function low(v: number, k: number): number {
  return floor(v - high(v, k) * k + 0.5)
}
function knobMode(): number {
  return high(knob.form, 130)
}
function knobPage(): number {
  return high(knob.form - knobMode() * 130, 13)
}
function knobPace(): number {
  return low(knob.form, 13) / 4
}
function knobPalette(): number {
  return high(knob.tone, 121)
}
function knobShade(): number {
  return high(knob.tone - knobPalette() * 121, 11) / 10
}
function knobSheen(): number {
  return low(knob.tone, 11) / 10
}
function knobSwim(): number {
  return low(knob.body, 26) / 10
}
function knobSharkLight(): number {
  return high(knob.body, 26) / 10
}
function knobRipple(): number {
  return high(knob.waves, 21) / 10
}
function knobSplash(): number {
  return low(knob.waves, 21) / 10
}
function knobLight(): number {
  return high(knob.lamp, 21) / 10
}
function knobBright(): number {
  return 0.5 + high(knob.shape, 21) / 20
}
function knobOutline(): number {
  return low(knob.shape, 21) / 10
}
function knobGlint(): number {
  return low(knob.lamp, 21) / 20
}

// One channel of a hue, 0 to 1 round the wheel.
function hueOf(x: number): number {
  return clamp(abs(fract(x) * 6 - 3) - 1, 0, 1)
}
// A colour from hue, saturation and lightness, as register.tsx's hsl.
function hsl(h: number, s: number, l: number): vec3 {
  const c = s * (1 - abs(2 * l - 1))
  return vec3(l + c * (hueOf(h) - 0.5), l + c * (hueOf(h + 0.66667) - 0.5), l + c * (hueOf(h + 0.33333) - 0.5))
}
// A part's colour: its palette's own at 0, else hue i of 28 at the part's
// saturation and lightness, grey at 29. The saturation and lightness are
// register.tsx's STRIP, for a dark palette and a light one.
// `hues` is how many hues the part has before its grey (28, or 8 for the
// page), and `lift` a lightness to use instead of the part's, when above 0.
function tint(i: number, own: vec3, dark: vec2, pale: vec2, light: number, hues: number, lift: number): vec3 {
  const sl = vec2(mix(dark, pale, light))
  const grey = step(hues + 0.5, i)
  const l = mix(sl.y, lift, step(0.05, lift))
  const c = hsl((i - 1) / hues, sl.x * (1 - grey), l)
  return vec3(mix(own, c, step(0.5, i)))
}

// Each palette, four rows: the page and 1 for a light one; the glyphs and how
// strong the prism glint is; the sharks and how much prism sheen they carry;
// the foam, flash and glass-light colour.
const PALETTES = table([
  // obsidian
  [0.043, 0.043, 0.055, 0], [0.4, 0.42, 0.5, 1], [0.6, 0.68, 0.82, 0.55], [0.92, 0.91, 0.9, 0],
  // midnight
  [0.035, 0.035, 0.075, 0], [0.42, 0.4, 0.62, 0.7], [0.66, 0.62, 0.9, 0.6], [0.9, 0.88, 1.0, 0],
  // embers
  [0.055, 0.04, 0.035, 0], [0.55, 0.4, 0.3, 0.45], [0.85, 0.6, 0.42, 0.45], [1.0, 0.86, 0.62, 0],
  // paper
  [0.93, 0.905, 0.85, 1], [0.3, 0.26, 0.21, 0.3], [0.16, 0.19, 0.25, 0.3], [0.12, 0.1, 0.08, 0],
  // snow
  [0.92, 0.93, 0.95, 1], [0.27, 0.3, 0.38, 0.4], [0.14, 0.18, 0.28, 0.35], [0.08, 0.1, 0.16, 0],
])

// Row i of the palette the knob names.
function pal(i: number): vec4 {
  return vec4(PALETTES.at(knobPalette() * 4 + i))
}

function hash(c: vec2): number {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453)
}

// Where a point of the window lands in the Svg, which is drawn sliced to fill.
function toSvg(point: vec2): vec2 {
  const s = max(size.x / VW, size.y / VH)
  const off = vec2((size.x - VW * s) * 0.5, (size.y - VH * s) * 0.5)
  return vec2((point - off) / s)
}

// Where a point of the window lands in the atlas Svg, and back.
function toAtlas(point: vec2): vec2 {
  const s = max(size.x / AW, size.y / AH)
  const off = vec2((size.x - AW * s) * 0.5, (size.y - AH * s) * 0.5)
  return vec2((point - off) / s)
}

function atlasUv(q: vec2): vec2 {
  const s = max(size.x / AW, size.y / AH)
  const off = vec2((size.x - AW * s) * 0.5, (size.y - AH * s) * 0.5)
  return vec2((q * s + off) / size)
}

// How much glyph ink the atlas has at a point of it, 0 to 1. Only the middle
// of a cell is read, so no neighbour's overhang comes along.
function ink(q: vec2, local: vec2): number {
  const c = scene.sample(atlasUv(q))
  const lum = dot(vec3(c.rgb), vec3(0.299, 0.587, 0.114))
  const inside =
    smoothstep(0.6, 1.5, local.x) * (1 - smoothstep(ACW - 1.5, ACW - 0.6, local.x)) *
    smoothstep(0.75, 2.2, local.y) * (1 - smoothstep(ACH - 2.2, ACH - 0.75, local.y))
  return clamp((lum - 0.045) / (FG_LUM - 0.045), 0, 1) * inside
}

// The distance from p to a tapered capsule from a (radius ra) to b (radius rb).
function capsule(p: vec2, a: vec2, b: vec2, ra: number, rb: number): number {
  const pa = vec2(p - a)
  const ba = vec2(b - a)
  const h = clamp(dot(pa, ba) / dot(ba, ba), 0, 1)
  return length(vec2(pa - ba * h)) - mix(ra, rb, h)
}

// ROUTES BEGIN (gen_routes.py: do not edit by hand)
// Two routes of 40 arcs each, 400 page units an arc: rows 0 to 39 the big
// shark's, 40 to 79 the small one's. A row is where its arc starts: x, y,
// heading, curvature.
const LSEG = 400
const ROWS_PER = 40
const ROUTE = table([
  [-900, 1200, 0, 0.000523075],
  [-502.91, 1241.7, 0.20923, 0.000273033],
  [-116.95, 1346, 0.31844, 0.000152178],
  [258.9, 1482.7, 0.37931, 9.36239e-05],
  [627.61, 1637.7, 0.41676, 6.83937e-05],
  [991.11, 1804.6, 0.44412, -0.000602366],
  [1369.4, 1931.5, 0.20318, -0.000328461],
  [1765.4, 1986.3, 0.071791, -0.000195724],
  [2165, 1999.3, -0.0064988, -0.000134903],
  [2564.8, 1986, -0.06046, -0.000966257],
  [2949.6, 1886.2, -0.44696, -0.0024564],
  [3176.6, 1576.4, -1.4295, -0.00294118],
  [3013.6, 1236.1, -2.606, -0.0024564],
  [2629.8, 1219.1, -3.5886, 0.000581775],
  [2252.3, 1348.7, -3.3558, 0.000332158],
  [1857, 1407.5, -3.223, 0.000213089],
  [1457.4, 1423, -3.1377, 0.000169049],
  [1057.8, 1408, -3.0701, 0.00166667],
  [696.88, 1253.4, -2.4035, 0.00166667],
  [508.87, 908.67, -1.7368, 0.00166667],
  [574.27, 521.52, -1.0701, 0.00166667],
  [865.06, 257.7, -0.40346, 0.000803005],
  [1251.7, 161.92, -0.082259, 0.000399756],
  [1651.2, 161, 0.077644, 0.000208965],
  [2048.3, 208.65, 0.16123, 0.000116595],
  [2441.4, 282.04, 0.20787, 7.18367e-05],
  [2831.6, 370.2, 0.2366, 5.26195e-05],
  [3219.4, 468.05, 0.25765, 0.00166667],
  [3545.5, 686.81, 0.92432, 0.00166667],
  [3666.4, 1060.4, 1.591, 0.00166667],
  [3530.5, 1428.7, 2.2577, -0.00153846],
  [3384.8, 1794.5, 1.6423, -0.00153846],
  [3476.9, 2177.2, 1.0269, -0.00153846],
  [3773.1, 2436.6, 0.4115, -0.00136511],
  [4164.4, 2491.1, -0.13455, -0.000365434],
  [4555.4, 2408.8, -0.28072, -0.000102154],
  [4937.4, 2290.1, -0.32158, -2.98261e-05],
  [5316.1, 2161.4, -0.33351, -9.20577e-06],
  [5693.9, 2029.8, -0.3372, -3.06253e-06],
  [6071.2, 1897.2, -0.33842, -1.13418e-06],
  [5700, 1600, 3.1416, 0.000513053],
  [5302.8, 1559.1, 3.3468, 0.000258523],
  [4916.1, 1457.5, 3.4502, 0.000136991],
  [4538.5, 1325.6, 3.505, 7.79257e-05],
  [4166.9, 1177.6, 3.5362, 4.95405e-05],
  [3799.2, 1020.2, 3.556, 3.85772e-05],
  [3434.3, 856.32, 3.5714, -0.00109311],
  [3046.3, 773.13, 3.1342, -0.000603183],
  [2650.6, 824.08, 2.8929, -0.00179933],
  [2329.4, 1047.8, 2.1732, -0.00425532],
  [2416.4, 1390.4, 0.47106, -0.00179933],
  [2805.4, 1433.8, -0.24867, 0.00166667],
  [3196.6, 1467, 0.41799, 0.00166667],
  [3483.6, 1735.1, 1.0847, 0.00166667],
  [3543.3, 2123.1, 1.7513, 0.00166667],
  [3350.3, 2465, 2.418, 0.0013041],
  [2996.4, 2641.6, 2.9396, 0.000650884],
  [2598.6, 2670.2, 3.2, 0.000344559],
  [2202.1, 2619.5, 3.3378, 0.000196355],
  [1813.3, 2526.2, 3.4164, 0.000125325],
  [1431.2, 2408, 3.4665, 9.83796e-05],
  [1054.7, 2272.9, 3.5058, 0.00166667],
  [753.79, 2020.7, 4.1725, 0.00166667],
  [673.26, 1636.4, 4.8392, 0.00166667],
  [847.61, 1284.6, 5.5058, 0.00143215],
  [1195.6, 1098.6, 6.0787, 0.000725852],
  [1593.5, 1075, 6.369, 0.00179933],
  [1946.6, 1243.7, 7.0888, 0.00425532],
  [1916.3, 1595.9, 8.7909, 0.00179933],
  [1539.5, 1701.8, 9.5106, -0.00166667],
  [1158.8, 1798, 8.844, 0.00116163],
  [786.27, 1933.3, 9.3086, 0.000312234],
  [387.1, 1954.8, 9.4335, 8.74467e-05],
  [-12.739, 1944.3, 9.4685, 2.55868e-05],
  [-412.26, 1924.8, 9.4787, 7.91955e-06],
  [-811.64, 1902.6, 9.4819, 2.64491e-06],
  [-1211, 1879.5, 9.4829, 9.85193e-07],
  [-1610.3, 1856.2, 9.4833, 4.35533e-07],
  [-2009.6, 1832.7, 9.4835, 0],
  [-2408.9, 1809.3, 9.4835, 0],
])
// When each arc starts, seconds into its route; the next start says how fast
// it is swum.
const PACE = table([0, 4.211, 8.421, 12.632, 16.842, 21.053, 25.263, 29.474, 33.684, 37.895, 42.105, 44.737, 46.491, 49.123, 53.333, 57.544, 61.754, 65.965, 70.175, 74.386, 78.596, 82.807, 87.018, 91.228, 95.439, 99.649, 103.86, 108.07, 112.28, 116.49, 120.7, 124.91, 129.12, 133.33, 137.54, 141.75, 145.97, 150.18, 154.39, 158.6, 0, 3.39, 6.78, 10.169, 13.559, 16.949, 20.339, 23.729, 27.119, 29.237, 30.65, 32.768, 36.158, 39.548, 42.938, 46.328, 49.718, 53.107, 56.497, 59.887, 63.277, 66.667, 70.056, 73.446, 76.836, 80.226, 83.616, 85.734, 87.147, 89.266, 92.655, 96.045, 99.435, 102.83, 106.22, 109.61, 112.99, 116.38, 119.77, 123.16])
// How long each route takes before it starts again.
const LAP_BIG = 162.81
const LAP_SMALL = 126.55
// ROUTES END

// Where a route is at arc length a: x, y and heading. first is the route's
// first row. Past either end the first or last arc runs on.
function routeAt(a: number, first: number): vec3 {
  const i = clamp(floor(a / LSEG), 0, ROWS_PER - 1)
  const row = ROUTE.at(first + i)
  const d = a - i * LSEG
  const half = row.w * d * 0.5
  const hs = half + step(abs(half), 0.00001) * 0.00001
  const chord = (d * sin(hs)) / hs
  const mid = row.z + half
  return vec3(row.x + chord * cos(mid), row.y + chord * sin(mid), row.z + row.w * d)
}

// How far along its route a shark is at time t, in page units: it cruises,
// and dashes through its sudden turns.
function routeArc(t: number, first: number, lap: number): number {
  const tt = t - floor(t / lap) * lap
  // the last arc that has started, found by halving; never past this route
  const last = first + ROWS_PER - 1
  let lo = first
  lo = lo + 32 * step(PACE.at(lo + 32), tt) * step(lo + 32, last)
  lo = lo + 16 * step(PACE.at(lo + 16), tt) * step(lo + 16, last)
  lo = lo + 8 * step(PACE.at(lo + 8), tt) * step(lo + 8, last)
  lo = lo + 4 * step(PACE.at(lo + 4), tt) * step(lo + 4, last)
  lo = lo + 2 * step(PACE.at(lo + 2), tt) * step(lo + 2, last)
  lo = lo + 1 * step(PACE.at(lo + 1), tt) * step(lo + 1, last)
  const t0 = PACE.at(lo)
  const t1 = mix(PACE.at(lo + 1), lap, step(last, lo))
  return (lo - first) * LSEG + ((tt - t0) * LSEG) / max(t1 - t0, 0.01)
}

// A shark seen from above, in its own frame: u runs tail (-) to head (+), v
// across. sc is its size; beat is how fast it sweeps its tail, and phase
// keeps two sharks from stroking in step. head is 1 to draw the hammer, 0 to
// leave it out. Answers a signed distance in page units: below 0 is inside.
function shark(u0: number, v0: number, t: number, sc: number, beat: number, phase: number, head: number): number {
  const u = u0 / sc
  // the body swings more toward the tail, in a wave that starts behind the
  // head and runs back to the tail tip: its crest moves toward lower u
  const swing = clamp((140 - u) / 420, 0, 1)
  const v = v0 / sc - 26 * sin(t * beat + phase + u * 0.013) * swing * swing
  const av = abs(v)

  // body: a slim spindle from the tail (u -260) to the neck (u 205), widest
  // just behind the fins
  const along = clamp((u + 260) / 465, 0, 1)
  const width =
    36 * smoothstep(0.0, 0.5, along) * (1 - 0.5 * smoothstep(0.75, 1.0, along)) + 3
  let d = max(av - width, abs(u + 28) - 233)

  // the hammer: a wide, solid head, swept back a little at its tips
  const hu = u - 228 + 0.0018 * v * v
  d = min(d, max(abs(hu) - 26 * (1 - 0.25 * smoothstep(80, 150, av)), av - 150) + (1 - head) * 100000)

  // pectoral fins, long and swept back
  d = min(d, capsule(vec2(u, av), vec2(75, 26), vec2(-40, 140), 17, 6))
  // pelvic fins
  d = min(d, capsule(vec2(u, av), vec2(-125, 14), vec2(-160, 46), 9, 4))
  // tail, seen from above: two matching lobes
  d = min(d, capsule(vec2(u, av), vec2(-250, 0), vec2(-340, 62), 12, 5))
  return d * sc
}

// A point of the page in a shark's frame: x along its spine, y across, z the
// signed distance to its body. The head is rigid and points along the route;
// behind the neck the body lies along the trail the head has swum, so a bend
// runs down it to the tail and straightens out as the tail follows through.
function sharkFrame(centre: vec2, t: number, first: number, lap: number, sc: number, beat: number, phase: number): vec3 {
  const neckA = routeArc(t, first, lap) + 150 * sc
  const nk = routeAt(neckA, first)
  const dir = vec2(cos(nk.z), sin(nk.z))
  const rel = vec2(centre - vec2(nk.x, nk.y))
  const uh = dot(rel, dir)
  const vh = dot(rel, vec2(-dir.y, dir.x))
  const headU = 150 * sc + uh
  // the body: the nearest point of the trail, in chords 52 shark units long
  const chordLen = 52 * sc
  let bestD = 1000000
  let bestArc = neckA
  let bestV = 0
  let prev = vec2(nk.x, nk.y)
  for (const j of range(1, 12)) {
    const q3 = routeAt(neckA - j * chordLen, first)
    const q = vec2(q3.x, q3.y)
    const fwd = vec2(prev - q)
    const w = vec2(centre - q)
    const tq = clamp(dot(w, fwd) / max(dot(fwd, fwd), 0.001), 0, 1)
    const dist = length(vec2(w - fwd * tq))
    const better = step(dist, bestD)
    const across = step(0, fwd.x * w.y - fwd.y * w.x) * 2 - 1
    bestD = mix(bestD, dist, better)
    bestArc = mix(bestArc, neckA - j * chordLen + tq * chordLen, better)
    bestV = mix(bestV, dist * across, better)
    prev = q
  }
  const bodyU = 150 * sc - (neckA - bestArc)
  // the head counts only ahead of the neck; the nearer shape wins. The hammer
  // is drawn by the head alone: ahead of the neck the trail's nearest point
  // is the neck itself, so the body's frame would lay the hammer out in a
  // ring round it, a ghost arc in front of the real hammer.
  const dHead = shark(headU, vh, t, sc, beat, phase, 1) + (1 - step(0, uh)) * 100000
  const dBody = shark(bodyU, bestV, t, sc, beat, phase, 0)
  const useHead = step(dHead, dBody)
  return vec3(mix(bodyU, headU, useHead), mix(bestV, vh, useHead), min(dHead, dBody))
}

// Water: a wave field a quarter as sharp as the window, stepped twice a
// frame. x is the surface now, y a step ago. A moving cursor stirs it
// faintly; a press drops a stone that sends rings out.
const wave: Buffer = buffer({ scale: 0.25, float: 16, repeat: 2 }, p => {
  const tx = vec2(1 / wave.size.x, 0)
  const ty = vec2(0, 1 / wave.size.y)
  const here = wave.sample(p.uv)
  const near =
    wave.sample(vec2(p.uv + tx)).x + wave.sample(vec2(p.uv - tx)).x +
    wave.sample(vec2(p.uv + ty)).x + wave.sample(vec2(p.uv - ty)).x
  let h = (near * 0.5 - here.y) * 0.984
  for (const ptr of pointers) {
    const d = length(vec2(p.point - ptr.at))
    // a press, on its first frame only
    const drop = ptr.down * step(ptr.age, 0.0001) * (1 - step(0.5, turn))
    h += drop * 0.6 * knobSplash() * exp(-(d * d) / (8 * 8))
    // a cursor gliding over the page, while it is there
    const glide = (1 - ptr.down) * (1 - step(0.0001, ptr.gone))
    const moved = min(length(vec2(ptr.at - ptr.was)), 24)
    h += glide * moved * 0.002 * knobRipple() * exp(-(d * d) / (7 * 7))
  }
  return vec4(h, here.x, 0, 1)
})

// How far the sharks have swum, in seconds of their routes: time run at the
// speed the settings ask, added up frame by frame so a change of speed never
// makes them jump. One texel.
const clock: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = clock.at(vec2(0, 0)).x
  return vec4(was + min(dt, 0.1) * knobSwim(), 0, 0, 1)
})

export default shader({
  fps: 30,
  passes: [
    wave,
    clock,
    picture(p => {
      const glassy = step(2.5, knobMode())
      const sharks = knobMode() - 3 * glassy
      // the water's slope here; in glass mode it bends the grid like a lens
      const wx = vec2(1 / wave.size.x, 0)
      const wy = vec2(0, 1 / wave.size.y)
      const slope = vec2(
        wave.sample(vec2(p.uv + wx)).x - wave.sample(vec2(p.uv - wx)).x,
        wave.sample(vec2(p.uv + wy)).x - wave.sample(vec2(p.uv - wy)).x,
      )
      const at = vec2(p.point + slope * 22 * glassy)
      // the cell's size here: 8 points, or MIN_CELL_PX pixels where that is more
      const cellH = max(DCH, MIN_CELL_PX * px)
      const cellW = cellH * (DCW / DCH)
      const zoom = ACW / cellW
      const cell = vec2(floor(at.x / cellW), floor(at.y / cellH))
      const local = vec2((at.x - cell.x * cellW) * zoom, (at.y - cell.y * cellH) * zoom)
      // the screen cell, in points, and where its middle is on the shark's page
      const mid = vec2((cell.x + 0.5) * cellW, (cell.y + 0.5) * cellH)
      const centre = toSvg(mid)

      // two sharks on their own loops: the big one, and a smaller one that
      // strokes a little faster. Each cell belongs to the nearer of them.
      const swum = clock.at(vec2(0, 0)).x
      const one = sharkFrame(centre, swum, 0, LAP_BIG, S, 3.4, 0)
      const two = sharkFrame(centre, swum + 37, ROWS_PER, LAP_SMALL, S * 0.68, 4.1, 1.9)
      // where they cross, the big one swims over the small one, with a dark
      // gap round it so the two silhouettes never melt into one shape
      const oneZ = one.z + (1 - step(0.5, sharks)) * 100000
      const twoZ = two.z + (1 - step(1.5, sharks)) * 100000
      const under = max(twoZ, 36 - oneZ)
      const second = step(under, oneZ)
      const su = mix(one.x, two.x, second)
      const v = mix(one.y, two.y, second)
      const sd = min(oneZ, under)
      const sc = mix(S, S * 0.68, second)
      const body = 1 - smoothstep(-3, 6, sd)
      const aura = (1 - smoothstep(0, 135, sd)) * (1 - body)
      // a brighter rim along the silhouette, and a shadow in the field around it
      const rim = body * (1 - smoothstep(-33, -9, sd))
      const shadow = (1 - smoothstep(0, max(105 * knobOutline(), 1), sd)) * (1 - body) * min(knobOutline() * 3, 1)

      // each cell takes another cell's glyph, and a new one every few seconds,
      // faster inside the shark. Only cells the window shows are read: the
      // Svg is cropped to fill it, and a cropped cell reads as a solid bar.
      const rate = mix(0.35 * knobPace(), 1.2, body)
      const tick = floor(time * rate + hash(cell) * 7)
      const pick = vec2(hash(vec2(cell + tick * 1.7)), hash(vec2(cell * 1.3 + tick * 2.9)))
      const lo = toAtlas(vec2(0, 0))
      const hi = toAtlas(size)
      const c0 = vec2(floor(max(lo.x, 0) / ACW) + 1, floor(max(min(lo.y, hi.y), 0) / ACH) + 1)
      const c1 = vec2(floor(min(hi.x, AW) / ACW) - 1, floor(min(max(lo.y, hi.y), AH) / ACH) - 1)
      // the shark's cells read from the dense band, so it has no gaps
      // the field skips the water rows, which hold one glyph each
      const anyRow = floor(c0.y + pick.y * (c1.y - c0.y))
      const fieldRow = anyRow + 14 * step(WATER_ROW, anyRow) * step(anyRow, WATER_ROW + 3)
      const denseRow = DENSE_ROW + floor(pick.y * DENSE_ROWS)

      // the water, one height for the whole cell: high crests draw ~, the
      // swell -, the troughs . ; a faint stir only tints the glyph already there
      const level = wave.sample(vec2(mid / size)).x * (1 - glassy)
      const wet = smoothstep(0.012, 0.07, abs(level)) * (1 - body)
      const shape = mix(mix(2, 0, step(0.11, level)), 3, step(level, -0.09))
      const shaped = step(0.5, wet) * step(0.045, abs(level))
      const row = mix(mix(fieldRow, WATER_ROW + shape, shaped), denseRow, step(0.5, body))
      const src = vec2(floor(c0.x + pick.x * (c1.x - c0.x)), row)
      const g = ink(vec2(src.x * ACW + local.x, src.y * ACH + local.y), local)

      // the chat column, from the prompt box's edges, kept darker
      const uv = vec2(p.uv)
      const known = step(0.05, composer.z - composer.x)
      // just the width of the text: the prompt box's, a little in from its right
      const left = mix(0.35, composer.x, known)
      const right = mix(0.65, composer.z, known) - 0.015
      const column =
        knobShade() * smoothstep(left - 0.025, left + 0.005, uv.x) * (1 - smoothstep(right - 0.005, right + 0.025, uv.x))
      const calm = mix(1.0, 0.45, column)

      // the palette
      const pageRow = pal(0)
      const glyphRow = pal(1)
      const sharkRow = pal(2)
      const light = pageRow.w
      const base = tint(knobPage(), vec3(pageRow.x, pageRow.y, pageRow.z), vec2(0.35, 0.06), vec2(0.3, 0.93), light, 8, 0)
      const glyphTint = tint(high(knob.tintA, 32), vec3(glyphRow.x, glyphRow.y, glyphRow.z), vec2(0.3, 0.45), vec2(0.3, 0.32), light, 28, 0)
      // the sharks' colour, shading into the tail's from head to tail
      const sharkHead = tint(high(knob.tintB, 32), vec3(sharkRow.x, sharkRow.y, sharkRow.z), vec2(0.55, 0.7), vec2(0.45, 0.24), light, 28, knobSharkLight())
      const tailIndex = low(knob.tintB, 32)
      // the tail is richer than the head and follows its lightness only up to
      // 0.6: the skin is brightened past 1 on the ridge and rim, so a paler
      // hue washes out to white there
      const sharkTail = tint(tailIndex, sharkHead, vec2(0.8, 0.6), vec2(0.6, 0.3), light, 28, min(knobSharkLight(), 0.6))
      const along = clamp((240 - su / sc) / 640, 0, 1)
      const sharkTint = vec3(mix(sharkHead, sharkTail, smoothstep(0.1, 0.9, along)))
      // the light's colour: the foam, the flash and the pool on the page
      const hiRow = pal(3)
      const hiCol = tint(low(knob.tintA, 32), vec3(hiRow.x, hiRow.y, hiRow.z), vec2(0.85, 0.83), vec2(0.55, 0.26), light, 28, 0)

      // the page: a soft pool of light, darker at the edges and calmer under
      // the chat. The glyphs are worked out as light on a dark page; a light
      // palette then prints them as ink on its paper.
      const vig = smoothstep(0.0, 0.8, length(vec2((uv.x - 0.5) * 1.3, uv.y - 0.45)))
      const pool = vec3(hiCol * 0.025 * knobLight() * (1 - vig) * (1 - light))
      const page = vec3((base * mix(1 + 0.35 * knobLight(), 0.55, vig) + pool) * mix(1.0, 0.7, column))

      // a slow prism glint: one diagonal band that crosses the screen now and
      // then, split into a spectrum across its width like light through glass
      const band = fract((uv.x * 0.75 + uv.y * 0.35) * 0.55 - time * 0.012)
      const across = clamp((band - 0.5) / 0.22 + 0.5, 0, 1)
      const prism = mix(
        mix(vec3(0.26, 0.52, 0.96), vec3(0.61, 0.45, 0.8), smoothstep(0.15, 0.4, across)),
        mix(vec3(0.92, 0.36, 0.3), vec3(0.98, 0.76, 0.2), smoothstep(0.65, 0.9, across)),
        smoothstep(0.4, 0.65, across),
      )
      const glint = smoothstep(0.0, 0.5, across) * (1 - smoothstep(0.5, 1.0, across)) * knobGlint() * glyphRow.w
      const glyphCol = vec3(mix(glyphTint, vec3(0.4, 0.42, 0.5), light))
      const field = vec3(mix(glyphCol, prism, glint * 0.8) * (0.52 + 0.5 * glint) * knobBright())

      // the shark: its palette colour, a prism sheen rippling down its length,
      // a little brighter on the ridge of its back
      const hue = fract(su / sc * 1.74e-3 + v / sc * 1.15e-3 - time * 0.06 + second * 0.37)
      const sheen = mix(
        mix(vec3(0.45, 0.66, 0.98), vec3(0.7, 0.6, 0.97), smoothstep(0.0, 0.4, hue)),
        mix(vec3(0.96, 0.58, 0.55), vec3(0.97, 0.82, 0.5), smoothstep(0.6, 1.0, hue)),
        smoothstep(0.35, 0.7, hue),
      )
      const steel = vec3(mix(sharkTint, vec3(0.6, 0.68, 0.82), light))
      const ridge = 1 - smoothstep(0, 70 * sc, abs(v)) * 0.35
      const skin = vec3(mix(steel, sheen, knobSheen()) * ridge * 1.2)

      const lit = vec3(skin * (1 + 0.45 * rim))
      // water glyphs: the field's own colour in the troughs to foam on the crests
      const foam = clamp(level * 4 + 0.5, 0, 1)
      const foamCol = vec3(mix(hiCol, vec3(0.9, 0.9, 0.93), light))
      const sea = vec3(mix(field * 0.7, foamCol, foam) * (0.85 + 1.2 * abs(level)))
      const fieldWet = vec3(mix(field, sea, wet))
      const ink3 = vec3(mix(fieldWet * (1 - 0.65 * shadow), lit, body))
      const glow = vec3(sheen * (aura * 0.05 + body * 0.03) * knobLight())
      // under the chat the field dims more than the shark, so its whole
      // silhouette still reads while the words sit on a calm ground
      // on paper the sharks show stronger, so under the text they fade more
      const dim = mix(calm, mix(1.0, mix(0.85, 0.45, light), column), body)
      // light on the water: the slopes facing up-left catch it
      const shine = clamp(dot(slope, vec2(-0.6, 0.8)) * 4, 0, 1) * glassy
      // a press lights the page round it for a moment, brightest on the ring
      // running out from it
      let flash = 0
      for (const ptr of pointers) {
        const d = length(vec2(p.point - ptr.at))
        const fade = ptr.down * exp(-ptr.age * 2.2)
        const ring = exp(-abs(d - ptr.age * 200) / 24)
        flash += knobSplash() * knobLight() * fade * (exp(-d / 120) * 0.35 + ring * 0.4) * exp(-d / 400)
      }
      const lift = 1 + shine * 1.6 * knobLight() + flash * 1.2
      const lit3 = vec3(mix(ink3, foamCol, clamp(flash * 0.5, 0, 0.5) * (1 - body)))
      const water = vec3(foamCol * (shine * 0.035 + flash * 0.05) * glassy)
      // what the glyphs add, as light on a dark page
      const glow3 = vec3(water + (lit3 * g * lift + glow) * dim)
      const dark = vec3(page + glow3)

      // a light palette: the same glyphs as ink on paper, each keeping the hue
      // it had, drawn darker the brighter it was
      const paper = vec3(base * mix(1.03, 0.92, vig))
      const calmPaper = vec3(mix(paper, mix(paper, vec3(1.0), 0.3), column))
      const strength = clamp(dot(glow3, vec3(0.299, 0.587, 0.114)) * 2.2, 0, 1)
      const tone = vec3(glow3 / max(max(glow3.x, max(glow3.y, glow3.z)), 0.001))
      const glyphInk = vec3(glyphTint * mix(vec3(1.0), tone * 1.4, 0.55))
      const sharkInk = vec3(sharkTint * mix(vec3(1.0), tone * 1.6, 0.5))
      const inkCol = vec3(mix(glyphInk, sharkInk, body))
      const lightOut = vec3(mix(calmPaper, inkCol, strength))
      return vec4(vec3(mix(dark, lightOut, light)), 1)
    }),
  ],
})
