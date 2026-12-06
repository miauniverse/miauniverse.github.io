// Mia Universe — moteur vidéo serveur
// Le moteur reste désactivé jusqu'à l'autorisation du coût fournisseur.
const SITE_ORIGIN = "https://miauniverse.github.io";
const MODEL_ID = "lightricks/ltx-2-5-fast";
const MODEL_NAME = "LTX-2.5 Fast";
const PRICE_USD_720P = 0.09;
const VIDEO_SECONDS = 8;
const VIDEO_RESOLUTION = "1280x720";
const VIDEO_FPS = 24;
const DAILY_GLOBAL_LIMIT = 1;
const GENERATION_ENABLED = false;
const MAX_PROMPT_LENGTH = 2000;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin === SITE_ORIGIN ? SITE_ORIGIN : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "Content-Disposition, Content-Length",
    "Vary": "Origin",
    "Cache-Control": "no-store"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

async function reserveDailySlot(db) {
  if (!db) throw new Error("Quota database is not configured");

  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const createdAt = now.toISOString();
  const insert = await db.prepare(
    "INSERT INTO mia_video_daily_quota (utc_day, created_at) VALUES (?, ?) ON CONFLICT(utc_day) DO NOTHING"
  ).bind(day, createdAt).run();

  if (Number(insert.meta?.changes || 0) !== 1) return false;

  await db.prepare(
    "DELETE FROM mia_video_daily_quota WHERE utc_day < ?"
  ).bind(day).run();

  return true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);

    if (origin !== SITE_ORIGIN) {
      return new Response("Origine refusée", { status: 403, headers });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/status") {
      return json({
        service: "Mia Video",
        model: MODEL_NAME,
        enabled: GENERATION_ENABLED,
        seconds: VIDEO_SECONDS,
        resolution: VIDEO_RESOLUTION,
        audio: true,
        priceUsdPerVideo: PRICE_USD_720P,
        dailyAttemptLimit: DAILY_GLOBAL_LIMIT
      }, 200, origin);
    }

    if (request.method !== "POST" || url.pathname !== "/generate") {
      return json({ error: "Route introuvable" }, 404, origin);
    }

    if (!GENERATION_ENABLED) {
      return json({
        error: "Moteur en attente d’autorisation du coût de génération.",
        enabled: false
      }, 503, origin);
    }

    if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
      return json({ error: "Format de requête invalide" }, 415, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Requête JSON invalide" }, 400, origin);
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
      return json({
        error: "Décris la vidéo en 1 à 2 000 caractères."
      }, 400, origin);
    }

    const limiter = env["VIDEO-LIMITER"] || env.VIDEO_LIMITER;
    if (limiter) {
      const rate = await limiter.limit({
        key: request.headers.get("CF-Connecting-IP") || "unknown"
      });
      if (!rate.success) {
        return json({
          error: "Trop de demandes depuis cette connexion. Réessaie plus tard."
        }, 429, origin);
      }
    }

    let reserved;
    try {
      reserved = await reserveDailySlot(env.VIDEO_DB);
    } catch {
      return json({
        error: "Le quota quotidien n’est pas disponible. Aucune vidéo n’a été lancée."
      }, 503, origin);
    }

    if (!reserved) {
      return json({
        error: "La tentative quotidienne du site a déjà été utilisée. Reviens demain."
      }, 429, origin);
    }

    try {
      const result = await env.AI.run(MODEL_ID, {
        prompt,
        duration: VIDEO_SECONDS,
        resolution: VIDEO_RESOLUTION,
        fps: VIDEO_FPS,
        generate_audio: true
      });

      const videoUrl = result?.video || result?.result?.video;
      if (typeof videoUrl !== "string") {
        return json({
          error: "Le fournisseur n’a pas renvoyé de vidéo. Le quota du jour reste réservé."
        }, 502, origin);
      }

      let parsedVideoUrl;
      try {
        parsedVideoUrl = new URL(videoUrl);
      } catch {
        return json({ error: "Adresse de vidéo invalide." }, 502, origin);
      }

      if (parsedVideoUrl.protocol !== "https:" || parsedVideoUrl.username || parsedVideoUrl.password) {
        return json({ error: "Adresse de vidéo refusée." }, 502, origin);
      }

      const media = await fetch(parsedVideoUrl.toString(), { redirect: "follow" });
      if (!media.ok || !media.body) {
        return json({
          error: "La vidéo a été générée, mais son téléchargement a échoué. Le quota du jour reste réservé."
        }, 502, origin);
      }

      const remoteType = media.headers.get("Content-Type") || "";
      if (!remoteType.startsWith("video/") && remoteType !== "application/octet-stream") {
        return json({
          error: "Le fournisseur a renvoyé un fichier qui n’est pas une vidéo."
        }, 502, origin);
      }

      return new Response(media.body, {
        status: 200,
        headers: {
          ...headers,
          "Content-Type": "video/mp4",
          "Content-Disposition": 'attachment; filename="mia-video.mp4"',
          "X-Content-Type-Options": "nosniff"
        }
      });
    } catch {
      return json({
        error: "Le moteur vidéo n’a pas répondu. Le quota du jour reste réservé."
      }, 502, origin);
    }
  }
};
