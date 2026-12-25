import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MiB
export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_MAX_REDIRECTS = 3;

export class UnsafeUrlError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

const BLOCKED_V4 = [
  ['0.0.0.0', 8], // "this" network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local (includes cloud metadata)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved + broadcast
].map(([base, bits]) => [ipv4ToInt(base), bits]);

function isBlockedIPv4(ip) {
  const value = ipv4ToInt(ip);
  return BLOCKED_V4.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (value & mask) === (base & mask);
  });
}

function expandIPv6(ip) {
  let addr = ip.toLowerCase().split('%')[0];
  // Embedded IPv4 tail (e.g. ::ffff:1.2.3.4)
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = ipv4ToInt(v4[1]);
    addr = addr.slice(0, -v4[1].length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }
  const [head, tail] = addr.split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail !== undefined && tail !== '' ? tail.split(':') : [];
  const fill = addr.includes('::') ? 8 - headParts.length - tailParts.length : 0;
  const parts = [...headParts, ...Array(fill).fill('0'), ...tailParts];
  return parts.map((p) => parseInt(p || '0', 16));
}

function isBlockedIPv6(ip) {
  const p = expandIPv6(ip);
  if (p.length !== 8 || p.some((x) => Number.isNaN(x))) return true;
  const allZeroPrefix = p.slice(0, 5).every((x) => x === 0);
  // ::ffff:a.b.c.d (IPv4-mapped) and ::a.b.c.d (IPv4-compatible)
  if (allZeroPrefix && (p[5] === 0xffff || p[5] === 0)) {
    if (p[5] === 0 && p[6] === 0 && (p[7] === 0 || p[7] === 1)) return true; // :: and ::1
    const v4 = `${p[6] >> 8}.${p[6] & 0xff}.${p[7] >> 8}.${p[7] & 0xff}`;
    return isBlockedIPv4(v4);
  }
  // NAT64 well-known prefix 64:ff9b::/96 embeds an IPv4 address
  if (p[0] === 0x64 && p[1] === 0xff9b && p.slice(2, 6).every((x) => x === 0)) {
    const v4 = `${p[6] >> 8}.${p[6] & 0xff}.${p[7] >> 8}.${p[7] & 0xff}`;
    return isBlockedIPv4(v4);
  }
  if ((p[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((p[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((p[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((p[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (p[0] === 0x2001 && p[1] === 0x0db8) return true; // documentation
  return false;
}

/** True if the IP address is not a public unicast address. */
export function isBlockedAddress(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIPv4(ip);
  if (family === 6) return isBlockedIPv6(ip);
  return true;
}

/**
 * Parse and check a URL: only http(s), no credentials, and a literal IP host
 * must be public. Hostnames are checked again after DNS resolution.
 */
export function parsePublicHttpUrl(input) {
  let url;
  try {
    url = new URL(String(input));
  } catch {
    throw new UnsafeUrlError('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('Only http and https URLs are allowed');
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('URLs with credentials are not allowed');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && isBlockedAddress(host)) {
    throw new UnsafeUrlError('Address is not allowed');
  }
  return url;
}

/**
 * dns.lookup replacement used at connect time, so the address that is
 * actually connected to is the one that was checked.
 */
export function makeSafeLookup(resolver = dns.lookup) {
  return function safeLookup(hostname, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    resolver(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = Array.isArray(addresses) ? addresses : [{ address: addresses, family: net.isIP(addresses) }];
      if (list.length === 0) return callback(new UnsafeUrlError('No addresses found'));
      if (list.some((a) => isBlockedAddress(a.address))) {
        return callback(new UnsafeUrlError('Address is not allowed'));
      }
      if (options.all) return callback(null, list);
      return callback(null, list[0].address, list[0].family);
    });
  };
}

function requestOnce(url, { maxBytes, deadline, lookup }) {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new Error('Request timed out'));
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(
      url,
      {
        method: 'GET',
        lookup,
        agent: false,
        headers: { 'User-Agent': 'lorg', Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1' },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url) });
        }
        const declared = Number(res.headers['content-length']);
        if (Number.isFinite(declared) && declared > maxBytes) {
          res.destroy();
          return reject(new Error('Response too large'));
        }
        const chunks = [];
        let size = 0;
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            reject(new Error('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, body: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      }
    );
    req.setTimeout(remaining, () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
    req.end();
  });
}

/**
 * Fetch a public http(s) URL as text with size, time and redirect limits.
 * Private, loopback, link-local and metadata addresses are refused, both for
 * literal IPs and for hostnames after DNS resolution, including on redirects.
 */
export async function safeFetchText(input, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const lookup = options.lookup ?? makeSafeLookup();
  const deadline = Date.now() + timeoutMs;

  let url = parsePublicHttpUrl(input);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const result = await requestOnce(url, { maxBytes, deadline, lookup });
    if (!result.redirect) return result.body;
    url = parsePublicHttpUrl(result.redirect.href);
  }
  throw new Error('Too many redirects');
}
