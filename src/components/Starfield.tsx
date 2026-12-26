import { useEffect, useRef } from "react";
import { watchScroll } from "../lib/scrollIdle";

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  twinkle: number;
}

/** Slowly drifting, twinkling star field drawn on a fixed canvas behind the page. */
export function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stars: Star[] = [];
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      // One canvas pixel per CSS pixel: sharp enough for this, and a quarter of the work of 2x.
      canvas.width = w;
      canvas.height = h;
      const count = Math.round((w * h) / 7000);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() < 0.9 ? Math.random() * 0.9 + 0.3 : Math.random() * 0.8 + 1.1,
        speed: Math.random() * 6 + 2,
        phase: Math.random() * Math.PI * 2,
        twinkle: Math.random() * 1.5 + 0.5,
      }));
      if (reduced) draw(0, 0);
    };

    // Stars are batched into one path per colour and brightness step: ~16 fills a frame instead of one per star.
    const LEVELS = 8;
    const COLORS = ["#dbe4ff", "#f3e2b5"];
    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, w, h);
      const paths = COLORS.map(() => Array.from({ length: LEVELS }, () => new Path2D()));
      for (const s of stars) {
        s.y -= s.speed * dt;
        s.x += s.speed * 0.25 * dt;
        if (s.y < -2) s.y = h + 2;
        if (s.x > w + 2) s.x = -2;
        const k = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.001 * s.twinkle + s.phase);
        const p = paths[s.r > 1.1 ? 1 : 0][Math.min(LEVELS - 1, Math.floor(k * LEVELS))];
        p.moveTo(s.x + s.r, s.y);
        p.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      }
      paths.forEach((byLevel, c) => {
        ctx.fillStyle = COLORS[c];
        byLevel.forEach((p, i) => {
          ctx.globalAlpha = reduced ? 0.32 : 0.15 + 0.3 * ((i + 0.5) / LEVELS);
          ctx.fill(p);
        });
      });
      ctx.globalAlpha = 1;
    };

    // The drift is slow, so 30 fps looks the same as 120/144 and costs a fraction of it.
    const FRAME_MS = 1000 / 30;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_MS - 1 || scroll.scrolling()) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      draw(t, dt);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    const scroll = watchScroll();
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    if (!reduced) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      scroll.stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
