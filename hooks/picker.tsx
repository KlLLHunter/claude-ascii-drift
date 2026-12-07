// Drag across the saturation/value field or the hue strip to choose a colour.
import type { ClientElements, ClientModule } from 'claude-code'

// the shared thumb, kept in each surface module so none imports another
const roundCell = (n: number) => Math.round(n * 100) / 100
// how many columns wide a row is tall, so that a disc comes out round
const ASPECT = 2.5
const TRACK_INSET = 1

// Radii are in columns. A row is about two and a half columns tall on the drawing surface.
function thumb(Box: ClientElements['Box'], cx: number, cy: number, colour: string) {
  const disc = (radius: number, strips: number, backgroundColor: string) =>
    Array.from({ length: strips }, (_, i) => {
      const pitch = 2 * radius / strips
      const dy = (i + 0.5) * pitch - radius
      const dx = Math.sqrt(radius * radius - dy * dy)
      const left = roundCell(cx - dx)
      const top = roundCell(cy + (i * pitch - radius) / ASPECT)
      return (
        <Box
          position="absolute"
          left={left}
          top={top}
          width={roundCell(roundCell(cx + dx) - left)}
          height={roundCell(roundCell(cy + ((i + 1) * pitch - radius) / ASPECT) - top)}
          backgroundColor={backgroundColor}
        />
      )
    })

  return [...disc(0.75, 15, '#222830'), ...disc(0.55, 11, '#f4f5f6'), ...disc(0.35, 7, colour)]
}


export type PickerProps = { hex: string }
// h, s, v: where the knobs were dragged, each 0 to 1; from: the props' hex
// then, so a change from elsewhere (hex typed, the template's colour) wins;
// upAt: when it was let go, 0 while held (see slider.tsx)
type Dragged = { h: number; s: number; v: number; from: string; upAt: number }
const SETTLE_MS = 1500

// Fixed tile counts bound the serialized tree independently of the available width.
const FIELD_COLS = 28
const FIELD_ROWS = 14
const HUE_PIECES = 48
const FIELD_TOP = 0.5
const STRIP_HEIGHT = 0.3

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
// whether the field or the strip is held, kept here, as a move may come before
// the state; and the last colour sent
let held: '' | 'field' | 'strip' = ''
let sent = ''

const Picker: ClientModule<PickerProps, Dragged> = (props, surface) => {
  const { Box } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const rows = surface.rows > 0 ? surface.rows : 6
  const width = Math.max(1, columns - 2 * TRACK_INSET)
  const fieldHeight = rows - 2
  const stripMid = rows - 0.5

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
      held = y <= FIELD_TOP + fieldHeight + 0.38 ? 'field' : y >= stripMid - 0.5 ? 'strip' : ''
      sent = ''
    }
    // a held pointer never crosses in, so an `enter` means a lost `up`
    if (event.type === 'enter') {
      held = ''
    }
    if (held === '' || (event.type !== 'down' && event.type !== 'move' && event.type !== 'up')) {
      return
    }
    const across = Math.min(1, Math.max(0, (x - TRACK_INSET) / width))
    const next =
      held === 'field'
        ? { h: now.h, s: across, v: 1 - Math.min(1, Math.max(0, (y - FIELD_TOP) / fieldHeight)) }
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

  const cellW = width / FIELD_COLS
  const cellH = fieldHeight / FIELD_ROWS
  const field = []

  for (let j = 0; j < FIELD_ROWS; j++) {
    const top = roundCell(FIELD_TOP + j * cellH)
    for (let i = 0; i < FIELD_COLS; i++) {
      const left = roundCell(TRACK_INSET + i * cellW)
      field.push(
        <Box
          position="absolute"
          left={left}
          top={top}
          width={roundCell(roundCell(TRACK_INSET + (i + 1) * cellW) - left)}
          height={roundCell(roundCell(FIELD_TOP + (j + 1) * cellH) - top)}
          backgroundColor={hexOf(now.h, i / (FIELD_COLS - 1), 1 - j / (FIELD_ROWS - 1))}
        />,
      )
    }
  }

  return (
    <Box position="relative" width={columns} height={rows}>
      {field}
      {Array.from({ length: HUE_PIECES }, (_, i) => {
        const left = roundCell(TRACK_INSET + i * width / HUE_PIECES)
        return (
          <Box
            position="absolute"
            left={left}
            top={roundCell(stripMid - STRIP_HEIGHT / 2)}
            width={roundCell(roundCell(TRACK_INSET + (i + 1) * width / HUE_PIECES) - left)}
            height={STRIP_HEIGHT}
            backgroundColor={hexOf(i / (HUE_PIECES - 1), 1, 1)}
          />
        )
      })}
      {thumb(Box, TRACK_INSET + now.s * width, FIELD_TOP + (1 - now.v) * fieldHeight, hexOf(now.h, now.s, now.v))}
      {thumb(Box, TRACK_INSET + now.h * width, stripMid, hexOf(now.h, 1, 1))}
    </Box>
  )
}

export default Picker
