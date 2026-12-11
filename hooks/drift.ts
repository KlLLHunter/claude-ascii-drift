// The ascii-drift backdrop on the GPU. The Svg under it is a still field of
// glyphs; this reads it as a texture, gives every cell a glyph borrowed from a
// random other cell that changes now and then, lays a slow prism glint over the
// field, and swims a hammerhead shark made of the same cells through it, with
// rising bubbles and swaying kelp, each of which can be switched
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
// A cell is always 8 points tall. It used to grow to 11 of the backdrop's
// pixels, but the app draws the backdrop at a fraction of the screen's pixels
// on big windows and while it eases in, so the glyphs grew with it, in every
// window at once.
const DCW = 4.32
const DCH = 8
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
  [78, 22], [95, 23], [96, 27], [78, 23], [110, 25], [125, 23], [91, 22], [114, 26],
  [79, 28], [96, 23], [67, 28], [75, 24], [125, 27], [82, 29], [113, 25], [129, 22],
  [108, 28], [98, 24], [101, 29], [83, 22], [102, 27], [70, 22], [84, 29], [124, 26],
  [124, 24], [111, 25], [126, 26], [105, 28], [123, 24], [74, 29], [107, 27], [74, 25],
  [86, 27], [112, 22], [65, 28], [74, 22], [69, 25], [87, 27], [84, 25], [85, 28],
  [98, 29], [69, 22], [73, 28], [104, 22], [95, 22], [119, 25], [101, 26], [80, 23],
  [123, 25], [98, 25], [107, 29], [103, 27], [79, 25], [91, 27], [97, 25], [85, 23],
  [94, 27], [108, 23], [103, 28], [94, 29], [107, 24], [100, 28], [116, 24], [119, 24],
  [91, 25], [114, 28], [92, 25], [75, 28], [120, 26], [128, 24], [125, 24], [70, 24],
  [104, 25], [88, 24], [94, 28], [89, 27], [89, 28], [71, 24], [90, 24], [128, 29],
  [99, 22], [111, 26], [115, 26], [111, 22], [115, 24], [69, 29], [109, 23], [85, 25],
  [78, 27], [99, 28], [77, 25], [119, 27], [96, 22], [121, 25], [72, 24], [81, 28],
  [100, 24], [116, 29], [107, 22], [104, 24], [122, 29], [85, 22], [100, 27], [98, 28],
  [112, 25], [74, 24], [113, 29], [101, 27], [80, 24], [118, 23], [115, 29], [66, 23],
  [129, 29], [122, 24], [109, 25], [66, 27], [98, 27], [82, 22], [117, 23], [124, 28],
  [123, 22], [76, 22], [83, 24], [118, 22], [110, 27], [128, 23], [129, 28], [121, 26],
  [105, 24], [112, 26], [78, 28], [108, 27], [130, 26], [71, 23], [109, 22], [80, 25],
  [101, 22], [65, 22], [124, 22], [86, 29], [86, 28], [89, 25], [129, 25], [86, 23],
  [96, 26], [110, 22], [79, 24], [69, 23], [118, 29], [106, 24], [90, 25], [105, 25],
  [94, 22], [68, 25], [116, 25], [124, 23], [105, 22], [112, 27], [100, 25], [120, 22],
  [71, 28], [75, 25], [75, 29], [113, 23], [110, 23], [73, 29], [85, 24], [125, 26],
  [92, 27], [77, 23], [121, 28], [95, 28], [130, 27], [75, 27], [84, 22], [114, 22],
  [97, 29], [88, 22],
])
const WATER_EACH = 16
const DENSE_FROM = 64
const DENSE_CELLS = 112
const EXTRA_COL = 67
const EXTRA_ROW = 26
const EXTRA_STRIDE = 5
const EXTRA_EACH = 4
const REF_BLANK = 176
const REF_FULL = 177
// CELLS end
// The settings pane's knobs (register.tsx sends them). A shader takes 8
// numbers, so most hold two or three: a high part that changes now and then
// and a low part, value = high * K + low. A change of the low part alone eases
// within its band; a change of the high part sweeps the low one for a moment,
// so the low part is always the one that shows least. Each is rounded to a
// whole step before it is split, as the app rounds a value to 10 bits of its
// range, which lands between whole numbers.
// form: (sharks * 13 + pace quarters) * 26 + swim tenths. sharks: how many
// swim (0 to 2); pace (0 to 3): how fast the field's glyphs change; swim (0 to
// 2.5): how fast the sharks swim, 1 as the routes were made.
// tone: shade tenths * 16 + slot (once (rain * 11 + shade tenths) * 16 +
// slot: the rain's switch swept the shade, and the page under the text blinked;
// the rain's switch is in RAIN_SHAPE now). shade (0 to 1): how calm the page
// is kept under the text;
// slot: which entry of `paint` the live colour is for (see paint).
// waves: bubbles * 441 + ripple tenths * 21 + splash tenths. ripple: how
// much a moving cursor stirs the water; splash: how big a press is. Each 0
// to 2. bubbles (0 or 1): rising bubbles.
// lamp: light tenths * 21 + glint twentieths. light (0 to 2): how strong the
// light is, the pool on the page, the glow and the flash of a press; glint
// (0 to 1): the prism glint.
// shape: kelp * 441 + bright twentieths * 21 + outline tenths. bright (0.5 to
// 1.5, as 0.5 + twentieths): the field's glyphs; outline (0 to 2): how wide
// the dark border round each shark is, 1 as first drawn. kelp (0 or 1): the
// weed on the sea floor.
// A switch rides on the top of waves and of shape. At the bottom it would
// blink while a slider moved the part above it, since the app eases a value
// through everything between; on top, a slider only moves its parts inside
// the 441 steps below it.
// liveR, liveG, liveB: the live colour, each channel 0 to 1, for the entry of
// `paint` that tone's slot names: what is being changed in the pane now. Each
// channel has a value of its own, so a drag eases smoothly.
// The water as glass, the palette and the blocks come in the atlas instead
// (see swatch 7): a change there restarts the shader, which suits them.
const knob = values({
  form: [0, 1013],
  tone: [0, 703],
  waves: [0, 881],
  lamp: [0, 440],
  shape: [0, 881],
  liveR: [0, 1],
  liveG: [0, 1],
  liveB: [0, 1],
})
function high(v: number, k: number): number {
  return floor(v / k + 0.01)
}
function low(v: number, k: number): number {
  return floor(v - high(v, k) * k + 0.5)
}
function formAll(): number {
  return floor(knob.form + 0.5)
}
function knobSharks(): number {
  return high(formAll(), 338)
}
function knobPace(): number {
  return high(formAll() - knobSharks() * 338, 26) / 4
}
function knobSwim(): number {
  return low(formAll(), 26) / 10
}
function toneHigh(): number {
  return high(floor(knob.tone + 0.5), 16)
}
function knobShade(): number {
  return low(toneHigh(), 11) / 10
}
// the rain's switch and its streaks' length share RAIN_SHAPE's z, as
// (rain * 7 + rows) / 20: rain 0 none, 1 rain, 2 rain that splashes; rows 0 to 6
function rainShapeZ(): number {
  return floor(painted(RAIN_SHAPE).z * 20 + 0.5)
}
function knobRain(): number {
  return floor((rainShapeZ() + 0.5) / 7)
}
function knobSlot(): number {
  return low(floor(knob.tone + 0.5), 16)
}
// waves and shape: a switch * 441 + the parts below
function wavesAll(): number {
  return floor(knob.waves + 0.5)
}
function shapeAll(): number {
  return floor(knob.shape + 0.5)
}
function knobBubbles(): number {
  return step(441, wavesAll())
}
function knobKelp(): number {
  return step(441, shapeAll())
}
function wavesRest(): number {
  return wavesAll() - knobBubbles() * 441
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
  return high(floor(knob.lamp + 0.5), 21) / 10
}
function knobBright(): number {
  return 0.5 + high(shapeRest(), 21) / 20
}
function knobOutline(): number {
  return low(shapeRest(), 21) / 10
}
function knobGlint(): number {
  return low(floor(knob.lamp + 0.5), 21) / 20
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
  return vec4(PALETTES.at(switches().y * 4 + i))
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

// The colours in use, as register.tsx paints them over a row of atlas cells
// (and its mirror), each as the look stood when the atlas was last drawn: 0
// the page, 1 the glyphs, 2 the sharks' heads, 3 their tails, 4 the light;
// then the sharks' knobs, a number 0 to 1 in each channel: 5 where the
// shading to the tail starts and ends along the shark and half their
// brightness, 6 half their light rim, how much of the prism's colours ripple
// over them (sheen) and 1 when the second shark has colours of its own; then
// 7 the second shark's head and 8 its tail; then the rain's, 9 to 12 (see
// RAIN); then 13 the switches (see switches). The field's glyphs are kept off these cells.
// The atlas is drawn anew only when the look changes as a whole: a new atlas
// restarts the shader, every buffer cleared and the sharks set off afresh.
// What changes in the pane comes as the live colour in `values` instead, and
// `paint` keeps it.
const SWATCH_COL = 92
const SWATCH_ROW = 21
const SWATCH_COUNT = 14
function swatch(i: number): vec3 {
  const c = scene.sample(atlasUv(vec2((SWATCH_COL + i + 0.5) * ACW, (SWATCH_ROW + 0.5) * ACH)))
  return vec3(c.r, c.g, c.b)
}
// The switches: x 1 while the water is glass that bends the grid and catches
// light instead of being drawn in glyphs, y which set of PALETTES rows, z 1
// when the cells draw solid blocks instead of glyphs. In the atlas as 255 or 0,
// the palette times 40.
function switches(): vec3 {
  const c = swatch(13)
  return vec3(step(0.5, c.x), floor(c.y * 255 / 40 + 0.5), step(0.5, c.z))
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
  return knobSharks()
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

// The share of the window's columns that hold a lane of bubbles, and a strand
// of kelp.
const BUBBLE_LANES = 0.03
const KELP_LANES = 0.06

// How much of each small thing shows: y the bubbles, z the kelp (x unused).
// Each eases to its switch, so a switch fades them in and out, and a change
// that clears the buffers brings them in gently. One texel.
const life: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = life.at(vec2(0, 0))
  const k = 1 - exp(-min(dt, 0.1) * 2.5)
  return vec4(
    0,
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

// RAIN on the water either side of the chat, seen from above like the rest:
// drop n lands at second n / RAIN_MOST, at dropAt(n), and falls only if
// dropFalls(n): the density picks how many of them, never when or where, so
// a change of density adds or takes away drops and leaves the rest be. It falls as a streak that
// may lean, may splash where it lands, and a small ring of dots spreads from
// there and fades; it may also stir the water itself (see wave). Its knobs
// come as entries of `paint`: RAIN_SHAPE (how many a second, the lean, the
// streak's length) and RAIN_RING (the ring's reach and how long it lasts, the
// stir); its colours as RAIN_COLOUR (the streaks) and RING_COLOUR.
const RAIN_COLOUR = 9
const RING_COLOUR = 10
const RAIN_SHAPE = 11
const RAIN_RING = 12
// How fast a streak falls, in points a second, and the most seconds it shows;
// how long a splash lasts, in seconds.
const RAIN_FALL = 1000
const RAIN_SHOWN = 0.2
const SPLASH_FOR = 0.1
// drops looked at a cell: those landed lately, then those falling, at the
// most drops a second; a ring has faded by the time its drop is RAIN_PAST old
const RAIN_MOST = 60
const RAIN_PAST = 32
const RAIN_AHEAD = 12
const RING_GONE = RAIN_PAST / RAIN_MOST
// tone's rain: 0 none, 1 rain, 2 rain that splashes
function rainOn(): number {
  return step(0.5, knobRain())
}
function rainSplashes(): number {
  return step(1.5, knobRain())
}
// drops a second, 4 to 60
function rainRate(): number {
  return 4 + 56 * painted(RAIN_SHAPE).x
}
// whether drop n falls: as many of them as the density asks, each always the
// same way at a given density
function dropFalls(n: number): number {
  return step(hash1(n * 3.7 + 11.3) * RAIN_MOST, rainRate())
}
// columns the streak leans a row up, -1 to 1
function rainLean(): number {
  return painted(RAIN_SHAPE).y * 2 - 1
}
// the streak's length in rows, 0 to 6: 0, no streak, the drops just land
function rainRows(): number {
  return rainShapeZ() - knobRain() * 7
}
// how far a ring spreads, in points, 0 to 120: 0, no ring
function ringReach(): number {
  return painted(RAIN_RING).x * 120
}
// how long a ring lasts, in seconds, 0.15 to 0.8
function ringFor(): number {
  return 0.15 + 0.65 * painted(RAIN_RING).y
}
// Where drop n lands, in uv: either side of the chat column, never in it.
function dropAt(n: number): vec2 {
  const known = step(0.05, composer.z - composer.x)
  const left = mix(0.35, composer.x, known) - 0.04
  const right = mix(0.65, composer.z, known) + 0.03
  const wl = max(left, 0)
  const wr = max(1 - right, 0)
  const u = hash1(n * 1.371 + 0.17) * (wl + wr)
  return vec2(mix(u, right + (u - wl), step(wl, u)), 0.04 + 0.92 * hash1(n * 7.913 + 3.1))
}

// Whether tone has held still for a few frames: x it last frame, y how many
// frames in a row it has not moved. While the pane switches the live colour
// from one entry of `paint` to another, tone's slot eases through the entries
// between, and the colour eases with it: none of that is kept.
const mail: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const was = mail.at(vec2(0, 0))
  const still = step(abs(knob.tone - was.x), 0.01)
  return vec4(knob.tone, min(was.y + 1, 100) * still, 0, 1)
})

// The colours and the sharks' knobs as changed in the pane since the atlas was
// drawn: x is the entry, as the swatches (0 to 12); rgb the live colour last
// kept for it, w 1 once one was. While the slot holds still, the live colour
// is kept for its entry each frame; an entry with none takes its swatch. The
// buffer starts empty, and empties when the shader restarts, as the atlas is
// drawn anew: then every entry is its swatch again.
const paint: Buffer = buffer({ size: [13, 1], float: 32, filter: 'nearest' }, p => {
  const i = p.cell.x
  const was = paint.at(vec2(i, 0))
  const take = step(3, mail.at(vec2(0, 0)).y) * (1 - step(0.5, abs(knobSlot() - i)))
  return vec4(mix(was, vec4(knob.liveR, knob.liveG, knob.liveB, 1), take))
})
// entry i: its live colour once one was kept, else its swatch
function painted(i: number): vec3 {
  const c = paint.at(vec2(i, 0))
  return vec3(mix(swatch(i), vec3(c.x, c.y, c.z), step(0.5, c.w)))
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
  // a raindrop landing this frame, where the rain stirs the water
  const due = floor(time * RAIN_MOST)
  const landed = step(0.5, due - floor(max(time - dt, 0) * RAIN_MOST)) * rainOn() * dropFalls(due)
  const dp = vec2(p.point - dropAt(due) * size)
  h += landed * 0.35 * painted(RAIN_RING).z * exp(-dot(dp, dp) / 16)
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
    mail,
    paint,
    clock,
    settle,
    life,
    seen,
    fish,
    wake,
    spine,
    picture(p => {
      const sw = switches()
      const glassy = sw.x
      const sharks = knobSharks()
      // the water's slope here; in glass mode it bends the grid like a lens
      const wx = vec2(1 / wave.size.x, 0)
      const wy = vec2(0, 1 / wave.size.y)
      const slope = vec2(
        wave.sample(vec2(p.uv + wx)).x - wave.sample(vec2(p.uv - wx)).x,
        wave.sample(vec2(p.uv + wy)).x - wave.sample(vec2(p.uv - wy)).x,
      )
      const at = vec2(p.point + slope * 22 * glassy)
      // the cell's size here: always 8 points, whatever the backdrop's pixels
      const cellH = DCH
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
      const nearSolid = vec2(picked.x + onSolid, picked.y)
      // nor are the colour swatches: a pick on them takes the cells past them
      const swatchRow = min(abs(nearSolid.y - SWATCH_ROW), abs(nearSolid.y - (ATLAS_ROWS - 1 - SWATCH_ROW)))
      const onSwatch =
        step(swatchRow, 0.5) * step(SWATCH_COL - 0.5, nearSolid.x) * step(nearSolid.x, SWATCH_COL + SWATCH_COUNT - 0.5)
      const fieldCell = vec2(nearSolid.x + onSwatch * SWATCH_COUNT, nearSolid.y)
      const denseCell = vec2(CELLS.at(DENSE_FROM + floor(fract(pick.x * 7.31 + pick.y) * DENSE_CELLS)))

      // the water, one height for the whole cell: high crests draw ~, the
      // swell -, the troughs . ; a faint stir only tints the glyph already there
      const level = wave.sample(vec2(mid / size)).x * (1 - glassy)
      const wet = smoothstep(0.012, 0.07, abs(level)) * (1 - body)
      const shape = mix(mix(2, 0, step(0.11, level)), 3, step(level, -0.09))
      const shaped = step(0.5, wet) * step(0.045, abs(level))
      const waterCell = vec2(CELLS.at(shape * WATER_EACH + floor(pick.x * WATER_EACH)))
      // THE SMALL LIFE: bubbles and kelp, each worked out for this cell
      // alone, each drawn with a glyph from
      // the atlas's EXTRA cells, and all faded out near a shark.
      const lifeNow = life.at(vec2(0, 0))
      const svScale = max(size.x / VW, size.y / VH)
      const pageOff = vec2((size.x - VW * svScale) * 0.5, (size.y - VH * svScale) * 0.5)
      // rows run up the window here, row 0 the bottom one; the top row
      const topRow = floor((size.y - 0.01) / cellH)
      const rowsUp = cell.y

      // bubbles rise in lanes: a lane is a column with a bubble now and then,
      // two a time one behind the other, on a path that wobbles a cell to
      // either side. A bubble grows as it rises. Each lane's bubbles run on a
      // loop bubbleSpan rows long, from just under the window to above it.
      const bubbleSpan = topRow + 12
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
          const row = climb - 3
          const wobble = floor(1.4 * sin(row * 0.21 + time * 0.35 + bubId * 6.28) + 0.5)
          const bubHere =
            bubLive * (1 - step(0.5, abs(bubLane + wobble - cell.x))) * (1 - step(0.5, abs(floor(row + 0.5) - cell.y)))
          const grown = climb / bubbleSpan
          bubbleHit = max(bubbleHit, bubHere)
          bubbleSize = mix(bubbleSize, step(0.3, grown) + step(0.55, grown) + step(0.8, grown), bubHere)
          bubbleFade = mix(bubbleFade, smoothstep(-3, 6, row), bubHere)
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

      // rain: the streaks of the drops about to land, each falling to where
      // it lands; where one just landed, a splash, then a ring of dots
      const lean = rainLean()
      const streakRows = rainRows()
      const reach = ringReach()
      const ringLasts = ringFor()
      const rainDue = floor(time * RAIN_MOST)
      let rainHit = 0
      let rainGroup = 0
      let rainA = 0
      let rainRinged = 0
      let ringGlow = 0
      for (const j of range(0, RAIN_PAST + RAIN_AHEAD)) {
        const drop = rainDue - (RAIN_PAST - 1) + j
        const toGo = drop / RAIN_MOST - time
        const since = -toGo
        const falls = dropFalls(drop)
        const landAt = dropAt(drop)
        const landCell = vec2(floor((landAt.x * size.x) / cellW), floor((landAt.y * size.y) / cellH))
        // rows above where it lands: its head, then its tail above that
        const above = cell.y - landCell.y - (toGo * RAIN_FALL) / cellH
        const onLine = 1 - step(0.5, abs(cell.x - (landCell.x + floor(lean * (cell.y - landCell.y) + 0.5))))
        const streak =
          falls * step(0.0001, toGo) * (1 - step(RAIN_SHOWN, toGo)) * step(0, above) * (1 - step(streakRows, above)) * onLine
        // o, then .
        const atLand = 1 - step(0.5, abs(cell.x - landCell.x) + abs(cell.y - landCell.y))
        const splash = falls * rainSplashes() * step(0, since) * (1 - step(SPLASH_FOR, since)) * atLand
        // the ring: cells whose middle is as far from where it landed as the
        // ring has spread, in points
        const spread = clamp(since / ringLasts, 0, 1)
        const off = vec2((cell.x - landCell.x) * cellW, (cell.y - landCell.y) * cellH)
        const startR = min(cellW * 0.8, reach)
        const ring =
          falls * step(1, reach) * step(SPLASH_FOR * 0.6 * rainSplashes(), since) * (1 - step(ringLasts, since)) *
          (1 - atLand * rainSplashes()) *
          (1 - step(cellW * 0.6, abs(length(off) - (startR + spread * (reach - startR)))))
        // a ring keeps the glyphs it passes over and lights them in its
        // colour (see useRing): a glyph of its own, smaller than the field's,
        // drew the ring darker than the water round it
        ringGlow = max(ringGlow, ring * (1 - spread * spread) * (1 - smoothstep(RING_GONE * 0.75, RING_GONE, since)))
        const hit = max(streak, splash) * (1 - rainHit)
        rainHit = max(rainHit, hit)
        // | straight, / leaning right, \ leaning left
        const streakGroup = mix(mix(6, 7, step(0.3, lean)), 8, step(lean, -0.3))
        rainGroup = mix(rainGroup, mix(streakGroup, mix(4, 2, step(SPLASH_FOR * 0.5, since)), splash), hit)
        rainA = mix(rainA, mix(1 - 0.4 * clamp(above / max(streakRows, 1), 0, 1), 1, splash), hit)
        rainRinged = mix(rainRinged, splash, hit)
      }
      // none in the chat column, none over a shark
      const useRain = rainHit * rainOn() * (1 - step(0.5, body))
      const useRing = ringGlow * rainOn() * (1 - step(0.5, body)) * (1 - useRain)

      // which of them this cell shows: rain over a bubble over kelp, none
      // while its switch is off, and none close to a shark
      const clear = smoothstep(20, 120, sd)
      const useBubble = bubbleHit * step(0.02, lifeNow.y) * (1 - useRain)
      const useKelp = kelpHit * step(0.02, lifeNow.z) * (1 - useBubble) * (1 - useRain)
      const critA =
        clear *
          (useBubble * (0.55 + 0.15 * bubbleSize) * bubbleFade * lifeNow.y +
            useKelp * (1 - 0.5 * kelpTip) * lifeNow.z) +
        useRain * rainA
      const crit = step(0.02, critA)
      // the glyph: EXTRA's rows in order < > . degree o O | / \
      const glyphGroup =
        useRain * rainGroup +
        useBubble * (2 + bubbleSize) +
        useKelp * (6 + step(0.5, kelpLean) + 2 * step(kelpLean, -0.5))
      const critCell = vec2(EXTRA_COL + glyphGroup * EXTRA_STRIDE + floor(pick.y * EXTRA_EACH), EXTRA_ROW)
      // as blocks they are solid too
      const solidPart = useBubble + useKelp

      const src = vec2(mix(mix(mix(fieldCell, waterCell, shaped), denseCell, step(0.5, body)), critCell, crit))
      const g = ink(
        vec2(src.x * ACW + local.x, src.y * ACH + local.y),
        local,
        sw.z * (1 - crit * (1 - solidPart)),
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
      const light = pageRow.w
      const sharkKnobs = painted(5)
      const rimKnob = painted(6).x * 2
      const base = painted(0)
      const glyphTint = painted(1)
      // the sharks' colour, shading into the tail's from head to tail
      // the second shark in colours of its own, when it has them
      const ownPair = step(0.5, painted(6).z) * second
      const sharkHead = vec3(mix(painted(2), painted(7), ownPair))
      const sharkTail = vec3(mix(painted(3), painted(8), ownPair))
      const along = clamp((240 - su / sc) / 640, 0, 1)
      const shadeFrom = min(sharkKnobs.x, 0.95)
      const sharkTint = vec3(mix(sharkHead, sharkTail, smoothstep(shadeFrom, max(sharkKnobs.y, shadeFrom + 0.02), along)))
      // the light's colour: the foam, the flash and the pool on the page
      const hiCol = painted(4)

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
      const skin = vec3(mix(steel, sheen, painted(6).y) * ridge * 1.2 * sharkKnobs.z * 2)

      const lit = vec3(skin * (1 + 0.45 * rim * rimKnob))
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
      // the small life's colours: the bubbles in foam, the kelp between the
      // field and the sharks (touched with the light's) and calmer than
      // either. Under the chat they dim past the field.
      const kelpBase = vec3(mix(sharkHead, vec3(0.6, 0.68, 0.82), light))
      const kelpCol = vec3(mix(glyphCol, kelpBase, 0.5) * 1.35)
      const dropTint = vec3(mix(painted(RAIN_COLOUR), painted(RING_COLOUR), rainRinged))
      const dropCol = vec3(mix(dropTint, vec3(0.9, 0.9, 0.93), light * 0.5))
      const critCol = vec3((foamCol * 0.9 * useBubble + kelpCol * useKelp + dropCol * 1.1 * useRain) * critA)
      // a ring: the glyphs it passes lit in its colour, and a faint haze of
      // it behind them, so it reads over blank cells too
      const ringTint = painted(RING_COLOUR)
      const ringCol = vec3(mix(ringTint, vec3(0.9, 0.9, 0.93), light * 0.5))
      const lit3 = vec3(mix(mix(flashed, ringCol * 1.4, useRing * 0.85), critCol, crit))
      const critDim = mix(1.0, 0.3, column)
      const water = vec3(foamCol * (shine * 0.035 + flash * 0.05) * glassy)
      // what the glyphs add, as light on a dark page
      const glow3 = vec3(water + (lit3 * g * lift + glow + ringCol * 0.07 * useRing) * mix(dim, critDim, crit))
      const dark = vec3(page + glow3)

      // a light palette: the same glyphs as ink on paper, each keeping the hue
      // it had, drawn darker the brighter it was
      const paper = vec3(base * mix(1.03, 0.92, vig))
      const calmPaper = vec3(mix(paper, mix(paper, vec3(1.0), 0.3), column))
      const strength = clamp(dot(glow3, vec3(0.299, 0.587, 0.114)) * 2.2, 0, 1)
      const tone = vec3(glow3 / max(max(glow3.x, max(glow3.y, glow3.z)), 0.001))
      const glyphInk = vec3(glyphTint * mix(vec3(1.0), tone * 1.4, 0.55))
      const sharkInk = vec3(sharkTint * mix(vec3(1.0), tone * 1.6, 0.5))
      // the kelp prints partly in the sharks' ink, the bubbles in
      // the field's
      const critInk = vec3(mix(mix(glyphInk, sharkInk, 0.25 * useBubble + 0.6 * useKelp), dropTint, useRain))
      const inkCol = vec3(mix(mix(mix(glyphInk, sharkInk, body), ringTint, useRing * 0.8), critInk, crit))
      const lightOut = vec3(mix(calmPaper, inkCol, strength))
      // the bare page until the window has settled, then the field fades in
      const settled = smoothstep(1.0, 2.2, settle.at(vec2(0, 0)).x)
      const bare = vec3(mix(page, calmPaper, light))
      return vec4(vec3(mix(bare, mix(dark, lightOut, light), settled)), 1)
    }),
  ],
})
