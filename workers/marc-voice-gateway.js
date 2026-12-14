/**
 * Server-side relay for Marc's VPS voice.
 *
 * Deployment requirements (fail closed if any are missing):
 * - SOPRO_PRODUCTION: dedicated VPC service binding
 * - ORIGINAL_ED25519: server-only PKCS8 signing key
 * - FIREBASE_WEB_API_KEY: Firebase Web API key for the configured auth project
 * - MARC_RATE_LIMIT: per-user Cloudflare rate-limit binding
 *
 * This file is source for a protected Worker route. It is not deployed by GitHub Pages.
 */
const SITE = "https://miauniverse.github.io";
const ALLOWED_SITE_ORIGINS = new Set([SITE, "https://interstelliarc.com"]);
const NO_STORE = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
const AUDIO_FORMAT = "pcm_s16le; rate=24000; channels=1";

function responseHeaders(origin) {
  const headers = new Headers(NO_STORE);
  headers.set("Vary", "Origin");
  if (ALLOWED_SITE_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Expose-Headers", "X-Audio-Format");
    headers.set("Access-Control-Max-Age", "600");
  }
  return headers;
}

function jsonError(status, code, headers) {
  return Response.json({ error: code }, { status, headers });
}

async function verifiedFirebaseUser(request, apiKey) {
  const authorization = request.headers.get("Authorization") || "";
  const match = /^Bearer ([A-Za-z0-9._-]{100,5000})$/.exec(authorization);
  if (!match || !apiKey) return null;

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(apiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: match[1] }),
      signal: AbortSignal.timeout(7000)
    }
  );
  if (!response.ok) return null;

  const data = await response.json().catch(() => null);
  const user = data?.users?.[0];
  if (!user?.localId || user.emailVerified !== true || user.disabled === true) return null;
  return { uid: String(user.localId) };
}

async function callOrigin(req,env,path,rawBody){
 const method=path==='/health'?'GET':'POST';
 const stamp=String(Math.floor(Date.now()/1000));
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',rawBody));
 const hex=Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(env.ORIGINAL_ED25519),c=>c.charCodeAt(0)),{name:'Ed25519'},false,['sign']);
 const canonical=[method,path,stamp,hex].join('\n');
 const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',key,new TextEncoder().encode(canonical)));
 const headers={'X-Marc-Stamp':stamp,'X-Marc-Signature':btoa(String.fromCharCode(...signature))};
 if(method==='POST')headers['Content-Type']='application/json';
 return env.SOPRO_PRODUCTION.fetch('http://sopro.internal'+path,{method,redirect:'manual',signal:req.signal,headers,body:method==='POST'?rawBody:undefined});
}
async function handle(request, env) {
  const origin = request.headers.get("Origin") || "";
  const headers = responseHeaders(origin);
  const path = new URL(request.url).pathname;

  if (request.method === "OPTIONS") {
    if (!ALLOWED_SITE_ORIGINS.has(origin)) return new Response(null, { status: 403, headers });
    return new Response(null, { status: 204, headers });
  }
  if (origin && !ALLOWED_SITE_ORIGINS.has(origin)) return jsonError(403, "origin_not_allowed", headers);
  if (path !== "/marc-voice" || request.method !== "POST") {
    return jsonError(404, "not_found", headers);
  }
  if (!env.SOPRO_PRODUCTION || !env.ORIGINAL_ED25519 ||
      !env.FIREBASE_WEB_API_KEY || !env.MARC_RATE_LIMIT) {
    return jsonError(503, "voice_service_not_configured", headers);
  }

  const declaredSize = Number(request.headers.get("Content-Length") || 0);
  if (declaredSize > 2048) return jsonError(413, "request_too_large", headers);

  let body;
  try {
    const reader = request.body?.getReader();
    if (!reader) return jsonError(400, "invalid_json", headers);
    const bytes = new Uint8Array(2048);
    let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > bytes.length - length) {
        void reader.cancel().catch(() => {});
        return jsonError(413, "request_too_large", headers);
      }
      bytes.set(value, length);
      length += value.length;
    }
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0,length));
    if (raw.length > 2048) return jsonError(413, "request_too_large", headers);
    body = JSON.parse(raw);
  } catch {
    return jsonError(400, "invalid_json", headers);
  }

  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 280) return jsonError(400, "invalid_text", headers);

  let user;
  try {
    user = await verifiedFirebaseUser(request, env.FIREBASE_WEB_API_KEY);
  } catch {
    return jsonError(503, "identity_service_unavailable", headers);
  }
  if (!user) return jsonError(401, "verified_account_required", headers);

  let limit;
  try {
    limit = await env.MARC_RATE_LIMIT.limit({ key: user.uid });
  } catch {
    return jsonError(503, "rate_limit_unavailable", headers);
  }
  if (!limit?.success) return jsonError(429, "voice_rate_limited", headers);

  let upstream;
  try {
    const raw = new TextEncoder().encode(JSON.stringify({ text }));
    upstream = await callOrigin(request, env, "/speech", raw);
  } catch {
    return jsonError(502, "voice_upstream_unavailable", headers);
  }
  if (!upstream.ok || !upstream.body || upstream.headers.get("X-Audio-Format") !== AUDIO_FORMAT) {
    return jsonError(upstream.status === 429 ? 429 : 502,
      upstream.status === 429 ? "voice_busy" : "voice_upstream_unavailable",
      headers);
  }

  headers.set("Content-Type", "application/octet-stream");
  headers.set("X-Audio-Format", AUDIO_FORMAT);
  headers.set("X-Accel-Buffering", "no");
  return new Response(upstream.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    return handle(request, env);
  }
};

export { handle, verifiedFirebaseUser };
