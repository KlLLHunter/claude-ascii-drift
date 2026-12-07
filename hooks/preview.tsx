// The look as it stands, small: a strip of the sea in glyphs, in the page,
// glyph and light colours, with the sharks swimming across it, shaded from
// head to tail as the pane has it. A few frames a second; still when the
// system asks for less motion.
import type { ClientModule } from 'claude-code'

export type PreviewProps = {
  page: string
  glyph: string
  light: string
  head: string
  tail: string
  head2: string
  tail2: string
  from: number
  to: number
  sharks: number
  blocks: boolean
  // drawn once, at a set moment, with no clock
  still?: boolean
}
type Tick = { t: number }

const TICK_MS = 160
const GLYPHS = ' .·:~≈'
// a hammerhead from above, swimming right: tail at the left, the head's bar at
// the right
const SHARK = ['    ^    =', '>--=====-|', '         =']

const rgbOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) || 0)
const mixed = (a: string, b: string, t: number) => {
  const pa = rgbOf(a)
  const pb = rgbOf(b)
  return `#${pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t).toString(16).padStart(2, '0')).join('')}`
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / Math.max(b - a, 0.0001)))
  return t * t * (3 - 2 * t)
}

type Cell = { ch: string; fg: string; bg?: string }

const Preview: ClientModule<PreviewProps, Tick> = (props, surface) => {
  const { Box, Text } = surface.elements
  const columns = Math.max(8, Math.floor(surface.columns > 0 ? surface.columns : 34))
  const rows = Math.max(3, Math.floor(surface.rows > 0 ? surface.rows : 6))

  if (surface.state === undefined && props.still !== true) {
    surface.setState({ t: 0 })

    if (!surface.isMotionReduced) {
      surface.every(TICK_MS, () => surface.setState({ t: (surface.state?.t ?? 0) + 1 }))
    }
  }
  const t = props.still === true ? 24 : (surface.state?.t ?? 0)
  const phase = t * 0.18

  // the field: five shades from the page to the glyph colour, foam in the light
  const shades = [0.18, 0.34, 0.5, 0.68, 0.86].map(k => mixed(props.page, props.glyph, k))
  const grid: Cell[][] = []

  for (let y = 0; y < rows; y++) {
    const line: Cell[] = []
    for (let x = 0; x < columns; x++) {
      const v =
        Math.sin(x * 0.38 + y * 0.9 + phase) +
        Math.sin(x * 0.13 - y * 0.5 + phase * 1.7) * 0.8 +
        Math.cos((x + y) * 0.21 - phase * 0.6)
      const k = Math.max(0, Math.min(GLYPHS.length - 1, Math.floor(((v + 2.4) / 4.8) * GLYPHS.length)))
      const fg = v > 1.95 ? props.light : (shades[Math.min(4, Math.max(0, k - 1))] ?? props.glyph)
      line.push(props.blocks ? { ch: ' ', fg, bg: k === 0 ? undefined : fg } : { ch: GLYPHS[k] ?? ' ', fg })
    }
    grid.push(line)
  }

  // the sharks: the first swims right along the middle, the second left above
  const span = columns + 14
  const drawShark = (top: number, at: number, mirrored: boolean, head: string, tail: string) => {
    SHARK.forEach((row, dy) => {
      const cells = mirrored ? [...row].reverse().map(c => (c === '>' ? '<' : c)) : [...row]
      cells.forEach((ch, dx) => {
        const x = at + dx
        const y = top + dy

        if (ch === ' ' || x < 0 || x >= columns || y < 0 || y >= rows) {
          return
        }
        // 0 at the head, 1 at the tail tip
        const along = mirrored ? dx / (cells.length - 1) : 1 - dx / (cells.length - 1)
        const fg = mixed(head, tail, smooth(props.from, props.to, along))
        const line = grid[y]

        if (line !== undefined) {
          line[x] = { ch, fg }
        }
      })
    })
  }
  if (props.sharks >= 1) {
    drawShark(Math.floor(rows / 2) - 1, ((Math.floor(t / 2) + 4) % span) - 12, false, props.head, props.tail)
  }
  if (props.sharks >= 2) {
    drawShark(0, columns - (((Math.floor(t / 3) + 9) % span) - 2), true, props.head2, props.tail2)
  }

  // each row as runs of one colour, so the tree stays small
  return (
    <Box position="relative" width={columns} height={rows} backgroundColor={props.page} overflow="hidden">
      {grid.map((line, y) => {
        const runs: Cell[] = []
        for (const cell of line) {
          const last = runs[runs.length - 1]
          if (last !== undefined && last.fg === cell.fg && last.bg === cell.bg) {
            last.ch += cell.ch
          } else {
            runs.push({ ...cell })
          }
        }
        return (
          <Box position="absolute" left={0} top={y} width={columns} height={1} flexDirection="row" mono>
            {runs.map(run => (
              <Text color={run.fg} backgroundColor={run.bg} wrap="clip">
                {run.ch}
              </Text>
            ))}
          </Box>
        )
      })}
    </Box>
  )
}

export default Preview
