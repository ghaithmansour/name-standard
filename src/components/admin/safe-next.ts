/** Where to go after signing in: only a path inside the staff admin, never another site. */
export function safeNext(raw: string | undefined): string {
  if (!raw || raw.startsWith("//")) return "/admin";
  return raw === "/admin" || raw.startsWith("/admin/") || raw.startsWith("/admin?") ? raw : "/admin";
}
