import type { Input } from '../sim/sim.ts';

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CROUCH = new Set(['Space', 'ShiftLeft', 'ShiftRight']);
const STICK_REACH = 46;

export interface Controls {
  /** Fills in what the player is asking for right now. */
  read: (out: Input) => void;
  onRestart: (run: () => void) => void;
}

const typing = (e: Event): boolean => e.target instanceof HTMLElement && e.target.closest('input, textarea, button, details') !== null;

export const createControls = (surface: HTMLElement): Controls => {
  const held = new Set<string>();
  let restart = (): void => {};
  let stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  let press: number | null = null;
  const any = (keys: Set<string>): boolean => {
    for (const k of keys) if (held.has(k)) return true;
    return false;
  };

  addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyR' && !e.repeat) restart();
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    held.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  // A key released in another window never reports back.
  addEventListener('blur', () => {
    held.clear();
    stick = null;
    press = null;
  });

  // Touch: the left half steers from wherever the thumb lands, and the right half crouches.
  surface.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    surface.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth / 2 && !stick) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    else press = e.pointerId;
  });
  surface.addEventListener('pointermove', (e) => {
    if (stick?.id !== e.pointerId) return;
    stick.dx = (e.clientX - stick.x) / STICK_REACH;
    stick.dy = (stick.y - e.clientY) / STICK_REACH;
    // The base follows a long drag, so changing direction never needs a trip back to the start.
    const far = Math.hypot(stick.dx, stick.dy);
    if (far > 1) {
      stick.x += (stick.dx - stick.dx / far) * STICK_REACH;
      stick.y -= (stick.dy - stick.dy / far) * STICK_REACH;
      stick.dx /= far;
      stick.dy /= far;
    }
  });
  const release = (e: PointerEvent): void => {
    if (stick?.id === e.pointerId) stick = null;
    if (press === e.pointerId) press = null;
  };
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);

  return {
    onRestart: (run) => {
      restart = run;
    },
    read: (out) => {
      out.x = (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
      out.y = (any(UP) ? 1 : 0) - (any(DOWN) ? 1 : 0);
      out.crouch = any(CROUCH) || press !== null;
      if (stick) {
        out.x = stick.dx;
        out.y = stick.dy;
      }
      const pad = navigator.getGamepads?.().find((g) => g?.connected);
      if (!pad) return;
      if (Math.hypot(pad.axes[0], pad.axes[1]) > 0.25) {
        out.x = pad.axes[0];
        out.y = -pad.axes[1];
      }
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) out.crouch = true;
    },
  };
};
