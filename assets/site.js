(() => {
  "use strict";
  const doc = document.documentElement;
  doc.classList.add("js");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = t => { const v = clamp(t); return v * v * (3 - 2 * v); };
  const blend = (from, to, t) => "rgb(" + from.map((v, i) => Math.round(v + (to[i] - v) * t)).join(",") + ")";

  function setupScene() {
    const outer = document.querySelector(".scene-scroll");
    if (!outer) return;
    const scene = outer.querySelector(".scene");
    const cover = outer.querySelector(".cover-copy");
    const night = outer.querySelector(".night-copy");
    const side = outer.querySelector(".side-text");
    const indicator = outer.querySelector(".transport-text");
    const homeLink = document.querySelector(".nav-home");
    const archiveLink = document.querySelector(".nav-archive");
    const archive = document.querySelector("#archive");
    const header = document.querySelector(".site-head");
    const canvas = scene.querySelector(".entry-pixels");
    let headerHeight, travel, topY, archiveY, frame = 0, previous = -1, introFrame = 0;

    function finishIntro() {
      cancelAnimationFrame(introFrame);
      introFrame = 0;
      canvas.hidden = true;
      scene.classList.remove("arriving");
    }
    function update() {
      frame = 0;
      const y = window.scrollY;
      const t = reduced.matches ? 0 : clamp((y - topY + headerHeight) / travel);
      const atList = y + headerHeight + 45 >= archiveY;
      document.body.classList.toggle("head-dark", t > .58 || atList);
      if (atList) { archiveLink.setAttribute("aria-current", "location"); homeLink.removeAttribute("aria-current"); }
      else { homeLink.setAttribute("aria-current", "page"); archiveLink.removeAttribute("aria-current"); }
      if (t === previous) return;
      previous = t;
      const tone = ease(t / .9);
      const nightMix = ease((t - .28) / .52);
      const coverMix = 1 - ease((t - .12) / .49);
      const s = scene.style;
      s.setProperty("--upper", blend([247,248,245], [8,10,14], tone));
      s.setProperty("--lower", blend([36,73,239], [10,12,16], tone));
      s.setProperty("--stage-ink", blend([33,69,220], [180,197,253], tone));
      s.setProperty("--cover-opacity", coverMix.toFixed(3));
      s.setProperty("--night-opacity", nightMix.toFixed(3));
      s.setProperty("--frame-opacity", (1 - tone).toFixed(3));
      s.setProperty("--night-y", (1 - nightMix) * 23 + "px");
      s.setProperty("--tape-y", -60 * t + "px");
      s.setProperty("--tape-turn", -12 * t + "deg");
      s.setProperty("--tape-scale", (1 - .14 * t).toFixed(3));
      s.setProperty("--drift-high", 78 - 110 * t + "px");
      s.setProperty("--drift-mid", 95 - 122 * t + "px");
      s.setProperty("--drift-low", 68 - 100 * t + "px");
      s.setProperty("--rail", (t * 100).toFixed(1) + "%");
      const onB = t >= .5;
      side.textContent = onB ? "SIDE B" : "SIDE A";
      indicator.textContent = onB ? "B 面 · 选读" : "A 面 · 开场";
      cover.inert = onB;
      cover.setAttribute("aria-hidden", String(onB));
      night.inert = !onB;
      night.setAttribute("aria-hidden", String(!onB));
    }
    function measure() {
      doc.classList.toggle("with-scroll", !reduced.matches);
      headerHeight = header.offsetHeight;
      const bounds = outer.getBoundingClientRect();
      topY = bounds.top + window.scrollY;
      travel = Math.max(1, bounds.height - scene.offsetHeight);
      archiveY = archive.getBoundingClientRect().top + window.scrollY;
      previous = -1;
      update();
    }
    function onScroll() {
      if (introFrame && window.scrollY > 2) finishIntro();
      if (!frame) frame = requestAnimationFrame(update);
    }
    function playIntro() {
      if (reduced.matches || location.hash || window.scrollY > 2) { finishIntro(); return; }
      const ctx = canvas.getContext("2d");
      if (!ctx) { finishIntro(); return; }
      const width = scene.clientWidth, height = scene.clientHeight;
      const cell = Math.max(15, Math.round(width / 65));
      const startY = height * parseFloat(getComputedStyle(scene).getPropertyValue("--cut")) / 100;
      const cols = Math.ceil(width / cell), rows = Math.ceil((height - startY) / cell);
      const thresholds = [];
      let seed = 71;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          thresholds.push(.16 * (1 - row / rows) + .81 * (seed / 4294967296));
        }
      }
      canvas.width = width; canvas.height = height; canvas.hidden = false;
      scene.classList.add("arriving");
      const start = performance.now();
      function draw(now) {
        const t = clamp((now - start) / 950);
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#f7f8f5";
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const left = thresholds[row * cols + col] - t;
            if (left <= 0) continue;
            ctx.globalAlpha = Math.min(1, left * 13);
            ctx.fillRect(col * cell, Math.floor(startY) + row * cell, cell, cell);
          }
        }
        ctx.globalAlpha = 1;
        if (t < 1) introFrame = requestAnimationFrame(draw); else finishIntro();
      }
      introFrame = requestAnimationFrame(draw);
    }
    measure();
    window.addEventListener("scroll", onScroll, {passive:true});
    window.addEventListener("resize", measure, {passive:true});
    window.addEventListener("pageshow", measure);
    reduced.addEventListener("change", () => { finishIntro(); measure(); });
    playIntro();
  }

  function setupFilters() {
    const group = document.querySelector(".filter-list");
    if (!group) return;
    const rows = [...document.querySelectorAll(".entry")];
    const status = document.querySelector("#filter-status");
    group.addEventListener("click", event => {
      const chosen = event.target.closest("button[data-filter]");
      if (!chosen) return;
      group.querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button === chosen)));
      let count = 0;
      rows.forEach(row => {
        row.hidden = !!chosen.dataset.filter && row.dataset.category !== chosen.dataset.filter;
        if (!row.hidden) count++;
      });
      status.textContent = (chosen.dataset.filter || "全部") + "，共 " + count + " 篇文章";
    });
  }

  function setupSearch() {
    const dialog = document.querySelector(".search-dialog");
    const opener = document.querySelector(".search-open");
    const input = document.querySelector("#search-input");
    const results = document.querySelector(".search-results");
    const status = document.querySelector(".search-status");
    const articles = window.BREEZE_CATALOG || [];
    const prefix = doc.dataset.depth || "";
    opener.querySelector("kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
    const normalize = value => value.normalize("NFKC").toLocaleLowerCase();
    function showResults() {
      const terms = normalize(input.value.trim()).split(/\s+/).filter(Boolean);
      const matches = articles.filter(article => {
        const text = normalize([article.title, article.summary, article.category].join(" "));
        return terms.every(term => text.includes(term));
      });
      results.replaceChildren();
      status.textContent = matches.length ? (terms.length ? "找到 " : "全部 ") + matches.length + " 篇文章" : "没有找到相关文章，试试更短的关键词。";
      for (const article of matches) {
        const link = document.createElement("a");
        const name = document.createElement("span");
        const category = document.createElement("small");
        link.className = "search-result"; link.href = prefix + article.url;
        name.textContent = article.title; category.textContent = article.category;
        link.append(name, category); results.append(link);
      }
    }
    function open() {
      if (dialog.open) return;
      input.value = ""; showResults(); dialog.showModal(); input.focus({preventScroll:true});
    }
    opener.addEventListener("click", open);
    dialog.querySelector(".close-search").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      const bounds = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
    });
    input.addEventListener("input", showResults);
    input.addEventListener("keydown", event => {
      const first = results.querySelector("a");
      if (first && (event.key === "ArrowDown" || event.key === "Enter") && !event.isComposing) {
        event.preventDefault();
        if (event.key === "Enter") first.click(); else first.focus();
      }
    });
    dialog.addEventListener("close", () => opener.focus({preventScroll:true}));
    document.addEventListener("keydown", event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.open) dialog.close(); else open();
      }
    });
  }
  setupScene();
  setupFilters();
  setupSearch();
})();
