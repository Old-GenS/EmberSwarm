// Movement input: WASD/arrows on desktop, a floating joystick on touch.
// The joystick appears wherever the thumb lands and follows it if dragged past the rim.
import type { Input } from '../sim/world';

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const STICK_RADIUS = 56; // CSS px
const DEAD_ZONE = 0.12;

export class InputController {
  private held = new Set<string>();
  private touchId: number | null = null;
  private baseX = 0;
  private baseY = 0;
  private stickX = 0;
  private stickY = 0;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  /** Set by debug/bot code to override player input. */
  override: (() => Input) | null = null;

  constructor(surface: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (KEYS[e.code]) {
        this.held.add(e.code);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    this.base = document.createElement('div');
    this.base.className = 'stick-base';
    this.knob = document.createElement('div');
    this.knob.className = 'stick-knob';
    this.base.appendChild(this.knob);
    document.body.appendChild(this.base);

    surface.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || this.touchId !== null) return;
      this.touchId = e.pointerId;
      surface.setPointerCapture(e.pointerId);
      this.baseX = e.clientX;
      this.baseY = e.clientY;
      this.stickX = this.stickY = 0;
      this.showStick();
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.touchId) return;
      let dx = e.clientX - this.baseX;
      let dy = e.clientY - this.baseY;
      const d = Math.hypot(dx, dy);
      if (d > STICK_RADIUS) {
        // Drag the base along so reversing direction is instant.
        this.baseX += (dx / d) * (d - STICK_RADIUS);
        this.baseY += (dy / d) * (d - STICK_RADIUS);
        dx = e.clientX - this.baseX;
        dy = e.clientY - this.baseY;
      }
      this.stickX = dx / STICK_RADIUS;
      this.stickY = dy / STICK_RADIUS;
      this.showStick();
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.touchId) return;
      this.touchId = null;
      this.stickX = this.stickY = 0;
      this.base.style.display = 'none';
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
  }

  private showStick(): void {
    this.base.style.display = 'block';
    this.base.style.transform = `translate(${this.baseX - STICK_RADIUS}px, ${this.baseY - STICK_RADIUS}px)`;
    this.knob.style.transform = `translate(${this.stickX * STICK_RADIUS}px, ${this.stickY * STICK_RADIUS}px)`;
  }

  read(): Input {
    if (this.override) return this.override();
    if (this.touchId !== null) {
      const m = Math.hypot(this.stickX, this.stickY);
      if (m < DEAD_ZONE) return { mx: 0, my: 0 };
      return { mx: this.stickX, my: this.stickY };
    }
    let mx = 0;
    let my = 0;
    for (const k of this.held) {
      mx += KEYS[k][0];
      my += KEYS[k][1];
    }
    return { mx, my };
  }

  reset(): void {
    this.held.clear();
    this.touchId = null;
    this.stickX = this.stickY = 0;
    this.base.style.display = 'none';
  }
}
