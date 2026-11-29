# Pertorna website

The public website for Pertorna, published with GitHub Pages at
<https://fabian-kir.github.io/pertorna-website/>. It is a static Vite site with no backend, no
credentials, no Spline project and no manual 3D editing. Its automatically playing, 52-second 3D
film illustrates the intended product experience, not a completed customer workflow.

## Run it

```bash
npm ci
npm run dev -- --port 4173
```

Open `http://127.0.0.1:4173/`. `npm run build` creates the static site in `dist/`;
`npm run preview -- --port 4173` serves that build. Node 22.12+ or 24+ is required by Vite.
`http://127.0.0.1:4173/?t=27` opens the film frozen at second 27, for looking at one frame.
`npm run onefile` ([`onefile.mjs`](onefile.mjs)) writes `onefile/pertorna.html`: the whole
site as one file of about 1 MB, with the stylesheet, all script including the film, the typeface, the
icon and the third-party notices inside it. It opens from a folder by a double click and asks the
network for nothing; the folder is not tracked. Beside it the command copies `impressum.html` and
`datenschutz.html` from `public/`; they link back to `index.html`, so a folder handed on as a
site needs `pertorna.html` renamed to `index.html`.

## Impressum and privacy policy

[`public/impressum.html`](public/impressum.html) (the Impressum under § 5 DDG) and
[`public/datenschutz.html`](public/datenschutz.html) (the privacy policy, which names GitHub
Pages as the host) are pages of their own, German first with an English version below, linked
from the footer. Each is self-contained: its styles are inline and it fetches no font, script or
picture. Vite copies them to the site's root unchanged, so every link in them is relative
(`index.html`, `impressum.html`, `datenschutz.html`) and works under `/pertorna-website/` as well
as on a domain of its own.

## Publishing

Every push to `main` publishes the site: [`.github/workflows/pages.yml`](.github/workflows/pages.yml)
runs `npm ci` and `npm run build` and deploys `dist/` to GitHub Pages. It can also be started by
hand from the repository's Actions tab. The repository's Pages source must be set to
**GitHub Actions** (Settings › Pages › Build and deployment › Source).

The site is served from `/pertorna-website/`, not from `/`, so the workflow builds with
`--base` set to the path GitHub Pages reports (`base_path` from `actions/configure-pages`).
Vite applies that path to the script, the stylesheet, the icon, the typeface and the film's chunk.
A link that Vite does not rewrite, such as an `<a href>` to a file in `public/`, has to be
relative (`third-party-notices.txt`, not `/third-party-notices.txt`), or it points outside the
site. With a custom domain set in the Pages settings, the reported path is empty and the next
deploy builds for `/` without a change to the workflow.

## How it is built

[`src/scene.js`](src/scene.js) builds the whole set in Three.js: an office with no
walls on a slab floating in space, Luca, the laptop, the glass task windows, the proposal card and
the pebble, and the furnishing around them: a rug, plants, a walnut sideboard. Below the slab a
planet's horizon, drifting rocks and two smaller slabs make the space it floats in. The look
follows the Mac app: graphite space, porcelain furniture, glass for everything that floats. The camera is the `SHOTS` list, each key an orbit around a target; the task windows
hang on one invisible wall (`WALL`) and are laid out flat on it.
[`src/film.js`](src/film.js) holds the film's length, the seven beats, `sceneTime`
(the scene is choreographed on its own clock, and the assistant's part plays at half speed so it
can be followed step by step; `?t=` and everything in `film.js` are in seconds of the film) and `isWide`,
the one test that decides the framing: a wide frame keeps the captions in its top left corner and
the action right of centre, any other frame runs the captions across the top with the action
below. The scene frames its shots by it and the page script marks the film with `data-frame` for
the stylesheet, so a shot that is changed has to leave that corner to open space.
[`src/main.js`](src/main.js) runs the clock, the typed captions (a phrase in
`<em class="mark">` stays on one line and lights up once typed; the caption before stays as a grey
row above the new one), the mouse that leans the camera a few degrees, the note for the sign behind Luca (the
working-week chart, whose slices and source are `WORKWEEK` in `film.js`: pointing at the sign
lists them, a click opens the study), the pebble's hand-over (at the end of the film the pebble
flies to the bottom right corner of the screen, where a fixed one takes over and stays down the
page; it also shows whenever the film is scrolled away; and it leaves the corner for any element
marked `data-pebble-slot` that scrolls onto the screen, and comes home when that leaves: a plain
slot it jumps into, a `data-pebble-slot="back"` slot it dives behind and grows into, as the body
that floats behind a group of glass, at the two `data-pebble-slot="pair"` marks of the
founders it splits in two, and at the `data-pebble-slot="lock"` place under the headline of the
limits it turns into a padlock once it has landed and back into a pebble on the way out:
[`src/lock.js`](src/lock.js) morphs one outline, the pebble's and the lock's each
measured as a distance from the same middle in 360 directions and mixed, with the shackle's opening
and the keyhole coming last; the lock's paint and the still lock for a page without scripts are the
inline drawing in that place in `index.html`), the pause and
replay button, the segmented progress bar that jumps to a beat, off-screen suspension, reduced
motion (one fixed shot, no autoplay) and the fallback when WebGL fails. The film takes one
viewport; ordinary scrolling reaches the rest of the page immediately.
The film starts at the screen's full sharpness and gives some of it up only while frames are being
dropped: first the buffer the glass bends, then the pixel ratio, and back up after a calm spell
(`SHARPNESS` and `pace` in `scene.js`, fed with the frame times by `main.js`). After the first frame
every material is compiled in the background (`warm`), and the pebble's light stays in the scene at
intensity 0 while the pebble is away, so nothing that appears later holds a frame.
[`src/page.js`](src/page.js) is everything below the film that answers the visitor.
The page continues the film's space: a starfield behind the sections that drifts slower than the
text, glass panes (`.pane`) whose rim catches the pointer, the pebble as the body behind each
group of panes (sharp beside the glass, frosted and dimmed through it), and the planet's horizon
in the footer, which rises behind the last two panes. Nothing fades in on scroll and nothing glows.
The sky and the planet carry a still grain, faint in the film (about 4 %, `GRAIN` in `scene.js`)
and about 15 % on the page (`--grain` and `--grain-space` in the stylesheet), so their long dark gradients do not
show as steps.
[`src/glass.js`](src/glass.js) makes the panes and the bars of the working week
real glass in Chromium: per element it works out, by Snell's law, how the rounded rim bends what
is behind it, writes that into a displacement map and applies it as an SVG filter through
`backdrop-filter: url(...)`, so the rim is clear and bends the pebble while the flat stays frosted
for the text; other browsers keep the stylesheet's blur. Chrome sends a filter's images along with
every frame that draws the pane, so the map and the rim light are cut as a nine-slice (four corners,
a strip per side, a flat middle), and a pane that cannot be seen gives its filter up. For the same
reason the endless animations (the pebble's float, the caption's cursor, the floating sheets) rest
while they cannot be seen. The
elements marked `data-lean` (the three sheets of work, the frames beside the four steps, and
every pane that stands by itself) turn a little towards the pointer; the working-week bar is drawn from `WORKWEEK`; the four steps play by
themselves until one is picked, and each shows its own glass frame (the frame for Propose
repeats the flow on the film's card: `STEPS` and the receipts in `scene.js`). With reduced motion, or with
scripts off in the built site, the page is complete and stands still. The sections share one inset
(`--gutter`) and one twelve-column grid (`.grid`); only the stage, the two promises, the questions
and the two ways to start are glass, the rest is open text on ruled lists. Copy is in
[`index.html`](index.html); styles are in
[`src/style.css`](src/style.css), with one typeface, Manrope, served from
`public/fonts/`. Contact links use `fabian@kirschenmann.eu`.

## License

Copyright © 2026 Fabian Kirschenmann. All rights reserved. The source is public so that GitHub
Pages can serve it; that grants no licence to reuse it. The third-party components the site ships
(Three.js, the Manrope typeface) keep their own licences, listed in
[`public/third-party-notices.txt`](public/third-party-notices.txt).
