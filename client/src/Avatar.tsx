import type { User } from "../../shared/types.ts";

export function Avatar({ user }: { user: User }) {
  const initials = user.name.split(" ").map((part) => part[0]).join("").slice(0, 2);
  return <span className="avatar" style={{ background: user.color }} aria-hidden="true">{initials}</span>;
}
