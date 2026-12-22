(() => {
  "use strict";
  const find = selector => document.querySelector(selector);
  const run = find(".motion-run");
  if (!run) return;
  const root = document.documentElement;
  const header = find(".site-head");
  const cover = find(".cover-sheet");
  const gallery = find(".gallery");
  const archive = find("#archive");
  const anchor = find("#gallery");
  const features = find(".features");
  const stack = find(".photo-stack");
  const light = find(".feature-light");
  const info = find(".feature-info");
  const read = find(".read-more");
  const posts = window.BREEZE_GALLERY || [];
  const count = posts.length;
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

  // Keep a maximum of three real covers. The same photo rises to the front
  // whichever way the reader scrolls. An outgoing cover only reappears after fading.
  function pose(x, y, roll, skew, pitch) {
    return "translate(" + (x - 50) + "%," + (y - 50) + "%) rotateZ(" + roll +
      "deg) skewX(" + skew + "deg) rotateX(" + pitch + "deg)";
  }
  const positions = count === 1 ? [pose(0, 0, -5, 7, 10)] :
    count === 2 ? [pose(18, -34, -4, 8, 12), pose(-15, 28, -20, 12, 39)] :
    [pose(21, -51, -3, 8, 10), pose(-9, 2, -17, 11, 33), pose(-16, 56, -31, 13, 54)];
  const above = pose(42, -114, -2, 8, 7);
  const below = pose(-24, 114, -36, 12, 60);
  const twoDigits = n => String(n).padStart(2, "0");
  const duration = 820;
  const moveEase = "cubic-bezier(.36,0,.16,1)";
  const appearEase = "cubic-bezier(.18,.68,.21,1)";
  let current = -1, requested = 0, order = [], animating = false;
  const photos = new Map();

  function makePhoto(index) {
    const post = posts[index];
    const button = document.createElement("button");
    button.className = "feature-photo";
    button.type = "button";
    button.dataset.index = index;
    const image = new Image();
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    image.src = "assets/" + (post.preview || post.art);
    button.append(image);
    stack.append(button);
    photos.set(index, button);
    return button;
  }

  function makeCopy(index) {
    const post = posts[index];
    const copy = document.createElement("div");
    copy.className = "feature-copy";
    copy.innerHTML = '<div class="feature-index">文章选读<span></span></div><h2></h2>' +
      '<div class="feature-meta"><span></span><time></time></div><div class="feature-summary"><p></p></div>';
    copy.querySelector(".feature-index span").textContent = twoDigits(index+1) + " / " + twoDigits(count);
    copy.querySelector("h2").textContent = post.title;
    copy.querySelector(".feature-meta span").textContent = post.category;
    const date = copy.querySelector("time");
    date.dateTime = post.date;
    date.textContent = post.date.replaceAll("-", ".");
    copy.querySelector("p").textContent = post.summary;
    return copy;
  }

  function fitTitle(copy) {
    if (!copy) return;
    copy.classList.remove("long");
    const heading = copy.querySelector("h2");
    copy.classList.toggle("long", heading.scrollHeight > parseFloat(getComputedStyle(heading).lineHeight) * 1.4);
  }

  function select(index, animated) {
    if (!count) return;
    requested = clamp(index, 0, count - 1);
    if (animating || requested === current) return;
    const motion = animated && current >= 0 && !reduced.matches && !!gallery.animate;
    const oldOrder = order;
    current = requested;
    order = positions.map((_, slot) => (current + slot) % count);
    const oldCopy = info.lastElementChild;
    const oldLight = light.lastElementChild;
    const copy = makeCopy(current);
    if (oldCopy) oldCopy.setAttribute("aria-hidden", "true");
    info.append(copy);
    read.href = posts[current].url;
    read.setAttribute("aria-label", "阅读全文 " + posts[current].title);

    // The top exits upward even when choosing the previous post. If it is still
    // needed, move it below the stack while fully transparent, then ease it in.
    const animations = [];
    function play(el, frames, ms, delay = 0, easing = moveEase) {
      animations.push(el.animate(frames, { duration:ms, delay, easing, fill:"both" }));
    }
    for (const i of new Set([...order, ...oldOrder])) {
      const old = oldOrder.indexOf(i), slot = order.indexOf(i);
      const photo = photos.get(i) || makePhoto(i);
      const destination = positions[slot] || below;
      photo.style.transform = destination;
      photo.style.zIndex = slot < 0 ? 0 : 4 - slot;
      photo.setAttribute("aria-label", (slot === 0 ? "阅读全文 " : "切换到 ") + posts[i].title);
      if (!motion) continue;
      if (old === 0) {
        const exit = [
          {transform:positions[0], opacity:1, zIndex:6, easing:"cubic-bezier(.42,0,.5,1)", offset:0},
          {transform:above, opacity:0, zIndex:6, offset:.54}
        ];
        if (slot >= 0) {
          exit.push({transform:below, opacity:0, zIndex:4-slot, offset:.55, easing:appearEase},
            {transform:destination, opacity:1, zIndex:4-slot, offset:1});
        } else exit.push({transform:above, opacity:0, zIndex:6, offset:1});
        play(photo, exit, duration, 0, "linear");
      } else {
        play(photo, [
          {transform:positions[old] || below, opacity:old < 0 ? 0 : 1},
          {transform:destination, opacity:slot < 0 ? 0 : 1}
        ], duration);
      }
    }

    const tint = photos.get(current).firstElementChild.cloneNode();
    light.append(tint);
    fitTitle(copy);
    if (motion) {
      animating = true;
      gallery.setAttribute("aria-busy", "true");
      play(tint, [{opacity:0}, {opacity:1}], duration);
      play(oldLight, [{opacity:1}, {opacity:0}], duration);
      play(oldCopy, [{opacity:1, transform:"translateY(0)"}, {opacity:0, transform:"translateY(-10px)"}], 280);
      const enter = [{opacity:0, transform:"translateY(15px)"}, {opacity:1, transform:"translateY(0)"}];
      [...copy.children].forEach((el, n) => play(el, enter, 410, 280 + n*43, appearEase));
      play(read, [{opacity:1}, {opacity:.52, offset:.35}, {opacity:1}], duration);
      Promise.all(animations.map(animation => animation.finished)).then(finish);
    } else finish();

    function finish() {
      oldCopy?.remove();
      oldLight?.remove();
      for (const i of oldOrder) {
        if (order.includes(i)) continue;
        photos.get(i).remove();
        photos.delete(i);
      }
      for (const animation of animations) animation.cancel();
      animating = false;
      gallery.removeAttribute("aria-busy");
      if (requested !== current) select(requested, visible);
    }
  }

  // Use native page scrolling throughout. Each article gets a stable scroll
  // position, so the archive is reachable without capturing wheel or touch events.
  let pinned, intro, step, start, archiveTop, headHeight, firstStop;
  let visible = false, frame = 0;
  const navHome = find(".nav-home");
  const navArchive = find(".nav-archive");

  function update() {
    frame = 0;
    const y = window.scrollY;
    const offset = y - start;
    if (Math.abs(y) > 6) stopIntro();
    const progress = pinned ? clamp(offset / intro) : 0;
    const inArchive = y >= archiveTop - 2;
    const showing = count > 0 && (pinned ? progress > .72 : offset >= firstStop - 1);
    const wasVisible = visible;
    visible = !!count && !inArchive && (pinned ? progress > .72 : offset + innerHeight > firstStop + headHeight);
    if (pinned) {
      run.style.setProperty("--cover-mix", 1 - smooth(progress / .85));
      run.style.setProperty("--gallery-mix", smooth((progress - .4) / .6));
      run.style.setProperty("--summit-shift", -76 * clamp(progress * 1.14) + "px");
      const target = Math.round((offset - firstStop) / step);
      select(target, visible && wasVisible);
    }
    if (gallery.inert !== (pinned && !visible)) gallery.inert = pinned && !visible;
    if (cover.inert !== (pinned && showing)) cover.inert = pinned && showing;
    root.classList.toggle("head-dark", showing || inArchive);
    const active = inArchive ? navArchive : navHome;
    if (!active.hasAttribute("aria-current")) {
      (inArchive ? navHome : navArchive).removeAttribute("aria-current");
      active.setAttribute("aria-current", inArchive ? "location" : "page");
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function measure() {
    const h = cover.offsetHeight;
    headHeight = header.getBoundingClientRect().height;
    pinned = count > 0 && !reduced.matches && h + headHeight <= innerHeight + 1;
    run.dataset.mode = !count ? "cover" : pinned ? "pinned" : "static";
    intro = h * (innerWidth <= 700 ? .9 : 1.14);
    step = clamp(h * .52, 260, 520);
    firstStop = pinned ? intro + step * .35 : h;
    const travel = firstStop + (count - .45) * step;
    run.style.setProperty("--travel", travel + "px");
    anchor.style.top = firstStop + 16 + "px";
    start = run.getBoundingClientRect().top + scrollY - headHeight;
    archiveTop = archive.getBoundingClientRect().top + scrollY - headHeight;
    fitTitle(info.lastElementChild);
    update();
  }

  function go(index) {
    if (index < 0 || index >= count || index === requested) return;
    if (pinned) window.scrollTo({top:start + firstStop + index * step, behavior:"instant"});
    select(index, true);
  }
  let gesture = null, suppressClick = 0;
  features.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest("a")) return;
    gesture = { id:event.pointerId, x:event.clientX, y:event.clientY };
  });
  window.addEventListener("pointercancel", () => { gesture = null; });
  window.addEventListener("pointerup", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
    suppressClick = performance.now() + 380;
    go((current + (dx < 0 ? 1 : -1) + count) % count);
  });
  stack.addEventListener("click", event => {
    const photo = event.target.closest(".feature-photo");
    if (!photo || animating || (event.detail && performance.now() < suppressClick)) return;
    const index = Number(photo.dataset.index);
    if (index === current) read.click();
    else go(index);
  });
  document.addEventListener("keydown", event => {
    if (!visible || event.altKey || event.ctrlKey || event.metaKey || find("dialog[open]")) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    go((requested + (event.key === "ArrowLeft" ? -1 : 1) + count) % count);
  });

  document.addEventListener("click", event => {
    const link = event.target.closest(".read-more,.entry,.search-result");
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const view = scrollY >= archiveTop - 2 ? "archive" : visible ? "gallery" : "";
    try {
      history.replaceState({...history.state, journalReturn:{view, y:scrollY, index:current}}, "");
    } catch {}
  }, true);

  gallery.hidden = !count;
  stack.dataset.count = positions.length;
  if (count) find(".enter-gallery").href = "#gallery";
  startIntro();
  measure();
  if (!pinned && count) select(0, false);
  if (root.dataset.arrival) {
    const back = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    const state = back && history.state?.journalReturn;
    if (state && Number.isFinite(state.y)) {
      window.scrollTo({top:state.y, behavior:"instant"});
      if (!pinned) select(state.index, false);
    } else if (root.dataset.arrival === "archive") {
      archive.scrollIntoView({behavior:"instant"});
    } else if (count) {
      window.scrollTo({top:start + firstStop, behavior:"instant"});
    }
    update();
    delete root.dataset.arrival;
  }
  window.addEventListener("scroll", schedule, {passive:true});
  window.addEventListener("resize", measure);
  window.addEventListener("pageshow", measure);
  reduced.addEventListener("change", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(cover);
})();
