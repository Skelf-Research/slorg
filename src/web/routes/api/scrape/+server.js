import { error, json } from '@sveltejs/kit';
import { JSDOM } from 'jsdom';
import { guard } from '$lib/server/guard.js';
import { safeFetchText, UnsafeUrlError } from '../../../../lib/safe-fetch.js';

const MAX_CONTENT_CHARS = 200_000;

export async function POST({ request, url: requestUrl }) {
  const denied = guard(request, requestUrl);
  if (denied) return denied;

  const { url } = await request.json();

  if (!url || typeof url !== 'string') {
    throw error(400, 'URL is required');
  }

  try {
    const html = await safeFetchText(url);
    const dom = new JSDOM(html);
    const content = (dom.window.document.body?.textContent || "").slice(0, MAX_CONTENT_CHARS);

    return json({ content });
  } catch (err) {
    if (err instanceof UnsafeUrlError) {
      throw error(400, 'URL is not allowed');
    }
    console.error('Scraping error:', err);
    throw error(500, 'Failed to scrape the webpage');
  }
}
