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

// unset: what the label says while the part keeps its template's colour, and
// what its button says to go back to that
type PartInfo = { key: Part; label: string; unset: string; reset: string }
const PARTS: PartInfo[] = [
  { key: 'page', label: 'Фон', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'glyph', label: 'Символы', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'light', label: 'Свет', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'shark', label: 'Цвет', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'tail', label: 'Хвост', unset: 'как голова', reset: 'Без перехода' },
  { key: 'shark2', label: 'Цвет', unset: 'как у первой', reset: 'Как у первой' },
  { key: 'tail2', label: 'Хвост', unset: 'как у первой', reset: 'Как у первой' },
  { key: 'drops', label: 'Капли', unset: 'как свет', reset: 'Как свет' },
  { key: 'rings', label: 'Кольца', unset: 'как капли', reset: 'Как капли' },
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
    return [(k.rainDensity - 4) / 56, (k.rainLean + 1) / 2, k.rainLength / 6]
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
const RIM = dial('rim', 'Светлый край', 0, 2, 0.1)
const SHEEN = dial('sheen', 'Переливы', 0, 1, 0.1)
const BRIGHT = dial('bright', 'Яркость', 0.5, 1.5, 0.05)
const SHADE = dial('shade', 'Под текстом', 0, 1, 0.1)
const OUTLINE = dial('outline', 'Контур', 0, 2, 0.1)
const RIPPLE = dial('ripple', 'Рябь курсора', 0, 2, 0.1)
const SPLASH = dial('splash', 'Всплеск клика', 0, 2, 0.1)
const PACE = dial('pace', 'Смена символов', 0, 3, 0.25)
const GLINT = dial('glint', 'Радужный блик', 0, 1, 0.05)
const LIGHT = dial('light', 'Сила света', 0, 2, 0.1)
const DENSITY = dial('rainDensity', 'Густота', 4, 60, 1)
const LEAN = dial('rainLean', 'Наклон', -1, 1, 0.1)
const LENGTH = dial('rainLength', 'Длина струй', 0, 6, 1)
const RING_SIZE = dial('ringSize', 'Размер колец', 0, 120, 2)
const RING_TIME = dial('ringTime', 'Жизнь колец', 0.15, 0.8, 0.05)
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

// the pane's tabs, the first shown until another is picked
const TABS = [
  { id: 'colors', label: 'Цвета' },
  { id: 'sharks', label: 'Акулы' },
  { id: 'water', label: 'Вода' },
  { id: 'rain', label: 'Дождь' },
  { id: 'glyphs', label: 'Символы' },
] as const

// how wide the column of names beside the controls is
const LABEL_COLUMNS = 13
// how wide a slider is, in columns, and a colour picker
const COLUMNS = 22
const PICKER_COLUMNS = 28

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
  tone: ((k.rain >= 0.5 ? (k.rainSplash >= 0.5 ? 2 : 1) : 0) * 11 + tenths(k.shade * 10, 10)) * 16 + slot,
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
  } else if (key === 'rainDensity' || key === 'rainLean' || key === 'rainLength') {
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
    // the reason it is not drawn, or nothing
    $.ui.status(set.isDrawn ? undefined : set.reason)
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
    await $.ui.open({ id: PANE, title: 'ASCII drift' })
    return { text: 'Настройки темы открыты.' }
  })

  // a slider moved or a colour was picked: drawn at once, kept once let go
  on('ui.message', async ($, e, next) => {
    const data = e.data as { value?: unknown; isDone?: unknown; hex?: unknown; from?: unknown; to?: unknown } | null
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

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const { Box, Text, Button, Select, Input } = els
    // the desktop app draws sliders and colour pickers; elsewhere buttons alone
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

    // a change kept at once, and the theme redone when the look's colours moved
    // big: a whole change of the look, which draws the atlas anew
    const apply = async (fn: (old: DriftSettings) => DriftSettings, retheme = false, big = false) => {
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
    const change = async (patch: Partial<Knobs>) => {
      for (const key of Object.keys(patch) as (keyof Knobs)[]) {
        await aimKnob($, key)
      }
      return apply(old => ({ ...old, knobs: { ...old.knobs, ...patch } }))
    }

    // the picker holds templates as `t:<id>`, ready-made presets as `r:<name>`
    // and the person's own as `p:<name>`
    const pick = (value: string) => {
      const name = value.slice(2)

      if (value.startsWith('p:')) {
        const p = now.presets.find(p => p.name === name)

        if (p !== undefined) {
          return apply(
            old => ({ ...old, look: p.look, knobs: p.knobs, colors: p.colors, preset: p.name, ready: '', naming: '' }),
            true,
            true,
          )
        }
        return
      }
      if (value.startsWith('r:')) {
        const r = READY.find(p => p.name === name)

        if (r !== undefined) {
          // like a template, it keeps the sharks and water as they are set
          return apply(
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
      return apply(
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
        presets: old.presets.map(p =>
          p.name === old.preset ? { ...p, look: old.look, knobs: old.knobs, colors: old.colors } : p,
        ),
      }))
    const name = async (text: string) => {
      const typed = text.trim().slice(0, 40)

      if (typed === '') {
        return
      }
      if (now.naming === 'rename') {
        await apply(old => ({
          ...old,
          presets: old.presets
            .filter(p => p.name !== typed || p.name === old.preset)
            .map(p => (p.name === old.preset ? { ...p, name: typed } : p)),
          preset: typed,
          naming: '',
        }))
        return
      }
      // a new preset; one of the same name gives way to it
      await apply(old => ({
        ...old,
        presets: [
          ...old.presets.filter(p => p.name !== typed),
          { name: typed, look: old.look, knobs: old.knobs, colors: old.colors },
        ],
        preset: typed,
        ready: '',
        naming: '',
      }))
      $.ui.toast(`Сохранено как «${typed}».`)
    }
    const remove = () =>
      apply(old => ({ ...old, presets: old.presets.filter(p => p.name !== old.preset), preset: '', naming: '' }))
    const open = (naming: DriftSettings['naming']) => apply(old => ({ ...old, naming }))

    // the sliders in the look's own colours: its accent up to the knob
    const sliderColours =
      look.mode === 'dark'
        ? { fill: look.accent, rest: '#34343e', knob: '#f2f2f5' }
        : { fill: look.accent, rest: '#c9ccd4', knob: '#1d2230' }

    const field = (key: string, label: string, control: RenderChildren) => (
      <Box key={`field-${key}`} flexDirection="row" alignItems="center" gap={1}>
        <Box width={LABEL_COLUMNS} flexShrink={0}>
          <Text dimColor>{label}</Text>
        </Box>
        {control}
      </Box>
    )
    // a slider beside its name; where the surface draws none, − and + about
    // the value
    const slider = (d: Dial) =>
      field(
        `dial-${d.key}`,
        d.label,
        Client !== undefined ? (
          <Client
            key={`slider-${d.key}`}
            module="./slider.tsx"
            props={{ value: now.knobs[d.key], low: d.low, high: d.high, step: d.step, ...sliderColours }}
            width={COLUMNS}
            height={2}
          />
        ) : (
          <Box key={`steps-${d.key}`} flexDirection="row" gap={1} alignItems="center">
            <Button
              key={`${d.key}-down`}
              label="−"
              onPress={() => change({ [d.key]: clampTo(d, now.knobs[d.key] - d.step) })}
            />
            <Text>{now.knobs[d.key].toFixed(d.step >= 1 ? 0 : 2)}</Text>
            <Button
              key={`${d.key}-up`}
              label="+"
              onPress={() => change({ [d.key]: clampTo(d, now.knobs[d.key] + d.step) })}
            />
          </Box>
        ),
      )
    // a fold of the rarer knobs, drawn quiet
    const more = (key: string, isOpen: boolean, onPress: () => void) => (
      <Button key={key} plain dimColor label={isOpen ? 'Скрыть ▴' : 'Ещё настройки ▾'} onPress={onPress} />
    )

    // back to the template's colour for one part
    const ownColour = async (part: Part) => {
      await aim($, slotOfPart(part))
      return apply(old => {
        const colors: Colors = { ...old.colors }
        delete colors[part]
        return { ...old, colors }
      }, part === 'page')
    }
    // a colour typed as hex
    const typeColour = async (part: Part, text: string) => {
      const hex = hexOf(text)

      if (hex === undefined) {
        $.ui.toast('Нужен цвет вида #1a2b3c или #abc.')
        return
      }
      await aim($, slotOfPart(part))
      return apply(old => ({ ...old, colors: { ...old.colors, [part]: hex } }), part === 'page')
    }
    const unfold = (patch: Partial<PaneView>) => update($, view, old => ({ ...old, ...patch }))

    // A part's colour: a button that folds its picker in and out, a square of
    // the colour and its hex, and the way back to the template's; unfolded, the
    // picker and a field to type a hex into.
    const colorRow = (part: PartInfo) => {
      const hex = paint[part.key]
      const isSet = now.colors[part.key] !== undefined
      const isOpen = shownNow.open === part.key
      return (
        <Box key={`part-${part.key}`} flexDirection="column" gap={1}>
          {field(
            `colour-${part.key}`,
            part.label,
            <Box key={`colour-row-${part.key}`} flexDirection="row" gap={1} alignItems="center">
              <Button
                key={`open-${part.key}`}
                plain
                onPress={() => {
                  // the live colour is aimed at the part as its picker opens, so
                  // the first drag shows at once
                  if (!isOpen) {
                    void aim($, slotOfPart(part.key))
                  }
                  void unfold({ open: isOpen ? '' : part.key })
                }}
              >
                <Text backgroundColor={hex}>{'    '}</Text> <Text>{hex}</Text>
                {isSet ? '' : <Text dimColor>{` · ${part.unset}`}</Text>}
              </Button>
              {isSet && (
                <Button key={`own-${part.key}`} plain dimColor label={`↺ ${part.reset.toLowerCase()}`} onPress={() => void ownColour(part.key)} />
              )}
            </Box>,
          )}
          {isOpen && Client !== undefined && (
            <Client
              key={`picker-${part.key}`}
              module="./picker.tsx"
              props={{ hex, ring: look.mode === 'dark' ? '#ffffff' : '#000000' }}
              width={PICKER_COLUMNS}
              height={7}
            />
          )}
          {isOpen &&
            field(
              `hex-${part.key}`,
              'Hex',
              <Input
                key={`hex-${part.key}-${hex}`}
                label=""
                placeholder="#1a2b3c"
                submitLabel="применить"
                value={hex}
                onSubmit={text => void typeColour(part.key, text)}
              />,
            )}
        </Box>
      )
    }

    // where the sharks shade from head to tail, drawn in their colours
    // the second shark coloured apart: two of them, and the switch on
    const paired = sharks === 2 && now.knobs.pair >= 0.5
    const tailRange =
      now.colors.tail === undefined && !(paired && now.colors.tail2 !== undefined) ? undefined : (
        field(
          'tail-range',
          'Переход',
          Client !== undefined ? (
            <Client
              key="range-tail"
              module="./range.tsx"
              props={{
                from: now.knobs.tailFrom,
                to: now.knobs.tailTo,
                head: paint.shark,
                tail: paint.tail,
                knob: sliderColours.knob,
              }}
              width={COLUMNS}
              height={2}
            />
          ) : (
            <Text dimColor>{`${now.knobs.tailFrom.toFixed(2)} – ${now.knobs.tailTo.toFixed(2)}`}</Text>
          ),
        )
      )

    // the rain's kind, from its lean and its streaks' length
    const rainKind =
      now.knobs.rainLength < 0.5
        ? 'drops'
        : Math.abs(now.knobs.rainLean - 1) < 0.05
          ? 'right'
          : Math.abs(now.knobs.rainLean + 1) < 0.05
            ? 'left'
            : Math.abs(now.knobs.rainLean) < 0.05
              ? 'straight'
              : 'own'
    const pickRainKind = (kind: string) => {
      const length = now.knobs.rainLength < 0.5 ? 3 : now.knobs.rainLength
      return kind === 'drops'
        ? change({ rainLength: 0 })
        : kind === 'right'
          ? change({ rainLean: 1, rainLength: length })
          : kind === 'left'
            ? change({ rainLean: -1, rainLength: length })
            : kind === 'straight'
              ? change({ rainLean: 0, rainLength: length })
              : undefined
    }

    const section = (title: string) => (
      <Text key={`h-${title}`} bold>
        {title}
      </Text>
    )
    // A group of settings, as a settings app lists them: a quiet title above
    // a rounded frame, and under it, as quiet, a line on what the group does.
    const group = (key: string, title: string | undefined, children: RenderChildren, hint?: string) => (
      <Box key={`group-${key}`} flexDirection="column" gap="xs">
        {title !== undefined && (
          <Box key={`group-title-${key}`} paddingX={1}>
            <Text dimColor size="footnote">
              {title.toUpperCase()}
            </Text>
          </Box>
        )}
        <Box key={`group-card-${key}`} flexDirection="column" gap="sm" borderStyle="round" borderDimColor paddingX="md" paddingY="sm">
          {children}
        </Box>
        {hint !== undefined && (
          <Box key={`group-hint-${key}`} paddingX={1}>
            <Text dimColor size="footnote">
              {hint}
            </Text>
          </Box>
        )}
      </Box>
    )
    const groups = (...items: RenderChildren[]) => (
      <Box key={`groups-${tab}`} flexDirection="column" gap={2}>
        {items}
      </Box>
    )
    // a choice of a few, beside its name
    const choice = (
      key: string,
      label: string,
      value: string,
      options: [string, string][],
      onSelect: (v: string) => unknown,
    ) =>
      field(
        `sel-${key}`,
        label,
        <Select key={key} value={value} options={options.map(([value, label]) => ({ value, label }))} onSelect={v => void onSelect(v)} />,
      )
    const tab = TABS.some(t => t.id === shownNow.tab) ? (shownNow.tab as string) : TABS[0]!.id

    // what the look stands on, whether it has changed, and what can be done
    const ready = READY.find(p => p.name === now.ready)
    const status =
      preset !== undefined
        ? `Пресет «${preset.name}»`
        : ready !== undefined
          ? `Готовый пресет «${ready.name}»`
          : `Шаблон «${look.name}»`
    const naming =
      now.naming === 'new' || now.naming === 'rename' ? (
        <Box key="naming" flexDirection="column" gap={1}>
          <Input
            key="preset-name"
            label={now.naming === 'rename' ? 'Новое название: ' : 'Название: '}
            placeholder="и Enter"
            submitLabel={now.naming === 'rename' ? 'переименовать' : 'сохранить'}
            value={now.naming === 'rename' ? now.preset : ''}
            autoFocus
            onSubmit={text => void name(text)}
          />
          <Button key="naming-cancel" label="Отмена" onPress={() => void open('')} />
        </Box>
      ) : undefined

    const actions =
      now.naming === 'delete' ? (
        <Box key="actions" flexDirection="row" flexWrap="wrap" gap={1}>
          <Button key="delete-yes" label={`Удалить «${now.preset}»`} onPress={() => void remove()} />
          <Button key="delete-no" label="Не удалять" onPress={() => void open('')} />
        </Box>
      ) : (
        <Box key="actions" flexDirection="row" flexWrap="wrap" gap={1}>
          {changed && preset !== undefined && (
            <Button key="save" variant="primary" label="Сохранить" onPress={() => void save()} />
          )}
          <Button
            key="save-new"
            variant={changed && preset === undefined ? 'primary' : undefined}
            label={changed || preset === undefined ? 'Сохранить как новый' : 'Копия'}
            onPress={() => void open('new')}
          />
          {changed && <Button key="revert" label="Отменить изменения" onPress={() => void revert()} />}
          {!changed && preset !== undefined && (
            <Button key="rename" label="Переименовать" onPress={() => void open('rename')} />
          )}
          {!changed && preset !== undefined && (
            <Button key="delete" label="Удалить" onPress={() => void open('delete')} />
          )}
        </Box>
      )

    return (
      <Box flexDirection="column" gap={1}>
        {group(
          'look',
          undefined,
          <Box key="look-box" flexDirection="column" gap={1}>
            {field('look', 'Тема', <Select
              key="look"
              label=""
              value={preset !== undefined ? `p:${preset.name}` : ready !== undefined ? `r:${ready.name}` : `t:${look.id}`}
              options={[
                ...LOOKS.map(l => ({ value: `t:${l.id}`, label: l.name })),
                ...READY.map(p => ({ value: `r:${p.name}`, label: `Готовый: ${p.name}` })),
                ...now.presets.map(p => ({ value: `p:${p.name}`, label: `Мой: ${p.name}` })),
              ]}
              onSelect={value => void pick(value)}
            />)}
            <Text dimColor>{changed ? `${status}, изменена, не сохранено` : status}</Text>
            {naming ?? actions}
            <Text key="scope-now" dimColor>
              {where === 'own' ? 'В этой сессии своя тема.' : 'Общая тема. Правки останутся только в этой сессии.'}
              {others > 0 ? ` Своя ещё в ${others}.` : ''}
            </Text>
            <Box key="scope" flexDirection="row" flexWrap="wrap" gap={1}>
              {(where === 'own' || others > 0) && (
                <Button key="to-all" plain dimColor label="Во всех сессиях" onPress={() => void spread($, now, 'all')} />
              )}
              {where === 'own' && (
                <Button key="to-free" plain dimColor label="Где нет своей" onPress={() => void spread($, now, 'free')} />
              )}
              {where === 'own' && <Button key="rejoin" plain dimColor label="Вернуть общую" onPress={() => void rejoin($)} />}
            </Box>

          </Box>,
        )}

        <Box key="tabs" flexDirection="row" flexWrap="wrap" gap="xs">
          {TABS.map(t => (
            <Button
              key={`tab-${t.id}`}
              label={t.label}
              variant={t.id === tab ? 'primary' : undefined}
              dimColor={t.id !== tab}
              onPress={() => void unfold({ tab: t.id })}
            />
          ))}
        </Box>

        {tab === 'colors' &&
          groups(
            group(
              'colours',
              undefined,
              <Box key="colours-box" flexDirection="column" gap={1}>
                {colorRow(partOf('page'))}
                {colorRow(partOf('glyph'))}
                {colorRow(partOf('light'))}
              </Box>,
              'Нажми на цвет, чтобы открыть палитру.',
            ),
            group(
              'light',
              'Свет',
              <Box key="light-box" flexDirection="column" gap={1}>
                {slider(LIGHT)}
                {slider(GLINT)}
              </Box>,
            ),
          )}

        {tab === 'sharks' &&
          groups(
            group(
              'sharks',
              undefined,
              <Box key="sharks-box" flexDirection="column" gap={1}>
                {choice('sharks', 'Сколько', String(sharks), [['0', 'нет'], ['1', 'одна'], ['2', 'две']], v =>
                  change({ mode: Number(v) + 3 * glass }),
                )}
                {slider(SWIM)}
                {sharks === 2 &&
                  choice('pair', 'Цвета', String(now.knobs.pair >= 0.5 ? 1 : 0), [['0', 'одни на двоих'], ['1', 'у каждой свои']], v =>
                    change({ pair: Number(v) }),
                  )}
              </Box>,
            ),
            group(
              'paint',
              paired ? 'Первая акула' : 'Окраска',
              <Box key="paint-box" flexDirection="column" gap={1}>
                {colorRow(partOf('shark'))}
                {colorRow(partOf('tail'))}
                {!paired && tailRange}
              </Box>,
              now.colors.tail === undefined ? 'Задай хвосту свой цвет, и акула плавно перейдёт в него от головы.' : undefined,
            ),
            paired &&
              group(
                'paint2',
                'Вторая акула',
                <Box key="paint2-box" flexDirection="column" gap={1}>
                  {colorRow(partOf('shark2'))}
                  {colorRow(partOf('tail2'))}
                  {tailRange}
                </Box>,
                tailRange !== undefined ? 'Переход от головы к хвосту общий для обеих.' : undefined,
              ),
            group(
              'shark-more',
              undefined,
              <Box key="shark-more-box" flexDirection="column" gap={1}>
                {more('shark-more', shownNow.sharkMore, () => void unfold({ sharkMore: !shownNow.sharkMore }))}
                {shownNow.sharkMore && slider(GLOW)}
                {shownNow.sharkMore && slider(RIM)}
                {shownNow.sharkMore && slider(SHEEN)}
                {shownNow.sharkMore && slider(OUTLINE)}
              </Box>,
            ),
          )}

        {tab === 'water' &&
          groups(
            group(
              'water',
              undefined,
              <Box key="water-box" flexDirection="column" gap={1}>
                {choice('glass', 'Вид', String(glass), [['0', 'символами'], ['1', 'как стекло']], v =>
                  change({ mode: sharks + 3 * Number(v) }),
                )}
                {slider(RIPPLE)}
                {slider(SPLASH)}
              </Box>,
            ),
            group(
              'life',
              'Жизнь в воде · бета',
              <Box key="life-box" flexDirection="column" gap={1}>
                {choice('bubbles', 'Пузырьки', String(now.knobs.bubbles >= 0.5 ? 1 : 0), [['0', 'нет'], ['1', 'поднимаются']], v =>
                  change({ bubbles: Number(v) }),
                )}
                {choice('kelp', 'Водоросли', String(now.knobs.kelp >= 0.5 ? 1 : 0), [['0', 'нет'], ['1', 'качаются на дне']], v =>
                  change({ kelp: Number(v) }),
                )}
              </Box>,
              'Пузырьки и водоросли обходят акул стороной.',
            ),
          )}

        {tab === 'rain' &&
          groups(
            group(
              'rain',
              undefined,
              <Box key="rain-box" flexDirection="column" gap={1}>
                {choice('rain', 'Дождь', String(now.knobs.rain >= 0.5 ? 1 : 0), [['0', 'нет'], ['1', 'идёт']], v =>
                  change({ rain: Number(v) }),
                )}
                {now.knobs.rain >= 0.5 &&
                  choice(
                    'rain-kind',
                    'Вид',
                    rainKind,
                    [
                      ['right', 'косой /'],
                      ['straight', 'прямой |'],
                      ['left', 'косой \\'],
                      ['drops', 'только капли'],
                      ...(rainKind === 'own' ? [['own', 'свой наклон'] as [string, string]] : []),
                    ],
                    v => pickRainKind(v),
                  )}
                {now.knobs.rain >= 0.5 && slider(DENSITY)}
                {now.knobs.rain >= 0.5 && colorRow(partOf('drops'))}
              </Box>,
              'Бета. Идёт слева и справа от текста, не попадая ни на текст, ни на акул.',
            ),
            now.knobs.rain >= 0.5 &&
              group(
                'rain-hits',
                'Когда капля падает',
                <Box key="rain-hits-box" flexDirection="column" gap={1}>
                  {choice('rain-splash', 'Брызги', String(now.knobs.rainSplash >= 0.5 ? 1 : 0), [['1', 'есть'], ['0', 'нет']], v =>
                    change({ rainSplash: Number(v) }),
                  )}
                  {slider(RING_SIZE)}
                  {slider(RING_TIME)}
                  {colorRow(partOf('rings'))}
                </Box>,
                'Размер колец 0 — без колец.',
              ),
            now.knobs.rain >= 0.5 &&
              group(
                'rain-more',
                undefined,
                <Box key="rain-more-box" flexDirection="column" gap={1}>
                  {more('rain-more', shownNow.rainMore === true, () => void unfold({ rainMore: shownNow.rainMore !== true }))}
                  {shownNow.rainMore === true && slider(LEAN)}
                  {shownNow.rainMore === true && slider(LENGTH)}
                  {shownNow.rainMore === true && slider(STIR)}
                </Box>,
                shownNow.rainMore === true ? 'Длина струй 0 — только капли. Волны от капель расходятся по всей воде, как от клика.' : undefined,
              ),
          )}

        {tab === 'glyphs' &&
          groups(
            group(
              'glyphs',
              undefined,
              <Box key="glyphs-box" flexDirection="column" gap={1}>
                {choice('style', 'Вид', String(now.knobs.style >= 0.5 ? 1 : 0), [['0', 'символы'], ['1', 'блоки']], v =>
                  change({ style: Number(v) }),
                )}
                {slider(BRIGHT)}
                {slider(SHADE)}
                {slider(PACE)}
              </Box>,
              'Под текстом — насколько поле притихает под колонкой чата.',
            ),
          )}
      </Box>
    )
  })
}
