// A slider: a thin bar, filled up to a round knob, and the value at the right.
// The whole region takes the pointer: press anywhere and drag. The knob and the
// number follow the pointer here, on the drawing thread; each new step is
// posted to the hooks module, and letting go posts it once more, marked done.
import type { ClientElements, ClientModule } from 'claude-code'

// the shared thumb, kept in each surface module so none imports another
const roundCell = (n: number) => Math.round(n * 100) / 100
const TRACK_INSET = 1

// Radii are in columns. A row is about two columns tall on the drawing surface.
function thumb(Box: ClientElements['Box'], cx: number, cy: number, colour: string) {
  const disc = (radius: number, strips: number, backgroundColor: string) =>
    Array.from({ length: strips }, (_, i) => {
      const pitch = 2 * radius / strips
      const dy = (i + 0.5) * pitch - radius
      const dx = Math.sqrt(radius * radius - dy * dy)
      const left = roundCell(cx - dx)
      const top = roundCell(cy + (i * pitch - radius) / 2)
      return (
        <Box
          position="absolute"
          left={left}
          top={top}
          width={roundCell(roundCell(cx + dx) - left)}
          height={roundCell(roundCell(cy + ((i + 1) * pitch - radius) / 2) - top)}
          backgroundColor={backgroundColor}
        />
      )
    })

  return [...disc(0.75, 15, '#222830'), ...disc(0.55, 11, '#f4f5f6'), ...disc(0.35, 7, colour)]
}


// step: the value snaps to whole steps from low while it is dragged. fill,
// rest: the colours of the bar before and after the thumb.
export type SliderProps = {
  value: number
  low: number
  high: number
  step: number
  fill: string
  rest: string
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
const BAR = 0.3

// Whether a slider is held, kept here and not only in the instance's state: a
// move can arrive before the state set on `down` is, and without its button.
let pressed = false
let sent: number | undefined

const Slider: ClientModule<SliderProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const span = props.high - props.low
  const columns = surface.columns > 0 ? surface.columns : 23
  const rows = surface.rows > 0 ? surface.rows : 2
  const width = Math.max(1, columns - LABEL - 2 * TRACK_INSET)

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
  const mid = rows / 2

  return (
    <Box position="relative" width={columns} height={rows}>
      <Box position="absolute" left={TRACK_INSET} top={roundCell(mid - BAR / 2)} width={width} height={BAR} backgroundColor={props.rest} />
      <Box position="absolute" left={TRACK_INSET} top={roundCell(mid - BAR / 2)} width={roundCell(at - TRACK_INSET)} height={BAR} backgroundColor={props.fill} />
      {thumb(Box, at, mid, props.fill)}
      <Box position="absolute" left={columns - LABEL} top={mid - 0.5} width={LABEL} height={1} justifyContent="flex-end">
        <Text dimColor>{shown.toFixed(props.step >= 1 ? 0 : Math.abs(props.step * 10 - Math.round(props.step * 10)) < 1e-6 ? 1 : 2)}</Text>
      </Box>
    </Box>
  )
}

export default Slider
