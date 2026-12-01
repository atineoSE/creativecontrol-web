# creativecontrol.ai — landing page

A static landing page for CreativeControl. Plain HTML, CSS and a few lines of JS. No build step.

- `index.html` — the page.
- `styles.css` — layout, the three RGB lights, and the logo.
- `main.js` — moves the light a little with the pointer, and sets the year.
- `sand.js` — the sand figures (see below).
- `favicon.svg` — three RGB circles that overlap.

## The design

- **Background:** three blurred lights (red, green, blue) drift on a near-black page.
  Where they overlap they mix like stage light: cyan, magenta, yellow, white.
- **Logo:** "Creative" in a light italic serif. "CONTROL" in wide caps, set under it to
  the right. The logo is drawn three times, once in each colour channel. The channels
  drift out of line and meet again as white.
- **Mission:** "Engineering solutions for the modern artist".
- **Sand figures:** about 9,000 red, green and blue grains (4,500 on phones) build a
  figure from the bottom up, hold it, then crumble. Few grains fall at first, then more
  and more, and they pile up on the ground. Then they rise into the next figure: a
  tower, a Greek statue head, a mountain, a planet. Where grains overlap, the colours
  add up to white.
  - Each figure is drawn in grey on a hidden canvas. Brighter pixels get more grains,
    which gives the shading. To change a figure, edit its function in `sand.js`.
  - Add `?shape=1` to the URL to start on a given figure (0 to 3) when you tune one.
  - Idea from shape-morphing particle demos (a p5.js CodePen) plus falling-sand
    effects. The code is our own.
- The page respects `prefers-reduced-motion`: it shows one still figure.

## Preview

```sh
python3 -m http.server 8765
# open http://127.0.0.1:8765/
```

## Deploy

Any static host works: GitHub Pages, Cloudflare Pages or Netlify. Point the apex
`creativecontrol.ai` at it. Keep the avatar spike on its own subdomain.
