export const getDefaultSessionTimeoutMs = () => {
  const envMins =
    typeof import.meta !== 'undefined' && import.meta.env
      ? Number(import.meta.env.VITE_SESSION_TIMEOUT_MINUTES)
      : NaN;
  return Number.isFinite(envMins) && envMins > 0 ? envMins * 60 * 1000 : 60 * 60 * 1000;
};

/** Decode the JSON payload from a JWT without verifying its signature. */
export const decodeJwtPayload = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof atob === 'function'
        ? atob(padded)
        : globalThis.Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Compute an absolute expiry timestamp (ms) bounded by both the JWT exp
 * (when present) and the client-side session timeout cap.
 */
export const resolveSessionExpiry = (
  userData,
  now = Date.now(),
  maxTtlMs = getDefaultSessionTimeoutMs()
) => {
  const candidates = [now + maxTtlMs];

  const explicitExpiry = Number(userData?.expiresAt);
  if (Number.isFinite(explicitExpiry) && explicitExpiry > 0) {
    candidates.push(explicitExpiry);
  }

  const jwt = decodeJwtPayload(userData?.token);
  if (jwt && Number.isFinite(Number(jwt.exp))) {
    candidates.push(Number(jwt.exp) * 1000);
  }

  return Math.min(...candidates);
};

/**
 * Return the timestamp (ms) at which a stored session expires, or null if
 * the session lacks valid timing metadata (e.g. legacy persisted login).
 */
export const getStoredSessionExpiresAt = (
  parsed,
  maxTtlMs = getDefaultSessionTimeoutMs()
) => {
  if (!parsed || typeof parsed !== 'object') return null;

  const jwt = decodeJwtPayload(parsed.token);
  const jwtExpMs = jwt && Number.isFinite(Number(jwt.exp)) ? Number(jwt.exp) * 1000 : null;
  const storedExpiresAt = Number(parsed.expiresAt);

  if (Number.isFinite(storedExpiresAt) && storedExpiresAt > 0) {
    return jwtExpMs !== null ? Math.min(storedExpiresAt, jwtExpMs) : storedExpiresAt;
  }

  // Legacy session saved before expiresAt was stored: honor recent JWT iat only within maxTtlMs
  if (jwt && Number.isFinite(Number(jwt.iat))) {
    const iatExpiry = Number(jwt.iat) * 1000 + maxTtlMs;
    return jwtExpMs !== null ? Math.min(iatExpiry, jwtExpMs) : iatExpiry;
  }

  return null;
};

/** Validate whether a stored `myzon_user` object is still within its expiry window. */
export const isStoredSessionValid = (
  parsed,
  now = Date.now(),
  maxTtlMs = getDefaultSessionTimeoutMs()
) => {
  if (!parsed || typeof parsed !== 'object') return false;
  if (parsed.email === 'sanjeev@example.com' || parsed.name === 'Sanjeev') return false;

  const expiresAt = getStoredSessionExpiresAt(parsed, maxTtlMs);
  if (expiresAt === null) return false;
  return expiresAt > now;
};
