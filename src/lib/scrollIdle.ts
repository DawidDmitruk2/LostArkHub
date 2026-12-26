const IDLE_MS = 150;

/**
 * Tracks whether anything on the page is being scrolled. The full-screen canvases skip drawing meanwhile:
 * repainting them competes with the scroll for the GPU and makes it stutter (worst in Firefox-based browsers).
 */
export function watchScroll() {
  let lastScroll = -Infinity;
  const onScroll = () => {
    lastScroll = performance.now();
  };
  // Capture: scroll events from inner scrollers don't bubble.
  const opts = { passive: true, capture: true } as const;
  window.addEventListener("scroll", onScroll, opts);
  return {
    scrolling: () => performance.now() - lastScroll < IDLE_MS,
    stop: () => window.removeEventListener("scroll", onScroll, opts),
  };
}
