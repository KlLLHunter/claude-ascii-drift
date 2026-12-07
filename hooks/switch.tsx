// An on/off switch: a pill in the fill colour when on, the rest colour when
// off, with a round knob at its end. A press flips it at once here and posts
// the new state to the hooks module.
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

export type SwitchProps = { on: boolean; fill: string; rest: string }
// what it was flipped to, and the props' state then, so an answer from the
// hooks module (or a change from elsewhere) wins
type Flipped = { on: boolean; from: boolean }

const END = 1
const KNOB = 0.75

const Switch: ClientModule<SwitchProps, Flipped> = (props, surface) => {
  const { Box } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 5
  const rows = surface.rows > 0 ? surface.rows : 1
  const flipped = surface.state
  const on = flipped !== undefined && flipped.from === props.on ? flipped.on : props.on

  surface.onPointer(event => {
    if (event.type !== 'up') {
      return
    }
    surface.setState({ on: !on, from: props.on })
    surface.post({ on: !on })
  })

  const mid = rows / 2
  const left = END
  const right = Math.max(END, columns - END)
  const colour = on ? props.fill : props.rest

  return (
    <Box position="relative" width={columns} height={rows}>
      <Box
        position="absolute"
        left={roundCell(left)}
        top={roundCell(mid - END / ASPECT)}
        width={roundCell(right - left)}
        height={roundCell((2 * END) / ASPECT)}
        backgroundColor={colour}
      />
      {disc(Box, left, mid, END, 13, colour)}
      {disc(Box, right, mid, END, 13, colour)}
      {disc(Box, on ? right : left, mid, KNOB, 11, '#f4f5f6')}
    </Box>
  )
}

export default Switch
