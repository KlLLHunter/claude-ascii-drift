# ASCII drift

A theme mod for the Claude desktop app. The background turns into a living field of ASCII glyphs, and hammerhead sharks made of the same glyphs swim through it, each finding its own path. Everything runs in a GPU shader, so the glyphs keep changing, the water ripples under your cursor, and a click sends out a splash.

<table>
  <tr>
    <td width="50%"><img src="docs/dark-live.webp" alt="A white glyph hammerhead swimming through a dark glyph field"></td>
    <td width="50%"><img src="docs/ink-live.webp" alt="Two dark glyph sharks swimming over a light page"></td>
  </tr>
  <tr>
    <td align="center"><sub>Monochrome</sub></td>
    <td align="center"><sub>Ink, a light preset</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/ripple-live.webp" width="60%" alt="Glyphs scattering in a ripple around the cursor, and a splash where it clicks"><br><sub>The water follows your cursor, and a click sends out a splash</sub></p>

## Looks

<table>
  <tr>
    <td width="33%"><img src="docs/obsidian.webp" alt="Obsidian: warm and blue sharks on a near-black field"></td>
    <td width="33%"><img src="docs/neon.webp" alt="Neon: a cyan shark fading to pink on a violet field"></td>
    <td width="33%"><img src="docs/monochrome.webp" alt="Monochrome: white sharks on a grey field"></td>
  </tr>
  <tr>
    <td align="center"><sub>Obsidian</sub></td>
    <td align="center"><sub>Neon</sub></td>
    <td align="center"><sub>Monochrome</sub></td>
  </tr>
  <tr>
    <td><img src="docs/paper.webp" alt="Paper: dark sharks on a cream page"></td>
    <td><img src="docs/snow.webp" alt="Snow: a dark shark on a pale grey page"></td>
    <td><img src="docs/ink-pane.webp" alt="Ink with the /drift settings pane open"></td>
  </tr>
  <tr>
    <td align="center"><sub>Paper</sub></td>
    <td align="center"><sub>Snow</sub></td>
    <td align="center"><sub>Ink, with the <code>/drift</code> pane open</sub></td>
  </tr>
</table>

### Blocks

The glyphs can also be drawn as solid blocks: every cell of the field becomes a lit square, and the sharks turn into pixel art. Switch it under **Glyphs → View** in `/drift`; it works with every look and keeps through preset changes.

<table>
  <tr>
    <td width="50%"><img src="docs/blocks-mono.webp" alt="Blocks style: two grey pixel-art hammerheads crossing on a grid of squares"></td>
    <td width="50%"><img src="docs/blocks-warm.webp" alt="Blocks style: a cream shark fading to pink on a brown grid"></td>
  </tr>
  <tr>
    <td align="center"><sub>Monochrome, blocks</sub></td>
    <td align="center"><sub>A warm look, blocks</sub></td>
  </tr>
</table>

<p align="center"><img src="docs/blocks-splash.webp" width="50%" alt="Blocks style: clicks send rings of lit squares across the grid"><br><sub>Splashes in blocks</sub></p>

### Sea life (beta)

Off by default. Under **Sea life (beta)** in `/drift` you can switch on rising bubbles and swaying kelp on the sea floor. Both are drawn with the same glyphs and keep clear of the sharks.

## Install

At the prompt of a Claude Code session:

```
/plugin install ascii-drift --marketplace KlLLHunter/claude-ascii-drift
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```
claude plugin install ascii-drift --marketplace KlLLHunter/claude-ascii-drift
```

The animated background is drawn by the desktop app. In a terminal the mod only sets the colours.

## Settings

Type `/drift` to open the settings pane (its labels are in Russian). Sliders and colour lines update the background live while you drag them.

- **Look:** five templates (Obsidian, Midnight, Embers, and two light ones, Paper and Snow) plus ready-made presets: Ghost, Depth, Neon, Lava, Monochrome, Ink, Sakura, Reef and Aurora.
- **Colours:** the page, the glyphs and the light, each picked from a continuous colour line or left as the template has them.
- **Sharks:** how many (none, one or two), speed, colour, lightness, a second colour they shade into toward the tail, the prism sheen on their skin and the dark outline around them.
- **Glyphs:** glyphs or solid blocks, brightness, and how much they calm down under the chat.
- **Where to show:** a look changed in a session stays in that session, so trying looks in one leaves the others alone. New sessions show the shared look; send yours there with **Во всех сессиях** (every session) or **Где нет своей** (sessions without their own), or take the shared one back with **Вернуть общую**.
- **Advanced:** water as glyphs or as bending glass, cursor ripple, click splash, how fast glyphs change, the prism glint and light strength.

Save any combination as your own preset with **Save as new**. Your presets and settings are kept across sessions.

## Screens

Layout is in points, so it looks the same at any scaling. On 100% scaling a glyph cell grows to stay at least 11 pixels tall, so glyphs stay readable on 1080p screens; on HiDPI and 4K screens cells are 8 points. The field fills any window shape: wider or taller windows crop the edges of the shark's swimming area rather than stretch it.

## How it works

- `hooks/register.tsx` sets the theme, draws the `/drift` pane and packs the settings into the shader's eight values.
- `hooks/drift.ts` is the shader: the glyph field, the shark shapes, the water and the light. Each shark steers itself on the GPU: it heads for the part of the screen the sharks have visited least, sways as it swims, sometimes turns aside from the other shark, and starts on a new path every launch.
- `hooks/slider.tsx` and `hooks/hues.tsx` draw the sliders and colour lines in the pane.
- `hooks/atlas.ts` is the still glyph sheet the shader reads glyphs from.

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`, the Claude Code theme helper copied unchanged.
