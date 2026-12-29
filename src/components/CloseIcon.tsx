/** The × on remove and close buttons. Drawn, not typed: a text × sits off centre depending on the font and zoom. */
export function CloseIcon() {
  return (
    <svg className="closeicon" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1 1 9 9M9 1 1 9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
