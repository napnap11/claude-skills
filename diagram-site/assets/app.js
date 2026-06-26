/* ============================================================
   diagram-site — reusable interactive diagram website
   Consumes two globals:
     window.SITE_CONFIG  (config.js)  — sections, titles, footer, altitude
     window.SITE_DATA    (data.js)    — { id: diagram } map
   Renders Mermaid for graph/flow/state/sequence; hand-built
   components for ladder / trust-ladder / scale / flip-cards;
   node-card grid for cards/table/other.
   ============================================================ */
(function () {
  "use strict";
  const DATA = window.SITE_DATA || window.ARCH_DATA || {};
  const CFG = window.SITE_CONFIG || {};
  const SECTIONS = CFG.sections || [];
  const TITLES = CFG.titleOverrides || {};
  const ALT = (CFG.altitude === "low") ? "low" : "high";       // high: hide refs/source/layers
  const SHOW_REFS = CFG.showRefs != null ? CFG.showRefs : (ALT === "low");
  const SHOW_SOURCE = CFG.showSource != null ? CFG.showSource : (ALT === "low");
  const LAYERS = Array.isArray(CFG.layers) ? CFG.layers : null; // [{key,label,match:[...]}]
  const STORE = CFG.storageKey || "diagram-site-theme";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const titleOf = d => TITLES[d.id] || d.title || d.id;
  const OUTCOMES = ["HIGH", "MEDIUM", "LOW", "VERIFY", "HARD", "REVIEW", "PASS", "FAIL", "BLOCK", "WARN"];
  const findOutcome = t => { const u = String(t || "").toUpperCase(); return OUTCOMES.find(o => u.includes(o)) || ""; };
  const toneClass = o => { o = String(o).toUpperCase(); if (["HIGH","PASS"].includes(o)) return "HIGH"; if (["MEDIUM","WARN"].includes(o)) return "MEDIUM"; if (o === "LOW") return "LOW"; if (["VERIFY","HARD","REVIEW","FAIL","BLOCK"].includes(o)) return "VERIFY"; return o; };

  /* ---------- optional layer inference (config-driven) ---------- */
  function layerOf(text) {
    if (!LAYERS) return null;
    const t = String(text || "").toLowerCase();
    for (const L of LAYERS) if ((L.match || []).some(m => t.includes(String(m).toLowerCase()))) return L;
    return null;
  }

  /* ---------- kind → renderer ---------- */
  const MERMAID_KINDS = new Set(["flow", "graph", "state", "sequence", "mermaid"]);
  function rendererFor(d) {
    switch (d.kind) {
      case "ladder": return renderDecisionLadder;
      case "trust-ladder": case "phase-ladder": return renderTrustLadder;
      case "scale": return renderScale;
      case "flip-cards": case "cards-flip": return renderFlipCards;
    }
    if (MERMAID_KINDS.has(d.kind) && d.mermaid && d.mermaid.trim()) return renderMermaid;
    if (d.mermaid && d.mermaid.trim()) return renderMermaid;
    return renderGeneric;
  }

  /* ====================  BUILD SHELL  ==================== */
  function buildBrand() {
    if (CFG.title) $("#brand-title").innerHTML = `<span class="dot"></span>${esc(CFG.title)}`;
    if (CFG.subtitle) $("#brand-sub").textContent = CFG.subtitle;
    document.title = (CFG.title || "Diagrams") + (CFG.subtitle ? " · " + CFG.subtitle : "");
  }
  function buildFooter() {
    const f = CFG.footer; if (!f) { $("#footer").style.display = "none"; return; }
    let html = "";
    if (Array.isArray(f.authority) && f.authority.length) {
      html += `<div class="authchain">${f.eyebrow ? `<span class="eyebrow" style="margin-right:6px">${esc(f.eyebrow)}</span>` : ""}` +
        f.authority.map((t, i) => `${i ? '<span class="sep">▸</span>' : ""}<span class="tok t${esc(t.tone || (i + 1))}">${esc(t.label)}</span>`).join("") + `</div>`;
    }
    if (f.caption) html += `<div class="foot-cap">${esc(f.caption)}</div>`;
    $("#footer").innerHTML = html;
  }
  function buildNav() {
    $("#nav").innerHTML = SECTIONS.map((s, i) => `
      <div class="nav-group">
        <span class="eyebrow">${esc(s.kicker || "")}</span>
        <button class="nav-item" data-sec="${esc(s.id)}">
          <span class="nx">${String(i + 1).padStart(2, "0")}</span>${esc(s.label)}
        </button>
      </div>`).join("");
    $$(".nav-item").forEach(b => b.addEventListener("click", () => { showSection(b.dataset.sec); closeMobileNav(); }));
  }
  function buildSections() {
    $("#views").innerHTML = SECTIONS.map(s => {
      const cards = (s.items || []).map((id, idx) => cardShell(id, idx)).filter(Boolean).join("");
      return `<section class="view" id="view-${esc(s.id)}" aria-labelledby="h-${esc(s.id)}">
        <div class="section-head">
          <span class="eyebrow">${esc(s.kicker || "")}</span>
          <h2 id="h-${esc(s.id)}">${esc(s.label)}</h2>
          ${s.intro ? `<p class="intro">${esc(s.intro)}</p>` : ""}
        </div>
        <p class="section-meta mono">${(s.items || []).length} diagram${(s.items || []).length === 1 ? "" : "s"}</p>
        ${cards}
      </section>`;
    }).join("");
  }
  function cardShell(id, idx) {
    const d = DATA[id]; if (!d) { console.warn("missing diagram:", id); return ""; }
    const sup = d.status === "superseded";
    const layer = layerOf(d.title + " " + d.summary);
    return `<article class="card" data-card="${esc(id)}">
      <div class="card-head">
        <div class="head-text">
          <span class="kicker">DIAGRAM ${String(idx + 1).padStart(2, "0")}</span>
          <h3>${esc(titleOf(d))}</h3>
          ${d.summary ? `<p class="summary">${esc(d.summary)}</p>` : ""}
        </div>
        <div class="chips">
          ${layer ? `<span class="chip" style="color:var(--layer-${layer.key});border-color:var(--layer-${layer.key});background:var(--layer-${layer.key}-bg)">${esc(layer.label)}</span>` : ""}
          ${sup ? `<span class="chip superseded">superseded</span>` : ""}
        </div>
      </div>
      <div class="card-body" data-body="${esc(id)}"></div>
    </article>`;
  }

  /* ====================  RENDER DISPATCH  ==================== */
  function renderCardBody(id) {
    const d = DATA[id]; const body = $(`[data-body="${CSS.escape(id)}"]`);
    if (!d || !body || body.dataset.rendered) return;
    body.dataset.rendered = "1";
    try { rendererFor(d)(d, body); }
    catch (e) { console.warn("render failed", id, e); renderGeneric(d, body); }
  }

  /* ---------- Mermaid ---------- */
  function mermaidVars() {
    const cs = getComputedStyle(document.documentElement); const v = n => cs.getPropertyValue(n).trim();
    return {
      darkMode: document.documentElement.dataset.theme !== "light",
      background: v("--bg-elev"), primaryColor: v("--surface-2"), primaryTextColor: v("--text"),
      primaryBorderColor: v("--border-strong"), lineColor: v("--text-muted"),
      secondaryColor: v("--surface-3"), tertiaryColor: v("--bg-elev"),
      fontFamily: v("--font-sans"), fontSize: "13px",
      clusterBkg: v("--surface"), clusterBorder: v("--border"), titleColor: v("--text-2"),
      edgeLabelBackground: v("--surface"), nodeBorder: v("--border-strong"),
      actorBkg: v("--surface-2"), actorBorder: v("--border-strong"), actorTextColor: v("--text"),
      signalColor: v("--text-2"), signalTextColor: v("--text-2"), labelBoxBkgColor: v("--surface-2"),
      labelTextColor: v("--text"), noteBkgColor: v("--conf-medium-bg"), noteBorderColor: v("--conf-medium"), noteTextColor: v("--text"),
    };
  }
  function applyMermaidTheme() {
    if (!window.mermaid) return;
    mermaid.initialize({
      startOnLoad: false, securityLevel: "strict", theme: "base", themeVariables: mermaidVars(),
      flowchart: { curve: "basis", htmlLabels: false, padding: 14, useMaxWidth: true, nodeSpacing: 42, rankSpacing: 50 },
      sequence: { useMaxWidth: true, mirrorActors: false }, state: { useMaxWidth: true },
    });
  }
  async function renderMermaid(d, body) {
    const wrap = document.createElement("div"); wrap.className = "mermaid-wrap";
    const well = document.createElement("div"); well.className = "well";
    const host = document.createElement("div"); host.className = "mermaid-host"; host.style.transformOrigin = "0 0";
    well.appendChild(host); wrap.appendChild(well);
    addZoom(wrap, host); body.appendChild(wrap);
    body.appendChild(legendFor(d)); body.appendChild(sourceDetails(d));
    if (!window.mermaid) { host.appendChild(asciiBlock(d.mermaid || d.raw_ascii)); return; }
    try {
      const gid = "mm-" + norm(d.id) + "-" + Math.floor(Math.random() * 1e6);
      const { svg, bindFunctions } = await mermaid.render(gid, d.mermaid);
      host.innerHTML = svg;
      const s = host.querySelector("svg"); if (s) { s.style.width = "100%"; s.style.height = "auto"; s.removeAttribute("height"); }
      if (bindFunctions) bindFunctions(host);
      wireMermaidNodes(host, d);
    } catch (e) {
      console.warn("mermaid failed", d.id, e);
      host.innerHTML = ""; host.appendChild(asciiBlock(d.raw_ascii || d.mermaid));
    }
  }
  function wireMermaidNodes(host, d) {
    const map = {}; (d.nodes || []).forEach(n => { map[norm(n.label)] = n; map[norm(n.id)] = n; });
    const keys = Object.keys(map);
    $$(".node, .statediagram-state, .actor, g[class*='node']", host).forEach(g => {
      const nt = norm(g.textContent); if (!nt) return;
      const hit = map[nt] || keys.filter(k => k.length >= 5 && (k.startsWith(nt.slice(0, 12)) || nt.startsWith(k.slice(0, 12)))).map(k => map[k])[0];
      if (!hit) return;
      g.style.cursor = "pointer"; g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", hit.label);
      const open = () => openDrawer(hit, d);
      g.addEventListener("click", open);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }
  function addZoom(wrap, host) {
    let scale = 1;
    const apply = () => { host.style.transform = `scale(${scale})`; const h = host.scrollHeight; host.parentElement.style.height = scale < 1 ? Math.round(h * scale) + "px" : ""; };
    const ctl = document.createElement("div"); ctl.className = "zoom-ctl";
    const mk = (txt, fn, lbl) => { const b = document.createElement("button"); b.textContent = txt; b.title = lbl; b.setAttribute("aria-label", lbl); b.addEventListener("click", fn); return b; };
    ctl.appendChild(mk("−", () => { scale = Math.max(.5, scale - .15); apply(); }, "Zoom out"));
    ctl.appendChild(mk("⤢", () => { scale = 1; apply(); }, "Reset zoom"));
    ctl.appendChild(mk("+", () => { scale = Math.min(4, scale + .15); apply(); }, "Zoom in"));
    wrap.appendChild(ctl);
  }

  /* ---------- shared ---------- */
  function asciiBlock(txt) { const p = document.createElement("pre"); p.className = "ascii"; p.textContent = txt || "(no source)"; return p; }
  function sourceDetails(d, openByDefault) {
    if (!SHOW_SOURCE || !d.raw_ascii) return document.createDocumentFragment();
    const det = document.createElement("details"); det.className = "src"; if (openByDefault) det.open = true;
    const sum = document.createElement("summary"); sum.textContent = "Source"; det.appendChild(sum); det.appendChild(asciiBlock(d.raw_ascii));
    return det;
  }
  function legendFor(d) {
    if (!LAYERS) return document.createDocumentFragment();
    const blob = (d.title + " " + d.summary + " " + (d.raw_ascii || "")).toLowerCase();
    const used = LAYERS.filter(L => (L.match || []).some(m => blob.includes(String(m).toLowerCase())));
    if (!used.length) return document.createDocumentFragment();
    const wrap = document.createElement("div"); wrap.className = "legend";
    wrap.innerHTML = used.map(L => `<span class="legend-key"><span class="sw" style="background:var(--layer-${L.key})"></span>${esc(L.label)}</span>`).join("");
    return wrap;
  }
  function refRow(ref) { return (SHOW_REFS && ref) ? `<div class="nr">${esc(ref)}</div>` : ""; }

  /* ---------- generic node cards ---------- */
  function renderGeneric(d, body) {
    body.innerHTML = "";
    if (d.nodes && d.nodes.length) {
      const grid = document.createElement("div"); grid.className = "node-grid reveal-stagger";
      d.nodes.forEach(n => {
        const c = document.createElement("button"); c.className = "node-card"; c.dataset.dia = d.id; c.dataset.node = n.id;
        const oc = findOutcome(n.label); const ly = layerOf(n.label + " " + n.desc);
        if (oc) c.style.borderLeftColor = `var(--conf-${toneClass(oc).toLowerCase()})`;
        else if (ly) c.style.borderLeftColor = `var(--layer-${ly.key})`;
        c.innerHTML = `<div class="nl">${esc(n.label)}</div>${n.desc ? `<div class="nd">${esc(n.desc)}</div>` : ""}${refRow(n.ref)}`;
        grid.appendChild(c);
      });
      body.appendChild(grid);
    }
    body.appendChild(legendFor(d)); body.appendChild(sourceDetails(d, !(d.nodes && d.nodes.length)));
  }

  /* ---------- decision ladder (ordered rung rows) ---------- */
  function renderDecisionLadder(d, body) {
    body.innerHTML = "";
    const det = document.createElement("details"); det.className = "ladder-field"; det.open = true;
    det.innerHTML = `<summary><span class="fname">${esc(titleOf(d))}</span><span class="fsum">${esc(d.summary || "")}</span></summary>`;
    const steps = document.createElement("div"); steps.className = "ladder-steps reveal-stagger";
    (d.nodes || []).forEach((n, i) => {
      const oc = findOutcome(n.label + " " + n.desc);
      const row = document.createElement("button"); row.className = "rung-row"; row.dataset.dia = d.id; row.dataset.node = n.id;
      row.innerHTML = `<span class="rn">${esc(n.id || (i + 1))}</span>
        <span class="rl"><span class="rt">${esc(n.label)}</span>${n.desc ? `<span class="rd">${esc(n.desc)}</span>` : ""}</span>
        ${oc ? `<span class="outcome ${toneClass(oc)}">${esc(oc)}</span>` : ""}`;
      steps.appendChild(row);
    });
    det.appendChild(steps); body.appendChild(det); body.appendChild(sourceDetails(d));
  }

  /* ---------- trust / phase ladder (vertical, numbered rungs) ---------- */
  function renderTrustLadder(d, body) {
    body.innerHTML = "";
    const lad = document.createElement("div"); lad.className = "trust-ladder";
    (d.nodes || []).forEach((n, idx) => {
      const m = (n.label + " " + n.id).match(/\b(\d+)\b/);
      const num = m ? parseInt(m[1], 10) : idx;
      const r = Math.min(6, Math.max(0, num));
      const el = document.createElement("button"); el.className = "rung r" + r; el.dataset.dia = d.id; el.dataset.node = n.id;
      const title = n.label.replace(/^\s*(?:phase|rung|step)\s*\d+\s*[—:.-]?\s*/i, "");
      el.innerHTML = `<span class="badge">${num}</span><span class="swatch"></span>
        <span class="rmeta"><div class="rtitle">${esc(title || n.label)}</div>${n.desc ? `<div class="rcrit">${esc(n.desc)}</div>` : ""}</span>
        ${(SHOW_REFS && n.ref) ? `<span class="rtag">${esc(n.ref)}</span>` : ""}`;
      lad.appendChild(el);
    });
    body.appendChild(lad); body.appendChild(sourceDetails(d));
  }

  /* ---------- horizontal segmented scale (data-driven) ---------- */
  function renderScale(d, body) {
    body.innerHTML = "";
    const segs = (d.segments && d.segments.length) ? d.segments
      : (d.nodes || []).map((n, i) => ({ label: n.label, note: n.desc, tone: ["high", "medium", "low", "verify"][i] || "low", threshold: "" }));
    if (segs.length) {
      const wrap = document.createElement("div"); wrap.className = "confscale";
      const tc = s => toneClass(s.tone || s.label);
      wrap.innerHTML = `
        <div class="confthresholds" style="grid-template-columns:repeat(${segs.length},1fr)">${segs.map(s => `<div>${esc(s.threshold || "")}</div>`).join("")}</div>
        <div class="confbar" style="grid-template-columns:repeat(${segs.length},1fr)">${segs.map(s => `<div class="confseg ${esc(tc(s))}">${esc(s.label)}</div>`).join("")}</div>
        <div class="conflabels" style="grid-template-columns:repeat(${segs.length},1fr)">${segs.map(s => `<div>${esc(s.label)}${s.note ? `<div class="fl">${esc(s.note)}</div>` : ""}</div>`).join("")}</div>`;
      body.appendChild(wrap);
    }
    body.appendChild(sourceDetails(d));
  }

  /* ---------- flip cards (front problem → back fix) ---------- */
  function firstSentence(s) { if (!s) return ""; const m = String(s).split(/(?<=[.;])\s/)[0]; return m.length > 160 ? m.slice(0, 157) + "…" : m; }
  function renderFlipCards(d, body) {
    body.innerHTML = "";
    const tags = d.flipTags || ["PROBLEM", "FIXED"];
    const backTitle = d.flipBackTitle || "The fix";
    const grid = document.createElement("div"); grid.className = "gap-grid reveal-stagger";
    (d.nodes || []).slice(0, 12).forEach((n, i) => {
      const badge = n.badge || String(i + 1);
      const front = n.front || firstSentence(n.desc);
      const flip = document.createElement("div"); flip.className = "flip"; flip.tabIndex = 0; flip.setAttribute("role", "button");
      flip.setAttribute("aria-label", n.label + " — flip");
      flip.innerHTML = `
        <div class="flip-inner">
          <div class="flip-face flip-front">
            <div class="gid">${esc(badge)}</div><div class="gtitle">${esc(n.label)}</div>
            <div class="gbody">${esc(front)}</div>
            <div class="gfoot"><span class="statuschip">${esc(tags[0])}</span><span class="flip-hint">tap to flip ↻</span></div>
          </div>
          <div class="flip-face flip-back">
            <div class="gid">${esc(badge)}</div><div class="gtitle">${esc(backTitle)}</div>
            <div class="gbody">${esc(n.desc || "")}</div>
            <div class="gfoot"><span class="statuschip">${esc(tags[1])}</span>${(SHOW_REFS && n.ref) ? `<span class="mono">${esc(n.ref)}</span>` : ""}</div>
          </div>
        </div>`;
      const toggle = () => flip.classList.toggle("flipped");
      flip.addEventListener("click", toggle);
      flip.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
      grid.appendChild(flip);
    });
    body.appendChild(grid); body.appendChild(sourceDetails(d));
  }

  /* ====================  DRAWER  ==================== */
  let lastFocus = null;
  function openDrawer(node, dia) {
    lastFocus = document.activeElement;
    const oc = findOutcome(node.label + " " + node.desc); const ly = layerOf(node.label + " " + node.desc);
    $("#drawer-kicker").textContent = dia ? titleOf(dia) : "";
    $("#drawer-title").textContent = node.label || "Node";
    $("#drawer-body").innerHTML = `
      <div class="dlabel">Description</div><div class="ddesc">${esc(node.desc || "—")}</div>
      ${ly ? `<div class="dlabel">Layer</div><span class="chip" style="color:var(--layer-${ly.key});border-color:var(--layer-${ly.key});background:var(--layer-${ly.key}-bg)">${esc(ly.label)}</span>` : ""}
      ${oc ? `<div class="dlabel">Outcome</div><span class="outcome ${toneClass(oc)}">${esc(oc)}</span>` : ""}
      ${(SHOW_REFS && node.ref) ? `<div class="dlabel">Reference</div><span class="refpill">${esc(node.ref)}</span>` : ""}`;
    $("#drawer").classList.add("open"); $("#overlay").classList.add("show"); $("#drawer-close").focus();
  }
  function closeDrawer() { $("#drawer").classList.remove("open"); $("#overlay").classList.remove("show"); if (lastFocus && lastFocus.focus) lastFocus.focus(); }

  /* ====================  SECTION SWITCH / THEME / NAV  ==================== */
  function showSection(secId) {
    SECTIONS.forEach(s => { const v = $(`#view-${s.id}`); if (v) v.classList.toggle("active", s.id === secId); });
    $$(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.sec === secId));
    const sec = SECTIONS.find(s => s.id === secId); if (sec) (sec.items || []).forEach(renderCardBody);
    window.scrollTo({ top: 0, behavior: "auto" }); history.replaceState(null, "", "#" + secId);
  }
  function cycleSection(dir) {
    const cur = $(".view.active"); const idx = SECTIONS.findIndex(s => "view-" + s.id === (cur && cur.id));
    showSection(SECTIONS[(idx + dir + SECTIONS.length) % SECTIONS.length].id);
  }
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(STORE, t); } catch (e) {}
    $("#theme-label").textContent = t === "light" ? "Dark" : "Light";
    applyMermaidTheme();
    $$("[data-body]").forEach(b => { if (b.dataset.rendered && b.querySelector(".mermaid-host")) { const id = b.dataset.body; delete b.dataset.rendered; b.innerHTML = ""; renderCardBody(id); } });
  }
  function toggleMobileNav() { $(".app").classList.toggle("nav-open"); }
  function closeMobileNav() { $(".app").classList.remove("nav-open"); }

  /* ====================  INIT  ==================== */
  function init() {
    let t = CFG.themeDefault || "dark";
    try { t = localStorage.getItem(STORE) || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : (CFG.themeDefault || "dark")); } catch (e) {}
    document.documentElement.dataset.theme = t;
    applyMermaidTheme(); $("#theme-label").textContent = t === "light" ? "Dark" : "Light";
    buildBrand(); buildFooter(); buildNav(); buildSections();
    $("#views").addEventListener("click", e => {
      const el = e.target.closest("[data-node]"); if (!el || e.target.closest(".flip")) return;
      const dia = DATA[el.dataset.dia]; if (!dia) return;
      const node = (dia.nodes || []).find(n => n.id === el.dataset.node); if (node) openDrawer(node, dia);
    });
    $("#drawer-close").addEventListener("click", closeDrawer);
    $("#overlay").addEventListener("click", closeDrawer);
    $("#theme-toggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light"));
    $("#hamburger").addEventListener("click", toggleMobileNav);
    $(".scrim").addEventListener("click", closeMobileNav);
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") closeDrawer();
      if (e.target.matches("input,textarea")) return;
      if (e.key === "ArrowRight") cycleSection(1);
      if (e.key === "ArrowLeft") cycleSection(-1);
    });
    const initial = (location.hash || "").replace("#", "");
    if (SECTIONS.length) showSection(SECTIONS.some(s => s.id === initial) ? initial : SECTIONS[0].id);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
