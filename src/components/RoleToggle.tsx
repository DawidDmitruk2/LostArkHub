import type { Role } from "../lib/planner";

/** Small pill that switches a support-capable character between Support and DPS. */
export function RoleToggle({ role, onChange, name }: { role: Role; onChange: (r: Role) => void; name: string }) {
  const next: Role = role === "support" ? "dps" : "support";
  return (
    <button
      type="button"
      className={`rolebtn rolebtn--${role}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange(next);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={`${name} plays ${role === "support" ? "support" : "DPS"}. Switch to ${next === "support" ? "support" : "DPS"}`}
      title={`Switch to ${next === "support" ? "support" : "DPS"}`}
    >
      {role === "support" ? "Support" : "DPS"}
    </button>
  );
}
