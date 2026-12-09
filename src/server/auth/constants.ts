/** 30 days absolute; sessions idle for 7 days also expire (enforced in SQL). */
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
/** Sign-in links work once and expire after 15 minutes. */
export const LOGIN_TOKEN_TTL_SECONDS = 15 * 60;
