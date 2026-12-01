# creativecontrol.ai — landing page

A static landing page for CreativeControl. Plain HTML, CSS and a few lines of JS. No build step.

- `index.html` — the page.
- `styles.css` — layout, the three RGB lights, and the logo.
- `main.js` — moves the light a little with the pointer, and sets the year.
- `favicon.svg` — three RGB circles that overlap.

## The design

- **Background:** three blurred lights (red, green, blue) drift on a near-black page.
  Where they overlap they mix like stage light: cyan, magenta, yellow, white.
- **Logo:** "Creative" in a light italic serif. "CONTROL" in wide caps, set under it to
  the right. The logo is drawn three times, once in each colour channel. The channels
  drift out of line and meet again as white.
- **Mission:** "Engineering solutions for the modern artist".
- The page respects `prefers-reduced-motion`.

## Preview

```sh
python3 -m http.server 8765
# open http://127.0.0.1:8765/
```

## Deploy

Any static host works: GitHub Pages, Cloudflare Pages or Netlify. Point the apex
`creativecontrol.ai` at it. Keep the avatar spike on its own subdomain.
