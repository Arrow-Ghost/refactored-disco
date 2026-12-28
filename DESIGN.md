# AgentiX design system

## Idea

The site is one physical object: a pinscreen, the pin-art toy at the size of a wall. Tens of
thousands of metal pins fill the window. A hidden 3D scene behind the board pushes through them,
so every industry appears as live relief. The cursor presses pins. Text presses pins too: wherever
copy sits, the board sinks to make room. That rule is what keeps the copy readable.

References studied on 21st.dev: Spline's hero (one lit 3D scene as the whole first screen), the 3D
Curved Carousel (one item in focus at a time) and Role Filter Chips (count on every chip, live
total, clear). Structure only; no styling was taken from them.

## Color

Each industry is one saturated world with four roles. There is no neutral page background and no
black. Values live in `src/content/industries/*.json`; the hero palette is in `src/lib/catalogue.ts`.

| Role   | Used for                                              |
| ------ | ----------------------------------------------------- |
| `deep` | Pressed pins, page background, text on filled buttons |
| `mid`  | Pins at rest, the body of the object                  |
| `tip`  | Raised pins, all text, filled buttons                 |
| `rim`  | Second light on the board, "in progress" dot, focus   |

Text is always `tip` on `deep` (at least 8:1). Never place text on `mid`.

## Typography

- Sofia Sans Extra Condensed, 800: headings only, set very large and tight (line height 0.84), like
  a film poster's title.
- Sofia Sans, 400 to 650: everything else. Body 18px, line height 1.5, up to 60 characters.
- Scale: 15, 18, 22, 32, then fluid display 56 to 176.
- Sentence case everywhere. No tracked-out capitals, no labels above headings.

## Space and shape

- 4px base: 8, 12, 16, 24, 32, 48, 64. Page gutter 20 to 56.
- Radius: 999px for controls (the pin is round), 0 for everything else. No shadows; depth belongs
  to the board.

## Motion

- Pins are springs. Everything on the board moves through them, nothing cuts.
- Scroll dollies one continuous camera; between industries it dives to a grazing angle.
- A white light traces the window's edge as you scroll: top middle, clockwise, and back to top middle at the end.
  It replaces the scrollbar.
- Back to top clears the page, unwinds the light and replays the opening. The board goes straight to the hero, so the
  ten industry colours never flash past.
- The industry menu previews each industry on the board.
- Interface motion is limited to colour and opacity, 150 to 250ms.
- `prefers-reduced-motion`: the camera stays still, objects stop turning, scenes settle at once.

## Imagery and icons

No photos, no emoji. The only icon is one arrow (`src/components/Arrow.astro`). The board is the imagery.
