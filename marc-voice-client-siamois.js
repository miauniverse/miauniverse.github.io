/* Streams Marc-Voix PCM audio from the authenticated Cloudflare gateway. */
const GATEWAY = "https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/marc-voice";
const SAMPLE_RATE = 24000;
const PREFILL_SECONDS = 0.45;
let activeSession = null;
let sharedContext = null;
const prefetchedPcm = new Map();
const prefetchJobs = new Map();
const prefetchControllers = new Map();

function stopSession(session) {
  if (!session) return;
  session.stopped = true;
  session.controller.abort();
  if (session.levelRaf) cancelAnimationFrame(session.levelRaf);
  try { session.onlevel?.(0); } catch {}
  for (const source of session.sources) {
    try { source.stop(); } catch {}
    try { source.disconnect(); } catch {}
  }
  session.sources.clear();
  try { session.meter?.disconnect(); } catch {}
}

export function stopMarcVoice() {
  const session = activeSession;
  activeSession = null;
  stopSession(session);
  for (const controller of prefetchControllers.values()) controller.abort();
  prefetchControllers.clear();
  prefetchJobs.clear();
  prefetchedPcm.clear();
}

function validAudioResponse(response) {
  return response.ok && response.headers.get("X-Audio-Format") === "pcm_s16le; rate=24000; channels=1";
}

function voiceRequest(text, token, signal) {
  return fetch(GATEWAY, {
    method: "POST",
    headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)])
  });
}

export async function prefetchMarcVoice(text) {
  const clean = String(text || "").trim();
  if (!clean || clean.length > 280 || prefetchedPcm.has(clean)) return false;
  if (prefetchJobs.has(clean)) return prefetchJobs.get(clean);
  const token = globalThis.miaFirebaseIdToken;
  if (typeof token !== "string" || !token) return false;
  const controller = new AbortController();
  prefetchControllers.set(clean, controller);
  const job = (async () => {
    const response = await voiceRequest(clean, token, controller.signal);
    if (!validAudioResponse(response) || !response.body) return false;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (controller.signal.aborted || !bytes.length || (bytes.length & 1) || bytes.length > 1200000) return false;
    prefetchedPcm.set(clean, bytes);
    while (prefetchedPcm.size > 2) prefetchedPcm.delete(prefetchedPcm.keys().next().value);
    return true;
  })().catch(() => false).finally(() => {
    if (prefetchControllers.get(clean) === controller) prefetchControllers.delete(clean);
    if (prefetchJobs.get(clean) === job) prefetchJobs.delete(clean);
  });
  prefetchJobs.set(clean, job);
  return job;
}

function pcmToBuffer(context, bytes) {
  const sampleCount = bytes.length >> 1;
  if (!sampleCount) throw new Error("La voix n’a renvoyé aucun audio.");
  const buffer = context.createBuffer(1, sampleCount, SAMPLE_RATE);
  const channel = buffer.getChannelData(0);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
  return buffer;
}

function getAudioContext() {
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContext) throw new Error("La lecture audio n’est pas prise en charge par ce navigateur.");
  if (!sharedContext || sharedContext.state === "closed") sharedContext = new AudioContext();
  return sharedContext;
}

export function unlockMarcVoice() {
  try {
    const context = getAudioContext();
    return context.state === "running" ? Promise.resolve(true) : context.resume().then(() => context.state === "running", () => false);
  } catch { return Promise.resolve(false); }
}

export async function speakMarcVoice(text, { onstart, onlevel, onbuffered, signal, style, playbackRate = 1, prefillSeconds = PREFILL_SECONDS } = {}) {
  if (activeSession) { const previous = activeSession; activeSession = null; stopSession(previous); }
  const token = globalThis.miaFirebaseIdToken;
  if (typeof token !== "string" || !token) throw new Error("Compte confirmé requis pour la voix de Marc.");
  const clean = String(text || "").trim();
  if (!clean || clean.length > 280) throw new Error("Segment vocal invalide.");
  const context = getAudioContext();
  const meter = context.createAnalyser();
  meter.fftSize = 1024;
  const acting = style === 'agace' ? [1.15,1.25] : style === 'calme' ? [.93,.85] : null;
  const rate = acting?.[0] ?? playbackRate;
  let actingGain, actingLimiter;
  if(acting){
    actingGain=context.createGain();actingGain.gain.value=acting[1];
    actingLimiter=context.createDynamicsCompressor();actingLimiter.threshold.value=-10;actingLimiter.ratio.value=5;
    meter.connect(actingGain);actingGain.connect(actingLimiter);actingLimiter.connect(context.destination);
  } else meter.connect(context.destination);
  const controller = new AbortController();
  const session = { context, meter, levelSamples: new Float32Array(meter.fftSize), controller, sources: new Set(), started: false, level: 0, levelRaf: 0, lastLevelAt: 0, onlevel };
  activeSession = session;
  const forwardAbort = () => controller.abort(signal.reason);
  if (signal?.aborted) forwardAbort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });
  const startLevelMeter = () => { if (!session.levelRaf) session.levelRaf = requestAnimationFrame(() => sampleVoiceLevel(session)); };
  const playBuffer = buffer => new Promise((resolve, reject) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(meter);
    session.sources.add(source);
    source.onended = () => { session.sources.delete(source); try { source.disconnect(); } catch {} resolve(); };
    source.onerror = reject;
    source.start(context.currentTime + 0.02);
    session.started = true;
    try { onbuffered?.(); onstart?.(); } catch {}
    startLevelMeter();
  });
  try {
    if (context.state !== "running") {
      let timer;
      try {
        await Promise.race([context.resume(), new Promise((_,reject) => {
          timer = setTimeout(() => reject(new Error("Le navigateur bloque la lecture audio : touche Micro ou Envoi puis réessaie.")), 2200);
        })]);
      } finally { clearTimeout(timer); }
    }
    controller.signal.throwIfAborted();
    let cached = prefetchedPcm.get(clean);
    if (!cached && prefetchJobs.has(clean)) {
      await prefetchJobs.get(clean);
      controller.signal.throwIfAborted();
      cached = prefetchedPcm.get(clean);
    }
    if (cached) {
      prefetchedPcm.delete(clean);
      await playBuffer(pcmToBuffer(context, cached));
      return;
    }
    const response = await voiceRequest(clean, token, controller.signal);
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.error || "Voix de Marc indisponible (HTTP " + response.status + ").");
    }
    if (response.headers.get("X-Audio-Format") !== "pcm_s16le; rate=24000; channels=1") throw new Error("Format audio inattendu.");
    if (!response.body) throw new Error("Flux audio indisponible.");
    const reader = response.body.getReader();
    const ended = new Promise((resolve, reject) => {
      let readerDone = false;
      let playbackStarted = false;
      let bufferedSeconds = 0;
      let pending = [];
      let nextAt = context.currentTime + 0.06;
      let carry = new Uint8Array(0);
      let scheduledBytes = 0;
      const maybeFinish = () => { if (readerDone && playbackStarted && session.sources.size === 0) resolve(); };
      const enqueue = bytes => {
        const buffer = pcmToBuffer(context, bytes);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(meter);
        const when = Math.max(nextAt, context.currentTime + 0.02);
        nextAt = when + buffer.duration / rate;
        session.sources.add(source);
        source.onended = () => { session.sources.delete(source); try { source.disconnect(); } catch {} maybeFinish(); };
        source.start(when);
        scheduledBytes += bytes.length;
        if (!session.started) {
          session.started = true;
          try { onstart?.(); } catch {}
          startLevelMeter();
        }
      };
      const schedule = bytes => {
        const count = bytes.length >> 1;
        if (!count) return;
        if (!playbackStarted) {
          pending.push(bytes.slice());
          bufferedSeconds += count / SAMPLE_RATE;
          if (bufferedSeconds < prefillSeconds && !readerDone) return;
          playbackStarted = true;
          for (const chunk of pending) enqueue(chunk);
          pending = [];
          return;
        }
        enqueue(bytes);
      };
      const pump = async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const joined = new Uint8Array(carry.length + (value?.length || 0));
            joined.set(carry); joined.set(value || new Uint8Array(), carry.length);
            const alignedLength = joined.length & ~1;
            if (alignedLength) schedule(joined.subarray(0, alignedLength));
            carry = alignedLength < joined.length ? joined.slice(alignedLength) : new Uint8Array(0);
          }
          controller.signal.throwIfAborted();
          if (carry.length) throw new Error("Flux audio tronqué.");
          readerDone = true;
          if (!playbackStarted && pending.length) {
            playbackStarted = true;
            for (const chunk of pending) enqueue(chunk);
            pending = [];
          }
          if (!scheduledBytes) throw new Error("La voix n’a renvoyé aucun audio.");
          try { onbuffered?.(); } catch {}
          maybeFinish();
        } catch (error) { reject(error); }
      };
      void pump();
    });
    const abortPlayback = () => { void reader.cancel().catch(() => {}); };
    controller.signal.addEventListener("abort", abortPlayback, { once: true });
    try { await ended; }
    finally { controller.signal.removeEventListener("abort", abortPlayback); }
  } finally {
    signal?.removeEventListener("abort", forwardAbort);
    if (activeSession === session) activeSession = null;
    stopSession(session);
    try{actingGain?.disconnect();actingLimiter?.disconnect();}catch{}
  }
}

function sampleVoiceLevel(session, now = performance.now()) {
  if (activeSession !== session || session.stopped || session.context.state !== "running") return;
  if (now - session.lastLevelAt >= 40) {
    session.lastLevelAt = now;
    const samples = session.levelSamples;
    session.meter.getFloatTimeDomainData(samples);
    let energy = 0;
    for (const value of samples) energy += value * value;
    const rms = Math.sqrt(energy / samples.length);
    const target = Math.min(1, Math.max(0, (rms - 0.012) * 8));
    session.level += (target - session.level) * (target > session.level ? 0.58 : 0.24);
    try { session.onlevel?.(session.level); } catch {}
  }
  session.levelRaf = requestAnimationFrame(() => sampleVoiceLevel(session));
}

globalThis.miaMarcVoice = { speak: speakMarcVoice, prefetch: prefetchMarcVoice, stop: stopMarcVoice, unlock: unlockMarcVoice };
