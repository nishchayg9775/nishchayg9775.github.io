# MASTER — Design Constitution

Single source of truth for the redesign. Every token, timing, and pattern below is law.
Derived from the redesign brief (2026-07-25) + the existing brand system in `css/styles.css`.

---

## Theses

**Visual thesis** — Ink-black editorial theatre: near-black canvas (`#08080b` family) with paper-white
Archivo grotesk structure, Fraunces italic reserved for emotional emphasis, Space Mono for annotation;
one electric-ultramarine accent used with gallery-label discipline (interactive + live elements only,
never decoration); vast air between acts, dense typography within them; flat sharp-edged surfaces
separated by hairline rules — no cards-for-cards'-sake, no glass, no glow.

**Interaction thesis** — The scroll is the camera: Lenis-damped inertial scroll drives scrubbed GSAP
timelines — masked line/char reveals, layered parallax depth (max 3 planes), sticky acts that pin
while their story plays; direct interactions answer in 200–400ms with expo/power3-out curves; hovers
are magnetic and optical (translate ≤ 6px, scale ≤ 1.04, no color inversion); **forbidden: bounce and
elastic eases, autoplay without a working pause, entrances without exits, abrupt cuts, glow, parallax
on compact/touch, any scroll-hijack that changes scroll length after layout.**

Named assumptions (correct me if wrong):
1. Brand identity (type trio, ink palette, blue accent) is kept — elevation through discipline, not replacement.
2. Light theme remains supported; the cinematic grade is tuned dark-first.
3. No Three.js/WebGL — the brief allows it "only if it genuinely improves the experience"; a 117 MB
   image portfolio earns depth via transform planes at zero bundle/GPU cost instead.

---

## Color (unchanged palette, new usage law)

| Token | Dark | Role |
|---|---|---|
| `--bg / --bg-2 / --bg-3` | `#08080b / #0e0e13 / #14141b` | Canvas planes: page / act / exhibit |
| `--text / --text-2 / --text-3` | `#f2f4f8 / #97a0b3 / #767e90` | Voice / support / whisper |
| `--line / --line-strong` | white @ 11% / 22% | Hairline architecture |
| `--accent` | `#3b76ff` | **Interactive + live only**: links, focus, cursor, progress, selection, active states |

Law: accent never appears on static decoration. If it doesn't respond or report, it isn't blue.

## Typography

Families unchanged. Scale evolves for cinema + legibility:

- Display (H1/footer giant): Archivo 780, `clamp(2.2rem, 8vw, 8.5rem)`, line 0.92, track −.03em
- Act titles (H2): existing `--type-h2-size`, Fraunces `<em>` for the emotional word
- **Floors raised (audit fix)**: label ≥ 10px, caption ≥ 11px, support ≥ 12px. No component may
  multiply a type token below its floor.
- Rhythm: `--type-space-label-heading` / `--type-space-heading-copy` kept as the two sanctioned gaps.

## Spacing

Base unit 8px. Act padding: `clamp(96px, 14vh, 180px)` vertical between sections (was ~80-120).
Exhibit gutter: existing `--gutter`. Container: 1500px unchanged.

## Motion tokens (added to `:root`)

```css
--ease-out:  cubic-bezier(0.22, 1, 0.36, 1);   /* existing — UI answers */
--ease-expo: cubic-bezier(0.16, 1, 0.3, 1);    /* existing — entrances */
--ease-cine: cubic-bezier(0.65, 0.05, 0, 1);   /* NEW — masks, curtains, camera moves */
--dur-fast: 0.28s;  --dur: 0.55s;  --dur-slow: 0.9s;  --dur-cine: 1.25s;
```

JS grammar: stagger unit 0.055s (chars 0.018s), reveal travel 26px (text) / 8% (media),
scrub smoothing 0.8–1.2, pin only on `(min-width:1101px) and (prefers-reduced-motion: no-preference)`.

## Motion patterns (the only sanctioned entrances)

1. **Mask reveal** — text rises 110% from inside an overflow-clipped line; `--ease-cine`.
2. **Curtain** — media revealed by inset clip-path retreating; image inside counter-scales 1.08→1.
3. **Drift** — whole blocks translate 26px + fade; `--ease-expo`; stagger 0.055.
4. **Scrub plane** — parallax layers move at 0.85×/1×/1.12× scroll rate; desktop fine-pointer only.
5. **Draw** — hairlines scaleX 0→1 from left; numerals count; `--ease-cine`.

Exits mirror entrances at 0.6× duration. Nothing vanishes at cut.

## Interactive states (5-state rule)

Every interactive element defines: default / hover (magnetic ≤6px or optical ≤1.04) /
focus-visible (2px accent outline, offset 3, never removed) / active (scale .97, 120ms) /
disabled (40% opacity, no pointer). Touch targets ≥ 44px on coarse pointers.

## Accessibility contract

`prefers-reduced-motion: reduce` ⇒ Lenis off, all scrubs/pins off, content fully visible statically,
real values in HTML (never zeros), autoplay off. The motion-pause toggle stops **every** ambient
movement (marquee, coverflow, rails, canvas field). WCAG AA contrast minimums hold in both themes.

## Performance contract

Transform/opacity only in animation; no layout properties. `will-change` applied by JS just-in-time,
removed on rest. One `requestAnimationFrame` owner (gsap ticker) — Lenis rides `gsap.ticker`.
Initial payload budget unchanged (~1 MB); Lenis adds 17 KB. 60fps scrub verified in DevTools.

## Section direction (implementation order)

1. **Hero** — the cold open: char-masked headline assembly, scroll-scrubbed exit (drift + 4px blur),
   2-plane mouse parallax, magnetic CTA, scroll cue that dies on first scroll.
2. **About** — the origin story: portrait pinned, three chapters crossfade past it, chapter numerals count.
3. **Featured work** — the case files: full-bleed curtain reveals, inner image counter-scale,
   editorial meta column drifts in, hairline draws between files.
4. **Gallery** — the archive: rails gain plane depth on scroll; hover lifts + cursor "View".
5. **Services/Process/Skills** — the method: draw-pattern hairlines, staggered ledger rows.
6. **Experience** — the ledger: timeline draws itself, years scrub-drift.
7. **Testimonials/Clients** — word of mouth: quote mask reveals.
8. **Contact/Footer** — the finale: giant name assembles per-char on scroll, magnetic mail CTA.
9. **Global** — cursor follower states, nav hide/reveal + progress hairline, act transitions.
