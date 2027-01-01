const TOOL_ICONS = {
  import: <path d="M8 2v7.5M4.8 6.5 8 9.7l3.2-3.2M2.5 10.5v3h11v-3" />,
  share: <path d="M8 10V2.3M4.8 5.3 8 2.1l3.2 3.2M5 7.5H3v6h10v-6h-2" />,
  sync: <path d="M13.5 8a5.5 5.5 0 0 1-9.6 3.7M2.5 8a5.5 5.5 0 0 1 9.6-3.7M12.3 1.6v2.9H9.4M3.7 14.4v-2.9h2.9" />,
};

/** Small line icons for the buttons above the planner. */
export const ToolIcon = ({ icon }: { icon: keyof typeof TOOL_ICONS }) => (
  <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {TOOL_ICONS[icon]}
  </svg>
);
