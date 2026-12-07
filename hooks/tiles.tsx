// The templates as a row of tiles: each its page with a few of its glyphs on
// it and its name below. The one in use has a frame in the accent. A press on
// a tile posts its id to the hooks module.
import type { ClientModule } from 'claude-code'

const roundCell = (n: number) => Math.round(n * 100) / 100

export type TilesProps = {
  tiles: { id: string; name: string; page: string; ink: string }[]
  on: string
  accent: string
  line: string
}
// the tile pressed, shown framed until the hooks module answers
type Pressed = { id: string; from: string }

const GAP = 1
const TILE_ROWS = 2
const EDGE = 0.18

// the tile last posted as under the pointer
let peeked = ''

const Tiles: ClientModule<TilesProps, Pressed> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const count = Math.max(1, props.tiles.length)
  const width = (columns - GAP * (count - 1)) / count
  const pressed = surface.state
  const on = pressed !== undefined && pressed.from === props.on ? pressed.id : props.on

  surface.onPointer(event => {
    // the tile under the pointer, posted as it changes, so the preview shows it
    if (event.type === 'leave') {
      if (peeked !== '') {
        peeked = ''
        surface.post({ peek: '' })
      }
      return
    }
    const x = event.fine?.x ?? event.x + 0.5
    const i = Math.min(count - 1, Math.max(0, Math.floor(x / (width + GAP))))
    const tile = props.tiles[i]

    if (event.type === 'move' || event.type === 'enter') {
      const id = tile === undefined || tile.id === on ? '' : tile.id
      if (id !== peeked) {
        peeked = id
        surface.post({ peek: id })
      }
      return
    }
    if (event.type !== 'up' || event.y > TILE_ROWS + 1) {
      return
    }

    if (tile !== undefined && tile.id !== on) {
      peeked = ''
      surface.setState({ id: tile.id, from: props.on })
      surface.post({ look: tile.id })
    }
  })

  return (
    <Box position="relative" width={columns} height={TILE_ROWS + 1}>
      {props.tiles.flatMap((tile, i) => {
        const left = roundCell(i * (width + GAP))
        const w = roundCell(width)
        const isOn = tile.id === on
        const edge = isOn ? props.accent : props.line
        const thick = isOn ? EDGE * 1.6 : EDGE / 2
        return [
          <Box position="absolute" left={left} top={0} width={w} height={TILE_ROWS} backgroundColor={tile.page} justifyContent="center" alignItems="center">
            <Text color={tile.ink}>{'~≈·'}</Text>
          </Box>,
          <Box position="absolute" left={left} top={0} width={w} height={roundCell(thick / 2)} backgroundColor={edge} />,
          <Box position="absolute" left={left} top={roundCell(TILE_ROWS - thick / 2)} width={w} height={roundCell(thick / 2)} backgroundColor={edge} />,
          <Box position="absolute" left={left} top={0} width={roundCell(thick)} height={TILE_ROWS} backgroundColor={edge} />,
          <Box position="absolute" left={roundCell(left + w - thick)} top={0} width={roundCell(thick)} height={TILE_ROWS} backgroundColor={edge} />,
          <Box position="absolute" left={roundCell(left - 1)} top={TILE_ROWS} width={roundCell(w + 2)} height={1} justifyContent="center">
            <Text size="caption" bold={isOn} dimColor={!isOn} wrap="clip">
              {tile.name}
            </Text>
          </Box>,
        ]
      })}
    </Box>
  )
}

export default Tiles
