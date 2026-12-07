// A choice of a few, as a row of equal cells on one quiet ground: the one
// picked on a lighter ground and in bold, the one under the pointer lit. A
// press anywhere on a cell picks it at once here and posts it to the hooks
// module.
import type { ClientModule } from 'claude-code'

const roundCell = (n: number) => Math.round(n * 100) / 100

// ground: the whole row's; pick: the picked cell's; lit: a cell's under the
// pointer
export type SegmentsProps = {
  options: { value: string; label: string }[]
  value: string
  ground: string
  pick: string
  lit: string
}
// the cell under the pointer (-1 for none), and the pick made here until the
// hooks module answers
type Seen = { hover: number; picked: string; from: string }

const INSET = 0.25

const Segments: ClientModule<SegmentsProps, Seen> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 30
  const rows = surface.rows > 0 ? surface.rows : 2
  const count = Math.max(1, props.options.length)
  const cell = columns / count
  const seen = surface.state
  const hover = seen?.hover ?? -1
  const value = seen !== undefined && seen.from === props.value && seen.picked !== props.value ? seen.picked : props.value
  const indexAt = (x: number) => Math.min(count - 1, Math.max(0, Math.floor(x / cell)))

  surface.onPointer(event => {
    const x = event.fine?.x ?? event.x + 0.5

    if (event.type === 'leave') {
      surface.setState({ hover: -1, picked: value, from: props.value })
      return
    }
    if (event.type === 'enter' || event.type === 'move') {
      const at = indexAt(x)

      if (at !== hover) {
        surface.setState({ hover: at, picked: value, from: props.value })
      }
      return
    }
    if (event.type !== 'up') {
      return
    }
    const picked = props.options[indexAt(x)]?.value

    if (picked === undefined || picked === value) {
      return
    }
    surface.setState({ hover, picked, from: props.value })
    surface.post({ pick: picked })
  })

  return (
    <Box position="relative" width={columns} height={rows}>
      <Box position="absolute" left={0} top={0} width={columns} height={rows} backgroundColor={props.ground} />
      {props.options.map((o, i) => {
        const isOn = o.value === value
        const left = roundCell(i * cell + INSET)
        const width = roundCell(cell - 2 * INSET)
        const ground = isOn ? props.pick : i === hover ? props.lit : undefined
        return [
          ground !== undefined && (
            <Box position="absolute" left={left} top={INSET / 2} width={width} height={roundCell(rows - INSET)} backgroundColor={ground} />
          ),
          <Box position="absolute" left={left} top={roundCell(rows / 2 - 0.5)} width={width} height={1} justifyContent="center">
            <Text weight={isOn ? 'semibold' : 'regular'} dimColor={!isOn} wrap="truncate-end">
              {o.label}
            </Text>
          </Box>,
        ]
      })}
    </Box>
  )
}

export default Segments
