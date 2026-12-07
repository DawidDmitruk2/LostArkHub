/** News sub-tabs. Kept out of the News page so the app shell can route without loading it. */
export const NEWS_TABS = [
  { path: "/news", label: "Official news" },
  { path: "/news/korea-live", label: "Korea livestreams" },
  { path: "/news/tldr", label: "TL;DR" },
  { path: "/news/balance", label: "Balance patches" },
];

export const NEWS_PATHS = NEWS_TABS.map((t) => t.path);
