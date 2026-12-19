/* French Piper voice test worker. Text stays in this worker; network requests download static models only. */
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs";
import {createPiperPhonemize} from "https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-o91UDS6e.js";

const voiceFiles = {
    tom: {
        url: "https://huggingface.co/rhasspy/piper-voices/resolve/9642c3d66c983be64ac78d7c95eaa30aee17f638/fr/fr_FR/tom/medium/fr_FR-tom-medium.onnx",
        cache: "marc-piper-tom-9642c3d",
        scales: [0.55, 1.04, 0.65]
    },
    gilles: {
        url: "https://huggingface.co/rhasspy/piper-voices/resolve/9642c3d66c983be64ac78d7c95eaa30aee17f638/fr/fr_FR/gilles/low/fr_FR-gilles-low.onnx",
        cache: "marc-piper-gilles-9642c3d"
    }
};
const selectedVoice = {...voiceFiles.tom, scales: undefined};
const voiceBase = selectedVoice.url;
const piperBase = "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";
ort.env.wasm.numThreads = 1;
const runtimeBase = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
ort.env.wasm.wasmPaths = runtimeBase;
const cacheName = selectedVoice.cache;
const runtimeCacheName = "mia-piper-runtime-ort122-v1";
async function getAsset(url, cacheModel = false, cacheRuntime = false) {
    let cache;
    if (cacheModel || cacheRuntime) {
        try {
            cache = await caches.open(cacheModel ? cacheName : runtimeCacheName);
            const hit = await cache.match(url);
            if (hit) return await hit.arrayBuffer();
        } catch {cache = undefined;}
    }
    const response = await fetch(url, {credentials: "omit", referrerPolicy: "no-referrer"});
    if (!response.ok) throw new Error("Ressource vocale indisponible : " + response.status);
    const bytes = await response.arrayBuffer();
    if (cache) {
        // Les petits fichiers vocaux peuvent être gardés pendant que la lecture se prépare.
        // La mise en cache n’est jamais nécessaire pour pouvoir parler.
        try {
            void cache.put(url, new Response(bytes)).catch(() => {});
        } catch {}
    }
    return bytes;
}
let pendingModel;
let pendingRuntime;
function prepareRuntime() {
    // Télécharger le moteur et le modèle en parallèle, sans changer de version.
    if (!pendingRuntime) {
        pendingRuntime = getAsset(runtimeBase + "ort-wasm-simd-threaded.wasm", false, true)
            .then(bytes => { ort.env.wasm.wasmBinary = bytes; })
            .catch(() => { pendingRuntime = undefined; });
    }
    return pendingRuntime;
}
async function loadModel(cachedModel, earlyRuntime = false) {
    if (!pendingModel) {
        pendingModel = Promise.all([cachedModel ? cachedModel.arrayBuffer() : getAsset(voiceBase, true), getAsset(voiceBase + ".json",false,earlyRuntime),
            getAsset(piperBase + ".wasm",false,earlyRuntime), getAsset(piperBase + ".data",false,earlyRuntime), earlyRuntime ? prepareRuntime() : undefined])
            .then(async ([model, config, wasmBinary, data]) => {
                const loaded = {config:JSON.parse(new TextDecoder().decode(config)), wasmBinary, data};
                loaded.firstPronouncer = preparePronouncer(loaded).catch(() => null);
                loaded.session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
                return loaded;
            }).catch(error => { pendingModel = undefined; throw error; });
    }
    return pendingModel;
}
async function preparePronouncer(model) {
    let result;
    const module = await createPiperPhonemize({
        wasmBinary: model.wasmBinary,
        noInitialRun: true,
        getPreloadedPackage: () => model.data,
        print: line => { result = JSON.parse(line).phoneme_ids; },
        printErr: () => {},
        locateFile: filename => filename.endsWith(".wasm") ? piperBase + ".wasm" : piperBase + ".data"
    });
    return text => {
        module.callMain(["-l", model.config.espeak.voice, "--input", JSON.stringify([{text}]), "--espeak_data", "/espeak-ng-data"]);
        if (!Array.isArray(result) || !result.length) throw new Error("Prononciation indisponible");
        return BigInt64Array.from(result, value => BigInt(value));
    };
}
async function phonemize(text, model) {
    const prepared = model.firstPronouncer;
    model.firstPronouncer = null;
    const pronounce = (prepared && await prepared) || await preparePronouncer(model);
    return pronounce(text);
}
let queue = Promise.resolve();
self.addEventListener("message", event => {
    if (event.data?.type === "prepare-cached") {
        // Au démarrage, ne charger que si les poids sont déjà sur cet appareil.
        void caches.match(voiceBase, {cacheName}).then(hit => {
            if (hit) return loadModel(hit,true);
        }).catch(() => {});
        return;
    }
    if (event.data?.type === "prepare") {
        void loadModel(undefined,true).catch(() => {});
        return;
    }
    const {id, text} = event.data || {};
    if (!Number.isSafeInteger(id) || typeof text !== "string" || !text.trim() || text.length > 1200) return;
    queue = queue.then(async () => {
        try {
            const model = await loadModel();
            const sentences = typeof Intl.Segmenter === "function" ?
                [...new Intl.Segmenter("fr", {granularity:"sentence"}).segment(text)].map(part=>part.segment.trim()).filter(Boolean) :
                text.trim().split(/(?<=[.!?…])\s+/);
            const clips=[];
            for(const sentence of sentences) {
                const ids = await phonemize(sentence, model);
                const inputs = {
                    input: new ort.Tensor("int64", ids, [1, ids.length]),
                    input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
                    scales: new ort.Tensor("float32", Float32Array.from([model.config.inference?.noise_scale ?? 0.667, model.config.inference?.length_scale ?? 1, model.config.inference?.noise_w ?? 0.8]), [3])
                };
                const outputs = await model.session.run(inputs);
                clips.push(new Float32Array(outputs.output.data));
            }
            const silence=Math.round(model.config.audio.sample_rate*0.5);
            const trailing=/[.!?…][»”"]?$/.test(text.trim())?silence:0;
            const size=clips.reduce((n,clip)=>n+clip.length,0)+Math.max(0,clips.length-1)*silence+trailing;
            if(!size||!clips.length)throw new Error("Piste vocale vide");
            const audio=new Float32Array(size);
            let offset=0;
            clips.forEach((clip,i)=>{audio.set(clip,offset);offset+=clip.length+(i<clips.length-1?silence:0);});
            self.postMessage({id, audio, sampleRate: model.config.audio.sample_rate}, [audio.buffer]);
        } catch (error) {
            self.postMessage({id, error: String(error?.message || "Synthèse indisponible")});
        }
    });
});
