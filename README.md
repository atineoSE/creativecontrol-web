# creativecontrol.ai — landing page

A static landing page for CreativeControl. Plain HTML, CSS and a few lines of JS. No build step.

- `index.html` — the page.
- `styles.css` — layout, the three RGB lights, and the logo.
- `main.js` — moves the light a little with the pointer, and sets the year.
- `sand.js` — the sand figures (see below).
- `dev.js` — the slider panel for tuning (only loaded with `?dev`, see below).
- `favicon.svg` — three RGB circles that overlap.
- `img/aphrodite.png` — the statue figure (see below).
- `tools/mask.swift` — cuts the subject out of a photo, on this Mac (Apple Vision).

## The design

- **Background:** three blurred lights (red, green, blue) drift on a near-black page.
  Where they overlap they mix like stage light: cyan, magenta, yellow, white.
- **Logo:** "Creative" in a light italic serif. "CONTROL" in wide caps, set under it to
  the right. The logo is drawn three times, once in each colour channel. The channels
  drift out of line and meet again as white.
- **Mission:** "Engineering solutions for the modern artist".
- **Sand figures:** about 14,000 red, green and blue grains (6,500 on phones) build a
  figure, hold it, then crumble. Few grains fall at first, then more and more, and they
  pile up on the ground. Then they rise into the next figure: a tower, a Greek
  statue head, a mountain, a planet. Where grains overlap, the colours add up to white.
  - **The build:** each grain rises from the sand pile to its place in the next figure,
    a little above it at first, and drops in. Grains and places are paired left to right,
    so sand rises from the part of the pile right under its place. The bottom of the
    figure fills first. Moving grains leave short streaks. The canvas is cleared every
    frame, so grains keep the same colour moving or still.
  - **The cursor:** moving the pointer (or a finger) through the built figure breaks it.
    Grains near the pointer are thrown along its path, and the rest starts to crumble.
    The timed decay still runs: the rest of the hold time, then the normal crumble.
    While the figure crumbles, the pointer also stirs the sand.
  - **The crumble (physics):** a hybrid in the style of falling-sand games (Noita,
    sandspiel). Grains fly freely with gravity, air drag and wind, but collide against
    a coarse grid. Grains still in the figure make their cells solid, so loose grains
    land on the figure and roll down its sides. Grains at rest pile up and slide on.
    Grains let go slowly at first, then fast. A grain with nothing under it sags loose
    early, and a grain deep inside waits until the sand around it clears.
    - **Pieces:** a few times a second, the code checks which parts of the figure still
      connect to its base, on a coarse grid. A part that is cut off (by the cursor, or as
      the figure wears away) falls as one piece. Where it lands, it stops and crumbles
      within about half a second, bottom first. Parts that float from the start, like the
      planet's moon, are left alone.
    - **Wind:** it picks a side for each crumble, gusts over time, and blows harder
      higher up. It can lift light grains off the top of the pile.
    - **Weight:** each grain has its own weight. Light grains (also the smaller ones)
      drift further, and heavy ones drop straight down.
    - **Slope:** a grain sometimes slides two cells instead of one, so the pile is a
      rough dune rather than a perfect 45° pyramid.
  - **Layout:** the canvas covers the screen, so thrown grains can fly anywhere. The figure
    itself sits over the empty `.figure-slot` element, which the CSS places. If the slot
    moves (scroll, resize), the grains move with it.
  - Each figure is drawn in grey on a hidden canvas. Brighter pixels get more grains,
    which gives the shading. To change a figure, edit its function in `sand.js`.
  - Tuning aids: `?shape=1` starts on a given figure (0 to 3). `?at=2` stops the clock
    2 seconds into the first phase, so you can look at one moment. `?at=4.6` shows the
    finished figure. `?crumble=1` skips the build and starts with the crumble, so
    `?crumble=1&at=3.5` shows the crumble 3.5 seconds in.
  - The head is built from a real statue: *Head of Aphrodite*, 325–100 BCE, Cleveland
    Museum of Art, 1925.736. The photo is CC0 (open access), so no credit is required.
    If the image fails to load, `sand.js` falls back to a drawn profile.
  - The photo needs a steeper brightness curve than the drawn figures (3.2, not 1.7).
    Otherwise the face turns into even noise.
  - Idea from shape-morphing particle demos (a p5.js CodePen) plus falling-sand
    effects. The code is our own.
- **Responsive:** phones show the figure on top and the text below. A phone on its side
  shows them side by side. Desktop has the text on the left and the figure on the right.
  The page scrolls when the content is taller than the screen.
- The page respects `prefers-reduced-motion`: it shows one still figure.

## Tuning (dev panel)

Open the local preview with `?dev` (for example `http://127.0.0.1:8765/?dev`). The panel
only loads on localhost; the live site ignores `?dev`, and `dev.js` is not published
(see `_config.yml`). A panel on the
left has a slider for each value in `SAND.defaults` at the top of `sand.js`: look,
timing, build, cursor and crumble physics.

- Changes apply at once. They are kept in this browser (localStorage), so a reload keeps
  them. The live page, without `?dev`, ignores them and uses the defaults.
- Changed values show in orange. Double-click a row to reset it. "Reset all" clears them.
- "Copy changes" copies the changed values as JSON. To keep them, copy them into
  `SAND.defaults`.
- "Build" and "Crumble" restart a phase, on the figure picked in the list.
- The top line shows frames per second, and the script time per frame. "Page layers"
  turns the lamps and the noise overlay on and off, and can put back the old CSS blur,
  to see what each one costs on this machine.

## Speed

- The grains are drawn with WebGL: all grains in one GPU call, and all streaks in a
  second one. Canvas 2D needed one call per grain (14,000 a frame), which was too slow.
  Canvas 2D stays as a fallback when WebGL is missing (`webgl: 0` in the dev panel forces it).
- The lamps have no CSS blur. A blur over moving children is drawn again every frame;
  that made the animation choppy on large Retina screens. Their soft gradients replace it.
- The canvas draws at 1.5× pixel density at most (`dprCap`), not 2×: that is 44% fewer
  pixels to fill on Retina screens.
- The script takes about 4–7 ms per frame on a laptop (shown in the dev panel).

## Preview

```sh
python3 -m http.server 8765
# open http://127.0.0.1:8765/
```

## Deploy

Any static host works: GitHub Pages, Cloudflare Pages or Netlify. Point the apex
`creativecontrol.ai` at it. Keep the avatar spike on its own subdomain.

## Make a figure from a photo

Pick a photo with a plain background, then:

```sh
magick photo.jpg -crop WxH+0+0 +repage head.png        # crop away anything that is not the subject
swift tools/mask.swift head.png mask.png              # run outside the Claude sandbox: Vision needs the Neural Engine
magick head.png -colorspace Gray -clahe 10x10%+128+2.5 -level 12%,92% -evaluate pow 0.6 grey.png
magick grey.png \( mask.png -threshold 50% -morphology Erode Disk:2 -blur 0x1 \) \
  -alpha off -compose CopyOpacity -composite -trim +repage cut.png
magick cut.png -resize 360x360 -background none -gravity center -extent 360x360 -strip img/figure.png
```

Don't use `-gamma` in the grey step. It switches the image to linear grey, and the
next step then turns it black.
