/* Streams Marc-Voix PCM audio from the authenticated Cloudflare gateway. */
const GATEWAY = "https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/marc-voice";
const SAMPLE_RATE = 24000;

let activeSession = null;

function asBytes(left, right) {
  const out = new Uint8Array(left.length + right.length);
  out.set(left);
  out.set(right, left.length);
  return out;
}

function stopSession(session) {
  if (!session) return;
  session.controller.abort();
  for (const source of session.sources) {
    try { source.stop(); } catch {}
  }
  session.sources.clear();
  if (session.context.state !== "closed") void session.context.close().catch(() => {});
}

export function stopMarcVoice() {
  const session = activeSession;
  activeSession = null;
  stopSession(session);
}

export async function speakMarcVoice(text, { onstart, signal } = {}) {
  stopMarcVoice();
  const token = globalThis.miaFirebaseIdToken;
  if (typeof token !== "string" || !token) throw new Error("Compte confirmé requis pour la voix de Marc.");
  const clean = String(text || "").trim();
  if (!clean || clean.length > 280) throw new Error("Segment vocal invalide.");

  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContext) throw new Error("La lecture audio n’est pas prise en charge par ce navigateur.");

  const context = new AudioContext();
  const controller = new AbortController();
  const session = { context, controller, sources: new Set(), started: false };
  activeSession = session;
  const forwardAbort = () => controller.abort(signal.reason);
  if (signal?.aborted) forwardAbort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    await context.resume();
    const response = await fetch(GATEWAY, {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text: clean }),
      cache: "no-store",
      signal: controller.signal
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.error || "Voix de Marc indisponible (HTTP " + response.status + ").");
    }
    if (response.headers.get("X-Audio-Format") !== "pcm_s16le; rate=24000; channels=1") {
      throw new Error("Format audio inattendu.");
    }
    if (!response.body) throw new Error("Flux audio indisponible.");

    const reader = response.body.getReader();
    const ended = new Promise((resolve, reject) => {
      let readerDone = false;
      let nextAt = context.currentTime + 0.06;
      let carry = new Uint8Array(0);
      let received = 0;
      const maybeFinish = () => {
        if (readerDone && session.sources.size === 0) resolve();
      };
      const schedule = bytes => {
        const sampleCount = bytes.length >> 1;
        if (!sampleCount) return;
        const buffer = context.createBuffer(1, sampleCount, SAMPLE_RATE);
        const channel = buffer.getChannelData(0);
        const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
        for (let i = 0; i < sampleCount; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        const when = Math.max(nextAt, context.currentTime + 0.02);
        nextAt = when + buffer.duration;
        session.sources.add(source);
        source.onended = () => {
          session.sources.delete(source);
          maybeFinish();
        };
        source.start(when);
        received += bytes.length;
        if (!session.started) {
          session.started = true;
          try { onstart?.(); } catch {}
        }
      };
      const pump = async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const joined = asBytes(carry, value || new Uint8Array());
            const alignedLength = joined.length & ~1;
            if (alignedLength) schedule(joined.subarray(0, alignedLength));
            carry = alignedLength < joined.length ? joined.slice(alignedLength) : new Uint8Array(0);
          }
          if (carry.length) throw new Error("Flux audio tronqué.");
          if (!received) throw new Error("La voix n’a renvoyé aucun audio.");
          readerDone = true;
          maybeFinish();
        } catch (error) {
          reject(error);
        }
      };
      void pump();
    });
    await ended;
  } finally {
    signal?.removeEventListener("abort", forwardAbort);
    if (activeSession === session) activeSession = null;
    stopSession(session);
  }
}

globalThis.miaMarcVoice = { speak: speakMarcVoice, stop: stopMarcVoice };
