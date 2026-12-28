import type { MouseEventHandler, ReactNode } from "react";
import { CategoryIcon, type CategoryIconName } from "./CategoryIcon";

/** A titled container for one category: accent colour and icon. */
export function Category({ title, color, icon, size, actions, children }: { title: string; color: string; icon?: CategoryIconName; size?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className={`cat cat--${color} ${size ? `cat--${size}` : ""}`}>
      <header className="cat__head">
        {icon && <CategoryIcon name={icon} />}
        <h2>{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

/** One link inside a category. */
export function LinkRow({ href, onClick, icon, title, blurb, tag }: { href: string; onClick?: MouseEventHandler<HTMLAnchorElement>; icon?: string | null; title: string; blurb?: string; tag?: string }) {
  const external = !/^[/#]/.test(href);
  return (
    <a className="linkrow" href={href} onClick={onClick} {...(external && { target: "_blank", rel: "noopener noreferrer" })}>
      {icon && <img src={icon} alt="" width={32} height={32} loading="lazy" />}
      <span className="linkrow__text">
        <span className="linkrow__title">
          {title}
          {tag && <span className="linkrow__tag">{tag}</span>}
        </span>
        {blurb && <span className="linkrow__blurb">{blurb}</span>}
      </span>
      <span className="linkrow__go" aria-hidden="true">
        {external ? "↗" : href.startsWith("#") ? "↑" : "→"}
      </span>
    </a>
  );
}
