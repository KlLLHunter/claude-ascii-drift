export type SceneMarkup = string

// The settings pane's knobs. register.tsx packs them into the shader's
// `values` (form, tone and the rest), as drift.ts reads them.
export type Knobs = {
  mode: number
  ripple: number
  splash: number
  pace: number
  shade: number
  bright: number
  glint: number
  palette: number
  swim: number
  light: number
  outline: number
  sheen: number
  sharkLight: number
  // 0 the cells draw glyphs, 1 solid blocks
  style: number
  // 0 or 1: the small fish, the rising bubbles, the kelp on the floor
  fish: number
  bubbles: number
  kelp: number
}

// The parts a colour is picked for: the page, the field's glyphs, the sharks
// and the light (foam, flash, the pool on the page).
export type Part = 'page' | 'glyph' | 'shark' | 'tail' | 'light'

// Colours picked by hand: 1 to 28 a hue round the wheel, 29 grey, at the
// part's own saturation and lightness; a part left out takes its template's.
export type Colors = Partial<Record<Part, number>>

// A look saved under a name: its template, its knobs and its colours.
export type Preset = {
  name: string
  look: string
  knobs: Knobs
  colors: Colors
}

// What the settings pane keeps: the template the look stands on, the knobs and
// colours as last set, the saved presets and the one in use ('' for the
// template itself), the ready-made preset in use ('' for none), whether the
// extra knobs are shown, and what the name field is open for, if anything.
export type DriftSettings = {
  look: string
  knobs: Knobs
  colors: Colors
  presets: Preset[]
  preset: string
  ready: string
  advanced: boolean
  naming: '' | 'new' | 'rename' | 'delete'
}

// Where this session's look comes from: the shared one, which every session
// without its own shows, or its own.
export type Scope = 'shared' | 'own'

declare module 'claude-code' {
  interface PluginState {
    'ascii-drift': { scene: SceneMarkup; settings: DriftSettings; scope: Scope }
  }
}
