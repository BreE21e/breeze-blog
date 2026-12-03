(() => {
  "use strict";
  const run = document.querySelector(".motion-run");
  if (!run) return;
  const find = selector => document.querySelector(selector);
  const screen = find(".motion-screen");
  const cover = find(".cover-sheet");
  const deck = find(".tape-space");
  const environment = find(".tape-environment");
  const hits = find(".tape-hits");
  const header = find(".site-head");
  const archive = find("#archive");
  const anchor = find("#tape-gallery");
  const jump = find(".enter-tapes");
  const dialog = find(".tape-preview");
  const prev = find(".tape-prev");
  const next = find(".tape-next");
  const soundToggle = find(".sound-toggle");
  const records = Array.isArray(window.BREE2E_TAPES) ? window.BREE2E_TAPES : [];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
  function smooth(n) { n = clamp(n); return n * n * (3 - 2 * n); }

  // The opening mosaic is a short one-off draw. Scrolling immediately hands control to the reader.
  let stopIntro = () => {};
  function startIntro() {
    if (reduced.matches || window.scrollY > 6 || location.hash || document.documentElement.dataset.arrival) return;
    const curtain = find(".pixel-curtain");
    const ctx = curtain.getContext("2d");
    cover.classList.add("is-entering");
    const started = performance.now();
    let introFrame = 0;
    const size = Math.max(10, Math.round(cover.clientWidth / 52));
    const w = Math.ceil(cover.clientWidth / size);
    const h = Math.ceil(cover.clientHeight / size);
    const horizon = find(".paper-sky").offsetHeight;
    curtain.width = cover.clientWidth;
    curtain.height = cover.clientHeight;
    const seed = (x, y) => {
      const v = Math.sin(x * 89.73 + y * 217.31 + 14.71) * 43758.5453;
      return v - Math.floor(v);
    };
    if (ctx) {
      const bg = getComputedStyle(cover).getPropertyValue("--paper-white").trim();
      curtain.hidden = false;
      ctx.fillStyle = bg;
      function mosaic(now) {
        const elapsed = (now - started) / 600;
        if (elapsed >= 1) { curtain.hidden = true; return; }
        ctx.clearRect(0, 0, curtain.width, curtain.height);
        for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
          if (seed(x, y) > .07 + .93 * smooth(elapsed)) ctx.fillRect(x * size, horizon + y * size, size, size);
        }
        introFrame = requestAnimationFrame(mosaic);
      }
      mosaic(started);
    }
    let timer = window.setTimeout(() => stopIntro(), 3700);
    stopIntro = () => {
      cover.classList.remove("is-entering");
      curtain.hidden = true;
      cancelAnimationFrame(introFrame);
      clearTimeout(timer);
      stopIntro = () => {};
    };
  }

  let audio;
  let sound = true;
  try { sound = localStorage.getItem("bree2e-tape-sound") !== "off"; } catch {}
  function updateSound() {
    soundToggle.setAttribute("aria-pressed", String(sound));
    soundToggle.querySelector("span").textContent = sound ? "声音开" : "声音关";
  }
  function clickSound() {
    if (!sound) return;
    if (!audio) { audio = new Audio("assets/tape-click.wav"); audio.volume = .70; }
    audio.currentTime = 0;
    const play = audio.play();
    if (play) play.catch(() => {});
  }
  soundToggle.addEventListener("click", () => {
    sound = !sound;
    try { localStorage.setItem("bree2e-tape-sound", sound ? "on" : "off"); } catch {}
    updateSound();
    if (sound) clickSound();
    else if (audio) audio.pause();
  });
  updateSound();

  let stage, stageFailed = false, selectIndex = 0, slot = 0;
  let top = 0, headerHeight = 0, travel = 1, width = 0, height = 0;
  let progress = 0, sceneVisible = false, frame = 0, lastDraw = 0, lastMix = -1;
  let scrollDirty = false, point = null, pending = null, poseDirty = true;
  let yawTarget = 0, pitchTarget = 0, lx = 0, ly = 0, lightX = 0, lightY = 0;
  let lastButton=null, focus=0, viewYaw=-.32, viewPitch=-.65, viewRoll=-.14;
  let deckTop=0, archiveOffset=0, coverHeight=0, prewarmQueued=false, warmVersion=0;
  const searchDialog=find(".search-dialog"), previewImage=find(".preview-image");
  const coverCache=new Map();
  const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const idle=task=>window.requestIdleCallback ? requestIdleCallback(task,{timeout:500}) : setTimeout(task,45);
  function warmCover(index) {
    const note=records[index];
    if (!note) return;
    const art=note.preview || note.art;
    if (coverCache.has(art)) return;
    const image=new Image();
    image.decoding="async"; image.src="assets/"+art;
    image.decode?.().catch(()=>{});
    coverCache.set(art,image);
    if(coverCache.size>6)coverCache.delete(coverCache.keys().next().value);
  }
  function warmNearby() {
    const version=++warmVersion;
    const queue=[selectIndex,selectIndex+1,selectIndex-1].filter(i=>records[i]);
    function nextAsset() {
      if(version!==warmVersion || !queue.length || document.hidden)return;
      const index=queue.shift();
      warmCover(index);
      if (stage && !pending) stage.getTexture(index);
      if(queue.length)idle(nextAsset);
    }
    idle(nextAsset);
  }
  function cancelPick() {
    if (!pending) return;
    pending=null; deck.removeAttribute("aria-busy"); poseDirty=true; wake();
  }
  const twoDigits = value => String(value).padStart(2, "0");
  function setIndex(index) {
    selectIndex=clamp(index,0,records.length-1);
    find(".deck-count").textContent=twoDigits(selectIndex+1)+" / "+twoDigits(records.length);
    prev.disabled=selectIndex===0;next.disabled=selectIndex===records.length-1;
    poseDirty=true;warmNearby();
  }
  function choose(index) {
    cancelPick(); setIndex(index);
    if(reduced.matches)slot=selectIndex;
    wake();
  }
  function preview(index,button) {
    const record=records[index];
    if (!record || dialog.open || pending?.index===index) return;
    setIndex(index);lastButton=button;
    find("#preview-title").textContent=record.title;
    find(".preview-summary").textContent=record.summary;
    find(".preview-category").textContent=record.category;
    find(".preview-date").textContent=(record.date || "").replace(/-/g,".");
    find(".preview-read").setAttribute("href",record.url);
    warmCover(index);
    previewImage.src="assets/"+(record.preview || record.art);
    previewImage.decode?.().catch(()=>{});
    clickSound();
    pending={index,since:performance.now(),duration:reduced.matches || stageFailed ? 0 : 420+Math.min(2,Math.abs(index-slot))*95,
      slot,yaw:viewYaw,pitch:viewPitch,roll:viewRoll,focus,landed:false};
    deck.setAttribute("aria-busy","true");
    if(stageFailed)openPreview(); else wake();
  }
  function openPreview() {
    if (!pending || dialog.open) return;
    pending=null;deck.removeAttribute("aria-busy");
    dialog.showModal();lastDraw=0;
  }
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape" && pending){event.preventDefault();cancelPick();}
  });
  find(".preview-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => {
    poseDirty=true;lastDraw=0;
    if (lastButton?.isConnected && !deck.inert) lastButton.focus({preventScroll: true});
    wake();
  });

  function ensureStage() {
    if (stage || stageFailed || !records.length) return;
    try {
      stage = new window.BreE2eCassetteStage(find(".tape-canvas"), hits, records, choose, preview, wake);
      stage.resize(width, height);
      warmNearby();
    } catch {
      stageFailed = true;
      hits.classList.add("flat-picks");
      hits.replaceChildren();
      records.forEach((note, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = note.title;
        button.setAttribute("aria-haspopup", "dialog");
        button.addEventListener("click", () => preview(index, button));
        hits.append(button);
      });
    }
  }
  function draw(now) {
    frame=0;
    if(document.hidden)return;
    const scrolled=scrollDirty;
    if(scrolled){scrollDirty=false;onScroll();}
    if(!sceneVisible || dialog.open || searchDialog?.open){
      if (!sceneVisible || searchDialog?.open) cancelPick();
      lastDraw=0;return;
    }
    ensureStage();
    if(!stage){if(pending)openPreview();return;}
    if(pending?.landed){openPreview();return;}
    const ms=lastDraw ? now-lastDraw : 16;
    if(lastDraw && !reduced.matches)stage.adapt(ms);
    const mix=reduced.matches ? 1 : 1-Math.exp(-Math.min(80,ms)*.018);
    const ease=(current,target,tolerance)=>Math.abs(current-target)<=tolerance ? target : current+(target-current)*mix;
    if(point){
      lx=clamp(point.x/Math.max(1,width)*2-1,-1,1);
      ly=clamp(1-(point.y-deckTop)/Math.max(1,height)*2,-1,1);
      point=null;
    }
    const previousLightX=lightX,previousLightY=lightY;
    lightX=ease(lightX,lx,.003);lightY=ease(lightY,ly,.003);
    let settling=false;
    if(pending){
      const f=pending, t=f.duration ? clamp((now-f.since)/f.duration) : 1;
      const amount=t*t*(3-2*t);
      slot=f.slot+(f.index-f.slot)*amount;
      viewYaw=f.yaw+angleDelta(f.yaw,-.07)*amount;
      viewPitch=f.pitch+angleDelta(f.pitch,-.29)*amount;
      viewRoll=f.roll+angleDelta(f.roll,-.035)*amount;
      focus=f.focus+(1-f.focus)*amount;
      f.landed=t>=1;
    }else{
      const offset=run.dataset.mode==="pinned" ? progress-.70 : 0;
      const yaw=-.32+offset*3.65+yawTarget+lightX*.11, pitch=-.65+offset*.62+pitchTarget+lightY*.07;
      const roll=-.14+offset*.24, dy=angleDelta(viewYaw,yaw), dp=angleDelta(viewPitch,pitch);
      const needsPose=Math.abs(dy)>.0005 || Math.abs(dp)>.0005 || Math.abs(roll-viewRoll)>.0005 || focus>.0005 || slot!==selectIndex;
      if(!needsPose && !scrolled && !poseDirty && previousLightX===lightX && previousLightY===lightY){lastDraw=0;return;}
      slot=ease(slot,selectIndex,.001);focus=ease(focus,0,.001);
      viewYaw+=dy*mix;viewPitch+=dp*mix;viewRoll=ease(viewRoll,roll,.0005);
      settling=!reduced.matches && (needsPose || lightX!==lx || lightY!==ly);
    }
    stage.render({slot,yaw:viewYaw,pitch:viewPitch,roll:viewRoll,bob:0,focus,light:[lightX,lightY]});
    poseDirty=false;lastDraw=now;
    if(pending || settling)wake();else lastDraw=0;
  }
  function wake() {
    if (!frame && !document.hidden && (sceneVisible || scrollDirty)) frame = requestAnimationFrame(draw);
  }
  function setAvailable(section, available) {
    if (section.inert === !available) return;
    section.inert = !available;
    if (available) section.removeAttribute("aria-hidden");
    else section.setAttribute("aria-hidden", "true");
  }
  function onScroll() {
    if (Math.abs(window.scrollY) > 6) stopIntro();
    const pinned = run.dataset.mode === "pinned";
    const y = window.scrollY + headerHeight - top;
    progress = pinned ? clamp(y / travel) : 0;
    deckTop=top-window.scrollY+(pinned ? clamp(y,0,travel) : coverHeight);
    const archiveTop=archiveOffset-window.scrollY;
    if(pinned && !stage && !stageFailed && !prewarmQueued && progress>.055 && progress<.23) {
      prewarmQueued=true;idle(()=>{prewarmQueued=false;if(!document.hidden)ensureStage();});
    }
    if (pinned && progress !== lastMix) {
      run.style.setProperty("--cover-mix", (1 - smooth(progress / .48)).toFixed(4));
      run.style.setProperty("--deck-mix", smooth((progress - .23) / .34).toFixed(4));
      run.style.setProperty("--summit-shift", (-Math.min(1, progress * 2) * 76).toFixed(1) + "px");
      lastMix = progress;
    }
    sceneVisible = !!records.length && (!pinned || progress > .23) && deckTop < innerHeight && deckTop+height > headerHeight;
    const deckActive = records.length > 0 && (!pinned || progress >= .41);
    setAvailable(deck, deckActive);
    setAvailable(cover, !pinned || !deckActive);
    if (!sceneVisible) cancelPick();
    const dark = archiveTop <= headerHeight + 8 ||
      (records.length && (pinned ? progress >= .41 : deckTop <= headerHeight + 8));
    document.documentElement.classList.toggle("head-dark", !!dark);
  }
  function measure() {
    const oldHeight = height, oldWidth = width;
    if (reduced.matches) stopIntro();
    const pin = records.length > 0 && !reduced.matches && innerHeight >= 555;
    run.dataset.mode = pin ? "pinned" : (records.length ? "static" : "cover");
    headerHeight = header.getBoundingClientRect().height;
    top = run.getBoundingClientRect().top + window.scrollY;
    travel = Math.max(1, run.offsetHeight - screen.offsetHeight);
    coverHeight=cover.offsetHeight; archiveOffset=archive.getBoundingClientRect().top+window.scrollY;
    width = environment.clientWidth;
    height = environment.clientHeight;
    if (stage && (width !== oldWidth || oldHeight !== height)) stage.resize(width, height);
    anchor.style.top = (pin ? travel * .70 + 16 : cover.offsetHeight + 16) + "px";
    lastMix = -1;
    poseDirty = true;
    scrollDirty = true;
    wake();
  }

  let drag = null, blockClickUntil = 0;
  function pointAt(event) {
    point = {x: event.clientX, y: event.clientY};
    wake();
  }
  environment.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, yaw: yawTarget, pitch: pitchTarget, turned: false};
  });
  environment.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) {
      if (event.pointerType === "mouse") pointAt(event);
      return;
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.turned) {
      if (Math.hypot(dx, dy) < 7) return;
      if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      cancelPick();
      drag.turned = true;
      environment.classList.add("dragging");
      environment.setPointerCapture(event.pointerId);
    }
    yawTarget = drag.yaw + dx * (Math.PI * 2 / Math.max(280, width * .72));
    pitchTarget = drag.pitch + dy * (Math.PI / Math.max(250, height * .7));
    pointAt(event);
  });
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.turned) {
      blockClickUntil = performance.now() + 260;
      if (environment.hasPointerCapture(event.pointerId)) environment.releasePointerCapture(event.pointerId);
    }
    drag = null;
    environment.classList.remove("dragging");
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  environment.addEventListener("pointerleave", () => { if (!drag) { point = null; lx = 0; ly = 0; wake(); } });
  environment.addEventListener("click", event => {
    if (event.detail > 0 && performance.now() < blockClickUntil) { event.stopImmediatePropagation(); event.preventDefault(); }
  }, true);
  function step(direction) {
    cancelPick();
    if (records.length < 2) { yawTarget += direction * Math.PI / 6; wake(); return; }
    choose(selectIndex + direction);
  }
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  deck.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
    if (event.target.classList.contains("tape-hit")) hits.querySelector('[data-index="' + selectIndex + '"]')?.focus({preventScroll:true});
  });

  document.addEventListener("click",event=>{
    const link=event.target.closest("a");
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !link) return;
    if (!link.matches(".preview-read,.entry,.search-result")) return;
    const view=link.matches(".entry") ? "archive" : (dialog.open || sceneVisible ? "tapes" : (window.scrollY+innerHeight>=archiveOffset ? "archive" : null));
    if (view) try {history.replaceState({...history.state,journalReturn:{view,y:window.scrollY,index:selectIndex}},"");}catch{}
  },true);
  function restoreEntry() {
    const root=document.documentElement,view=root.dataset.arrival;
    if (!view)return;
    const back=performance.getEntriesByType("navigation")[0]?.type==="back_forward";
    const state=back ? history.state?.journalReturn : null;
    if (view==="archive")archive.scrollIntoView({behavior:"instant"});
    else if(records.length){
      if(state){setIndex(state.index);slot=selectIndex;}
      const target=run.dataset.mode==="pinned" ? top-headerHeight+travel*.70 : top+coverHeight-headerHeight;
      window.scrollTo({top:state && Number.isFinite(state.y) ? state.y : target,behavior:"instant"});
    }
    scrollDirty=true;wake();
    requestAnimationFrame(()=>{onScroll();delete root.dataset.arrival;});
  }
  deck.hidden = !records.length;
  if (records.length) {
    jump.href = "#tape-gallery";
    find(".deck-stepper").hidden = records.length < 2;
    choose(0);
  }
  startIntro();
  measure();restoreEntry();
  window.addEventListener("scroll", () => { scrollDirty = true; wake(); }, {passive:true});
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow",event=>{
    if(event.persisted){cancelPick();if(dialog.open)dialog.close();if(history.state?.journalReturn?.view==="archive")archive.scrollIntoView({behavior:"instant"});}
    measure();
  });
  reduced.addEventListener("change", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(cover);
  document.addEventListener("visibilitychange", wake);
  find(".search-dialog")?.addEventListener("close", wake);
})();
