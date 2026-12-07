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
  // where along a shark (0 the head, 1 the tail tip) its colour starts to
  // shade into the tail's, and where it has, when a tail colour is picked
  tailFrom: number
  tailTo: number
  // how bright the sharks are drawn, 1 as first drawn, and the lit rim
  // along their edge, 1 as first drawn
  glow: number
  rim: number
  // 1 when the second shark has colours of its own (shark2, tail2), 0 when it
  // takes the first one's
  pair: number
  // rain either side of the chat: 0 none, 1 rain (versions 0.9.0 and 0.9.1
  // kept 1 to 3, how thick it was)
  rain: number
  // drops a second (4 to 60); columns the streaks lean a row up (-1 to 1);
  // their length in rows (0 to 6, 0 for no streaks); 1 when a drop splashes
  rainDensity: number
  rainLean: number
  rainLength: number
  rainSplash: number
  // the ring a drop sends out: how far it spreads, in points (0 to 120, 0 for
  // none), and for how many seconds (0.15 to 0.8); and how much a drop stirs
  // the water itself (0 to 1)
  ringSize: number
  ringTime: number
  rainStir: number
  // 0 the cells draw glyphs, 1 solid blocks
  style: number
  // 0 or 1: the rising bubbles, the kelp on the floor
  bubbles: number
  kelp: number
}

// The parts a colour is picked for: the page, the field's glyphs, the sharks
// and the light (foam, flash, the pool on the page).
// shark2 and tail2: the second shark's, when the sharks are coloured apart
// drops and rings: the rain's streaks, and its splashes and rings
export type Part = 'page' | 'glyph' | 'shark' | 'tail' | 'light' | 'shark2' | 'tail2' | 'drops' | 'rings'

// Colours picked by hand, as #rrggbb; a part left out takes its template's
// (the tail: no shading, the sharks' colour to the tip). Versions before 0.7.1
// kept a hue number here instead (see register.tsx's colorsOf).
export type Colors = Partial<Record<Part, string>>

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

// What the settings pane has unfolded in this session: the part whose colour
// picker is open ('' for none), the sharks' extra knobs and the rain's, and
// the tab shown (both kept for older versions' panes); the section open in
// place of the first screen ('' or none for the first screen, see
// register.tsx's SECTIONS), and whether the second shark's colours are shown
// when the sharks are coloured apart; the look whose tile the pointer is on
// (`t:`, `r:` or `p:` and its id), shown in the preview ('' or none for the
// look as it stands).
export type PaneView = {
  open: Part | ''
  sharkMore: boolean
  rainMore?: boolean
  tab?: string
  section?: string
  second?: boolean
  peek?: string
}

declare module 'claude-code' {
  interface PluginState {
    'ascii-drift': {
      scene: SceneMarkup
      settings: DriftSettings
      scope: Scope
      view: PaneView
      // what the atlas was last drawn from, and the entry the live colour is for
      frozen: DriftSettings | null
      slot: number
    }
  }
}
