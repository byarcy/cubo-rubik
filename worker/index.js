// Cloudflare Worker "cubo" · Sends the app's visits on to GoatCounter, so they are counted even with an ad blocker.
//
// Ad blockers block GoatCounter's own addresses, so the app keeps GoatCounter's script with its own files (v.js) and
// points it here (https://cubo.<account subdomain>.workers.dev/p). The script sends each visit as the query of a request
// (the same one it would send to GoatCounter's /count); this Worker records it with GoatCounter's API (/api/v0/count),
// the documented way to send visits from a server. With it go the visitor's browser (User-Agent), language and IP
// address: GoatCounter uses them to tell unique visitors, browsers, languages and countries apart, and keeps neither
// the IP address nor any cookie.
//
// It needs one secret, GOATCOUNTER_TOKEN: a GoatCounter API key with only the "Record pageviews" permission.
// Only the app's own sites may use it (ORIGINS). How to deploy it: README.md in this folder.

const API = 'https://cubo-rubik-byarcy.goatcounter.com/api/v0/count';
const ORIGINS = ['https://byarcy.github.io', 'https://rubikarcy.netlify.app'];
// A transparent 1×1 GIF: what the script expects back when it has to send the visit as an image
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/p') return new Response('Not found', { status: 404 });

    // Which site the visit comes from: the Origin header (the script sends the visit with navigator.sendBeacon, which
    // includes it), or the Referer when it falls back to an image (browsers send at least the site's address there)
    const origin = request.headers.get('Origin') || originOf(request.headers.get('Referer'));
    if (!ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403 });
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET' && request.method !== 'POST') return new Response(null, { status: 405, headers: cors });

    const problem = await record(hitOf(url.searchParams, request.headers), env.GOATCOUNTER_TOKEN);
    const headers = { ...cors, 'Content-Type': 'image/gif', 'Cache-Control': 'no-store', 'Cross-Origin-Resource-Policy': 'cross-origin' };
    // (when GoatCounter did not take the visit, the reason goes in X-Goatcounter, to see it in the browser's tools)
    if (problem) return new Response(GIF, { status: 502, headers: { ...headers, 'X-Goatcounter': problem } });
    return new Response(GIF, { headers });
  },
};

// The visit, from what the script sent (p: path, t: title, r: where the visitor came from, e: event, s: screen width,
// b: bot hint, q: query) and from the visitor's own request
function hitOf(q, headers) {
  const width = Number(q.get('s'));
  return {
    path: q.get('p') || '/',
    title: q.get('t') || '',
    ref: q.get('r') || '',
    event: q.get('e') === 'true',
    size: width > 0 ? String(width) : undefined,  // (GoatCounter takes it as text: "390")
    query: q.get('q') || '',
    bot: Number(q.get('b')) || 0,
    user_agent: headers.get('User-Agent') || '',
    // the first language the browser asks for ("es-MX,es;q=0.9,en;q=0.8" → "es-MX")
    language: (headers.get('Accept-Language') || '').split(',')[0].split(';')[0].trim(),
    ip: headers.get('CF-Connecting-IP') || '',
  };
}

// Sends the visit to GoatCounter; returns why it was not taken, or '' if it was
async function record(hit, token) {
  if (!token) return 'the secret GOATCOUNTER_TOKEN is missing';
  // The visitor's address also goes in the headers GoatCounter reads it from, so that its limit of visits per address
  // (60 every 2 minutes) applies to each visitor and not to all of them together (they all reach it from Cloudflare)
  const via = hit.ip ? { 'CF-Connecting-IP': hit.ip, 'X-Real-IP': hit.ip } : {};
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', ...via },
      // (no_sessions: a visit that ever comes without browser or address is still counted, just not as a unique visitor)
      body: JSON.stringify({ no_sessions: true, hits: [hit] }),
    });
    if (res.ok) return '';
    return clean(res.status + ' ' + await res.text());
  } catch (e) {
    return clean('GoatCounter did not answer: ' + e.message);
  }
}

// A header can only carry plain text on one line
const clean = s => s.replace(/\s+/g, ' ').replace(/[^\x20-\x7e]/g, '?').slice(0, 200);

function originOf(url) {
  try { return new URL(url).origin; } catch { return null; }
}
