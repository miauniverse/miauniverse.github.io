(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const sceneList = [];
  let selected = -1;
  let playing = false;
  let exporting = false;
  let raf = 0;
  let playStart = 0;
  let playToken = 0;
  let audioContext = null;
  let recorder = null;
  let soundtrack = null;
  let soundtrackUrl = "";
  let soundtrackGain = null;
  const audioNodes = new Map();

  const canvas = $("montage-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const timeline = $("timeline-track");
  const timelineViewport = $("timeline-viewport");
  const videoTrack = $("video-track");
  const audioTrack = $("audio-track");
  const timelineRuler = $("timeline-ruler");
  const timelinePlayhead = $("timeline-playhead");
  const mediaBin = $("media-bin");
  const timelineZoom = $("timeline-zoom");
  let timelineScale = Number(timelineZoom?.value) || 44;
  const mediaInput = $("media-files");
  const projectInput = $("project-file");
  const musicInput = $("music-file");

  const say = message => { $("montage-status").textContent = message; };
  const seconds = value => Number.isFinite(value) ? Math.max(0, value) : 0;
  const sceneDuration = scene => scene.kind === "video" ? Math.max(0, scene.end - scene.start) : Math.max(0, scene.duration);
  const totalDuration = () => sceneList.reduce((sum, scene) => sum + sceneDuration(scene), 0);
  const timeAtIndex = index => sceneList.slice(0, index).reduce((sum, scene) => sum + sceneDuration(scene), 0);
  const timeLabel = value => {
    const n = Math.max(0, value || 0);
    const m = Math.floor(n / 60);
    const s = Math.floor(n % 60);
    const f = Math.floor((n % 1) * 10);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0") + "." + f;
  };
  const uniqueId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function setCanvasSize() {
    const res = Number($("output-resolution").value);
    const aspect = $("output-aspect").value;
    if (aspect === "portrait") { canvas.width = res === 1080 ? 1080 : 720; canvas.height = res === 1080 ? 1920 : 1280; }
    else if (aspect === "square") { canvas.width = res === 1080 ? 1080 : 720; canvas.height = canvas.width; }
    else { canvas.width = res === 1080 ? 1920 : 1280; canvas.height = res === 1080 ? 1080 : 720; }
    drawAtTime(Number($("playhead").value) || 0);
  }

  function fittedRect(sourceW, sourceH, fit) {
    const cw = canvas.width, ch = canvas.height;
    const scale = fit === "contain" ? Math.min(cw / sourceW, ch / sourceH) : Math.max(cw / sourceW, ch / sourceH);
    const w = sourceW * scale, h = sourceH * scale;
    return { x: (cw - w) / 2, y: (ch - h) / 2, w, h };
  }

  function wrapText(text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const trial = line ? line + " " + word : word;
      if (line && ctx.measureText(trial).width > maxWidth) { lines.push(line); line = word; }
      else line = trial;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawOverlay(scene) {
    if (!scene.title && !scene.caption) return;
    const pad = Math.round(canvas.width * 0.055);
    const isTitleCard = scene.kind === "title";
    if (isTitleCard) {
      ctx.fillStyle = "rgba(4,8,18,.38)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      const bandH = Math.round(canvas.height * (scene.caption ? .25 : .17));
      const gradient = ctx.createLinearGradient(0, canvas.height - bandH - 12, 0, canvas.height);
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(.24, "rgba(0,0,0,.62)");
      gradient.addColorStop(1, "rgba(0,0,0,.82)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, canvas.height - bandH - 12, canvas.width, bandH + 12);
    }
    ctx.textAlign = isTitleCard ? "center" : "left";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,.7)";
    ctx.shadowBlur = Math.round(canvas.width * .012);
    const x = isTitleCard ? canvas.width / 2 : pad;
    const maxW = canvas.width - pad * 2;
    const titleSize = Math.round(canvas.width * (isTitleCard ? .074 : .048));
    ctx.font = "800 " + titleSize + "px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    const titleLines = wrapText(scene.title, maxW).slice(0, 3);
    const capLines = wrapText(scene.caption, maxW).slice(0, 3);
    const lineH = Math.round(titleSize * 1.16);
    const capSize = Math.round(titleSize * .58);
    const capH = Math.round(capSize * 1.35);
    const blockH = titleLines.length * lineH + (capLines.length ? capLines.length * capH + lineH * .25 : 0);
    let y = isTitleCard ? (canvas.height - blockH) / 2 : canvas.height - pad - blockH + lineH / 2;
    for (const line of titleLines) { ctx.fillText(line, x, y, maxW); y += lineH; }
    if (capLines.length) {
      ctx.font = "500 " + capSize + "px system-ui, sans-serif";
      ctx.fillStyle = "#e7edf7";
      y += Math.round(lineH * .1);
      for (const line of capLines) { ctx.fillText(line, x, y, maxW); y += capH; }
    }
    ctx.shadowBlur = 0;
  }

  function drawMagicEffect(effect, localTime) {
    if (!effect || effect === "none") return;
    const cw = canvas.width, ch = canvas.height;
    const colors = ["#fff0a8", "#b8ecff", "#f0c7ff", "#ffffff"];
    ctx.save();
    if (effect === "sparkles") {
      for (let i = 0; i < 28; i++) {
        const x = ((i * .754877666 + .13) % 1) * cw;
        const y = ((i * .569840291 + localTime * (.012 + (i % 4) * .003)) % 1) * ch;
        const pulse = (Math.sin(localTime * 4 + i * 2.31) + 1) / 2;
        const r = Math.max(2, cw * .0035) * (.55 + pulse);
        ctx.globalAlpha = .15 + pulse * .55;
        ctx.fillStyle = colors[i % colors.length];
        ctx.shadowColor = colors[i % colors.length];
        ctx.shadowBlur = r * 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y - r * 1.8); ctx.lineTo(x + r * .42, y - r * .42);
        ctx.lineTo(x + r * 1.8, y); ctx.lineTo(x + r * .42, y + r * .42);
        ctx.lineTo(x, y + r * 1.8); ctx.lineTo(x - r * .42, y + r * .42);
        ctx.lineTo(x - r * 1.8, y); ctx.lineTo(x - r * .42, y - r * .42);
        ctx.closePath(); ctx.fill();
      }
    } else if (effect === "glow") {
      const spots = [[.2,.25,"rgba(255,212,143,.2)"],[.78,.7,"rgba(162,211,255,.18)"],[.72,.2,"rgba(230,177,255,.16)"]];
      for (const [px,py,color] of spots) {
        const radius = Math.max(cw,ch) * .38;
        const gradient = ctx.createRadialGradient(cw*px,ch*py,0,cw*px,ch*py,radius);
        gradient.addColorStop(0,color); gradient.addColorStop(1,"rgba(255,255,255,0)");
        ctx.fillStyle = gradient; ctx.fillRect(0,0,cw,ch);
      }
    } else if (effect === "confetti") {
      for (let i = 0; i < 34; i++) {
        const x = ((i * .618033989 + .09) % 1) * cw;
        const y = ((i * .367879441 + localTime * (.13 + (i % 5) * .018)) % 1) * ch;
        const w = Math.max(5, cw * .009), h = Math.max(8, ch * .022);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(Math.sin(localTime * 2 + i) * .8);
        ctx.globalAlpha = .34 + .45 * ((Math.sin(localTime * 3 + i * 1.7) + 1) / 2);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fillRect(-w/2,-h/2,w,h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawScene(scene, localTime) {
    const cw = canvas.width, ch = canvas.height;
    ctx.fillStyle = "#05080e";
    ctx.fillRect(0, 0, cw, ch);
    if (!scene) {
      const g = ctx.createLinearGradient(0, 0, cw, ch);
      g.addColorStop(0, "#17263c"); g.addColorStop(1, "#080d17");
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "#c8d6e8"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "600 " + Math.round(cw * .035) + "px system-ui";
      ctx.fillText("Importe des clips pour commencer le montage", cw / 2, ch / 2);
      return;
    }
    if (scene.kind === "title") {
      const g = ctx.createLinearGradient(0, 0, cw, ch);
      g.addColorStop(0, scene.color || "#152640"); g.addColorStop(1, "#090d18");
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      ctx.globalAlpha = .15; ctx.fillStyle = "#a9e6ff";
      ctx.beginPath(); ctx.arc(cw * .78, ch * (.32 + .04 * Math.sin(localTime)), cw * .23, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      const media = scene.media;
      if (media && media.readyState >= 2 && media.videoWidth) {
        ctx.save();
        ctx.filter = scene.filter || "none";
        const r = fittedRect(media.videoWidth, media.videoHeight, scene.fit || "cover");
        ctx.drawImage(media, r.x, r.y, r.w, r.h);
        ctx.restore();
      } else if (scene.image && scene.image.complete) {
        ctx.save();
        ctx.filter = scene.filter || "none";
        const r = fittedRect(scene.image.naturalWidth, scene.image.naturalHeight, scene.fit || "cover");
        ctx.drawImage(scene.image, r.x, r.y, r.w, r.h);
        ctx.restore();
      }
    }
    if (scene.transition === "fade" && sceneDuration(scene) > 0) {
      const d = Math.min(.55, sceneDuration(scene) / 3);
      let opacity = Math.min(1, localTime / d);
      if (localTime > sceneDuration(scene) - d) opacity = Math.min(opacity, (sceneDuration(scene) - localTime) / d);
      if (opacity < 1) { ctx.fillStyle = "rgba(0,0,0," + Math.max(0, 1 - opacity) + ")"; ctx.fillRect(0, 0, cw, ch); }
    }
    drawMagicEffect(scene.effect, localTime);
    drawOverlay(scene);
  }

  function locate(time) {
    let cursor = 0;
    for (let i = 0; i < sceneList.length; i++) {
      const len = sceneDuration(sceneList[i]);
      if (time < cursor + len || i === sceneList.length - 1) return { scene: sceneList[i], index: i, local: Math.max(0, Math.min(len, time - cursor)), start: cursor };
      cursor += len;
    }
    return { scene: null, index: -1, local: 0, start: 0 };
  }

  function drawAtTime(time) {
    if (!sceneList.length) { drawScene(null, 0); return; }
    const p = locate(Math.max(0, Math.min(totalDuration(), time)));
    if (p.scene.kind === "video" && p.scene.media && !playing) {
      const target = p.scene.start + p.local;
      if (Math.abs(p.scene.media.currentTime - target) > .12) {
        try { p.scene.media.currentTime = Math.min(p.scene.end, target); } catch {}
      }
    }
    drawScene(p.scene, p.local);
    $("preview-empty").hidden = true;
  }

  function updateReadout(time) {
    const total = totalDuration();
    $("playhead").max = String(Math.max(total, .1));
    $("playhead").value = String(Math.min(total, Math.max(0, time)));
    $("time-readout").textContent = timeLabel(time) + " / " + timeLabel(total);
    $("export-progress").firstElementChild.style.width = total ? (100 * time / total) + "%" : "0%";
    updateTimelinePlayhead(time);
  }

  function fillInspector() {
    const scene = sceneList[selected];
    const controls = ["scene-start", "scene-end", "scene-duration", "scene-title", "scene-caption", "scene-filter", "scene-effect", "scene-fit", "scene-transition", "split-scene", "duplicate-scene", "delete-scene", "move-up", "move-down"];
    for (const id of controls) $(id).disabled = !scene || playing;
    if (!scene) {
      $("selected-label").textContent = "Aucun plan sélectionné";
      $("scene-start").value = ""; $("scene-end").value = ""; $("scene-duration").value = "";
      $("scene-title").value = ""; $("scene-caption").value = "";
      $("scene-effect").value = "none";
      return;
    }
    $("selected-label").textContent = (selected + 1) + ". " + scene.name;
    const isVideo = scene.kind === "video";
    $("scene-start").disabled = !scene || !isVideo || playing;
    $("scene-end").disabled = !scene || !isVideo || playing;
    $("scene-duration").disabled = !scene || isVideo || playing;
    $("scene-start").value = isVideo ? scene.start.toFixed(2) : "0";
    $("scene-end").value = isVideo ? scene.end.toFixed(2) : "0";
    $("scene-duration").value = isVideo ? sceneDuration(scene).toFixed(2) : scene.duration.toFixed(2);
    $("scene-title").value = scene.title || "";
    $("scene-caption").value = scene.caption || "";
    $("scene-filter").value = scene.filter || "none";
    $("scene-effect").value = scene.effect || "none";
    $("scene-fit").value = scene.fit || "cover";
    $("scene-transition").value = scene.transition || "cut";
  }

  let timelineTrim = null;
  function startTimelineTrim(event,index,edge,handle) {
    const scene=sceneList[index];
    if(playing||!scene||event.button!==undefined&&event.button!==0||edge==="start"&&scene.kind!=="video")return;
    event.preventDefault();event.stopPropagation();
    timelineTrim={index,edge,startX:event.clientX,sourceStart:scene.start,sourceEnd:scene.end,duration:sceneDuration(scene),handle};
    handle.setPointerCapture?.(event.pointerId);
  }
  function moveTimelineTrim(event) {
    if(!timelineTrim)return;
    const state=timelineTrim,scene=sceneList[state.index];
    if(!scene)return;
    const delta=(event.clientX-state.startX)/timelineScale;
    if(scene.kind==="video"){
      if(state.edge==="start")scene.start=Math.max(0,Math.min(state.sourceEnd-.12,state.sourceStart+delta));
      else scene.end=Math.min(scene.media.duration,Math.max(state.sourceStart+.12,state.sourceEnd+delta));
    } else scene.duration=Math.max(.2,Math.min(600,state.duration+delta));
    const card=videoTrack.querySelectorAll(".timeline-clip")[state.index];
    if(card)card.style.width=Math.max(46,sceneDuration(scene)*timelineScale)+"px";
    if(selected===state.index){
      if(scene.kind==="video"){
        $("scene-start").value=scene.start.toFixed(2);
        $("scene-end").value=scene.end.toFixed(2);
      } else $("scene-duration").value=sceneDuration(scene).toFixed(2);
    }
    const playhead=Number($("playhead").value)||0;
    drawAtTime(playhead);
    $("time-readout").textContent=timeLabel(playhead)+" / "+timeLabel(totalDuration());
  }
  function endTimelineTrim() {
    if(!timelineTrim)return;
    const index=timelineTrim.index;timelineTrim=null;
    renderTimeline();
    const at=Math.min(totalDuration(),timeAtIndex(index));
    $("playhead").value=String(at);drawAtTime(at);updateReadout(at);
    say("Rognage appliqué : les points d’entrée et de sortie du clip ont été modifiés.");
  }

  function renderTimeline() {
    const total = totalDuration();
    const labelWidth = timelineLabelWidth();
    const contentWidth = Math.max(120, (timelineViewport?.clientWidth || 900) - labelWidth, total * timelineScale);
    timeline.style.width = (contentWidth + labelWidth) + "px";
    timeline.style.setProperty("--timeline-content-width", contentWidth + "px");
    renderTimelineRuler(contentWidth);
    videoTrack.replaceChildren();
    audioTrack.replaceChildren();
    if (!sceneList.length) {
      const empty = document.createElement("div"); empty.className = "timeline-empty";
      empty.textContent = "Importe tes vidéos ou tes images pour commencer. Les plans apparaîtront ici image par image.";
      videoTrack.append(empty);
      $("timeline-split").disabled = true;
    } else {
      sceneList.forEach((scene, index) => {
        const card = document.createElement("article");
        card.className = "timeline-clip" + (index === selected ? " selected" : "");
        card.style.width = Math.max(46, sceneDuration(scene) * timelineScale) + "px";
        card.draggable = !playing;
        card.setAttribute("aria-label","Plan "+(index+1)+" "+scene.name+" "+sceneDuration(scene).toFixed(1)+" secondes");
        card.setAttribute("aria-current", index === selected ? "true" : "false");
        const sourceStart=scene.kind==="video"?scene.start:0;
        const sourceEnd=scene.kind==="video"?scene.end:(scene.kind==="image"?1:0);
        const frames=(scene.thumbnails||[]).filter(frame=>typeof frame==="string"||frame.time>=sourceStart-.001&&frame.time<=sourceEnd+.001).map(frame=>typeof frame==="string"?frame:frame.src);
        const filmstrip = document.createElement("div"); filmstrip.className = "clip-filmstrip";
        if (frames.length) frames.forEach(src => { const image=document.createElement("img"); image.src=src; image.alt=""; filmstrip.append(image); });
        else { filmstrip.classList.add("thumbnail-empty"); filmstrip.textContent=scene.kind==="title"?"TITRE":"APERÇU"; }
        const label = document.createElement("div"); label.className = "clip-overlay";
        const title=document.createElement("strong");title.textContent=String(index+1).padStart(2,"0")+" · "+scene.name;
        const meta=document.createElement("span");meta.textContent=sceneDuration(scene).toFixed(1)+" s";
        label.append(title,meta);
        const leftHandle=document.createElement("button");leftHandle.type="button";leftHandle.className="trim-handle trim-left";leftHandle.title="Rogner le début du plan";leftHandle.setAttribute("aria-label","Rogner le début de "+scene.name);
        const rightHandle=document.createElement("button");rightHandle.type="button";rightHandle.className="trim-handle trim-right";rightHandle.title=scene.kind==="video"?"Rogner la fin du plan":"Modifier la durée";rightHandle.setAttribute("aria-label","Rogner la fin de "+scene.name);
        if(scene.kind==="video")leftHandle.addEventListener("pointerdown",event=>startTimelineTrim(event,index,"start",leftHandle));
        else leftHandle.hidden=true;
        rightHandle.addEventListener("pointerdown",event=>startTimelineTrim(event,index,"end",rightHandle));
        card.append(filmstrip,label,leftHandle,rightHandle);
        card.addEventListener("click",()=>{selected=index;const at=timeAtIndex(index);$("playhead").value=String(at);drawAtTime(at);updateReadout(at);fillInspector();renderTimeline();});
        card.addEventListener("dragstart",event=>{event.dataTransfer.setData("text/plain",String(index));event.dataTransfer.effectAllowed="move";});
        card.addEventListener("dragover",event=>{event.preventDefault();card.classList.add("drop-target");});
        card.addEventListener("dragleave",()=>card.classList.remove("drop-target"));
        card.addEventListener("drop",event=>{event.preventDefault();card.classList.remove("drop-target");const from=Number(event.dataTransfer.getData("text/plain"));if(Number.isInteger(from)&&from!==index&&from>=0&&from<sceneList.length){const [moved]=sceneList.splice(from,1);sceneList.splice(index,0,moved);selected=index;renderTimeline();updateReadout(timeAtIndex(index));}});
        videoTrack.append(card);
      });
      $("timeline-split").disabled = playing || selected < 0;
    }
    if (!soundtrack) {
      const emptyAudio=document.createElement("div");emptyAudio.className="audio-empty";emptyAudio.textContent="Ajoute une musique pour créer la piste audio.";audioTrack.append(emptyAudio);
    } else {
      const audioDuration=Math.max(.1,soundtrack.duration||0);
      let cursor=0,segment=0;
      while(cursor<total&&segment<160){
        const length=Math.min(audioDuration,total-cursor);
        const block=document.createElement("div");block.className="audio-clip"+(segment?" audio-repeat":"");
        block.style.left=(cursor*timelineScale)+"px";block.style.width=Math.max(16,length*timelineScale)+"px";
        block.textContent=(segment?"↻ ":"♫ ")+soundtrack.fileName;
        audioTrack.append(block);cursor+=length;segment++;
      }
    }
    renderMediaBin();
    fillInspector();
    $("scene-count").textContent = sceneList.length + " plan" + (sceneList.length > 1 ? "s" : "") + " · " + timeLabel(total);
    $("clear-scenes").disabled = !sceneList.length || playing;
    $("add-title-card").disabled = playing;
    $("export-video").disabled = !sceneList.length || playing;
    $("preview-play").disabled = !sceneList.length || playing;
    $("preview-stop").disabled = !playing;
    if (!playing) drawAtTime(Number($("playhead").value) || 0);
    updateTimelinePlayhead();
  }

  function moveScene(index, delta) {
    const next = index + delta;
    if (next < 0 || next >= sceneList.length || playing) return;
    const [scene] = sceneList.splice(index, 1);
    sceneList.splice(next, 0, scene);
    selected = next;
    renderTimeline();
    updateReadout(timeAtIndex(next));
  }

  function duplicateScene(index) {
    if (playing || !sceneList[index]) return;
    const copy = { ...sceneList[index], id: uniqueId(), name: sceneList[index].name + " (copie)" };
    sceneList.splice(index + 1, 0, copy);
    selected = index + 1;
    renderTimeline();
    updateReadout(timeAtIndex(selected));
    say("Plan dupliqué. Les deux plans utilisent le même média source.");
  }

  function addTitleCard() {
    const scene = { id: uniqueId(), kind: "title", name: "Carton titre", title: "Nouveau titre", caption: "", duration: 4, color: "#152640", filter: "none", fit: "contain", transition: "fade", effect: "none" };
    sceneList.push(scene); selected = sceneList.length - 1; renderTimeline(); updateReadout(timeAtIndex(selected));
    say("Carton ajouté. Modifie son titre, son texte et sa durée dans le panneau de réglages.");
  }

  function syncSoundtrackUI() {
    $("music-name").textContent = soundtrack ? soundtrack.fileName : "Aucune piste audio importée";
    $("music-volume").disabled = !soundtrack || playing;
    $("remove-music").disabled = !soundtrack || playing;
  }

  function waitForMedia(element, eventName, action) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Délai de lecture dépassé.")), 20000);
      const ok = () => finish();
      const bad = () => finish(new Error("Le média ne peut pas être lu dans ce navigateur."));
      function finish(error) {
        clearTimeout(timer);
        element.removeEventListener(eventName, ok);
        element.removeEventListener("error", bad);
        if (error) reject(error); else resolve();
      }
      element.addEventListener(eventName, ok, { once: true });
      element.addEventListener("error", bad, { once: true });
      try { action(); } catch (error) { finish(error); }
    });
  }

  async function captureVideoFrames(video, start, end) {
    const canvas = document.createElement("canvas");
    canvas.width = 144; canvas.height = 81;
    const context = canvas.getContext("2d");
    const frames = [];
    const originalTime = video.currentTime;
    const count = 12;
    try {
      for (let i = 0; i < count; i++) {
        const at = start + (end - start) * (count === 1 ? 0 : i / (count - 1));
        if (Math.abs(video.currentTime - at) > .04) {
          await waitForMedia(video, "seeked", () => { video.currentTime = at; });
        }
        if (video.readyState >= 2 && video.videoWidth) {
          context.fillStyle = "#0b111c"; context.fillRect(0,0,canvas.width,canvas.height);
          const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
          const w = video.videoWidth * scale, h = video.videoHeight * scale;
          context.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
          frames.push({ time: at, src: canvas.toDataURL("image/jpeg", .45) });
        }
      }
    } catch {}
    try {
      if (Math.abs(video.currentTime - originalTime) > .04) await waitForMedia(video, "seeked", () => { video.currentTime = originalTime; });
    } catch {}
    return frames;
  }

  function captureImageFrames(image) {
    const canvas = document.createElement("canvas");
    canvas.width = 144; canvas.height = 81;
    const context = canvas.getContext("2d");
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    context.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
    return [{ time: 0, src: canvas.toDataURL("image/jpeg", .55) }];
  }

  function timelineLabelWidth() {
    return parseFloat(getComputedStyle(timeline).getPropertyValue("--timeline-label-width")) || 92;
  }

  function updateTimelinePlayhead(time = Number($("playhead").value) || 0) {
    if (!timelinePlayhead) return;
    timelinePlayhead.style.left = (timelineLabelWidth() + Math.max(0, time) * timelineScale) + "px";
  }

  function seekTimelineAt(clientX, sourceElement) {
    if (playing || !sceneList.length) return;
    const rect = sourceElement.getBoundingClientRect();
    const time = Math.max(0, Math.min(totalDuration(), (clientX - rect.left) / timelineScale));
    const point = locate(time);
    if (point.index >= 0) { selected = point.index; fillInspector(); }
    $("playhead").value = String(time);
    drawAtTime(time);
    updateReadout(time);
    renderTimeline();
  }

  function renderMediaBin() {
    if (!mediaBin) return;
    mediaBin.replaceChildren();
    const seen = new Set();
    sceneList.forEach((scene, index) => {
      if (scene.kind === "title") return;
      const key = scene.fileName || scene.name;
      if (seen.has(key)) return;
      seen.add(key);
      const card = document.createElement("button");
      card.type = "button"; card.className = "media-bin-card";
      card.setAttribute("aria-label", "Source : " + scene.name + ". Aller au plan dans la timeline.");
      const strip = document.createElement("span"); strip.className = "media-bin-thumb";
      const frames = (scene.thumbnails || []).map(frame => typeof frame === "string" ? frame : frame.src);
      if (frames.length) frames.slice(0,4).forEach(src => { const image=document.createElement("img"); image.src=src; image.alt=""; strip.append(image); });
      else { strip.classList.add("thumbnail-empty"); strip.textContent = scene.kind === "image" ? "IMAGE" : "VIDÉO"; }
      const label=document.createElement("span"); label.className="media-bin-name"; label.textContent=scene.name;
      const meta=document.createElement("span"); meta.className="media-bin-meta"; meta.textContent=(scene.kind==="video"?"Vidéo":"Image")+" · "+sceneDuration(scene).toFixed(1)+" s";
      card.append(strip,label,meta);
      card.addEventListener("click",()=>{const target=sceneList.findIndex(item=>(item.fileName||item.name)===key);if(target>=0){selected=target;const at=timeAtIndex(target);$("playhead").value=String(at);drawAtTime(at);updateReadout(at);renderTimeline();}});
      mediaBin.append(card);
    });
    if (!seen.size) { const empty=document.createElement("p");empty.className="media-bin-empty";empty.textContent="Tes vidéos et images importées apparaîtront ici.";mediaBin.append(empty); }
  }

  function renderTimelineRuler(contentWidth) {
    timelineRuler.replaceChildren();
    timelineRuler.style.width = contentWidth + "px";
    const total = totalDuration();
    const step = total <= 12 ? 1 : total <= 60 ? 5 : total <= 300 ? 15 : 60;
    const tickCount = Math.min(180, Math.ceil(total / step));
    const actualStep = tickCount >= 180 ? total / 180 : step;
    for (let i=0;i<=tickCount;i++) {
      const t=Math.min(total,i*actualStep);
      const tick=document.createElement("span");tick.className="ruler-tick";
      tick.style.left=(t*timelineScale)+"px";
      const label=document.createElement("span");label.textContent=timeLabel(t).replace(/^00:/,"");
      tick.append(label);timelineRuler.append(tick);
    }
  }

  async function addVideo(file, blobUrl) {
    const url = blobUrl || URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata"; video.playsInline = true; video.muted = false;
    try {
      await waitForMedia(video, "loadedmetadata", () => { video.src = url; });
      if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error("Fichier vidéo invalide");
      const thumbnails = await captureVideoFrames(video, 0, video.duration);
      const scene = { id: uniqueId(), kind: "video", name: file.name || "Plan IA", fileName: file.name || "plan-ia.mp4", media: video, url, thumbnails, start: 0, end: video.duration, title: "", caption: "", filter: "none", fit: "cover", transition: "cut", effect: "none" };
      sceneList.push(scene); selected = sceneList.length - 1;
      renderTimeline(); updateReadout(timeAtIndex(selected));
      return scene;
    } catch (error) {
      if (!blobUrl) URL.revokeObjectURL(url);
      throw error;
    }
  }

  async function addImage(file) {
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      await waitForMedia(image, "load", () => { image.src = url; });
      const scene = { id: uniqueId(), kind: "image", name: file.name, fileName: file.name, image, url, thumbnails: captureImageFrames(image), duration: 4, title: "", caption: "", filter: "none", fit: "cover", transition: "cut" };
      sceneList.push(scene); selected = sceneList.length - 1;
      renderTimeline(); updateReadout(timeAtIndex(selected));
    } catch (error) { URL.revokeObjectURL(url); throw error; }
  }

  function releaseUnused(url) {
    if (!url) return;
    const stillUsed = sceneList.some(scene => scene.url === url);
    if (!stillUsed) URL.revokeObjectURL(url);
  }

  async function importFiles(files) {
    if (playing) return;
    let added = 0, rejected = 0;
    for (const file of files) {
      try {
        if (file.type.startsWith("video/")) { await addVideo(file); added++; }
        else if (file.type.startsWith("image/")) { await addImage(file); added++; }
        else if (file.type.startsWith("audio/")) { await setSoundtrack(file); added++; }
        else rejected++;
      } catch (error) { rejected++; say(file.name + " : " + error.message); }
    }
    mediaInput.value = "";
    if (added) say(added + " média(s) importé(s) dans le navigateur." + (rejected ? " " + rejected + " fichier(s) ignoré(s)." : ""));
    else if (rejected) say(rejected + " fichier(s) n’ont pas pu être importés.");
  }

  async function setSoundtrack(file) {
    if (soundtrackUrl) URL.revokeObjectURL(soundtrackUrl);
    soundtrackUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata"; audio.src = soundtrackUrl;
    await waitForMedia(audio, "loadedmetadata", () => audio.load());
    soundtrack = { element: audio, url: soundtrackUrl, fileName: file.name, duration: audio.duration };
    audio.volume = Number($("music-volume").value) / 100;
    audio.onended = () => { if (playing && exporting && soundtrack && soundtrack.duration > 0 && totalDuration() > soundtrack.duration) { soundtrack.element.currentTime = 0; soundtrack.element.play().catch(() => {}); } };
    syncSoundtrackUI();
    say("Piste audio importée. Elle sera lue sur toute la durée du montage.");
  }

  function ensureAudioContext() {
    if (!audioContext) audioContext = new AudioContext();
    return audioContext;
  }

  function ensureAudioNode(element, key, volume) {
    const context = ensureAudioContext();
    let node = audioNodes.get(key);
    if (!node) {
      const source = context.createMediaElementSource(element);
      const gain = context.createGain();
      source.connect(gain); gain.connect(context.destination);
      node = { source, gain };
      audioNodes.set(key, node);
    }
    node.gain.gain.value = volume;
    return node;
  }

  function syncSceneControls() {
    const scene = sceneList[selected];
    if (!scene || playing) return;
    if (scene.kind === "video") {
      const start = Number($("scene-start").value), end = Number($("scene-end").value);
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= scene.media.duration && end > start) { scene.start = start; scene.end = end; }
    } else {
      const duration = Number($("scene-duration").value);
      if (Number.isFinite(duration) && duration > 0 && duration <= 600) scene.duration = duration;
    }
    scene.title = $("scene-title").value.slice(0, 120);
    scene.caption = $("scene-caption").value.slice(0, 240);
    scene.filter = $("scene-filter").value;
    scene.effect = $("scene-effect").value;
    scene.fit = $("scene-fit").value;
    scene.transition = $("scene-transition").value;
    renderTimeline();
    updateReadout(timeAtIndex(selected));
  }

  function splitSelected() {
    if (playing || selected < 0) return;
    const scene = sceneList[selected];
    const local = Number($("playhead").value) - timeAtIndex(selected);
    if (local <= .12 || local >= sceneDuration(scene) - .12) { say("Place le curseur à l’intérieur du plan pour le couper."); return; }
    let second;
    if (scene.kind === "video") {
      const cut = scene.start + local;
      second = { ...scene, id: uniqueId(), name: scene.name + " — suite", start: cut };
      scene.end = cut;
    } else {
      second = { ...scene, id: uniqueId(), name: scene.name + " — suite", duration: scene.duration - local };
      scene.duration = local;
    }
    sceneList.splice(selected + 1, 0, second);
    selected++;
    renderTimeline(); updateReadout(timeAtIndex(selected));
    say("Plan coupé au curseur. Les deux morceaux restent ajustables séparément.");
  }

  function removeScene() {
    if (playing || selected < 0) return;
    const [removed] = sceneList.splice(selected, 1);
    if (removed) releaseUnused(removed.url);
    selected = Math.min(selected, sceneList.length - 1);
    renderTimeline(); updateReadout(Math.min(totalDuration(), Number($("playhead").value) || 0));
    say("Plan retiré du montage.");
  }

  function clearScenes() {
    if (playing) return;
    const urls = new Set(sceneList.map(s => s.url).filter(Boolean));
    sceneList.splice(0, sceneList.length);
    urls.forEach(url => URL.revokeObjectURL(url));
    selected = -1; renderTimeline(); updateReadout(0);
    say("La piste vidéo est vide.");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function saveProject() {
    const project = {
      app: "Interstelliarc Studio",
      version: 1,
      aspect: $("output-aspect").value,
      resolution: $("output-resolution").value,
      soundtrack: soundtrack ? soundtrack.fileName : "",
      scenes: sceneList.map(scene => ({
        kind: scene.kind, name: scene.name, fileName: scene.fileName || "",
        start: scene.start, end: scene.end, duration: scene.duration,
        title: scene.title || "", caption: scene.caption || "",
        filter: scene.filter || "none", fit: scene.fit || "cover", effect: scene.effect || "none",
        transition: scene.transition || "cut", color: scene.color || ""
      }))
    };
    downloadBlob(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }), "mia-projet-montage.json");
    say("Projet enregistré en JSON. Pour le rouvrir, importe d’abord les mêmes médias, puis charge ce fichier JSON.");
  }

  async function loadProject(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== "Interstelliarc Studio" || data.version !== 1 || !Array.isArray(data.scenes)) throw new Error("Fichier projet Mia non reconnu.");
      const byName = new Map();
      sceneList.forEach(scene => { if (scene.fileName) byName.set(scene.fileName, scene); });
      const rebuilt = [];
      let missing = 0;
      for (const item of data.scenes) {
        if (item.kind === "title") {
          rebuilt.push({ id: uniqueId(), kind: "title", name: item.name || "Carton titre", duration: seconds(item.duration) || 4, title: item.title || "", caption: item.caption || "", filter: item.filter || "none", fit: item.fit || "cover", effect: ["none","sparkles","glow","confetti"].includes(item.effect) ? item.effect : "none", transition: item.transition || "cut", color: item.color || "#152640" });
        } else {
          const asset = byName.get(item.fileName);
          if (!asset) { missing++; continue; }
          if (item.kind !== asset.kind) { missing++; continue; }
          rebuilt.push({ ...asset, id: uniqueId(), name: item.name || asset.name, start: asset.kind === "video" ? Math.min(asset.media.duration, seconds(item.start)) : undefined, end: asset.kind === "video" ? Math.min(asset.media.duration, Math.max(seconds(item.start) + .1, seconds(item.end))) : undefined, duration: asset.kind !== "video" ? seconds(item.duration) || 4 : undefined, title: item.title || "", caption: item.caption || "", filter: item.filter || "none", fit: item.fit || "cover", effect: ["none","sparkles","glow","confetti"].includes(item.effect) ? item.effect : "none", transition: item.transition || "cut" });
        }
      }
      sceneList.splice(0, sceneList.length, ...rebuilt);
      $("output-aspect").value = ["landscape", "portrait", "square"].includes(data.aspect) ? data.aspect : "landscape";
      $("output-resolution").value = data.resolution === "1080" ? "1080" : "720";
      setCanvasSize(); selected = sceneList.length ? 0 : -1;
      renderTimeline(); updateReadout(0);
      say("Projet chargé." + (missing ? " " + missing + " média(s) manquant(s) : importe les fichiers originaux avant le projet." : ""));
    } catch (error) { say("Impossible de charger le projet : " + error.message); }
    projectInput.value = "";
  }

  function drawCurrent() {
    const t = Number($("playhead").value) || 0;
    drawAtTime(t);
    const point = locate(t);
    if (point.index >= 0 && selected !== point.index) { selected = point.index; fillInspector(); renderTimeline(); }
    updateReadout(t);
  }

  function pauseAll() {
    for (const scene of sceneList) if (scene.kind === "video") { try { scene.media.pause(); } catch {} }
    if (soundtrack) { try { soundtrack.element.pause(); } catch {} }
  }

  async function playTimeline(shouldExport) {
    if (playing || !sceneList.length) return;
    if (sceneList.some(scene => scene.kind === "video" && (scene.start < 0 || scene.end <= scene.start || scene.end > scene.media.duration + .05))) {
      say("Vérifie les points de coupe : fin après début et dans la durée source."); return;
    }
    const total = totalDuration();
    if (!(total > 0)) { say("Ajoute une scène d’une durée valide."); return; }
    let stream = null, audioDestination = null, selectedAudioNodes = [];
    let doneRecorder = null;
    try {
      if (shouldExport) {
        if (!window.MediaRecorder || !canvas.captureStream) throw new Error("L’export vidéo n’est pas pris en charge par ce navigateur.");
        const context = ensureAudioContext();
        await context.resume();
        audioDestination = context.createMediaStreamDestination();
        const uniqueVideos = new Set(sceneList.filter(s => s.kind === "video").map(s => s.media));
        for (const media of uniqueVideos) {
          const key = media;
          const node = ensureAudioNode(media, key, 1);
          node.gain.connect(audioDestination);
          selectedAudioNodes.push(node);
        }
        if (soundtrack) {
          soundtrackGain = ensureAudioNode(soundtrack.element, soundtrack, Number($("music-volume").value) / 100);
          soundtrackGain.gain.connect(audioDestination);
          selectedAudioNodes.push(soundtrackGain);
        }
        stream = canvas.captureStream(24);
        for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
        const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
        recorder = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: $("output-resolution").value === "1080" ? 12000000 : 8000000 }) : new MediaRecorder(stream);
        const chunks = [];
        doneRecorder = new Promise((resolve, reject) => {
          recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
          recorder.onerror = () => reject(new Error("Erreur pendant l’encodage du fichier."));
          recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
        });
        drawAtTime(0);
        recorder.start(500);
      }
      if (soundtrack) {
        soundtrack.element.currentTime = 0;
        soundtrack.element.volume = Number($("music-volume").value) / 100;
        soundtrack.element.play().catch(() => {});
      }
      playing = true; exporting = shouldExport; playStart = performance.now(); playToken++;
      const token = playToken;
      renderTimeline();
      $("preview-play").disabled = true; $("preview-stop").disabled = false;
      say(shouldExport ? "Export en cours à vitesse réelle. Garde cette page ouverte jusqu’au téléchargement." : "Lecture de l’aperçu en cours.");
      await new Promise(resolve => {
        const step = now => {
          if (!playing || token !== playToken) { resolve(); return; }
          const t = Math.min(total, (now - playStart) / 1000);
          const point = locate(t);
          if (point.scene && point.scene.kind === "video") {
            const media = point.scene.media;
            const sourceTime = Math.min(point.scene.end, point.scene.start + point.local);
            if (Math.abs(media.currentTime - sourceTime) > .8) {
              try { media.currentTime = sourceTime; } catch {}
            }
            if (media.paused && t < total) media.play().catch(() => {});
          }
          for (const scene of sceneList) if (scene.kind === "video" && scene.media !== point.scene?.media) scene.media.pause();
          drawAtTime(t); updateReadout(t);
          if (t >= total) { resolve(); return; }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });
      cancelAnimationFrame(raf);
      playing = false; pauseAll();
      if (shouldExport && recorder && recorder.state !== "inactive") recorder.stop();
      if (shouldExport) {
        const blob = await doneRecorder;
        if (!blob.size) throw new Error("Le navigateur a produit un fichier vide.");
        const ext = blob.type.startsWith("video/mp4") ? "mp4" : "webm";
        downloadBlob(blob, "mia-montage." + ext);
        $("result-link").href = URL.createObjectURL(blob);
        $("result-link").download = "mia-montage." + ext;
        $("result-link").hidden = false;
        $("result-video").src = $("result-link").href;
        $("result-video").hidden = false;
        $("result-video").load();
        say("Export terminé : " + ext.toUpperCase() + ", " + Math.max(1, Math.round(blob.size / 1048576)) + " Mo. Copie téléchargée sur ton appareil.");
      } else {
        say("Aperçu terminé.");
      }
    } catch (error) {
      playing = false; pauseAll();
      if (recorder && recorder.state !== "inactive") recorder.stop();
      say("Lecture ou export interrompu : " + (error.message || error));
    } finally {
      cancelAnimationFrame(raf);
      playing = false; exporting = false; pauseAll();
      if (audioDestination && selectedAudioNodes.length) {
        for (const node of selectedAudioNodes) { try { node.gain.disconnect(audioDestination); } catch {} }
      }
      if (stream) stream.getTracks().forEach(track => track.stop());
      renderTimeline();
    }
  }

  function addGeneratedVideo(video) {
    if (!video || !video.currentSrc) { say("Le clip IA n’est pas encore prêt."); return; }
    say("Ajout du clip IA au montage…");
    fetch(video.currentSrc).then(response => {
      if (!response.ok) throw new Error("Le clip généré n’est plus disponible.");
      return response.blob();
    }).then(blob => {
      const name = "plan-ia-" + new Date().toISOString().replace(/[:.]/g, "-") + (blob.type.includes("mp4") ? ".mp4" : ".webm");
      return addVideo({ name, type: blob.type }, URL.createObjectURL(blob));
    }).then(() => {
      location.hash = "montage";
      say("Clip IA ajouté à la fin de la piste.");
    }).catch(error => say("Impossible d’ajouter ce clip : " + error.message));
  }

  $("import-media").addEventListener("click", () => mediaInput.click());
  mediaInput.addEventListener("change", () => importFiles([...mediaInput.files]));
  $("import-music").addEventListener("click", () => musicInput.click());
  musicInput.addEventListener("change", async () => { const f = musicInput.files?.[0]; if (f) await setSoundtrack(f); musicInput.value = ""; });
  $("remove-music").addEventListener("click", () => {
    if (!soundtrack || playing) return;
    const node = audioNodes.get(soundtrack);
    if (node) { try { node.source.disconnect(); node.gain.disconnect(); } catch {} audioNodes.delete(soundtrack); }
    URL.revokeObjectURL(soundtrack.url); soundtrack = null; soundtrackUrl = ""; syncSoundtrackUI(); say("Piste audio retirée.");
  });
  $("music-volume").addEventListener("input", () => {
    if (soundtrack) soundtrack.element.volume = Number($("music-volume").value) / 100;
    const node = soundtrack && audioNodes.get(soundtrack);
    if (node) node.gain.gain.value = Number($("music-volume").value) / 100;
    $("music-volume-value").textContent = $("music-volume").value + "%";
  });
  $("add-title-card").addEventListener("click", addTitleCard);
  $("clear-scenes").addEventListener("click", clearScenes);
  $("preview-play").addEventListener("click", () => playTimeline(false));
  $("preview-stop").addEventListener("click", () => { if (playing) { playing = false; playToken++; cancelAnimationFrame(raf); pauseAll(); say("Lecture arrêtée."); } });
  $("export-video").addEventListener("click", () => playTimeline(true));
  $("split-scene").addEventListener("click", splitSelected);
  $("delete-scene").addEventListener("click", removeScene);
  $("duplicate-scene").addEventListener("click", () => duplicateScene(selected));
  $("move-up").addEventListener("click", () => moveScene(selected, -1));
  $("move-down").addEventListener("click", () => moveScene(selected, 1));
  projectInput.addEventListener("change", () => { const f = projectInput.files?.[0]; if (f) loadProject(f); });
  $("save-project").addEventListener("click", saveProject);
  $("scene-start").addEventListener("change", syncSceneControls);
  $("scene-end").addEventListener("change", syncSceneControls);
  $("scene-duration").addEventListener("change", syncSceneControls);
  ["scene-title", "scene-caption", "scene-filter", "scene-fit", "scene-transition"].forEach(id => {
    $(id).addEventListener(id.includes("title") || id.includes("caption") ? "input" : "change", syncSceneControls);
  });
  $("output-aspect").addEventListener("change", setCanvasSize);
  $("output-resolution").addEventListener("change", setCanvasSize);
  $("playhead").addEventListener("input", () => { if (!playing) drawCurrent(); });
  $("timeline-zoom").addEventListener("input", () => {
    timelineScale = Number($("timeline-zoom").value) || 44;
    $("timeline-scale-readout").textContent = timelineScale + " px/s";
    renderTimeline();
  });
  $("timeline-split").addEventListener("click", splitSelected);
  let timelineScrubbing = false;
  timelineRuler.addEventListener("pointerdown", event => {
    if (event.button !== undefined && event.button !== 0) return;
    timelineScrubbing = true;
    timelineRuler.setPointerCapture?.(event.pointerId);
    seekTimelineAt(event.clientX, videoTrack);
  });
  timelineRuler.addEventListener("pointermove", event => {
    if (timelineScrubbing) seekTimelineAt(event.clientX, videoTrack);
  });
  window.addEventListener("pointermove",moveTimelineTrim);
  window.addEventListener("pointerup",endTimelineTrim);
  window.addEventListener("pointercancel",endTimelineTrim);
  timelineRuler.addEventListener("pointerup", () => { timelineScrubbing = false; });
  timelineRuler.addEventListener("pointercancel", () => { timelineScrubbing = false; });
  for (const surface of [videoTrack, audioTrack]) {
    surface.addEventListener("pointerdown", event => {
      if (event.target.closest(".timeline-clip,.audio-clip")) return;
      if (event.button !== undefined && event.button !== 0) return;
      seekTimelineAt(event.clientX, videoTrack);
    });
  }
  $("send-to-editor").addEventListener("click", () => addGeneratedVideo($("video")));
  const dropZone = $("montage");
  dropZone.addEventListener("dragover", event => { event.preventDefault(); dropZone.classList.add("drop-active"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drop-active"));
  dropZone.addEventListener("drop", event => { event.preventDefault(); dropZone.classList.remove("drop-active"); importFiles([...event.dataTransfer.files]); });
  let aiUndoState = null;
  const allowedFilters = new Set(["none","contrast(1.13) saturate(.92)","sepia(.18) saturate(1.12)","saturate(.78) hue-rotate(10deg)","grayscale(1) contrast(1.12)","sepia(.34) contrast(1.08) saturate(.82)","brightness(1.08) saturate(1.3) contrast(1.04)"]);
  const allowedEffects = new Set(["none","sparkles","glow","confetti"]);
  function getEditorState() {
    return {
      aspect: $("output-aspect").value,
      resolution: $("output-resolution").value,
      soundtrack: soundtrack ? { name: soundtrack.fileName, volume: Number($("music-volume").value) } : null,
      clips: sceneList.map(scene => ({
        id: scene.id, name: String(scene.name || "").slice(0,100), kind: scene.kind,
        duration: Number(sceneDuration(scene).toFixed(2)),
        sourceDuration: scene.kind === "video" ? Number(scene.media.duration.toFixed(2)) : null,
        start: scene.kind === "video" ? Number(scene.start.toFixed(2)) : null,
        end: scene.kind === "video" ? Number(scene.end.toFixed(2)) : null,
        title: scene.title || "", caption: scene.caption || "",
        filter: scene.filter || "none", effect: scene.effect || "none", fit: scene.fit || "cover", transition: scene.transition || "cut"
      }))
    };
  }
  function applyEditorActions(actions) {
    if (playing || exporting) throw new Error("Arrête l’aperçu ou l’export avant de modifier le montage.");
    if (!Array.isArray(actions) || !actions.length || actions.length > 24) throw new Error("La liste de retouches est vide ou trop longue.");
    const draft = sceneList.map(scene => ({...scene}));
    let nextAspect = $("output-aspect").value;
    let nextResolution = $("output-resolution").value;
    let nextVolume = Number($("music-volume").value);
    for (const action of actions) {
      if (!action || typeof action.type !== "string") throw new Error("Action de montage non reconnue.");
      if (action.type === "add_title") {
        const title = String(action.title || "").trim().slice(0,120);
        const caption = String(action.caption || "").trim().slice(0,240);
        const duration = Number(action.duration);
        if (!title || !Number.isFinite(duration) || duration < .3 || duration > 20) throw new Error("Carton titre invalide.");
        const card = {id:uniqueId(),kind:"title",name:title,title,caption,duration,color:"#152640",filter:"none",fit:"contain",transition:"fade",_aiPosition:action.position === "beginning" ? "beginning" : "end"};
        if (card._aiPosition === "beginning") draft.unshift(card); else draft.push(card);
        continue;
      }
      if (action.type === "set_output") {
        if (["landscape","portrait","square"].includes(action.aspect)) nextAspect = action.aspect;
        if (["720","1080"].includes(String(action.resolution))) nextResolution = String(action.resolution);
        continue;
      }
      if (action.type === "set_music_volume") {
        if (!soundtrack) throw new Error("Ajoute une piste musicale avant de demander son réglage.");
        const volume = Number(action.volume);
        if (!Number.isFinite(volume) || volume < 0 || volume > 100) throw new Error("Volume invalide.");
        nextVolume = volume;
        continue;
      }
      if (action.type === "reorder") {
        if (!Array.isArray(action.ids) || action.ids.length !== sceneList.length || new Set(action.ids).size !== sceneList.length) throw new Error("L’ordre proposé ne correspond pas à tous les plans du montage.");
        const originalIds = new Set(sceneList.map(scene=>scene.id));
        const byId = new Map(draft.filter(scene=>originalIds.has(scene.id)).map(scene => [scene.id,scene]));
        if (action.ids.some(id => !byId.has(id))) throw new Error("Mia a référencé un plan absent du projet.");
        const added = draft.filter(scene=>!originalIds.has(scene.id));
        const beginning = added.filter(scene=>scene._aiPosition==="beginning");
        const ending = added.filter(scene=>scene._aiPosition!=="beginning");
        draft.splice(0,draft.length,...beginning,...action.ids.map(id=>byId.get(id)),...ending);
        continue;
      }
      const scene = draft.find(item => item.id === action.id);
      if (!scene) throw new Error("Mia a référencé un plan absent du projet.");
      if (action.type === "trim") {
        if (scene.kind !== "video") throw new Error("Seules les vidéos peuvent être recoupées à la source.");
        const start = Number(action.start), end = Number(action.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start + .15 || end > scene.media.duration + .02) throw new Error("Points de coupe hors de la durée du clip.");
        scene.start = start; scene.end = Math.min(end,scene.media.duration);
      } else if (action.type === "update_clip") {
        if (action.title !== undefined) scene.title = String(action.title).slice(0,120);
        if (action.caption !== undefined) scene.caption = String(action.caption).slice(0,240);
        if (action.filter !== undefined) {
          if (!allowedFilters.has(action.filter)) throw new Error("Filtre non disponible dans l’éditeur.");
          scene.filter = action.filter;
        }
        if (action.effect !== undefined) {
          if (!allowedEffects.has(action.effect)) throw new Error("Effet magique non disponible dans l’éditeur.");
          scene.effect = action.effect;
        }
        if (action.fit !== undefined) {
          if (!["cover","contain"].includes(action.fit)) throw new Error("Cadrage non disponible.");
          scene.fit = action.fit;
        }
        if (action.transition !== undefined) {
          if (!["cut","fade"].includes(action.transition)) throw new Error("Transition non disponible.");
          scene.transition = action.transition;
        }
      } else throw new Error("Mia a proposé une action non disponible.");
    }
    aiUndoState = {scenes:sceneList.map(scene=>({...scene})),selected,aspect:$("output-aspect").value,resolution:$("output-resolution").value,volume:Number($("music-volume").value)};
    sceneList.splice(0,sceneList.length,...draft);
    $("output-aspect").value = nextAspect;
    $("output-resolution").value = nextResolution;
    $("music-volume").value = String(nextVolume);
    $("music-volume-value").textContent = nextVolume + "%";
    if (soundtrack) soundtrack.element.volume = nextVolume / 100;
    selected = selected < 0 && sceneList.length ? 0 : Math.min(selected,sceneList.length-1);
    setCanvasSize();
    renderTimeline();
    updateReadout(Math.min(totalDuration(),Number($("playhead").value)||0));
    $("editor-ai-undo").disabled = false;
    say("Mia a appliqué " + actions.length + " retouche(s). Le projet reste modifiable.");
    return getEditorState();
  }
  function undoEditorActions() {
    if (!aiUndoState || playing || exporting) return false;
    sceneList.splice(0,sceneList.length,...aiUndoState.scenes);
    selected = aiUndoState.selected;
    $("output-aspect").value = aiUndoState.aspect;
    $("output-resolution").value = aiUndoState.resolution;
    $("music-volume").value = String(aiUndoState.volume);
    $("music-volume-value").textContent = aiUndoState.volume + "%";
    if (soundtrack) soundtrack.element.volume = aiUndoState.volume / 100;
    aiUndoState = null;
    setCanvasSize();
    renderTimeline();
    updateReadout(0);
    $("editor-ai-undo").disabled = true;
    say("Dernière intervention de Mia annulée.");
    return true;
  }
  window.MiaMontage = { addGeneratedVideo, getEditorState, applyEditorActions, undoEditorActions };
  setCanvasSize();
  syncSoundtrackUI();
  renderTimeline();
  updateReadout(0);
})()
