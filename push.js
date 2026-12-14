// Web push without a payload: the phone wakes, its service worker (public/sw.js) fetches /api/push/latest
// and shows the alert. No payload means no message encryption, only the VAPID signature (ES256 via WebCrypto).
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const SUBJECT = 'https://clay.nikolatesla.co.in';

async function vapidHeader(endpoint, publicKey, privateJwk) {
  const enc = o => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT });
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned)); // raw r||s, as JWT wants
  return `vapid t=${unsigned}.${b64u(sig)}, k=${publicKey}`;
}

// Returns the HTTP status; 404/410 mean the subscription is gone and should be dropped.
async function sendPush(endpoint, publicKey, privateJwk) {
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(endpoint, publicKey, privateJwk), TTL: '86400', Urgency: 'high', 'Content-Length': '0' },
  });
  return r.status;
}

module.exports = { sendPush };
