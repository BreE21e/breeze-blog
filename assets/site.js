(() => {
  "use strict";
  const doc = document.documentElement;
  doc.classList.add("js");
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

  function setupNavigation() {
    const toggle = document.querySelector(".nav-toggle");
    const nav = document.querySelector(".primary-nav");
    const about = nav.querySelector(".nav-about");
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      toggle.setAttribute("aria-expanded", toggle.getAttribute("aria-expanded") !== "true");
    });
    function closeMenu(event) {
      if (!toggle.contains(event.target) && !nav.contains(event.target)) {
        toggle.setAttribute("aria-expanded", "false");
      }
    }
    nav.addEventListener("click", () => toggle.setAttribute("aria-expanded", "false"));
    document.addEventListener("click", closeMenu);
    document.addEventListener("focusin", closeMenu);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });

    if (doc.dataset.page === "about") return;
    const revision = new URL(document.currentScript.src).search;
    let warmed = false;
    function warmAbout() {
      if (warmed || navigator.connection?.saveData) return;
      warmed = true;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const poster = new Image();
      poster.src = new URL(still ? "assets/tide.jpg" : "assets/dive.jpg", about.href).href;
      if (location.protocol === "file:") return;

      const files = ["assets/about.css", "assets/about.js"];
      if (!still) {
        files.push(doc.classList.contains("compact-video") ? "assets/dive-mobile.mp4" : "assets/dive.mp4");
      }
      for (const href of [about.href, ...files.map(file => new URL(file + revision, about.href).href)]) {
        const hint = document.createElement("link");
        hint.rel = "prefetch";
        hint.href = href;
        document.head.append(hint);
      }
    }
    about.addEventListener("pointerenter", warmAbout, { once: true });
    about.addEventListener("focus", warmAbout, { once: true });
    about.addEventListener("pointerdown", warmAbout, { once: true });
    toggle.addEventListener("click", warmAbout, { once: true });
  }

  setupNavigation();
  setupFilters();
  setupSearch();
})();
