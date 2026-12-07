// A colour's row in the settings pane, drawn whole so that a press anywhere on
// it folds its picker in or out: its square, its name, and at the right its
// hex or where it comes from; with a colour of its own, a "Сброс" at the very
// right, which a press on gives the colour back instead. The row lights while
// the pointer is on it.
import type { ClientModule } from 'claude-code'

const roundCell = (n: number) => Math.round(n * 100) / 100

// swatch: the colour; right: the hex, or the source; reset: whether the
// "Сброс" is there; lit: the ground under the pointer
export type ColourProps = {
  swatch: string
  label: string
  right: string
  reset: boolean
  open: boolean
  lit: string
}
type Seen = { hover: boolean; zone: string }

const RESET = 'Сброс'
const RESET_WIDTH = 6

const Colour: ClientModule<ColourProps, Seen> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const rows = surface.rows > 0 ? surface.rows : 2
  const seen = surface.state
  const hover = seen?.hover === true
  const resetLeft = columns - RESET_WIDTH - 0.5
  const zoneAt = (x: number) => (props.reset && x >= resetLeft - 0.5 ? 'reset' : 'row')

  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5

    if (event.type === 'enter' || event.type === 'move' || event.type === 'leave') {
      const next = { hover: event.type !== 'leave', zone: zoneAt(x) }

      if (next.hover !== hover || next.zone !== seen?.zone) {
        surface.setState(next)
      }
      return
    }
    if (event.type === 'up') {
      surface.post(zoneAt(x) === 'reset' ? { reset: true } : { toggle: true })
    }
  })

  const mid = rows / 2
  const textTop = roundCell(mid - 0.5)
  const rightEnd = props.reset ? resetLeft - 1 : columns - 1
  const onReset = hover && seen?.zone === 'reset'

  return (
    <Box position="relative" width={columns} height={rows}>
      {hover && <Box position="absolute" left={0} top={0} width={columns} height={rows} backgroundColor={props.lit} />}
      <Box position="absolute" left={1} top={roundCell(mid - 0.4)} width={2} height={0.8} backgroundColor={props.swatch} />
      <Box position="absolute" left={4} top={textTop} width={Math.max(1, rightEnd - 19)} height={1}>
        <Text wrap="truncate-end">{props.label}</Text>
      </Box>
      <Box position="absolute" left={Math.max(4, rightEnd - 14)} top={textTop} width={14} height={1} justifyContent="flex-end">
        <Text dimColor tabular wrap="truncate-start">
          {props.right}
        </Text>
      </Box>
      {props.reset && (
        <Box position="absolute" left={roundCell(resetLeft)} top={textTop} width={RESET_WIDTH} height={1} justifyContent="center">
          <Text dimColor={!onReset} underline={onReset}>
            {RESET}
          </Text>
        </Box>
      )}
    </Box>
  )
}

export default Colour
