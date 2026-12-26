import { useEffect, useRef } from "react";
import { watchScroll } from "../lib/scrollIdle";

/** Snow stops showing from this moment (local time): 10 February 2027. */
export const SNOW_UNTIL = new Date(2027, 1, 10).getTime();

export const snowActive = (now = Date.now()) => now < SNOW_UNTIL;

interface Flake {
  x: number;
  y: number;
  /** Radius in CSS pixels. */
  r: number;
  speed: number;
  sway: number;
  phase: number;
  alpha: number;
  angle: number;
  spin: number;
  sprite: number;
}

/** Drawn size of each flake sprite (radius, px); flakes are scaled down from it. */
const SPRITE_R = 32;

/** A six-armed snowflake drawn once on its own canvas; `kind` picks the branch pattern. */
function makeSprite(kind: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = SPRITE_R * 2;
  const g = c.getContext("2d")!;
  g.translate(SPRITE_R, SPRITE_R);
  g.strokeStyle = "#ffffff";
  g.lineCap = "round";
  g.lineWidth = 4.5;
  const R = SPRITE_R - 3;
  // Branches along each arm: [distance along the arm, branch length] as fractions of the arm.
  const branches = [
    [[0.45, 0.28], [0.72, 0.2]],
    [[0.35, 0.22], [0.6, 0.3], [0.82, 0.14]],
    [[0.55, 0.36]],
  ][kind % 3];
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i * Math.PI) / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -R);
    for (const [at, len] of branches) {
      const y = -R * at;
      const l = R * len;
      g.moveTo(0, y);
      g.lineTo(-l * 0.8, y - l * 0.6);
      g.moveTo(0, y);
      g.lineTo(l * 0.8, y - l * 0.6);
    }
    g.stroke();
    g.restore();
  }
  if (kind % 3 === 2) {
    g.beginPath();
    g.arc(0, 0, R * 0.16, 0, Math.PI * 2);
    g.fillStyle = "#ffffff";
    g.fill();
  }
  return c;
}

/** Gently falling snow over the page (clicks pass through). Seasonal: gone after SNOW_UNTIL, off with reduced motion. */
export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  const on = snowActive() && typeof window !== "undefined" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!on || !canvas || !ctx) return;

    let flakes: Flake[] = [];
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = performance.now();
    const sprites = [0, 1, 2].map(makeSprite);

    const flake = (y: number): Flake => {
      const r = Math.random() * 2.8 + 2;
      return {
        x: Math.random() * w,
        y,
        r,
        // Bigger flakes look nearer: they fall faster and are brighter.
        speed: 14 + r * 7 + Math.random() * 10,
        sway: Math.random() * 18 + 6,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.45 + ((r - 2) / 2.8) * 0.45,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        sprite: Math.floor(Math.random() * sprites.length),
      };
    };

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      // One canvas pixel per CSS pixel: sharp enough for this, and a quarter of the work of 2x.
      canvas.width = w;
      canvas.height = h;
      const count = Math.min(60, Math.round((w * h) / 30000));
      flakes = Array.from({ length: count }, () => flake(Math.random() * h));
    };

    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.angle += f.spin * dt;
        const x = f.x + Math.sin(t * 0.0006 + f.phase) * f.sway;
        if (f.y > h + f.r) Object.assign(f, flake(-f.r));
        const cos = Math.cos(f.angle) * (f.r / SPRITE_R);
        const sin = Math.sin(f.angle) * (f.r / SPRITE_R);
        ctx.setTransform(cos, sin, -sin, cos, x, f.y);
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(sprites[f.sprite], -SPRITE_R, -SPRITE_R);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    };

    const FRAME_MS = 1000 / 30;
    const loop = (t: number) => {
      if (!snowActive()) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_MS - 1 || scroll.scrolling()) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      draw(t, dt);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    const scroll = watchScroll();
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      scroll.stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [on]);

  return on ? <canvas ref={ref} className="snow" aria-hidden="true" /> : null;
}
