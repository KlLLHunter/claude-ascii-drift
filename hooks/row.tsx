// A section's row in the settings pane, drawn whole so that a press anywhere
// on it unfolds the section (or folds it away): its name, a line of what it
// holds, a chevron at the right, and for the rain its switch, which a press on
// it flips instead. The row lights while the pointer is on it.
import type { ClientElements, ClientModule } from 'claude-code'

const roundCell = (n: number) => Math.round(n * 100) / 100
// how many columns wide a row is tall, so that a disc comes out round
const ASPECT = 2.5

// a disc of horizontal strips; radii are in columns, a row about two and a half columns tall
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

// on: the switch's state, or -1 for a row with none
export type RowProps = {
  title: string
  note: string
  summary: string
  open: boolean
  on: number
  fill: string
  rest: string
  lit: string
}
// whether the pointer is on the row, and the switch as flipped here until the
// hooks module answers
type Seen = { hover: boolean; on: number; from: number }

const END = 1
const KNOB = 0.75
// the switch's place, counted from the right edge
const SWITCH_RIGHT = 4
const SWITCH_WIDTH = 5

const Row: ClientModule<RowProps, Seen> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const rows = surface.rows > 0 ? surface.rows : 2
  const seen = surface.state
  const hover = seen?.hover === true
  const on = seen !== undefined && seen.from === props.on && seen.on !== props.on ? seen.on : props.on
  const switchLeft = columns - SWITCH_RIGHT - SWITCH_WIDTH

  surface.onPointer(event => {
    if (event.type === 'enter' || event.type === 'leave') {
      surface.setState({ hover: event.type === 'enter', on, from: props.on })
      return
    }
    if (event.type !== 'up') {
      return
    }
    const x = event.fine?.x ?? event.x + 0.5

    if (props.on >= 0 && x >= switchLeft - 0.5 && x <= switchLeft + SWITCH_WIDTH + 0.5) {
      const next = on >= 0.5 ? 0 : 1
      surface.setState({ hover: true, on: next, from: props.on })
      surface.post({ on: next === 1 })
      return
    }
    surface.post({ toggle: true })
  })

  const mid = rows / 2
  const pill = on >= 0.5 ? props.fill : props.rest
  const left = switchLeft + END
  const right = switchLeft + SWITCH_WIDTH - END

  return (
    <Box position="relative" width={columns} height={rows}>
      {hover && <Box position="absolute" left={0} top={0} width={columns} height={rows} backgroundColor={props.lit} />}
      <Box position="absolute" left={1} top={0} width={columns - 10} height={1} flexDirection="row" gap={1}>
        <Text weight="medium" wrap="clip">
          {props.title}
        </Text>
        {props.note !== '' && (
          <Text dimColor size="footnote" wrap="clip">
            {props.note}
          </Text>
        )}
      </Box>
      <Box position="absolute" left={1} top={1} width={columns - 10} height={1}>
        <Text dimColor size="footnote" wrap="truncate-end">
          {props.summary}
        </Text>
      </Box>
      {props.on >= 0 && [
        <Box
          position="absolute"
          left={roundCell(left)}
          top={roundCell(mid - END / ASPECT)}
          width={roundCell(right - left)}
          height={roundCell((2 * END) / ASPECT)}
          backgroundColor={pill}
        />,
        ...disc(Box, left, mid, END, 13, pill),
        ...disc(Box, right, mid, END, 13, pill),
        ...disc(Box, on >= 0.5 ? right : left, mid, KNOB, 11, '#f4f5f6'),
      ]}
      <Box position="absolute" left={columns - 2.5} top={roundCell(mid - 0.5)} width={2} height={1} justifyContent="center">
        <Text dimColor>{props.open ? '⌃' : '⌄'}</Text>
      </Box>
    </Box>
  )
}

export default Row
