/* Streams Marc-Voix PCM audio from the authenticated Cloudflare gateway. */
const GATEWAY = "https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/marc-voice";
const SAMPLE_RATE = 24000;
const PREFILL_SECONDS = 0.45;
/* Private test: retain short pauses; limit long spans at very low PCM amplitude. */
export function createMarcPauseFilter() {
  const size=480; // 10 ms of 24 kHz mono PCM16.
  let tail=new Uint8Array(0), hold=[], run=0, heard=false;
  const join=(parts)=>{
    const dst=new Uint8Array(parts.reduce((n,x)=>n+x.length,0));
    let offset=0; for(const x of parts){dst.set(x,offset); offset+=x.length;}
    return dst;
  };
  return (input, finish=false)=>{
    const data=tail.length ? join([tail,input]) : input;
    const out=[];
    const drain=()=>{out.push(...hold);hold=[];run=0;};
    let p=0;
    for(;p+size<=data.length;p+=size){
      const f=new Uint8Array(data.subarray(p,p+size));
      const samples=new DataView(f.buffer);
      let energy=0,peak=0;
      for(let j=0;j<size;j+=2){const x=samples.getInt16(j,true);energy+=x*x;peak=Math.max(peak,Math.abs(x));}
      const quiet=energy<=240*327.68**2&&peak<=850;
      if(!quiet){heard=true;drain();out.push(f);continue;}
      if(!heard){out.push(f);continue;}
      run++;
      if(run<=17){out.push(f);continue;}
      hold.push(f);
      if(run>=34)hold=hold.slice(-9);
    }
    tail=data.slice(p);
    if(finish){drain();if(tail.length)out.push(tail);tail=new Uint8Array(0);}
    return join(out);
  };
}

let activeSession = null;
let sharedContext = null;
const prefetchedPcm = new Map();
const prefetchJobs = new Map();
const prefetchControllers = new Map();

function stopSession(session) {
  if (!session) return;
  session.stopped = true;
  clearTimeout(session.streamTimeout);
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
    signal
  });
}

export async function prefetchMarcVoice(text) {
  if (!new URLSearchParams(location.search).has("voix-test")) return false;
  const clean = String(text || "").trim();
  if (!clean || clean.length > 280 || prefetchedPcm.has(clean)) return false;
  if (prefetchJobs.has(clean)) return prefetchJobs.get(clean);
  const token = globalThis.miaFirebaseIdToken;
  if (typeof token !== "string" || !token) return false;
  const controller = new AbortController();
  const prefetchTimeout = setTimeout(() => controller.abort(), 90000);
  prefetchControllers.set(clean, controller);
  const job = (async () => {
    const response = await voiceRequest(clean, token, controller.signal);
    if (!validAudioResponse(response) || !response.body) return false;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || (bytes.length & 1) || bytes.length > 1200000) return false;
    const compact = createMarcPauseFilter()(bytes, true);
    if (!compact.length || (compact.length & 1)) return false;
    prefetchedPcm.set(clean, compact);
    while (prefetchedPcm.size > 2) prefetchedPcm.delete(prefetchedPcm.keys().next().value);
    return true;
  })().catch(() => false).finally(() => {
    clearTimeout(prefetchTimeout);
    if (prefetchControllers.get(clean) === controller) prefetchControllers.delete(clean);
    prefetchJobs.delete(clean);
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

export async function speakMarcVoice(text, { onstart, onlevel, onbuffered, signal, style, playbackRate = 1, claim = () => true } = {}) {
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
  session.streamTimeout = setTimeout(() => { session.streamTimedOut = true; controller.abort(new Error("voice stream timeout")); }, 90000);
  activeSession = session;
  const forwardAbort = () => controller.abort(signal.reason);
  if (signal?.aborted) forwardAbort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });
  const startLevelMeter = () => { if (!session.levelRaf) session.levelRaf = requestAnimationFrame(() => sampleVoiceLevel(session)); };
  const playBuffer = buffer => new Promise((resolve, reject) => {
    if (!claim()) throw new Error('Une autre voix lit déjà cette phrase.');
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
    let cached = prefetchedPcm.get(clean);
    if (cached) {
      prefetchedPcm.delete(clean);
      await playBuffer(pcmToBuffer(context, cached));
      return;
    }
    // A pending prefetch must not hold the next utterance until its full body arrives.
    // Cancel it and let the normal reader start playback after its short PCM prefill.
    if (prefetchJobs.has(clean)) {
      const pendingPrefetch = prefetchControllers.get(clean);
      if (pendingPrefetch) {
        prefetchControllers.delete(clean);
        pendingPrefetch.abort();
      }
      prefetchJobs.delete(clean);
    }
    let response;
    let firstAudioTimer;
    try {
      response = await Promise.race([
        voiceRequest(clean, token, controller.signal),
        new Promise((_, reject) => {
          firstAudioTimer = setTimeout(() => {
            controller.abort();
            reject(new Error("voice first audio timeout"));
          }, 6000);
        })
      ]);
    } finally { clearTimeout(firstAudioTimer); }
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.error || "Voix de Marc indisponible (HTTP " + response.status + ").");
    }
    if (response.headers.get("X-Audio-Format") !== "pcm_s16le; rate=24000; channels=1") throw new Error("Format audio inattendu.");
    if (!response.body) throw new Error("Flux audio indisponible.");
    const reader = response.body.getReader();
    const pauseFilter = value => value;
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
        if (!session.started && !claim()) throw new Error('Une autre voix lit déjà cette phrase.');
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
      const schedule = (bytes, finish = false) => {
        const compact = pauseFilter(bytes, finish);
        const count = compact.length >> 1;
        if (!count) return;
        if (!playbackStarted) {
          pending.push(compact.slice());
          bufferedSeconds += count / SAMPLE_RATE;
          if (bufferedSeconds < PREFILL_SECONDS && !readerDone) return;
          playbackStarted = true;
          for (const chunk of pending) enqueue(chunk);
          pending = [];
          return;
        }
        enqueue(compact);
      };
      const pump = async () => {
        try {
          while (true) {
            let idleTimer;
            const nextRead = await Promise.race([
              reader.read(),
              new Promise((_, reject) => {
                idleTimer = setTimeout(() => reject(new Error("voice stream timeout")), 20000);
              })
            ]).finally(() => clearTimeout(idleTimer));
            const { value, done } = nextRead;
            if (done) break;
            const joined = new Uint8Array(carry.length + (value?.length || 0));
            joined.set(carry); joined.set(value || new Uint8Array(), carry.length);
            const alignedLength = joined.length & ~1;
            if (alignedLength) schedule(joined.subarray(0, alignedLength));
            carry = alignedLength < joined.length ? joined.slice(alignedLength) : new Uint8Array(0);
          }
          if (carry.length) throw new Error("Flux audio tronqué.");
          schedule(new Uint8Array(0), true);
          readerDone = true;
          if (!playbackStarted && pending.length) {
            playbackStarted = true;
            for (const chunk of pending) enqueue(chunk);
            pending = [];
          }
          if (!scheduledBytes) throw new Error("La voix n’a renvoyé aucun audio.");
          try { onbuffered?.(); } catch {}
          maybeFinish();
        } catch (error) { reject(session.streamTimedOut ? new Error("voice stream timeout") : error); }
      };
      void pump();
    });
    await ended;
  } catch (error) {
    if (session.streamTimedOut) throw new Error("voice stream timeout");
    throw error;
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

globalThis.miaMarcVoice = { speak: speakMarcVoice, prefetch: prefetchMarcVoice, stop: stopMarcVoice, unlock: unlockMarcVoice, audioContext: getAudioContext };
