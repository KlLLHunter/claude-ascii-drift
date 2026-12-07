// A slider: a thin round-ended bar, filled up to a round white knob, and the
// value at the right.
// The whole region takes the pointer: press anywhere and drag. The knob and the
// number follow the pointer here, on the drawing thread; each new step is
// posted to the hooks module, and letting go posts it once more, marked done.
import type { ClientElements, ClientModule } from 'claude-code'

// the knob and bar are drawn here, so no surface module imports another
const roundCell = (n: number) => Math.round(n * 100) / 100
// how many columns wide a row is tall, so that a disc comes out round
const ASPECT = 2.5
const TRACK_INSET = 1.4

// Radii are in columns. A row is about two and a half columns tall on the drawing surface.
function disc(Box: ClientElements['Box'], cx: number, cy: number, radius: number, strips: number, colour: string) {
  return Array.from({ length: strips }, (_, i) => {
    const pitch = (2 * radius) / strips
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
        backgroundColor={colour}
      />
    )
  })
}

// a round white knob in a thin ring of the bar's rest colour
const thumb = (Box: ClientElements['Box'], cx: number, cy: number, ring: string) => [
  ...disc(Box, cx, cy, KNOB + 0.12, 19, ring),
  ...disc(Box, cx, cy, KNOB, 17, '#f4f5f6'),
]

// the bar with round ends: rest the whole way, fill from `from` to `to`
function bar(Box: ClientElements['Box'], left: number, right: number, from: number, to: number, mid: number, fill: string, rest: string) {
  const r = (BAR * ASPECT) / 2
  const edge = (x: number, colour: string) => disc(Box, x, mid, r, 5, colour)
  const strip = (x0: number, x1: number, colour: string) => (
    <Box position="absolute" left={roundCell(x0)} top={roundCell(mid - BAR / 2)} width={roundCell(Math.max(0, x1 - x0))} height={BAR} backgroundColor={colour} />
  )
  return [
    ...edge(left, from <= left + 0.01 ? fill : rest),
    ...edge(right, to >= right - 0.01 ? fill : rest),
    strip(left, right, rest),
    strip(from, to, fill),
  ]
}

// step: the value snaps to whole steps from low while it is dragged. fill,
// rest: the colours of the bar before and after the thumb.
// label: drawn over the bar at the left, the value over it at the right (the
// region then wants three rows); unit: after the value; centre: the bar fills
// from 0 to the thumb, for a knob that runs either side of 0.
export type SliderProps = {
  value: number
  low: number
  high: number
  step: number
  fill: string
  rest: string
  label?: string
  unit?: string
  centre?: boolean
}
// value: where the slider was dragged to; from: the props' value then, so a
// change from elsewhere (a button, a template) wins over it
// upAt: when it was let go, 0 while held; a let-go drag shows only until the
// hooks module's answer comes, or it would come back whenever the value
// returns to `from` later, as a preset is picked
type Dragged = { value: number; from: number; upAt: number }
const SETTLE_MS = 1500

// columns kept at the right for the number
const LABEL = 5
const BAR = 0.28
const KNOB = 1.2

// Whether a slider is held, kept here and not only in the instance's state: a
// move can arrive before the state set on `down` is, and without its button.
let pressed = false
let sent: number | undefined

const Slider: ClientModule<SliderProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const span = props.high - props.low
  const columns = surface.columns > 0 ? surface.columns : 23
  const rows = surface.rows > 0 ? surface.rows : 2
  // a labelled slider has the whole width for its bar
  const width = Math.max(1, columns - (props.label !== undefined ? 0 : LABEL) - 2 * TRACK_INSET)

  surface.onPointer(event => {
    if (event.type === 'down') {
      pressed = true
      sent = undefined
    }
    // a held pointer never crosses in, so an `enter` means a lost `up`
    if (event.type === 'enter') {
      pressed = false
    }
    const isUp = event.type === 'up'

    if (!pressed || (event.type !== 'down' && event.type !== 'move' && !isUp)) {
      return
    }
    const x = (event.fine?.x ?? event.x + 0.5) - TRACK_INSET
    const share = Math.min(1, Math.max(0, x / width))
    const steps = Math.round((share * span) / props.step)
    const value = Math.round((props.low + steps * props.step) * 100) / 100
    surface.setState({ value, from: props.value, upAt: isUp ? Date.now() : 0 })

    if (isUp) {
      pressed = false
      surface.post({ value, isDone: true })
      return
    }
    // only a new step is worth sending
    if (value !== sent) {
      sent = value
      surface.post({ value, isDone: false })
    }
  })

  const dragged = surface.state
  const fresh = dragged !== undefined && (dragged.upAt === 0 || Date.now() - dragged.upAt < SETTLE_MS)
  const shown = fresh && dragged.from === props.value ? dragged.value : props.value
  const share = span > 0 ? Math.min(1, Math.max(0, (shown - props.low) / span)) : 0
  const at = TRACK_INSET + share * width
  const digits = props.step >= 1 ? 0 : Math.abs(props.step * 10 - Math.round(props.step * 10)) < 1e-6 ? 1 : 2
  const text = `${shown < 0 ? '−' : ''}${Math.abs(shown).toFixed(digits)}${props.unit ?? ''}`
  const zero = span > 0 ? TRACK_INSET + Math.min(1, Math.max(0, -props.low / span)) * width : TRACK_INSET
  const fillFrom = props.centre === true ? Math.min(zero, at) : TRACK_INSET
  const fillTo = props.centre === true ? Math.max(zero, at) : at

  const right = TRACK_INSET + width

  // labelled: the name and the value on the top row, the bar below
  if (props.label !== undefined) {
    const mid = rows - 1
    return (
      <Box position="relative" width={columns} height={rows}>
        <Box position="absolute" left={0} top={0} width={columns - LABEL - 2} height={1}>
          <Text wrap="truncate-end">{props.label}</Text>
        </Box>
        <Box position="absolute" left={columns - LABEL - 6} top={0} width={LABEL + 5} height={1} justifyContent="flex-end">
          <Text dimColor tabular>{text}</Text>
        </Box>
        {bar(Box, TRACK_INSET, right, fillFrom, fillTo, mid, props.fill, props.rest)}
        {thumb(Box, at, mid, props.rest)}
      </Box>
    )
  }
  const mid = rows / 2

  return (
    <Box position="relative" width={columns} height={rows}>
      {bar(Box, TRACK_INSET, right, fillFrom, fillTo, mid, props.fill, props.rest)}
      {thumb(Box, at, mid, props.rest)}
      <Box position="absolute" left={columns - LABEL} top={mid - 0.5} width={LABEL - 1} height={1} justifyContent="flex-end">
        <Text dimColor>{text}</Text>
      </Box>
    </Box>
  )
}

export default Slider
