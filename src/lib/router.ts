import { useEffect, useState } from "react";

/** Tiny history-API router: no dependency, works with Cloudflare Pages' SPA fallback. */
export function usePath(): string {
  const [path, setPath] = useState(() => (typeof window === "undefined" ? "/" : normalize(window.location.pathname)));
  useEffect(() => {
    const onPop = () => setPath(normalize(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export function navigate(to: string) {
  if (to === window.location.pathname) return;
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0 });
}

export function normalize(p: string): string {
  const s = p.replace(/\/+$/, "");
  return s === "" ? "/" : s.toLowerCase();
}

/** Click handler for internal links: lets modified clicks (new tab etc.) through. */
export function linkHandler(to: string) {
  return (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
}
