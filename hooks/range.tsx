// The sharks' shading from head to tail: a bar drawn in the colours a shark
// takes along its length, head at the left, and two knobs, where the shading
// starts and where it ends. Press near a knob and drag it; each new pair is
// posted to the hooks module, and once more, marked done, when let go.
import type { ClientModule } from 'claude-code'

// from, to: where the shading starts and ends, 0 the head, 1 the tail tip.
// head, tail: the two colours. knob: the knobs' colour.
export type RangeProps = { from: number; to: number; head: string; tail: string; knob: string }
type Dragged = { from: number; to: number; was: string; upAt: number }
const SETTLE_MS = 1500

// the least gap between the knobs, and the step they snap to
const GAP = 0.05
const STEP = 0.01
const BAR = 0.45
const PIECES = 3
const KNOB_LIFT = 0.14

let held: '' | 'from' | 'to' = ''
let sent = ''

const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) || 0)
const mixed = (a: string, b: string, t: number) => {
  const pa = rgbOf(a)
  const pb = rgbOf(b)
  return `#${pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')}`
}
// a ring that stands out from the colour under it: the pane's knob colour,
// or, on a bar as light as that, a dark one
const lumOf = (hex: string) => {
  const [r = 0, g = 0, b = 0] = rgbOf(hex)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}
const ringOn = (under: string, knob: string) =>
  Math.abs(lumOf(under) - lumOf(knob)) > 0.35 ? knob : lumOf(under) > 0.5 ? '#1d2230' : '#f2f2f5'
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / Math.max(b - a, 0.0001)))
  return t * t * (3 - 2 * t)
}

const Range: ClientModule<RangeProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 24
  const rows = surface.rows > 0 ? surface.rows : 2
  const width = Math.max(columns - 1, 6)
  const key = `${props.from}|${props.to}`
  const dragged = surface.state
  const fresh =
    dragged !== undefined && (dragged.upAt === 0 || (Date.now() - dragged.upAt < SETTLE_MS && dragged.was === key))
  const now = fresh ? dragged : props

  surface.onPointer(event => {
    const x = Math.min(1, Math.max(0, ((event.fine?.x ?? event.x + 0.5) - 0.5) / width))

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
  const count = width * PIECES
  const piece = width / count

  return (
    <Box position="relative" width={columns} height={rows}>
      {Array.from({ length: count }, (_, k) => (
        <Box
          position="absolute"
          left={0.5 + k * piece}
          top={mid - BAR / 2}
          width={piece + 0.02}
          height={BAR}
          backgroundColor={mixed(props.head, props.tail, smooth(now.from, now.to, (k + 0.5) / count))}
        />
      ))}
      {/* each knob: a dot of the colour the bar has there, in a ring that
          stands out from the pane; one glyph size, so both sit on one middle.
          A plain light dot was lost on a light bar. */}
      {[now.from, now.to].flatMap(v => [
        <Box
          position="absolute"
          left={0.5 + v * width - 1}
          top={mid - 0.8 - KNOB_LIFT}
          width={2}
          height={1.6}
          justifyContent="center"
          alignItems="center"
        >
          <Text color={mixed(props.head, props.tail, smooth(now.from, now.to, v))} size="title">
            ●
          </Text>
        </Box>,
        <Box
          position="absolute"
          left={0.5 + v * width - 1}
          top={mid - 0.8 - KNOB_LIFT}
          width={2}
          height={1.6}
          justifyContent="center"
          alignItems="center"
        >
          <Text color={ringOn(mixed(props.head, props.tail, smooth(now.from, now.to, v)), props.knob)} size="title">
            ○
          </Text>
        </Box>,
      ])}
    </Box>
  )
}

export default Range
