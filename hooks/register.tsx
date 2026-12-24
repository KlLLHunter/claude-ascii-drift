import { atom, read, update } from 'claude-code'
import type { CoreEngineInterface, Register, RenderChildren, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { ATLAS } from './atlas'
import type { Knobs, DriftSettings, Preset, Part, Colors, Scope, PaneView } from '../types'

// The templates: the app's colours, the shader's palette (a row of drift.ts's
// PALETTES, for how it lights and inks), the colours of each part and the
// knobs each starts from.
type Look = {
  id: string
  name: string
  mode: 'dark' | 'light'
  accent: string
  anchors: Record<string, string>
  colors: Record<'page' | 'glyph' | 'shark' | 'light', string>
  knobs: Knobs
}

const BASE: Knobs = {
  mode: 2,
  ripple: 1,
  splash: 1,
  pace: 1,
  shade: 1,
  bright: 1,
  glint: 1,
  palette: 0,
  swim: 1,
  light: 0.7,
  outline: 0.3,
  sheen: 0.6,
  tailFrom: 0.1,
  tailTo: 0.9,
  glow: 1,
  rim: 1,
  pair: 0,
  rain: 0,
  rainDensity: 20,
  rainLean: 1,
  rainLength: 3,
  rainSplash: 1,
  ringSize: 46,
  ringTime: 0.42,
  rainStir: 0,
  style: 0,
  bubbles: 0,
  kelp: 0,
}

const LOOKS: Look[] = [
  {
    id: 'obsidian',
    name: 'Обсидиан',
    mode: 'dark',
    accent: '#669df6',
    anchors: {
      'surface-0': '#0b0b0e',
      'surface-1': '#111115',
      'surface-2': '#141418',
      'surface-3': '#18181e',
      'text-primary': '#f2f2f5',
      'text-secondary': '#c4c4ce',
      'text-muted': '#8a8a98',
    },
    colors: { page: '#0b0b0e', glyph: '#666b80', shark: '#99add1', light: '#ebe8e6' },
    knobs: { ...BASE, palette: 0 },
  },
  {
    id: 'midnight',
    name: 'Полночь',
    mode: 'dark',
    accent: '#8f86f0',
    anchors: {
      'surface-0': '#09091a',
      'surface-1': '#0e0e22',
      'surface-2': '#12122a',
      'surface-3': '#161631',
      'text-primary': '#f0f0fa',
      'text-secondary': '#c6c4dc',
      'text-muted': '#8e8ba8',
    },
    colors: { page: '#090913', glyph: '#6b669e', shark: '#a89ee6', light: '#e6e0ff' },
    knobs: { ...BASE, palette: 1, glint: 0.8 },
  },
  {
    id: 'embers',
    name: 'Угли',
    mode: 'dark',
    accent: '#e8935a',
    anchors: {
      'surface-0': '#0e0a09',
      'surface-1': '#14100e',
      'surface-2': '#181311',
      'surface-3': '#1d1714',
      'text-primary': '#f6eee8',
      'text-secondary': '#d6c8bd',
      'text-muted': '#9c8b7f',
    },
    colors: { page: '#0e0a09', glyph: '#8c664d', shark: '#d9996b', light: '#ffdb9e' },
    knobs: { ...BASE, palette: 2, glint: 0.5, pace: 0.75, sheen: 0.5 },
  },
  {
    id: 'paper',
    name: 'Бумага (светлая)',
    mode: 'light',
    accent: '#2f5d8c',
    anchors: {
      'surface-0': '#e8e1d2',
      'surface-1': '#efe9dc',
      'surface-2': '#f6f1e7',
      'surface-3': '#f6f1e7',
      'text-primary': '#2a241d',
      'text-secondary': '#544a3d',
      'text-muted': '#6a5f50',
    },
    colors: { page: '#ede7d9', glyph: '#4d4236', shark: '#293040', light: '#1f1a14' },
    knobs: { ...BASE, palette: 3, glint: 0.6, sheen: 0.3 },
  },
  {
    id: 'snow',
    name: 'Снег (светлая)',
    mode: 'light',
    accent: '#3b6fd8',
    anchors: {
      'surface-0': '#e6e9ee',
      'surface-1': '#eef0f4',
      'surface-2': '#f6f7fa',
      'surface-3': '#f6f7fa',
      'text-primary': '#1d2230',
      'text-secondary': '#454c5e',
      'text-muted': '#636a7c',
    },
    colors: { page: '#ebedf2', glyph: '#454d61', shark: '#242e47', light: '#141a29' },
    knobs: { ...BASE, palette: 4, glint: 0.7, sheen: 0.4 },
  },
]

// Each template's theme, made once.
const THEMES = new Map(
  LOOKS.map(look => {
    const made = makeColors({
      label: `ASCII drift: ${look.name}`,
      only: look.mode,
      roles: { accent: look.accent, danger: '#e5534b', success: '#50a37b', warning: '#d9a03a', pro: '#a58af8' },
      [look.mode]: { gray: { anchors: look.anchors } },
    })
    const args: ThemeSetArgs = {
      colors: made.theme,
      overrideColorScheme: look.mode,
      backdrop: { scene: 'ascii-drift', glass: { blur: 0, tint: look.anchors['surface-0'], opacity: 0.4 } },
    }
    return [look.id, { args, problems: made.problems }] as const
  }),
)

const FIRST: Look = LOOKS[0]!
const lookOf = (id: string): Look => LOOKS.find(look => look.id === id) ?? FIRST

// ---- colours ----

type PartInfo = { key: Part; label: string; source: string }
const PARTS: PartInfo[] = [
  { key: 'page', label: 'Фон', source: 'Из темы' },
  { key: 'glyph', label: 'Символы', source: 'Из темы' },
  { key: 'light', label: 'Свет', source: 'Из темы' },
  { key: 'shark', label: 'Голова', source: 'Из темы' },
  { key: 'tail', label: 'Хвост', source: 'Как голова' },
  { key: 'shark2', label: 'Голова', source: 'Как у первой' },
  { key: 'tail2', label: 'Хвост', source: 'Как у первой' },
  { key: 'drops', label: 'Капли', source: 'Как свет' },
  { key: 'rings', label: 'Кольца', source: 'Как капли' },
]
// the rain's colours, which, like the rain, stay as set when a template or a
// ready-made preset is picked
const rainColours = (c: Colors): Colors => ({
  ...(c.drops !== undefined ? { drops: c.drops } : {}),
  ...(c.rings !== undefined ? { rings: c.rings } : {}),
})
const partOf = (key: Part) => PARTS.find(p => p.key === key)!

const hex2 = (v: number) =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, '0')

// a colour from hue, saturation and lightness, each 0 to 1
const hsl = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (((n + h * 12) % 12) + 12) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return `#${hex2(f(0))}${hex2(f(8))}${hex2(f(4))}`
}

// HOW COLOURS WERE KEPT BEFORE 0.7.1: a number per part, hue i of 28 round
// the wheel (1 to 28) or grey (29); the page had 8 hues and grey at 9. Each
// part drew it at its own saturation and lightness, by the template's mode,
// and a picked shark colour at the lightness knob `sharkLight` (the tail at
// that up to 0.6). Kept settings and presets with such numbers are turned
// into the very colours they drew.
type OldPart = 'page' | 'glyph' | 'shark' | 'tail' | 'light'
const OLD_PARTS: OldPart[] = ['page', 'glyph', 'shark', 'tail', 'light']
type Legacy = Partial<Record<OldPart, number>>
const STRIP: Record<'dark' | 'light', Record<OldPart, [number, number]>> = {
  dark: { page: [0.35, 0.06], glyph: [0.3, 0.45], shark: [0.55, 0.7], tail: [0.8, 0.6], light: [0.85, 0.83] },
  light: { page: [0.3, 0.93], glyph: [0.3, 0.32], shark: [0.45, 0.24], tail: [0.6, 0.3], light: [0.55, 0.26] },
}
const huesOf = (part: OldPart) => (part === 'page' ? 8 : 28)
const isLegacy = (part: OldPart, c: unknown): c is number =>
  typeof c === 'number' && Number.isInteger(c) && c >= 1 && c <= huesOf(part) + 1
const legacyColour = (mode: 'dark' | 'light', part: OldPart, i: number, l?: number) => {
  const [sat, light] = STRIP[mode][part]
  const hues = huesOf(part)
  return i > hues ? hsl(0, 0, l ?? light) : hsl((i - 1) / hues, sat, l ?? light)
}
const legacyOf = (mode: 'dark' | 'light', c: Legacy, sharkLight: number): Colors => {
  const lift = c.shark !== undefined && sharkLight >= 0.05 ? sharkLight : undefined
  const out: Colors = {}

  for (const key of OLD_PARTS) {
    const i = c[key]

    if (i !== undefined) {
      const l = key === 'shark' ? lift : key === 'tail' && lift !== undefined ? Math.min(lift, 0.6) : undefined
      out[key] = legacyColour(mode, key, i, l)
    }
  }
  return out
}

// a colour as typed or kept: #rgb or #rrggbb, with or without the #, as
// #rrggbb; undefined for anything else
const hexOf = (v: unknown) => {
  if (typeof v !== 'string') {
    return undefined
  }
  const t = v.trim().replace(/^#/, '').toLowerCase()

  if (/^[0-9a-f]{6}$/.test(t)) {
    return `#${t}`
  }
  if (/^[0-9a-f]{3}$/.test(t)) {
    return `#${[...t].map(x => x + x).join('')}`
  }
  return undefined
}

// colours as kept by any version: #rrggbb, or an older version's numbers,
// drawn in the template's mode with the old lightness knob
const colorsOf = (v: unknown, mode: 'dark' | 'light', knobs: unknown): Colors => {
  const kept = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const raw = (typeof knobs === 'object' && knobs !== null ? knobs : {}) as Record<string, unknown>
  const light = typeof raw.sharkLight === 'number' ? raw.sharkLight : 0
  const legacy: Legacy = {}
  const out: Colors = {}

  for (const { key } of PARTS) {
    const c = kept[key]
    const hex = hexOf(c)

    if (hex !== undefined) {
      out[key] = hex
    } else {
      const old = OLD_PARTS.find(p => p === key)

      if (old !== undefined && isLegacy(old, c)) {
        legacy[old] = c
      }
    }
  }
  // a picked shark colour kept before its lightness was a knob drew at the
  // template's own lightness
  const old = legacyOf(mode, legacy, legacy.shark !== undefined && light < 0.05 ? Math.round(STRIP[mode].shark[1] * 10) / 10 : light)
  return { ...old, ...out }
}

// each part's colour as drawn: picked, or the template's; the tail, unpicked,
// is the sharks' colour, so they do not shade. The second shark's, unpicked,
// are the first one's; its tail, unpicked under a head of its own, is that
// head's.
const paintOf = (s: Pick<DriftSettings, 'look' | 'colors'>): Record<Part, string> => {
  const look = lookOf(s.look)
  const out: Record<Part, string> = {
    ...look.colors,
    tail: look.colors.shark,
    shark2: look.colors.shark,
    tail2: look.colors.shark,
    drops: look.colors.light,
    rings: look.colors.light,
  }

  for (const { key } of PARTS) {
    const hex = s.colors[key]

    if (hex !== undefined) {
      out[key] = hex
    }
  }
  if (s.colors.tail === undefined) {
    out.tail = out.shark
  }
  if (s.colors.shark2 === undefined) {
    out.shark2 = out.shark
  }
  if (s.colors.tail2 === undefined) {
    out.tail2 = s.colors.shark2 === undefined ? out.tail : out.shark2
  }
  if (s.colors.drops === undefined) {
    out.drops = out.light
  }
  if (s.colors.rings === undefined) {
    out.rings = out.drops
  }
  return out
}

// The shader reads each part's colour from a swatch: a cell of the atlas
// painted over in that colour, at row SWATCH_ROW and its mirror (see
// tools/gen_atlas.py), from column SWATCH_COL on, in SWATCHES' order, then two
// cells of the sharks' knobs, each a number 0 to 1 in a channel, then one of
// the switches drawn from the atlas. drift.ts reads the same cells and keeps
// the field's glyphs off them.
// A new atlas restarts the shader: every buffer is cleared and the sharks set
// off afresh. So the atlas is drawn from the look as it stood at its last
// whole change (see frozen), and what changes in the pane reaches the shader
// as the live colour in `values`: entry `slot` of the swatches, as liveOf
// gives it, which the shader keeps until the atlas is drawn anew.
const SWATCH_COL = 92
const SWATCH_ROW = 21
// A swatch is a small square at its cell's middle, where the shader reads
// it: whole cells showed as a row of coloured blocks while the shader loads,
// when the app shows the atlas as it is. Some 3 pixels on screen at least.
const SWATCH_SIZE = 6
// each part's entry; 5 and 6 are the sharks' knobs: their shading and
// brightness, and their rim, sheen and whether the second has its own colours
// 11 and 12 are the rain's: how many drops, their lean and streaks' length;
// their rings' reach and time, and how much they stir the water
const SLOTS: Record<Part, number> = {
  page: 0,
  glyph: 1,
  shark: 2,
  tail: 3,
  light: 4,
  shark2: 7,
  tail2: 8,
  drops: 9,
  rings: 10,
}
const SLOT_SHADING = 5
const SLOT_RIM = 6
const SLOT_RAIN = 11
const SLOT_RING = 12
const ENTRIES = 13
const slotOfPart = (part: Part) => SLOTS[part]
const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
// entry `slot` as three numbers 0 to 1, as its swatch holds it
const liveOf = (s: DriftSettings, slot: number): number[] => {
  const k = s.knobs
  const part = PARTS.find(p => SLOTS[p.key] === slot)

  if (part !== undefined) {
    return rgbOf(paintOf(s)[part.key])
  }
  if (slot === SLOT_RAIN) {
    // z: the switch on top of the streaks' length, (rain * 7 + length) / 20
    const rain = k.rain >= 0.5 ? (k.rainSplash >= 0.5 ? 2 : 1) : 0
    return [(k.rainDensity - 4) / 56, (k.rainLean + 1) / 2, (rain * 7 + tenths(k.rainLength, 6)) / 20]
  }
  if (slot === SLOT_RING) {
    return [k.ringSize / 120, (k.ringTime - 0.15) / 0.65, k.rainStir]
  }
  return slot === SLOT_SHADING
    ? [k.tailFrom, k.tailTo, k.glow / 2]
    : [k.rim / 2, k.sheen, k.pair >= 0.5 ? 1 : 0]
}
// the switches the atlas carries: glass water, the palette, blocks
const atlasKey = (s: DriftSettings) =>
  `${s.knobs.mode >= 3 ? 'ff' : '00'}${hex2((s.knobs.palette * 40) / 255)}${s.knobs.style >= 0.5 ? 'ff' : '00'}`
const swatchesOf = (s: DriftSettings) => {
  const fills = [
    ...Array.from({ length: ENTRIES }, (_, slot) => `#${liveOf(s, slot).map(hex2).join('')}`),
    `#${atlasKey(s)}`,
  ]
  return fills
    .flatMap((fill, i) =>
      [SWATCH_ROW, 59 - SWATCH_ROW].map(
        r =>
          `<rect x="${((SWATCH_COL + i + 0.5) * 16.2 - SWATCH_SIZE / 2).toFixed(1)}" y="${(r + 0.5) * 30 - SWATCH_SIZE / 2}" width="${SWATCH_SIZE}" height="${SWATCH_SIZE}" fill="${fill}"/>`,
      ),
    )
    .join('')
}

// Ready-made presets: a template with its knobs and colours turned. They are
// picked like a template and keep the sharks and water as set; a change to one
// is saved as a new preset of the person's own. Colour numbers as kept before
// 0.7.1 (see Legacy): 1 to 28 round the wheel from red (5 gold, 11 green, 15 cyan, 17 sky,
// 20 indigo, 22 violet, 26 pink), 29 grey; the page has 8 (1 red, 5 cyan,
// 6 blue, 7 violet, 8 pink) and 9 grey.
// (sharkLight: the lightness a picked shark colour had before colours were
// picked as RGB; it goes into the colour)
const readyOf = (
  name: string,
  look: string,
  { sharkLight, ...knobs }: Partial<Knobs> & { sharkLight?: number },
  colors: Legacy,
): Preset => ({
  name,
  look,
  knobs: { ...lookOf(look).knobs, ...knobs },
  colors: legacyOf(lookOf(look).mode, colors, sharkLight ?? 0),
})
// The outline and the light stay at the base's (0.3 and 0.7): wider, they
// muddy the field round the sharks.
const READY: Preset[] = [
  readyOf('Призрак', 'obsidian', { sharkLight: 1, sheen: 0, glint: 0.3 }, { glyph: 29, shark: 29, light: 29 }),
  readyOf(
    'Глубина',
    'obsidian',
    { sharkLight: 0.7, sheen: 0.2, swim: 0.7, pace: 0.5, glint: 0.4 },
    { page: 6, glyph: 17, shark: 15, tail: 20, light: 15 },
  ),
  readyOf(
    'Неон',
    'midnight',
    { sharkLight: 0.7, sheen: 0.3, glint: 1, bright: 1.15, pace: 1.5, swim: 1.4 },
    { page: 7, glyph: 24, shark: 15, tail: 26, light: 26 },
  ),
  readyOf(
    'Лава',
    'embers',
    { sharkLight: 0.7, sheen: 0.2, pace: 0.75 },
    { page: 1, glyph: 3, shark: 5, tail: 1, light: 4 },
  ),
  readyOf(
    'Монохром',
    'obsidian',
    { sharkLight: 0.8, sheen: 0, glint: 0 },
    { page: 9, glyph: 29, shark: 29, light: 29 },
  ),
  readyOf(
    'Чернила (светлая)',
    'snow',
    { sharkLight: 0.1, sheen: 0, glint: 0 },
    { page: 9, glyph: 29, shark: 29, light: 29 },
  ),
  readyOf(
    'Сакура (светлая)',
    'paper',
    { sharkLight: 0.4, sheen: 0.2, glint: 0.3 },
    { page: 8, glyph: 27, shark: 26, tail: 22, light: 26 },
  ),
  readyOf(
    'Риф',
    'obsidian',
    { sharkLight: 0.7, sheen: 0.4, swim: 1.2 },
    { page: 5, glyph: 13, shark: 6, tail: 27, light: 5 },
  ),
  readyOf(
    'Сияние',
    'midnight',
    { sharkLight: 0.6, sheen: 0.5, swim: 0.8, glint: 0.8 },
    { page: 6, glyph: 11, shark: 11, tail: 22, light: 11 },
  ),
]

// A colour a shade off the page's: lighter on a dark page, darker on a light
// one. The atlas draws its glyphs in it, so drawn alone it is all but the bare
// page; the shader measures the two apart (see tools/gen_atlas.py).
const shadeOff = (hex: string) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)

  if (m === null) {
    return '#6b7084'
  }
  const rgb = [m[1], m[2], m[3]].map(h => parseInt(h ?? '0', 16))
  const [r = 0, g = 0, b = 0] = rgb
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  const step = lum > 0.5 ? -16 : 16
  return `#${rgb.map(v => Math.min(255, Math.max(0, v + step)).toString(16).padStart(2, '0')).join('')}`
}

// The template's theme, its glass tinted with the page colour in use.
const themeOf = (s: DriftSettings): ThemeSetArgs => {
  const args = THEMES.get(lookOf(s.look).id)!.args
  const glass = { blur: 0, tint: paintOf(s).page, opacity: 0.4 }
  return { ...args, backdrop: { scene: 'ascii-drift', glass } }
}

// ---- knobs ----

// The glyph field drawn now. A file `hooks/live-scene.svg`, while it exists, replaces
// the built-in one and is picked up within a second of each change, so a scene
// can be tried without reloading the mod.
const scene = atom({ plugin: 'ascii-drift', key: 'scene' } as const, ATLAS)

// The settings pane: each knob's range and the step of its buttons and
// slider. The ranges match drift.ts's `values`.
const PANE = 'ascii-drift-settings'
type Dial = { key: keyof Knobs; label: string; low: number; high: number; step: number }
const dial = (key: keyof Knobs, label: string, low: number, high: number, step: number): Dial => ({
  key,
  label,
  low,
  high,
  step,
})
const SWIM = dial('swim', 'Скорость', 0, 2.5, 0.1)
const GLOW = dial('glow', 'Яркость', 0.5, 1.5, 0.05)
const RIM = dial('rim', 'Кромка', 0, 2, 0.1)
const SHEEN = dial('sheen', 'Переливы', 0, 1, 0.1)
const BRIGHT = dial('bright', 'Яркость поля', 0.5, 1.5, 0.05)
const SHADE = dial('shade', 'Видно за текстом', 0, 1, 0.1)
const OUTLINE = dial('outline', 'Контур', 0, 2, 0.1)
const RIPPLE = dial('ripple', 'Рябь', 0, 2, 0.1)
const SPLASH = dial('splash', 'Всплеск', 0, 2, 0.1)
const PACE = dial('pace', 'Темп', 0, 3, 0.25)
const GLINT = dial('glint', 'Блик', 0, 1, 0.05)
const LIGHT = dial('light', 'Сила света', 0, 2, 0.1)
const DENSITY = dial('rainDensity', 'Густота', 4, 60, 1)
const LEAN = dial('rainLean', 'Наклон', -1, 1, 0.1)
const LENGTH = dial('rainLength', 'Длина струй', 0, 6, 1)
const RING_SIZE = dial('ringSize', 'Радиус колец', 0, 120, 2)
const RING_TIME = dial('ringTime', 'Затухание колец', 0.15, 0.8, 0.05)
const STIR = dial('rainStir', 'Волны от капель', 0, 1, 0.05)
const DIALS = [
  SWIM, GLOW, RIM, SHEEN, OUTLINE, BRIGHT, SHADE, RIPPLE, SPLASH, PACE, GLINT, LIGHT,
  DENSITY, LEAN, LENGTH, RING_SIZE, RING_TIME, STIR,
]
const KEYS = Object.keys(BASE) as (keyof Knobs)[]

const START: DriftSettings = {
  look: FIRST.id,
  knobs: FIRST.knobs,
  colors: {},
  presets: [],
  preset: '',
  ready: '',
  advanced: false,
  naming: '',
}
const settings = atom({ plugin: 'ascii-drift', key: 'settings' } as const, START)

// The knobs as drift.ts's `values` takes them: a shader takes 8 numbers, so
// most hold two (see drift.ts). The colours and the sharks' newer knobs go in
// the atlas instead (see swatchesOf); the parts of `values` that held them
// before are 0.
const tenths = (v: number, top: number) => Math.min(top, Math.max(0, Math.round(v)))
const packed = (s: DriftSettings, slot: number) => {
  const k = s.knobs
  const [liveR = 0, liveG = 0, liveB = 0] = liveOf(s, slot)
  return {
  form: ((k.mode % 3) * 13 + tenths(k.pace * 4, 12)) * 26 + tenths(k.swim * 10, 25),
  // the rain's switch is in its swatch (see liveOf): here it swept the shade
  tone: tenths(k.shade * 10, 10) * 16 + slot,
  // the on/off switches ride on the top of waves and shape (see drift.ts)
  waves: (k.bubbles >= 0.5 ? 441 : 0) + tenths(k.ripple * 10, 20) * 21 + tenths(k.splash * 10, 20),
  lamp: tenths(k.light * 10, 20) * 21 + tenths(k.glint * 20, 20),
  shape: (k.kelp >= 0.5 ? 441 : 0) + tenths((k.bright - 0.5) * 20, 20) * 21 + tenths(k.outline * 10, 20),
  liveR,
  liveG,
  liveB,
  }
}

const knobsOf = (look: Look, v: unknown): Knobs => {
  const kept = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const out = { ...look.knobs }

  for (const key of KEYS) {
    const n = kept[key]

    if (typeof n === 'number' && Number.isFinite(n)) {
      out[key] = n
    }
  }
  // 0.9.0 and 0.9.1 kept how thick the rain was as rain itself, 1 to 3
  if (typeof kept.rainDensity !== 'number' && typeof kept.rain === 'number' && kept.rain >= 0.5) {
    out.rainDensity = [12, 20, 30][Math.min(2, Math.max(0, Math.round(kept.rain) - 1))] ?? 20
  }
  out.rain = out.rain >= 0.5 ? 1 : 0
  return out
}

// presets kept by any version: whole ones, with every knob
const presetsOf = (v: unknown): Preset[] =>
  (Array.isArray(v) ? v : []).flatMap(p =>
    typeof p?.name === 'string' && typeof p?.look === 'string'
      ? [{ name: p.name, look: lookOf(p.look).id, knobs: knobsOf(lookOf(p.look), p.knobs), colors: colorsOf(p.colors, lookOf(p.look).mode, p.knobs) }]
      : [],
  )

// Settings as kept by any version: a knob or field an older one lacks comes
// from its template, so the shader never gets a knob left out.
const whole = (v: unknown): DriftSettings => {
  const kept = (typeof v === 'object' && v !== null ? v : {}) as Partial<DriftSettings>
  const look = lookOf(typeof kept.look === 'string' ? kept.look : START.look)
  const presets = presetsOf(kept.presets)
  const preset = typeof kept.preset === 'string' && presets.some(p => p.name === kept.preset) ? kept.preset : ''
  const naming = kept.naming === 'new' || kept.naming === 'rename' || kept.naming === 'delete' ? kept.naming : ''
  const knobs = knobsOf(look, kept.knobs)
  const colors = colorsOf(kept.colors, look.mode, kept.knobs)
  return {
    look: look.id,
    knobs,
    colors,
    presets,
    preset,
    // a ready-made preset only while no own one is in use
    ready: preset === '' && READY.some(p => p.name === kept.ready) ? (kept.ready as string) : '',
    advanced: kept.advanced === true,
    naming,
  }
}

// a change to the settings, made to whole ones
// what the atlas is drawn from, null until the first look is shown; and the
// entry the live colour is for (see swatchesOf)
const frozen = atom({ plugin: 'ascii-drift', key: 'frozen' } as const, null as DriftSettings | null)
const slot = atom({ plugin: 'ascii-drift', key: 'slot' } as const, 0)

// The atlas drawn anew from the settings: on a whole change of the look (a
// template or preset picked, changes undone, another session's look), which
// restarts the shader anyway, as most of `values` changes too.
const freeze = ($: Parameters<typeof update>[0], s: DriftSettings) => update($, frozen, () => s)

// A change to the settings, made to whole ones. One to a switch the atlas
// carries draws it anew.
const edit = async ($: Parameters<typeof update>[0], fn: (old: DriftSettings) => DriftSettings) => {
  const now = await update($, settings, raw => fn(whole(raw)))
  const was = await read($, frozen)

  if (was === null || atlasKey(was) !== atlasKey(now)) {
    await freeze($, now)
  }
  return now
}
// the live colour aimed at an entry (see swatchesOf), or at the entry a knob
// of the sharks' is in
const aim = ($: Parameters<typeof update>[0], to: number) => update($, slot, () => to)
const aimKnob = async ($: Parameters<typeof update>[0], key: keyof Knobs) => {
  if (key === 'tailFrom' || key === 'tailTo' || key === 'glow') {
    await aim($, SLOT_SHADING)
  } else if (key === 'rim' || key === 'sheen' || key === 'pair') {
    await aim($, SLOT_RIM)
  } else if (key === 'rain' || key === 'rainSplash' || key === 'rainDensity' || key === 'rainLean' || key === 'rainLength') {
    await aim($, SLOT_RAIN)
  } else if (key === 'ringSize' || key === 'ringTime' || key === 'rainStir') {
    await aim($, SLOT_RING)
  }
}

// The knobs that are a way of seeing the sea rather than part of a look: how
// many sharks, glyphs or blocks, and which small life rises or sways.
// A template or a ready-made preset keeps them as they are set.
const RAIN_KEYS = ['rain', 'rainDensity', 'rainLean', 'rainLength', 'rainSplash', 'ringSize', 'ringTime', 'rainStir'] as const
const prefs = (k: Knobs): Pick<Knobs, 'mode' | 'style' | 'bubbles' | 'kelp' | (typeof RAIN_KEYS)[number]> => ({
  mode: k.mode,
  style: k.style,
  bubbles: k.bubbles,
  kelp: k.kelp,
  rain: k.rain,
  rainDensity: k.rainDensity,
  rainLean: k.rainLean,
  rainLength: k.rainLength,
  rainSplash: k.rainSplash,
  ringSize: k.ringSize,
  ringTime: k.ringTime,
  rainStir: k.rainStir,
})

// What the settings stand on: the preset in use, or the template. A template
// keeps the sharks and water as they are set.
const sourceOf = (s: DriftSettings) => {
  const preset = s.presets.find(p => p.name === s.preset)

  if (preset !== undefined) {
    return { look: preset.look, knobs: preset.knobs, colors: preset.colors }
  }
  const ready = READY.find(p => p.name === s.ready)

  if (ready !== undefined) {
    return { look: ready.look, knobs: { ...ready.knobs, ...prefs(s.knobs) }, colors: { ...ready.colors, ...rainColours(s.colors) } }
  }
  const look = lookOf(s.look)
  return { look: look.id, knobs: { ...look.knobs, ...prefs(s.knobs) }, colors: rainColours(s.colors) }
}

// whether the settings differ from what they stand on
const isChanged = (s: DriftSettings) => {
  const source = sourceOf(s)
  const a = paintOf(s)
  const b = paintOf({ ...s, look: source.look, colors: source.colors })
  return (
    source.look !== s.look ||
    KEYS.some(key => Math.abs(source.knobs[key] - s.knobs[key]) > 1e-6) ||
    PARTS.some(({ key }) => a[key] !== b[key])
  )
}

const round = (v: number) => Math.round(v * 100) / 100
// a value held to the dial's range and snapped to its steps
const clampTo = (d: Dial, v: number) =>
  round(Math.min(d.high, Math.max(d.low, d.low + Math.round((v - d.low) / d.step) * d.step)))

// ---- which sessions a look is for ----
//
// The store keeps one shared look under `settings` (with the presets, which
// every session shares) and, under `own`, the looks single sessions keep for
// themselves, by session id. A session with an entry there shows its own look;
// any other shows the shared one, and follows it live when another session
// changes it.

// the parts of $ these helpers call
type Api = Pick<CoreEngineInterface, 'state' | 'store' | 'session' | 'theme'>

const scope = atom({ plugin: 'ascii-drift', key: 'scope' } as const, 'shared' as Scope)
// what the pane has unfolded, in this session alone and never kept
const view = atom({ plugin: 'ascii-drift', key: 'view' } as const, { open: '', sharkMore: false } as PaneView)

// the part of the settings a session can keep as its own
type Own = Pick<DriftSettings, 'look' | 'knobs' | 'colors' | 'preset' | 'ready'> & { at: number }
const ownPart = (s: DriftSettings): Own => ({
  look: s.look,
  knobs: s.knobs,
  colors: s.colors,
  preset: s.preset,
  ready: s.ready,
  at: Date.now(),
})
// sessions' own looks as kept by any version
const ownsOf = (v: unknown): Record<string, Own> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, Own>) : {}
// at most this many sessions keep their own look; the oldest gives way
const OWN_KEEP = 40
const trimmed = (owns: Record<string, Own>) =>
  Object.fromEntries(
    Object.entries(owns)
      .sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
      .slice(0, OWN_KEEP),
  )

// what this session shows: its own look over the shared settings, or those
const settingsFor = async ($: Api, id: string) => {
  const shared = await $.store.get('settings')
  const own = ownsOf(await $.store.get('own'))[id]
  const base = typeof shared === 'object' && shared !== null ? shared : {}
  return {
    now: { ...whole(own === undefined ? base : { ...base, ...own }), naming: '' as const },
    where: (own === undefined ? 'shared' : 'own') as Scope,
  }
}

// what the app's theme depends on (the shader reads the rest live)
const themeKey = (s: DriftSettings) => `${lookOf(s.look).id}|${paintOf(s).page}`

// Two plain values alike, whatever order their keys were written in.
const sameValue = (a: unknown, b: unknown): boolean => {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return a === b
  }
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return (
    ka.length === kb.length &&
    ka.every(k => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  )
}

// The look each session last kept, by session id, so that the watch for
// other sessions' looks (see session.start) knows its own when it comes back
// from the store, however late: by then the pane may have moved on.
const keptHere = new Map<string, Omit<Own, 'at'>>()
const lookPart = (s: DriftSettings): Omit<Own, 'at'> => {
  const { at: _at, ...look } = ownPart(s)
  return look
}
const mark = async ($: Api, s: DriftSettings) => {
  keptHere.set(await $.session.id(), lookPart(s))
}

// The settings as kept across sessions, all but the open name field. The
// presets and the extra knobs' fold are always shared. A look changed here
// stays here: the first change in a session showing the shared look gives it
// its own, so trying looks in one session leaves the others as they are; the
// shared look moves only when it is sent out (see spread).
const keep = async ($: Api, s: DriftSettings) => {
  await mark($, s)
  const shared = whole(await $.store.get('settings'))
  await $.store.set('settings', { ...shared, presets: s.presets, advanced: s.advanced, naming: '' })
  const { at: _mineAt, ...mine } = ownPart(s)
  const { at: _theirAt, ...theirs } = ownPart(shared)

  if ((await read($, scope)) === 'shared' && sameValue(mine, theirs)) {
    return
  }
  await update($, scope, () => 'own')
  const id = await $.session.id()
  const owns = ownsOf(await $.store.get('own'))
  await $.store.set('own', trimmed({ ...owns, [id]: ownPart(s) }))
}

// Where the look in this session goes: `all` makes it the shared one and
// drops every session's own; `free` makes it the shared one and leaves the
// sessions with their own as they are; `here` keeps it for this session alone.
const spread = async ($: Api, s: DriftSettings, to: 'all' | 'free' | 'here') => {
  const id = await $.session.id()
  const owns = ownsOf(await $.store.get('own'))

  if (to === 'here') {
    await update($, scope, () => 'own')
    await keep($, s)
    return
  }
  await update($, scope, () => 'shared')
  await mark($, s)
  await $.store.set('settings', { ...s, naming: '' })
  const { [id]: _mine, ...others } = owns
  await $.store.set('own', to === 'all' ? {} : others)
}

// this session back to the shared look
const rejoin = async ($: Api) => {
  const id = await $.session.id()
  const { [id]: _mine, ...others } = ownsOf(await $.store.get('own'))
  await $.store.set('own', others)
  await update($, scope, () => 'shared')
  const { now } = await settingsFor($, id)
  await mark($, now)
  await update($, settings, () => now)
  await freeze($, now)
  await $.theme.set(themeOf(now))
}

// ---- the pane's own helpers ----

// the parts of $ the pane's changes call
type Both = Api & Parameters<typeof update>[0]

// a change kept at once, and the theme redone when the look's colours moved;
// big: a whole change of the look, which draws the atlas anew
const applyTo = async ($: Both, fn: (old: DriftSettings) => DriftSettings, retheme = false, big = false) => {
  const next = await edit($, fn)
  await keep($, next)

  if (big) {
    await freeze($, next)
  }
  if (retheme) {
    await $.theme.set(themeOf(next))
  }
  return next
}

// a template (`t:<id>`), a ready-made preset (`r:<name>`) or the person's own
// (`p:<name>`) picked
const pickLook = async ($: Both, value: string) => {
  const name = value.slice(2)
  const now = whole(await read($, settings))

  if (value.startsWith('p:')) {
    const p = now.presets.find(p => p.name === name)

    if (p !== undefined) {
      await applyTo($, old => ({ ...old, look: p.look, knobs: p.knobs, colors: p.colors, preset: p.name, ready: '', naming: '' }), true, true)
    }
    return
  }
  if (value.startsWith('r:')) {
    const r = READY.find(p => p.name === name)

    if (r !== undefined) {
      // like a template, it keeps the sharks and water as they are set
      await applyTo(
        $,
        old => ({
          ...old,
          look: r.look,
          knobs: { ...r.knobs, ...prefs(old.knobs) },
          colors: { ...r.colors, ...rainColours(old.colors) },
          preset: '',
          ready: r.name,
          naming: '',
        }),
        true,
        true,
      )
    }
    return
  }
  const t = lookOf(name)
  // a template brings its colours and its knobs, keeping the sharks and water
  await applyTo(
    $,
    old => ({
      ...old,
      look: t.id,
      knobs: { ...t.knobs, ...prefs(old.knobs) },
      colors: rainColours(old.colors),
      preset: '',
      ready: '',
      naming: '',
    }),
    true,
    true,
  )
}

// the knobs a switch in the pane turns on and off
const SWITCHES = ['rain', 'rainSplash', 'bubbles', 'kelp'] as const

// What the pane calls each part and knob when it lists what has changed.
const PART_WORDS: Record<Part, string> = {
  page: 'фон',
  glyph: 'символы',
  light: 'свет',
  shark: 'голова',
  tail: 'хвост',
  shark2: 'голова второй',
  tail2: 'хвост второй',
  drops: 'капли',
  rings: 'кольца',
}
const KNOB_WORDS: Record<keyof Knobs, string> = {
  mode: 'акулы',
  ripple: 'рябь',
  splash: 'всплеск',
  pace: 'темп',
  shade: 'видно за текстом',
  bright: 'яркость поля',
  glint: 'блик',
  palette: 'палитра',
  swim: 'скорость акул',
  light: 'сила света',
  outline: 'контур',
  sheen: 'переливы',
  tailFrom: 'переход',
  tailTo: 'переход',
  glow: 'яркость акул',
  rim: 'кромка',
  pair: 'окраска',
  rain: 'дождь',
  rainDensity: 'густота',
  rainLean: 'наклон',
  rainLength: 'длина струй',
  rainSplash: 'всплески',
  ringSize: 'радиус колец',
  ringTime: 'затухание колец',
  rainStir: 'волны от капель',
  style: 'вид поля',
  bubbles: 'пузыри',
  kelp: 'водоросли',
}
// what differs from what the settings stand on, in words, each once
const changesOf = (s: DriftSettings): string[] => {
  const source = sourceOf(s)
  const a = paintOf(s)
  const b = paintOf({ ...s, look: source.look, colors: source.colors })
  const words = [
    ...(source.look !== s.look ? ['основа'] : []),
    ...PARTS.filter(({ key }) => a[key] !== b[key]).map(({ key }) => PART_WORDS[key]),
    ...KEYS.filter(key => Math.abs(source.knobs[key] - s.knobs[key]) > 1e-6).map(key => KNOB_WORDS[key]),
  ]
  return [...new Set(words)]
}
const changesText = (words: string[]) =>
  words.length <= 3 ? words.join(', ') : `${words.slice(0, 3).join(', ')} и ещё ${words.length - 3}`

// the pane's sections, opened from its first screen
const SECTIONS = ['water', 'sharks', 'rain'] as const
type Section = (typeof SECTIONS)[number]
const sectionOf = (v: unknown): Section | '' => (SECTIONS.find(s => s === v) ?? '')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // this session's own look, or the shared one as last set from any session
    const id = await $.session.id()
    const { now, where } = await settingsFor($, id)
    await update($, settings, () => now)
    await freeze($, now)
    await update($, scope, () => where)

    const theme = THEMES.get(now.look)!
    const unpainted = theme.problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(themeOf(now))
    // the reason it is not drawn, or nothing. A session often starts before its
    // window attaches: the theme then draws by itself a moment later, and the
    // line would stay there saying it does not
    const waits = !set.isDrawn && set.reason.includes('draws when one attaches')
    $.ui.status(set.isDrawn || waits ? undefined : set.reason)
    await $.command.register({ name: 'drift', description: 'Open the ASCII drift theme settings' })

    const live = `${$.plugin.root}/hooks/live-scene.svg`
    let seen = -1
    $.clock.every(1000, async () => {
      const stat = await $.fs.stat(live).catch(() => undefined)
      const mtime = stat?.kind === 'file' ? stat.mtimeMs : 0

      if (mtime === seen) {
        return
      }
      seen = mtime
      const text = mtime === 0 ? ATLAS : await $.fs.read(live)
      await update($, scene, () => text)
    })

    // Another session may change the shared look, or drop this one's own (a
    // look sent to all sessions): follow it, as the store has no change event.
    let shown = JSON.stringify(now)
    $.clock.every(2000, async () => {
      const { now: fresh, where: was } = await settingsFor($, id)
      const held = whole(await read($, settings))
      const text = JSON.stringify({ ...fresh, advanced: held.advanced })

      if (text === shown && was === (await read($, scope))) {
        return
      }
      shown = text
      await update($, scope, () => was)
      // this session's own look come back: the pane has it, or has moved on
      // from it, and is not to be put back
      const mine = keptHere.get(id)

      if (mine !== undefined && sameValue(lookPart(fresh), mine)) {
        return
      }
      // the open name field and the extra knobs' fold stay as this pane has them
      const moved = await update($, settings, old => ({
        ...fresh,
        advanced: whole(old).advanced,
        naming: whole(old).naming,
      }))
      // the atlas drawn anew for the look from elsewhere (see freeze)
      if (!sameValue(lookPart(moved), lookPart(held))) {
        await freeze($, moved)
      }

      if (themeKey(moved) !== themeKey(held)) {
        await $.theme.set(themeOf(moved))
      }
    })

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    const now = whole(await read($, settings))
    // the atlas as the look stood at its last whole change (see swatchesOf)
    const drawn = (await read($, frozen)) ?? now
    // the atlas's glyphs in the page colour (see tools/gen_atlas.py), so it
    // shows as the bare page while the shader loads
    const page = paintOf(drawn).page
    const source = (await read($, scene))
      .split('#010203')
      .join(page)
      .split('#040506')
      .join(shadeOff(page))
      .replace('</svg>', `${swatchesOf(drawn)}</svg>`)

    // The Svg is a still field of glyphs; the shader animates it on the GPU.
    return (
      <Shader module="./drift.ts" values={packed(now, await read($, slot))}>
        <Svg
          source={source}
          alt="A field of ASCII glyphs with hammerhead sharks of glyphs swimming through it"
        />
      </Shader>
    )
  })

  on('command.run', { command: 'drift' }, async $ => {
    // the pane opens on its first screen
    await update($, view, (old): PaneView => ({ ...old, section: '', open: '', peek: '' }))
    await $.ui.open({ id: PANE, title: 'ASCII drift' })
    return { text: 'Настройки темы открыты.' }
  })

  // a slider moved or a colour was picked: drawn at once, kept once let go
  on('ui.message', async ($, e, next) => {
    const data = e.data as { value?: unknown; isDone?: unknown; hex?: unknown; from?: unknown; to?: unknown } | null
    // a template's tile pressed, or a switch flipped
    if (e.element === 'tiles') {
      const data = e.data as { look?: unknown; peek?: unknown } | null
      const picked = data?.look
      // the tile under the pointer, shown in the strip; '' once it leaves
      if (typeof data?.peek === 'string') {
        const peek = data.peek
        await update($, view, (old): PaneView => ({ ...old, peek }))
      }
      if (typeof picked === 'string' && /^[tpr]:/.test(picked)) {
        await update($, view, (old): PaneView => ({ ...old, peek: '' }))
        await pickLook($, picked)
      }
      return next(e)
    }
    // a section's row pressed: its section unfolded, or folded away; or the
    // rain's switch on it flipped
    const row = SECTIONS.find(to => `section-${to}` === e.element)

    if (row !== undefined) {
      const data = e.data as { toggle?: unknown; on?: unknown } | null

      if (data?.toggle === true) {
        await update($, view, (old): PaneView => ({ ...old, section: old.section === row ? '' : row, open: '' }))
      } else if (row === 'rain' && typeof data?.on === 'boolean') {
        const rain = data.on ? 1 : 0
        await aimKnob($, 'rain')
        await applyTo($, old => ({ ...old, knobs: { ...old.knobs, rain } }))
      }
      return next(e)
    }
    // a choice among a few picked
    const seg = typeof e.element === 'string' && e.element.startsWith('seg-') ? e.element.slice(4) : undefined
    const picked = (e.data as { pick?: unknown } | null)?.pick

    if (seg !== undefined && typeof picked === 'string') {
      const n = Number(picked)

      if (seg === 'which') {
        await update($, view, (old): PaneView => ({ ...old, second: picked === '2', open: '' }))
      } else if (seg === 'sharks' || seg === 'glass') {
        await aimKnob($, 'mode')
        await applyTo($, old => {
          const count = old.knobs.mode % 3
          const glassy = old.knobs.mode >= 3 ? 1 : 0
          const mode = seg === 'sharks' ? n + 3 * glassy : count + 3 * n
          return { ...old, knobs: { ...old.knobs, mode } }
        })
      } else if (seg === 'pair' || seg === 'style') {
        await aimKnob($, seg)
        await applyTo($, old => ({ ...old, knobs: { ...old.knobs, [seg]: n } }))
      }
      return next(e)
    }
    // a colour's row pressed: its picker folded in or out; or its colour
    // given back
    const colour = PARTS.find(p => `colour-${p.key}` === e.element)

    if (colour !== undefined) {
      const data = e.data as { toggle?: unknown; reset?: unknown } | null
      const key = colour.key

      if (data?.reset === true) {
        await aim($, slotOfPart(key))
        await applyTo(
          $,
          old => {
            const colors: Colors = { ...old.colors }
            delete colors[key]
            return { ...old, colors }
          },
          key === 'page',
        )
      } else if (data?.toggle === true) {
        const shown = await read($, view)
        const isOpen = shown.open === key
        // the live colour is aimed at the part as its picker opens, so the
        // first drag shows at once
        if (!isOpen) {
          await aim($, slotOfPart(key))
        }
        await update($, view, (old): PaneView => ({ ...old, open: isOpen ? '' : key }))
      }
      return next(e)
    }
    const flip = SWITCHES.find(key => `switch-${key}` === e.element)
    const flipped = (e.data as { on?: unknown } | null)?.on

    if (flip !== undefined && typeof flipped === 'boolean') {
      await aimKnob($, flip)
      await applyTo($, old => ({ ...old, knobs: { ...old.knobs, [flip]: flipped ? 1 : 0 } }))
      return next(e)
    }
    const part = PARTS.find(p => `picker-${p.key}` === e.element)
    const hex = hexOf(data?.hex)

    if (part !== undefined && hex !== undefined) {
      await aim($, slotOfPart(part.key))
      const now = await edit($, old => ({ ...old, colors: { ...old.colors, [part.key]: hex } }))
      // kept, and the glass under the chat tinted, once it is let go
      if (data?.isDone !== false) {
        await keep($, now)

        if (part.key === 'page') {
          await $.theme.set(themeOf(now))
        }
      }
      return next(e)
    }
    if (e.element === 'range-tail' && typeof data?.from === 'number' && typeof data?.to === 'number') {
      const from = Math.min(0.95, Math.max(0, data.from))
      const to = Math.min(1, Math.max(from + 0.05, data.to))
      await aim($, SLOT_SHADING)
      const now = await edit($, old => ({ ...old, knobs: { ...old.knobs, tailFrom: round(from), tailTo: round(to) } }))

      if (data.isDone === true) {
        await keep($, now)
      }
      return next(e)
    }
    const d = DIALS.find(d => `slider-${d.key}` === e.element)

    if (d === undefined || typeof data?.value !== 'number') {
      return next(e)
    }
    const value = clampTo(d, data.value)
    await aimKnob($, d.key)
    const now = await edit($, old => ({ ...old, knobs: { ...old.knobs, [d.key]: value } }))

    if (data.isDone === true) {
      await keep($, now)
    }
    return next(e)
  })

  // The settings pane: the look as it stands (a live strip of the sea), every
  // look to pick in one grid, where the look is in force, and the three
  // sections, each with a line of what it holds now. A press on a section's
  // row unfolds its knobs under it, one section at a time. Each
  // colour sits in the section of what it paints, and its picker unfolds under
  // its row.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const { Box, Text, Button, Select, Input } = els
    // the desktop app draws sliders, switches and colour pickers; elsewhere
    // buttons alone
    const Client = 'Client' in els ? els.Client : undefined
    const now = whole(await read($, settings))
    const where = await read($, scope)
    const shownNow = await read($, view)
    const paint = paintOf(now)
    const id = await $.session.id()
    // how many other sessions keep a look of their own
    const others = Object.keys(ownsOf(await $.store.get('own'))).filter(k => k !== id).length
    const look = lookOf(now.look)
    const sharks = now.knobs.mode % 3
    const glass = now.knobs.mode >= 3 ? 1 : 0
    const changed = isChanged(now)
    const preset = now.presets.find(p => p.name === now.preset)
    const ready = READY.find(p => p.name === now.ready)
    const section = sectionOf(shownNow.section)
    const isDark = look.mode === 'dark'

    const apply = (fn: (old: DriftSettings) => DriftSettings, retheme = false, big = false) => applyTo($, fn, retheme, big)
    const change = async (patch: Partial<Knobs>) => {
      for (const key of Object.keys(patch) as (keyof Knobs)[]) {
        await aimKnob($, key)
      }
      return apply(old => ({ ...old, knobs: { ...old.knobs, ...patch } }))
    }
    const pick = (value: string) => pickLook($, value)
    // back to what the settings stand on
    const revert = () =>
      apply(old => {
        const source = sourceOf(old)
        return { ...old, look: source.look, knobs: source.knobs, colors: source.colors, naming: '' }
      }, true, true)
    // into the preset in use
    const save = () =>
      apply(old => ({
        ...old,
        presets: old.presets.map(p => (p.name === old.preset ? { ...p, look: old.look, knobs: old.knobs, colors: old.colors } : p)),
      }))
    const rename = async (text: string) => {
      const typed = text.trim().slice(0, 40)

      if (typed === '' || typed === now.preset) {
        return
      }
      await apply(old => ({
        ...old,
        presets: old.presets
          .filter(p => p.name !== typed || p.name === old.preset)
          .map(p => (p.name === old.preset ? { ...p, name: typed } : p)),
        preset: typed,
        naming: '',
      }))
    }
    // a new preset from the look as it stands; one of the same name gives way
    const create = async (text: string) => {
      const typed = text.trim().slice(0, 40)

      if (typed === '') {
        return
      }
      await apply(old => ({
        ...old,
        presets: [...old.presets.filter(p => p.name !== typed), { name: typed, look: old.look, knobs: old.knobs, colors: old.colors }],
        preset: typed,
        ready: '',
        naming: '',
      }))
      $.ui.toast(`Сохранено как «${typed}».`)
    }
    const remove = () =>
      apply(old => ({ ...old, presets: old.presets.filter(p => p.name !== old.preset), preset: '', naming: '' }))
    const open = (naming: DriftSettings['naming']) => apply(old => ({ ...old, naming }))
    const unfold = (patch: Partial<PaneView>) => update($, view, old => ({ ...old, ...patch }))

    // the controls in the look's own colours: its accent, and a quiet rest
    const sliderColours = { fill: look.accent, rest: isDark ? '#34343e' : '#c9ccd4' }

    // ---- the pieces ----

    const label = (key: string, text: string) => (
      <Box key={`label-${key}`} paddingTop={1}>
        <Text dimColor size="footnote" weight="semibold">
          {text}
        </Text>
      </Box>
    )
    const note = (key: string, text: string) => (
      <Text key={`note-${key}`} dimColor size="footnote">
        {text}
      </Text>
    )

    // a slider with its name and value over the bar; where the surface draws
    // none, − and + about the value
    const slider = (d: Dial, extra: { unit?: string; centre?: boolean } = {}) =>
      Client !== undefined ? (
        <Client
          key={`slider-${d.key}`}
          module="./slider.tsx"
          props={{ value: now.knobs[d.key], low: d.low, high: d.high, step: d.step, ...sliderColours, label: d.label, ...extra }}
          width="100%"
          height={3}
        />
      ) : (
        <Box key={`steps-${d.key}`} flexDirection="row" gap={1} alignItems="center">
          <Box flexGrow={1}>
            <Text>{d.label}</Text>
          </Box>
          <Button key={`${d.key}-down`} label="−" onPress={() => void change({ [d.key]: clampTo(d, now.knobs[d.key] - d.step) })} />
          <Text>{now.knobs[d.key].toFixed(d.step >= 1 ? 0 : 2)}</Text>
          <Button key={`${d.key}-up`} label="+" onPress={() => void change({ [d.key]: clampTo(d, now.knobs[d.key] + d.step) })} />
        </Box>
      )

    // an on/off knob: its name and a switch at the right
    const toggle = (key: (typeof SWITCHES)[number], text: string) => {
      const isOn = now.knobs[key] >= 0.5
      return (
        <Box key={`toggle-${key}`} flexDirection="row" alignItems="center" justifyContent="space-between" gap={1}>
          <Text>{text}</Text>
          {Client !== undefined ? (
            <Client key={`switch-${key}`} module="./switch.tsx" props={{ on: isOn, ...sliderColours }} width={5} height={1} />
          ) : (
            <Button key={`flip-${key}`} label={isOn ? 'Вкл' : 'Выкл'} onPress={() => void change({ [key]: isOn ? 0 : 1 })} />
          )}
        </Box>
      )
    }

    // a choice of a few, as a row of cells each pressed anywhere on it (see
    // segments.tsx); where the surface draws none, buttons in one frame
    const segments = (key: string, value: string, options: [string, string][], onSelect: (v: string) => unknown) =>
      Client !== undefined ? (
        <Client
          key={`seg-${key}`}
          module="./segments.tsx"
          props={{
            options: options.map(([v, text]) => ({ value: v, label: text })),
            value,
            ground: isDark ? '#1a1a20' : '#eceef2',
            pick: isDark ? '#34343e' : '#ffffff',
            lit: isDark ? '#26262e' : '#e2e4ea',
          }}
          width="100%"
          height={2}
        />
      ) : (
        <Box key={`seg-${key}`} flexDirection="row" borderStyle="round" borderDimColor>
          {options.map(([v, text]) => (
            <Box key={`seg-${key}-${v}`} flexGrow={1} justifyContent="center">
              <Button key={`seg-${key}-${v}-btn`} plain onPress={() => void (v === value ? undefined : onSelect(v))}>
                <Text bold={v === value} dimColor={v !== value}>
                  {text}
                </Text>
              </Button>
            </Box>
          ))}
        </Box>
      )
    const field = (key: string, text: string, control: RenderChildren) => (
      <Box key={`field-${key}`} flexDirection="column" gap="xs">
        <Text>{text}</Text>
        {control}
      </Box>
    )

    // back to what the part takes when none is picked
    const ownColour = async (part: Part) => {
      await aim($, slotOfPart(part))
      return apply(old => {
        const colors: Colors = { ...old.colors }
        delete colors[part]
        return { ...old, colors }
      }, part === 'page')
    }
    // a colour typed as hex; the picker folds away once it is in
    const typeColour = async (part: Part, text: string) => {
      const hex = hexOf(text)

      if (hex === undefined) {
        $.ui.toast('Нужен цвет вида #1a2b3c или #abc.')
        return
      }
      await aim($, slotOfPart(part))
      await apply(old => ({ ...old, colors: { ...old.colors, [part]: hex } }), part === 'page')
      await unfold({ open: '' })
    }

    // A part's colour: its square and name, which fold its picker in and out,
    // and at the right its hex, or where it comes from when none is picked.
    // Unfolded, in a frame: the picker, a field for a hex and the way back.
    const colorRow = (part: PartInfo, hint?: string) => {
      const hex = paint[part.key]
      const isSet = now.colors[part.key] !== undefined
      const isOpen = shownNow.open === part.key
      const source = part.key === 'tail2' && now.colors.shark2 !== undefined ? 'Как голова' : part.source
      const head =
        Client !== undefined ? (
          <Client
            key={`colour-${part.key}`}
            module="./colour.tsx"
            props={{
              swatch: hex,
              label: part.label,
              right: isSet ? hex.toUpperCase() : source.toLowerCase(),
              reset: isSet,
              open: isOpen,
              lit: isDark ? '#1d1d24' : '#e8e9ee',
            }}
            width="100%"
            height={2}
          />
        ) : (
          <Box key={`colour-head-${part.key}`} flexDirection="row" alignItems="center" gap={1}>
            <Button
              key={`open-${part.key}`}
              plain
              onPress={() => {
                // the live colour is aimed at the part as its picker opens, so the
                // first drag shows at once
                if (!isOpen) {
                  void aim($, slotOfPart(part.key))
                }
                void unfold({ open: isOpen ? '' : part.key })
              }}
            >
              <Text backgroundColor={hex}>{'  '}</Text>
              <Text>{`  ${part.label}`}</Text>
            </Button>
            <Box flexGrow={1} />
            {isSet ? <Text tabular>{hex.toUpperCase()}</Text> : <Text dimColor>{source.toLowerCase()}</Text>}
            {isSet && <Button key={`own-${part.key}`} plain dimColor label="Сброс" onPress={() => void ownColour(part.key)} />}
          </Box>
        )
      return (
        <Box
          key={`part-${part.key}`}
          flexDirection="column"
          gap="xs"
          {...(isOpen ? { borderStyle: 'round', borderDimColor: true, paddingX: 1, paddingY: 1 } : {})}
        >
          {head}
          {hint !== undefined && !isOpen && (
            <Box key={`hint-${part.key}`} paddingLeft={4}>
              {note(`hint-${part.key}`, hint)}
            </Box>
          )}
          {isOpen && Client !== undefined && (
            <Client key={`picker-${part.key}`} module="./picker.tsx" props={{ hex }} width="100%" height={7} />
          )}
          {isOpen && (
            <Input
              key={`hex-${part.key}-${hex}`}
              label=""
              placeholder="#1a2b3c"
              submitLabel="Готово"
              value={hex}
              onSubmit={text => void typeColour(part.key, text)}
            />
          )}
          {isOpen && isSet && (
            <Box key={`back-${part.key}`} flexDirection="row">
              <Button key={`take-${part.key}`} label={`Сбросить — ${source.toLowerCase()}`} onPress={() => void ownColour(part.key)} />
            </Box>
          )}
        </Box>
      )
    }

    const column = (key: string, items: RenderChildren[]) => (
      <Box key={`column-${key}`} flexDirection="column" gap="sm">
        {items}
      </Box>
    )

    // ---- a section ----

    // the sections' knobs, unfolded under their rows
    const sharksBody = () => {
      const paired = sharks === 2 && now.knobs.pair >= 0.5
      const second = paired && shownNow.second === true
      const headPart = partOf(second ? 'shark2' : 'shark')
      const tailPart = partOf(second ? 'tail2' : 'tail')
      const from = now.knobs.tailFrom
      const to = now.knobs.tailTo
      return (
        <Box key="body-sharks" flexDirection="column" gap={1}>
          {field(
            'sharks',
            'Сколько',
            segments('sharks', String(sharks), [['0', 'Ни одной'], ['1', 'Одна'], ['2', 'Две']], v => change({ mode: Number(v) + 3 * glass })),
          )}
          {sharks === 2 &&
            field(
              'pair',
              'Окраска',
              segments('pair', String(paired ? 1 : 0), [['0', 'Одна на двоих'], ['1', 'У каждой своя']], v => change({ pair: Number(v) })),
            )}
          {paired &&
            segments('which', second ? '2' : '1', [['1', 'Первая'], ['2', 'Вторая']], v => unfold({ second: v === '2', open: '' }))}
          {column('paint', [
            <Box key="range-head" flexDirection="row" justifyContent="space-between">
              <Text>Переход головы в хвост</Text>
              <Text dimColor tabular>{`${Math.round(from * 100)}–${Math.round(to * 100)} %`}</Text>
            </Box>,
            Client !== undefined && (
              <Client
                key="range-tail"
                module="./range.tsx"
                props={{ from, to, head: paint[headPart.key], tail: paint[tailPart.key] }}
                width="100%"
                height={2}
              />
            ),
            now.colors[tailPart.key] === undefined && note('range', 'Дай хвосту свой цвет, и голова плавно перейдёт в него.'),
            colorRow(headPart),
            colorRow(tailPart),
          ])}
          {label('look', 'Вид')}
          {column('sharks-knobs', [slider(SWIM), slider(GLOW), slider(RIM), slider(SHEEN), slider(OUTLINE)])}
        </Box>
      )
    }

    const waterBody = () => {
      return (
        <Box key="body-water" flexDirection="column" gap={1}>
          {label('colours', 'Цвета')}
          {column('colours', [
            colorRow(partOf('page'), 'и подложка под чатом'),
            colorRow(partOf('glyph')),
            colorRow(partOf('light'), 'пена, вспышки и пятно света'),
          ])}
          {label('field', 'Поле')}
          {column('field', [
            field(
              'style',
              'Из чего',
              segments('style', String(now.knobs.style >= 0.5 ? 1 : 0), [['0', 'Символы'], ['1', 'Блоки']], v => change({ style: Number(v) })),
            ),
            slider(BRIGHT),
            slider(SHADE),
          ])}
          {label('water', 'Вода')}
          {column('water', [
            // the water's glass: the ripples bend the grid like a lens and
            // catch light instead of being drawn in glyphs (rides on mode)
            field(
              'glass',
              'Рябь',
              segments('glass', String(glass), [['0', 'Символами'], ['1', 'Линзой']], v => change({ mode: sharks + 3 * Number(v) })),
            ),
            slider(RIPPLE),
            slider(SPLASH),
            slider(PACE),
            slider(GLINT),
            slider(LIGHT),
          ])}
          {label('life', 'Жизнь')}
          {column('life', [toggle('bubbles', 'Пузыри'), toggle('kelp', 'Водоросли на дне')])}
        </Box>
      )
    }

    const rainBody = () => {
      const raining = now.knobs.rain >= 0.5
      return (
        <Box key="body-rain" flexDirection="column" gap={1}>
          {!raining && note('rain-off', 'Идёт слева и справа от текста, не задевая ни текст, ни акул.')}
          {raining && label('colours', 'Цвета')}
          {raining && column('colours', [colorRow(partOf('drops')), colorRow(partOf('rings'))])}
          {raining && label('streaks', 'Струи')}
          {raining && column('streaks', [slider(DENSITY, { unit: ' в с' }), slider(LEAN, { centre: true }), slider(LENGTH)])}
          {raining && label('hits', 'Когда капля падает')}
          {raining &&
            column('hits', [toggle('rainSplash', 'Всплески'), slider(RING_SIZE), slider(RING_TIME, { unit: ' с' }), slider(STIR)])}
        </Box>
      )
    }

    // ---- the first screen ----

    // the strip of sea for a look: as it stands, or as a preset or template
    // would show it; still, for the ones shown while the pointer is on a row
    const previewOf = (key: string, s: Pick<DriftSettings, 'look' | 'colors' | 'knobs'>, still: boolean) => {
      const c = paintOf(s)
      const n = s.knobs.mode % 3
      const apart = n === 2 && s.knobs.pair >= 0.5
      return Client === undefined ? undefined : (
        <Client
          key={key}
          module="./preview.tsx"
          props={{
            page: c.page,
            glyph: c.glyph,
            light: c.light,
            head: c.shark,
            tail: c.tail,
            head2: apart ? c.shark2 : c.shark,
            tail2: apart ? c.tail2 : c.tail,
            from: s.knobs.tailFrom,
            to: s.knobs.tailTo,
            sharks: n,
            blocks: s.knobs.style >= 0.5,
            still,
          }}
          width="100%"
          height={6}
        />
      )
    }
    // Every look to pick, in one grid: the templates (`t:<id>`), the ready-made
    // presets (`r:<name>`) and the person's own (`p:<name>`), each with what it
    // would show; a ready-made preset, like a template, keeps the sharks and
    // water as they are set.
    const choices: { value: string; name: string; s: Pick<DriftSettings, 'look' | 'colors' | 'knobs'> }[] = [
      ...LOOKS.map(l => ({
        value: `t:${l.id}`,
        name: l.name,
        s: { look: l.id, colors: rainColours(now.colors), knobs: { ...l.knobs, ...prefs(now.knobs) } },
      })),
      ...READY.map(r => ({
        value: `r:${r.name}`,
        name: r.name,
        s: { look: r.look, knobs: { ...r.knobs, ...prefs(now.knobs) }, colors: { ...r.colors, ...rainColours(now.colors) } },
      })),
      ...now.presets.map(p => ({ value: `p:${p.name}`, name: p.name, s: p })),
    ]
    const current = preset !== undefined ? `p:${preset.name}` : ready !== undefined ? `r:${ready.name}` : `t:${look.id}`
    // the look under the pointer shows in the strip until the pointer leaves
    const peek = choices.find(c => c.value === shownNow.peek && c.value !== current)
    const preview = previewOf('preview', peek?.s ?? now, false)

    const grid =
      Client !== undefined ? (
        <Client
          key="tiles"
          module="./tiles.tsx"
          props={{
            tiles: choices.map(c => {
              const colours = paintOf(c.s)
              return {
                id: c.value,
                name: c.name.replace(/\s*\(.*\)$/, ''),
                page: colours.page,
                ink: colours.glyph,
                light: colours.light,
                shark: colours.shark,
              }
            }),
            on: current,
            accent: look.accent,
            line: isDark ? '#3a3a44' : '#c9ccd4',
          }}
          width="100%"
          height={Math.ceil(Math.ceil(choices.length / 5) * 3.6 - 0.6)}
        />
      ) : (
        <Select
          key="look"
          label=""
          value={current}
          options={choices.map(c => ({ value: c.value, label: c.name }))}
          onSelect={v => void pick(v)}
        />
      )

    // the name field, for a new preset or a new name
    const naming =
      now.naming === 'new' ? (
        <Box key="naming" flexDirection="column" gap="xs">
          <Input key="preset-name" label="" placeholder="Название набора" submitLabel="Сохранить" value="" autoFocus onSubmit={text => void create(text)} />
          <Box flexDirection="row">
            <Button key="naming-cancel" plain dimColor label="Отмена" onPress={() => void open('')} />
          </Box>
        </Box>
      ) : undefined

    // what changed, and the way to keep it or undo it
    const changes = changed && (
      <Box key="changes" flexDirection="column" gap="xs" borderStyle="round" borderColor={look.accent} paddingX={1} paddingY={1}>
        <Text>{`Изменено: ${changesText(changesOf(now))}`}</Text>
        {naming ?? (
          <Box key="changes-actions" flexDirection="row" flexWrap="wrap" gap={1}>
            {preset !== undefined ? (
              <Button key="save" variant="primary" label={`Сохранить в «${preset.name}»`} onPress={() => void save()} />
            ) : (
              <Button key="save-new" variant="primary" label="Сохранить набором" onPress={() => void open('new')} />
            )}
            <Button key="revert" label="Отменить" onPress={() => void revert()} />
          </Box>
        )}
      </Box>
    )

    // under the own preset in use: its name to change, and the way to delete it
    const ownTools =
      preset === undefined ? undefined : now.naming === 'delete' ? (
        <Box key="own-tools" flexDirection="row" flexWrap="wrap" gap={1} paddingX={1}>
          <Button key="delete-yes" label={`Удалить «${preset.name}»`} onPress={() => void remove()} />
          <Button key="delete-no" plain dimColor label="Оставить" onPress={() => void open('')} />
        </Box>
      ) : (
        <Box key="own-tools" flexDirection="column" gap="xs" paddingX={1}>
          <Input
            key={`rename-${preset.name}`}
            label=""
            placeholder="Название набора"
            submitLabel="Переименовать"
            value={preset.name}
            onSubmit={text => void rename(text)}
          />
          <Box flexDirection="row">
            <Button key="delete" plain dimColor label="Удалить набор" onPress={() => void open('delete')} />
          </Box>
        </Box>
      )
    // where the look is in force, and the ways to move it
    const scopeBlock =
      where === 'own' ? (
        <Box key="scope" flexDirection="column" gap="xs">
          <Text>У этой сессии свой вид</Text>
          <Box flexDirection="row" flexWrap="wrap" gap={1}>
            <Button key="rejoin" label="Вернуть общий" onPress={() => void rejoin($)} />
          </Box>
          <Select
            key="spread"
            label=""
            value="here"
            options={[
              { value: 'here', label: 'Отдать этот вид…' },
              { value: 'all', label: 'Всем сессиям, и со своим тоже' },
              { value: 'free', label: 'Только где нет своего' },
            ]}
            onSelect={v => void (v === 'all' || v === 'free' ? spread($, now, v) : undefined)}
          />
        </Box>
      ) : (
        <Box key="scope" flexDirection="column" gap="xs">
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={1}>
            <Text dimColor>Вид общий для всех сессий</Text>
            <Button key="own" label="Свой для этой" onPress={() => void spread($, now, 'here')} />
          </Box>
          {others > 0 && (
            <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap={1}>
              <Text dimColor size="footnote">{`Свой вид ещё у сессий: ${others}`}</Text>
              <Button key="to-all" plain dimColor label="Сделать общим везде" onPress={() => void spread($, now, 'all')} />
            </Box>
          )}
        </Box>
      )

    // A section's row: its name and what it holds now, the whole of it one
    // place to press that unfolds the section's knobs under it, and folds them
    // away again; the rain's row with its switch (see row.tsx). Where the
    // surface draws none, buttons.
    const k = now.knobs
    const nav = (to: Section, title: string, summary: string, body: () => RenderChildren, switchOn = -1) => {
      const isOpen = section === to
      const flip = () => void unfold({ section: isOpen ? '' : to, open: '' })
      const tag = to === 'rain' ? 'бета' : ''
      const row =
        Client !== undefined ? (
          <Client
            key={`section-${to}`}
            module="./row.tsx"
            props={{ title, note: tag, summary, open: isOpen, on: switchOn, ...sliderColours, lit: isDark ? '#1d1d24' : '#e8e9ee' }}
            width="100%"
            height={2}
          />
        ) : (
          <Box key={`nav-row-${to}`} flexDirection="row" alignItems="center" gap={1}>
            <Box flexDirection="column" flexGrow={1}>
              <Button key={`go-${to}`} plain label={tag === '' ? title : `${title} · ${tag}`} onPress={flip} />
              <Button key={`go-${to}-summary`} plain dimColor label={summary} onPress={flip} />
            </Box>
            {switchOn >= 0 && (
              <Button key={`flip-${to}`} label={switchOn >= 0.5 ? 'Вкл' : 'Выкл'} onPress={() => void change({ rain: switchOn >= 0.5 ? 0 : 1 })} />
            )}
            <Button key={`go-${to}-chevron`} plain dimColor label={isOpen ? '⌃' : '⌄'} onPress={flip} />
          </Box>
        )
      return (
        <Box key={`nav-${to}`} flexDirection="column" gap={1}>
          {row}
          {isOpen && (
            <Box key={`nav-body-${to}`} flexDirection="column" paddingLeft={1} paddingBottom={1}>
              {body()}
            </Box>
          )}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Text size="title" weight="semibold">
          Drift
        </Text>
        {preview}
        {changes}
        {label('look', 'Вид')}
        {grid}
        {ownTools}
        {!changed && (naming ?? (
          <Box key="new-preset" flexDirection="row">
            <Button key="new" plain label="Новый набор из текущего" onPress={() => void open('new')} />
          </Box>
        ))}
        {scopeBlock}
        <Box key="sections" flexDirection="column" gap={1} paddingTop={1}>
          {nav(
            'water',
            'Вода и поле',
            [`рябь ${k.ripple.toFixed(1)}${glass ? ' линзой' : ''}`, k.style >= 0.5 ? 'блоки' : 'символы', ...(k.bubbles >= 0.5 ? ['пузыри'] : []), ...(k.kelp >= 0.5 ? ['водоросли'] : [])].join(' · '),
            waterBody,
          )}
          {nav(
            'sharks',
            'Акулы',
            sharks === 0 ? 'нет' : [sharks === 1 ? 'одна' : 'две', `скорость ${k.swim.toFixed(1)}`].join(' · '),
            sharksBody,
          )}
          {nav('rain', 'Дождь', k.rain >= 0.5 ? `густота ${Math.round(k.rainDensity)} · ${k.rainSplash >= 0.5 ? 'со всплесками' : 'без всплесков'}` : 'выключен', rainBody, k.rain >= 0.5 ? 1 : 0)}
        </Box>
      </Box>
    )
  })
}
