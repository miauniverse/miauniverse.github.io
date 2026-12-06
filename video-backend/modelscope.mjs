// Server-side only. Never expose the token in browser code.
export async function planWithModelScope(env, prompt, fetcher = fetch) {
  if (env.MODELSCOPE_ENABLED !== "true") throw new Error("ModelScope disabled");
  if (!env.MODELSCOPE_TOKEN || !env.MODELSCOPE_MODEL) throw new Error("Missing server configuration");
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) throw new Error("Invalid prompt");
  const response = await fetcher("https://api-inference.modelscope.cn/v1/chat/completions", {
    method: "POST", redirect: "error",
    headers: {"Authorization": "Bearer " + env.MODELSCOPE_TOKEN, "Content-Type": "application/json"},
    body: JSON.stringify({model: env.MODELSCOPE_MODEL, messages: [{role:"system",content:"Create a concise French video storyboard with scene descriptions. Do not claim to render media."},{role:"user",content:prompt}], max_tokens: 1000}),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("ModelScope HTTP " + response.status);
  const data = await response.json();
  const result = data.choices?.[0]?.message?.content;
  if (typeof result !== "string" || !result.trim()) throw new Error("Invalid provider response");
  return result;
}
// Not a video rendering API. Require owner authentication and server-side quota
// enforcement before exposing any route. Select only verified free models.
// No automatic fallback to paid providers. Live integration not yet tested.
