// Every look to pick, as a grid of tiles: the templates, the ready-made presets
// and the person's own, each its page with a few glyphs in its colours and its
// name below. The one in use has a frame in the accent. The tile under the
// pointer is posted as it changes, so the preview can show it; a press posts
// the tile's id to the hooks module.
import type { ClientModule } from 'claude-code'

const roundCell = (n: number) => Math.round(n * 100) / 100

export type TilesProps = {
  tiles: { id: string; name: string; page: string; ink: string; light: string; shark: string }[]
  on: string
  accent: string
  line: string
}
// the tile pressed, shown framed until the hooks module answers
type Pressed = { id: string; from: string }

const PER_ROW = 5
const GAP = 1
const TILE_ROWS = 2
// a tile, its name, and the space under it
const LINE = TILE_ROWS + 1.6
const EDGE = 0.18

// the tile last posted as under the pointer
let peeked = ''

const Tiles: ClientModule<TilesProps, Pressed> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = surface.columns > 0 ? surface.columns : 34
  const width = (columns - GAP * (PER_ROW - 1)) / PER_ROW
  const lines = Math.max(1, Math.ceil(props.tiles.length / PER_ROW))
  const pressed = surface.state
  const on = pressed !== undefined && pressed.from === props.on ? pressed.id : props.on

  const tileAt = (x: number, y: number) => {
    const col = Math.floor(x / (width + GAP))
    const row = Math.floor(y / LINE)
    // the gaps between tiles and the rows of names belong to no tile
    if (col < 0 || col >= PER_ROW || x - col * (width + GAP) > width || y - row * LINE > TILE_ROWS + 1) {
      return undefined
    }
    return props.tiles[row * PER_ROW + col]
  }

  surface.onPointer(event => {
    if (event.type === 'leave') {
      if (peeked !== '') {
        peeked = ''
        surface.post({ peek: '' })
      }
      return
    }
    const tile = tileAt(event.fine?.x ?? event.x + 0.5, event.fine?.y ?? event.y + 0.5)

    if (event.type === 'move' || event.type === 'enter') {
      const id = tile === undefined || tile.id === on ? '' : tile.id
      if (id !== peeked) {
        peeked = id
        surface.post({ peek: id })
      }
      return
    }
    if (event.type === 'up' && tile !== undefined && tile.id !== on) {
      peeked = ''
      surface.setState({ id: tile.id, from: props.on })
      surface.post({ look: tile.id })
    }
  })

  return (
    <Box position="relative" width={columns} height={roundCell(lines * LINE - 0.6)}>
      {props.tiles.flatMap((tile, i) => {
        const left = roundCell((i % PER_ROW) * (width + GAP))
        const top = roundCell(Math.floor(i / PER_ROW) * LINE)
        const w = roundCell(width)
        const isOn = tile.id === on
        const edge = isOn ? props.accent : props.line
        const thick = isOn ? EDGE * 1.6 : EDGE / 2
        return [
          <Box position="absolute" left={left} top={top} width={w} height={TILE_ROWS} backgroundColor={tile.page} flexDirection="row" justifyContent="center" alignItems="center">
            <Text color={tile.ink}>{'~≈'}</Text>
            <Text color={tile.shark}>{'>'}</Text>
            <Text color={tile.light}>{'·'}</Text>
          </Box>,
          <Box position="absolute" left={left} top={top} width={w} height={roundCell(thick / 2)} backgroundColor={edge} />,
          <Box position="absolute" left={left} top={roundCell(top + TILE_ROWS - thick / 2)} width={w} height={roundCell(thick / 2)} backgroundColor={edge} />,
          <Box position="absolute" left={left} top={top} width={roundCell(thick)} height={TILE_ROWS} backgroundColor={edge} />,
          <Box position="absolute" left={roundCell(left + w - thick)} top={top} width={roundCell(thick)} height={TILE_ROWS} backgroundColor={edge} />,
          <Box position="absolute" left={roundCell(left - 0.5)} top={roundCell(top + TILE_ROWS)} width={roundCell(w + 1)} height={1} justifyContent="center">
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
