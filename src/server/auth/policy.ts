export const PASSWORD_MIN = 12;
export const LOCKOUT_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60_000;
export const SESSION_IDLE_MS = 12 * 3_600_000;
export const SESSION_MAX_MS = 7 * 86_400_000;
export const COOKIE_NAME = "ns_staff";

export const SIGN_IN_ERROR =
  "Username or password is not right, or the account is locked. Try again in 15 minutes or ask a colleague.";

export const NO_ACCOUNT_NOTICE =
  "No staff account exists yet. Set ADMIN_USERNAME and ADMIN_INITIAL_PASSWORD on the server, then sign in with them.";
