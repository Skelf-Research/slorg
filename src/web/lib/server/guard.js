import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isRequestAllowed } from '../../../lib/access.js';

/**
 * Returns a 403 response unless the request comes from the app's own origin
 * or carries the LORG_API_TOKEN bearer token (for programmatic clients).
 */
export function guard(request, url) {
  const allowed = isRequestAllowed({
    headers: request.headers,
    selfOrigin: url.origin,
    token: env.LORG_API_TOKEN || '',
  });
  return allowed ? null : json({ error: 'Forbidden' }, { status: 403 });
}
