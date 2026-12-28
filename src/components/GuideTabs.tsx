import { linkHandler } from "../lib/router";

const TABS = [
  { path: "/guides", label: "Systems" },
  { path: "/builds", label: "Class builds" },
];

/** Switches between the two halves of the Guides tab. */
export function GuideTabs({ path }: { path: string }) {
  return (
    <nav className="subtabs" aria-label="Guides">
      {TABS.map((t) => (
        <a key={t.path} href={t.path} onClick={linkHandler(t.path)} className="subtab" aria-current={path === t.path ? "page" : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}
