import { timingSafeEqual } from 'node:crypto';

function tokensMatch(expected, provided) {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(provided));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseOrigins(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
}

/**
 * Decide whether a request to a web API route is allowed.
 *
 * Allowed when it carries the configured bearer token, or when it comes from
 * the app's own origin (or an explicitly allowed origin) as reported by the
 * browser through the Origin / Sec-Fetch-Site headers.
 */
export function isRequestAllowed({ headers, selfOrigin, allowedOrigins = [], token = '' }) {
  const get = (name) => (typeof headers.get === 'function' ? headers.get(name) : headers[name]) || '';

  if (token) {
    const match = get('authorization').match(/^Bearer\s+(.+)$/i);
    if (match && tokensMatch(token, match[1].trim())) return true;
  }

  const origin = get('origin');
  if (origin) {
    return origin === selfOrigin || allowedOrigins.includes(origin);
  }
  return get('sec-fetch-site') === 'same-origin';
}
