// A colour picker: a field of saturation (left to right) and brightness (top
// to bottom) at the hue in use, a strip of every hue under it, and beside them
// a square of the colour picked with its hex. Press in the field or on the
// strip and drag; each new colour is posted to the hooks module as #rrggbb,
// and once more, marked done, when the button comes up.
import type { ClientModule } from 'claude-code'

// hex: the colour in use. ring: the strip's knob ring, one that stands out on
// the pane.
export type PickerProps = { hex: string; ring: string }
// h, s, v: where the knobs were dragged, each 0 to 1; from: the props' hex
// then, so a change from elsewhere (hex typed, the template's colour) wins;
// upAt: when it was let go, 0 while held (see slider.tsx)
type Dragged = { h: number; s: number; v: number; from: string; upAt: number }
const SETTLE_MS = 1500

// the field's size in rows, the strip's middle and thickness, and the
// columns kept at the right for the square and its hex
const FIELD_ROWS = 5
const STRIP_MID = 6.1
const STRIP = 0.45
const SIDE = 9
// pieces of colour per column and per row the field is drawn in: a drawn
// tree may serialize to 100000 characters at most, and each piece is a Box
const PER_COL = 1
const PER_ROW = 3
const PER_COL_STRIP = 2
// a position rounded, so the tree stays short
const r2 = (v: number) => Math.round(v * 100) / 100
// how far a "●" glyph is raised to sit on its line's middle
const KNOB_LIFT = 0.14

const hex2 = (v: number) =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, '0')

// hue, saturation and value (each 0 to 1) to #rrggbb, and back
const hexOf = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h * 6) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return `#${hex2(f(5))}${hex2(f(3))}${hex2(f(1))}`
}
const hsvOf = (hex: string) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  const [r, g, b] = m === null ? [0, 0, 0] : [m[1], m[2], m[3]].map(x => parseInt(x ?? '0', 16) / 255)
  const R = r ?? 0
  const G = g ?? 0
  const B = b ?? 0
  const v = Math.max(R, G, B)
  const c = v - Math.min(R, G, B)
  const h =
    c === 0 ? 0 : v === R ? ((G - B) / c + 6) % 6 : v === G ? (B - R) / c + 2 : (R - G) / c + 4
  return { h: h / 6, s: v === 0 ? 0 : c / v, v }
}
const lumOf = (hex: string) => {
  const { r, g, b } = { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) }
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

// whether the field or the strip is held, kept here, as a move may come before
// the state; and the last colour sent
let held: '' | 'field' | 'strip' = ''
let sent = ''

const Picker: ClientModule<PickerProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 28
  const rows = surface.rows > 0 ? surface.rows : 7
  const width = Math.max(columns - SIDE, 8)

  // a drag shows at once; the hooks module's answer, or a change from
  // elsewhere, wins once it is let go
  const dragged = surface.state
  const own = hsvOf(props.hex)
  const showDragged =
    dragged !== undefined &&
    (dragged.upAt === 0 ||
      hexOf(dragged.h, dragged.s, dragged.v) === props.hex ||
      (Date.now() - dragged.upAt < SETTLE_MS && dragged.from === props.hex))
  const now = showDragged ? dragged : own

  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5
    const y = event.fine?.y ?? event.y + 0.5

    if (event.type === 'down') {
      held = x > width + 0.5 ? '' : y < FIELD_ROWS + 0.3 ? 'field' : 'strip'
      sent = ''
    }
    // a held pointer never crosses in, so an `enter` means a lost `up`
    if (event.type === 'enter') {
      held = ''
    }
    if (held === '' || (event.type !== 'down' && event.type !== 'move' && event.type !== 'up')) {
      return
    }
    const across = Math.min(1, Math.max(0, (x - 0.5) / width))
    const next =
      held === 'field'
        ? { h: now.h, s: across, v: 1 - Math.min(1, Math.max(0, y / FIELD_ROWS)) }
        : { h: Math.min(across, 0.999), s: now.s, v: now.v }
    const hex = hexOf(next.h, next.s, next.v)
    const isUp = event.type === 'up'
    surface.setState({ ...next, from: props.hex, upAt: isUp ? Date.now() : 0 })

    if (isUp) {
      held = ''
      surface.post({ hex, isDone: true })
      return
    }
    if (hex !== sent) {
      sent = hex
      surface.post({ hex, isDone: false })
    }
  })

  const hex = hexOf(now.h, now.s, now.v)
  const cols = width * PER_COL
  const cellW = width / cols
  const cellH = 1 / PER_ROW
  const field = []

  for (let j = 0; j < FIELD_ROWS * PER_ROW; j++) {
    for (let i = 0; i < cols; i++) {
      field.push(
        <Box
          position="absolute"
          left={r2(0.5 + i * cellW)}
          top={r2(j * cellH)}
          width={r2(cellW + 0.02)}
          height={r2(cellH + 0.02)}
          backgroundColor={hexOf(now.h, (i + 0.5) / cols, 1 - (j + 0.5) / (FIELD_ROWS * PER_ROW))}
        />,
      )
    }
  }
  const pieces = width * PER_COL_STRIP
  const pieceW = width / pieces
  const dotX = 0.5 + now.s * width
  const dotY = (1 - now.v) * FIELD_ROWS
  // kept inside the strip, so the knob never hangs off its ends
  const hueX = Math.min(width, Math.max(1, 0.5 + now.h * width))
  const ringOnField = lumOf(hex) > 0.55 ? '#000000' : '#ffffff'

  return (
    <Box position="relative" width={columns} height={rows}>
      {field}
      {Array.from({ length: pieces }, (_, k) => (
        <Box
          position="absolute"
          left={r2(0.5 + k * pieceW)}
          top={STRIP_MID - STRIP / 2}
          width={r2(pieceW + 0.02)}
          height={STRIP}
          backgroundColor={hexOf((k + 0.5) / pieces, 1, 1)}
        />
      ))}
      <Box position="absolute" left={dotX - 1} top={dotY - 0.5 - KNOB_LIFT} width={2} height={1} justifyContent="center" alignItems="center">
        <Text color={ringOnField}>○</Text>
      </Box>
      {/* the knob: a dot of the hue in a ring, both one glyph size, so they
          sit on one middle (a smaller dot in a bigger one sat low) */}
      <Box position="absolute" left={hueX - 1} top={STRIP_MID - 0.8 - KNOB_LIFT} width={2} height={1.6} justifyContent="center" alignItems="center">
        <Text color={hexOf(now.h, 1, 1)} size="title">
          ●
        </Text>
      </Box>
      <Box position="absolute" left={hueX - 1} top={STRIP_MID - 0.8 - KNOB_LIFT} width={2} height={1.6} justifyContent="center" alignItems="center">
        <Text color={props.ring} size="title">
          ○
        </Text>
      </Box>
      <Box position="absolute" left={width + 1.5} top={0} width={SIDE - 2} height={3.2} backgroundColor={hex} />
      <Box position="absolute" left={width + 1.5} top={3.6} width={SIDE - 1.5} height={1}>
        <Text>{hex}</Text>
      </Box>
    </Box>
  )
}

export default Picker
