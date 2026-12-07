// The sharks' shading from head to tail: a bar drawn in the colours a shark
// takes along its length, head at the left, and two knobs, where the shading
// starts and where it ends. Press near a knob and drag it; each new pair is
// posted to the hooks module, and once more, marked done, when let go.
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


// from, to: where the shading starts and ends, 0 the head, 1 the tail tip.
// head, tail: the two colours.
export type RangeProps = { from: number; to: number; head: string; tail: string }
type Dragged = { from: number; to: number; was: string; upAt: number }
const SETTLE_MS = 1500

// the least gap between the knobs, and the step they snap to
const GAP = 0.05
const STEP = 0.01
const BAR = 0.36
const TRACK_PIECES = 96

let held: '' | 'from' | 'to' = ''
let sent = ''

const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) || 0)
const mixed = (a: string, b: string, t: number) => {
  const pa = rgbOf(a)
  const pb = rgbOf(b)
  return `#${pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')}`
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / Math.max(b - a, 0.0001)))
  return t * t * (3 - 2 * t)
}

const Range: ClientModule<RangeProps, Dragged> = (props, surface) => {
  const { Box } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const rows = surface.rows > 0 ? surface.rows : 2
  const width = Math.max(1, columns - 2 * TRACK_INSET)
  const key = `${props.from}|${props.to}`
  const dragged = surface.state
  const fresh =
    dragged !== undefined && (dragged.upAt === 0 || (Date.now() - dragged.upAt < SETTLE_MS && dragged.was === key))
  const now = fresh ? dragged : props

  surface.onPointer(event => {
    const x = Math.min(1, Math.max(0, ((event.fine?.x ?? event.x + 0.5) - TRACK_INSET) / width))

    if (event.type === 'down') {
      held = Math.abs(x - now.from) <= Math.abs(x - now.to) && x <= now.to ? 'from' : 'to'
      sent = ''
    }
    if (event.type === 'enter') {
      held = ''
    }
    if (held === '' || (event.type !== 'down' && event.type !== 'move' && event.type !== 'up')) {
      return
    }
    const at = Math.round(x / STEP) * STEP
    const from = held === 'from' ? Math.min(at, now.to - GAP) : now.from
    const to = held === 'to' ? Math.max(at, now.from + GAP) : now.to
    const pair = { from: Math.round(Math.max(0, from) * 100) / 100, to: Math.round(Math.min(1, to) * 100) / 100 }
    const isUp = event.type === 'up'
    surface.setState({ ...pair, was: key, upAt: isUp ? Date.now() : 0 })

    if (isUp) {
      held = ''
      surface.post({ ...pair, isDone: true })
      return
    }
    const text = `${pair.from}|${pair.to}`

    if (text !== sent) {
      sent = text
      surface.post({ ...pair, isDone: false })
    }
  })

  const mid = rows / 2
  const piece = width / TRACK_PIECES

  return (
    <Box position="relative" width={columns} height={rows}>
      {Array.from({ length: TRACK_PIECES }, (_, k) => (
        <Box
          position="absolute"
          left={roundCell(TRACK_INSET + k * piece)}
          top={roundCell(mid - BAR / 2)}
          width={roundCell(roundCell((k + 1) * piece) - roundCell(k * piece))}
          height={BAR}
          backgroundColor={mixed(props.head, props.tail, smooth(now.from, now.to, (k + 0.5) / TRACK_PIECES))}
        />
      ))}
      {thumb(Box, TRACK_INSET + now.from * width, mid, props.head)}
      {thumb(Box, TRACK_INSET + now.to * width, mid, props.tail)}
    </Box>
  )
}

export default Range
