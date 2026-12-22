# Nishchay Gupta — light blue portfolio

Updated 8 December 2026 for the user's complete redesign request. This direction supersedes the older dark editorial design.

## Visual direction

Light, spacious creative portfolio inspired by the reference's oversized name, central portrait collage, rotated service cards, scrolling visual archive, draggable toolkit and large contact finale. Portfolio artwork and project content are Nishchay's original work. The hero uses an imagegen portrait based on Nishchay's supplied identity photograph, with the reference's turned pose, charcoal ribbed sweater and white cutout edge. Saved as assets/profile/portrait-hero-v2.png; the exact built-in imagegen prompt is in hero-portrait-v2-prompt.txt. Four original blue SVG layers frame it and move independently on scroll. About and footer retain the original photographs.

## Tokens

Paper #F7FAFF; hero #F1F6FF; surface #FFFFFF; blue #2457EB; blue hover #1743C4; ink #11254B; muted #61708D; line #D8E3F2; ice #DCEEFF; azure #6FC7FF. Archivo variable for structure/body, Fraunces italic for editorial accents, Space Mono for metadata. Self-hosted existing fonts. Main container 1320px, fluid gutters24–64px, section space clamp(80px,10vw,144px). Corners18/24/32px and pill999px.

## Interaction direction

Native scrolling with GSAP/ScrollTrigger and the reference's measured motion grammar. Four independent portrait decorations use the original viewport progress formula, translation speed1, rotation1/1.1 and scale2/3. Intro word fade2.1s/stagger.01/scrub1 plus Flip justification scrub1.2; character reveals1.5s/stagger.1/expo.out. Archive blur5→0→5px over the30–70% focus range, independent parallax, rotating decorations and sticky title. Toolkit scatter2s/expo.out with.1–.5s offsets, Draggable resistance.35/edge.75/inertia. Work heading slides horizontally with scrub1. Deck heading scales2→1 over top80%→top30%; deck columns stick at100px with0/50/100/150vh offsets. All section backgrounds blend over.6s; contact/footer text contrast adapts while the background changes. Navigation rolls23px; arrows.4s, fill.3s, cursor15→150px atopacity.25 with.6s power3 follow. Touch receives the complete portfolio and lighter effects. Reduced motion and the motion toggle remove scroll effects and text splits. Visible focus,44px targets, keyboard tabs/modal navigation, Escape close, focus restoration and swipe through deck pages. Preserve all184 gallery entries,10 categories,13 case studies,five multi-page decks.

## Text contrast during color changes

The Visual Archive uses five decorative blue folder images, adapted to a 600px WebP. Source: https://prathamfolio.com/wp-content/uploads/2026/09/Untitled-design-32.png. They occupy separate spaces between collage items so artwork remains unobscured, with scroll-linked translation, rotation and scale. Narrow layouts show only folders in the visible columns.

The Visual Archive's white surface fades into cobalt #2457EB when the toolkit enters the viewport center, then returns to white for Selected Work. Both scroll directions use the reference's 0.6s background transition. Toolkit headings, instructions, reset control and skills copy adapt to the moving background; logo cards keep white surfaces and navy labels. Paused/reduced motion retains the original static pale-blue toolkit.

Hero portrait CSS fade stays opaque through 62%, decreases to 80% alpha at 72% and 28% alpha at 85%, and becomes fully transparent at 94%. The scroll cue uses 12px/600 navy text and a 44px minimum target above the cleared bottom of the portrait. The same fade applies at desktop and mobile widths, including paused motion.

Hero decoration arrangement follows the measured Pratham portrait composition. A square frame around the unchanged painted portrait provides shared coordinates. Desktop anchors: rear-left asterisk18%/45%, width25%; rear-right spark91%/50%, width33%; large front-left loop2%/75.5%, width44%; small front-right orbit89%/92%, width26%. Positions account for each blue asset's transparent bounds and existing scroll offset. Rear/portrait/front z-indices are2/3/4. The fade stays on the portrait alone and existing inner scroll transforms remain intact. Tablet/mobile anchors move inward to fit touch viewports. Hero uses horizontal clipping and visible vertical overflow to preserve complete lower accents.

Transparent-stage copy, including the clients row, uses background-aware foreground tokens. The engine evaluates relative luminance on every background-tween update and selects text colors with at least4.5:1 contrast. Opaque logo cards and artwork retain their own brand colors. The ten toolkit cards, including Canva, Claude and Meta, use self-hosted real brand logos under assets/tools; their sources are recorded in tool-logo-sources.json.

## Sources

index.html and css/styles.css define layout. js/main.js handles rendering/navigation/preferences. js/motion.js and css/motion.css own scroll/text/background choreography and cleanup. js/kinetics.js and css/kinetics.css own hover, cursor, drag and inertia. js/profile-data.js preserves profile copy. js/gallery.js and css/gallery.css own archive browsing and dialogs. js/data.js holds case narratives and references complete archive collections from generated js/gallery-data.js. GSAP3.13.0 plugins are pinned and self-hosted under js/vendor.

## Collection integrity

Deck and carousel stories use explicit, separately named collections with complete source page order. The Decks story opens PayAgency first; Poster Lab opens all eight All In sports posters before the user explicitly selects a separate product poster. Page arrows, keys and swipes remain inside the selected collection. Collection deep links preserve the selected group across refresh. Use scripts/check_collections.cjs and tests/gallery.test.cjs to guard membership, covers, order, boundaries and loading/focus behavior. The PDF renderer removes only consecutive byte-identical output pages. The current archive has 184 entries and 417 frames, including all 19 Univest creatives imported from Behance.
