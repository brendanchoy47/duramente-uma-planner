/* Duramente - Uma Planner — dependency-free Simplified Chinese data browser. */
import { T2S } from "./t2s.js";
import { S2T_CHARS, S2T_PHRASES, S2T_MAX } from "./s2t.js";

const DATA = new URL("../data/", import.meta.url);
const view = document.getElementById("view");
const modalRoot = document.getElementById("modal-root");
const cache = new Map();

const ui = {
  skills: { q: "", group: "all", icon: "all", style: "all", distance: "all", ground: "all", phase: "all" },
  supports: { q: "", rarity: "SSR", type: "all" },
  trainees: { q: "", style: "all", localizedOnly: true, page: 0 },
  events: { q: "", namedOnly: true, page: 0 },
  recommend: null,
};
const REC_KEY = "umaplanner.recommend.v2";
function defaultRecState() {
  return { settingsVersion: 2, tiers: { T0: [], T1: [], T2: [] }, deck: [], breedingDeck: [], done: [], settings: { eventChancePct: 10, hintsPerRun: 2, weights: { T0: 2, T1: 0.5, T2: 0.25 }, coverageDecayEnabled: false, coverageDiscountPct: 80, excludeMainCovered: false, excludeBreedingCovered: false } };
}
function loadRecState() {
  const fallback = defaultRecState();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(REC_KEY) || "null");
    if (!parsed || typeof parsed !== "object") return fallback;
    const s = parsed.settings || {};
    const legacy = parsed.settingsVersion !== 2;
    const w = s.weights || {};
    // Migrate untouched old defaults once; preserve values the user customized.
    const oldDefaultWeights = legacy && Number(w.T0) === 1 && Number(w.T1) === 0.5 && Number(w.T2) === 0.25;
    return {
      settingsVersion: 2,
      tiers: { T0: Array.isArray(parsed.tiers?.T0) ? parsed.tiers.T0 : [], T1: Array.isArray(parsed.tiers?.T1) ? parsed.tiers.T1 : [], T2: Array.isArray(parsed.tiers?.T2) ? parsed.tiers.T2 : [] },
      deck: Array.isArray(parsed.deck) ? parsed.deck.slice(0, 6) : [],
      breedingDeck: Array.isArray(parsed.breedingDeck) ? parsed.breedingDeck.slice(0, 6) : [],
      done: Array.isArray(parsed.done) ? parsed.done : [],
      settings: {
        eventChancePct: legacy && Number(s.eventChancePct) === 20 ? 10 : (Number.isFinite(Number(s.eventChancePct)) ? Math.min(100, Math.max(0, Number(s.eventChancePct))) : 10),
        hintsPerRun: Number.isFinite(Number(s.hintsPerRun)) ? Math.min(20, Math.max(0, Math.round(Number(s.hintsPerRun) * 100) / 100)) : 2,
        weights: oldDefaultWeights ? { T0: 2, T1: 0.5, T2: 0.25 } : { T0: Number.isFinite(Number(w.T0)) ? Math.min(10, Math.max(0, Number(w.T0))) : 2, T1: Number.isFinite(Number(w.T1)) ? Math.min(10, Math.max(0, Number(w.T1))) : 0.5, T2: Number.isFinite(Number(w.T2)) ? Math.min(10, Math.max(0, Number(w.T2))) : 0.25 },
        coverageDecayEnabled: s.coverageDecayEnabled === true,
        coverageDiscountPct: Number.isFinite(Number(s.coverageDiscountPct)) ? Math.min(100, Math.max(0, Number(s.coverageDiscountPct))) : 80,
        excludeMainCovered: s.excludeMainCovered === true,
        excludeBreedingCovered: s.excludeBreedingCovered === true,
      },
    };
  } catch { return fallback; }
}
ui.recommend = loadRecState();
function saveRecState() { try { window.localStorage.setItem(REC_KEY, JSON.stringify(ui.recommend)); } catch { /* storage optional */ } }
function closeRecPopover() { const p = document.getElementById("rec-popover"); if (p) { p.hidden = true; p.innerHTML = ""; } }
document.addEventListener("click", (e) => {
  const p = document.getElementById("rec-popover");
  if (!p || p.hidden) return;
  if (e.target.closest("#rec-popover") || e.target.closest("[data-tier-detail]")) return;
  closeRecPopover();
});
let renderToken = 0;

const ROUTES = ["recommend", "skills", "supports", "trainees"];
const PAGE_SKILLS = 36;
const PAGE_SUPPORTS = 24;
const PAGE_TRAINEES = 25;
const PAGE_EVENTS = 40;

/* ---------------------------------------------------- site language / server */
const SITE_PREFS_KEY = "umaplanner.preferences.v1";
const sitePrefs = loadSitePrefs();
function loadSitePrefs() {
  try {
    const p = JSON.parse(window.localStorage.getItem(SITE_PREFS_KEY) || "null");
    return { language: p && p.language === "zh-TW" ? "zh-TW" : "zh-CN", server: "zh-CN" };
  } catch { return { language: "zh-CN", server: "zh-CN" }; }
}
function saveSitePrefs() { try { window.localStorage.setItem(SITE_PREFS_KEY, JSON.stringify(sitePrefs)); } catch { /* storage optional */ } }

// Server data is always SC (the only supported server). UI chrome is translated
// at the DOM layer only when site language = zh-TW. Whole text nodes equal to a
// loaded data value are protected, as are data tables and entry controls.
const rawServerTerms = new Set();
function registerRawTerms(name, data) {
  if (!Array.isArray(data)) return;
  const add = (value) => { if (typeof value === "string" && value.length > 1 && /[\u3400-\u9fff]/.test(value)) rawServerTerms.add(value.trim()); };
  if (name === "skills.json") {
    for (const s of data) { add(s.name); add(s.description); }
  } else if (name === "support_cards.json") {
    for (const c of data) {
      add(c.name); add(c.chara_name);
      for (const list of [c.event_skills, c.training_skills, c.granted_skills]) for (const s of list || []) add(s.name);
    }
  } else if (name === "trainees.json") {
    for (const t of data) {
      add(t.display_name); add(t.costume_name); add(t.chara_name);
      for (const s of [...(t.learnable_skills || []), ...(t.evolution_skills || [])]) add(s.name);
      for (const v of t.rarity_variants || []) add(v.skill_set_skill_name);
    }
  } else if (name === "characters.json") {
    for (const c of data) { add(c.name); add(c.intro); add(c.tagline); }
  } else if (name === "events.json") {
    for (const e of data) { add(e.name); add(e.clean_name); }
  }
}
function toTraditionalUi(text) {
  const s = String(text); let out = "";
  for (let i = 0; i < s.length;) {
    let matched = false;
    for (let len = Math.min(S2T_MAX, s.length - i); len >= 2; len--) {
      const phrase = s.slice(i, i + len), value = S2T_PHRASES[phrase];
      if (value !== undefined) { out += value; i += len; matched = true; break; }
    }
    if (!matched) { const ch = s[i]; out += S2T_CHARS[ch] || ch; i += 1; }
  }
  return out;
}
const i18nTextOriginal = new Map();
const i18nAttrOriginal = new Map();
function i18nSkipText(node) {
  const p = node.parentElement; if (!p) return true;
  if (p.closest("script,style,textarea,[data-i18n-raw],.skill-info-table td")) return true;
  return rawServerTerms.has(node.nodeValue.trim());
}
function translateTextNode(node) {
  if (sitePrefs.language !== "zh-TW" || i18nTextOriginal.has(node) || !node.nodeValue || i18nSkipText(node)) return;
  const original = node.nodeValue, converted = toTraditionalUi(original);
  if (converted === original) return;
  i18nTextOriginal.set(node, original);
  node.nodeValue = converted;
}
function translatePlaceholder(el) {
  if (sitePrefs.language !== "zh-TW" || !el.hasAttribute || !el.hasAttribute("placeholder")) return;
  const original = el.getAttribute("placeholder");
  let bucket = i18nAttrOriginal.get(el);
  if (!bucket) { bucket = new Map(); i18nAttrOriginal.set(el, bucket); }
  if (bucket.has("placeholder")) return;
  const converted = toTraditionalUi(original);
  if (converted === original) return;
  bucket.set("placeholder", original);
  el.setAttribute("placeholder", converted);
}
function translateSubtree(root) {
  if (sitePrefs.language !== "zh-TW" || !root) return;
  if (root.nodeType === Node.TEXT_NODE) { translateTextNode(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) translatePlaceholder(root);
  if (root.querySelectorAll) root.querySelectorAll("[placeholder]").forEach(translatePlaceholder);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node; while ((node = walker.nextNode())) translateTextNode(node);
}
function restoreSiteTranslations() {
  for (const [node, original] of i18nTextOriginal) if (node.isConnected) node.nodeValue = original;
  for (const [el, bucket] of i18nAttrOriginal) if (el.isConnected) for (const [attr, original] of bucket) el.setAttribute(attr, original);
  i18nTextOriginal.clear(); i18nAttrOriginal.clear();
}
const i18nObserver = new MutationObserver((mutations) => {
  if (sitePrefs.language !== "zh-TW") return;
  for (const m of mutations) {
    if (m.type === "childList") m.addedNodes.forEach(translateSubtree);
    else if (m.type === "characterData") translateTextNode(m.target);
    else if (m.type === "attributes" && m.attributeName === "placeholder") translatePlaceholder(m.target);
  }
});
function setSiteLanguage(language) {
  sitePrefs.language = language === "zh-TW" ? "zh-TW" : "zh-CN";
  sitePrefs.server = "zh-CN";
  saveSitePrefs();
  document.documentElement.lang = sitePrefs.language === "zh-TW" ? "zh-Hant" : "zh-CN";
  const languageSelect = document.getElementById("site-language"), serverSelect = document.getElementById("site-server");
  if (languageSelect) languageSelect.value = sitePrefs.language;
  if (serverSelect) serverSelect.value = sitePrefs.server;
  if (sitePrefs.language === "zh-TW") translateSubtree(document.documentElement); else restoreSiteTranslations();
  if (sitePrefs.language === "zh-TW") translatePlaceholder(document.getElementById("site-language"));
}
function initSiteOptions() {
  const languageSelect = document.getElementById("site-language"), serverSelect = document.getElementById("site-server");
  if (languageSelect) {
    languageSelect.value = sitePrefs.language;
    languageSelect.addEventListener("change", () => setSiteLanguage(languageSelect.value));
  }
  if (serverSelect) {
    serverSelect.value = "zh-CN";
    serverSelect.addEventListener("change", () => { sitePrefs.server = "zh-CN"; serverSelect.value = "zh-CN"; saveSitePrefs(); });
  }
  i18nObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder"] });
  document.documentElement.lang = sitePrefs.language === "zh-TW" ? "zh-Hant" : "zh-CN";
  if (sitePrefs.language === "zh-TW") translateSubtree(document.documentElement);
}

async function load(name) {
  if (!cache.has(name)) {
    const promise = fetch(new URL(name, DATA)).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      return r.json();
    });
    promise.then((data) => registerRawTerms(name, data));
    cache.set(name, promise);
  }
  return cache.get(name);
}

function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Search accepts Traditional or Simplified Chinese; stored SC text remains unchanged.
function toSimplified(value) {
  let out = "";
  for (const ch of String(value ?? "")) out += T2S[ch] || ch;
  return out;
}
function foldSearch(value) { return toSimplified(value).trim().toLowerCase(); }

// Smart paste recognition: normalize width/case/dot/circle variants, then match
// full names. If the trailing grade is omitted, prefer the ○ version explicitly.
function normalizeSkillLookup(value) {
  return foldSearch(value)
    .replace(/[・•‧∙⋅]/g, "·")
    .replace(/[〇◯]/g, "○")
    .replace(/[（]/g, "(").replace(/[）]/g, ")")
    .replace(/\s+/g, "");
}
function buildSkillLookup(skills) {
  const map = new Map();
  const preference = { unique: 0, inherited: 1 };
  for (const s of skills) {
    const key = normalizeSkillLookup(s.name);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(s);
  }
  for (const list of map.values()) list.sort((a, b) => (preference[a.rarity_class] ?? 2) - (preference[b.rarity_class] ?? 2) || a.id.localeCompare(b.id));
  return map;
}
function recognizeSkillBlock(text, lookup) {
  const matches = [], unresolved = [], seen = new Set();
  const parts = String(text || "").split(/[\r\n\t|;、]+/);
  for (const part of parts) {
    const original = part.trim();
    let line = original.replace(/^[-•*]\s*/, "").replace(/^\d+[.)、]\s*/, "").replace(/^["“”'‘’「」『』]+|["“”'‘’「」『』]+$/g, "").trim();
    if (!line) continue;
    let key = normalizeSkillLookup(line);
    let hits = lookup.get(key);
    if (!hits) {
      // Common typed substitutions for the grade symbols, applied only when an
      // exact canonical-name match failed.
      const last = key.slice(-1);
      if (last === "o") key = key.slice(0, -1) + "○";
      else if (last === "x") key = key.slice(0, -1) + "×";
      else if (last === "0") key = key.slice(0, -1) + "○";
      hits = lookup.get(key);
    }
    if (!hits) {
      for (const grade of ["○", "◎", "×"]) { hits = lookup.get(key + grade); if (hits) break; }
    }
    if (!hits) { unresolved.push(original); continue; }
    const skill = hits[0];
    if (!seen.has(skill.id)) { seen.add(skill.id); matches.push({ input: original, skill }); }
  }
  return { matches, unresolved };
}

function richText(value) {
  if (value === null || value === undefined) return "";
  const cleaned = String(value).replace(/<br\s*\/?>/gi, "\n").replace(/<(?!br\b)[^>]*>/gi, "");
  return esc(cleaned).replace(/\n/g, "<br>");
}

function plain(value) {
  return String(value ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function fmt(value) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("zh-CN");
}

function compactNumber(n) {
  return Number(n).toLocaleString("zh-CN");
}

function routeName() {
  const raw = location.hash.replace(/^#\/?/, "").split("?")[0];
  return ROUTES.includes(raw) ? raw : "recommend";
}

function setNav(route) {
  document.querySelectorAll("#nav a").forEach((a) => {
    const active = a.dataset.route === route;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}

function openModal(html) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  document.body.style.overflow = "hidden";
  modalRoot.querySelector("[data-close]")?.focus({ preventScroll: true });
}

function closeModal() {
  modalRoot.innerHTML = "";
  document.body.style.overflow = "";
}

modalRoot.addEventListener("click", (event) => {
  if (event.target.hasAttribute("data-modal-backdrop") || event.target.closest("[data-close]")) closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalRoot.innerHTML) closeModal();
});

function searchIcon() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>`;
}

function pager(current, totalPages) {
  if (totalPages <= 1) return "";
  const wanted = new Set([1, totalPages, current - 1, current, current + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  let html = `<button class="page-btn" data-page="${current - 1}" ${current === 1 ? "disabled" : ""} aria-label="上一页">‹</button>`;
  let last = 0;
  for (const p of pages) {
    if (p - last > 1) html += `<span class="page-ellipsis">…</span>`;
    html += `<button class="page-btn ${p === current ? "active" : ""}" data-page="${p}" ${p === current ? 'aria-current="page"' : ""}>${p}</button>`;
    last = p;
  }
  html += `<button class="page-btn" data-page="${current + 1}" ${current === totalPages ? "disabled" : ""} aria-label="下一页">›</button>`;
  return `<nav class="pagination" aria-label="分页">${html}</nav>`;
}

function pageHead(title, description, extra = "") {
  return `<div class="page-head"><div><h1>${title}</h1>${description ? `<p>${description}</p>` : ""}</div>${extra}</div>`;
}

function pageSlice(items, page, size) {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(0, page), totalPages - 1);
  return { totalPages, current, rows: items.slice(current * size, (current + 1) * size) };
}

function emptyState(message) {
  return `<div class="empty-state"><strong>没有找到匹配结果</strong>${esc(message)}</div>`;
}

/* ------------------------------------------------------------------ home */

async function renderHome() {
  const m = await load("manifest.json");
  const c = m.counts;
  const skills = c.skills;
  const sc = c.support_cards;
  const tr = c.trainees;
  const ev = c.events;
  const f = c.event_facts_smw;
  view.innerHTML = `
    <section class="hero">
      <span class="eyebrow">Umamusume · Simplified Chinese Database</span>
      <h1>把每一次培育，建立在<br>可信的数据之上。</h1>
      <p>面向简体中文服务器的赛马娘数据浏览器。先看清技能、支援卡与育成角色的真实数据，再讨论配卡与训练建议。</p>
      <div class="hero-chips">
        <span class="hero-chip">简体中文优先</span>
        <span class="hero-chip">严格 Lua 解析 · 逐项校验</span>
        <span class="hero-chip">未收录就显示为空 · 不编造数值</span>
      </div>
    </section>
    <section class="stats-grid" aria-label="数据规模">
      <a class="stat-card" href="#/skills"><div class="num">${compactNumber(skills.rows)}</div><div class="label">本地化技能</div><div class="sub">${skills.named} 个有中文名 · ${skills.with_pt_cost} 个有 PT 费用</div></a>
      <a class="stat-card gold" href="#/supports"><div class="num">${compactNumber(sc.cards)}</div><div class="label">简体中文支援卡</div><div class="sub">SSR ${sc.rarity_counts.SSR} · SR ${sc.rarity_counts.SR} · R ${sc.rarity_counts.R}</div></a>
      <a class="stat-card" href="#/trainees"><div class="num">${compactNumber(tr.trainees_with_cn_costume_name)}</div><div class="label">有中文服装名的赛马娘</div><div class="sub">来自 ${tr.trainees_raw} 条原始育成角色记录</div></a>
      <a class="stat-card gold" href="#/events"><div class="num">${compactNumber(ev.events)}</div><div class="label">事件条目（索引）</div><div class="sub">${compactNumber(ev.with_cn_name)} 条有中文名 · ${compactNumber(f.facts_with_event_id)} 条事实已接入</div></a>
    </section>
    <div class="home-columns">
      <section class="panel">
        <h2>数据状态 · 已验证的内容</h2>
        <ul class="status-list">
          <li><span class="dot"></span><span><strong>技能：</strong>${skills.rows} 个 SC 本地化技能，中文名、描述、技能代码与原始效果槽完整；PT 费用已按技能 ID 关联，空值保留为未收录。</span></li>
          <li><span class="dot"></span><span><strong>支援卡：</strong>${sc.cards} 张卡的稀有度、卡种与训练类型已交叉验证；训练加成可按 0–4 破计算；<strong>${sc.cards_with_any_skills} 张卡</strong>已整理出事件技能与训练技能清单，共关联 ${sc.distinct_skills_known_on_cards} 个不同技能。</span></li>
          <li><span class="dot"></span><span><strong>育成角色：</strong>角色名、服装名、成长率、学习技能表、各稀有度基础属性与专属技能引用已整理，来自最新原始快照 ${tr.rarity_variants} 条稀有度记录。</span></li>
          <li><span class="dot warn"></span><span><strong>事件：</strong>${compactNumber(ev.events)} 个事件 ID 的归属关系与可用中文名已建索引；并从社区事实库接入 ${compactNumber(f.facts_with_event_id)} 条事件的选项效果片段，其中 ${compactNumber(f.facts_with_related_skills)} 条列出了关联技能。</span></li>
        </ul>
        <div class="legend">最新快照生成于 ${esc(m.generated_at_utc.slice(0, 10))}（UTC）。旧项目中陈旧的生成文件未被使用。</div>
      </section>
      <section class="panel">
        <h2>还没拿到的数据</h2>
        <ul class="status-list">
          <li><span class="dot warn"></span><span><strong>支援卡的少量例外：</strong>${sc.cards_with_no_listed_skills.length} 张卡在 Wiki 技能属性中未列出事件/训练技能；事件技能引用中有 6 处指向 ID <code>202992</code>，该技能不在当前 SC 技能定义表中，已保留原始名称并标记为未本地化。</span></li>
          <li><span class="dot warn"></span><span><strong>部分特殊固有加成未解码：</strong>${sc.cards_with_special_unique_raw} 张卡的固有加成包含类型代码 ≥ 100 的特殊效果，原始数值已保留，但未计入常规加成合计。</span></li>
          <li><span class="dot warn"></span><span><strong>事件效果仍是部分：</strong>${compactNumber(f.facts_with_event_id)} 条事实含选项效果片段，但并非全部事件；原始事件模块本身只有归属。</span></li>
          <li><span class="dot miss"></span><span><strong>剧本专属技能：</strong>尚未收录，不能据此外推剧本可得技能。</span></li>
          <li><span class="dot warn"></span><span><strong>部分数值：</strong>${skills.without_pt_cost} 个 SC 技能在费用表中无对应行，页面显示为“未收录”，不显示为 0 或免费。</span></li>
        </ul>
        <div class="quick-links">
          <a class="quick-link" href="#/skills">浏览技能 →</a>
          <a class="quick-link" href="#/supports">查看支援卡加成 →</a>
          <a class="quick-link" href="#/trainees">查找赛马娘 →</a>
          <a class="quick-link" href="#/recommend">配卡推荐 · Tier List →</a>
        </div>
        <p class="disclaimer">配卡推荐已升级为 T0/T1/T2 技能优先级 + 6 张战马配卡工作区：目标技能会按配卡覆盖自动标蓝，点击可标记已满足并查看按启发池大小与事件概率排序的获取途径。指数只是相对排序，不是实测概率。</p>
      </section>
    </div>`;
}

/* ---------------------------------------------------------------- skills */

const SKILL_GROUPS = [
  { id: "all", label: "全部" },
  { id: "white", label: "白色技能" },
  { id: "gold", label: "金色技能" },
  { id: "evolved", label: "进化技能" },
  { id: "unique", label: "固有技能" },
  { id: "inherited", label: "继承固有" },
  { id: "special", label: "特殊加成" },
];

// Property rows mirror the reference skill picker. Values come from canonical
// `skill.properties`, derived from raw activation-condition codes at build time.
const SKILL_PROPERTY_ROWS = [
  { key: "style", field: "running_styles", label: "跑法", values: ["领跑", "跟前", "居中", "后追"] },
  { key: "distance", field: "distances", label: "距离", values: ["短距离", "英里", "中距离", "长距离"] },
  { key: "ground", field: "grounds", label: "场地", values: ["草地", "泥地"] },
  { key: "phase", field: "phases", label: "阶段", values: ["前期", "中期", "后期", "冲刺", "最终弯道", "最终直线"] },
];

// Reduced icon filters used by the tier skill selector, matching the 18
// reference icons. Order follows the screenshot: six green, special road icon,
// blue, orange, then red. Values are the representative raw icon IDs.
const SELECTOR_ICON_IDS = [
  "10011", "10021", "10031", "10041", "10051", "10061", "40012",
  "20021", "20011", "20041", "20051", "20061", "20091",
  "30011", "30021", "30041", "30051", "30071",
];

// Mapping checked against raw SC codes and the wiki's Japanese rarity labels:
// rarity 1 (普通) = white, rarity 2 (传说) = gold, rarity 6 + evolution table = evolved,
// rarity 3/4/5 category 5 = character uniques, rarity 1 category 5 = inherited uniques.
function skillGroup(s) {
  if (s.rarity === 1 && s.category >= 0 && s.category <= 4) return "white";
  if (s.rarity === 2) return "gold";
  if (s.rarity === 6) return "evolved";
  if ([3, 4, 5].includes(s.rarity) && s.category === 5) return "unique";
  if (s.rarity === 1 && s.category === 5) return "inherited";
  return "special";
}

// Visual skin for skill chips: white / gold / pink evolved / rainbow unique.
function skillRaritySkin(s) {
  const g = skillGroup(s);
  return ["white", "gold", "evolved", "unique", "inherited"].includes(g) ? g : "white";
}

function skillIcon(s) {
  return `assets/skills/${esc(s.icon_id)}.png`;
}

// Raw icon_id includes colour/frame variants of the same base symbol (e.g.
// 20011..20016). Five-digit IDs share the first four digits as the icon family;
// seven-digit IDs are distinct event/evolved special art. Filter buttons show
// one representative per family to avoid redundant near-identical choices.
function skillIconFamily(iconId) { return iconId.length === 5 ? iconId.slice(0, 4) : iconId; }
function iconFamilies(skills) {
  const rawCount = new Map();
  for (const s of skills) rawCount.set(s.icon_id, (rawCount.get(s.icon_id) || 0) + 1);
  const groups = new Map();
  for (const s of skills) {
    const family = skillIconFamily(s.icon_id);
    if (!groups.has(family)) groups.set(family, { family, variants: new Set(), count: 0 });
    const g = groups.get(family); g.variants.add(s.icon_id); g.count += 1;
  }
  return [...groups.values()].map((g) => {
    const rep = [...g.variants].sort((a, b) => (rawCount.get(b) - rawCount.get(a)) || Number(a) - Number(b) || a.localeCompare(b))[0];
    return { ...g, rep };
  }).sort((a, b) => Number(a.family) - Number(b.family));
}

function buildSkillTile(s) {
  const groupLabel = SKILL_GROUPS.find((g) => g.id === skillGroup(s))?.label || "";
  const pt = s.pt === null ? "PT 未收录" : `${s.pt} PT`;
  return `<button class="skill-tile" data-skill-id="${esc(s.id)}" type="button" title="${esc(s.name)} · #${esc(s.id)} · ${esc(groupLabel)} · ${esc(pt)}">
    <img src="${skillIcon(s)}" width="34" height="34" alt="" loading="lazy"><span class="skill-tile-name">${esc(s.name)}</span>
  </button>`;
}

function acquisitionForModal(sid, skills, cards, relations, trainees, characters) {
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const traineeById = new Map(trainees.map((t) => [t.id, t]));
  const rel = relations.skill_to_trainees[sid] || { learnable_by: [], featured_on: [] };
  const shownT = (tid) => { const t = traineeById.get(tid); return t && (t.has_cn_costume_name || t.display_name) && umaSourceArtId(t) ? t : null; };
  const featured = uniqueUmaSources([...new Set(rel.featured_on.map((x) => x.trainee_id))].map(shownT).filter(Boolean));
  const learnAgg = new Map();
  for (const x of rel.learnable_by) { if (!shownT(x.trainee_id)) continue; const prev = learnAgg.get(x.trainee_id); if (prev === undefined || x.need_rank < prev) learnAgg.set(x.trainee_id, x.need_rank); }
  const learnable = uniqueUmaSources([...learnAgg.keys()].map(shownT).filter(Boolean));
  const weights = ui.recommend.settings;
  const evChance = weights.eventChancePct / 100, hints = weights.hintsPerRun;
  const rarityRank = { SSR: 3, SR: 2, R: 1 };
  const ranked = (relations.skill_to_cards[sid] || []).map((relCard) => {
    const card = cardById.get(relCard.card_id); if (!card) return null;
    return { card, ...cardAccessibility(card, relCard.sources, weights) };
  }).filter(Boolean).sort((a, b) => b.total - a.total || b.eventScore - a.eventScore || b.hintScore - a.hintScore || (rarityRank[b.card.rarity_label] || 0) - (rarityRank[a.card.rarity_label] || 0) || a.card.id.localeCompare(b.card.id));
  const uma = featured.length || learnable.length ? `<div class="obtain-uma">
      ${featured.length ? `<div class="obtain-uma-row" data-uma-kind="featured"><div class="obtain-uma-icons">${featured.map((t) => umaSourceButton(t, "data-skill-uma")).join("")}</div></div>` : ""}
      ${learnable.length ? `<div class="obtain-uma-row" data-uma-kind="learnable"><div class="obtain-uma-icons">${learnable.map((t) => umaSourceButton(t, "data-skill-uma", learnAgg.get(t.id))).join("")}</div></div>` : ""}
    </div>` : `<div class="obtain-none">暂无已本地化的赛马娘来源</div>`;
  const cardRows = ranked.length ? ranked.map((r, i) => `<button type="button" class="obtain-card-row" data-skill-card="${esc(r.card.id)}" title="打开 ${esc(r.card.name)} 详情"><span class="obtain-rank">${i + 1}</span><img class="obtain-portrait" src="assets/support/${esc(r.card.id)}.png" width="32" height="43" alt="" loading="lazy"><span class="obtain-card-main"><span class="obtain-card-title"><span class="inline-icons">${rarityIcon(r.card.rarity_label, "mini-rarity-icon")}${typeIcon(supportType(r.card), "mini-type-icon")}</span><strong>${esc(r.card.name)}</strong></span><small>${r.training ? `启发 ${hints}次 / 池${r.pool} → ${(r.hintScore * 100).toFixed(1)}%` : ""}${r.training && r.event ? " ｜ " : ""}${r.event ? `事件 ${weights.eventChancePct}%` : ""}${r.training && r.event ? ` → ${(r.total * 100).toFixed(1)}%` : ""}</small></span><span class="obtain-score"><b>${r.total.toFixed(2)}</b><i><em style="width:${Math.min(100, Math.round(r.total * 100))}%"></em></i></span></button>`).join("") : `<div class="obtain-none">当前支援卡清单中没有该技能的来源</div>`;
  return `<div class="obtain-modal-box"><div class="obtain-body">
    <div class="obtain-section-title">赛马娘来源</div>${uma}
    <div class="obtain-section-title">支援卡来源 <small>当前权重：事件 ${weights.eventChancePct}% · 每局 ${weights.hintsPerRun} 次启发 · 点击查看卡</small></div>
    <div class="obtain-card-list">${cardRows}</div>
    <div class="obtain-foot"><span>可得指数为每局至少命中一次的二项估算，仅用于排序。</span></div>
  </div></div>`;
}

async function openSkillLegacy(id, skills) {
  const [allSkills, cards, relations, trainees, characters] = await Promise.all([load("skills.json"), load("support_cards.json"), load("relations.json"), load("trainees.json"), load("characters.json")]);
  const s = (skills || allSkills).find((x) => x.id === id);
  if (!s) return;
  const effects = s.effects.length ? s.effects.map((e) => `
    <div class="effect-item">
      <div class="effect-title"><span>效果槽 ${e.slot}</span></div>
      <div class="effect-fields">
        ${e.precondition ? `<span class="code-chip">前置 ${esc(e.precondition)}</span>` : ""}
        ${e.condition ? `<span class="code-chip">条件 ${esc(e.condition)}</span>` : ""}
        <span class="code-chip">持续 ${esc(e.duration)}</span><span class="code-chip">冷却 ${esc(e.cooldown)}</span>
      </div>
      ${e.abilities.map((a) => `<div class="ability-row"><span class="ability-label">能力类型 ${a.type}</span><span class="code-chip">数值 ${fmt(a.value)}</span><span class="code-chip">usage ${a.value_usage}</span><span class="code-chip">目标 ${a.target_type} : ${a.target_value}</span></div>`).join("")}
    </div>`).join("") : `<div class="notice">原始记录没有结构化效果槽。</div>`;
  openModal(`
    <div class="modal-head">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <div class="modal-title-with-icon"><img class="modal-skill-icon" src="${skillIcon(s)}" width="42" height="42" alt=""><h2>${esc(s.name)}</h2></div>
      <div class="modal-sub">技能 #${esc(s.id)} · 简体中文数据</div>
    </div>
    <div class="modal-body">
      <div class="info-grid">
        <div class="info-cell"><div class="k">技能点 PT</div><div class="v">${s.pt === null ? "未收录" : `${s.pt} PT`}</div></div>
        <div class="info-cell"><div class="k">技能分类</div><div class="v">${esc(SKILL_GROUPS.find((g) => g.id === skillGroup(s))?.label || "其他")}</div></div>
        <div class="info-cell"><div class="k">原始 rarity / category</div><div class="v">${s.rarity} / ${s.category}</div></div>
        <div class="info-cell"><div class="k">技能组 group_id</div><div class="v">${esc(s.group_id)}</div></div>
        <div class="info-cell"><div class="k">EXP 类型 / 图标 ID</div><div class="v">${s.exp_type} · ${esc(s.icon_id || "—")}</div></div>
        <div class="info-cell"><div class="k">关联 original unique</div><div class="v">${esc(s.unique_skill_id || "—")}</div></div>
      </div>
      ${s.pt === null ? `<div class="notice warn"><strong>PT 未收录：</strong>当前 SC 技能数据中没有与该技能 ID 对应的费用行。它可能是不可购买、继承或进化相关技能，也可能是快照缺口；本页不会把它显示为 0 或免费。</div>` : ""}
      <h3>技能描述</h3>
      <div class="desc-box">${richText(s.description) || "（无）"}</div>
      <h3>结构化效果参数</h3>
      ${effects}
      <div class="notice info">条件表达式、能力类型与目标编号均为原始游戏数据代码，保持原值以便后续查证与计算。</div>
      <h3>获取途径 · 按可得性排序</h3>
      ${acquisitionForModal(s.id, allSkills, cards, relations, trainees, characters)}
    </div>`);
  modalRoot.querySelectorAll("[data-skill-card]").forEach((btn) => btn.addEventListener("click", () => openSupport(cards.find((c) => c.id === btn.dataset.skillCard), 0)));
  modalRoot.querySelectorAll("[data-skill-uma]").forEach((btn) => btn.addEventListener("click", () => { const t = trainees.find((x) => x.id === btn.dataset.skillUma); if (t) openTrainee(t, characters); }));
}

async function renderSkills() {
  const [skills, manifest] = await Promise.all([load("skills.json"), load("manifest.json")]);
  const st = ui.skills;
  const icons = iconFamilies(skills);
  const groupCounts = Object.fromEntries(SKILL_GROUPS.map((g) => [g.id, skills.filter((s) => g.id === "all" || skillGroup(s) === g.id).length]));
  if (st.group !== "all" && !groupCounts[st.group]) st.group = "all";
  if (st.icon !== "all" && !icons.some((g) => g.family === st.icon)) st.icon = "all";
  view.innerHTML = `
    ${pageHead("技能搜索", "", `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="skill-browser" aria-label="技能搜索与筛选">
      <label class="search-wrap skill-search">${searchIcon()}<span class="sr-only">搜索技能</span><input id="skill-q" class="search-input" type="search" placeholder="搜索技能名称、ID 或描述（繁/简均可）…" autocomplete="off" value="${esc(st.q)}"></label>
      <div class="filter-row" role="group" aria-label="按技能分类筛选">
        ${SKILL_GROUPS.map((g) => `<button type="button" class="filter-btn ${st.group === g.id ? "active" : ""}" data-skill-group="${g.id}" title="${groupCounts[g.id]} 个技能">${esc(g.label)}</button>`).join("")}
      </div>
      <div class="icon-filter-row" role="group" aria-label="按技能图标筛选">
        ${icons.map((g) => `<button type="button" class="icon-filter ${st.icon === g.family ? "active" : ""}" data-skill-icon="${esc(g.family)}" aria-label="技能图标组 ${esc(g.family)}" aria-pressed="${st.icon === g.family}" title="图标组 ${esc(g.family)} · ${g.count} 个技能（${g.variants.size} 种原始变体）"><img src="assets/skills/${esc(g.rep)}.png" width="32" height="32" alt="" loading="lazy"></button>`).join("")}
      </div>
      ${SKILL_PROPERTY_ROWS.map((row) => `<div class="prop-row" role="group" aria-label="按${row.label}筛选">${row.values.map((value) => { const count = skills.filter((s) => s.properties[row.field].includes(value)).length; return `<button type="button" class="prop-btn ${st[row.key] === value ? "active" : ""}" data-prop-key="${row.key}" data-prop-value="${esc(value)}" title="${row.label}：${esc(value)} · ${count} 个技能">${esc(value)}</button>`; }).join("")}</div>`).join("")}
      <div class="skill-clear-row"><button class="clear-btn" type="button" data-clear-skills>清除筛选</button></div>
    </section>
    <div id="skills-results"></div>`;

  function draw() {
    const q = foldSearch(st.q);
    const matchesBase = (s) => (st.group === "all" || skillGroup(s) === st.group) && SKILL_PROPERTY_ROWS.every((row) => st[row.key] === "all" || s.properties[row.field].includes(st[row.key]));
    const inGroup = skills.filter(matchesBase);
    const availableIcons = new Set(inGroup.map((s) => skillIconFamily(s.icon_id)));
    if (st.icon !== "all" && !availableIcons.has(st.icon)) {
      st.icon = "all";
      document.querySelectorAll("[data-skill-icon]").forEach((b) => { b.classList.toggle("active", false); b.setAttribute("aria-pressed", "false"); });
    }
    const filtered = skills.filter((s) => {
      if (!matchesBase(s)) return false;
      if (st.icon !== "all" && skillIconFamily(s.icon_id) !== st.icon) return false;
      if (!q) return true;
      return foldSearch(s.name).includes(q) || s.id.includes(q) || foldSearch(s.description).includes(q);
    });
    document.querySelectorAll("[data-skill-group]").forEach((b) => {
      const active = b.dataset.skillGroup === st.group;
      b.classList.toggle("active", active); b.setAttribute("aria-pressed", active);
    });
    document.querySelectorAll("[data-skill-icon]").forEach((b) => {
      const active = b.dataset.skillIcon === st.icon;
      b.classList.toggle("active", active); b.setAttribute("aria-pressed", active);
      b.classList.toggle("muted", !availableIcons.has(b.dataset.skillIcon));
    });
    document.querySelectorAll("[data-prop-key]").forEach((b) => { const active = st[b.dataset.propKey] === b.dataset.propValue; b.classList.toggle("active", active); b.setAttribute("aria-pressed", active); });
    document.getElementById("skills-results").innerHTML = `
      <div class="summary-row"><span>显示 <strong>${filtered.length}</strong> / ${skills.length} 个技能</span></div>
      <div class="skill-tile-grid">${filtered.length ? filtered.map(buildSkillTile).join("") : emptyState("没有符合条件的技能。试试更短的关键词，或取消部分筛选。")}</div>`;
  }
  document.getElementById("skill-q").addEventListener("input", (e) => { st.q = e.target.value; draw(); });
  document.querySelector(".skill-browser").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-skills]")) {
      Object.assign(st, { q: "", group: "all", icon: "all", style: "all", distance: "all", ground: "all", phase: "all" });
      document.getElementById("skill-q").value = ""; draw(); return;
    }
    const g = e.target.closest("[data-skill-group]");
    if (g) { st.group = g.dataset.skillGroup; draw(); return; }
    const ic = e.target.closest("[data-skill-icon]");
    if (ic) { st.icon = st.icon === ic.dataset.skillIcon ? "all" : ic.dataset.skillIcon; draw(); return; }
    const prop = e.target.closest("[data-prop-key]");
    if (prop) { const key = prop.dataset.propKey; st[key] = st[key] === prop.dataset.propValue ? "all" : prop.dataset.propValue; draw(); }
  });
  document.getElementById("skills-results").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-skills]")) {
      Object.assign(st, { q: "", group: "all", icon: "all", style: "all", distance: "all", ground: "all", phase: "all" });
      document.getElementById("skill-q").value = "";
      draw(); return;
    }
    const card = e.target.closest("[data-skill-id]");
    if (card) openSkill(card.dataset.skillId, skills);
  });
  draw();
}

async function openSkill(id, skills) {
  const [allSkills, cards, relations, trainees, characters, umaInfo] = await Promise.all([load("skills.json"), load("support_cards.json"), load("relations.json"), load("trainees.json"), load("characters.json"), fetch(new URL("assets/uma_manifest.json", import.meta.url)).then((r) => r.ok ? r.json() : { images: {} }).catch(() => ({ images: {} }))]);
  indexUmaPortraits(trainees, umaInfo);
  const s = (skills || allSkills).find((x) => x.id === id);
  if (!s) return;
  const info = s.display || {};
  const triggerCode = s.effects.map((e) => [e.precondition, e.condition].filter((x) => x && String(x).trim()).join(" & ") || "—").join("\n");
  const refChips = (items) => items.length ? `<div class="skill-ref-list">${items.map((r) => { if (!r.id) return `<span class="skill-ref-plain">${esc(r.name)}</span>`; const rs = allSkills.find((x) => x.id === r.id); return `<button type="button" class="skill-ref-chip rarity-skin-${rs ? skillRaritySkin(rs) : "white"}" data-skill-ref="${esc(r.id)}" title="查看 ${esc(r.name)}"><img src="assets/skills/${esc((rs || {}).icon_id || "")}.png" width="22" height="22" alt=""><span>${esc(r.name)}</span></button>`; }).join("")}</div>` : `<span class="muted-dash">—</span>`;
  const rows = [
    ["稀有度", esc(info.rarity_label || "—")],
    ["条件限制", esc(info.condition_limit || "—")],
    ["图标颜色", esc(info.icon_color || "—")],
    ["技能描述", `<div class="skill-desc-table">${richText(s.description) || "—"}</div>`],
    ["触发代码", `<code class="skill-code-table">${esc(triggerCode)}</code>`],
    ["触发条件", richText(info.trigger_condition || "—")],
    ["技能类型", richText(info.effect_type_text || "—")],
    ["技能数值", richText(info.effect_value_text || "—")],
    ["持续时间", richText(info.duration_text || "—")],
    ["冷却时间", richText(info.cooldown_text || "—")],
    ["技能消耗PT", s.pt === null ? `<span class="muted-dash">—</span>` : esc(s.pt)],
    ["共需技能PT", esc(info.total_pt_text || "—")],
    ["前置技能", refChips(info.prerequisites || [])],
    ["可解锁技能", refChips(info.unlocks || [])],
  ];
  openModal(`
    <div class="modal-head">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <div class="modal-title-with-icon"><img class="modal-skill-icon" src="${skillIcon(s)}" width="42" height="42" alt=""><h2>${esc(s.name)}</h2></div>
    </div>
    <div class="modal-body skill-detail-body">
      <table class="skill-info-table"><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</tbody></table>
      <h3>获取途径 · 按可得性排序</h3>
      ${acquisitionForModal(s.id, allSkills, cards, relations, trainees, characters)}
    </div>`);
  modalRoot.querySelectorAll("[data-skill-ref]").forEach((btn) => btn.addEventListener("click", () => openSkill(btn.dataset.skillRef)));
  modalRoot.querySelectorAll("[data-skill-card]").forEach((btn) => btn.addEventListener("click", () => openSupport(cards.find((c) => c.id === btn.dataset.skillCard), 0)));
  modalRoot.querySelectorAll("[data-skill-uma]").forEach((btn) => btn.addEventListener("click", () => { const t = trainees.find((x) => x.id === btn.dataset.skillUma); if (t) openTrainee(t, characters); }));
}

/* -------------------------------------------------------------- supports */

const TYPE_CLASS = { "速度": "speed", "耐力": "stamina", "力量": "power", "毅力": "guts", "智力": "wisdom", "友人": "friend", "团队": "team" };
const TYPE_ORDER = ["速度", "耐力", "力量", "毅力", "智力", "友人", "团队"];
const RARITY_ORDER = { SSR: 1, SR: 2, R: 3 };
const CARD_TYPE_RANK = Object.fromEntries(TYPE_ORDER.map((t, i) => [t, i]));
function sortCardsForPlanner(list) {
  return [...list].sort((a, b) => (CARD_TYPE_RANK[supportType(a)] ?? 99) - (CARD_TYPE_RANK[supportType(b)] ?? 99) || (RARITY_ORDER[a.rarity_label] || 99) - (RARITY_ORDER[b.rarity_label] || 99) || a.id.localeCompare(b.id));
}
let eventFactsById = new Map();
let umaImageIds = new Set();
let umaPortraitByChara = new Map();

function supportType(card) {
  return card.training_type_label || card.card_kind_label || "未知";
}

// Local game-style rarity/type icons replace the compact text badges throughout
// the card UI. Alt/title retain the readable label for accessibility.
function rarityIcon(label, extraClass = "") {
  const key = String(label || "").toLowerCase();
  if (!["ssr", "sr", "r"].includes(key)) return esc(label || "");
  return `<img class="ui-rarity-icon ${extraClass}" src="assets/ui/card-rarity-${key}.png" width="44" height="18" alt="${esc(label)}" title="${esc(label)}">`;
}
function typeIcon(type, extraClass = "") {
  const key = TYPE_CLASS[type];
  if (!key) return esc(String(type || "").charAt(0));
  return `<img class="ui-type-icon ${extraClass}" src="assets/ui/card-type-${key}.png" width="24" height="24" alt="${esc(type)}" title="${esc(type)}">`;
}

function cardAccessibility(card, sources, settings) {
  const training = sources.includes("training"), event = sources.includes("event");
  const pool = card.training_skills.length, hints = settings.hintsPerRun, evChance = settings.eventChancePct / 100;
  const hintScore = training && pool > 0 && hints > 0 ? 1 - Math.pow(1 - 1 / pool, hints) : 0;
  const eventScore = event ? evChance : 0;
  return { training, event, pool, hintScore, eventScore, total: 1 - (1 - hintScore) * (1 - eventScore) };
}

function indexUmaPortraits(trainees, info) {
  umaImageIds = new Set(Object.keys(info.images || {}));
  umaPortraitByChara = new Map();
  for (const t of [...trainees].sort((a, b) => a.id.localeCompare(b.id))) {
    if (umaImageIds.has(t.id) && !umaPortraitByChara.has(t.chara_id)) umaPortraitByChara.set(t.chara_id, t.id);
  }
}
function umaSourceArtId(t) {
  if (!t) return null;
  return umaImageIds.has(t.id) ? t.id : (umaPortraitByChara.get(t.chara_id) || null);
}
// Several raw trainee records can resolve to the same local costume portrait.
// Keep the first source per resolved artwork, avoiding duplicate portrait icons.
function uniqueUmaSources(list) {
  const chosen = new Map();
  for (const t of list) {
    const art = umaSourceArtId(t);
    const key = art ? `art:${art}` : `chara:${t.chara_id}`;
    if (!chosen.has(key)) chosen.set(key, t);
  }
  return [...chosen.values()];
}

function umaSourceButton(t, idAttribute, rank) {
  const name = t.chara_name || t.display_name || "赛马娘";
  const artId = umaSourceArtId(t);
  const art = artId
    ? `<img src="assets/uma/${esc(artId)}.png" width="44" height="48" alt="" loading="lazy">`
    : `<span class="uma-fallback" style="${traineeArtStyle(t.chara_id)}" aria-hidden="true">${esc(name.charAt(0))}</span>`;
  const hasRank = rank !== undefined && rank !== null;
  return `<button type="button" class="obtain-uma-icon" ${idAttribute}="${esc(t.id)}" title="${esc(name)}${hasRank ? ` · R${rank}` : ""}" aria-label="${esc(name)}"><span class="obtain-uma-art">${art}</span>${hasRank ? `<span class="obtain-uma-rank">R${rank}</span>` : ""}</button>`;
}

function supportTile(card) {
  const type = supportType(card);
  return `<button class="support-tile" type="button" data-support-id="${esc(card.id)}" title="${esc(card.name)} · ${esc(card.rarity_label)} · ${esc(type)}" aria-label="${esc(card.name)}，${esc(card.rarity_label)}，${esc(type)}">
    <img class="support-portrait" src="assets/support/${esc(card.id)}.png" width="150" height="200" alt="" loading="lazy">
    ${rarityIcon(card.rarity_label, "support-rarity-icon")}
    ${typeIcon(type, "support-type-icon")}
  </button>`;
}

function openSupportLegacy(card, grade = 0) {
  const te = card.training_effects;
  const totals = te.totals_by_break.find((x) => x.grade === grade);
  const standard = te.unique_effect?.standard || [];
  const special = te.unique_effect?.special_raw || [];
  const curveRows = te.regular_curves.map((c) => `<tr><td>${esc(c.label || `未定义效果 ${c.type}`)}</td>${c.values_by_level.filter((_, i) => [0, 4, 9, 14, 19, 24, 29, 34, 39, 44, 49].includes(i)).map((v) => `<td>${v}</td>`).join("")}</tr>`).join("");
  const headerCells = ["初期", "Lv5", "Lv10", "Lv15", "Lv20", "Lv25", "Lv30", "Lv35", "Lv40", "Lv45", "Lv50"].map((x) => `<th>${x}</th>`).join("");
  openModal(`
    <div class="modal-head ${card.rarity_label === "SSR" ? "gold" : ""}">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <h2>${esc(card.name)}</h2>
      <div class="modal-sub modal-card-icons">${rarityIcon(card.rarity_label)}${typeIcon(supportType(card))}<span>支援卡 #${esc(card.id)}</span></div>
    </div>
    <div class="modal-body">
      <div class="info-grid">
        <div class="info-cell"><div class="k">稀有度</div><div class="v">${rarityIcon(card.rarity_label, "inline-rarity-icon")}</div></div>
        <div class="info-cell"><div class="k">训练类型</div><div class="v">${typeIcon(supportType(card), "inline-type-icon")}</div></div>
        <div class="info-cell"><div class="k">支援角色</div><div class="v">${esc(card.chara_name || "—")}</div></div>
      </div>
      <h3>训练加成 · 按突破阶段计算</h3>
      <div class="tabs" role="tablist" aria-label="突破阶段">
        ${[0, 1, 2, 3, 4].map((g) => `<button type="button" role="tab" aria-selected="${g === grade}" class="break-tab ${g === grade ? "active" : ""}" data-break="${g}">${g} 破${g === 4 ? " · 满破" : ""}</button>`).join("")}
      </div>
      <div class="break-meta">${grade} 破时支援卡等级为 <strong>Lv.${totals.card_level}</strong>。数值按 Wiki 的插值规则计算并向下取整；固有加成在达到解锁等级后计入。</div>
      <div class="totals-grid">${totals.effects.length ? totals.effects.map((e) => `<div class="total-tile"><span>${esc(e.label || `效果 ${e.type}`)}</span><b>${fmt(e.value)}</b></div>`).join("") : `<div class="notice">该阶段没有常规加成。</div>`}</div>
      <details class="curves"><summary>展开常规效果曲线（Lv1–50 的 11 个节点）</summary><div class="table-scroll" style="margin-top:8px"><table class="data-table"><thead><tr><th>效果</th>${headerCells}</tr></thead><tbody>${curveRows}</tbody></table></div></details>
      <h3>固有加成（唯一效果）</h3>
      ${te.unique_effect ? `
        <div class="break-meta">解锁等级：Lv.${te.unique_effect.unlock_level}</div>
        ${standard.length ? `<div class="totals-grid">${standard.map((e) => `<div class="total-tile"><span>${esc(e.label)}</span><b>+${fmt(e.value)}</b></div>`).join("")}</div>` : ""}
        ${special.length ? `<div class="notice warn"><strong>特殊固有加成（原始编码）：</strong>${special.map((e) => `类型 ${e.type} · 数值 ${e.value}`).join("；")}。其类型代码 ≥ 100，含义尚未解码，因此没有计入上方的常规加成合计。</div>` : ""}
      ` : `<div class="notice">这张 R 卡没有固有加成记录。</div>`}
      <h3>事件技能与训练技能</h3>
      ${card.granted_skills.length ? `
        ${card.event_skills.length ? `<div class="skill-subhead">事件技能 <span>${card.event_skills.length}</span></div><div class="tag-list">${card.event_skills.map((s) => `<button type="button" class="tag link-tag ${s.in_sc_skill_table ? "" : "missing"}" ${s.in_sc_skill_table ? `data-open-skill="${esc(s.skill_id)}"` : 'disabled'} title="${s.in_sc_skill_table ? "点击查看技能详情与获取途径" : "当前 SC 技能定义表未收录此 ID"}">${esc(s.name || s.name_jp || s.skill_id)}${s.name_jp && s.in_sc_skill_table ? ` <span class="rank">${esc(s.name_jp)}</span>` : ""} <span class="rank">#${esc(s.skill_id)}${s.in_sc_skill_table ? " ↗" : " · 不在 SC 技能表"}</span></button>`).join("")}</div>` : ""}
        ${card.training_skills.length ? `<div class="skill-subhead">训练技能（所持技能） <span>${card.training_skills.length}</span></div><div class="tag-list">${card.training_skills.map((s) => `<button type="button" class="tag link-tag ${s.in_sc_skill_table ? "" : "missing"}" ${s.in_sc_skill_table ? `data-open-skill="${esc(s.skill_id)}"` : 'disabled'} title="点击查看技能详情与获取途径">${esc(s.name || s.name_jp || s.skill_id)}${s.name_jp ? ` <span class="rank">${esc(s.name_jp)}</span>` : ""} <span class="rank">#${esc(s.skill_id)} ↗</span></button>`).join("")}</div>` : ""}
        <div class="notice info" style="margin-top:14px"><strong>来源说明：</strong>清单取自该卡 Wiki 页面的语义属性「事件技能id」与「所持技能id」，并与页面实际展示的技能标签核对。这些是卡片可涉及的技能来源；是否触发、随机权重与最终 hint 等级取决于事件选项、训练与突破，不应理解为必定获得。</div>
      ` : `<div class="notice info"><strong>来源未列出技能：</strong>该卡的 Wiki 支援卡页面明确列出“无事件技能、无训练技能”（或对应属性为空）。这是来源记录本身为空；原始 <code>skill_set_id</code>（${esc(card.skill_set_id_raw)}）仍未解析。</div>`}
    </div>`);
  modalRoot.querySelectorAll("[data-break]").forEach((btn) => btn.addEventListener("click", () => openSupport(card, Number(btn.dataset.break))));
  modalRoot.querySelectorAll("[data-open-skill]").forEach((btn) => btn.addEventListener("click", () => openSkill(btn.dataset.openSkill)));
}

async function openSupport(card) {
  const skills = await load("skills.json");
  const byId = new Map(skills.map((s) => [s.id, s]));
  const skillChip = (entry) => {
    const s = byId.get(entry.skill_id);
    if (s) return `<button type="button" class="tag link-tag uma-skill-btn rarity-skin-${skillRaritySkin(s)}" data-open-skill="${esc(s.id)}" title="查看 ${esc(s.name)}"><img src="assets/skills/${esc(s.icon_id)}.png" width="22" height="22" alt="" loading="lazy"><span>${esc(s.name)}</span><span class="arrow">↗</span></button>`;
    const skin = entry.rarity_class || "white", icon = entry.icon_id ? `assets/skills/${esc(entry.icon_id)}.png` : "";
    return `<span class="tag uma-skill-btn rarity-skin-${esc(skin)}" title="当前技能详情表未收录"><img src="${icon}" width="22" height="22" alt="" loading="lazy" onerror="this.style.display='none'"><span>${esc(entry.name || "未知技能")}</span></span>`;
  };
  const skillCell = (list) => list.length ? `<div class="tag-list support-skill-list">${list.map(skillChip).join("")}</div>` : `<span class="muted-dash">—</span>`;
  const rows = [
    ["稀有度", rarityIcon(card.rarity_label, "inline-rarity-icon")],
    ["训练类型", typeIcon(supportType(card), "inline-type-icon")],
    ["事件技能", skillCell(card.event_skills)],
    ["训练技能", skillCell(card.training_skills)],
  ];
  openModal(`
    <div class="modal-head ${card.rarity_label === "SSR" ? "gold" : ""}">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <div class="modal-title-with-icon"><img class="modal-support-icon" src="assets/support/${esc(card.id)}.png" width="46" height="61" alt=""><h2>${esc(card.name)}</h2></div>
    </div>
    <div class="modal-body support-detail-body">
      <table class="skill-info-table support-info-table"><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</tbody></table>
    </div>`);
  modalRoot.querySelectorAll("[data-open-skill]").forEach((btn) => btn.addEventListener("click", () => openSkill(btn.dataset.openSkill)));
}

async function renderSupports() {
  const [cards, manifest] = await Promise.all([load("support_cards.json"), load("manifest.json")]);
  const st = ui.supports;
  const rarities = ["SSR", "SR", "R"];
  const typeCounts = {};
  for (const c of cards) { const t = supportType(c); typeCounts[t] = (typeCounts[t] || 0) + 1; }
  const types = TYPE_ORDER.filter((t) => typeCounts[t]);
  const sortedCards = sortCardsForPlanner(cards);
  view.innerHTML = `
    ${pageHead("支援卡搜索", "", `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="support-browser" aria-label="支援卡搜索与筛选">
      <label class="search-wrap support-search">${searchIcon()}<span class="sr-only">搜索支援卡</span><input id="support-q" class="search-input" type="search" placeholder="搜索卡名、角色名或 ID（繁/简均可）…" autocomplete="off" value="${esc(st.q)}"></label>
      <div class="filter-row" role="group" aria-label="按稀有度筛选">
        <button type="button" class="filter-btn ${st.rarity === "all" ? "active" : ""}" data-support-rarity="all">全部</button>
        ${rarities.map((r) => `<button type="button" class="filter-btn rarity-icon-btn ${st.rarity === r ? "active" : ""}" data-support-rarity="${r}" aria-label="${r} 稀有度 · ${cards.filter((c) => c.rarity_label === r).length} 张" title="${r} · ${cards.filter((c) => c.rarity_label === r).length} 张">${rarityIcon(r, "filter-rarity-icon")}</button>`).join("")}
      </div>
      <div class="type-filter-row" role="group" aria-label="按支援卡类型筛选">
        <button type="button" class="type-filter type-filter-all ${st.type === "all" ? "active" : ""}" data-support-type="all" title="全部类型">全</button>
        ${types.map((t) => `<button type="button" class="type-filter ${st.type === t ? "active" : ""}" data-support-type="${esc(t)}" aria-label="${esc(t)}" aria-pressed="${st.type === t}" title="${esc(t)} · ${typeCounts[t]} 张">${typeIcon(t, "filter-type-icon")}</button>`).join("")}
      </div>
    </section>
    <div id="supports-results"></div>`;

  function draw() {
    const q = foldSearch(st.q);
    const filtered = sortedCards.filter((c) => {
      if (st.rarity !== "all" && c.rarity_label !== st.rarity) return false;
      if (st.type !== "all" && supportType(c) !== st.type) return false;
      if (!q) return true;
      return foldSearch(c.name).includes(q) || foldSearch(c.chara_name || "").includes(q) || c.id.includes(q);
    });
    document.querySelectorAll("[data-support-rarity]").forEach((b) => { const active = b.dataset.supportRarity === st.rarity; b.classList.toggle("active", active); b.setAttribute("aria-pressed", active); });
    document.querySelectorAll("[data-support-type]").forEach((b) => { const active = b.dataset.supportType === st.type; b.classList.toggle("active", active); b.setAttribute("aria-pressed", active); });
    document.getElementById("supports-results").innerHTML = `
      <div class="summary-row"><span>显示 <strong>${filtered.length}</strong> / ${cards.length} 张支援卡</span><button class="clear-btn" type="button" data-clear-supports>清除筛选</button></div>
      <div class="support-portrait-grid">${filtered.length ? filtered.map(supportTile).join("") : emptyState("没有符合条件的支援卡。试试搜索其他角色名，或取消筛选。")}</div>`;
  }
  document.getElementById("support-q").addEventListener("input", (e) => { st.q = e.target.value; draw(); });
  document.querySelector(".support-browser").addEventListener("click", (e) => {
    const r = e.target.closest("[data-support-rarity]");
    if (r) { st.rarity = r.dataset.supportRarity; draw(); return; }
    const t = e.target.closest("[data-support-type]");
    if (t) { st.type = t.dataset.supportType; draw(); }
  });
  document.getElementById("supports-results").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-supports]")) {
      Object.assign(st, { q: "", rarity: "SSR", type: "all" });
      document.getElementById("support-q").value = "";
      draw(); return;
    }
    const card = e.target.closest("[data-support-id]");
    if (card) { const data = cards.find((x) => x.id === card.dataset.supportId); if (data) openSupport(data, 0); }
  });
  draw();
}

/* -------------------------------------------------------------- trainees */

const GROWTH_LABELS = { speed: "速度", stamina: "耐力", pow: "力量", guts: "毅力", wiz: "智力" };
const STAT_LABELS = { speed: "速度", stamina: "耐力", pow: "力量", guts: "毅力", wiz: "智力" };

function traineeArtStyle(charaId) {
  const hue = (Number(charaId) * 47 + 148) % 360;
  return `background:linear-gradient(140deg,hsl(${hue} 38% 36%),hsl(${hue} 45% 24%));`;
}

function traineeTile(t) {
  const chara = t.chara_name || `未本地化角色 #${t.chara_id}`;
  const costume = t.costume_name || null;
  const hasImg = umaImageIds.has(t.id);
  const fallback = `<span class="uma-fallback" style="${traineeArtStyle(t.chara_id)}" aria-hidden="true">${esc(chara.charAt(0))}</span>`;
  return `<button class="uma-tile ${hasImg ? "" : "no-image"}" type="button" data-trainee-id="${esc(t.id)}" title="${esc(t.display_name || `${chara} #${t.id}`)} · 初始★${t.default_rarity}">
    <span class="uma-thumb-wrap">${hasImg ? `<img class="uma-thumb" src="assets/uma/${esc(t.id)}.png" width="100" height="109" alt="" loading="lazy">` : fallback}</span>
    <span class="uma-caption">${costume ? `<span class="uma-costume">${esc(costume)}</span>` : ""}<span class="uma-chara">${esc(chara)}</span></span>
  </button>`;
}

function openTraineeLegacy(t, characters) {
  const c = characters.find((x) => x.chara_id === t.chara_id) || {};
  const title = t.display_name || `未本地化记录 #${t.id}`;
  const growth = Object.entries(t.growth).filter(([, v]) => v).map(([k, v]) => `<span class="growth-pill">${GROWTH_LABELS[k]} ${v > 0 ? "+" : ""}${v}%</span>`).join("") || `<span class="growth-pill">无成长率加成</span>`;
  const learnable = t.learnable_skills.length ? t.learnable_skills.map((s) => s.name !== null ? `<button type="button" class="tag link-tag" data-trainee-skill="${esc(s.skill_id)}" title="查看技能详情">${esc(s.name)}<span class="rank">rank ${s.need_rank} ↗</span></button>` : `<span class="tag missing">未本地化技能 #${esc(s.skill_id)}<span class="rank">rank ${s.need_rank}</span></span>`).join("") : `<span class="notice">该记录没有可学习的 available_skill_set。</span>`;
  const variants = t.rarity_variants.map((v) => `<tr><td>${v.rarity}★</td>${["speed", "stamina", "pow", "guts", "wiz"].map((k) => `<td>${v.base_stats[k]}</td>`).join("")}<td>${v.skill_set_skill_name ? `<button type="button" class="inline-link" data-trainee-skill="${esc(v.skill_set_skill_id)}">${esc(v.skill_set_skill_name)} ↗</button>` : v.skill_set_skill_id ? `<span title="技能 ${esc(v.skill_set_skill_id)} 暂无中文名">#${esc(v.skill_set_skill_id)}（未本地化）</span>` : "—"}</td></tr>`).join("");
  openModal(`
    <div class="modal-head">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <h2>${esc(title)}</h2>
      <div class="modal-sub">育成角色 #${esc(t.id)} · 角色 #${esc(t.chara_id)} · ${t.has_cn_costume_name ? "已收录中文服装名" : "中文服装名缺失"}</div>
    </div>
    <div class="modal-body">
      <h3>角色档案</h3>
      <div class="info-grid">
        <div class="info-cell"><div class="k">角色名</div><div class="v">${esc(t.chara_name || "未本地化")}</div></div>
        <div class="info-cell"><div class="k">服装名</div><div class="v">${esc(t.costume_name || "未收录")}</div></div>
        <div class="info-cell"><div class="k">CV</div><div class="v">${esc(c.va || "—")}</div></div>
        <div class="info-cell"><div class="k">生日</div><div class="v">${esc(c.birthday || "—")}</div></div>
        <div class="info-cell"><div class="k">身高</div><div class="v">${esc(c.height || "—")}</div></div>
        <div class="info-cell"><div class="k">初始稀有度 / 脚质代码</div><div class="v">★${t.default_rarity} · ${t.running_style}</div></div>
      </div>
      ${c.tagline ? `<h3>一句话简介</h3><div class="desc-box">${richText(c.tagline)}</div>` : ""}
      ${c.intro ? `<h3>角色介绍</h3><div class="desc-box">${richText(c.intro)}</div>` : ""}
      <h3>成长率加成</h3>
      <div class="growth-row">${growth}</div>
      <h3>可学习技能 · available_skill_set ${esc(t.available_skill_set_id)}</h3>
      <div class="tag-list">${learnable}</div>
      <p class="break-meta">rank 为原始 need_rank 字段。显示“未本地化”表示该技能 ID 在当前简体中文技能定义中没有对应条目，并不代表它不存在。</p>
      <h3>各稀有度基础属性</h3>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>稀有度</th>${["速度", "耐力", "力量", "毅力", "智力"].map((x) => `<th>${x}</th>`).join("")}<th>技能组引用</th></tr></thead><tbody>${variants}</tbody></table></div>
      <div class="notice info">每个稀有度版本的技能组只有一条技能引用；上表最后一列按原样展示并尽力关联简体中文技能名。</div>
    </div>`);
  modalRoot.querySelectorAll("[data-trainee-skill]").forEach((btn) => btn.addEventListener("click", () => openSkill(btn.dataset.traineeSkill)));
}

async function openTrainee(t, characters) {
  const [skills, relations] = await Promise.all([load("skills.json"), load("relations.json")]);
  const byId = new Map(skills.map((s) => [s.id, s]));
  const ownIds = [...new Set(t.rarity_variants.map((v) => v.skill_set_skill_id).filter((sid) => sid && byId.has(sid)))];
  const own = ownIds.map((sid) => byId.get(sid));
  const ownSet = new Set(ownIds);
  const inherited = skills.filter((s) => s.rarity === 1 && s.category === 5 && s.unique_skill_id && ownSet.has(s.unique_skill_id));
  const skillButton = (s, extraClass = "") => `<button type="button" class="tag link-tag uma-skill-btn rarity-skin-${skillRaritySkin(s)} ${extraClass}" data-trainee-skill="${esc(s.id)}" title="查看 ${esc(s.name)}"><img src="assets/skills/${esc(s.icon_id)}.png" width="22" height="22" alt=""><span>${esc(s.name)}</span><span class="arrow">↗</span></button>`;
  const rawLearnable = t.learnable_skills.map((entry) => {
    const s = byId.get(entry.skill_id);
    if (s) return `<button type="button" class="tag link-tag uma-skill-btn rarity-skin-${skillRaritySkin(s)}" data-trainee-skill="${esc(s.id)}" title="查看 ${esc(s.name)}"><img src="assets/skills/${esc(s.icon_id)}.png" width="22" height="22" alt=""><span>${esc(s.name)}</span><span class="arrow">↗</span></button>`;
    return `<span class="tag missing uma-skill-btn rarity-skin-${esc(entry.rarity_class || "white")}" title="此 ID 不在当前简体中文技能详情表中"><img src="assets/skills/${esc(entry.icon_id || "")}.png" width="22" height="22" alt="" onerror="this.style.display='none'"><span>${esc(entry.name || `技能 #${entry.skill_id}`)}</span></span>`;
  }).join("");
  const evolvedButtons = (t.evolution_skills || []).map((ev) => {
    const s = byId.get(ev.skill_id);
    return s ? skillButton(s) : `<span class="tag uma-skill-btn rarity-skin-evolved"><span>${esc(ev.name || ev.skill_id)}</span></span>`;
  }).join("");
  openModal(`
    <div class="modal-head">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <h2>${esc(t.chara_name || `赛马娘 #${t.chara_id}`)}</h2>
    </div>
    <div class="modal-body uma-detail-body">
      <h3>可学习技能</h3>
      ${own.length ? `<div class="uma-skill-highlight own"><div class="uma-skill-label"><span class="uma-badge own">固有</span><small>此赛马娘专属</small></div><div class="tag-list">${own.map((s) => skillButton(s, "own")).join("")}</div></div>` : ""}
      ${inherited.length ? `<div class="uma-skill-highlight inherited"><div class="uma-skill-label"><span class="uma-badge inherited">继承固有</span><small>继承获得</small></div><div class="tag-list">${inherited.map((s) => skillButton(s, "inherited")).join("")}</div></div>` : ""}
      <div class="uma-learnable-list"><div class="uma-skill-label"><span class="uma-badge learn">技能点可学习</span></div><div class="tag-list">${rawLearnable || `<span class="notice">没有记录</span>`}</div></div>
      ${evolvedButtons ? `<div class="uma-skill-highlight evolved-row"><div class="uma-skill-label"><span class="uma-badge evolved">进化技能</span></div><div class="tag-list">${evolvedButtons}</div></div>` : ""}
    </div>`);
  modalRoot.querySelectorAll("[data-trainee-skill]").forEach((btn) => btn.addEventListener("click", () => openSkill(btn.dataset.traineeSkill)));
}

async function renderTrainees() {
  const [trainees, characters, manifest, assetInfo] = await Promise.all([load("trainees.json"), load("characters.json"), load("manifest.json"), fetch(new URL("assets/uma_manifest.json", import.meta.url)).then((r) => r.ok ? r.json() : { images: {} }).catch(() => ({ images: {} }))]);
  indexUmaPortraits(trainees, assetInfo);
  const st = ui.trainees;
  const styles = [...new Set(trainees.filter((t) => !st.localizedOnly || t.has_cn_costume_name).map((t) => t.running_style))].sort((a, b) => a - b);
  view.innerHTML = `
    ${pageHead("赛马娘图鉴", "", `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="toolbar" aria-label="赛马娘筛选">
      <div class="toolbar-row">
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索赛马娘</span><input id="trainee-q" class="search-input" type="search" placeholder="搜索角色名、服装名或 ID（繁/简均可）…" autocomplete="off" value="${esc(st.q)}"></label>
        <select id="trainee-style" class="select" aria-label="按脚质代码筛选"><option value="all">全部脚质代码</option>${styles.map((r) => `<option value="${r}" ${st.style === String(r) ? "selected" : ""}>脚质代码 ${r}</option>`).join("")}</select>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#53606e;white-space:nowrap"><input id="trainee-localized" type="checkbox" ${st.localizedOnly ? "checked" : ""}>仅显示有中文服装名</label>
      </div>
    </section>
    <div id="trainees-results"></div>`;

  function draw() {
    const q = foldSearch(st.q);
    const filtered = trainees.filter((t) => {
      if (st.localizedOnly && !t.has_cn_costume_name) return false;
      if (st.style !== "all" && String(t.running_style) !== st.style) return false;
      if (!q) return true;
      return foldSearch(t.chara_name || "").includes(q) || foldSearch(t.costume_name || "").includes(q) || t.id.includes(q) || (t.chara_id || "").includes(q);
    });
    document.getElementById("trainees-results").innerHTML = `
      <div class="summary-row"><span>显示 <strong>${filtered.length}</strong> / ${trainees.length} 条育成角色记录</span><button class="clear-btn" type="button" data-clear-trainees>清除筛选</button></div>
      <div class="uma-grid">${filtered.length ? filtered.map(traineeTile).join("") : emptyState("也可以取消“仅显示有中文服装名”，查看尚未本地化的原始记录。")}</div>`;
  }
  const reset = () => { st.page = 0; draw(); };
  document.getElementById("trainee-q").addEventListener("input", (e) => { st.q = e.target.value; reset(); });
  document.getElementById("trainee-style").addEventListener("change", (e) => { st.style = e.target.value; reset(); });
  document.getElementById("trainee-localized").addEventListener("change", (e) => { st.localizedOnly = e.target.checked; reset(); });
  document.getElementById("trainees-results").addEventListener("click", (e) => {
    const page = e.target.closest("[data-page]");
    if (page && !page.disabled) { st.page = Number(page.dataset.page); draw(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (e.target.closest("[data-clear-trainees]")) {
      Object.assign(st, { q: "", style: "all", page: 0 });
      document.getElementById("trainee-q").value = "";
      document.getElementById("trainee-style").value = "all";
      draw(); return;
    }
    const card = e.target.closest("[data-trainee-id]");
    if (card) { const t = trainees.find((x) => x.id === card.dataset.traineeId); if (t) openTrainee(t, characters); }
  });
  draw();
}

/* ---------------------------------------------------------------- events */

const OWNER_LABELS = { common: "通用", character_common: "角色通用", trainee_specific: "服装特有", support_card_specific: "支援卡特有", support_character_common: "支援角色通用" };

function eventOwnersShort(e) {
  const seen = new Set();
  const labels = [];
  for (const o of e.owners) {
    let label = OWNER_LABELS[o.owner_type] || o.owner_type;
    if (o.owner_type === "support_card_specific") label += ` #${o.support_card_id}`;
    if (!seen.has(label)) { seen.add(label); labels.push(label); }
  }
  if (labels.length > 2) return `${labels.slice(0, 2).join(" / ")} +${labels.length - 2}`;
  return labels.join(" / ");
}

function openEvent(e) {
  const fact = eventFactsById.get(e.story_id);
  const rows = e.owners.map((o) => `<tr><td>${esc(OWNER_LABELS[o.owner_type] || o.owner_type)}</td><td>${esc(o.card_id || "—")}</td><td>${esc(o.card_chara_id || "—")}</td><td>${esc(o.support_card_id || "—")}</td><td>${esc(o.support_chara_id || "—")}</td></tr>`).join("");
  const related = fact?.related_skills || [];
  const options = fact?.options || [];
  const factsHtml = fact ? `
      ${fact.name_jp ? `<h3>社区事实库记录</h3><div class="info-grid"><div class="info-cell"><div class="k">原页面事件名</div><div class="v">${esc(fact.name_jp)}</div></div><div class="info-cell"><div class="k">事实库所属标签（原始）</div><div class="v">${esc(fact.owner_labels_raw.join(" / "))}</div></div></div>` : ""}
      <h3>关联技能</h3>
      ${related.length ? `<div class="tag-list">${related.map((s) => `<span class="tag ${s.skill_id ? "" : "missing"}">${esc(s.name_cn || s.name_jp)}${s.skill_id ? ` <span class="rank">#${esc(s.skill_id)}${s.in_sc_skill_table ? "" : " · 不在 SC 技能表"}</span>` : ` <span class="rank">日文名未能映射 ID</span>`}</span>`).join("")}</div>` : `<div class="notice">该事实记录没有列出关联技能。</div>`}
      <h3>选项效果片段</h3>
      ${options.length ? `<div class="effect-list">${options.map((o) => `<div class="effect-item"><div class="effect-title"><span>选项 ${o.option}</span></div>${o.effects.map((x) => `<div class="effect-fragment">${richText(x)}</div>`).join("")}</div>`).join("")}</div><div class="notice warn">以上是社区维护的效果文本片段，保留原文。部分效果带条件分支、概率或随机描述，不能直接当作确定收益；文本中的技能译名也可能与简体中文客户端用语不同。</div>` : `<div class="notice">该事实记录没有选项效果文本。</div>`}
      ${fact.page_url ? `<p class="break-meta">来源：<a href="${esc(fact.page_url)}" target="_blank" rel="noopener noreferrer">${esc(fact.page_title)} · BWIKI 事件页</a></p>` : ""}
  ` : "";
  openModal(`
    <div class="modal-head plain"><button class="modal-close" data-close type="button" aria-label="关闭">×</button><h2>${e.name ? esc(e.name) : "（暂无中文名）"}</h2><div class="modal-sub">事件 story_id #${esc(e.story_id)}</div></div>
    <div class="modal-body">
      <div class="info-grid">
        <div class="info-cell"><div class="k">story_id</div><div class="v">${esc(e.story_id)}</div></div>
        <div class="info-cell"><div class="k">short_story_ids</div><div class="v">${esc(e.short_story_ids.join(", ") || "—")}</div></div>
        <div class="info-cell"><div class="k">归属组合数</div><div class="v">${e.owners.length}</div></div>
      </div>
      <h3>可用名称</h3><div class="desc-box">${e.name ? esc(e.name) : "当前简体中文事件文本表中没有与该事件或其短 ID 对应的名称。"}</div>
      <h3>归属关系（原始事件表）</h3>
      <div class="table-scroll"><table class="owner-table"><thead><tr><th>归属类型</th><th>card_id</th><th>角色</th><th>支援卡</th><th>支援角色</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3>选项与效果</h3>
      ${fact ? factsHtml : `<div class="notice"><strong>暂无社区事实记录。</strong>该事件存在于原始事件归属表中，但公开社区事实库没有对应条目。其选项、属性变化和技能 hint 仍为未知；原始事件模块本身只有 ID 与归属关系。</div>`}
    </div>`);
}

async function renderEvents() {
  const [manifest, events, facts] = await Promise.all([load("manifest.json"), load("events.json"), load("event_facts.json")]);
  eventFactsById = new Map(facts.map((f) => [f.event_id, f]));
  const factCount = facts.length;
  const st = ui.events;
  view.innerHTML = `
    ${pageHead("事件索引", `原始事件表的去重索引：${events.length} 个 story_id，保留多归属关系。其中部分事件已接入社区事实库的选项效果文本，覆盖仍不完整。`, `<span class="snapshot-pill">索引 ${events.length} · 事实 ${factCount}</span>`)}
    <div class="notice warn" style="margin-bottom:16px">带“事件事实”标记的条目可以查看选项效果片段与关联技能（来自 BWIKI 社区事实库，${facts.filter((f) => f.options.length).length} 条含选项文本）。没有标记的条目只有归属与名称；不要把“没有记录”理解为“没有效果”。</div>
    <section class="toolbar" aria-label="事件筛选">
      <div class="toolbar-row">
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索事件</span><input id="event-q" class="search-input" type="search" placeholder="搜索事件名、story_id 或支援卡 ID（繁/简均可）…" autocomplete="off" value="${esc(st.q)}"></label>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#53606e;white-space:nowrap"><input id="event-named" type="checkbox" ${st.namedOnly ? "checked" : ""}>只看有中文名的条目</label>
      </div>
    </section>
    <div id="events-results"></div>`;
  function draw() {
    const q = foldSearch(st.q);
    const filtered = events.filter((e) => {
      if (st.namedOnly && !e.name) return false;
      if (!q) return true;
      if (e.story_id.includes(q) || foldSearch(e.name || "").includes(q)) return true;
      if (q.startsWith("support:") || q.startsWith("支援卡:")) {
        const target = q.replace(/^support:|^支援卡:/, "").trim();
        return e.owners.some((o) => o.support_card_id && o.support_card_id.includes(target));
      }
      return e.owners.some((o) => (o.support_card_id || "").includes(q) && /^\d+$/.test(q));
    });
    const { totalPages, current, rows } = pageSlice(filtered, st.page, PAGE_EVENTS);
    st.page = current;
    document.getElementById("events-results").innerHTML = `
      <div class="summary-row"><span>找到 <strong>${filtered.length}</strong> / ${events.length} 个事件 · 第 ${current + 1} / ${totalPages} 页</span><button class="clear-btn" type="button" data-clear-events>清除筛选</button></div>
      <div class="event-list">${rows.length ? rows.map((e) => { const f = eventFactsById.get(e.story_id); return `<button type="button" class="event-row" data-event-id="${esc(e.story_id)}"><span class="event-id">#${esc(e.story_id)}</span><span class="event-name ${e.name ? "" : "missing-name"}">${e.name ? esc(e.name) : "暂无中文名"}${f ? ` <span class="fact-mark">${f.options.length ? `事实 · ${f.options.length} 个选项` : "事实记录"}</span>` : ""}</span><span class="event-owner">${esc(eventOwnersShort(e))}</span></button>`; }).join("") : `<div class="empty-state"><strong>没有找到匹配事件</strong>可以搜索 story_id、中文事件名，或直接输入支援卡 ID 查找其特有事件。</div>`}</div>
      ${pager(current, totalPages)}`;
  }
  const reset = () => { st.page = 0; draw(); };
  document.getElementById("event-q").addEventListener("input", (e) => { st.q = e.target.value; reset(); });
  document.getElementById("event-named").addEventListener("change", (e) => { st.namedOnly = e.target.checked; reset(); });
  document.getElementById("events-results").addEventListener("click", (e) => {
    const page = e.target.closest("[data-page]");
    if (page && !page.disabled) { st.page = Number(page.dataset.page); draw(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (e.target.closest("[data-clear-events]")) {
      Object.assign(st, { q: "", page: 0 });
      document.getElementById("event-q").value = "";
      draw(); return;
    }
    const row = e.target.closest("[data-event-id]");
    if (row) { const ev = events.find((x) => x.story_id === row.dataset.eventId); if (ev) openEvent(ev); }
  });
  draw();
}

/* ------------------------------------------------------------- recommend */

/**
 * Initial rules-based recommender: equal-weight coverage of explicitly chosen
 * target skills using verified card event/training-skill lists.
 * It makes no claim about training stat value or real-world pull rates.
 */
async function renderRecommendLegacy() {
  const [cards, skills] = await Promise.all([load("support_cards.json"), load("skills.json")]);
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const st = ui.recommend;
  st.selected = st.selected.filter((sid) => skillById.has(sid));

  // skill_id -> sets of card IDs that list it as an event / training skill
  const coverage = new Map();
  for (const s of skills) coverage.set(s.id, { eventCards: new Set(), trainingCards: new Set() });
  for (const card of cards) {
    for (const s of card.event_skills) coverage.get(s.skill_id)?.eventCards.add(card.id);
    for (const s of card.training_skills) coverage.get(s.skill_id)?.trainingCards.add(card.id);
  }
  const offered = (sid) => {
    const c = coverage.get(sid);
    if (!c) return { event: 0, training: 0, either: 0 };
    const either = new Set([...c.eventCards, ...c.trainingCards]);
    return { event: c.eventCards.size, training: c.trainingCards.size, either: either.size };
  };

  view.innerHTML = `
    ${pageHead("配卡推荐 · 技能覆盖", "选择你想让支援卡提供的技能，按“事件技能 / 训练技能”的命中覆盖给出候选卡。这是透明的初版规则模型，不是最优解或节奏榜。", `<span class="snapshot-pill">初版 · 等权覆盖</span>`)}
    <section class="toolbar" aria-label="选择目标技能">
      <div class="toolbar-row" style="align-items:flex-start">
        <div class="rec-picker">
          <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索要支援卡提供的技能</span><input id="rec-q" class="search-input" type="search" placeholder="搜索技能名或 ID，例如：速度之星、不遗余力、777…" autocomplete="off" value="${esc(st.q)}"></label>
          <div class="rec-suggestions" id="rec-suggestions" aria-label="可选技能"></div>
        </div>
      </div>
      <div class="rec-selected" id="rec-selected" aria-live="polite"></div>
      <div class="rec-options">
        <label><input id="rec-require-all" type="checkbox" ${st.requireAll ? "checked" : ""}>只显示覆盖全部所选技能的支援卡</label>
        <button class="clear-btn" type="button" id="rec-clear">清空已选技能</button>
      </div>
    </section>
    <section class="panel" style="margin-bottom:16px">
      <div class="rec-how">
        <div class="step"><b>① 选目标技能</b>从简体中文技能表选择你要的技能，可多选。每个目标技能同等重要。</div>
        <div class="step"><b>② 查卡的技能清单</b>支援卡页面的「事件技能」与「训练技能（所持技能）」都会参与匹配。同一张卡重复列出来源只算命中一次。</div>
        <div class="step"><b>③ 排序与解释</b>先比命中技能数；平手比命中事件技能数，再比稀有度。每张结果卡都列出命中的技能及来源，点击可看完整效果。</div>
      </div>
    </section>
    <div id="rec-results" aria-live="polite"></div>`;

  const suggestionsEl = document.getElementById("rec-suggestions");
  const selectedEl = document.getElementById("rec-selected");
  const input = document.getElementById("rec-q");

  function drawSuggestions() {
    const q = st.q.trim().toLowerCase();
    let list;
    if (q) {
      list = skills.filter((s) => s.name.toLowerCase().includes(q) || s.id.includes(q));
      list.sort((a, b) => offered(b.id).either - offered(a.id).either || a.name.localeCompare(b.name, "zh"));
      list = list.slice(0, 12);
    } else {
      list = skills.filter((s) => offered(s.id).either > 0).sort((a, b) => offered(b.id).either - offered(a.id).either || a.id.localeCompare(b.id)).slice(0, 10);
    }
    if (!q) suggestionsEl.innerHTML = `<div class="summary-row" style="margin:2px 2px 3px"><span>被支援卡列出最多的技能（点击添加）</span></div>` + list.map(suggestRow).join("");
    else suggestionsEl.innerHTML = list.length ? list.map(suggestRow).join("") : `<div class="summary-row" style="margin:3px"><span>技能表中没有匹配“${esc(st.q.trim())}”的技能</span></div>`;
    function suggestRow(s) {
      const cov = offered(s.id);
      const already = st.selected.includes(s.id);
      return `<button type="button" class="rec-suggest" data-add-skill="${esc(s.id)}" ${already ? "disabled style='opacity:.5;cursor:default'" : ""}><span class="nm">${esc(s.name)}<small>#${esc(s.id)}</small></span><span class="avail">${already ? "已选择" : cov.either ? `事件 ${cov.event} 张 · 训练 ${cov.training} 张` : "支援卡清单中未出现"}</span></button>`;
    }
  }

  function drawSelected() {
    if (!st.selected.length) {
      selectedEl.innerHTML = `<span class="rec-empty-selected">还没有选择目标技能。可以先从上方热门技能开始，或直接搜索。</span>`;
    } else {
      selectedEl.innerHTML = st.selected.map((sid) => {
        const s = skillById.get(sid);
        return `<span class="rec-chip">${esc(s.name)} <span class="jp">#${esc(sid)}</span><button type="button" data-remove-skill="${esc(sid)}" aria-label="移除 ${esc(s.name)}">×</button></span>`;
      }).join("");
    }
    drawResults();
  }

  function rankedResults() {
    if (!st.selected.length) return [];
    const wanted = st.selected;
    const rows = [];
    for (const card of cards) {
      const matches = [];
      let eventCoverage = 0;
      for (const sid of wanted) {
        const eventHit = card.event_skills.some((s) => s.skill_id === sid);
        const trainingHit = card.training_skills.some((s) => s.skill_id === sid);
        if (eventHit || trainingHit) {
          matches.push({ skill: skillById.get(sid), event: eventHit, training: trainingHit });
          if (eventHit) eventCoverage += 1;
        }
      }
      if (!matches.length) continue;
      if (st.requireAll && matches.length !== wanted.length) continue;
      rows.push({ card, matches, coverage: matches.length, eventCoverage });
    }
    const rarityRank = { SSR: 3, SR: 2, R: 1 };
    rows.sort((a, b) => b.coverage - a.coverage || b.eventCoverage - a.eventCoverage || (rarityRank[b.card.rarity_label] || 0) - (rarityRank[a.card.rarity_label] || 0) || a.card.id.localeCompare(b.card.id));
    return rows;
  }

  function drawResults() {
    const root = document.getElementById("rec-results");
    if (!st.selected.length) {
      root.innerHTML = `<div class="empty-state"><strong>选择目标技能后，这里会出现候选支援卡</strong>例如选「速度之星」「不遗余力」「777」，看看哪些卡同时列出这些技能，以及各自是事件技能还是训练技能。</div>`;
      return;
    }
    const wantedAvailable = st.selected.filter((sid) => offered(sid).either > 0);
    const noCoverage = st.selected.filter((sid) => offered(sid).either === 0);
    const rows = rankedResults();
    const top = rows.slice(0, 6);
    root.innerHTML = `
      <div class="rec-summary"><span class="big">${rows.length}</span><span class="txt">张支援卡${st.requireAll ? "覆盖全部" : "至少列出 1 个"}所选目标技能（共 ${cards.length} 张）${rows.length ? ` · 最高命中 ${rows[0].coverage} / ${st.selected.length}` : ""}</span></div>
      ${noCoverage.length ? `<div class="notice warn"><strong>没有卡片清单命中：</strong>${noCoverage.map((sid) => `${esc(skillById.get(sid).name)}（#${esc(sid)}）`).join("、")}。这些技能可能只能通过育成或其它途径获得，或不在当前支援卡事件/训练技能清单中。</div>` : ""}
      ${rows.length ? `
        <section class="rec-top">
          <h2>候选组合 · 前 6 张</h2>
          <div class="rec-candidates">${top.map((r, i) => `<button type="button" class="rec-candidate" data-open-card="${esc(r.card.id)}"><div class="rank-no">#${i + 1} PICK</div><div class="c-name">${esc(r.card.name)}</div><div class="c-meta">${esc(r.card.rarity_label)} · ${esc(supportType(r.card))}</div><span class="c-hit">命中 ${r.coverage}/${st.selected.length}</span></button>`).join("")}</div>
          <div class="legend">这是按命中数排出的前 6 张候选，不是经过全局最优化的完整卡组；没有考虑卡牌之间的替代、训练属性收益、突破成本或友人位限制。</div>
        </section>
        <h2 class="rec-list-title">全部匹配支援卡 · 共 ${rows.length} 张</h2>
        <div class="rec-list">${rows.map((r, i) => `<article class="rec-row">
          <div class="r-rank">${String(i + 1).padStart(2, "0")}</div>
          <div class="r-body">
            <div class="r-head"><div><button type="button" class="r-name" data-open-card="${esc(r.card.id)}">${esc(r.card.name)}</button><div class="r-meta">#${esc(r.card.id)} · ${esc(r.card.rarity_label)} · ${esc(supportType(r.card))} · ${esc(r.card.chara_name || "支援角色")}</div></div><span class="r-score">命中 ${r.coverage} / ${st.selected.length}${r.eventCoverage ? ` · 事件 ${r.eventCoverage}` : ""}</span></div>
            <div class="r-tags">${r.matches.map((m) => `<span class="tag">${esc(m.skill.name)}${m.event ? `<span class="src-event">事件</span>` : ""}${m.training ? `<span class="src-training">训练</span>` : ""}</span>`).join("")}</div>
          </div>
        </article>`).join("")}</div>
      ` : `<div class="empty-state"><strong>${st.requireAll ? "没有卡同时覆盖全部所选技能" : "没有支援卡命中这些技能"}</strong>${st.requireAll ? "取消“只显示覆盖全部所选技能”，可以看到部分覆盖的候选。" : "试试移除命中为空的技能，或换一个目标。"}</div>`}
      <div class="notice warn rec-warning"><strong>模型边界：</strong>本页只计算“所选目标技能是否出现在支援卡的事件技能 / 训练技能清单中”。每个目标等权计 1 分；平手依次按事件技能命中数、稀有度（SSR &gt; SR &gt; R）排序。它不评估一张卡的整体训练强度、技能的实际收益、触发概率、上限突破或持有情况，因此是候选筛选器，而不是“最强配卡”结论。</div>`;
    root.querySelectorAll("[data-open-card]").forEach((btn) => btn.addEventListener("click", () => { const c = cardById.get(btn.dataset.openCard); if (c) openSupport(c, 0); }));
  }

  suggestionsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-add-skill]");
    if (!btn || btn.disabled) return;
    const sid = btn.dataset.addSkill;
    if (!st.selected.includes(sid)) st.selected.push(sid);
    st.q = ""; input.value = "";
    drawSuggestions(); drawSelected();
  });
  selectedEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-skill]");
    if (!btn) return;
    st.selected = st.selected.filter((sid) => sid !== btn.dataset.removeSkill);
    drawSuggestions(); drawSelected();
  });
  input.addEventListener("input", (e) => { st.q = e.target.value; drawSuggestions(); });
  document.getElementById("rec-require-all").addEventListener("change", (e) => { st.requireAll = e.target.checked; drawResults(); });
  document.getElementById("rec-clear").addEventListener("click", () => { st.selected = []; st.q = ""; input.value = ""; drawSuggestions(); drawSelected(); });
  drawSuggestions();
  drawSelected();
}

/* ------------------------------------------- tier-list deck recommender v2 */

const REC_TIERS = [
  { id: "T0", title: "T0", sub: "必须学会 · must-learn", tone: "t0" },
  { id: "T1", title: "T1", sub: "高优先级 · high priority", tone: "t1" },
  { id: "T2", title: "T2", sub: "不错 · decent", tone: "t2" },
];

function gearIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.1"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1.03H3v-4h.08A1.7 1.7 0 0 0 4.63 8.9a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.53h.08A1.7 1.7 0 0 0 10.1 3V3h4v.08a1.7 1.7 0 0 0 1.03 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06a1.7 1.7 0 0 0-.34 1.88v.08A1.7 1.7 0 0 0 21 10.1h.08v4H21a1.7 1.7 0 0 0-1.6 1.03Z"></path></svg>`;
}

async function renderRecommend() {
  const [cards, skills, trainees, characters, relations, umaInfo] = await Promise.all([
    load("support_cards.json"), load("skills.json"), load("trainees.json"), load("characters.json"), load("relations.json"),
    fetch(new URL("assets/uma_manifest.json", import.meta.url)).then((r) => r.ok ? r.json() : { images: {} }).catch(() => ({ images: {} })),
  ]);
  indexUmaPortraits(trainees, umaInfo);
  const st = ui.recommend;
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const traineeById = new Map(trainees.map((t) => [t.id, t]));
  const smartSkillLookup = buildSkillLookup(skills);
  // Drop stale IDs if data was refreshed, and keep a skill in only one tier.
  const seenTier = new Set();
  for (const tier of REC_TIERS) {
    st.tiers[tier.id] = st.tiers[tier.id].filter((sid) => { if (!skillById.has(sid) || seenTier.has(sid)) return false; seenTier.add(sid); return true; });
  }
  const uniqueDeckCards = (ids) => {
    const seenCharacters = new Set();
    return [...new Set(ids)].filter((cid) => {
      const card = cardById.get(cid); if (!card) return false;
      const key = card.chara_id || `id:${cid}`;
      if (seenCharacters.has(key)) return false;
      seenCharacters.add(key); return true;
    }).slice(0, 6);
  };
  st.deck = uniqueDeckCards(st.deck);
  st.breedingDeck = uniqueDeckCards(st.breedingDeck);
  st.done = [...new Set(st.done)].filter((sid) => skillById.has(sid));
  saveRecState();

  const skillCard = (c) => `<img src="assets/support/${esc(c.id)}.png" width="26" height="35" alt="" loading="lazy"><span>${esc(c.name)}</span>`;
  const skillToneClass = (sid) => `state-${st.done.includes(sid) ? "green" : deckCoverage.has(sid) ? "blue" : "red"}`;
  const statusLabel = { red: "未获得", blue: "配卡可覆盖", green: "已满足" };
let deckCoverage = new Set();
let dragSkillId = null;
const breedingRarities = new Set(["SSR", "SR", "R"]);
  function recomputeCoverage() {
    deckCoverage = new Set();
    for (const cid of st.deck) { const c = cardById.get(cid); if (c) for (const ref of c.granted_skills) deckCoverage.add(ref.skill_id); }
  }
  recomputeCoverage();

  view.innerHTML = `
    <section class="rec-toolbar" aria-label="规划工具与状态图例">
      <div class="rec-toolbar-tools"><button type="button" class="gear-btn" id="rec-settings-btn" aria-label="高级设置" title="高级设置">${gearIcon()}</button><span class="rec-weight-summary" id="rec-weight-summary"></span></div>
      <div class="state-legend rec-toolbar-legend"><span><i class="swatch red"></i>未获得</span><span><i class="swatch blue"></i>配卡可覆盖</span><span><i class="swatch green"></i>已满足</span></div>
    </section>
    <div class="rec-workspace">
      <section class="rec-section deck-plan" aria-label="战马配卡（可选）">
        <div class="rec-section-head"><div><span class="rec-step">1</span><h2>战马配卡</h2><span class="deck-optional-tag">可选</span><span class="deck-count" id="rec-deck-count"></span></div><div class="deck-actions"><button type="button" class="btn-primary btn-small" id="rec-deck-open">选择配卡</button><button type="button" class="clear-btn" id="rec-deck-clear">清空</button></div></div>
        <div id="rec-deck-slots" class="deck-slots"></div>
      </section>
      <section class="rec-section" aria-label="目標技能">
        <div class="rec-section-head"><div><span class="rec-step">2</span><h2>目標技能</h2><button type="button" class="btn-primary btn-small" id="rec-smart-open">智能識辨</button></div></div>
        <div id="rec-tiers" class="tier-table"></div>
      </section>
      <section class="rec-section breeding-plan" aria-label="種馬配卡">
        <div class="rec-section-head"><div><span class="rec-step">3</span><h2>種馬配卡</h2><span class="deck-count" id="rec-breeding-count"></span></div><div class="deck-actions"><button type="button" class="btn-primary btn-small" id="rec-breeding-open">选择配卡</button><button type="button" class="clear-btn" id="rec-breeding-clear">清空</button></div></div>
        <div id="rec-breeding-slots" class="deck-slots"></div>
        <div class="breeding-suggest-head"><div><strong>推荐卡片</strong><small>按加权可及性由高到低 · 金技能事件来源 ×2 · 绿色（已满足）技能不计入 · 点击加入或移除</small></div><span class="breeding-score-summary" id="breeding-score-summary"></span></div>
        <div class="breeding-filter-row" id="rec-breeding-filter" role="group" aria-label="推荐卡片稀有度筛选（可多选）"><span class="breeding-filter-label">稀有度</span>${["SSR", "SR", "R"].map((r) => `<button type="button" class="breed-rarity-btn active" data-breeding-rarity="${r}" aria-label="${r} 稀有度筛选" aria-pressed="true" title="切换 ${r} 筛查">${rarityIcon(r, "breed-filter-rarity")}</button>`).join("")}</div>
        <div class="breeding-exclude-row coverage-decay-row" role="group" aria-label="推荐卡片已覆盖技能降权"><label class="breeding-exclude-toggle"><input type="checkbox" id="rec-coverage-decay-toggle"${st.settings.coverageDecayEnabled ? " checked" : ""}> 已覆盖技能动态降权</label><label class="coverage-discount-control">折减强度<input type="number" id="rec-coverage-discount" min="0" max="100" step="5" value="${esc(st.settings.coverageDiscountPct)}" aria-label="已覆盖技能折减强度百分比"><span>%</span></label><span class="coverage-decay-help" id="rec-coverage-decay-help"></span></div>
        <div class="breeding-exclude-row exclusion-options-row" role="group" aria-label="推荐卡片排除选项"><span class="breeding-filter-label">排除</span><label class="breeding-exclude-toggle"><input type="checkbox" id="rec-exclude-blue"${st.settings.excludeMainCovered ? " checked" : ""}> 战马配卡已覆盖（蓝色）</label><label class="breeding-exclude-toggle"><input type="checkbox" id="rec-exclude-breeding"${st.settings.excludeBreedingCovered ? " checked" : ""}> 種馬配卡已覆盖</label></div>
        <div class="breeding-notice" id="rec-breeding-notice" role="status"></div>
        <div id="rec-breeding-suggestions" class="breeding-suggestions"></div>
      </section>
    </div>
    <div id="rec-popover" class="rec-popover" role="dialog" aria-label="技能获取途径" hidden></div>`;

  function drawWeights() {
    const w = st.settings.weights;
    document.getElementById("rec-weight-summary").textContent = `T0 ${w.T0} · T1 ${w.T1} · T2 ${w.T2} ｜ 事件 ${st.settings.eventChancePct}% · 每局 ${st.settings.hintsPerRun} 次启发`;
    drawBreedingSuggestions();
  }
  function drawDeck() {
    document.getElementById("rec-deck-count").textContent = `${st.deck.length} / 6`;
    document.getElementById("rec-deck-open").textContent = st.deck.length ? (st.deck.length === 6 ? "更换配卡" : "继续选择") : "选择配卡";
    document.getElementById("rec-deck-clear").style.visibility = st.deck.length ? "visible" : "hidden";
    const slots = [];
    for (let i = 0; i < 6; i++) {
      const c = cardById.get(st.deck[i]);
      if (c) slots.push(`<div class="deck-slot filled"><button type="button" class="deck-art" data-deck-open="${esc(c.id)}" title="${esc(c.name)} · ${esc(c.rarity_label)} · ${esc(supportType(c))}"><img class="deck-portrait" src="assets/support/${esc(c.id)}.png" width="72" height="96" alt="${esc(c.name)}" loading="lazy"><span class="deck-index">${i + 1}</span>${rarityIcon(c.rarity_label, "deck-rarity-icon")}${typeIcon(supportType(c), "deck-type-icon")}</button><div class="deck-name" title="${esc(c.name)}">${esc(c.name)}</div><button type="button" class="deck-remove" data-deck-remove="${esc(c.id)}" aria-label="移除 ${esc(c.name)}">×</button></div>`);
      else slots.push(`<button type="button" class="deck-slot empty" data-deck-add="1" title="选择配卡"><span>＋</span><small>${i + 1}</small></button>`);
    }
    document.getElementById("rec-deck-slots").innerHTML = slots.join("");
  }
  function drawBreedingDeck() {
    document.getElementById("rec-breeding-count").textContent = `${st.breedingDeck.length} / 6`;
    document.getElementById("rec-breeding-open").textContent = st.breedingDeck.length ? (st.breedingDeck.length === 6 ? "更换配卡" : "继续选择") : "选择配卡";
    document.getElementById("rec-breeding-clear").style.visibility = st.breedingDeck.length ? "visible" : "hidden";
    const slots = [];
    for (let i = 0; i < 6; i++) {
      const c = cardById.get(st.breedingDeck[i]);
      if (c) slots.push(`<div class="deck-slot filled"><button type="button" class="deck-art" data-breeding-open="${esc(c.id)}" title="${esc(c.name)} · ${esc(c.rarity_label)} · ${esc(supportType(c))}"><img class="deck-portrait" src="assets/support/${esc(c.id)}.png" width="72" height="96" alt="${esc(c.name)}" loading="lazy"><span class="deck-index">${i + 1}</span>${rarityIcon(c.rarity_label, "deck-rarity-icon")}${typeIcon(supportType(c), "deck-type-icon")}</button><div class="deck-name" title="${esc(c.name)}">${esc(c.name)}</div><button type="button" class="deck-remove" data-breeding-remove="${esc(c.id)}" aria-label="移除 ${esc(c.name)}">×</button></div>`);
      else slots.push(`<button type="button" class="deck-slot empty" data-breeding-add="1" title="选择配卡"><span>＋</span><small>${i + 1}</small></button>`);
    }
    document.getElementById("rec-breeding-slots").innerHTML = slots.join("");
  }

  // Exact weighted aggregation over all support cards. For each desired skill
  // s in tier t, p(card,s) is the same per-run accessibility estimate used in
  // "how to obtain". Normalize by total skill weight so scores are 0..1.
  function breedingSuggestions() {
    const targets = [];
    let ignoredGreen = 0;
    let ignoredBlue = 0;
    let ignoredBreeding = 0;
    let discountedCount = 0;
    let fullyDiscounted = 0;
    const decayEnabled = st.settings.coverageDecayEnabled === true;
    const discount = Math.min(1, Math.max(0, Number(st.settings.coverageDiscountPct) / 100 || 0));
    const coveredByBreeding = new Set();
    if (st.settings.excludeBreedingCovered) for (const cid of st.breedingDeck) { const card = cardById.get(cid); if (card) for (const ref of card.granted_skills) coveredByBreeding.add(ref.skill_id); }
    function existingCoverageProbability(sid) {
      const relByCard = new Map((relations.skill_to_cards[sid] || []).map((rel) => [rel.card_id, rel.sources]));
      const seenCards = new Set();
      let miss = 1;
      for (const deck of [st.deck, st.breedingDeck]) for (const cid of deck) {
        if (seenCards.has(cid)) continue;
        seenCards.add(cid);
        const sources = relByCard.get(cid), card = cardById.get(cid);
        if (!sources || !card) continue;
        const p = cardAccessibility(card, sources, st.settings).total;
        if (p > 0) miss *= Math.max(0, 1 - p);
      }
      return Math.max(0, Math.min(1, 1 - miss));
    }
    const totalDesired = REC_TIERS.reduce((n, tier) => n + st.tiers[tier.id].length, 0);
    for (const tier of REC_TIERS) {
      const weight = Number(st.settings.weights[tier.id]) || 0;
      for (const sid of st.tiers[tier.id]) {
        // A green skill is already declared covered, so it contributes neither
        // to card utility nor to the normalizing weight.
        if (st.done.includes(sid)) { ignoredGreen += 1; continue; }
        if (st.settings.excludeMainCovered && deckCoverage.has(sid)) { ignoredBlue += 1; continue; }
        if (st.settings.excludeBreedingCovered && coveredByBreeding.has(sid)) { ignoredBreeding += 1; continue; }
        if (weight <= 0) continue;
        const skill = skillById.get(sid);
        if (!skill) continue;
        let effectiveWeight = weight, existingCoverage = 0, weightFactor = 1;
        if (decayEnabled) {
          existingCoverage = existingCoverageProbability(sid);
          weightFactor = 1 - discount * existingCoverage;
          effectiveWeight = weight * weightFactor;
          if (discount > 0 && existingCoverage > 0) {
            discountedCount += 1;
            if (effectiveWeight <= 0) { fullyDiscounted += 1; continue; }
          }
        }
        targets.push({ sid, skill, tier: tier.id, weight: effectiveWeight, baseWeight: weight, existingCoverage, weightFactor });
      }
    }
    const totalWeight = targets.reduce((sum, x) => sum + x.weight, 0);
    if (!targets.length || totalWeight <= 0) return { items: [], totalWeight, targets, ignoredGreen, ignoredBlue, ignoredBreeding, discountedCount, fullyDiscounted, decayEnabled, discount, totalDesired };
    const byCard = new Map();
    for (const target of targets) {
      for (const rel of relations.skill_to_cards[target.sid] || []) {
        const card = cardById.get(rel.card_id);
        if (!card) continue;
        const access = cardAccessibility(card, rel.sources, st.settings);
        if (access.total <= 0) continue;
        if (!byCard.has(card.id)) byCard.set(card.id, { card, rawScore: 0, covered: 0, tiers: { T0: 0, T1: 0, T2: 0 }, contributions: [] });
        const item = byCard.get(card.id);
        // Gold skills obtained from a card event carry twice the spark value of
        // a comparable white skill, so their weighted contribution is doubled.
        const multiplier = target.skill.rarity_class === "gold" && rel.sources.includes("event") ? 2 : 1;
        const contribution = target.weight * multiplier * access.total;
        item.rawScore += contribution; item.covered += 1; item.tiers[target.tier] += 1;
        item.contributions.push({ sid: target.sid, name: target.skill.name, tier: target.tier, weight: target.weight, baseWeight: target.baseWeight, existingCoverage: target.existingCoverage, weightFactor: target.weightFactor, multiplier, probability: access.total, contribution, training: access.training, event: access.event, pool: access.pool });
      }
    }
    const rarityRank = { SSR: 3, SR: 2, R: 1 };
    const items = [...byCard.values()].map((item) => ({ ...item, score: item.rawScore / totalWeight })).sort((a, b) => b.score - a.score || b.covered - a.covered || (rarityRank[b.card.rarity_label] || 0) - (rarityRank[a.card.rarity_label] || 0) || (CARD_TYPE_RANK[supportType(a.card)] ?? 99) - (CARD_TYPE_RANK[supportType(b.card)] ?? 99) || a.card.id.localeCompare(b.card.id));
    return { items, totalWeight, targets, ignoredGreen, ignoredBlue, ignoredBreeding, discountedCount, fullyDiscounted, decayEnabled, discount, totalDesired };
  }

  function drawBreedingSuggestions(message = "") {
    const { items, totalWeight, targets, ignoredGreen, ignoredBlue, ignoredBreeding, discountedCount, fullyDiscounted, decayEnabled, discount, totalDesired } = breedingSuggestions();
    const summary = document.getElementById("breeding-score-summary"), notice = document.getElementById("rec-breeding-notice"), list = document.getElementById("rec-breeding-suggestions");
    const rarityItems = items.filter((item) => breedingRarities.has(item.card.rarity_label));
    const seenCharacters = new Set();
    const filteredItems = rarityItems.filter((item) => {
      const key = item.card.chara_id || `id:${item.card.id}`;
      if (seenCharacters.has(key)) return false;
      seenCharacters.add(key); return true;
    });
    const removedDuplicates = rarityItems.length - filteredItems.length;
    const summaryParts = [];
    if (targets.length) summaryParts.push(`${targets.length} 个项目标`, `权重合计 ${Number(totalWeight.toFixed(3))}`);
    else if (totalDesired) summaryParts.push("0 个计分目标");
    if (ignoredGreen) summaryParts.push(`已忽略 ${ignoredGreen} 个绿色技能`);
    if (ignoredBlue) summaryParts.push(`已排除 ${ignoredBlue} 个蓝色技能`);
    if (ignoredBreeding) summaryParts.push(`已排除 ${ignoredBreeding} 个種馬已覆盖技能`);
    if (items.length) summaryParts.push(`显示 ${filteredItems.length}/${items.length}`);
    if (removedDuplicates) summaryParts.push(`已去重 ${removedDuplicates} 张同赛马娘卡`);
    summary.textContent = summaryParts.join(" · ");
    const help = document.getElementById("rec-coverage-decay-help");
    if (help) {
      if (!decayEnabled) help.textContent = "开启后按两套已选卡组的可得性降低目标权重";
      else if (discount <= 0) help.textContent = "折减强度 0%，当前不会降低权重";
      else help.textContent = `已覆盖 ${discountedCount} 项 · 按可得性折减 ${Number((discount * 100).toFixed(2))}%${fullyDiscounted ? ` · ${fullyDiscounted} 项权重归零` : ""}`;
    }
    if (message) notice.textContent = message;
    else if (!targets.length) {
      const reasons = [];
      if (ignoredGreen) reasons.push(`${ignoredGreen} 个绿色（已满足）技能`);
      if (ignoredBlue) reasons.push(`${ignoredBlue} 个战马配卡已覆盖的蓝色技能`);
      if (ignoredBreeding) reasons.push(`${ignoredBreeding} 个種馬配卡已覆盖的技能`);
      if (fullyDiscounted) reasons.push(`折减强度使 ${fullyDiscounted} 个已覆盖目标的权重归零`);
      if (reasons.length) notice.textContent = `${reasons.join("、")}；没有剩余的有效计分目标。取消绿色标记、关闭排除或降权、降低折减强度或调整卡组后会重新推荐。`;
      else if (totalDesired) notice.textContent = "T0/T1/T2 权重都为 0；请在高级设置中调高至少一个权重。";
      else notice.textContent = "先在目標技能添加技能，这里会按 T0/T1/T2 权重推荐卡片。";
    }
    else if (totalWeight <= 0) notice.textContent = "T0/T1/T2 权重都为 0；请在高级设置中调高至少一个权重。";
    else if (!items.length) notice.textContent = "当前目标技能没有可计算的支援卡来源。";
    else if (!breedingRarities.size) notice.textContent = "SSR、SR、R 都关闭了；请至少开启一个稀有度筛选。";
    else if (!filteredItems.length) notice.textContent = `已开启的 ${[...breedingRarities].join(" / ")} 中没有符合条件的推荐卡片。`;
    else notice.textContent = "";
    if (!filteredItems.length) { list.innerHTML = ""; return; }
    const maxScore = filteredItems[0].score;
    list.innerHTML = filteredItems.map((item, i) => {
      const c = item.card, type = supportType(c), selected = st.breedingDeck.includes(c.id);
      const orderedContributions = item.contributions.slice().sort((a, b) => REC_TIERS.findIndex((t) => t.id === a.tier) - REC_TIERS.findIndex((t) => t.id === b.tier));
      const matchesHtml = orderedContributions.map((x) => {
        const tier = REC_TIERS.find((t) => t.id === x.tier);
        const sources = x.event ? `事件${x.training ? "＋启发" : ""}` : "启发";
        const decayed = x.existingCoverage > 0 && x.weightFactor < 1;
        return `<span class="breeding-match" data-match-skill="${esc(x.sid)}" data-match-pool="${x.pool}" data-match-sources="${esc([x.training ? "training" : "", x.event ? "event" : ""].filter(Boolean).join(","))}"><span class="breeding-match-tier tier-${tier.tone}">${x.tier}</span><span class="breeding-match-name">${esc(x.name)}</span><span class="breeding-match-source">${sources} · 启发池 ${x.pool}</span>${x.multiplier > 1 ? `<span class="breeding-match-bonus">金事件×2</span>` : ""}${decayed ? `<span class="breeding-match-decay" title="两套已选卡组已有 ${(x.existingCoverage * 100).toFixed(1)}% 可得性；折减强度 ${Number((discount * 100).toFixed(2))}% → 权重 ×${x.weightFactor.toFixed(3)}">已覆盖 ${(x.existingCoverage * 100).toFixed(1)}% ↓</span>` : ""}</span>`;
      }).join("");
      const detail = orderedContributions.map((x) => `${x.tier} ${x.name}: ${(x.probability * 100).toFixed(1)}% × 权重${Number(x.weight.toFixed(4))}${x.existingCoverage > 0 ? `（基础${x.baseWeight} × 已覆盖折减${x.weightFactor.toFixed(3)}）` : ""}${x.multiplier > 1 ? " × 金事件2倍" : ""} = ${x.contribution.toFixed(3)}`).join("\n");
      const barWidth = Math.max(4, Math.min(100, (item.score / maxScore) * 100));
      return `<button type="button" class="breeding-suggest-row ${selected ? "selected" : ""}" data-breeding-suggest="${esc(c.id)}" aria-pressed="${selected}" title="${esc(c.name)} · ${esc(c.rarity_label)} · ${esc(type)}&#10;${esc(detail)}"><span class="breeding-rank">${i + 1}</span><img class="breeding-suggest-art" src="assets/support/${esc(c.id)}.png" width="36" height="48" alt="" loading="lazy"><span class="breeding-suggest-badges">${rarityIcon(c.rarity_label)}${typeIcon(type)}</span><span class="breeding-suggest-main"><strong>${esc(c.name)}</strong><span class="breeding-matches">${matchesHtml}</span></span><span class="breeding-score"><b>${item.score.toFixed(3)}</b><i><em style="width:${barWidth.toFixed(1)}%"></em></i></span><span class="breeding-add-mark">${selected ? "已选" : "＋"}</span></button>`;
    }).join("");
  }

  function drawTiers() {
    recomputeCoverage();
    const wrap = document.getElementById("rec-tiers");
    wrap.innerHTML = REC_TIERS.map((tier) => {
      const chips = st.tiers[tier.id].map((sid) => {
        const s = skillById.get(sid); const tone = st.done.includes(sid) ? "green" : deckCoverage.has(sid) ? "blue" : "red";
        return `<div class="tier-skill ${skillToneClass(sid)}" data-tier-row="${esc(sid)}" draggable="true"><button type="button" class="tier-skill-x" data-tier-remove="${esc(sid)}" aria-label="移除 ${esc(s.name)}" title="从本档移除">×</button><span class="tier-status-square" role="img" aria-label="${statusLabel[tone]}" data-status="${tone}" title="${statusLabel[tone]}"></span><button type="button" class="tier-skill-name rarity-skin-${skillRaritySkin(s)}" data-tier-skill="${esc(sid)}" aria-pressed="${st.done.includes(sid)}" title="点击切换已满足状态（绿色方块）"><img src="${skillIcon(s)}" width="24" height="24" alt=""><span>${esc(s.name)}</span></button><button type="button" class="tier-skill-detail" data-tier-detail="${esc(sid)}" title="查看 ${esc(s.name)} 详情与获取途径">详情</button><span class="tier-drag-handle" aria-hidden="true" title="拖动调整顺序或换档">⠿</span></div>`;
      }).join("");
      return `<div class="tier-row tier-${tier.tone}" data-tier-drop="${tier.id}"><div class="tier-label"><div class="tier-title-line"><strong>${tier.title}</strong><button type="button" class="tier-add-btn" data-tier-add="${tier.id}" title="添加技能到 ${tier.title}" aria-label="添加技能到 ${tier.title}">＋</button></div><small>${tier.sub}</small></div><div class="tier-skills">${chips || `<span class="tier-empty">还没有技能</span>`}</div></div>`;
    }).join("");
    drawBreedingSuggestions();
  }
  function refreshTierColors() {
    // Update only status-square data/label and pressed state in place.
    for (const btn of document.querySelectorAll("[data-tier-skill]")) {
      const sid = btn.dataset.tierSkill; const chip = btn.closest(".tier-skill");
      const tone = st.done.includes(sid) ? "green" : deckCoverage.has(sid) ? "blue" : "red";
      chip.classList.remove("state-red", "state-blue", "state-green"); chip.classList.add(`state-${tone}`);
      btn.setAttribute("aria-pressed", st.done.includes(sid));
      const square = chip.querySelector(".tier-status-square");
      square.dataset.status = tone; square.setAttribute("aria-label", statusLabel[tone]); square.title = statusLabel[tone];
    }
  }

  // ---- smart paste: text blocks → known skill names, one optional field per tier ----
  function openSmartRecognize() {
    closeRecPopover();
    openModal(`
      <div class="modal-head plain"><button class="modal-close" data-close type="button" aria-label="关闭">×</button><h2>智能識辨</h2><div class="modal-sub">粘贴技能文本，自动匹配技能名称并加入对应档位。支持繁/简体、每行一个，省略○时优先补全为○。</div></div>
      <div class="modal-body smart-body">
        <div class="smart-fields">${REC_TIERS.map((tier) => `<label class="smart-field"><span class="smart-field-head"><strong>${tier.title}</strong><small>${tier.sub}</small></span><textarea class="smart-textarea" id="smart-input-${tier.id}" rows="3" spellcheck="false" autocomplete="off" placeholder="每行一个技能，可粘贴多行文本…"></textarea><div class="smart-result" id="smart-result-${tier.id}"></div></label>`).join("")}</div>
        <div class="smart-status" id="smart-status" role="status"></div>
        <div class="smart-actions"><button type="button" class="clear-btn" data-close>取消</button><button type="button" class="btn-primary" id="smart-apply" disabled>识别并加入</button></div>
      </div>`);
    modalRoot.querySelector(".modal")?.classList.add("smart-modal");
    const statusEl = document.getElementById("smart-status"), applyBtn = document.getElementById("smart-apply");
    const inputs = REC_TIERS.map((tier) => document.getElementById(`smart-input-${tier.id}`));
    function preview(message = "") {
      let total = 0, missing = 0;
      for (const tier of REC_TIERS) {
        const res = recognizeSkillBlock(document.getElementById(`smart-input-${tier.id}`).value, smartSkillLookup);
        total += res.matches.length; missing += res.unresolved.length;
        const out = document.getElementById(`smart-result-${tier.id}`);
        out.innerHTML = res.matches.map(({ skill: s }) => `<span class="tag uma-skill-btn rarity-skin-${skillRaritySkin(s)}"><img src="assets/skills/${esc(s.icon_id)}.png" width="22" height="22" alt=""><span>${esc(s.name)}</span></span>`).join("") + res.unresolved.map((line) => `<span class="smart-unmatched">未识别：${esc(line)}</span>`).join("");
      }
      applyBtn.disabled = total === 0;
      applyBtn.textContent = total ? `识别并加入 ${total} 项` : "识别并加入";
      statusEl.classList.toggle("warn", missing > 0);
      statusEl.textContent = message || (total ? `识别到 ${total} 个技能${missing ? `，另有 ${missing} 行未识别` : ""}` : missing ? `${missing} 行未识别，请检查技能名称或所属服务器。` : "");
      return { total, missing };
    }
    inputs.forEach((el) => el.addEventListener("input", () => { statusEl.classList.remove("warn"); preview(); }));
    applyBtn.addEventListener("click", () => {
      let moved = 0, remaining = 0;
      for (const tier of REC_TIERS) {
        const el = document.getElementById(`smart-input-${tier.id}`);
        const res = recognizeSkillBlock(el.value, smartSkillLookup);
        for (const { skill: s } of res.matches) {
          for (const t of REC_TIERS) st.tiers[t.id] = st.tiers[t.id].filter((x) => x !== s.id);
          st.tiers[tier.id].push(s.id); moved += 1;
        }
        remaining += res.unresolved.length;
        el.value = res.unresolved.join("\n");
      }
      if (!moved) { preview("没有可加入的技能，请检查名称。"); return; }
      saveRecState(); drawTiers();
      if (remaining) { preview(`已加入 ${moved} 项；仍有 ${remaining} 行未识别，已保留在输入框中。`); const first = inputs.find((el) => el.value.trim()); if (first) first.focus(); return; }
      closeModal();
    });
    preview();
    inputs[0].focus();
  }

  // ---- skill selector (compact icon+name tiles like the skill browser) ----
  function openSkillPicker(tierId) {
    closeRecPopover();
    const local = { q: "", group: "all", icon: "all", style: "all", distance: "all", ground: "all", phase: "all" };
    const icons = SELECTOR_ICON_IDS.map((id) => ({ family: skillIconFamily(id), rep: id, count: skills.filter((s) => skillIconFamily(s.icon_id) === skillIconFamily(id)).length }));
    openModal(`
      <div class="modal-head plain"><button class="modal-close" data-close type="button" aria-label="关闭">×</button><h2>选择技能加入 ${tierId}</h2><div class="modal-sub">${esc(REC_TIERS.find((t) => t.id === tierId).sub)} · 可连续选择多个</div></div>
      <div class="modal-body picker-body">
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索技能</span><input id="pick-skill-q" class="search-input" type="search" placeholder="搜索技能名称、ID 或描述，支持繁体/简体…" autocomplete="off"></label>
        <div class="filter-row" id="pick-skill-groups">${SKILL_GROUPS.map((g) => `<button type="button" class="filter-btn" data-pick-group="${g.id}">${esc(g.label)}</button>`).join("")}</div>
        <div class="icon-filter-row">${icons.map((g) => `<button type="button" class="icon-filter" data-pick-icon="${esc(g.family)}" aria-label="技能图标组 ${esc(g.family)}" title="图标组 ${esc(g.family)} · ${g.count} 个技能"><img src="assets/skills/${esc(g.rep)}.png" width="32" height="32" alt="" loading="lazy"></button>`).join("")}</div>
        <div class="picker-prop-cloud" role="group" aria-label="按技能属性筛选">${SKILL_PROPERTY_ROWS.map((row) => row.values.map((value) => `<button type="button" class="prop-btn" data-pick-prop-key="${row.key}" data-pick-prop-value="${esc(value)}" title="${row.label}：${esc(value)}" aria-label="${row.label}：${esc(value)}">${esc(value)}</button>`).join("")).join("")}</div>
        <div class="picker-filter-footer"><div class="skill-clear-row"><button type="button" class="clear-btn" data-pick-clear>清除筛选</button></div><div class="summary-row"><span id="pick-skill-count"></span></div></div>
        <div id="pick-skill-grid" class="skill-tile-grid picker-grid"></div>
        <div class="picker-footer"><span>本档已加入 <strong id="pick-skill-added">${st.tiers[tierId].length}</strong> 项 · 可连续选择</span><button type="button" class="btn-primary" id="pick-skill-done">完成</button></div>
      </div>`);
    modalRoot.querySelector(".modal")?.classList.add("wide", "picker-modal");
    const qEl = document.getElementById("pick-skill-q"), grid = document.getElementById("pick-skill-grid"), countEl = document.getElementById("pick-skill-count"), addedEl = document.getElementById("pick-skill-added");
    function ownerOf(sid) { return REC_TIERS.find((t) => st.tiers[t.id].includes(sid))?.id || null; }
    function draw() {
      const q = foldSearch(local.q);
      const list = skills.filter((s) => {
        if (local.group !== "all" && skillGroup(s) !== local.group) return false;
        if (local.icon !== "all" && skillIconFamily(s.icon_id) !== local.icon) return false;
        if (!SKILL_PROPERTY_ROWS.every((row) => local[row.key] === "all" || s.properties[row.field].includes(local[row.key]))) return false;
        return !q || foldSearch(s.name).includes(q) || s.id.includes(q) || foldSearch(s.description).includes(q);
      });
      addedEl.textContent = String(st.tiers[tierId].length);
      countEl.textContent = `找到 ${list.length} 个技能 · 可连续选择`;
      grid.innerHTML = list.length ? list.map((s) => { const owner = ownerOf(s.id); return `<button class="skill-tile picker-tile rarity-skin-${skillRaritySkin(s)} ${owner ? "assigned" : ""} ${owner === tierId ? "in-target" : ""}" type="button" data-pick-skill="${esc(s.id)}" title="${esc(s.name)} · ${owner === tierId ? `已加入 ${tierId}，点击移除` : owner ? `当前在 ${owner}，点击移到 ${tierId}` : `点击加入 ${tierId}`}"><img src="${skillIcon(s)}" width="34" height="34" alt="" loading="lazy"><span class="skill-tile-name">${esc(s.name)}</span>${owner ? `<span class="picker-owner">${owner}</span>` : ""}</button>`; }).join("") : `<div class="empty-state">没有符合条件的技能</div>`;
    }
    function markButtons() {
      document.querySelectorAll("[data-pick-group]").forEach((b) => b.classList.toggle("active", b.dataset.pickGroup === local.group));
      document.querySelectorAll("[data-pick-icon]").forEach((b) => b.classList.toggle("active", b.dataset.pickIcon === local.icon));
      document.querySelectorAll("[data-pick-prop-key]").forEach((b) => b.classList.toggle("active", local[b.dataset.pickPropKey] === b.dataset.pickPropValue));
    }
    qEl.addEventListener("input", () => { local.q = qEl.value; draw(); });
    modalRoot.querySelector(".picker-body").addEventListener("click", (e) => {
      if (e.target.closest("[data-pick-clear]")) { Object.assign(local, { q: "", group: "all", icon: "all", style: "all", distance: "all", ground: "all", phase: "all" }); qEl.value = ""; markButtons(); draw(); return; }
      const g = e.target.closest("[data-pick-group]"); if (g) { local.group = g.dataset.pickGroup; markButtons(); draw(); return; }
      const ic = e.target.closest("[data-pick-icon]"); if (ic) { local.icon = local.icon === ic.dataset.pickIcon ? "all" : ic.dataset.pickIcon; markButtons(); draw(); return; }
      const prop = e.target.closest("[data-pick-prop-key]"); if (prop) { const key = prop.dataset.pickPropKey; local[key] = local[key] === prop.dataset.pickPropValue ? "all" : prop.dataset.pickPropValue; markButtons(); draw(); return; }
      if (e.target.closest("#pick-skill-done")) { closeModal(); drawTiers(); return; }
      const tile = e.target.closest("[data-pick-skill]"); if (!tile) return;
      const sid = tile.dataset.pickSkill;
      const wasInTarget = st.tiers[tierId].includes(sid);
      for (const t of REC_TIERS) st.tiers[t.id] = st.tiers[t.id].filter((x) => x !== sid);
      if (!wasInTarget) st.tiers[tierId].push(sid);
      else st.done = st.done.filter((x) => x !== sid);
      saveRecState(); draw(); drawTiers();
    });
    markButtons(); draw(); qEl.focus();
  }

  // ---- 6-card planned deck picker: art-first multi-select, no one-by-one dialogs ----
  function openDeckPicker(targetKey = "deck") {
    if (!["deck", "breedingDeck"].includes(targetKey)) targetKey = "deck";
    closeRecPopover();
    const local = { q: "", rarity: "SSR", type: "all" };
    let draft = [...st[targetKey]];
    const rarities = ["SSR", "SR", "R"];
    const typeCounts = {}; for (const c of cards) { const t = supportType(c); typeCounts[t] = (typeCounts[t] || 0) + 1; }
    const types = TYPE_ORDER.filter((t) => typeCounts[t]);
    const sortedCards = sortCardsForPlanner(cards);
    openModal(`
      <div class="picker-bare-head"><button class="picker-bare-close" data-close type="button" aria-label="关闭">×</button></div>
      <div class="modal-body picker-body picker-body-bare">
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索支援卡</span><input id="deck-pick-q" class="search-input" type="search" placeholder="搜索卡名、角色名或 ID，支持繁体/简体…" autocomplete="off"></label>
        <div class="filter-row" id="deck-pick-rarities"><button type="button" class="filter-btn ${local.rarity === "all" ? "active" : ""}" data-pick-rarity="all">全部</button>${rarities.map((r) => `<button type="button" class="filter-btn rarity-icon-btn ${local.rarity === r ? "active" : ""}" data-pick-rarity="${r}" aria-label="${r} 稀有度" title="${r} · ${cards.filter((c) => c.rarity_label === r).length} 张">${rarityIcon(r, "filter-rarity-icon")}</button>`).join("")}</div>
        <div class="type-filter-row" id="deck-pick-types"><button type="button" class="type-filter type-filter-all active" data-pick-type="all" title="全部类型">全</button>${types.map((t) => `<button type="button" class="type-filter ${local.type === t ? "active" : ""}" data-pick-type="${esc(t)}" aria-label="${esc(t)}" aria-pressed="${local.type === t}" title="${esc(t)} · ${typeCounts[t]} 张">${typeIcon(t, "filter-type-icon")}</button>`).join("")}</div>
        <div class="skill-clear-row"><button type="button" class="clear-btn" data-deck-filter-reset>重置筛选</button></div>
        <div class="summary-row"><span id="deck-pick-summary"></span><span id="deck-pick-hint" class="deck-pick-hint"></span></div>
        <div id="deck-pick-grid" class="support-portrait-grid picker-portrait-grid"></div>
        <div class="picker-footer"><span>已选 <strong id="deck-pick-count-bottom">${draft.length}</strong> / 6 张</span><div class="picker-footer-actions"><button type="button" class="clear-btn deck-reset-btn" id="deck-pick-reset" title="清空本次已选的全部卡片">重置选择</button><button type="button" class="btn-primary" id="deck-pick-confirm">完成配卡</button></div></div>
      </div>`);
    modalRoot.querySelector(".modal")?.classList.add("wide");
    const grid = document.getElementById("deck-pick-grid"), qEl = document.getElementById("deck-pick-q");
    function updateCounts() {
      document.getElementById("deck-pick-count-bottom").textContent = String(draft.length);
      document.getElementById("deck-pick-hint").textContent = draft.length === 6 ? "已满 6 张；点击已选卡片可移除后更换" : `还可选择 ${6 - draft.length} 张`;
    }
    function draw() {
      const q = foldSearch(local.q);
      const list = sortedCards.filter((c) => {
        if (local.rarity !== "all" && c.rarity_label !== local.rarity) return false;
        if (local.type !== "all" && supportType(c) !== local.type) return false;
        return !q || foldSearch(c.name).includes(q) || foldSearch(c.chara_name || "").includes(q) || c.id.includes(q);
      });
      document.getElementById("deck-pick-summary").textContent = `显示 ${list.length} / ${cards.length} 张`;
      grid.innerHTML = list.map((c) => {
        const i = draft.indexOf(c.id); const type = supportType(c);
        const conflict = i < 0 && draft.some((id) => { const chosen = cardById.get(id); return chosen && chosen.chara_id === c.chara_id; });
        return `<button type="button" class="support-tile picker-card ${i >= 0 ? "selected" : ""} ${conflict ? "conflict" : ""}" data-deck-pick="${esc(c.id)}" aria-disabled="${conflict}" title="${esc(c.name)} · ${esc(c.rarity_label)} · ${esc(type)}${conflict ? " · 已有同一位赛马娘的支援卡" : ""}"><img class="support-portrait" src="assets/support/${esc(c.id)}.png" width="150" height="200" alt="" loading="lazy">${rarityIcon(c.rarity_label, "support-rarity-icon")}${typeIcon(type, "support-type-icon")}${i >= 0 ? `<span class="pick-order">${i + 1}</span>` : ""}${conflict ? `<span class="pick-conflict-mark">同一赛马娘</span>` : ""}</button>`;
      }).join("");
      updateCounts();
    }
    qEl.addEventListener("input", () => { local.q = qEl.value; draw(); });
    modalRoot.querySelector(".picker-body").addEventListener("click", (e) => {
      if (e.target.closest("[data-deck-filter-reset]")) { local.q = ""; local.rarity = "SSR"; local.type = "all"; qEl.value = ""; document.querySelectorAll("[data-pick-rarity]").forEach((b) => b.classList.toggle("active", b.dataset.pickRarity === "SSR")); document.querySelectorAll("[data-pick-type]").forEach((b) => b.classList.toggle("active", b.dataset.pickType === "all")); draw(); return; }
      const r = e.target.closest("[data-pick-rarity]"); if (r) { local.rarity = r.dataset.pickRarity; document.querySelectorAll("[data-pick-rarity]").forEach((b) => b.classList.toggle("active", b === r)); draw(); return; }
      const t = e.target.closest("[data-pick-type]"); if (t) { local.type = local.type === t.dataset.pickType ? "all" : t.dataset.pickType; document.querySelectorAll("[data-pick-type]").forEach((b) => b.classList.toggle("active", b.dataset.pickType === local.type)); draw(); return; }
      if (e.target.closest("#deck-pick-reset")) { draft = []; draw(); return; }
      const tile = e.target.closest("[data-deck-pick]"); if (tile) {
        const cid = tile.dataset.deckPick; const i = draft.indexOf(cid);
        if (i >= 0) draft.splice(i, 1);
        else {
          const card = cardById.get(cid);
          const sameCharacter = draft.map((id) => cardById.get(id)).find((chosen) => chosen && card && chosen.chara_id === card.chara_id);
          if (sameCharacter) { const hint = document.getElementById("deck-pick-hint"); hint.textContent = `${card.chara_name || "这位赛马娘"} 已有支援卡；同一赛马娘只能使用一张`; hint.classList.add("flash"); setTimeout(() => hint.classList.remove("flash"), 450); return; }
          if (draft.length >= 6) { const hint = document.getElementById("deck-pick-hint"); hint.textContent = "最多 6 张；请先点击已选卡片移除一张"; hint.classList.add("flash"); setTimeout(() => hint.classList.remove("flash"), 450); return; }
          draft.push(cid);
        }
        draw(); return;
      }
      if (e.target.closest("#deck-pick-confirm")) { st[targetKey] = [...draft]; saveRecState(); closeModal(); if (targetKey === "breedingDeck") drawBreedingDeck(); else drawDeck(); drawTiers(); }
    });
    draw();
  }

  // ---- advanced settings ----
  function openSettings() {
    closeRecPopover();
    const s = st.settings;
    openModal(`
      <div class="modal-head plain"><button class="modal-close" data-close type="button" aria-label="关闭">×</button><h2>${gearIcon()} 高级设置 · 概率与目标权重</h2><div class="modal-sub">用于技能可得性估算与種馬配卡推荐，不改变红/蓝/绿状态</div></div>
      <div class="modal-body settings-body">
        <label class="setting-row"><div><strong>事件触发概率</strong><small>支援卡事件技能命中一次的估计概率；若该技能列在事件技能中，按此概率计入。</small></div><div class="setting-input"><input id="set-event-chance" type="number" min="0" max="100" step="1" value="${esc(s.eventChancePct)}"><span>%</span></div></label>
        <label class="setting-row"><div><strong>每局训练启发次数</strong><small>每局从一张卡的训练技能池中抽到的 hint 期望总次数，可填小数（例如 2.5）。每次等概率、独立抽取；非整数次数按二项分布公式的连续推广计算。</small></div><div class="setting-input"><input id="set-hints-per-run" type="number" min="0" max="20" step="0.1" value="${esc(s.hintsPerRun)}"><span>次/局</span></div></label>
        <div class="settings-subhead"><strong>目标技能权重</strong><small>用于第 3 节「種馬配卡」的加权推荐；可设 0 忽略该档，权重是相对值。</small></div>
        <div class="weight-inputs">${REC_TIERS.map((tier) => `<label class="weight-input"><span>${tier.id} <small>${tier.sub}</small></span><span><input id="set-weight-${tier.id}" type="number" min="0" max="10" step="0.05" value="${esc(s.weights[tier.id])}"></span></label>`).join("")}</div>
        <div class="settings-formula"><b>二项分布 · 每局至少命中一次的概率</b><br>启发：p = 1 − (1 − 1/池大小)<sup>启发次数</sup>（启发次数可为小数）<br>事件：p = 事件触发概率<br>两种来源都有时：p = 1 − (1 − p启发)(1 − p事件)<br><br><b>種馬配卡 · 加权可及性得分</b><br>score(card) = Σ（有效权重 × 金事件倍率 × 该卡对该技能的可得性）÷ 参与计分目标的有效权重之和<br>金事件倍率：目标为金色技能，且该卡以事件来源提供它时 = 2；其他 = 1（双倍 spark 机会）。<br>绿色（已满足）技能始终忽略，不进入分子或分母。<br><b>已覆盖技能动态降权（可选）</b><br>先按目前的事件概率与启发次数，计算两套已选卡組中任一张卡可提供该技能的概率 q（各卡独立，同卡只计一次）。<br>有效权重 = 档位权重 × (1 − 折减强度 × q)。<br>例如 q=90%、折减强度=80%，只剩 2 折权重；折减强度=0% 不降权，=100% 时完全覆盖的目标权重归零。<br>得分是相对指数，不是概率，可能超过 1。</div>
        <div class="settings-actions"><button type="button" class="clear-btn" id="set-defaults">恢复默认值</button><button type="button" class="btn-primary" id="set-save">保存设置</button></div>
      </div>`);
    const ev = document.getElementById("set-event-chance"), hi = document.getElementById("set-hints-per-run");
    const weightInputs = Object.fromEntries(REC_TIERS.map((tier) => [tier.id, document.getElementById(`set-weight-${tier.id}`)]));
    document.getElementById("set-defaults").addEventListener("click", () => { ev.value = "10"; hi.value = "2"; weightInputs.T0.value = "2"; weightInputs.T1.value = "0.5"; weightInputs.T2.value = "0.25"; });
    document.getElementById("set-save").addEventListener("click", () => {
      const e = Number(ev.value), h = Number(hi.value);
      const weights = Object.fromEntries(REC_TIERS.map((tier) => [tier.id, Number(weightInputs[tier.id].value)]));
      const badWeight = Object.values(weights).some((w) => !Number.isFinite(w) || w < 0 || w > 10) || !Object.values(weights).some((w) => w > 0);
      if (!Number.isFinite(e) || e < 0 || e > 100 || !Number.isFinite(h) || h < 0 || h > 20 || badWeight) { ev.closest(".modal-body").querySelector(".settings-actions").insertAdjacentHTML("beforebegin", `<div class="notice danger">事件概率 0–100%，启发次数为 0–20（可为小数）；T0/T1/T2 权重各为 0–10，且至少一个大于 0。</div>`); return; }
      s.eventChancePct = Math.round(e * 10) / 10; s.hintsPerRun = Math.round(h * 100) / 100; s.weights = Object.fromEntries(REC_TIERS.map((tier) => [tier.id, Math.round(weights[tier.id] * 1000) / 1000])); saveRecState(); closeModal(); drawWeights();
    });
  }

  // ---- acquisition popover, sorted by accessibility ----
  function showObtainPopover(sid, anchor, clientX, clientY) {
    const p = document.getElementById("rec-popover"); if (!p) return;
    const skill = skillById.get(sid);
    const rel = relations.skill_to_trainees[sid] || { learnable_by: [], featured_on: [] };
    const shownT = (id) => { const t = traineeById.get(id); return t && (t.has_cn_costume_name || t.display_name) && umaSourceArtId(t) ? t : null; };
    const featured = uniqueUmaSources([...new Set(rel.featured_on.map((x) => x.trainee_id))].map(shownT).filter(Boolean));
    const learnAgg = new Map();
    for (const x of rel.learnable_by) { if (!shownT(x.trainee_id)) continue; const prev = learnAgg.get(x.trainee_id); if (prev === undefined || x.need_rank < prev) learnAgg.set(x.trainee_id, x.need_rank); }
    const learnable = uniqueUmaSources([...learnAgg.keys()].map(shownT).filter(Boolean));
    const hints = st.settings.hintsPerRun;
    const rarityRank = { SSR: 3, SR: 2, R: 1 };
    const ranked = (relations.skill_to_cards[sid] || []).map((relCard) => {
      const card = cardById.get(relCard.card_id); if (!card) return null;
      return { card, ...cardAccessibility(card, relCard.sources, st.settings) };
    }).filter(Boolean).sort((a, b) => b.total - a.total || b.eventScore - a.eventScore || b.hintScore - a.hintScore || (rarityRank[b.card.rarity_label] || 0) - (rarityRank[a.card.rarity_label] || 0) || a.card.id.localeCompare(b.card.id));
    const state = st.done.includes(sid) ? "green" : deckCoverage.has(sid) ? "blue" : "red";
    const stateText = { green: "已满足（你已确认）", blue: "配卡可覆盖", red: "当前配卡未覆盖" }[state];
    const umaHtml = featured.length || learnable.length ? `
      <div class="obtain-uma">
        ${featured.length ? `<div class="obtain-uma-row" data-uma-kind="featured"><div class="obtain-uma-icons">${featured.map((t) => umaSourceButton(t, "data-obtain-uma")).join("")}</div></div>` : ""}
        ${learnable.length ? `<div class="obtain-uma-row" data-uma-kind="learnable"><div class="obtain-uma-icons">${learnable.map((t) => umaSourceButton(t, "data-obtain-uma", learnAgg.get(t.id))).join("")}</div></div>` : ""}
      </div>` : `<div class="obtain-none">暂无已本地化的赛马娘来源</div>`;
    const cardsHtml = ranked.length ? ranked.map((r, i) => `
      <button type="button" class="obtain-card-row" data-obtain-card="${esc(r.card.id)}" title="查看 ${esc(r.card.name)} 详情">
        <span class="obtain-rank">${i + 1}</span>
        <img class="obtain-portrait" src="assets/support/${esc(r.card.id)}.png" width="32" height="43" alt="" loading="lazy">
        <span class="obtain-card-main"><span class="obtain-card-title"><span class="inline-icons">${rarityIcon(r.card.rarity_label, "mini-rarity-icon")}${typeIcon(supportType(r.card), "mini-type-icon")}</span><strong>${esc(r.card.name)}</strong></span><small>${r.training ? `启发 ${hints}次 / 池${r.pool} → ${(r.hintScore * 100).toFixed(1)}%` : ""}${r.training && r.event ? " ｜ " : ""}${r.event ? `事件 ${st.settings.eventChancePct}%` : ""}${r.training && r.event ? ` → ${(r.total * 100).toFixed(1)}%` : ""}</small></span>
        <span class="obtain-score"><b>${r.total.toFixed(2)}</b><i><em style="width:${Math.min(100, Math.round(r.total * 100))}%"></em></i></span>
      </button>`).join("") : `<div class="obtain-none">当前支援卡清单中没有该技能的来源</div>`;
    p.innerHTML = `
      <div class="obtain-head state-${state}"><img src="${skillIcon(skill)}" width="30" height="30" alt=""><div><strong>${esc(skill.name)}</strong><small>${stateText} · 如何获得</small></div><button type="button" class="obtain-close" data-obtain-close aria-label="关闭">×</button></div>
      <div class="obtain-body">
        <div class="obtain-section-title">赛马娘来源</div>
        ${umaHtml}
        <div class="obtain-section-title">支援卡来源</div>
        <div class="obtain-card-list">${cardsHtml}</div>
        <div class="obtain-foot"><button type="button" class="inline-link strong" data-obtain-detail="${esc(sid)}">查看技能详情 →</button></div>
      </div>`;
    p.hidden = false;
    const rect = anchor?.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: clientX, top: clientY, right: clientX, bottom: clientY };
    const x0 = Number.isFinite(clientX) && clientX > 0 ? clientX : rect.left;
    const y0 = Number.isFinite(clientY) && clientY > 0 ? clientY : rect.top;
    const width = Math.min(410, Math.max(280, window.innerWidth - 16));
    p.style.width = `${width}px`;
    let left = x0 + 14; if (left + width > window.innerWidth - 8) left = Math.max(8, x0 - width - 14);
    let top = y0 + 12; if (top + 390 > window.innerHeight - 8) top = Math.max(8, window.innerHeight - 398);
    p.style.left = `${Math.round(left)}px`; p.style.top = `${Math.round(top)}px`;
    p.onclick = (e) => {
      if (e.target.closest("[data-obtain-close]")) { closeRecPopover(); return; }
      const c = e.target.closest("[data-obtain-card]"); if (c) { closeRecPopover(); openSupport(cardById.get(c.dataset.obtainCard), 0); return; }
      const u = e.target.closest("[data-obtain-uma]"); if (u) { closeRecPopover(); const t = traineeById.get(u.dataset.obtainUma); if (t) openTrainee(t, characters); return; }
      const d = e.target.closest("[data-obtain-detail]"); if (d) { closeRecPopover(); openSkill(d.dataset.obtainDetail, skills); }
    };
  }

  // ---- events ----
  document.getElementById("rec-settings-btn").addEventListener("click", openSettings);
  document.getElementById("rec-smart-open").addEventListener("click", openSmartRecognize);
  document.getElementById("rec-deck-open").addEventListener("click", () => openDeckPicker("deck"));
  document.getElementById("rec-deck-clear").addEventListener("click", () => { closeRecPopover(); st.deck = []; saveRecState(); drawDeck(); drawTiers(); });
  document.getElementById("rec-deck-slots").addEventListener("click", (e) => {
    if (e.target.closest("[data-deck-add]")) { openDeckPicker(); return; }
    const rm = e.target.closest("[data-deck-remove]"); if (rm) { closeRecPopover(); st.deck = st.deck.filter((id) => id !== rm.dataset.deckRemove); saveRecState(); drawDeck(); drawTiers(); return; }
    const open = e.target.closest("[data-deck-open]"); if (open) { closeRecPopover(); openSupport(cardById.get(open.dataset.deckOpen), 0); }
  });
  document.getElementById("rec-breeding-open").addEventListener("click", () => openDeckPicker("breedingDeck"));
  document.getElementById("rec-breeding-clear").addEventListener("click", () => { closeRecPopover(); st.breedingDeck = []; saveRecState(); drawBreedingDeck(); drawBreedingSuggestions(); });
  document.getElementById("rec-breeding-slots").addEventListener("click", (e) => {
    if (e.target.closest("[data-breeding-add]")) { openDeckPicker("breedingDeck"); return; }
    const rm = e.target.closest("[data-breeding-remove]"); if (rm) { closeRecPopover(); st.breedingDeck = st.breedingDeck.filter((id) => id !== rm.dataset.breedingRemove); saveRecState(); drawBreedingDeck(); drawBreedingSuggestions(); return; }
    const open = e.target.closest("[data-breeding-open]"); if (open) { closeRecPopover(); openSupport(cardById.get(open.dataset.breedingOpen), 0); }
  });
  document.getElementById("rec-breeding-filter").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-breeding-rarity]"); if (!btn) return;
    const rarity = btn.dataset.breedingRarity;
    if (breedingRarities.has(rarity)) breedingRarities.delete(rarity); else breedingRarities.add(rarity);
    for (const b of document.querySelectorAll("#rec-breeding-filter [data-breeding-rarity]")) {
      const active = breedingRarities.has(b.dataset.breedingRarity);
      b.classList.toggle("active", active); b.setAttribute("aria-pressed", active);
    }
    drawBreedingSuggestions();
  });
  document.getElementById("rec-coverage-decay-toggle").addEventListener("change", (e) => { st.settings.coverageDecayEnabled = e.target.checked; saveRecState(); drawBreedingSuggestions(); });
  document.getElementById("rec-coverage-discount").addEventListener("change", (e) => {
    if (e.target.value.trim() === "") { e.target.value = st.settings.coverageDiscountPct; return; }
    const value = Number(e.target.value);
    st.settings.coverageDiscountPct = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value * 10) / 10)) : 80;
    e.target.value = st.settings.coverageDiscountPct;
    saveRecState(); drawBreedingSuggestions();
  });
  document.getElementById("rec-exclude-blue").addEventListener("change", (e) => { st.settings.excludeMainCovered = e.target.checked; saveRecState(); drawBreedingSuggestions(); });
  document.getElementById("rec-exclude-breeding").addEventListener("change", (e) => { st.settings.excludeBreedingCovered = e.target.checked; saveRecState(); drawBreedingSuggestions(); });
  document.getElementById("rec-breeding-suggestions").addEventListener("click", (e) => {
    const row = e.target.closest("[data-breeding-suggest]"); if (!row) return;
    const cid = row.dataset.breedingSuggest;
    if (st.breedingDeck.includes(cid)) st.breedingDeck = st.breedingDeck.filter((x) => x !== cid);
    else if (st.breedingDeck.some((id) => { const chosen = cardById.get(id), incoming = cardById.get(cid); return chosen && incoming && chosen.chara_id === incoming.chara_id; })) { const notice = document.getElementById("rec-breeding-notice"), card = cardById.get(cid); notice.textContent = `${card.chara_name || "这位赛马娘"} 已有另一张支援卡；同一赛马娘只能使用一张。`; return; }
    else if (st.breedingDeck.length >= 6) { const notice = document.getElementById("rec-breeding-notice"); notice.textContent = "種馬配卡已满 6 张；请先移除一张，再次点击推荐卡片即可加入。"; return; }
    else st.breedingDeck.push(cid);
    saveRecState(); drawBreedingDeck(); drawBreedingSuggestions();
  });
  document.getElementById("rec-tiers").addEventListener("click", (e) => {
    const add = e.target.closest("[data-tier-add]"); if (add) { openSkillPicker(add.dataset.tierAdd); return; }
    const rm = e.target.closest("[data-tier-remove]"); if (rm) { const sid = rm.dataset.tierRemove; for (const t of REC_TIERS) st.tiers[t.id] = st.tiers[t.id].filter((x) => x !== sid); st.done = st.done.filter((x) => x !== sid); saveRecState(); closeRecPopover(); drawTiers(); return; }
    const toggle = e.target.closest("[data-tier-skill]");
    if (toggle) {
      const sid = toggle.dataset.tierSkill;
      if (st.done.includes(sid)) st.done = st.done.filter((x) => x !== sid); else st.done.push(sid);
      saveRecState(); recomputeCoverage(); refreshTierColors(); drawBreedingSuggestions(); closeRecPopover(); return;
    }
    const detail = e.target.closest("[data-tier-detail]");
    if (detail) showObtainPopover(detail.dataset.tierDetail, detail, e.clientX, e.clientY);
  });
  // Drag a skill row onto another tier block to move it. The skill's manual
  // satisfied mark and rarity background are preserved; tone outline recalculates.
  const tiersEl = document.getElementById("rec-tiers");
  const clearDropIndicators = () => tiersEl.querySelectorAll(".tier-row.drag-over, .tier-skill.drop-before, .tier-skill.drop-after").forEach((x) => x.classList.remove("drag-over", "drop-before", "drop-after"));
  const dropPlacement = (e) => {
    const zone = e.target.closest("[data-tier-drop]"); if (!zone) return null;
    const row = e.target.closest(".tier-skill");
    if (row && row.dataset.tierRow === dragSkillId) return { zone, row: null, after: false, self: true };
    let after = false;
    if (row) { const rect = row.getBoundingClientRect(); after = e.clientY > rect.top + rect.height / 2; }
    return { zone, row, after, self: false };
  };
  tiersEl.addEventListener("dragstart", (e) => {
    const row = e.target.closest(".tier-skill"); if (!row) return;
    clearDropIndicators();
    dragSkillId = row.dataset.tierRow;
    row.classList.add("dragging");
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragSkillId); }
  });
  tiersEl.addEventListener("dragover", (e) => {
    if (!dragSkillId) return;
    const place = dropPlacement(e); if (!place) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    clearDropIndicators();
    if (place.self) return;
    if (place.row) place.row.classList.add(place.after ? "drop-after" : "drop-before");
    else place.zone.classList.add("drag-over");
  });
  tiersEl.addEventListener("dragleave", (e) => {
    const zone = e.target.closest("[data-tier-drop]");
    if (zone && !zone.contains(e.relatedTarget)) { zone.classList.remove("drag-over"); zone.querySelectorAll(".drop-before, .drop-after").forEach((x) => x.classList.remove("drop-before", "drop-after")); }
  });
  tiersEl.addEventListener("drop", (e) => {
    const zone = e.target.closest("[data-tier-drop]"); if (!zone) return;
    e.preventDefault();
    const sid = dragSkillId || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
    const targetTier = zone.dataset.tierDrop;
    const sourceTier = REC_TIERS.find((t) => st.tiers[t.id].includes(sid));
    const targetRow = e.target.closest(".tier-skill"), targetSid = targetRow ? targetRow.dataset.tierRow : null;
    let after = false;
    if (targetSid && targetSid !== sid) { const rect = targetRow.getBoundingClientRect(); after = e.clientY > rect.top + rect.height / 2; }
    dragSkillId = null;
    if (!sid || !sourceTier || targetSid === sid) { drawTiers(); return; }
    st.tiers[sourceTier.id] = st.tiers[sourceTier.id].filter((x) => x !== sid);
    const targetList = st.tiers[targetTier];
    if (targetSid && targetList.includes(targetSid)) targetList.splice(targetList.indexOf(targetSid) + (after ? 1 : 0), 0, sid);
    else targetList.push(sid);
    saveRecState(); closeRecPopover(); drawTiers();
  });
  tiersEl.addEventListener("dragend", () => { dragSkillId = null; clearDropIndicators(); drawTiers(); });
  drawWeights(); drawDeck(); drawBreedingDeck(); drawTiers();
}

/* ---------------------------------------------------------------- router */

const RENDERERS = { recommend: renderRecommend, skills: renderSkills, supports: renderSupports, trainees: renderTrainees };

async function route() {
  const name = routeName();
  const token = ++renderToken;
  closeModal();
  setNav(name);
  view.innerHTML = `<section class="loading-panel"><span class="spinner" aria-hidden="true"></span>正在加载 ${({ recommend: "配卡推荐", skills: "技能搜索", supports: "支援卡搜索", trainees: "赛马娘图鉴" })[name]}…</section>`;
  try {
    await RENDERERS[name]();
    if (token !== renderToken) return;
    window.scrollTo({ top: 0, behavior: "auto" });
    view.focus({ preventScroll: true });
  } catch (error) {
    if (token !== renderToken) return;
    console.error(error);
    view.innerHTML = `<div class="error-panel"><strong>数据加载失败。</strong><p>${esc(error.message || error)}</p><p>请确认使用项目根目录启动本地服务器（<code>python -m umaplanner serve</code>），而不是直接双击打开 HTML 文件。</p></div>`;
  }
}

if (!location.hash || location.hash === "#/" || location.hash === "#") history.replaceState(null, "", "#/recommend");
window.addEventListener("hashchange", route);
initSiteOptions();
route();
