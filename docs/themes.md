# Colour themes

Previews of all eight built-in themes, and the notes on truecolour. The short version is in the [README](../README.md#colour-themes).

Eight built-in themes, spread across a saturation/temperature ladder so no two read alike. Each preview is a **real render** of the bar in that theme (the same output `--demo` prints):

**`default`** · bold, bright primary heat gradient

<img src="assets/themes/default-demo.svg" alt="default theme: cyan directory, magenta branch, orange Opus, green-to-red heat gradient bars" width="880">

**`dracula`** · neon, electric

<img src="assets/themes/dracula-demo.svg" alt="dracula theme: purple directory, pink branch, neon green-to-orange gradient bars" width="880">

**`tokyo-night`** · deep midnight blue + neon

<img src="assets/themes/tokyo-night-demo.svg" alt="tokyo-night theme: royal-blue directory, violet branch, peach Opus, green-to-peach gradient bars" width="880">

**`catppuccin`** · soft warm pastel

<img src="assets/themes/catppuccin-demo.svg" alt="catppuccin theme: lavender directory, mauve branch, soft pastel green-to-pink gradient bars" width="880">

**`solarized`** · earthy, vintage

<img src="assets/themes/solarized-demo.svg" alt="solarized theme: teal directory, violet branch, earthy olive-to-red gradient bars" width="880">

**`nord`** · muted, cool steel

<img src="assets/themes/nord-demo.svg" alt="nord theme: steel-blue directory, muted-purple branch, sage-to-terracotta gradient bars" width="880">

**`matrix`** · monochrome phosphor green

<img src="assets/themes/matrix-demo.svg" alt="matrix theme: monochrome phosphor green, dark-to-bright gradient bars" width="880">

**`mono`** · greyscale, no colour

<img src="assets/themes/mono-demo.svg" alt="mono theme: greyscale, flat bars distinguished by block shading, no colour" width="880">

The named themes render in **24-bit truecolour** when your terminal supports it (force with `STATUSLINE_TRUECOLOR=1`/`0`), falling back to the nearest **256-colour**. `default` tracks your terminal's own ANSI palette; `matrix` is a monochrome phosphor-green tribute (removals are dim green, not red); `mono` and [`NO_COLOR`](https://no-color.org/) drop all colour. Set `colour_theme` in `statusline.conf` (or run `/claude-code-status-bar:configure`); it takes effect on the next render, and `--dump-config | grep colour_theme` confirms it applied.
