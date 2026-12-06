// The ascii-drift backdrop on the GPU. The Svg under it is a still field of
// glyphs; this reads it as a texture, gives every cell a glyph borrowed from a
// random other cell that changes now and then, lays a slow prism glint over the
// field, and swims a hammerhead shark made of the same cells through it, with
// small fish, rising bubbles and swaying kelp, each of which can be switched
// off. The chat column is kept darker so its words stay clear.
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
  mod,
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
// Rows of glyphs in the atlas.
const ATLAS_ROWS = 60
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
// The shark's scale: 1 is about 640 page units nose to tail.
const S = 2.175
// Atlas cells that hold one known glyph: WATER_EACH for each of the water's
// ~ = - . in turn, then DENSE_CELLS dense glyphs for the sharks. They are single
// cells of the even field, so the atlas shows no band when it is drawn alone.
// CELLS (tools/gen_atlas.py writes these rows)
const CELLS = table([
  [88, 29], [119, 26], [122, 24], [89, 23], [112, 23], [91, 29], [121, 25], [70, 25],
  [83, 28], [97, 27], [125, 25], [97, 29], [74, 24], [101, 23], [83, 22], [82, 24],
  [104, 24], [107, 26], [65, 28], [73, 24], [69, 23], [85, 26], [82, 27], [129, 29],
  [125, 22], [123, 26], [95, 27], [68, 28], [73, 22], [100, 24], [92, 23], [125, 28],
  [114, 29], [98, 22], [78, 28], [118, 29], [95, 24], [103, 28], [126, 22], [99, 29],
  [78, 23], [130, 26], [94, 25], [83, 24], [91, 28], [104, 22], [100, 22], [121, 23],
  [92, 22], [103, 24], [97, 24], [111, 28], [114, 28], [130, 29], [110, 24], [89, 29],
  [74, 28], [116, 22], [69, 27], [126, 29], [69, 29], [100, 27], [86, 23], [130, 24],
  [87, 24], [87, 25], [70, 28], [87, 29], [104, 26], [95, 28], [107, 22], [111, 22],
  [106, 26], [110, 28], [69, 26], [104, 29], [83, 26], [77, 25], [121, 22], [96, 25],
  [76, 25], [120, 29], [93, 22], [122, 28], [71, 28], [80, 24], [96, 29], [112, 25],
  [103, 22], [100, 26], [124, 24], [83, 23], [97, 23], [114, 22], [95, 26], [107, 29],
  [73, 26], [109, 25], [98, 23], [78, 29], [119, 25], [111, 25], [66, 23], [78, 25],
  [123, 27], [105, 23], [66, 27], [95, 25], [80, 26], [118, 24], [126, 25], [120, 26],
  [75, 22], [81, 27], [119, 23], [106, 23], [111, 29], [129, 23], [117, 24], [93, 23],
  [112, 22], [122, 29], [101, 25], [108, 22], [77, 26], [104, 25], [77, 22], [70, 27],
  [104, 28], [79, 22], [97, 26], [65, 22], [125, 26], [84, 29], [84, 28], [87, 23],
  [127, 25], [113, 24], [84, 23], [93, 26], [105, 27], [110, 26], [78, 22], [130, 25],
  [68, 29], [120, 23], [102, 24], [88, 22], [101, 26], [91, 24], [68, 24], [117, 26],
  [125, 27], [129, 24], [113, 23], [97, 22], [130, 23], [71, 24], [74, 26], [74, 29],
  [113, 29], [105, 28], [73, 23], [83, 25], [127, 24], [90, 22], [76, 23], [123, 23],
  [92, 28], [93, 27], [74, 27], [129, 22], [124, 25], [94, 28], [85, 29], [123, 28],
  [110, 27], [118, 22], [117, 25], [105, 25], [98, 26], [128, 25], [125, 29], [116, 29],
  [108, 24], [98, 29], [80, 28], [69, 25], [101, 28], [98, 24], [108, 29], [76, 27],
  [120, 28], [106, 28], [100, 28], [76, 28], [121, 28], [108, 26], [72, 29], [110, 25],
  [102, 26], [91, 22], [130, 27], [116, 24], [75, 26], [130, 22], [72, 23], [120, 22],
  [124, 29], [82, 25], [81, 23], [68, 23], [128, 26], [68, 22],
])
const WATER_EACH = 16
const DENSE_FROM = 64
const DENSE_CELLS = 112
const EXTRA_FROM = 176
const EXTRA_EACH = 4
const REF_BLANK = 212
const REF_FULL = 213
// CELLS end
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
// waves: fish * 441 + ripple tenths * 21 + splash tenths. ripple: how much a
// moving cursor stirs the water; splash: how big a press is. Each 0 to 2. fish
// (0 or 1): the small fish.
// lamp: bubbles * 441 + light tenths * 21 + glint twentieths. light (0 to 2):
// how strong the light is, the pool on the page, the glow and the flash of a
// press; glint (0 to 1): the prism glint. bubbles (0 or 1): rising bubbles.
// shape: kelp * 441 + bright twentieths * 21 + outline tenths. bright (0.5 to
// 1.5, as 0.5 + twentieths): the field's glyphs; outline (0 to 2): how wide
// the dark border round each shark is, 1 as first drawn. kelp (0 or 1): the
// weed on the sea floor.
// A switch rides on the top of each of these three values, one to a value. At
// the bottom it would blink while a slider moved the part above it, since
// the app eases a value through everything between; on top, a slider only
// moves its parts inside the 441 steps below it. A switch's own change does
// sweep its value's parts for a moment, which no one sees in waves (a ripple
// and a splash only show with a cursor) but shows as a pulse of light or
// brightness in lamp and shape. Each is rounded to a whole step before it is
// split, as 881 steps over 1024 land between whole numbers.
// body: style * 286 + shark lightness tenths * 26 + swim tenths. style: 0
// glyphs, 1 solid blocks. The lightness (1 to 10, 0
// for the part's own) of a picked shark colour, 10 white for grey; swim (0 to
// 2.5): how fast the sharks swim, 1 as the routes were made.
// tintA: glyph * 32 + light, tintB: shark * 32 + tail: each part's colour, 0
// for the palette's own, 1 to 28 a hue round the wheel, 29 grey (see tint).
// tail: the colour the sharks shade into toward the tail, 0 for none.
const knob = values({
  form: [0, 779],
  tone: [0, 604],
  waves: [0, 881],
  lamp: [0, 881],
  shape: [0, 881],
  body: [0, 571],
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
// body: style * 286 + sharkLight * 26 + swim; rounded first, as its range
// is more than 285 steps
function bodyRest(): number {
  return floor(knob.body + 0.5) - knobStyle() * 286
}
function knobStyle(): number {
  return high(floor(knob.body + 0.5), 286)
}
function knobSwim(): number {
  return low(bodyRest(), 26) / 10
}
function knobSharkLight(): number {
  return high(bodyRest(), 26) / 10
}
// waves, lamp and shape: a switch * 441 + the parts below; rounded to whole
// steps first
function wavesAll(): number {
  return floor(knob.waves + 0.5)
}
function lampAll(): number {
  return floor(knob.lamp + 0.5)
}
function shapeAll(): number {
  return floor(knob.shape + 0.5)
}
function knobFish(): number {
  return step(441, wavesAll())
}
function knobBubbles(): number {
  return step(441, lampAll())
}
function knobKelp(): number {
  return step(441, shapeAll())
}
function wavesRest(): number {
  return wavesAll() - knobFish() * 441
}
function lampRest(): number {
  return lampAll() - knobBubbles() * 441
}
function shapeRest(): number {
  return shapeAll() - knobKelp() * 441
}
function knobRipple(): number {
  return high(wavesRest(), 21) / 10
}
function knobSplash(): number {
  return low(wavesRest(), 21) / 10
}
function knobLight(): number {
  return high(lampRest(), 21) / 10
}
function knobBright(): number {
  return 0.5 + high(shapeRest(), 21) / 20
}
function knobOutline(): number {
  return low(shapeRest(), 21) / 10
}
function knobGlint(): number {
  return low(lampRest(), 21) / 20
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

function lumOf(c: vec4): number {
  return dot(vec3(c.r, c.g, c.b), vec3(0.299, 0.587, 0.114))
}

// How much glyph ink the atlas has at a point of it, 0 to 1. Only the middle
// of a cell is read, so no neighbour's overhang comes along. `solid` is how
// much the cell is drawn as a block instead of its glyph, 0 to 1.
function ink(q: vec2, local: vec2, solid: number): number {
  // the atlas's page and glyph colours are a shade apart and change with the
  // theme, so both are measured from the reference cells
  const c = scene.sample(atlasUv(q))
  const lum = lumOf(c)
  const blank = vec2(CELLS.at(REF_BLANK))
  const full = vec2(CELLS.at(REF_FULL))
  const bg = lumOf(scene.sample(atlasUv(vec2((blank.x + 0.5) * ACW, (blank.y + 0.5) * ACH))))
  const fg = lumOf(scene.sample(atlasUv(vec2((full.x + 0.5) * ACW, (full.y + 0.5) * ACH))))
  const span = fg - bg
  const apart = step(0.004, abs(span))
  const glyph = clamp((lum - bg) / mix(1, span, apart), 0, 1) * apart
  const inside =
    smoothstep(0.6, 1.5, local.x) * (1 - smoothstep(ACW - 1.5, ACW - 0.6, local.x)) *
    smoothstep(0.75, 2.2, local.y) * (1 - smoothstep(ACH - 2.2, ACH - 0.75, local.y))
  return mix(glyph, 1, solid) * inside
}

// The distance from p to a tapered capsule from a (radius ra) to b (radius rb).
function capsule(p: vec2, a: vec2, b: vec2, ra: number, rb: number): number {
  const pa = vec2(p - a)
  const ba = vec2(b - a)
  const h = clamp(dot(pa, ba) / dot(ba, ba), 0, 1)
  return length(vec2(pa - ba * h)) - mix(ra, rb, h)
}

// SWIMMING. Each shark steers itself, frame by frame, in page units: it heads
// for a target in the part of the screen the sharks have seen least lately,
// sways either side as it goes, and turns aside from the other shark when it
// is in the mood, which comes and goes, so now and then they still cross.
// Three buffers hold it: `fish` the sharks, `wake` the path each has swum (the
// body lies along it), `seen` where the sharks have been.
// How the map divides the screen.
const GX = 16
const GY = 9
// The path kept behind each shark: TRAIL points, GAP page units apart, more
// than the big shark's body needs (11 chords of 52 * S).
const TRAIL = 40
const GAP = 40
// Page units a shark swims for a bend in its path to ease out by e.
const RELAX = 650
// Radians a link of the spine may bend from the one ahead: at the front, and
// from the middle back.
const SPINE_BEND = vec2(0.4, 0.07)
// Seconds for the map to cool by e, and how wide a shark marks it.
const FORGET = 150
const MARK = 380
// A shark picks a new target when it is this near, or after BORED seconds.
const ARRIVE = 320
const BORED = 32
// Per shark, big then small: cruising speed (page units a second, as the old
// routes swam), tightest curvature, and how near the other must be to be
// turned from.
const SPEED = vec2(95, 118)
const KMAX = vec2(1 / 260, 1 / 200)
const AVOID = vec2(1200, 1000)

function hash1(x: number): number {
  return fract(sin(x * 12.9898) * 43758.5453)
}
// Smooth noise, 0 to 1, a new value each whole x.
function noise1(x: number): number {
  const i = floor(x)
  const f = fract(x)
  return mix(hash1(i), hash1(i + 1), f * f * (3 - 2 * f))
}
// The part of the shark's page the window shows: x0, y0, x1, y1.
function shown(): vec4 {
  const lo = toSvg(vec2(0, 0))
  const hi = toSvg(size)
  return vec4(lo.x, lo.y, hi.x, hi.y)
}
// The middle of map cell (i, j), on the page.
function cellCentre(i: number, j: number, r: vec4): vec2 {
  return vec2(r.x + ((i + 0.5) / GX) * (r.z - r.x), r.y + ((j + 0.5) / GY) * (r.w - r.y))
}
// How many sharks swim: 0 to 2.
function sharksOn(): number {
  return knobMode() - 3 * step(2.5, knobMode())
}
// Seconds of swimming this frame, at the speed the settings ask.
function swimDt(): number {
  return min(dt, 0.1) * knobSwim()
}

// Where the sharks have been lately: each cell warms while a shark is near
// and cools slowly.
const seen: Buffer = buffer({ size: [GX, GY], float: 32, filter: 'nearest' }, p => {
  const c = cellCentre(p.cell.x, p.cell.y, shown())
  const on = sharksOn()
  const a = fish.at(vec2(0, 0))
  const b = fish.at(vec2(1, 0))
  const da = vec2(c - vec2(a.x, a.y))
  const db = vec2(c - vec2(b.x, b.y))
  const near =
    exp(-dot(da, da) / (2 * MARK * MARK)) * step(0.5, on) + exp(-dot(db, db) / (2 * MARK * MARK)) * step(1.5, on)
  return vec4(seen.at(p.cell).x * exp(-swimDt() / FORGET) + near * swimDt(), 0, 0, 1)
})

// The sharks: x is which (0 big, 1 small), y the row. Row 0: position,
// heading, page units swum. Row 1: target, seconds since it was picked, units
// swum a frame ago. Row 2: seed, seconds swum, 1 on a new start, and a stir
// of chance that the cursor's moves keep churning.
const fish: Buffer = buffer({ size: [2, 3], float: 32, filter: 'nearest' }, p => {
  const k = p.cell.x
  const a0 = fish.at(vec2(k, 0))
  const a1 = fish.at(vec2(k, 1))
  const a2 = fish.at(vec2(k, 2))
  const o0 = fish.at(vec2(1 - k, 0))
  const o1 = fish.at(vec2(1 - k, 1))
  const r = shown()
  const mid = vec2((r.x + r.z) * 0.5, (r.y + r.w) * 0.5)
  const half = vec2((r.z - r.x) * 0.5, (r.w - r.y) * 0.5)
  const sdt = swimDt()
  const both = step(1.5, sharksOn())
  // where the cursors are: the one source of chance that differs from one
  // start to the next, since the clock starts the same each time
  let cursor = vec2(0, 0)
  for (const ptr of pointers) {
    cursor = vec2(cursor + ptr.at)
  }
  const churn = hash1(cursor.x * 0.0731 + cursor.y * 0.1373 + dt * 977 + k * 3.1)

  // the buffer starts empty, and empties again when the mod reloads or many
  // settings change: then each shark gets a seed of its own and starts just
  // off screen, heading in. It waits a tenth of a second first, so the time
  // and the frame's length it seeds from differ from one start to the next.
  const fresh = (1 - step(0.5, a2.x)) * step(0.1, time)
  const seed = mix(a2.x, 1 + floor(hash1(time * 91.7 + dt * 9973 + churn * 613 + k * 5.1) * 97), fresh)
  const stir = fract(a2.w + churn * 0.618)
  const t = a2.y + sdt
  const sa = hash1(seed * 7.1 + k * 3.3) * 6.2832
  const pos = vec2(mix(vec2(a0.x, a0.y), vec2(mid - vec2(cos(sa), sin(sa)) * half * 1.2), fresh))
  const hd0 = mix(a0.z, sa, fresh)
  const target0 = vec2(mix(vec2(a1.x, a1.y), mid, fresh))
  const since0 = mix(a1.z, 0, fresh)
  const swum0 = mix(a0.w, 0, fresh)

  // a new target once it is there, or bored, or once it lies inside one of
  // the circles the shark turns on at its tightest, where it would only swim
  // round and round it, coiling up its body
  const dir0 = vec2(cos(hd0), sin(hd0))
  const turnR = 1 / mix(KMAX.x, KMAX.y, k)
  const left = vec2(target0 - (pos + vec2(-dir0.y, dir0.x) * turnR))
  const right = vec2(target0 - (pos - vec2(-dir0.y, dir0.x) * turnR))
  const circling = step(min(length(left), length(right)), turnR * 0.95)
  const pick = max(max(1 - step(ARRIVE, length(vec2(target0 - pos))), step(BORED, since0)), circling)
  // the target: the coolest cell of the map, with some chance in it, away
  // from the other shark and where it is headed, and from here. Never an edge
  // cell: a shark's body is longer than four cells, and at the edge it would
  // turn back and forth half off screen.
  const epoch = floor(t / 7) + seed * 13 + k * 101 + floor(stir * 997)
  const theirs = vec2(o1.x, o1.y)
  const them = vec2(o0.x, o0.y)
  let best = 1000000000
  let bx = mid.x
  let by = mid.y
  for (const i of range(1, GX - 1)) {
    for (const j of range(1, GY - 1)) {
      const c = cellCentre(i, j, r)
      const dt2 = vec2(c - theirs)
      const do2 = vec2(c - them)
      const dm = vec2(c - pos)
      // a cell it is already at, or one inside a turning circle, would be
      // picked again every frame: the shark would swim round it, coiled
      const cl = vec2(c - (pos + vec2(-dir0.y, dir0.x) * turnR))
      const cr = vec2(c - (pos - vec2(-dir0.y, dir0.x) * turnR))
      const unfit =
        step(length(dm), ARRIVE + 250) + step(min(length(cl), length(cr)), turnR * 1.1)
      const score =
        unfit * 1000 +
        seen.at(vec2(i, j)).x +
        2 * hash1(epoch + i * 17 + j * 31) +
        8 * exp(-dot(dt2, dt2) / (2 * 900 * 900)) * both +
        5 * exp(-dot(do2, do2) / (2 * 800 * 800)) * both +
        6 * exp(-dot(dm, dm) / (2 * 600 * 600))
      const better = step(score, best)
      best = mix(best, score, better)
      bx = mix(bx, c.x, better)
      by = mix(by, c.y, better)
    }
  }
  const target = vec2(mix(target0, vec2(bx, by), pick))
  const since = mix(since0 + sdt, 0, pick)

  // where it wants to go: the target, swayed slowly either side
  const dir = vec2(cos(hd0), sin(hd0))
  const g = vec2(target - pos)
  const toward = vec2(g / max(length(g), 1))
  const sway = (noise1(t / 6 + k * 40 + seed) - 0.5) * 1.6
  let want = vec2(toward.x * cos(sway) - toward.y * sin(sway), toward.x * sin(sway) + toward.y * cos(sway))
  // aside from the other shark while it is ahead, within a cone in front,
  // and in the mood; a wider reach had two sharks yield round each other in
  // circles
  const polite = smoothstep(0.15, 0.4, noise1(t / 23 + k * 71 + seed * 3)) * both
  const d = vec2(vec2(o0.x, o0.y) - pos)
  const ahead = smoothstep(0.35, 0.75, dot(d, dir) / max(length(d), 1))
  const push = polite * ahead * max(1 - length(d) / mix(AVOID.x, AVOID.y, k), 0) * 4
  const side = 1 - 2 * step(0, dir.x * d.y - dir.y * d.x)
  want = vec2(want + vec2(-dir.y, dir.x) * side * push)
  // back toward the middle once off screen
  const out = max(max(r.x - pos.x, pos.x - r.z), max(max(r.y - pos.y, pos.y - r.w), 0))
  const toMid = vec2(mid - pos)
  want = vec2(want + (toMid / max(length(toMid), 1)) * smoothstep(0, 300, out) * 3)

  // turn toward it no tighter than the shark can, and dash through a sharp turn
  const err = atan(dir.x * want.y - dir.y * want.x, dot(dir, want))
  const v = mix(SPEED.x, SPEED.y, k) * (1 + 0.6 * smoothstep(0.6, 1.6, abs(err)))
  const kmax = mix(KMAX.x, KMAX.y, k)
  const turned = hd0 + clamp(err * 1.4, -v * kmax, v * kmax) * sdt
  const hd = turned - 6.2832 * floor(turned / 6.2832)
  const np = vec2(pos + vec2(cos(hd), sin(hd)) * v * sdt)

  const row0 = vec4(np.x, np.y, hd, swum0 + v * sdt)
  const row1 = vec4(target.x, target.y, since, swum0)
  const row2 = vec4(seed, t, fresh, stir)
  return vec4(mix(mix(row0, row1, step(0.5, p.cell.y)), row2, step(1.5, p.cell.y)))
})

// The path each shark has swum: x is the point, newest first, y the shark.
// Each time a shark passes another GAP units the points move down one and
// the first takes where it is now. On a new start it is a straight line.
// As the shark swims on, each point but the first drifts toward the line
// through the two ahead of it, so a bend left by a sharp turn eases out:
// the older the point, the more, so the tail straightens before the body
// has swum the whole arc.
const wake: Buffer = buffer({ size: [TRAIL, 2], float: 32, filter: 'nearest' }, p => {
  const k = p.cell.x
  const s = p.cell.y
  const f0 = fish.at(vec2(s, 0))
  const f1 = fish.at(vec2(s, 1))
  const f2 = fish.at(vec2(s, 2))
  const nb = floor(f0.w / GAP)
  const moved = step(floor(f1.w / GAP) + 0.5, nb)
  const head = vec4(f0.x, f0.y, 0, 1)
  const prev = vec4(mix(wake.at(vec2(k - 1, s)), head, 1 - step(0.5, k)))
  const kept = vec4(mix(wake.at(vec2(k, s)), prev, moved))
  // the line through the two points ahead (the head ahead of the first two)
  const before = vec4(mix(wake.at(vec2(k - 2, s)), head, 1 - step(1.5, k)))
  const run = vec2(vec2(prev.x, prev.y) - vec2(before.x, before.y))
  const straight = vec2(vec2(prev.x, prev.y) + (run / max(length(run), 0.001)) * GAP)
  // how far the shark swam this frame decides how far the points drift; none
  // on a frame the points move down, when their neighbours change places
  const ease = (1 - exp(-max(f0.w - f1.w, 0) / RELAX)) * step(0.5, k) * (1 - moved)
  const drift = vec2(mix(vec2(kept.x, kept.y), straight, ease))
  const eased = vec4(drift.x, drift.y, 0, 1)
  const dir = vec2(cos(f0.z), sin(f0.z))
  const line = vec2(vec2(f0.x, f0.y) - dir * (k * GAP + f0.w - nb * GAP))
  return vec4(mix(eased, vec4(line.x, line.y, 0, 1), f2.z))
})

// The point of shark sk's path s page units behind its neck. f is its row 0.
function pathAt(sk: number, s: number, f: vec4): vec2 {
  const lead = max(f.w - floor(f.w / GAP) * GAP, 0.001)
  const first = wake.at(vec2(0, sk))
  const near = vec2(mix(vec2(f.x, f.y), vec2(first.x, first.y), clamp(s / lead, 0, 1)))
  const idx = max(s - lead, 0) / GAP
  const i0 = floor(idx)
  const a = wake.at(vec2(i0, sk))
  const b = wake.at(vec2(i0 + 1, sk))
  const far = vec2(mix(vec2(a.x, a.y), vec2(b.x, b.y), idx - i0))
  return vec2(mix(near, far, step(lead, s)))
}

// Each shark's spine, walked afresh every frame: 12 joints a chord (52
// shark units) apart, the first the neck; x is the joint, y the shark. From
// the neck, each link aims at the swum path where it would lie, but may bend
// from the link ahead by SPINE_BEND at most: freely at the front, stiffly
// from the middle back. So on a straight the spine is the path, but in a
// sharp turn only the front goes round the bend and the rest swings out
// behind it, straight, like a tram's rear car; it cannot coil up.
const spine: Buffer = buffer({ size: [12, 2], float: 32, filter: 'nearest' }, p => {
  const j = p.cell.x
  const sk = p.cell.y
  const f = fish.at(vec2(sk, 0))
  const chord = 52 * mix(S, S * 0.68, sk)
  let at = vec2(f.x, f.y)
  let ref = vec2(0 - cos(f.z), 0 - sin(f.z))
  for (const i of range(1, 12)) {
    const q = pathAt(sk, i * chord, f)
    const w = vec2(q - at)
    const aim = vec2(w / max(length(w), 0.001))
    const most = mix(SPINE_BEND.x, SPINE_BEND.y, smoothstep(3, 7, i))
    const turn = clamp(atan(ref.x * aim.y - ref.y * aim.x, dot(ref, aim)), 0 - most, most)
    const link = vec2(ref.x * cos(turn) - ref.y * sin(turn), ref.x * sin(turn) + ref.y * cos(turn))
    const use = step(i, j + 0.5)
    at = vec2(mix(at, at + link * chord, use))
    ref = vec2(mix(ref, link, use))
  }
  return vec4(at.x, at.y, 0, 1)
})

// The point of shark sk's spine s page units behind its neck; sc is its size.
function trailAt(sk: number, s: number, sc: number): vec2 {
  const idx = max(s, 0) / (52 * sc)
  const i0 = min(floor(idx), 10)
  const a = spine.at(vec2(i0, sk))
  const b = spine.at(vec2(i0 + 1, sk))
  return vec2(mix(vec2(a.x, a.y), vec2(b.x, b.y), idx - i0))
}

// THE SMALL FISH. Two schools of FISH_EACH, each fish three cells long (> < >
// facing right, < > < facing left). Each steers itself, frame by frame, in
// page units like the sharks: toward its school's slow-roaming goal, with the
// school's middle and heading, apart from any fish that is too near, and away
// from the sharks and the cursor, quickening as it flees. The buffer `flock`
// holds them, x the fish. Row 0: place, which way it faces (1 right, -1 left),
// and 1 once it has started. Row 1: velocity, and 1 once it has started.
const FISH_EACH = 10
const FISH = 20
// How near a school-mate steers it (page units), how near any fish is too
// near, and the speed it cruises at, quicker by PANIC_FAST when it flees.
const SCHOOL_REACH = 520
const TOO_NEAR = 70
const CRUISE = 150
const PANIC_FAST = 1.9
// A fish's heading is flattened toward the sideways, so it mostly swims
// across, as its glyphs lie.
const FLATTEN = 0.55
// How far (a sigma, page units) a shark's hammer and body, and the cursor,
// frighten a fish.
const SCARE_HEAD = 420
const SCARE_BODY = 330
const SCARE_CURSOR = 300
// The share of the window's columns that hold a lane of bubbles, and a strand
// of kelp.
const BUBBLE_LANES = 0.03
const KELP_LANES = 0.06

// Where school s heads for now: a slow Lissajous over the shown page, so no
// corner is favoured and the two schools take different roads.
function schoolGoal(s: number, r: vec4): vec2 {
  const mid = vec2((r.x + r.z) * 0.5, (r.y + r.w) * 0.5)
  const half = vec2((r.z - r.x) * 0.5, (r.w - r.y) * 0.5)
  return vec2(
    mid.x + half.x * (0.55 * sin(time * 0.037 + s * 2.1) + 0.3 * sin(time * 0.0113 + s * 4.7 + 1)),
    mid.y + half.y * (0.4 * sin(time * 0.053 + s * 1.3 + 1) + 0.2 * sin(time * 0.017 + s * 3.1)),
  )
}

const flock: Buffer = buffer({ size: [FISH, 2], float: 32, filter: 'nearest' }, p => {
  const i = p.cell.x
  const a0 = flock.at(vec2(i, 0))
  const a1 = flock.at(vec2(i, 1))
  const r = shown()
  const sdt = min(dt, 0.1)
  const school = floor(i / FISH_EACH)

  // the buffer starts empty, and empties again when the mod reloads or many
  // settings change: each fish then starts round its school's goal, heading
  // any way. Like the sharks it waits a tenth of a second, so the time and
  // the frame's length it seeds from differ from one start to the next.
  const fresh = (1 - step(0.5, a1.z)) * step(0.1, time)
  const ang = hash1(i * 7.1 + time * 91.7 + dt * 9973) * 6.2832
  const ang2 = hash1(i * 5.9 + time * 13.3 + dt * 7919) * 6.2832
  const goal0 = schoolGoal(school, r)
  const start = vec2(goal0 + vec2(cos(ang), sin(ang)) * 250 * hash1(i * 3.3 + dt * 631))
  const pos = vec2(mix(vec2(a0.x, a0.y), start, fresh))
  const vel = vec2(mix(vec2(a1.x, a1.y), vec2(cos(ang2), sin(ang2)) * CRUISE, fresh))

  // the others: the school-mates' middle and heading, and a push from any
  // fish too near
  let coh = vec2(0, 0)
  let ali = vec2(0, 0)
  let sep = vec2(0, 0)
  let mates = 0
  for (const j of range(0, FISH)) {
    const q = flock.at(vec2(j, 0))
    const w = flock.at(vec2(j, 1))
    const d = vec2(vec2(q.x, q.y) - pos)
    const dist = length(d)
    const same = 1 - step(0.5, abs(floor(j / FISH_EACH) - school))
    const near = same * (1 - smoothstep(SCHOOL_REACH * 0.5, SCHOOL_REACH, dist))
    const other = step(0.5, abs(j - i))
    coh = vec2(coh + d * near)
    ali = vec2(ali + vec2(w.x, w.y) * near)
    mates += near
    sep = vec2(sep - (d / max(dist, 1)) * (1 - smoothstep(0, TOO_NEAR, dist)) * other)
  }

  // fear: of each shark's hammer and spine joints, and of the cursor
  let flee = vec2(0, 0)
  for (const k of range(0, 2)) {
    const f = fish.at(vec2(k, 0))
    const alive = step(k + 0.5, sharksOn()) * step(0.5, fish.at(vec2(k, 2)).x)
    const hammer = vec2(vec2(f.x, f.y) + vec2(cos(f.z), sin(f.z)) * 200)
    const ah = vec2(pos - hammer)
    const dh = length(ah)
    flee = vec2(flee + (ah / max(dh, 1)) * exp(-(dh * dh) / (2 * SCARE_HEAD * SCARE_HEAD)) * alive)
    for (const jn of range(0, 12)) {
      const q = spine.at(vec2(jn, k))
      const ab = vec2(pos - vec2(q.x, q.y))
      const db = length(ab)
      flee = vec2(flee + (ab / max(db, 1)) * exp(-(db * db) / (2 * SCARE_BODY * SCARE_BODY)) * alive)
    }
  }
  for (const ptr of pointers) {
    const ac = vec2(pos - toSvg(ptr.at))
    const dc = length(ac)
    const here = 1 - step(0.0001, ptr.gone)
    flee = vec2(flee + (ac / max(dc, 1)) * exp(-(dc * dc) / (2 * SCARE_CURSOR * SCARE_CURSOR)) * here)
  }
  const fleeLen = length(flee)
  const panic = min(fleeLen, 1)
  const away = vec2(flee / max(fleeLen, 1))

  // where it wants to go
  const cen = vec2(coh / max(mates, 1))
  const cenLen = length(cen)
  const toMiddle = vec2((cen / max(cenLen, 1)) * smoothstep(40, 250, cenLen))
  const heading = vec2(ali / max(length(ali), 1))
  const gv = vec2(goal0 - pos)
  const toGoal = vec2(gv / max(length(gv), 1))
  // turned back from the edges, harder when fleeing, so a shark never drives
  // a school off the page
  const edge = vec2(320, 220)
  const wall = vec2(
    clamp((r.x + edge.x - pos.x) / edge.x, 0, 1) - clamp((pos.x - (r.z - edge.x)) / edge.x, 0, 1),
    clamp((r.y + edge.y - pos.y) / edge.y, 0, 1) - clamp((pos.y - (r.w - edge.y)) / edge.y, 0, 1),
  )
  const raw = vec2(toGoal * 0.5 + toMiddle + heading * 1.3 + sep * 2.4 + away * 4 + wall * 3 * (1 + 2 * panic))
  // a little wiggle of its own, then flattened toward the sideways
  const wig = 0.18 * sin(time * 2.3 + i * 1.7)
  const wiggled = vec2(raw.x * cos(wig) - raw.y * sin(wig), raw.x * sin(wig) + raw.y * cos(wig))
  const want = vec2(wiggled.x, wiggled.y * FLATTEN)
  const speed = CRUISE * (0.85 + 0.3 * hash1(i * 2.7 + 5.5)) * (1 + (PANIC_FAST - 1) * panic)
  const wanted = vec2((want / max(length(want), 0.001)) * speed)
  // the velocity eases to it: smooth, and quicker to turn when fleeing
  const turned = vec2(mix(vel, wanted, 1 - exp(-sdt * (2.6 + 4 * panic))))
  const moved = vec2(pos + turned * sdt)
  // held inside the page, its speed across the edge lost
  const kept = vec2(clamp(moved.x, r.x + 30, r.z - 30), clamp(moved.y, r.y + 30, r.w - 30))
  const vOut = vec2(
    turned.x * (1 - step(0.5, abs(kept.x - moved.x))),
    turned.y * (1 - step(0.5, abs(kept.y - moved.y))),
  )
  // it turns round only once it is clearly swimming the other way
  const facing = mix(a0.z, 1 - 2 * step(vel.x, 0), fresh)
  const face = mix(facing, 1 - 2 * step(vOut.x, 0), step(25, abs(vOut.x)))
  const started = max(a1.z, fresh)
  const row0 = vec4(kept.x, kept.y, face, started)
  const row1 = vec4(vOut.x, vOut.y, started, 0)
  return vec4(mix(row0, row1, step(0.5, p.cell.y)))
})

// How much of each small thing shows: x the fish, y the bubbles, z the kelp.
// Each eases to its switch, so a switch fades them in and out, and a change
// that clears the buffers brings them in gently. One texel.
const life: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = life.at(vec2(0, 0))
  const k = 1 - exp(-min(dt, 0.1) * 2.5)
  return vec4(
    was.x + (knobFish() - was.x) * k,
    was.y + (knobBubbles() - was.y) * k,
    was.z + (knobKelp() - was.z) * k,
    1,
  )
})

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

  // the pectoral and pelvic fins are drawn apart, each pair rigid (see fins)
  // tail, seen from above: two matching lobes
  d = min(d, capsule(vec2(u, av), vec2(-250, 0), vec2(-340, 62), 12, 5))
  return d * sc
}

// A pair of fins, rigid and square to the spine where they grow from: the
// body's frame follows the bend of the spine, and in a sharp turn the bend is
// tighter than the fins are long, so the fin on the inside was crushed and
// the outer one stretched. root is where on the spine (in shark units, as u)
// they grow; a, b, ra, rb the capsule of one fin, from root to tip. Answers
// u and v in page units and the distance, as sharkFrame does.
function fins(centre: vec2, sk: number, f: vec4, sc: number, root: number, a: vec2, b: vec2, ra: number, rb: number, t: number, beat: number, phase: number): vec3 {
  const s = (150 - root) * sc
  const at = trailAt(sk, s, sc)
  const fore = trailAt(sk, max(s - 30 * sc, 0), sc)
  const aft = trailAt(sk, s + 30 * sc, sc)
  // a little give: the pair turns partway with the body behind it, as far
  // back as the fins reach, so a bend carries them along a little
  const back = trailAt(sk, s + 110 * sc, sc)
  const run0 = vec2(fore - aft)
  const run1 = vec2(at - back)
  const run = vec2(
    mix(run0 / max(length(run0), 0.001), run1 / max(length(run1), 0.001), 0.45),
  )
  const tan = vec2(run / max(length(run), 0.001))
  const w = vec2(centre - at)
  const u = root + dot(w, tan) / sc
  // they sway with the body where they grow, as one piece
  const swing = clamp((140 - root) / 420, 0, 1)
  const v = dot(w, vec2(-tan.y, tan.x)) / sc - 26 * sin(t * beat + phase + root * 0.013) * swing * swing
  return vec3(u * sc, v * sc, capsule(vec2(u, abs(v)), a, b, ra, rb) * sc)
}

// A point of the page in shark sk's frame: x along its spine, y across, z
// the signed distance to its body. The head is rigid and points where the
// shark heads; behind the neck the body lies along the path the head has
// swum, so a bend runs down it to the tail and straightens out as the tail
// follows through. t is seconds swum, for the tail's stroke.
function sharkFrame(centre: vec2, t: number, sk: number, sc: number, beat: number, phase: number): vec3 {
  const f = fish.at(vec2(sk, 0))
  const neck = vec2(f.x, f.y)
  const dir = vec2(cos(f.z), sin(f.z))
  const rel = vec2(centre - neck)
  const uh = dot(rel, dir)
  const vh = dot(rel, vec2(-dir.y, dir.x))
  const headU = 150 * sc + uh
  // the body: the nearest point of the path, in chords 52 shark units long
  const chordLen = 52 * sc
  let bestD = 1000000
  let bestS = 0
  let bestV = 0
  let prev = neck
  for (const j of range(1, 12)) {
    const q = trailAt(sk, j * chordLen, sc)
    const fwd = vec2(prev - q)
    const w = vec2(centre - q)
    const tq = clamp(dot(w, fwd) / max(dot(fwd, fwd), 0.001), 0, 1)
    const dist = length(vec2(w - fwd * tq))
    const better = step(dist, bestD)
    const across = step(0, fwd.x * w.y - fwd.y * w.x) * 2 - 1
    bestD = mix(bestD, dist, better)
    bestS = mix(bestS, (j - tq) * chordLen, better)
    bestV = mix(bestV, dist * across, better)
    prev = q
  }
  const bodyU = 150 * sc - bestS
  // the head counts only ahead of the neck; the nearer shape wins. The hammer
  // is drawn by the head alone: ahead of the neck the trail's nearest point
  // is the neck itself, so the body's frame would lay the hammer out in a
  // ring round it, a ghost arc in front of the real hammer.
  const dHead = shark(headU, vh, t, sc, beat, phase, 1) + (1 - step(0, uh)) * 100000
  const dTrunk = shark(bodyU, bestV, t, sc, beat, phase, 0)
  // pectoral fins, long and swept back, then the pelvic fins
  const pect = fins(centre, sk, f, sc, 75, vec2(75, 26), vec2(-40, 140), 17, 6, t, beat, phase)
  const pelv = fins(centre, sk, f, sc, -125, vec2(-125, 14), vec2(-160, 46), 9, 4, t, beat, phase)
  // a thin gap keeps each fin apart from the body along its length, so a
  // bend that brings the body up against it never melts the two together;
  // at the root, where the fin grows, there is none
  const gap = 12 * sc
  const pectZ = max(pect.z, (gap - dTrunk) * smoothstep(20, 50, 75 - pect.x / sc))
  const pelvZ = max(pelv.z, (gap - dTrunk) * smoothstep(8, 22, -125 - pelv.x / sc))
  const usePect = step(pectZ, dTrunk)
  const u1 = mix(bodyU, pect.x, usePect)
  const v1 = mix(bestV, pect.y, usePect)
  const d1 = min(dTrunk, pectZ)
  const usePelv = step(pelvZ, d1)
  const u2 = mix(u1, pelv.x, usePelv)
  const v2 = mix(v1, pelv.y, usePelv)
  const dBody = min(d1, pelvZ)
  const useHead = step(dHead, dBody)
  return vec3(mix(u2, headU, useHead), mix(v2, vh, useHead), min(dHead, dBody))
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

// How far the sharks have swum, in seconds: time run at the speed the
// settings ask, added up frame by frame so a change of speed never makes
// their tails jump. One texel.
const clock: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = clock.at(vec2(0, 0)).x
  return vec4(was + min(dt, 0.1) * knobSwim(), 0, 0, 1)
})

// Seconds since the shader started or the window last changed size. While
// the app lays out a new session, the Svg's picture lags the window and the
// glyphs read from the wrong place (whole rows of the atlas in stripes), so
// the field fades in only once that has settled. x: the seconds, yz: the size.
const settle: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = settle.at(vec2(0, 0))
  const changed = step(0.5, abs(size.x - was.y) + abs(size.y - was.z))
  return vec4((was.x + min(dt, 0.1)) * (1 - changed), size.x, size.y, 1)
})

export default shader({
  fps: 30,
  passes: [
    wave,
    clock,
    settle,
    life,
    seen,
    fish,
    wake,
    spine,
    flock,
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

      // two sharks, each on a path of its own: the big one, and a smaller one
      // that strokes a little faster. Each cell belongs to the nearer of them.
      const swum = clock.at(vec2(0, 0)).x
      const one = sharkFrame(centre, swum, 0, S, 3.4, 0)
      const two = sharkFrame(centre, swum + 37, 1, S * 0.68, 4.1, 1.9)
      // where they cross, the big one swims over the small one, with a dark
      // gap round it so the two silhouettes never melt into one shape
      // none shows until the sharks have started (see fish)
      const ready = step(0.5, fish.at(vec2(0, 2)).x) * step(0.5, fish.at(vec2(1, 2)).x)
      const oneZ = one.z + (1 - step(0.5, sharks) * ready) * 100000
      const twoZ = two.z + (1 - step(1.5, sharks) * ready) * 100000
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
      // the field reads any cell the window shows; the shark's cells read
      // dense glyphs only, so it has no gaps
      const picked = vec2(floor(c0.x + pick.x * (c1.x - c0.x)), floor(c0.y + pick.y * (c1.y - c0.y)))
      // the solid reference cell is no glyph of the field: a pick that lands
      // on it, or on its mirror, takes the cell beside it
      const solid = vec2(CELLS.at(REF_FULL))
      const rowOff = min(abs(picked.y - solid.y), abs(picked.y - (ATLAS_ROWS - 1 - solid.y)))
      const onSolid = step(abs(picked.x - solid.x) + rowOff, 0.5)
      const fieldCell = vec2(picked.x + onSolid, picked.y)
      const denseCell = vec2(CELLS.at(DENSE_FROM + floor(fract(pick.x * 7.31 + pick.y) * DENSE_CELLS)))

      // the water, one height for the whole cell: high crests draw ~, the
      // swell -, the troughs . ; a faint stir only tints the glyph already there
      const level = wave.sample(vec2(mid / size)).x * (1 - glassy)
      const wet = smoothstep(0.012, 0.07, abs(level)) * (1 - body)
      const shape = mix(mix(2, 0, step(0.11, level)), 3, step(level, -0.09))
      const shaped = step(0.5, wet) * step(0.045, abs(level))
      const waterCell = vec2(CELLS.at(shape * WATER_EACH + floor(pick.x * WATER_EACH)))
      // THE SMALL LIFE: fish, bubbles and kelp, each worked out for this cell
      // alone (no state but the fish's buffer), each drawn with a glyph from
      // the atlas's EXTRA cells, and all faded out near a shark.
      const lifeNow = life.at(vec2(0, 0))
      const svScale = max(size.x / VW, size.y / VH)
      const pageOff = vec2((size.x - VW * svScale) * 0.5, (size.y - VH * svScale) * 0.5)
      // the lowest row the window shows, and rows up from it
      const floorRow = floor((size.y - 0.01) / cellH)
      const rowsUp = floorRow - cell.y

      // a fish takes three cells of one row: its head in the cell it is in, the
      // tail two cells behind. rel counts from the tail (0) to the head (2).
      let fishHit = 0
      let fishRel = 0
      let fishGreater = 0
      for (const n of range(0, FISH)) {
        const f = flock.at(vec2(n, 0))
        const fx = floor((f.x * svScale + pageOff.x) / cellW)
        const fy = floor((f.y * svScale + pageOff.y) / cellH)
        const faceRight = step(0, f.z)
        const rel = mix(2 - (cell.x - fx), cell.x - fx + 2, faceRight)
        const fishHere = f.w * (1 - step(0.5, abs(cell.y - fy))) * step(-0.5, rel) * (1 - step(2.5, rel))
        // > for the head and tail of a fish facing right, < facing left; the
        // body cell between them is the other way
        const greater = mix(1 - faceRight, faceRight, step(0.5, abs(rel - 1)))
        fishHit = max(fishHit, fishHere)
        fishRel = mix(fishRel, rel, fishHere)
        fishGreater = mix(fishGreater, greater, fishHere)
      }

      // bubbles rise in lanes: a lane is a column with a bubble now and then,
      // two a time one behind the other, on a path that wobbles a cell to
      // either side. A bubble grows as it rises. Each lane's bubbles run on a
      // loop bubbleSpan rows long, from just under the window to above it.
      const bubbleSpan = floorRow + 12
      let bubbleHit = 0
      let bubbleSize = 0
      let bubbleFade = 1
      for (const bdl of range(0, 3)) {
        const bubLane = cell.x - 1 + bdl
        const bubId = hash(vec2(bubLane, 7.3))
        const bubLive = step(1 - BUBBLE_LANES, bubId)
        const rise = 2.2 + 2.6 * fract(bubId * 13.7)
        const launch = fract(bubId * 91.3) * bubbleSpan
        for (const k of range(0, 2)) {
          const climb = mod(launch + rise * time - k * 9, bubbleSpan)
          const row = floorRow + 3 - climb
          const wobble = floor(1.4 * sin(row * 0.21 + time * 0.35 + bubId * 6.28) + 0.5)
          const bubHere =
            bubLive * (1 - step(0.5, abs(bubLane + wobble - cell.x))) * (1 - step(0.5, abs(floor(row + 0.5) - cell.y)))
          const grown = climb / bubbleSpan
          bubbleHit = max(bubbleHit, bubHere)
          bubbleSize = mix(bubbleSize, step(0.3, grown) + step(0.55, grown) + step(0.8, grown), bubHere)
          bubbleFade = mix(bubbleFade, smoothstep(floorRow + 3, floorRow - 6, row), bubHere)
        }
      }

      // kelp: a strand stands in a lane from the floor up, its sway growing
      // toward the tip, and each cell leans like the strand there
      let kelpHit = 0
      let kelpLean = 0
      let kelpTip = 0
      for (const kdl of range(0, 5)) {
        const kelpLane = cell.x - 2 + kdl
        const kelpId = hash(vec2(kelpLane, 41.7))
        const kelpLive = step(1 - KELP_LANES, kelpId)
        const tall = 8 + 14 * fract(kelpId * 37.1)
        const swayNow = clamp(rowsUp / tall, 0, 1)
        const swayNext = clamp((rowsUp + 1) / tall, 0, 1)
        const phase = time * 0.9 + kelpId * 50
        const x0 = kelpLane + floor(2.4 * swayNow * sin(phase + rowsUp * 0.42) + 0.5)
        const x1 = kelpLane + floor(2.4 * swayNext * sin(phase + (rowsUp + 1) * 0.42) + 0.5)
        const kelpHere = kelpLive * (1 - step(0.5, abs(x0 - cell.x))) * step(0, rowsUp) * (1 - step(tall, rowsUp))
        kelpHit = max(kelpHit, kelpHere)
        kelpLean = mix(kelpLean, x1 - x0, kelpHere)
        kelpTip = mix(kelpTip, rowsUp / tall, kelpHere)
      }

      // which of them this cell shows: a fish over a bubble over kelp, none
      // while its switch is off, and none close to a shark
      const clear = smoothstep(20, 120, sd)
      const useFish = fishHit * step(0.02, lifeNow.x)
      const useBubble = bubbleHit * step(0.02, lifeNow.y) * (1 - useFish)
      const useKelp = kelpHit * step(0.02, lifeNow.z) * (1 - max(useFish, useBubble))
      const critA =
        clear *
        (useFish * lifeNow.x +
          useBubble * (0.55 + 0.15 * bubbleSize) * bubbleFade * lifeNow.y +
          useKelp * (1 - 0.5 * kelpTip) * lifeNow.z)
      const crit = step(0.02, critA)
      // the glyph: EXTRA's rows in order < > . degree o O | / \
      const glyphGroup =
        useFish * fishGreater +
        useBubble * (2 + bubbleSize) +
        useKelp * (6 + step(0.5, kelpLean) + 2 * step(kelpLean, -0.5))
      const critCell = vec2(CELLS.at(EXTRA_FROM + glyphGroup * EXTRA_EACH + floor(pick.y * EXTRA_EACH)))
      // as blocks they are solid too, but a fish's tail keeps its fork
      const solidPart = useFish * (1 - step(abs(fishRel), 0.5)) + useBubble + useKelp

      const src = vec2(mix(mix(mix(fieldCell, waterCell, shaped), denseCell, step(0.5, body)), critCell, crit))
      const g = ink(
        vec2(src.x * ACW + local.x, src.y * ACH + local.y),
        local,
        knobStyle() * (1 - crit * (1 - solidPart)),
      )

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
      const flashed = vec3(mix(ink3, foamCol, clamp(flash * 0.5, 0, 0.5) * (1 - body)))
      // the small life's colours: the fish in the sharks' colour touched with
      // the light's, the bubbles in foam, the kelp between the field and the
      // sharks and calmer than either. Under the chat they dim past the field.
      const fishBase = vec3(mix(sharkHead, vec3(0.6, 0.68, 0.82), light))
      const fishCol = vec3(mix(fishBase, foamCol, 0.2) * 1.35)
      const kelpCol = vec3(mix(glyphCol, fishBase, 0.5) * 1.35)
      const critCol = vec3((fishCol * useFish + foamCol * 0.9 * useBubble + kelpCol * useKelp) * critA)
      const lit3 = vec3(mix(flashed, critCol, crit))
      const critDim = mix(1.0, 0.3, column)
      const water = vec3(foamCol * (shine * 0.035 + flash * 0.05) * glassy)
      // what the glyphs add, as light on a dark page
      const glow3 = vec3(water + (lit3 * g * lift + glow) * mix(dim, critDim, crit))
      const dark = vec3(page + glow3)

      // a light palette: the same glyphs as ink on paper, each keeping the hue
      // it had, drawn darker the brighter it was
      const paper = vec3(base * mix(1.03, 0.92, vig))
      const calmPaper = vec3(mix(paper, mix(paper, vec3(1.0), 0.3), column))
      const strength = clamp(dot(glow3, vec3(0.299, 0.587, 0.114)) * 2.2, 0, 1)
      const tone = vec3(glow3 / max(max(glow3.x, max(glow3.y, glow3.z)), 0.001))
      const glyphInk = vec3(glyphTint * mix(vec3(1.0), tone * 1.4, 0.55))
      const sharkInk = vec3(sharkTint * mix(vec3(1.0), tone * 1.6, 0.5))
      // the fish print in the sharks' ink, the kelp partly, the bubbles in
      // the field's
      const critInk = vec3(mix(glyphInk, sharkInk, useFish + 0.25 * useBubble + 0.6 * useKelp))
      const inkCol = vec3(mix(mix(glyphInk, sharkInk, body), critInk, crit))
      const lightOut = vec3(mix(calmPaper, inkCol, strength))
      // the bare page until the window has settled, then the field fades in
      const settled = smoothstep(1.0, 2.2, settle.at(vec2(0, 0)).x)
      const bare = vec3(mix(page, calmPaper, light))
      return vec4(vec3(mix(bare, mix(dark, lightOut, light), settled)), 1)
    }),
  ],
})
