import { linkHandler } from "../lib/router";

/** Shown wherever people can sign in, because that's when the site starts keeping their data. */
export function SignInNote({ onNavigate }: { onNavigate?: () => void }) {
  const link = (to: string, label: string) => (
    <a
      href={to}
      onClick={(e) => {
        linkHandler(to)(e);
        onNavigate?.();
      }}
    >
      {label}
    </a>
  );
  return (
    <p className="muted small signinnote">
      By signing in you agree to the {link("/terms", "terms")}. See what we keep in the {link("/privacy", "privacy policy")}.
    </p>
  );
}
