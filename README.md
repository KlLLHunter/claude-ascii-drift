# ASCII drift

A theme mod for the Claude desktop app. The background turns into a living field of ASCII glyphs, and hammerhead sharks made of the same glyphs swim through it. Everything runs in a GPU shader, so the glyphs keep changing, the water ripples under your cursor, and a click sends out a splash.

![A glyph shark shading from cyan to pink over a violet glyph field](docs/neon.png)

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
- **Glyphs:** brightness, and how much they calm down under the chat.
- **Advanced:** water as glyphs or as bending glass, cursor ripple, click splash, how fast glyphs change, the prism glint and light strength.

Save any combination as your own preset with **Save as new**. Your presets and settings are kept across sessions.

## Screens

Layout is in points, so it looks the same at any scaling. On 100% scaling a glyph cell grows to stay at least 11 pixels tall, so glyphs stay readable on 1080p screens; on HiDPI and 4K screens cells are 8 points. The field fills any window shape: wider or taller windows crop the edges of the shark's swimming area rather than stretch it.

## How it works

- `hooks/register.tsx` sets the theme, draws the `/drift` pane and packs the settings into the shader's eight values.
- `hooks/drift.ts` is the shader: the glyph field, the shark shapes and routes, the water and the light.
- `hooks/slider.tsx` and `hooks/hues.tsx` draw the sliders and colour lines in the pane.
- `hooks/atlas.ts` is the still glyph sheet the shader reads glyphs from.

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`, the Claude Code theme helper copied unchanged.
