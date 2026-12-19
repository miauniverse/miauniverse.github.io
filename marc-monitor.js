(() => {
  const stage = document.querySelector('#avatar');
  if (!stage) return;
  const css = document.createElement('style');
  css.textContent = `
    #marc-screen {position:absolute;z-index:95;bottom:15%;right:5%;width:clamp(120px,37%,240px);
      padding:10px;background:#102732;color:white;border:4px solid #45535a;border-radius:8px;
      box-shadow:0 6px 12px #0006;pointer-events:auto;font:600 14px/1.3 system-ui;cursor:pointer}
    #marc-screen[hidden],#marc-reader:not([open]) {display:none!important}
    #marc-reader {position:fixed;inset:0;margin:0;padding:0;border:none;width:100vw;height:100dvh;
      max-width:none;max-height:none;background:#000;color:#edf6ff;overscroll-behavior:contain}
    #marc-reader::backdrop {background:transparent}
    #marc-reader article {box-sizing:border-box;min-height:100%;padding:80px max(6vw,calc(50vw - 33ch));
      font:17px/1.55 system-ui;overflow-wrap:anywhere;background:#081823}
    #marc-reader a {color:#81dfed;text-decoration:underline}
    #marc-reader button {position:fixed;right:5vw;top:max(16px,env(safe-area-inset-top));width:48px;
      height:48px;border-radius:50%;background:#213847;color:white;font-size:26px}
    body:has(#marc-reader[open]) {overflow:hidden}
    #avatar .marc-video-layer {position:absolute;inset:0;display:grid;place-items:center;z-index:80;isolation:isolate;container-type:size;pointer-events:none}
    #avatar .marc-video-frame {position:relative;width:min(100cqw,150cqh);aspect-ratio:3/2}
    #avatar .marc-gesture {position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
    #avatar .marc-video-frame #marc-screen {left:42.6%;top:32%;bottom:auto;right:auto;width:19.5%;height:24%;min-width:0;padding:0 3px;border-width:2px;border-radius:4px;
       font:600 clamp(10px,2.4cqw,15px)/1.1 system-ui}
  `;
  document.head.append(css);
  const screen = document.createElement('button');
  screen.id = 'marc-screen';
  screen.type = 'button';
  screen.hidden = true;
  const layer = document.createElement('div');
  layer.className = 'marc-video-layer';
  const frame = document.createElement('div');
  frame.className = 'marc-video-frame';
  frame.append(screen);
  layer.append(frame);
  stage.append(layer);
  const reader = document.createElement('dialog');
  reader.id = 'marc-reader';
  reader.setAttribute('aria-label','Résultats de recherche');
  reader.innerHTML = '<article><button aria-label="Fermer">×</button><h2>Résultats de recherche</h2><div></div></article>';
  document.body.append(reader);
  const article = reader.firstChild;
  const list = article.lastChild;
  let closing = false;
  screen.onclick = () => {
    if (!screen.hidden && !reader.open) reader.showModal();
  };
  async function close() {
    if (closing) return;
    closing = true;
    const rect = screen.getBoundingClientRect();
    article.style.visibility = 'hidden';
    reader.scrollTop = 0;
    try {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const transform = `translate(${rect.left}px,${rect.top}px) scale(${rect.width/reader.offsetWidth},${rect.height/reader.offsetHeight})`;
        await reader.animate([{transform:'none',offset:0.22},{transform}], {
          duration:490,easing:'ease-in-out',fill:'forwards'
        }).finished;
      }
    } finally {
      reader.close();
      reader.getAnimations().forEach(a => a.cancel());
      article.style.visibility = '';
      closing = false;
    }
  }
  reader.style.transformOrigin = 'top left';
  reader.oncancel = e => { e.preventDefault(); close(); };
  article.firstChild.onclick = close;

  // Only install matched, transparent foreground clips over a fixed still.
  let clips = {}, held, busy = false, result, turned = false;
  let next = 0, current = 0, resetPending = false, latestSequence = 0, displayed = 0;
  function play(src, done) {
    if (!src) return done(false);
    busy = true;
    const video = document.createElement('video');
    video.className = 'marc-gesture';
    video.muted = video.playsInline = true;
    video.style.visibility = 'hidden';
    frame.insertBefore(video,screen);
    let finished = false;
    function reveal() {
      if (finished) return;
      held?.remove();
      held = video;
      video.style.visibility = '';
    }
    function finish(ok) {
      if (finished) return;
      if (ok) reveal();
      else video.remove();
      finished = true;
      busy = false;
      done(ok);
    }
    video.onended = () => finish(true);
    video.onerror = () => finish(false);
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
    else video.onplaying = reveal;
    video.src = src;
    video.play().catch(() => finish(false));
  }
  function present() {
    if (busy || !result) return;
    if (!turned && result.state === 'available' && (clips.pivots || clips.pivot)) {
      const currentSequence = latestSequence;
      const pivot = clips.pivots ? clips.pivots[current = next++ % clips.pivots.length] : clips.pivot;
      play(pivot, ok => {
        turned = ok;
        if (!ok) { clips.pivots = null; clips.pivot = null; }
        if (resetPending || currentSequence !== latestSequence) restore();
        else present();
      });
      return;
    }
    displayed = latestSequence;
    list.replaceChildren();
    for (const item of result.sources || []) {
      let url;
      try { url = new URL(item.url); } catch { continue; }
      if (url.protocol !== 'https:' || url.username || url.password) continue;
      const link = document.createElement('a');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = item.title || url.hostname;
      const excerpt = document.createElement('p');
      excerpt.textContent = item.description || url.hostname;
      list.append(link, excerpt);
    }
    const count = list.querySelectorAll('a').length;
    if (!count) list.textContent = result.state === 'none' ? 'Aucune source trouvée.' : 'Recherche indisponible.';
    screen.textContent = count ? `Voir ${count} source${count > 1 ? 's' : ''}` : list.textContent;
    screen.hidden = false;
  }
  function restore() {
    if (busy) { resetPending = true; return; }
    resetPending = false;
    if (!turned || !clips.returns?.[current]) { present(); return; }
    play(clips.returns[current], ok => {
      turned = false;
      if (!ok) { held?.remove(); held = null; }
      present();
    });
  }
  window.marcMonitor = {
    configure({still,wait,pivot,pivots,returns}) {
      clips = {wait,pivot,pivots,returns};
      const base = document.createElement('img');
      base.className = 'marc-gesture';
      base.alt = '';
      base.decoding = 'async';
      base.src = still;
      frame.insertBefore(base, screen);
    },
    update(data) {
      if (data.state === 'waiting') {
        latestSequence++;
        result = null;
        screen.hidden = true;
        if (turned || busy) restore();
        else if (clips.wait) play(clips.wait, present);
      } else {
        result = data;
        if (displayed !== latestSequence || screen.hidden) present();
      }
    }
  };
  window.marcMonitor.configure({
    still:'./assets/marc-monitor/repos.webp',
    pivots:['./assets/marc-monitor/droite.mp4','./assets/marc-monitor/gauche.mp4'],
    returns:['./assets/marc-monitor/retour-droite.mp4','./assets/marc-monitor/retour-gauche.mp4']
  });
})();
