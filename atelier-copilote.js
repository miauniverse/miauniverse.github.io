(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("editor-ai-form");
  if (!form || !window.MiaMontage) return;
  const endpoint = "https://calm-limit-6000.lespotagersduventouxinfluencen.workers.dev/chat";
  const prompt = $("editor-ai-prompt");
  const submit = $("editor-ai-submit");
  const planBox = $("editor-ai-plan");
  const messageBox = $("editor-ai-message");
  const actionList = $("editor-ai-actions");
  let pendingPlan = null;
  const safeText = value => String(value || "").replace(/\s+/g," ").trim().slice(0,500);
  function extractJson(text) {
    const clean = String(text || "").replace(/^﻿/,"").trim().replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
    try { return JSON.parse(clean); } catch {}
    const start = clean.indexOf("{"), end = clean.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start,end+1));
    throw new Error("Mia n’a pas renvoyé un plan de montage lisible. Reformule ta demande.");
  }
  function actionLabel(action) {
    if (action.type === "add_title") return "Ajouter un carton titre " + (action.position === "beginning" ? "au début" : "à la fin") + " : « " + safeText(action.title) + " »";
    if (action.type === "set_output") return "Régler le format d’export" + (action.aspect ? " (" + action.aspect + ")" : "");
    if (action.type === "set_music_volume") return "Régler le volume musical à " + action.volume + "%";
    if (action.type === "reorder") return "Réorganiser l’ordre des plans";
    const clip = (window.MiaMontage.getEditorState().clips || []).find(item => item.id === action.id);
    const name = clip?.name || "plan";
    if (action.type === "trim") return "Recouper « " + name + " » à " + action.start + "–" + action.end + " s";
    if (action.type === "update_clip") {
      const changes = [];
      if (action.title) changes.push("titre");
      if (action.caption) changes.push("sous-titre");
      if (action.filter) changes.push("filtre");
      if (action.effect && action.effect !== "none") changes.push("effet magique");
      if (action.fit) changes.push("cadrage");
      if (action.transition) changes.push("transition");
      return "Modifier " + (changes.join(", ") || "l’apparence") + " de « " + name + " »";
    }
    return "Action non reconnue";
  }
  function showPlan(plan) {
    if (!plan || !Array.isArray(plan.actions) || plan.actions.length > 24) throw new Error("Le plan proposé est incomplet.");
    pendingPlan = plan;
    messageBox.textContent = safeText(plan.message || plan.reply || "Vérifie les retouches avant de les appliquer.");
    actionList.replaceChildren();
    for (const action of plan.actions) {
      const li = document.createElement("li");
      li.textContent = actionLabel(action);
      actionList.append(li);
    }
    if (!plan.actions.length) {
      const li = document.createElement("li");
      li.textContent = "Aucun changement proposé. Ajoute des clips ou précise ce que tu veux modifier.";
      actionList.append(li);
    }
    $("editor-ai-apply").disabled = !plan.actions.length;
    planBox.hidden = false;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const request = prompt.value.trim();
    if (!request || submit.disabled) return;
    submit.disabled = true;
    planBox.hidden = true;
    pendingPlan = null;
    $("editor-ai-status").textContent = "Mia analyse la demande et les réglages du projet…";
    try {
      const state = window.MiaMontage.getEditorState();
      if (state.clips.length > 40) throw new Error("Pour que Mia puisse garder tout le projet en contexte, fais d’abord un montage de 40 plans maximum ou demande une retouche ciblée.");
      const brief = {
        request,
        project: {
          aspect: state.aspect, resolution: state.resolution,
          soundtrack: state.soundtrack ? {name:state.soundtrack.name.slice(0,40),volume:state.soundtrack.volume} : null,
          clips: state.clips.map(c=>[c.id,c.name.slice(0,28),c.kind,c.duration,c.sourceDuration,c.start,c.end,!!c.title,!!c.caption,c.filter,c.effect,c.fit,c.transition])
        }
      };
      const instruction = "Tu es l’assistante de montage d’Interstelliarc. Réponds uniquement par un objet JSON valide, sans markdown, de la forme {\"message\":\"résumé en français\",\"actions\":[...]}. Tu peux proposer uniquement : {\"type\":\"reorder\",\"ids\":[IDs exacts de tous les clips]}, {\"type\":\"trim\",\"id\":\"ID exact\",\"start\":nombre,\"end\":nombre}, {\"type\":\"update_clip\",\"id\":\"ID exact\",\"title\":texte?,\"caption\":texte?,\"filter\":une valeur parmi none, contrast(1.13) saturate(.92), sepia(.18) saturate(1.12), saturate(.78) hue-rotate(10deg), grayscale(1) contrast(1.12), sepia(.34) contrast(1.08) saturate(.82), \"effect\":none|sparkles|glow|confetti, \"fit\":cover ou contain, \"transition\":cut ou fade}, {\"type\":\"add_title\",\"title\":texte,\"caption\":texte,\"duration\":nombre de 0.3 à 20,\"position\":beginning ou end}, {\"type\":\"set_output\",\"aspect\":landscape|portrait|square,\"resolution\":720|1080}, {\"type\":\"set_music_volume\",\"volume\":0 à 100}. Utilise uniquement les IDs du projet. N’invente jamais de clip ni de média. N’envoie pas de fichiers, n’effectue aucune génération vidéo et ne supprime aucun clip. Si une demande ne peut pas être exécutée avec ces outils ou si le projet est vide, mets actions:[] et explique-le dans message. Contexte projet/demande : " + JSON.stringify(brief);
      const response = await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:instruction}],style:"court"})});
      const data = await response.json().catch(()=>({}));
      if (!response.ok) throw new Error(data.error || data.message || "Assistant IA indisponible (HTTP " + response.status + ").");
      const plan = extractJson(data.reply || data.response || data.message);
      showPlan(plan);
      $("editor-ai-status").textContent = "Plan prêt. Vérifie la liste puis applique-la au montage.";
    } catch (error) {
      $("editor-ai-status").textContent = error.message || "Impossible de préparer les retouches.";
    } finally { submit.disabled = false; }
  });
  $("editor-ai-apply").addEventListener("click", () => {
    if (!pendingPlan?.actions?.length) return;
    try {
      window.MiaMontage.applyEditorActions(pendingPlan.actions);
      $("editor-ai-status").textContent = safeText(pendingPlan.message || "Les retouches de Mia sont appliquées.");
      $("editor-ai-undo").disabled = false;
      planBox.hidden = true;
      pendingPlan = null;
    } catch (error) {
      $("editor-ai-status").textContent = "Le plan n’a pas été appliqué : " + (error.message || error);
    }
  });
  $("editor-ai-cancel").addEventListener("click", () => { planBox.hidden = true; pendingPlan = null; $("editor-ai-status").textContent = "Montage inchangé."; });
  $("editor-ai-undo").addEventListener("click", () => {
    const undone = window.MiaMontage.undoEditorActions();
    $("editor-ai-undo").disabled = !undone;
    if (undone) $("editor-ai-status").textContent = "Dernière intervention annulée.";
  });
})();