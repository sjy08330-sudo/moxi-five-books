/** Local visual-demo switch. Production uses username sessions backed by Postgres. */
export function isDemoMode() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}

/** Kept for compatibility with old imports; username login is always required. */
export function isAuthRequired() {
  return true;
}
