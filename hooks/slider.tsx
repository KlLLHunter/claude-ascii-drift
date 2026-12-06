// A slider: a thin bar, filled up to a round knob, and the value at the right.
// The whole region takes the pointer: press anywhere and drag. The knob and the
// number follow the pointer here, on the drawing thread; each new step is
// posted to the hooks module, and letting go posts it once more, marked done.
import type { ClientModule } from 'claude-code'

// step: the value snaps to whole steps from low while it is dragged. fill,
// rest, knob: the colours of the bar up to the knob, past it, and the knob.
export type SliderProps = {
  value: number
  low: number
  high: number
  step: number
  fill: string
  rest: string
  knob: string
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
// the bar's thickness and the knob's size, in rows of the region's two
// how far the knob glyph is raised, in rows: a "●" sits below the middle of its line
const KNOB_LIFT = 0.14
const BAR = 0.3

// Whether a slider is held, kept here and not only in the instance's state: a
// move can arrive before the state set on `down` is, and without its button.
let pressed = false
let sent = -1

const Slider: ClientModule<SliderProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const span = props.high - props.low
  const columns = surface.columns > 0 ? surface.columns : 26
  const rows = surface.rows > 0 ? surface.rows : 2
  // the bar runs from half a column in, so the knob never hangs off an end
  const width = Math.max(columns - LABEL - 1, 6)

  surface.onPointer(event => {
    if (event.type === 'down') {
      pressed = true
      sent = -1
    }
    // a held pointer never crosses in, so an `enter` means a lost `up`
    if (event.type === 'enter') {
      pressed = false
    }
    const isUp = event.type === 'up'

    if (!pressed || (event.type !== 'down' && event.type !== 'move' && !isUp)) {
      return
    }
    const x = (event.fine?.x ?? event.x + 0.5) - 0.5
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
  const at = 0.5 + share * width
  const mid = rows / 2

  return (
    <Box position="relative" width={columns} height={rows}>
      <Box position="absolute" left={0.5} top={mid - BAR / 2} width={width} height={BAR} backgroundColor={props.rest} />
      <Box position="absolute" left={0.5} top={mid - BAR / 2} width={at - 0.5} height={BAR} backgroundColor={props.fill} />
      <Box position="absolute" left={at - 1} top={mid - 0.8 - KNOB_LIFT} width={2} height={1.6} justifyContent="center" alignItems="center">
        <Text color={props.knob} size="title">
          ●
        </Text>
      </Box>
      <Box position="absolute" left={columns - LABEL} top={mid - 0.5} width={LABEL} height={1} justifyContent="flex-end">
        <Text dimColor>{shown.toFixed(props.step >= 1 ? 0 : Math.abs(props.step * 10 - Math.round(props.step * 10)) < 1e-6 ? 1 : 2)}</Text>
      </Box>
    </Box>
  )
}

export default Slider
