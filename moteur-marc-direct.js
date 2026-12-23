/* Maintenance temporaire demandée par le propriétaire. Aucun appel réseau. */
"use strict";
self.onmessage = ({data}) => {
  if (data?.type === "init") { self.postMessage({type:"ready"}); return; }
  if (data?.type === "question") self.postMessage({type:"error",message:"Adam est temporairement indisponible pendant la maintenance."});
};
