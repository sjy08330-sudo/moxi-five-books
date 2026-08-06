/** Runtime switches. The default is a friction-free, browser-local writing mode. */
export function isDemoMode() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}

/** Enable only when an email delivery provider and Neon Auth are configured. */
export function isAuthRequired() {
  return process.env.AUTH_REQUIRED === "true";
}
