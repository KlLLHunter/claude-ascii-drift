// A colour slider: one smooth line of every colour the part can take, and a
// round knob on the one in use. Press anywhere and drag; each new colour is
// posted to the hooks module as its index (1 on), and once more, marked done,
// when the button comes up. With no knob the part keeps its template's colour
// (index 0).
import type { ClientModule } from 'claude-code'

// chosen: the index in use, 0 for the template's. line: colour 1, 2, ... as
// the picker shows them. mark: the knob's ring, one that stands out on every
// colour of the line.
export type HueProps = { chosen: number; line: string[]; mark: string }
// upAt: when it was let go, 0 while held (see slider.tsx)
type Dragged = { chosen: number; from: number; upAt: number }
const SETTLE_MS = 1500

// the line's thickness, in rows of the region's two, and how many pieces of
// colour it is drawn in a column, so it reads as one gradient
// how far the knob glyph is raised, in rows: a "●" sits below the middle of its line
const KNOB_LIFT = 0.14
const BAR = 0.36
const PIECES = 3

// whether the line is held; kept here, as a move may come before the state
let pressed = false
let sent = -1

const Hues: ClientModule<HueProps, Dragged> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 26
  const rows = surface.rows > 0 ? surface.rows : 2
  const n = props.line.length
  // the line runs from half a column in to half a column short of the end
  const width = Math.max(columns - 1, 4)
  const indexAt = (x: number) => Math.min(n, Math.max(1, Math.round(((x - 0.5) / width) * (n - 1)) + 1))
  const xOf = (index: number) => 0.5 + ((index - 1) / (n - 1)) * width
  // a drag shows at once; the next props from the hooks module win
  const dragged = surface.state
  const fresh = dragged !== undefined && (dragged.upAt === 0 || Date.now() - dragged.upAt < SETTLE_MS)
  const chosen = fresh && dragged.from === props.chosen ? dragged.chosen : props.chosen

  surface.onPointer(event => {
    if (event.type === 'down') {
      pressed = true
      sent = -1
    }
    // a held pointer never crosses in, so an `enter` means a lost `up`
    if (event.type === 'enter') {
      pressed = false
    }
    if (!pressed || (event.type !== 'down' && event.type !== 'move' && event.type !== 'up')) {
      return
    }
    const index = indexAt(event.fine?.x ?? event.x + 0.5)
    surface.setState({ chosen: index, from: props.chosen, upAt: event.type === 'up' ? Date.now() : 0 })

    if (event.type === 'up') {
      pressed = false
      surface.post({ index, isDone: true })
      return
    }
    if (index !== sent) {
      sent = index
      surface.post({ index, isDone: false })
    }
  })

  const mid = rows / 2
  const count = width * PIECES
  const piece = width / count
  const at = chosen > 0 ? xOf(chosen) : -1
  const colour = chosen > 0 ? (props.line[chosen - 1] ?? props.mark) : props.mark

  return (
    <Box position="relative" width={columns} height={rows}>
      {Array.from({ length: count }, (_, k) => (
        // the colour at this piece's middle
        <Box
          position="absolute"
          left={0.5 + k * piece}
          top={mid - BAR / 2}
          width={piece + 0.02}
          height={BAR}
          backgroundColor={props.line[indexAt(0.5 + (k + 0.5) * piece) - 1] ?? props.mark}
        />
      ))}
      {at >= 0 && (
        <Box
          position="absolute"
          left={at - 1}
          top={mid - 0.8 - KNOB_LIFT}
          width={2}
          height={1.6}
          justifyContent="center"
          alignItems="center"
        >
          <Text color={props.mark} size="title">
            ●
          </Text>
        </Box>
      )}
      {at >= 0 && (
        <Box
          position="absolute"
          left={at - 1}
          top={mid - 0.8 - KNOB_LIFT}
          width={2}
          height={1.6}
          justifyContent="center"
          alignItems="center"
        >
          <Text color={colour} size="body">
            ●
          </Text>
        </Box>
      )}
    </Box>
  )
}

export default Hues
