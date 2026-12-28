# refactored-disco

Live at [agentix-models.vercel.app](https://agentix-models.vercel.app).

The AgentiX website: 60 AI models in 10 industries, shown on a live 3D pin-art board.

Tens of thousands of metal pins fill the screen. A hidden 3D scene pushes through them from behind, so each industry
appears as moving relief. The cursor or a finger presses the pins, and text pushes them flat to make room for itself.

## Run it

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # type-checks, then builds to dist/
```

Needs Node 22.12 or newer.

## Add or change models

Each industry is one file in `src/content/industries/`. To add a model, add an entry to `models`:

```json
{
  "id": "ZAF061",
  "name": "Your model",
  "description": "What it does, in one sentence.",
  "method": "Computer Vision",
  "status": "In Progress",
  "url": "https://your-app.example"
}
```

- `status` is `In Progress`, `Planned` or `Live`.
- `url` is optional. When it is set, the model's page shows an "Open the app" button.
- `method` must be one of the seven in `src/lib/catalogue.ts`. It decides how the pins move for that model.

Counts, filters and navigation update on their own, and the build fails with a clear message if a field is wrong.

To add an industry, copy one of the files, set `order`, `palette` and `shape`. New shapes go in `src/board/shapes.ts`.

## How the board works

| File                   | What it does                                                                     |
| ---------------------- | -------------------------------------------------------------------------------- |
| `src/board/shapes.ts`  | The ten objects, built from code. No model files to download.                     |
| `src/board/shaders.ts` | Height pass, one spring per pin, shadows, pin material, one pattern per AI method |
| `src/board/board.ts`   | Camera, layout, pointer, transitions, quality scaling                            |
| `src/scripts/main.ts`  | Scroll, model details, filters                                                      |
| `DESIGN.md`            | Colour, type and motion rules                                                    |

The board picks its pin count for the device and lowers it if frames run slow. It stops drawing when it is off screen.
Without WebGL the page still works as plain HTML, and `prefers-reduced-motion` keeps the camera still.
