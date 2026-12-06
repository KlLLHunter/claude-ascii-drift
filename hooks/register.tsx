import { atom, read, update } from 'claude-code'
import type { CoreEngineInterface, Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { ATLAS } from './atlas'
import type { Knobs, DriftSettings, Preset, Part, Colors, Scope } from '../types'

// The templates: the app's colours, the shader's palette (a row of drift.ts's
// PALETTES, for how it lights and inks), the colours of each part and the
// knobs each starts from.
type Look = {
  id: string
  name: string
  mode: 'dark' | 'light'
  accent: string
  anchors: Record<string, string>
  colors: Record<Exclude<Part, 'tail'>, string>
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
  sharkLight: 0,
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

// Ready-made presets: a template with its knobs and colours turned. They are
// picked like a template and keep the sharks and water as set; a change to one
// is saved as a new preset of the person's own. Colour numbers as in Colors:
// 1 to 28 round the wheel from red (5 gold, 11 green, 15 cyan, 17 sky,
// 20 indigo, 22 violet, 26 pink), 29 grey; the page has 8 (1 red, 5 cyan,
// 6 blue, 7 violet, 8 pink) and 9 grey.
const readyOf = (name: string, look: string, knobs: Partial<Knobs>, colors: Colors): Preset => ({
  name,
  look,
  knobs: { ...lookOf(look).knobs, ...knobs },
  colors,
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

// ---- colours ----

// unset: what the label says while the part keeps its template's colour, and
// what its button says to go back to that
type PartInfo = { key: Part; label: string; unset: string; reset: string }
const PARTS: PartInfo[] = [
  { key: 'page', label: 'Фон', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'glyph', label: 'Символы', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'light', label: 'Свет', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'shark', label: 'Цвет', unset: 'как в шаблоне', reset: 'Как в шаблоне' },
  { key: 'tail', label: 'Переход к хвосту', unset: 'нет', reset: 'Без перехода' },
]
const partOf = (key: Part) => PARTS.find(p => p.key === key)!

// The colours a part can take besides its template's: hue i of 28 round the
// wheel (1 to 28) or grey (29), at the part's saturation and lightness below.
// drift.ts's `tint` makes the same colour from the same numbers.
const HUES = 28
const GREY = 29
// the page has fewer: its colours are so dark that only a few hues tell apart
const PAGE_HUES = 8
const huesOf = (part: Part) => (part === 'page' ? PAGE_HUES : HUES)

// how saturated and how light each part's colours are, by the template's mode
const STRIP: Record<'dark' | 'light', Record<Part, [number, number]>> = {
  dark: { page: [0.35, 0.06], glyph: [0.3, 0.45], shark: [0.55, 0.7], tail: [0.8, 0.6], light: [0.85, 0.83] },
  light: { page: [0.3, 0.93], glyph: [0.3, 0.32], shark: [0.45, 0.24], tail: [0.6, 0.3], light: [0.55, 0.26] },
}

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

// colour i of a part, as drift.ts draws it; at lightness l when given
const colourOf = (mode: 'dark' | 'light', part: Part, i: number, l?: number) => {
  const [sat, light] = STRIP[mode][part]
  const hues = huesOf(part)
  return i > hues ? hsl(0, 0, l ?? light) : hsl((i - 1) / hues, sat, l ?? light)
}

// The page's colours are too close to the pane's own to see, so the picker
// shows them lifted toward the middle; the hue is what tells them apart.
const SHOWN_PAGE = { dark: 0.3, light: 0.72 }
const shownOf = (mode: 'dark' | 'light', part: Part, i: number) =>
  colourOf(mode, part, i, part === 'page' ? SHOWN_PAGE[mode] : undefined)

const colorsOf = (v: unknown): Colors => {
  const kept = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const out: Colors = {}

  for (const { key } of PARTS) {
    const c = kept[key]

    if (typeof c === 'number' && Number.isInteger(c) && c >= 1 && c <= huesOf(key) + 1) {
      out[key] = c
    }
  }
  return out
}

// each part's colour as drawn: picked, or the template's
const paintOf = (s: DriftSettings): Record<Part, string> => {
  const look = lookOf(s.look)
  const out: Record<Part, string> = { ...look.colors, tail: look.colors.shark }

  for (const { key } of PARTS) {
    const i = s.colors[key]

    if (i !== undefined) {
      out[key] = colourOf(look.mode, key, i)
    }
  }
  return out
}

// Each part's colour exactly as the shader draws it: as paintOf, with a picked
// shark colour at its lightness knob and the tail at that lightness up to 0.6.
const drawnOf = (s: DriftSettings): Record<Part, string> => {
  const look = lookOf(s.look)
  const out = paintOf(s)
  const lift = s.knobs.sharkLight
  const shark = s.colors.shark
  const tail = s.colors.tail

  if (shark !== undefined) {
    out.shark = colourOf(look.mode, 'shark', shark, lift >= 0.05 ? lift : undefined)
  }
  out.tail = tail === undefined ? out.shark : colourOf(look.mode, 'tail', tail, shark !== undefined && lift >= 0.05 ? Math.min(lift, 0.6) : undefined)
  return out
}

// The shader reads each part's colour from a swatch: a cell of the atlas
// painted over in that colour, at row SWATCH_ROW and its mirror (see
// tools/gen_atlas.py), from column SWATCH_COL on, in SWATCHES' order. drift.ts
// reads the same cells and keeps the field's glyphs off them.
const SWATCH_COL = 92
const SWATCH_ROW = 21
const SWATCHES: Part[] = ['page', 'glyph', 'shark', 'tail', 'light']
const swatchesOf = (colours: string[]) =>
  colours
    .flatMap((fill, i) =>
      [SWATCH_ROW, 59 - SWATCH_ROW].map(
        r => `<rect x="${((SWATCH_COL + i) * 16.2).toFixed(1)}" y="${r * 30}" width="16.2" height="30" fill="${fill}"/>`,
      ),
    )
    .join('')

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
const SHARK_LIGHT = dial('sharkLight', 'Светлота', 0.1, 1, 0.1)
const SHEEN = dial('sheen', 'Переливы', 0, 1, 0.1)
const BRIGHT = dial('bright', 'Яркость', 0.5, 1.5, 0.05)
const SHADE = dial('shade', 'Приглушение под текстом', 0, 1, 0.1)
const OUTLINE = dial('outline', 'Тёмный контур вокруг', 0, 2, 0.1)
const RIPPLE = dial('ripple', 'Рябь от курсора', 0, 2, 0.1)
const SPLASH = dial('splash', 'Всплеск от клика', 0, 2, 0.1)
const PACE = dial('pace', 'Скорость смены символов', 0, 3, 0.25)
const GLINT = dial('glint', 'Радужный блик', 0, 1, 0.05)
const LIGHT = dial('light', 'Сила света', 0, 2, 0.1)
const DIALS = [SWIM, SHARK_LIGHT, SHEEN, OUTLINE, BRIGHT, SHADE, RIPPLE, SPLASH, PACE, GLINT, LIGHT]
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

// how wide a slider or a colour picker is, in columns
const COLUMNS = 24

// The knobs and colours as drift.ts's `values` takes them: a shader takes 8
// numbers, so most hold two (see drift.ts).
const tenths = (v: number, top: number) => Math.min(top, Math.max(0, Math.round(v)))
const packed = (k: Knobs, c: Colors) => ({
  form: (k.mode * 10 + (c.page ?? 0)) * 13 + tenths(k.pace * 4, 12),
  tone: (k.palette * 11 + tenths(k.shade * 10, 10)) * 11 + tenths(k.sheen * 10, 10),
  // the on/off switches ride on the top of waves and shape (see drift.ts)
  waves: (k.bubbles >= 0.5 ? 441 : 0) + tenths(k.ripple * 10, 20) * 21 + tenths(k.splash * 10, 20),
  lamp: tenths(k.light * 10, 20) * 21 + tenths(k.glint * 20, 20),
  shape: (k.kelp >= 0.5 ? 441 : 0) + tenths((k.bright - 0.5) * 20, 20) * 21 + tenths(k.outline * 10, 20),
  // the lightness only counts for a picked colour
  body:
    (k.style >= 0.5 ? 286 : 0) +
    (c.shark === undefined ? 0 : tenths(k.sharkLight * 10, 10)) * 26 +
    tenths(k.swim * 10, 25),
  tintA: (c.glyph ?? 0) * 32 + (c.light ?? 0),
  tintB: (c.shark ?? 0) * 32 + (c.tail ?? 0),
})

const knobsOf = (look: Look, v: unknown): Knobs => {
  const kept = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  const out = { ...look.knobs }

  for (const key of KEYS) {
    const n = kept[key]

    if (typeof n === 'number' && Number.isFinite(n)) {
      out[key] = n
    }
  }
  return out
}

// presets kept by any version: whole ones, with every knob
const presetsOf = (v: unknown): Preset[] =>
  (Array.isArray(v) ? v : []).flatMap(p =>
    typeof p?.name === 'string' && typeof p?.look === 'string'
      ? [{ name: p.name, look: lookOf(p.look).id, knobs: knobsOf(lookOf(p.look), p.knobs), colors: colorsOf(p.colors) }]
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
  const colors = colorsOf(kept.colors)
  // a picked shark colour kept before its lightness was a knob starts at the
  // template's own lightness, not at black
  if (colors.shark !== undefined && knobs.sharkLight < 0.05) {
    knobs.sharkLight = Math.round(STRIP[look.mode].shark[1] * 10) / 10
  }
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
const edit = ($: Parameters<typeof update>[0], fn: (old: DriftSettings) => DriftSettings) =>
  update($, settings, raw => fn(whole(raw)))

// The knobs that are a way of seeing the sea rather than part of a look: how
// many sharks, glyphs or blocks, and which small life rises or sways.
// A template or a ready-made preset keeps them as they are set.
const prefs = (k: Knobs): Pick<Knobs, 'mode' | 'style' | 'bubbles' | 'kelp'> => ({
  mode: k.mode,
  style: k.style,
  bubbles: k.bubbles,
  kelp: k.kelp,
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
    return { look: ready.look, knobs: { ...ready.knobs, ...prefs(s.knobs) }, colors: ready.colors }
  }
  const look = lookOf(s.look)
  return { look: look.id, knobs: { ...look.knobs, ...prefs(s.knobs) }, colors: {} }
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

// The settings as kept across sessions, all but the open name field. The
// presets and the extra knobs' fold are always shared. A look changed here
// stays here: the first change in a session showing the shared look gives it
// its own, so trying looks in one session leaves the others as they are; the
// shared look moves only when it is sent out (see spread).
const keep = async ($: Api, s: DriftSettings) => {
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
  await update($, settings, () => now)
  await $.theme.set(themeOf(now))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // this session's own look, or the shared one as last set from any session
    const id = await $.session.id()
    const { now, where } = await settingsFor($, id)
    await update($, settings, () => now)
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
      // the open name field and the extra knobs' fold stay as this pane has them
      const moved = await update($, settings, old => ({
        ...fresh,
        advanced: whole(old).advanced,
        naming: whole(old).naming,
      }))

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
    // the atlas's glyphs in the page colour (see tools/gen_atlas.py), so it
    // shows as the bare page while the shader loads
    const page = paintOf(now).page
    const drawn = drawnOf(now)
    const source = (await read($, scene))
      .split('#010203')
      .join(page)
      .split('#040506')
      .join(shadeOff(page))
      .replace('</svg>', `${swatchesOf(SWATCHES.map(part => drawn[part]))}</svg>`)

    // The Svg is a still field of glyphs; the shader animates it on the GPU.
    return (
      <Shader module="./drift.ts" values={packed(now.knobs, now.colors)}>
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
    const data = e.data as { value?: unknown; isDone?: unknown; index?: unknown } | null
    const part = PARTS.find(p => `color-${p.key}` === e.element)

    if (part !== undefined && typeof data?.index === 'number') {
      const index = data.index
      const now = await edit($, old => {
        const colors: Colors = { ...old.colors }

        if (Number.isInteger(index) && index >= 1 && index <= huesOf(part.key) + 1) {
          colors[part.key] = index
        } else {
          delete colors[part.key]
        }
        // a first picked shark colour starts at the template's own lightness
        const sharkLight =
          part.key === 'shark' && old.knobs.sharkLight < 0.05
            ? Math.round(STRIP[lookOf(old.look).mode].shark[1] * 10) / 10
            : old.knobs.sharkLight
        return { ...old, colors, knobs: { ...old.knobs, sharkLight } }
      })
      // kept, and the glass under the chat tinted, once the line is let go
      if (data.isDone !== false) {
        await keep($, now)

        if (part.key === 'page') {
          await $.theme.set(themeOf(now))
        }
      }
      return next(e)
    }
    const d = DIALS.find(d => `slider-${d.key}` === e.element)

    if (d === undefined || typeof data?.value !== 'number') {
      return next(e)
    }
    const value = clampTo(d, data.value)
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
    const id = await $.session.id()
    // how many other sessions keep a look of their own
    const others = Object.keys(ownsOf(await $.store.get('own'))).filter(k => k !== id).length
    const look = lookOf(now.look)
    const sharks = now.knobs.mode % 3
    const glass = now.knobs.mode >= 3 ? 1 : 0
    const changed = isChanged(now)
    const preset = now.presets.find(p => p.name === now.preset)

    // a change kept at once, and the theme redone when the look's colours moved
    const apply = async (fn: (old: DriftSettings) => DriftSettings, retheme = false) => {
      const next = await edit($, fn)
      await keep($, next)

      if (retheme) {
        await $.theme.set(themeOf(next))
      }
      return next
    }
    const change = (patch: Partial<Knobs>) => apply(old => ({ ...old, knobs: { ...old.knobs, ...patch } }))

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
              colors: r.colors,
              preset: '',
              ready: r.name,
              naming: '',
            }),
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
          colors: {},
          preset: '',
          ready: '',
          naming: '',
        }),
        true,
      )
    }
    // back to what the settings stand on
    const revert = () =>
      apply(old => {
        const source = sourceOf(old)
        return { ...old, look: source.look, knobs: source.knobs, colors: source.colors, naming: '' }
      }, true)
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

    const slider = (d: Dial) => (
      <Box key={`dial-${d.key}`} flexDirection="column">
        <Text>{d.label}</Text>
        <Box flexDirection="row" gap={1}>
          <Button
            key={`${d.key}-down`}
            label="−"
            onPress={() => change({ [d.key]: clampTo(d, now.knobs[d.key] - d.step) })}
          />
          {Client !== undefined ? (
            <Client
              key={`slider-${d.key}`}
              module="./slider.tsx"
              props={{ value: now.knobs[d.key], low: d.low, high: d.high, step: d.step, ...sliderColours }}
              width={COLUMNS}
              height={2}
            />
          ) : (
            <Text>{now.knobs[d.key].toFixed(2)}</Text>
          )}
          <Button
            key={`${d.key}-up`}
            label="+"
            onPress={() => change({ [d.key]: clampTo(d, now.knobs[d.key] + d.step) })}
          />
        </Box>
      </Box>
    )

    // back to the template's colour for one part
    const ownColour = (part: Part) =>
      apply(old => {
        const colors: Colors = { ...old.colors }
        delete colors[part]
        return { ...old, colors }
      }, part === 'page')

    const colorRow = (part: PartInfo) => (
      <Box key={`part-${part.key}`} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text>
            {part.label}
            {now.colors[part.key] === undefined && <Text dimColor> {part.unset}</Text>}
          </Text>
          {now.colors[part.key] !== undefined && (
            <Button key={`own-${part.key}`} label={part.reset} onPress={() => void ownColour(part.key)} />
          )}
        </Box>
        {Client !== undefined && (
          <Client
            key={`color-${part.key}`}
            module="./hues.tsx"
            props={{
              chosen: now.colors[part.key] ?? 0,
              line: Array.from({ length: huesOf(part.key) + 1 }, (_, k) => shownOf(look.mode, part.key, k + 1)),
              mark: look.mode === 'dark' ? '#ffffff' : '#000000',
            }}
            width={COLUMNS}
            height={2}
          />
        )}
      </Box>
    )

    const section = (title: string) => (
      <Text key={`h-${title}`} bold>
        {title}
      </Text>
    )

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
            <Button key="save" label="Сохранить" onPress={() => void save()} />
          )}
          <Button
            key="save-new"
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
        {section('Вид')}
        <Select
          key="look"
          label=""
          value={preset !== undefined ? `p:${preset.name}` : ready !== undefined ? `r:${ready.name}` : `t:${look.id}`}
          options={[
            ...LOOKS.map(l => ({ value: `t:${l.id}`, label: l.name })),
            ...READY.map(p => ({ value: `r:${p.name}`, label: `Готовый: ${p.name}` })),
            ...now.presets.map(p => ({ value: `p:${p.name}`, label: `Мой: ${p.name}` })),
          ]}
          onSelect={value => void pick(value)}
        />
        <Text dimColor>{changed ? `${status}, изменён, не сохранено` : status}</Text>
        {naming ?? actions}

        {section('Где показывать')}
        <Text key="scope-now" dimColor>
          {where === 'own' ? 'Своя тема этой сессии' : 'Общая тема; правки здесь останутся только в этой сессии'}
          {others > 0 ? `; своя тема ещё в ${others}` : ''}
        </Text>
        <Box key="scope" flexDirection="row" flexWrap="wrap" gap={1}>
          {(where === 'own' || others > 0) && (
            <Button key="to-all" label="Во всех сессиях" onPress={() => void spread($, now, 'all')} />
          )}
          {where === 'own' && (
            <Button key="to-free" label="Где нет своей" onPress={() => void spread($, now, 'free')} />
          )}
          {where === 'own' && <Button key="rejoin" label="Вернуть общую" onPress={() => void rejoin($)} />}
        </Box>

        {section('Цвета')}
        {colorRow(partOf('page'))}
        {colorRow(partOf('glyph'))}
        {colorRow(partOf('light'))}

        {section('Акулы')}
        <Select
          key="sharks"
          label="Сколько: "
          value={String(sharks)}
          options={[
            { value: '0', label: 'нет' },
            { value: '1', label: 'одна' },
            { value: '2', label: 'две' },
          ]}
          onSelect={v => void change({ mode: Number(v) + 3 * glass })}
        />
        {slider(SWIM)}
        {colorRow(partOf('shark'))}
        {now.colors.shark !== undefined && slider(SHARK_LIGHT)}
        {colorRow(partOf('tail'))}
        {slider(SHEEN)}
        {slider(OUTLINE)}

        {section('Подводная жизнь (бета)')}
        <Select
          key="bubbles"
          label="Пузырьки: "
          value={String(now.knobs.bubbles >= 0.5 ? 1 : 0)}
          options={[
            { value: '0', label: 'нет' },
            { value: '1', label: 'поднимаются' },
          ]}
          onSelect={v => void change({ bubbles: Number(v) })}
        />
        <Select
          key="kelp"
          label="Водоросли: "
          value={String(now.knobs.kelp >= 0.5 ? 1 : 0)}
          options={[
            { value: '0', label: 'нет' },
            { value: '1', label: 'качаются на дне' },
          ]}
          onSelect={v => void change({ kelp: Number(v) })}
        />

        {section('Символы')}
        <Select
          key="style"
          label="Вид: "
          value={String(now.knobs.style >= 0.5 ? 1 : 0)}
          options={[
            { value: '0', label: 'символы' },
            { value: '1', label: 'блоки' },
          ]}
          onSelect={v => void change({ style: Number(v) })}
        />
        {slider(BRIGHT)}
        {slider(SHADE)}

        <Button
          key="advanced"
          label={now.advanced ? 'Дополнительно ▾' : 'Дополнительно ▸'}
          onPress={() => void apply(old => ({ ...old, advanced: !old.advanced }))}
        />
        {now.advanced && (
          <Box key="advanced-box" flexDirection="column" gap={1}>
            <Select
              key="glass"
              label="Вода: "
              value={String(glass)}
              options={[
                { value: '0', label: 'символами' },
                { value: '1', label: 'как стекло' },
              ]}
              onSelect={v => void change({ mode: sharks + 3 * Number(v) })}
            />
            {slider(RIPPLE)}
            {slider(SPLASH)}
            {slider(PACE)}
            {slider(GLINT)}
            {slider(LIGHT)}
          </Box>
        )}
      </Box>
    )
  })
}
