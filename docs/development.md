# Development

## Checks

```sh
npx playwright install chromium   # once
npm run check
```

`check` runs types, lint, unit tests, the build, the download size limit and the
browser tests.

`npm run bots` prints how long each kind of rider lasts. Try a tuning change
before making it:

```sh
npm run bots -- '{"peelSpeed":8}'
```

`?seed=4` in the address repeats one wave.

## Project layout

| Folder       | Job                                                       |
| ------------ | --------------------------------------------------------- |
| `src/sim`    | The wave, the board and the bots. No drawing, no browser. |
| `src/render` | WebGL2 ocean, sky, spray and the surfer.                  |
| `src/input`  | Keyboard, touch and gamepad.                              |
| `src/app`    | The loop, the on-screen text and the Tune panel.          |

## Rules to keep

- The wave MUST be defined only in `src/sim/wave.ts`.
- `src/sim` MUST give the same ride for the same seed, tuning and inputs.
- Only `src/render/rider.ts` MAY import ply2d. The library is new, so it MUST be
  easy to replace.
- Every colour on screen MUST come from the look in `src/render/look.ts`.
- The download MUST stay under 60 KB gzipped.
