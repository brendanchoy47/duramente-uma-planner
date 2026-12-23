/* Uma Planner — dependency-free Simplified Chinese data browser. */

const DATA = new URL("../data/", import.meta.url);
const view = document.getElementById("view");
const modalRoot = document.getElementById("modal-root");
const cache = new Map();

const ui = {
  skills: { q: "", group: "all", icon: "all" },
  supports: { q: "", rarity: "all", type: "all" },
  trainees: { q: "", style: "all", localizedOnly: true, page: 0 },
  events: { q: "", namedOnly: true, page: 0 },
  recommend: { q: "", selected: [], requireAll: false },
};
let renderToken = 0;

const ROUTES = ["home", "skills", "supports", "trainees", "events", "recommend"];
const PAGE_SKILLS = 36;
const PAGE_SUPPORTS = 24;
const PAGE_TRAINEES = 25;
const PAGE_EVENTS = 40;

async function load(name) {
  if (!cache.has(name)) {
    const promise = fetch(new URL(name, DATA)).then((r) => {
      if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
      return r.json();
    });
    cache.set(name, promise);
  }
  return cache.get(name);
}

function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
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
  return ROUTES.includes(raw) ? raw : "home";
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
  return `<div class="page-head"><div><h1>${title}</h1><p>${description}</p></div>${extra}</div>`;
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
          <a class="quick-link" href="#/recommend">试试配卡推荐（初版） →</a>
        </div>
        <p class="disclaimer">下一步是配卡推荐：现在已有“技能 ↔ 支援卡”的事件/训练来源关系，但推荐结果仍需明确说明假设（目标技能权重、卡牌突破、剧本与随机启发），不能把来源清单当作必定获得的保证。</p>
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

function skillIcon(s) {
  return `assets/skills/${esc(s.icon_id)}.png`;
}

function buildSkillTile(s) {
  const groupLabel = SKILL_GROUPS.find((g) => g.id === skillGroup(s))?.label || "";
  const pt = s.pt === null ? "PT 未收录" : `${s.pt} PT`;
  return `<button class="skill-tile" data-skill-id="${esc(s.id)}" type="button" title="${esc(s.name)} · #${esc(s.id)} · ${esc(groupLabel)} · ${esc(pt)}">
    <img src="${skillIcon(s)}" width="34" height="34" alt="" loading="lazy"><span class="skill-tile-name">${esc(s.name)}</span>
  </button>`;
}

function openSkill(id, skills) {
  const s = skills.find((x) => x.id === id);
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
    </div>`);
}

async function renderSkills() {
  const [skills, manifest] = await Promise.all([load("skills.json"), load("manifest.json")]);
  const st = ui.skills;
  const icons = [...new Set(skills.map((s) => s.icon_id))].sort((a, b) => Number(a) - Number(b));
  const groupCounts = Object.fromEntries(SKILL_GROUPS.map((g) => [g.id, skills.filter((s) => g.id === "all" || skillGroup(s) === g.id).length]));
  if (st.group !== "all" && !groupCounts[st.group]) st.group = "all";
  if (st.icon !== "all" && !icons.includes(st.icon)) st.icon = "all";
  view.innerHTML = `
    ${pageHead("技能搜索", `简体中文技能库 · ${skills.length} 项。图标按原始 <code>icon_id</code> 复用，同图标可对应多个技能。`, `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="skill-browser" aria-label="技能搜索与筛选">
      <label class="search-wrap skill-search">${searchIcon()}<span class="sr-only">搜索技能</span><input id="skill-q" class="search-input" type="search" placeholder="搜索技能名称、ID 或描述…" autocomplete="off" value="${esc(st.q)}"></label>
      <div class="filter-row" role="group" aria-label="按技能分类筛选">
        ${SKILL_GROUPS.map((g) => `<button type="button" class="filter-btn ${st.group === g.id ? "active" : ""}" data-skill-group="${g.id}" title="${groupCounts[g.id]} 个技能">${esc(g.label)}</button>`).join("")}
      </div>
      <div class="icon-filter-row" role="group" aria-label="按技能图标筛选">
        ${icons.map((id) => `<button type="button" class="icon-filter ${st.icon === id ? "active" : ""}" data-skill-icon="${esc(id)}" aria-label="图标 ${esc(id)}" aria-pressed="${st.icon === id}" title="图标 ${esc(id)} · ${skills.filter((s) => s.icon_id === id).length} 个技能"><img src="assets/skills/${esc(id)}.png" width="32" height="32" alt="" loading="lazy"></button>`).join("")}
      </div>
    </section>
    <div id="skills-results"></div>`;

  function draw() {
    const q = st.q.trim().toLowerCase();
    const inGroup = skills.filter((s) => st.group === "all" || skillGroup(s) === st.group);
    const availableIcons = new Set(inGroup.map((s) => s.icon_id));
    if (st.icon !== "all" && !availableIcons.has(st.icon)) {
      st.icon = "all";
      document.querySelectorAll("[data-skill-icon]").forEach((b) => { b.classList.toggle("active", false); b.setAttribute("aria-pressed", "false"); });
    }
    const filtered = skills.filter((s) => {
      if (st.group !== "all" && skillGroup(s) !== st.group) return false;
      if (st.icon !== "all" && s.icon_id !== st.icon) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.id.includes(q) || s.description.toLowerCase().includes(q);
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
    document.getElementById("skills-results").innerHTML = `
      <div class="summary-row"><span>显示 <strong>${filtered.length}</strong> / ${skills.length} 个技能</span><button class="clear-btn" type="button" data-clear-skills>清除筛选</button></div>
      <div class="skill-tile-grid">${filtered.length ? filtered.map(buildSkillTile).join("") : emptyState("没有符合条件的技能。试试更短的关键词，或取消部分筛选。")}</div>`;
  }
  document.getElementById("skill-q").addEventListener("input", (e) => { st.q = e.target.value; draw(); });
  document.querySelector(".skill-browser").addEventListener("click", (e) => {
    const g = e.target.closest("[data-skill-group]");
    if (g) { st.group = g.dataset.skillGroup; draw(); return; }
    const ic = e.target.closest("[data-skill-icon]");
    if (ic) { st.icon = st.icon === ic.dataset.skillIcon ? "all" : ic.dataset.skillIcon; draw(); }
  });
  document.getElementById("skills-results").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-skills]")) {
      Object.assign(st, { q: "", group: "all", icon: "all" });
      document.getElementById("skill-q").value = "";
      draw(); return;
    }
    const card = e.target.closest("[data-skill-id]");
    if (card) openSkill(card.dataset.skillId, skills);
  });
  draw();
}

/* -------------------------------------------------------------- supports */

const TYPE_CLASS = { "速度": "speed", "耐力": "stamina", "力量": "power", "毅力": "guts", "智力": "wisdom", "友人": "friend", "团队": "team" };
const TYPE_ORDER = ["速度", "耐力", "力量", "毅力", "智力", "友人", "团队"];
let eventFactsById = new Map();

function supportType(card) {
  return card.training_type_label || card.card_kind_label || "未知";
}

function supportTile(card) {
  const type = supportType(card);
  return `<button class="support-tile" type="button" data-support-id="${esc(card.id)}" title="${esc(card.name)} · ${esc(card.rarity_label)} · ${esc(type)}" aria-label="${esc(card.name)}，${esc(card.rarity_label)}，${esc(type)}">
    <img class="support-portrait" src="assets/support/${esc(card.id)}.png" width="150" height="200" alt="" loading="lazy">
    <span class="support-rarity-badge rarity-${esc(card.rarity_label.toLowerCase())}">${esc(card.rarity_label)}</span>
    <span class="support-type-badge type-${TYPE_CLASS[type] || "unknown"}" aria-hidden="true">${esc(type.charAt(0))}</span>
  </button>`;
}

function openSupport(card, grade = 0) {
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
      <div class="modal-sub">${esc(card.rarity_label)} · ${esc(supportType(card))} · 支援卡 #${esc(card.id)}</div>
    </div>
    <div class="modal-body">
      <div class="info-grid">
        <div class="info-cell"><div class="k">稀有度</div><div class="v">${esc(card.rarity_label)}</div></div>
        <div class="info-cell"><div class="k">训练类型</div><div class="v">${esc(supportType(card))}</div></div>
        <div class="info-cell"><div class="k">支援角色</div><div class="v">${esc(card.chara_name || "—")}</div></div>
        <div class="info-cell"><div class="k">command_id / 卡种类</div><div class="v">${card.command_id} / ${card.support_card_type}</div></div>
        <div class="info-cell"><div class="k">固有加成 ID</div><div class="v">${esc(card.unique_effect_id || "无")}</div></div>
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
        ${card.event_skills.length ? `<div class="skill-subhead">事件技能 <span>${card.event_skills.length}</span></div><div class="tag-list">${card.event_skills.map((s) => `<span class="tag ${s.in_sc_skill_table ? "" : "missing"}" title="${s.in_sc_skill_table ? "可在技能图鉴查看" : "当前 SC 技能定义表未收录此 ID"}">${esc(s.name || s.name_jp || s.skill_id)}${s.name_jp && s.in_sc_skill_table ? ` <span class="rank">${esc(s.name_jp)}</span>` : ""} <span class="rank">#${esc(s.skill_id)}${s.in_sc_skill_table ? "" : " · 不在 SC 技能表"}</span></span>`).join("")}</div>` : ""}
        ${card.training_skills.length ? `<div class="skill-subhead">训练技能（所持技能） <span>${card.training_skills.length}</span></div><div class="tag-list">${card.training_skills.map((s) => `<span class="tag ${s.in_sc_skill_table ? "" : "missing"}">${esc(s.name || s.name_jp || s.skill_id)}${s.name_jp ? ` <span class="rank">${esc(s.name_jp)}</span>` : ""} <span class="rank">#${esc(s.skill_id)}</span></span>`).join("")}</div>` : ""}
        <div class="notice info" style="margin-top:14px"><strong>来源说明：</strong>清单取自该卡 Wiki 页面的语义属性「事件技能id」与「所持技能id」，并与页面实际展示的技能标签核对。这些是卡片可涉及的技能来源；是否触发、随机权重与最终 hint 等级取决于事件选项、训练与突破，不应理解为必定获得。</div>
      ` : `<div class="notice info"><strong>来源未列出技能：</strong>该卡的 Wiki 支援卡页面明确列出“无事件技能、无训练技能”（或对应属性为空）。这是来源记录本身为空；原始 <code>skill_set_id</code>（${esc(card.skill_set_id_raw)}）仍未解析。</div>`}
    </div>`);
  modalRoot.querySelectorAll("[data-break]").forEach((btn) => btn.addEventListener("click", () => openSupport(card, Number(btn.dataset.break))));
}

async function renderSupports() {
  const [cards, manifest] = await Promise.all([load("support_cards.json"), load("manifest.json")]);
  const st = ui.supports;
  const rarities = ["SSR", "SR", "R"];
  const typeCounts = {};
  for (const c of cards) { const t = supportType(c); typeCounts[t] = (typeCounts[t] || 0) + 1; }
  const types = TYPE_ORDER.filter((t) => typeCounts[t]);
  view.innerHTML = `
    ${pageHead("支援卡搜索", `简体中文支援卡 ${cards.length} 张 · 点击图片查看训练加成、事件技能与训练技能。`, `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="support-browser" aria-label="支援卡搜索与筛选">
      <label class="search-wrap support-search">${searchIcon()}<span class="sr-only">搜索支援卡</span><input id="support-q" class="search-input" type="search" placeholder="搜索卡名、角色名或 ID…" autocomplete="off" value="${esc(st.q)}"></label>
      <div class="filter-row" role="group" aria-label="按稀有度筛选">
        <button type="button" class="filter-btn ${st.rarity === "all" ? "active" : ""}" data-support-rarity="all">全部</button>
        ${rarities.map((r) => `<button type="button" class="filter-btn rarity-btn-${r.toLowerCase()} ${st.rarity === r ? "active" : ""}" data-support-rarity="${r}" title="${rarities.find((x) => x === r)} · ${cards.filter((c) => c.rarity_label === r).length} 张">${r}</button>`).join("")}
      </div>
      <div class="type-filter-row" role="group" aria-label="按支援卡类型筛选">
        <button type="button" class="type-filter type-filter-all ${st.type === "all" ? "active" : ""}" data-support-type="all" title="全部类型">全</button>
        ${types.map((t) => `<button type="button" class="type-filter type-${TYPE_CLASS[t]} ${st.type === t ? "active" : ""}" data-support-type="${esc(t)}" aria-label="${esc(t)}" aria-pressed="${st.type === t}" title="${esc(t)} · ${typeCounts[t]} 张">${esc(t.charAt(0))}</button>`).join("")}
      </div>
    </section>
    <div id="supports-results"></div>`;

  function draw() {
    const q = st.q.trim().toLowerCase();
    const filtered = cards.filter((c) => {
      if (st.rarity !== "all" && c.rarity_label !== st.rarity) return false;
      if (st.type !== "all" && supportType(c) !== st.type) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || (c.chara_name || "").toLowerCase().includes(q) || c.id.includes(q);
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
      Object.assign(st, { q: "", rarity: "all", type: "all" });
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
  const costume = t.costume_name || `未收录中文服装名 · ${t.id}`;
  const glyph = esc(chara.charAt(0));
  return `<button class="item-card trainee-card" type="button" data-trainee-id="${esc(t.id)}">
    <div class="trainee-art" style="${traineeArtStyle(t.chara_id)}">
      <span class="mono" aria-hidden="true">${glyph}</span>
      <span class="gold-mark">初始 ★${t.default_rarity}</span>
      <span class="big-name">${esc(chara)}</span>
    </div>
    <div class="trainee-body">
      <div class="trainee-costume">${esc(costume)}</div>
      <div class="trainee-stats">#${esc(t.id)} · ${t.rarity_variants.length} 个稀有度版本 · 脚质代码 ${t.running_style}</div>
    </div>
  </button>`;
}

function openTrainee(t, characters) {
  const c = characters.find((x) => x.chara_id === t.chara_id) || {};
  const title = t.display_name || `未本地化记录 #${t.id}`;
  const growth = Object.entries(t.growth).filter(([, v]) => v).map(([k, v]) => `<span class="growth-pill">${GROWTH_LABELS[k]} ${v > 0 ? "+" : ""}${v}%</span>`).join("") || `<span class="growth-pill">无成长率加成</span>`;
  const learnable = t.learnable_skills.length ? t.learnable_skills.map((s) => `<span class="tag ${s.name === null ? "missing" : ""}">${s.name ? esc(s.name) : `未本地化技能 #${esc(s.skill_id)}`}<span class="rank">rank ${s.need_rank}</span></span>`).join("") : `<span class="notice">该记录没有可学习的 available_skill_set。</span>`;
  const variants = t.rarity_variants.map((v) => `<tr><td>${v.rarity}★</td>${["speed", "stamina", "pow", "guts", "wiz"].map((k) => `<td>${v.base_stats[k]}</td>`).join("")}<td>${v.skill_set_skill_name ? esc(v.skill_set_skill_name) : v.skill_set_skill_id ? `<span title="技能 ${esc(v.skill_set_skill_id)} 暂无中文名">#${esc(v.skill_set_skill_id)}（未本地化）</span>` : "—"}</td></tr>`).join("");
  openModal(`
    <div class="modal-head">
      <button class="modal-close" data-close type="button" aria-label="关闭">×</button>
      <h2>${esc(title)}</h2>
      <div class="modal-sub">育成角色 #${esc(t.id)} · 角色 #${esc(t.chara_id)} · ${t.has_cn_costume_name ? "已收录中文服装名" : "中文服装名缺失"}</div>
    </div>
    <div class="modal-body">
      ${t.intro || c.intro ? "" : ""}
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
}

async function renderTrainees() {
  const [trainees, characters, manifest] = await Promise.all([load("trainees.json"), load("characters.json"), load("manifest.json")]);
  const st = ui.trainees;
  const styles = [...new Set(trainees.filter((t) => !st.localizedOnly || t.has_cn_costume_name).map((t) => t.running_style))].sort((a, b) => a - b);
  view.innerHTML = `
    ${pageHead("赛马娘图鉴", "按育成角色（角色 × 服装）展示成长率、可学习技能与各稀有度属性。默认只显示有中文服装名的记录。", `<span class="snapshot-pill">${esc(manifest.snapshot_directory.split("/").pop())} 快照</span>`)}
    <section class="toolbar" aria-label="赛马娘筛选">
      <div class="toolbar-row">
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索赛马娘</span><input id="trainee-q" class="search-input" type="search" placeholder="搜索角色名、服装名或 ID…" autocomplete="off" value="${esc(st.q)}"></label>
        <select id="trainee-style" class="select" aria-label="按脚质代码筛选"><option value="all">全部脚质代码</option>${styles.map((r) => `<option value="${r}" ${st.style === String(r) ? "selected" : ""}>脚质代码 ${r}</option>`).join("")}</select>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#53606e;white-space:nowrap"><input id="trainee-localized" type="checkbox" ${st.localizedOnly ? "checked" : ""}>仅显示有中文服装名</label>
      </div>
    </section>
    <div id="trainees-results"></div>`;

  function draw() {
    const q = st.q.trim().toLowerCase();
    const filtered = trainees.filter((t) => {
      if (st.localizedOnly && !t.has_cn_costume_name) return false;
      if (st.style !== "all" && String(t.running_style) !== st.style) return false;
      if (!q) return true;
      return (t.chara_name || "").toLowerCase().includes(q) || (t.costume_name || "").toLowerCase().includes(q) || t.id.includes(q) || (t.chara_id || "").includes(q);
    });
    const { totalPages, current, rows } = pageSlice(filtered, st.page, PAGE_TRAINEES);
    st.page = current;
    document.getElementById("trainees-results").innerHTML = `
      <div class="summary-row"><span>显示 <strong>${filtered.length}</strong> / ${trainees.length} 条育成角色记录 · 第 ${current + 1} / ${totalPages} 页</span><button class="clear-btn" type="button" data-clear-trainees>清除筛选</button></div>
      <div class="card-grid grid-trainees">${rows.length ? rows.map(traineeTile).join("") : emptyState("也可以取消“仅显示有中文服装名”，查看尚未本地化的原始记录。")}</div>
      ${pager(current, totalPages)}`;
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
        <label class="search-wrap">${searchIcon()}<span class="sr-only">搜索事件</span><input id="event-q" class="search-input" type="search" placeholder="搜索事件名、story_id 或支援卡 ID…" autocomplete="off" value="${esc(st.q)}"></label>
        <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#53606e;white-space:nowrap"><input id="event-named" type="checkbox" ${st.namedOnly ? "checked" : ""}>只看有中文名的条目</label>
      </div>
    </section>
    <div id="events-results"></div>`;
  function draw() {
    const q = st.q.trim().toLowerCase();
    const filtered = events.filter((e) => {
      if (st.namedOnly && !e.name) return false;
      if (!q) return true;
      if (e.story_id.includes(q) || (e.name || "").toLowerCase().includes(q)) return true;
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
async function renderRecommend() {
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

/* ---------------------------------------------------------------- router */

const RENDERERS = { home: renderHome, skills: renderSkills, supports: renderSupports, trainees: renderTrainees, events: renderEvents, recommend: renderRecommend };

async function route() {
  const name = routeName();
  const token = ++renderToken;
  closeModal();
  setNav(name);
  view.innerHTML = `<section class="loading-panel"><span class="spinner" aria-hidden="true"></span>正在加载 ${({ home: "总览", skills: "技能图鉴", supports: "支援卡图鉴", trainees: "赛马娘图鉴", events: "事件索引", recommend: "配卡推荐" })[name]}…</section>`;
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

if (!location.hash) history.replaceState(null, "", "#/");
window.addEventListener("hashchange", route);
route();
