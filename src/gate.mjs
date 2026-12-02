const ID_PATTERN = /^G-[A-Z0-9]{6,12}$/;

// Ids come from env vars and config files, where a trailing space or newline is easy to leave in.
export const cleanId = (id) => (typeof id === 'string' ? id.trim() : '');

// Analytics runs only on the production deploy and only with a well-formed GA4 id.
// nonVercel is for sites built elsewhere (coffee): it replaces the VERCEL_ENV check.
export function analyticsEnabled({ prod, vercelEnv, id, nonVercel } = {}) {
  if (!prod) return false;
  if (!nonVercel && vercelEnv !== 'production') return false;
  return ID_PATTERN.test(cleanId(id));
}

export const gtagSrc = (id) => `https://www.googletagmanager.com/gtag/js?id=${cleanId(id)}`;
