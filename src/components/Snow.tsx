import { useEffect, useRef } from "react";

/** Snow stops showing from this moment (local time): 10 February 2027. */
export const SNOW_UNTIL = new Date(2027, 1, 10).getTime();

export const snowActive = (now = Date.now()) => now < SNOW_UNTIL;

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
  alpha: number;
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

    const flake = (y: number): Flake => {
      const r = Math.random() * 1.8 + 0.7;
      return {
        x: Math.random() * w,
        y,
        r,
        // Bigger flakes look nearer: they fall faster and are brighter.
        speed: 18 + r * 16 + Math.random() * 10,
        sway: Math.random() * 18 + 6,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.35 + (r / 2.5) * 0.45,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(160, Math.round((w * h) / 12000));
      flakes = Array.from({ length: count }, () => flake(Math.random() * h));
    };

    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      for (const f of flakes) {
        f.y += f.speed * dt;
        const x = f.x + Math.sin(t * 0.0006 + f.phase) * f.sway;
        if (f.y > h + 4) Object.assign(f, flake(-4));
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const FRAME_MS = 1000 / 30;
    const loop = (t: number) => {
      if (!snowActive()) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_MS - 1) return;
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

    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [on]);

  return on ? <canvas ref={ref} className="snow" aria-hidden="true" /> : null;
}
