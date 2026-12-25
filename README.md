# Nishchay Gupta — Portfolio

Static single-page portfolio built with plain HTML, CSS and JavaScript. GSAP and ScrollTrigger are self-hosted; there is no frontend build step.

The December 2026 redesign uses a light blue visual system, the original portfolio content and a transparent portrait collage. It includes 184 archive entries, 22 multipage sets, 417 frames and 13 project stories. See `MASTER.md` for the current design direction.

## Run locally

```sh
npm run serve
```

Then open <http://localhost:4173>.

## Project structure

- `index.html` — page structure and content
- `css/styles.css` — global tokens, responsive layouts and component styles
- `js/main.js` — page rendering, responsive navigation, portfolio tabs, draggable tools and motion controls
- `js/motion.js` and `css/motion.css` — reference-based viewport effects, SplitText/Flip text animation, sticky presentation stages and background transitions
- `js/kinetics.js` and `css/kinetics.css` — rolling navigation, button arrows, cursor follower and draggable toolkit inertia
- `js/profile-data.js` — original profile, service, process, career and testimonial copy
- `js/gallery.js` and `css/gallery.css` — filtered archive, full-frame gallery and case-study dialogs, keyboard/swipe navigation and deep links
- `js/data.js` — hand-edited featured case-study content
- `js/gallery-data.js` — generated gallery manifest; do not edit by hand
- `js/vendor/` — pinned GSAP and ScrollTrigger browser bundles
- `assets/fonts/` — self-hosted WOFF2 fonts
- `assets/profile/` — hero and About portraits
- `assets/profile/portrait-hero-v2.png` — imagegen portrait with Nishchay's identity, a reference-inspired side pose and transparent cutout; exact prompt in `hero-portrait-v2-prompt.txt`
- `assets/decor/` — four independent original blue SVG layers for the hero collage
- `assets/tools/` — ten self-hosted brand logos, including Canva, Claude and Meta; provenance is recorded in `tool-logo-sources.json`
- `assets/work/` — curated case-study imagery
- `assets/gallery/` — generated, optimized gallery images and thumbnails
- `assets/Nishchay_Gupta_Resume.pdf` — downloadable résumé
- `Portfolio/` — optional local raw source tree; Git-ignored and absent from this deployment copy
- `scripts/build_gallery.py` — refreshes optimized gallery output and removes stale files
- `scripts/check_assets.py` — checks missing references, raw-source leaks and deploy orphans
- `scripts/check_collections.cjs` — checks reviewed collection membership, source order, cover alignment, actual image dimensions and adjacent duplicates
- `tests/gallery.test.cjs` — dependency-free viewer regression tests for collections, navigation boundaries, routes, loading and focus
- `requirements.txt` — Python dependencies for gallery maintenance

## Updating the gallery

Selected stories that include decks or carousels use `collections` in `js/data.js`. Each group references complete items from `js/gallery-data.js` by ID. Keep multipage items in separate groups, preserve their original page order, and use the first collection's cover for the story card. Stories containing standalone artwork can retain a curated `gallery` with the card image first.

After changing a story’s title, summary or cover in `js/data.js`, run `npm run build:stories` to refresh the project cards in `index.html`. The cards ship as HTML on GitHub Pages without a build step on the host.

The viewer's Collection selector switches groups explicitly. Page arrows, arrow keys and swipes stop at the selected collection's edges; they never advance into a different story or deck. The PDF builder removes only consecutive byte-identical rendered pages, preserving later cover reuse and all other page order.

Install the gallery tooling once:

```sh
python -m pip install -r requirements.txt
```

Then:

1. Restore or create the local `Portfolio/` source tree with the expected category folders.
2. Add, replace or remove the raw portfolio files.
3. Run `npm run build:gallery`.
4. Run `npm run check`.
5. Update the `gallery-data.js` query version in `index.html` when deploying.

The gallery builder is an optional maintenance tool. It requires a local `Portfolio/` source tree, refreshes changed outputs, regenerates the data manifest and prunes generated images that are no longer referenced. Published imports such as the 19 Univest Behance creatives are recorded in `scripts/gallery-imports.json` and retained during rebuilds.

## Deploying

GitHub Pages serves the tracked files directly from the repository. The raw `Portfolio/` source tree is not included; runtime code only uses optimized files under `assets/`. Always run `npm run check` before publishing.

## Deep links

- `#g/<item-id>` opens a gallery item in the lightbox
- `#case/<study-id>` opens a featured case study
- `#case/<study-id>/<collection-number>` opens another collection within a story (1-based; for example, `#case/decks/2` opens Oman)
