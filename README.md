<img src="docs/assets/header.png" width="100%" alt="Pixel Surf. A pixel-art surfer rides into the barrel of a breaking wave, with volcanoes on the horizon.">

**A pixel-art surf game for the browser.** Drop down the face, turn hard and
pump for speed before the white water catches you.

An early prototype: one wave, one board and the feel of riding it. No sound or
score yet.

## Quick start

You need Node (built on 26).

```sh
npm install
npm run dev
```

Add `?bot=carver` to the address to watch a bot ride.

## Controls

|          | Steer            | Crouch         | Restart |
| -------- | ---------------- | -------------- | ------- |
| Keyboard | WASD or arrows   | Space or Shift | R       |
| Touch    | Drag on the left | Hold the right |         |
| Gamepad  | Left stick       | A              |         |

Speed comes from pumping: crouch, then let go in the turn. **Tune** opens live
sliders for the wave and board physics.

## Under the hood

- **One wave, defined once.** The physics and the picture read the same shape,
  so the board sits on the water you see.
- **Deterministic physics** at a fixed 120 Hz: the same seed and inputs give the
  same ride.
- **Raw WebGL2** draws the ocean at low resolution in a fixed palette.
  [ply2d](https://github.com/danielwh2/ply2d) draws the surfer and board.
- **Bots tune the game.** Tests check that steering beats holding a line and
  that tapping crouch without timing gains nothing.
- **Small:** about 25 KB gzipped, with one runtime dependency.

## More

- [Development](docs/development.md): checks, project layout and rules to keep
