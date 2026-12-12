(function (root) {
  "use strict";

  // Presentation prototype using the existing authored paper/patent fixtures.
  // The curated retrieval, reranking and synthesis below are local examples,
  // not a connection to Aminer or a production semantic retrieval algorithm.
  const TOPICS = [
    {
      id: "evidence", pattern: /智能体|智能代理|agent|证据|检索|核对|文献/iu,
      title: "科研证据检索与核对", paper: "ai-demo-paper-1", patent: "ai-demo-patent-1",
      conclusion: "AI 可记录检索词和原文片段，让研究者逐条核对结论的出处。",
      paperPoint: "论文侧重文献检索、来源记录与结论核对的工作流程。",
      patentPoint: "专利方案侧重把检索词、来源片段与核对记录关联为证据链。",
      relation: "核对一条结论时，可以从原文片段追溯到检索词，再查看核对记录。"
    },
    {
      id: "material", pattern: /多模态|材料|图像|material|multimodal/iu,
      title: "多模态材料分析", paper: "ai-demo-paper-2", patent: "ai-demo-patent-2",
      conclusion: "把材料图像与文字说明、实验记录关联起来，便于交叉核对。",
      paperPoint: "论文比较图像、文本和结构化资料的组织与核对方式。",
      patentPoint: "专利方案展示材料图像特征、文本说明和实验记录的关联处理。",
      relation: "两类资料都涉及多模态信息组织，可进一步核对其数据条件与处理流程。"
    },
    {
      id: "drug", pattern: /药物|靶点|生物医学|生物医药|drug|target|biomedical/iu,
      title: "药物发现与候选排序", paper: "ai-demo-paper-3", patent: "ai-demo-patent-3",
      conclusion: "AI 可整合多来源研究资料，辅助候选排序，再交由研究人员复核。",
      paperPoint: "论文介绍知识图谱、证据检索和人工复核的衔接。",
      patentPoint: "专利方案展示多来源生物医学资料的召回、解释及核对流程。",
      relation: "这两份摘要介绍了研究方法，尚未给出候选对象的验证结果。"
    }
  ];
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const sourceText = record => record.abstract || record.summary || "";
  const sourceDate = record => record.publishedAt || record.publicationDate || record.uploadedAt || "";
  const names = values => (values || []).map(value => typeof value === "string" ? value : value.name || "").filter(Boolean).join("、");
  // Prototype stand-in for the production "no matching interface" branch of intent recognition.
  const OUT_OF_SCOPE = /天气|订票|机票|火车票|写诗|写一首|笑话|你好|您好|谢谢|你是谁|写代码|股价|股票|汇率|今天几号|几点了|讲个故事/u;
  const TAB_LABEL = { "中文论文": "中文", "外文论文": "外文", "预印本资源": "预印本", "市科图资源": "馆藏", "专利": "专利", "人才": "专家", "报告": "报告", "资讯": "资讯", "项目": "项目", "练仿真": "仿真" };
  const INTERFACE_ALIASES = new Map([
    ["论文", "中文论文"], ["预印本数据", "预印本资源"],
    ...Object.entries(TAB_LABEL).map(([type, label]) => [label, type])
  ]);
  const PAPER_INTERFACES = new Set(["中文论文", "外文论文", "预印本资源", "市科图资源"]);
  const PAGE_SIZE = 5;
  const sourceInterface = record => {
    const type = record.interfaceType || record.paperChannel || record.literatureCategory || record.type;
    return INTERFACE_ALIASES.get(type) || type;
  };
  const normalize = value => String(value || "").normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("zh-CN");
  const PROCESS_STEPS = [
    { group: "semantic", title: "深度解析", description: "运用自然语言处理（NLP）与机器学习技术，识别主题、对象与资源意图", progress: "语义检索 · 深度解析中…" },
    { group: "semantic", title: "精准匹配", description: "正在按接口检索最具价值的资料", progress: "语义检索 · 精准匹配中…" },
    { group: "interpretation", title: "解读分析", description: "解读分析中，正在梳理检索到的论文主题、方法与结论线索", progress: "AI解读 · 解读分析中…" },
    { group: "interpretation", title: "提取核心要点", description: "正在提取核心要点，按接口归纳并形成整体汇总", progress: "AI解读 · 正在提取核心要点…" }
  ];
  const RESEARCH_FOLLOWUPS = [
    ["聚焦药物靶点发现", "AI在药物靶点发现中有哪些研究与专利线索？"],
    ["聚焦多模态材料分析", "AI在多模态材料分析中有哪些应用？"],
    ["聚焦科研证据检索", "科研智能体如何组织文献证据？"]
  ];

  function processMarkup() {
    return [["semantic", "语义检索"], ["interpretation", "AI解读"]].map(([key, title], groupIndex) => `
      <li class="rag-process-group" data-process-group="${key}" data-state="waiting" hidden>
        <div class="rag-process-group-heading"><span class="rag-process-group-marker" aria-hidden="true">${groupIndex + 1}</span><strong>${title}</strong><span class="rag-process-state" data-group-state></span></div>
        <ol class="rag-process-children">${PROCESS_STEPS.map((step, index) => step.group === key ? `
          <li class="rag-process-step" data-process-step="${index}" data-state="waiting" hidden>
            <span class="rag-process-marker" aria-hidden="true"></span>
            <div><strong>${esc(step.title)}</strong><p data-step-description></p></div>
            <span class="rag-process-state" data-step-state></span>
          </li>` : "").join("")}</ol>
      </li>`).join("");
  }

  function create(bridge) {
    const doc = root.document;
    const records = (bridge.records || []).filter(record => record?.id && Object.hasOwn(TAB_LABEL, sourceInterface(record)));
    const panel = doc.createElement("div");
    panel.className = "ai-rag-workspace";
    panel.innerHTML = `
      <div class="rag-body">
        <div class="rag-answer">
          <section class="rag-answer-scroll" aria-label="AI解读" tabindex="0">
            <div class="rag-user-message" id="ragUserMessage" role="group" aria-label="用户消息" hidden><p class="rag-user-bubble" id="ragQuestionTitle" tabindex="-1"></p></div>
            <details class="rag-status" id="ragStatus" hidden>
              <summary><span id="ragStatusSummary" aria-live="polite">正在查找相关资料</span></summary>
              <ol class="rag-process-tree" id="ragStatusSteps" aria-label="检索与解读过程">${processMarkup()}</ol>
            </details>
            <div class="rag-answer-content" id="ragAnswerContent" aria-live="polite"></div>
            <div class="rag-answer-actions" id="ragAnswerActions" hidden>
              <div class="rag-answer-note-line">
                <p id="ragAnswerNote" hidden></p>
                <button class="rag-copy-button" type="button" data-rag-copy aria-label="复制回答" title="复制回答">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>
                  </svg>
                </button>
                <span id="ragCopyStatus" role="status"></span>
              </div>
              <div class="rag-answer-followups" id="ragAnswerFollowups" role="group" aria-label="建议追问" hidden></div>
            </div>
          </section>
          <div class="rag-composer-area">
            <form class="rag-composer" id="ragComposer">
              <label class="sr-only" for="ragQueryInput">输入研究问题</label>
              <span class="sr-only" id="ragComposerHint">Enter 发送，Shift+Enter 换行</span>
              <textarea id="ragQueryInput" rows="1" placeholder="请输入想要检索的问题…" aria-describedby="ragComposerHint ragComposerError"></textarea>
              <button class="rag-send" id="ragSend" type="submit" aria-label="发送研究问题"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"></path></svg></button>
              <p class="rag-error" id="ragComposerError" role="alert" hidden></p>
            </form>
            <p class="rag-ai-disclaimer">AI 生成的内容仅供参考，请核对引用来源。</p>
          </div>
        </div>
        <aside class="rag-sources" aria-labelledby="ragSourceTitle">
          <header class="rag-source-header"><h2 id="ragSourceTitle">引用结果</h2></header>
          <div class="rag-source-tabs-row" id="ragSourceTabsRow" hidden>
            <button class="rag-source-arrow" type="button" data-rag-scroll="-1" aria-label="向左滚动引用分类" hidden></button>
            <div class="portal-search-type-tabs rag-source-tabs" id="ragSourceTabs" role="group" aria-label="引用类型"></div>
            <button class="rag-source-arrow" type="button" data-rag-scroll="1" aria-label="向右滚动引用分类" hidden></button>
          </div>
          <div class="rag-source-list" id="ragSourceList"></div>
          <nav class="rag-source-pagination" id="ragSourcePagination" aria-label="引用分页" hidden>
            <button class="rag-source-arrow" type="button" data-rag-page="-1" aria-label="上一页"></button>
            <span id="ragSourcePage" aria-live="polite"></span>
            <button class="rag-source-arrow" type="button" data-rag-page="1" aria-label="下一页"></button>
          </nav>
        </aside>
      </div>`;
    bridge.host.append(panel);
    const get = id => panel.querySelector("#" + id);
    let query = "", status = "idle", revision = 0, sourceType = "全部", sources = [], groups = [], lastQuery = "", lastSources = [];
    const sourcePages = new Map();
    const citationNumbers = new Map();
    let followupView = false;
    let highlighted = "", expandedSources = new Set(), copyText = "";
    const timers = new Set();

    function delay(fn, ms) {
      const id = root.setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    }
    function setProcess(currentIndex, mode = "running") {
      const labels = { waiting: "等待中", running: "进行中", complete: "已完成", skipped: "未执行" };
      panel.querySelectorAll("[data-process-step]").forEach(node => {
        const index = Number(node.dataset.processStep), step = PROCESS_STEPS[index];
        const state = mode === "empty" ? index < 2 ? "complete" : "skipped" : mode === "complete" ? "complete" : index < currentIndex ? "complete" : index === currentIndex ? "running" : "waiting";
        node.dataset.state = state;
        node.hidden = state === "waiting";
        const stateLabel = node.querySelector("[data-step-state]");
        stateLabel.textContent = labels[state];
        stateLabel.classList.toggle("sr-only", state === "complete");
        node.querySelector(".rag-process-marker").textContent = state === "complete" ? "✓" : state === "skipped" ? "−" : "";
        const description = node.querySelector("[data-step-description]");
        if (description) {
          if (index === 1 && state === "complete") {
            description.textContent = mode === "empty" ? "本次精选资料中未匹配到相关资料" : interfaceProgress();
          } else if (index === 1 && state === "running") description.textContent = sources.length ? interfaceProgress() : step.description;
          else if (state === "running") typeInto(description, step.description);
          else description.textContent = state === "complete" ? step.description : "";
        }
      });
      panel.querySelectorAll("[data-process-group]").forEach(group => {
        const states = [...group.querySelectorAll("[data-process-step]")].map(node => node.dataset.state);
        const state = states.every(value => value === "complete") ? "complete" : states.every(value => value === "skipped") ? "skipped" : states.some(value => value === "running") ? "running" : "waiting";
        group.dataset.state = state;
        group.hidden = state === "waiting";
        group.querySelector("[data-group-state]").textContent = state === "skipped" ? "未执行 · 暂无可解读资料" : labels[state];
      });
      get("ragStatusSummary").textContent = mode === "empty" ? "已完成检索，暂无相关资料" : mode === "complete" ? "已完成语义检索与 AI 解读" : PROCESS_STEPS[currentIndex].progress;
      if (mode === "complete" || mode === "empty") get("ragStatus").open = false;
    }
    function interfaceProgress() {
      return [...groupByInterface(sources)].map(([type, items]) => `${TAB_LABEL[type]} ${items.length} 条 ✓`).join("、");
    }
    function refreshProgress() {
      const step = panel.querySelector('[data-process-step="1"]');
      const node = step?.querySelector("[data-step-description]");
      if (node && step.dataset.state === "running") node.textContent = interfaceProgress();
    }
    function typeInto(node, text) {
      if (root.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        node.textContent = text;
        return;
      }
      const step = node.closest("[data-process-step]");
      node.textContent = "";
      let cursor = 0;
      const tick = () => {
        if (step.dataset.state !== "running") return;
        cursor += 2;
        node.textContent = text.slice(0, cursor);
        if (cursor < text.length) delay(tick, 20);
      };
      tick();
    }
    function graphMarkup(people) {
      const clean = value => String(value || "").replace(/（示例）|\(示例\)/gu, "").trim();
      const total = Math.min(people.length, 8);
      const viewH = total <= 3 ? 240 : 360;
      const cx = 400, cy = viewH / 2, r = total <= 3 ? 190 : 210;
      const nodes = people.slice(0, total).map((person, index) => {
        const name = clean(person.title);
        if (index === 0) return { name, x: cx, y: cy };
        const angle = (Math.PI * 2 * (index - 1)) / Math.max(total - 1, 1);
        return { name, x: cx + r * Math.cos(angle), y: cy + r * 0.42 * Math.sin(angle) };
      });
      const lines = nodes.slice(1).map((node, index) => `<line x1="${nodes[0].x}" y1="${nodes[0].y}" x2="${node.x}" y2="${node.y}" stroke="${index % 2 ? "#d99a4e" : "#5b74e0"}" stroke-width="1.6" stroke-opacity="0.55"><title>${index % 2 ? "共同专利" : "共同论文"}</title></line>`).join("");
      const circles = nodes.map((node, index) => `<g><circle cx="${node.x}" cy="${node.y}" r="${index === 0 ? 30 : 22}" fill="${index === 0 ? "#5b74e0" : "#fff"}" stroke="${index === 0 ? "#5b74e0" : "#a9b4e0"}" stroke-width="1.4"><title>${index === 0 ? "核心人物" : "关联人物"}</title></circle><text x="${node.x}" y="${node.y + 4}" text-anchor="middle" font-size="10" fill="${index === 0 ? "#fff" : "#3f4858"}">${esc(node.name)}</text></g>`).join("");
      return `<section class="rag-graph" data-rag-graph><header class="rag-graph-head"><strong>关联发现 · ${nodes.length} 位人员</strong><span>共同论文、共同专利</span><button class="rag-graph-toggle" type="button" data-rag-graph-toggle>收起</button></header><div class="rag-graph-body"><svg viewBox="0 0 800 ${viewH}" role="img" aria-label="人员关联图谱">${lines}${circles}</svg></div><div class="rag-legend"><span><i style="border-color:#5b74e0"></i>共同论文</span><span><i style="border-color:#d99a4e"></i>共同专利</span></div></section>`;
    }
    function cancel() {
      revision++;
      timers.forEach(id => root.clearTimeout(id)); timers.clear();
      get("ragSend").disabled = false;
      if (status === "loading") { status = "idle"; query = ""; }
    }
    function citations(ids) {
      return ids.map(id => sources.find(source => source.id === id)).filter(Boolean).map(source => {
        const number = citationNumbers.get(source.id);
        return `<button class="rag-citation" type="button" data-rag-cite="${esc(source.id)}" aria-label="查看引用${number}：${esc(source.title)}">${number}</button>`;
      }).join("");
    }
    function groupByInterface(items) {
      const batches = new Map();
      for (const item of items) {
        const type = sourceInterface(item);
        if (!batches.has(type)) batches.set(type, []);
        batches.get(type).push(item);
      }
      return batches;
    }
    function retrieve(value) {
      const specific = TOPICS.filter(topic => topic.pattern.test(value));
      const general = /人工智能|\bai\b|科研应用|科学研究|研究方向/iu.test(value);
      const selected = specific.length ? specific : general ? TOPICS : [];
      const curated = new Map(selected.flatMap(topic => [topic.paper, topic.patent]).map((id, index) => [id, index]));
      const date = value.match(/(20\d{2})年/u)?.[1];
      const onlyPatents = /只[看要].*专利|仅.*专利/u.test(value);
      const onlyPapers = /只[看要].*论文|仅.*论文/u.test(value);
      const exact = normalize(value);
      const terms = exact.split(/[\s，。？?、]+/u).filter(term => term.length > 1);
      const wantPeople = /学者|专家|人才|研究员|作者/u.test(value);
      const matchedIds = new Set();
      const matched = records.filter(record => {
        const type = sourceInterface(record);
        if (matchedIds.has(record.id) || (date && !sourceDate(record).startsWith(date)) ||
            (onlyPatents && type !== "专利") || (onlyPapers && !PAPER_INTERFACES.has(type))) return false;
        const searchable = normalize(`${record.title} ${sourceText(record)}`);
        const match = curated.has(record.id) || normalize(record.title) === exact ||
          (wantPeople && type === "人才") || terms.some(term => searchable.includes(term));
        if (match) matchedIds.add(record.id);
        return match;
      });
      const titleRank = record => {
        const title = normalize(record.title);
        return title === exact ? 2 : title.includes(exact) ? 1 : 0;
      };
      // Ranked overview and per-interface response order are independent.
      const ranked = [...matched].sort((a, b) => titleRank(b) - titleRank(a) ||
        (curated.get(a.id) ?? curated.size) - (curated.get(b.id) ?? curated.size));
      return { matched, ranked, groups: selected.filter(topic => matchedIds.has(topic.paper) || matchedIds.has(topic.patent)) };
    }
    function orderedSources(type, batches = groupByInterface(sources)) {
      if (type === "全部") return [...sources].sort((a, b) => citationNumbers.get(a.id) - citationNumbers.get(b.id));
      const exact = normalize(query);
      return [...(batches.get(type) || [])].sort((a, b) => Number(normalize(b.title) === exact) - Number(normalize(a.title) === exact));
    }
    function sourcePage(type, batches) {
      const items = orderedSources(type, batches);
      const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
      const page = Math.min(sourcePages.get(type) || 1, pages);
      return { page, pages, visible: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
    }
    function updateSourceArrows() {
      const row = get("ragSourceTabsRow");
      const tabs = get("ragSourceTabs");
      const [previous, next] = row.querySelectorAll("[data-rag-scroll]");
      const firstTab = tabs.firstElementChild;
      const lastTab = tabs.lastElementChild;
      const inset = parseFloat(root.getComputedStyle(tabs).getPropertyValue("--rag-content-inset")) || 0;
      // Measure the labels against the full row so showing arrows doesn't change the threshold.
      const overflow = Boolean(firstTab) &&
        lastTab.getBoundingClientRect().right - firstTab.getBoundingClientRect().left + 2 * inset > row.clientWidth + 1;
      previous.hidden = next.hidden = !overflow;
      previous.disabled = tabs.scrollLeft <= 1;
      next.disabled = tabs.scrollLeft >= tabs.scrollWidth - tabs.clientWidth - 1;
    }
    function renderSources() {
      const batches = groupByInterface(sources);
      if (sourceType !== "全部" && !batches.has(sourceType)) sourceType = "全部";
      const tabs = get("ragSourceTabs");
      const focusedType = tabs.contains(doc.activeElement) ? doc.activeElement.dataset.ragType : null;
      const scrollLeft = tabs.scrollLeft;
      get("ragSourceTabsRow").hidden = !sources.length;
      get("ragSourceTitle").innerHTML = '引用结果' + (sources.length ? '<span>' + sources.length + ' 条</span>' : '');
      tabs.innerHTML = sources.length ? ["全部", ...batches.keys()].map(type => {
        const active = sourceType === type;
        const count = orderedSources(type, batches).length;
        const pressed = ` aria-pressed="${active}"`;
        return `<button class="portal-search-type-tab${active ? " is-active" : ""}" type="button" data-rag-type="${esc(type)}"${pressed}>${esc(/^[中外]文论文$/.test(type)?type:TAB_LABEL[type] || type)} <span>${count}</span></button>`;
      }).join("") : "";
      tabs.scrollLeft = sources.length ? scrollLeft : 0;
      updateSourceArrows();
      if (focusedType) [...tabs.children].find(tab => tab.dataset.ragType === focusedType)?.focus({ preventScroll: true });
      const { page, pages, visible } = sourcePage(sourceType, batches);
      const pagination = get("ragSourcePagination");
      pagination.hidden = pages <= 1;
      get("ragSourcePage").textContent = `第 ${page} / ${pages} 页`;
      const [previous, next] = pagination.querySelectorAll("[data-rag-page]");
      previous.disabled = page <= 1;
      next.disabled = page >= pages;
      get("ragSourceList").innerHTML = visible.length ? visible.map(source => {
        const number = citationNumbers.get(source.id);
        const author = PAPER_INTERFACES.has(sourceInterface(source)) ? names(source.authors) : names(source.applicant);
        const open = expandedSources.has(source.id);

        const abstract = sourceText(source);
        const date = sourceDate(source);
        const label = sourceInterface(source);
        const type = label==="中文论文" || label==="外文论文" ? label : TAB_LABEL[label];
        return `<article class="rag-source-card${highlighted === source.id ? " is-highlighted" : ""}" id="rag-source-${esc(source.id)}" tabindex="-1">
          <div class="rag-source-kicker"><span>${number}</span><span>${esc(type)}</span><time>${esc(date.slice(0,4))}</time></div>
          <button class="rag-source-title" type="button" data-rag-source="${esc(source.id)}" aria-expanded="${open}" aria-controls="rag-source-detail-${esc(source.id)}">${esc(source.title.replace(/（示例）$/u,""))}</button>
          <p class="rag-source-meta">${esc([author,source.source].filter(Boolean).join(" · "))}</p>
          <p class="rag-source-summary">${esc(abstract)}</p>
          <div class="rag-source-detail" id="rag-source-detail-${esc(source.id)}" ${open ? "" : "hidden"}><strong>摘要依据</strong><p>${esc(abstract)}</p><span>${source.type === "专利" ? "公布日期" : "发表日期"}　${esc(date)}</span></div>
        </article>`;

      }).join("") : `<div class="rag-empty"><p>${status === "loading" ? "检索完成后显示引用来源" : sources.length ? "暂无该类型的引用" : "暂无引用资料"}</p></div>`;
    }
    function renderIdle() {
      get("ragAnswerContent").innerHTML = '<div class="rag-empty"><h2>你想了解哪个研究问题？</h2><p>从精选论文与专利中查找资料，聚合分析后形成带引用的解读。</p><div class="rag-followups"><button type="button" data-rag-question="人工智能在科研中的应用有哪些？">人工智能在科研中的应用</button><button type="button" data-rag-question="AI在药物靶点发现中有哪些研究与专利线索？">药物靶点发现的研究线索</button></div></div>';
      get("ragAnswerActions").hidden = true;
      copyText = "";
      get("ragStatus").hidden = true; renderSources();
    }
    function showAnswerActions(note = "", questions = []) {
      const noteElement = get("ragAnswerNote");
      const followups = get("ragAnswerFollowups");
      noteElement.textContent = note;
      noteElement.hidden = !note;
      followups.innerHTML = questions.map(([label, query]) => `<button type="button" data-rag-question="${esc(query)}">${esc(label)}</button>`).join("");
      followups.hidden = !questions.length;
      get("ragCopyStatus").textContent = "";
      get("ragAnswerActions").hidden = false;
      copyText = [get("ragAnswerContent").innerText, note].filter(Boolean).join("\n\n");
    }
    function renderAnswer() {
      const answer = get("ragAnswerContent");
      if (status === "ready" && sourceType !== "全部") {
        const scoped = orderedSources(sourceType);
        const label = TAB_LABEL[sourceType] || sourceType;
        answer.innerHTML = `<p class="rag-intro">以下是 ${scoped.length} 条${esc(label)}资料的摘要。</p><h2>一、${esc(label)}要点</h2><ol class="rag-conclusions">${scoped.map(source => `<li><strong>${esc(source.title)}：</strong>${esc(sourceText(source))}${citations([source.id])}</li>`).join("")}</ol>`;
        showAnswerActions("选择「全部」可返回综合结论。", RESEARCH_FOLLOWUPS.slice(0, 2));
        return;
      }
      if (!sources.length) {
        answer.innerHTML = `<div class="rag-empty"><h2>暂未找到可用于解读的相关资料</h2><p>本次精选资料中没有与“${esc(query)}”匹配的内容，暂不生成结论。可以调整研究问题后重新检索。</p><div class="rag-followups"><button type="button" data-rag-question="人工智能在科研中的应用有哪些？">看看人工智能科研应用</button><button type="button" data-rag-question="AI在多模态材料分析中有哪些应用？">看看多模态材料分析</button></div></div>`;
        get("ragAnswerActions").hidden = true; copyText = ""; return;
      }
      const presentIds = new Set(sources.map(source => source.id));
      const matchedGroups = groups.filter(topic => presentIds.has(topic.paper) || presentIds.has(topic.patent));
      if (!matchedGroups.length) {
        const listHtml = sources.map(source => `<li><strong>${esc(source.title)}：</strong>${esc(sourceText(source) || `${TAB_LABEL[source.type] || source.type}信息，来源：${source.source || "接口返回"}`)}${citations([source.id])}</li>`).join("");
        answer.innerHTML = `<p class="rag-intro">围绕你的问题，以下是基于已检索资料的要点。</p><h2>一、要点</h2><ol class="rag-conclusions">${listHtml}</ol>`;
        showAnswerActions(`本次共 ${sources.length} 条结果，解读依据为摘要。`);
        return;
      }
      const people = sources.filter(source => source.type === "人才");
      const graphBlock = people.length ? graphMarkup(people) : "";
      const paperCount = sources.filter(source => PAPER_INTERFACES.has(sourceInterface(source))).length;
      const patentCount = sources.filter(source => source.type === "专利").length;
      const hasPatent = patentCount > 0;

      const overviewItems = matchedGroups.map(topic => {
        const hasBoth = [topic.paper, topic.patent].every(id => sources.some(source => source.id === id));
        const single = sources.find(source => [topic.paper, topic.patent].includes(source.id));
        const text = hasBoth ? topic.conclusion : sourceText(single);
        return `<li><strong>${esc(topic.title)}：</strong>${esc(text)}${citations([topic.paper, topic.patent])}</li>`;
      }).join("");
      const rows = matchedGroups.map(topic => {
        const paper = sources.some(source => source.id === topic.paper);
        if (!hasPatent) return `<tr><th scope="row">${esc(topic.title)}</th><td>${paper ? esc(topic.paperPoint) + citations([topic.paper]) : "本次未检索到相关论文资料"}</td></tr>`;
        const patent = sources.some(source => source.id === topic.patent);
        return `<tr><th scope="row">${esc(topic.title)}</th><td>${paper ? esc(topic.paperPoint) + citations([topic.paper]) : "本次未检索到相关论文资料"}</td><td>${patent ? esc(topic.patentPoint) + citations([topic.patent]) : "本次未检索到相关专利资料"}</td></tr>`;
      }).join("");
      const relations = hasPatent ? matchedGroups.map(topic => {
        const hasBoth = [topic.paper, topic.patent].every(id => sources.some(source => source.id === id));
        return hasBoth ? `<p><strong>${esc(topic.title)}。</strong>${esc(topic.relation)}${citations([topic.paper, topic.patent])}</p>` : "";
      }).join("") : "";
      const covered = new Set(matchedGroups.flatMap(topic => [topic.paper, topic.patent]));
      const additional = orderedSources("全部").filter(source => !covered.has(source.id));
      const otherResources = additional.length ? `<h2>其他资源线索</h2><ul>${additional.map(source => `<li><strong>${esc(source.title)}：</strong>${esc(sourceText(source) || TAB_LABEL[sourceInterface(source)])}${citations([source.id])}</li>`).join("")}</ul>` : "";

      const evidence = [paperCount && `${paperCount} 篇论文`,patentCount && `${patentCount} 项专利`,additional.length && `${additional.length} 条其他资料`].filter(Boolean).join("、");
      const heading = hasPatent && paperCount ? "论文与专利对照" : hasPatent ? "专利方案" : "论文要点";
      const table = `<table class="rag-comparison"><thead><tr><th>研究方向</th>${paperCount ? "<th>论文研究</th>" : ""}${hasPatent ? "<th>专利方案</th>" : ""}</tr></thead><tbody>${paperCount ? rows : rows.replace(/<td>本次未检索到相关论文资料<\/td>/gu,"")}</tbody></table>`;
      answer.innerHTML = `<h2 class="sk-overview"><svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><path d="M10 2Q11 10 19 11Q11 12 10 21Q9 12 1 11Q9 10 10 2M19 0Q19.5 4 23 5Q19.5 6 19 10Q18 6 14 5Q18 4 19 0M19 15Q19.5 18 23 19Q19.5 19.5 19 23Q18 19.5 15 19Q18 18 19 15"/></svg>AI 总结<span>基于 ${esc(evidence)}</span></h2>
        <ol class="rag-conclusions">${overviewItems}</ol>${graphBlock}
        <h2>${heading}</h2>${table}${relations ? `<h2>进一步分析</h2>${relations}` : ""}${otherResources}`;
      const note = answerLimit(hasPatent);

      showAnswerActions(note, RESEARCH_FOLLOWUPS);
    }
    function classifyFollowup(value) {
      if (/第[一二三四五六七八九十\d]+[篇项个位]|刚(?:才|刚)|上面|上述|作者(?:是)?谁|谁(?:是)?作者/u.test(value)) return "reference";
      if (/只(?:看|要|显示)|筛选|仅看|20\d{2}\s*年/u.test(value)) return "filter";
      return "fresh";
    }
    function renderOutOfScope(value) {
      cancel(); query = value; status = "empty"; sourceType = "全部"; sources = []; groups = []; lastQuery = ""; lastSources = []; sourcePages.clear(); citationNumbers.clear();
      get("ragQuestionTitle").textContent = query;
      get("ragUserMessage").hidden = false;
      get("ragStatus").hidden = true;
      renderSources();
      const chips = [["练仿真", "有哪些可用的仿真资源？"], ["搜论文", "人工智能在科研中的应用有哪些论文？"], ["找专家", "人工智能领域有哪些专家？"], ["看战略", "人工智能相关的战略报告有哪些？"]];
      const answer = get("ragAnswerContent");
      answer.setAttribute("aria-busy", "false");
      answer.innerHTML = `<div class="rag-empty rag-oos"><h2>这个问题超出了当前 AI 搜索的范围</h2><p>当前仅支持以下四类内容，请就这些范围提问：</p><div class="rag-followups">${chips.map(([label, sample]) => `<button type="button" data-rag-prefill="${esc(sample)}">${esc(label)}</button>`).join("")}</div><p class="rag-oos-note">本次未调用检索接口与解读模型。</p></div>`;
      get("ragAnswerActions").hidden = true; copyText = "";
    }
    function renderReference(value) {
      const match = value.match(/第([一二三四五六七八九十\d]+)[篇项个位]/u);
      let index = 1;
      if (match) {
        const token = match[1];
        index = /^\d+$/u.test(token) ? Number(token) : "一二三四五六七八九十".split("").indexOf(token) + 1;
      }
      const item = lastSources.find(source => citationNumbers.get(source.id) === index);
      sources=item ? [item] : []; sourcePages.clear(); sourceType="全部"; renderSources();
      get("ragQuestionTitle").textContent = value;
      get("ragUserMessage").hidden = false;
      get("ragStatus").hidden = true;
      const answer = get("ragAnswerContent");
      answer.setAttribute("aria-busy", "false");
      if (!item) {
        answer.innerHTML = `<p class="rag-intro">上一轮结果中没有第 ${index} 条，请从已展示的引用中选择。</p>`;
      } else {
        const author = PAPER_INTERFACES.has(sourceInterface(item)) ? names(item.authors) : names(item.applicant);
        answer.innerHTML = `<p class="rag-intro">追问：基于上一轮检索结果，未重新检索。</p><h2>第 ${index} 条引用</h2><p class="rag-source-summary"><strong>${esc(item.title)}</strong></p><p>${author ? "作者/申请人：" + esc(author) + "。" : ""}来源：${esc(item.source || item.type)}。${esc(sourceText(item))}${citations([item.id])}</p>`;
      }
      showAnswerActions();
    }
    function applyFilter(value) {
      const year = value.match(/(20\d{2})\s*年/u)?.[1];
      const typeOnly = /专利/u.test(value) ? "专利" : /论文/u.test(value) ? "论文" : /专家|人才/u.test(value) ? "人才" : "";
      let filtered = lastSources.slice();
      const labels = [];
      if (year) { filtered = filtered.filter(source => sourceDate(source).startsWith(year)); labels.push(year + " 年"); }
      if (typeOnly) { filtered = filtered.filter(source => typeOnly === "论文" ? PAPER_INTERFACES.has(sourceInterface(source)) : sourceInterface(source) === typeOnly); labels.push(TAB_LABEL[typeOnly] || typeOnly); }
      sources = filtered; sourceType = "全部"; sourcePages.clear();
      get("ragQuestionTitle").textContent = value;
      get("ragUserMessage").hidden = false;
      get("ragStatus").hidden = true;
      renderSources();
      const answer = get("ragAnswerContent");
      answer.setAttribute("aria-busy", "false");
      answer.innerHTML = `<p class="rag-intro">已在上一轮结果中筛选：${esc(labels.join("、"))}，命中 ${filtered.length} 条，未重新检索。</p>${filtered.length ? `<h2>筛选结果</h2><ol class="rag-conclusions">${filtered.map(source => `<li><strong>${esc(source.title)}：</strong>${esc(sourceText(source))}${citations([source.id])}</li>`).join("")}</ol>` : `<p>上一轮结果中没有符合条件的条目，可以调整筛选条件或重新检索。</p>`}`;
      showAnswerActions();
    }
    function submit(rawQuery,force=false) {
      const raw = String(rawQuery || "").trim();
      const timeoutMode = /超时演示/u.test(raw);
      const value = raw.replace(/超时演示/gu, "").replace(/\s+/gu, " ").trim();
      if (!value) { renderIdle(); return Promise.resolve(false); }
      if (OUT_OF_SCOPE.test(value)) { renderOutOfScope(value); return Promise.resolve(true); }
      if (!force && status === "ready" && lastQuery && value !== lastQuery) {
        const kind = classifyFollowup(value);
        if (kind === "reference") { followupView=true; renderReference(value); return Promise.resolve(true); }
        if (kind === "filter") { followupView=true; applyFilter(value); return Promise.resolve(true); }
      }
      if (!force && !followupView && query === value && ["ready", "loading", "empty"].includes(status)) return Promise.resolve(true);
      cancel(); followupView=false; query = value; status = "loading"; sourceType = "全部"; sources = []; groups = []; highlighted = ""; expandedSources.clear();
      sourcePages.clear();
      citationNumbers.clear();
      const retrieved = retrieve(query);
      const willReturn = record => !timeoutMode || sourceInterface(record) !== "专利";
      const batches = [...groupByInterface(retrieved.matched.filter(willReturn)).values()];
      retrieved.ranked.filter(willReturn).forEach((source, index) => citationNumbers.set(source.id, index + 1));
      groups = retrieved.groups;
      const ticket = revision;
      const stillLoading = () => ticket === revision && status === "loading";
      get("ragQuestionTitle").textContent = query;
      get("ragUserMessage").hidden = false; panel.querySelector(".rag-answer-scroll").scrollTop = 0;
      get("ragQueryInput").value = "";
      get("ragComposerError").hidden = true;
      get("ragStatus").hidden = false; get("ragStatus").open = true;
      setProcess(0);
      get("ragAnswerContent").setAttribute("aria-busy", "true");
      get("ragAnswerContent").innerHTML = '<div class="rag-loading" role="status"><p>正在整理与你的问题相关的资料</p><div class="rag-skeleton"></div><div class="rag-skeleton"></div><div class="rag-skeleton"></div></div>';
      get("ragAnswerActions").hidden = true; get("ragCopyStatus").textContent = "";
      renderSources();
      delay(() => { if (stillLoading()) setProcess(1); }, 900);
      if (!batches.length) {
        delay(() => {
          if (!stillLoading()) return;
          status = "empty";
          setProcess(-1, "empty");
          get("ragAnswerContent").setAttribute("aria-busy", "false");
          renderAnswer();
          renderSources();
        }, 1200);
        return Promise.resolve(true);
      }
      // The prototype delivers matching interfaces in successive response batches.
      const interval = Math.min(300, 600 / Math.max(1, batches.length - 1));
      batches.forEach((batch, index) => delay(() => {
        if (!stillLoading()) return;
        sources = sources.concat(batch);
        renderSources();
        refreshProgress();
      }, 1200 + index * interval));
      delay(() => { if (stillLoading()) setProcess(2); }, timeoutMode ? 3000 : 1800);
      delay(() => { if (stillLoading()) setProcess(3); }, timeoutMode ? 3300 : 2400);
      delay(() => {
        if (!stillLoading()) return;
        status = "ready";
        setProcess(-1, "complete");
        lastQuery = query;
        lastSources = orderedSources("全部");
        get("ragAnswerContent").setAttribute("aria-busy", "false");
        renderAnswer();
        renderSources();
      }, timeoutMode ? 3800 : 3000);
      return Promise.resolve(true);
    }
    function validateAndSubmit() {
      const input = get("ragQueryInput"), value = input.value.trim();
      const message = !value ? "请输入研究问题。" : [...value].length > 200 ? "研究问题最多200个字符，请缩短后重试。" : !/[A-Za-z0-9\u3400-\u9fff]/u.test(value) ? "研究问题需包含文字或数字。" : "";
      get("ragComposerError").textContent = message; get("ragComposerError").hidden = !message;
      if (message) { input.focus(); return; }
      bridge.onSubmit(value);
    }
    get("ragComposer").addEventListener("submit", event => { event.preventDefault(); validateAndSubmit(); });
    get("ragQueryInput").addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); validateAndSubmit(); } });
    get("ragSourceTabs").addEventListener("scroll", updateSourceArrows, { passive: true });
    if (root.ResizeObserver) new root.ResizeObserver(updateSourceArrows).observe(get("ragSourceTabsRow"));
    else root.addEventListener("resize", updateSourceArrows);
    panel.addEventListener("click", async event => {
      const cite = event.target.closest("[data-rag-cite]");
      if (cite) {
        const source = sources.find(item => item.id === cite.dataset.ragCite); if (!source) return;
        if (sourceType !== "全部" && sourceInterface(source) !== sourceType) sourceType = "全部";
        const index = orderedSources(sourceType).findIndex(item => item.id === source.id);
        sourcePages.set(sourceType, Math.floor(index / PAGE_SIZE) + 1);
        highlighted = source.id;
        expandedSources.add(source.id);
        if (status === "ready" && !cite.closest(".sk-output") && !followupView) renderAnswer();
        renderSources();
        const card = get("rag-source-" + source.id); card?.scrollIntoView({ behavior: "auto", block: "nearest" }); card?.focus({ preventScroll: true }); return;
      }
      const tab = event.target.closest("[data-rag-type]");
      if (tab) {
        sourceType = tab.dataset.ragType;
        renderSources();
        get("ragSourceList").scrollTop = 0;
        if (status === "ready") { renderAnswer(); panel.querySelector(".rag-answer-scroll").scrollTop=0; }
        return;
      }
      const pageButton = event.target.closest("[data-rag-page]");
      if (pageButton) {
        const { page, pages } = sourcePage(sourceType);
        const next = page + Number(pageButton.dataset.ragPage);
        if (next < 1 || next > pages) return;
        sourcePages.set(sourceType, next);
        renderSources();
        get("ragSourceList").scrollTop = 0;
        if (status === "ready" && sourceType !== "全部") renderAnswer();
        if (pageButton.disabled) get("ragSourcePagination").querySelector("button:not(:disabled)")?.focus();
        return;
      }
      const scrollButton = event.target.closest("[data-rag-scroll]");
      if (scrollButton) {
        const tabs = get("ragSourceTabs");
        const behavior = root.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
        tabs.scrollBy({ left: Number(scrollButton.dataset.ragScroll) * Math.max(80, tabs.clientWidth - 48), behavior });
        return;
      }
      if (event.target.closest("[data-rag-graph-toggle]")) {
        const graph = panel.querySelector("[data-rag-graph]");
        const body = graph?.querySelector(".rag-graph-body");
        const legend = graph?.querySelector(".rag-legend");
        if (!body) return;
        const collapsed = body.hidden;
        body.hidden = !collapsed;
        if (legend) legend.hidden = !collapsed;
        event.target.closest("[data-rag-graph-toggle]").textContent = collapsed ? "收起" : "展开";
        return;
      }
      const sourceButton = event.target.closest("[data-rag-source]");
      if (sourceButton) {
        const id = sourceButton.dataset.ragSource;
        if (expandedSources.has(id)) expandedSources.delete(id); else expandedSources.add(id);
        const open = expandedSources.has(id); sourceButton.setAttribute("aria-expanded", String(open)); get("rag-source-detail-" + id).hidden = !open; return;
      }
      const prefill = event.target.closest("[data-rag-prefill]");
      if (prefill) {
        const input = get("ragQueryInput");
        input.value = prefill.dataset.ragPrefill; input.dispatchEvent(new Event("input"));
        input.focus();
        return;
      }
      const followup = event.target.closest("[data-rag-question]");
      if (followup) { bridge.onSubmit(followup.dataset.ragQuestion); return; }
      if (event.target.closest("[data-rag-copy]")) {
        try { await root.navigator.clipboard.writeText(copyText); get("ragCopyStatus").textContent = "已复制回答"; }
        catch (_) { get("ragCopyStatus").textContent = "浏览器未允许复制，可选中回答内容复制。"; }
      }
    });
    renderIdle();

    // 引用编号以检索时的排序为准。筛选追问改变本轮范围，翻页和查阅分类不改变。
    function answerLimit(hasPatent) {
      return hasPatent ? "结论基于资料摘要，专利方案的实际效果仍需验证。" : "结论基于本轮资料摘要。";
    }
    function snapshot() {
      return { query, status, sourceType, followupView,
        sources: orderedSources("全部").map(source => {
          const kind = sourceInterface(source);
          const people = list => (list || []).map(x => typeof x === "string" ? x : x.name).filter(Boolean);
          return {
            id:source.id, number:citationNumbers.get(source.id), type:kind, isPaper:PAPER_INTERFACES.has(kind), isPatent:kind==="专利",
            title:source.title, abstract:sourceText(source), year:sourceDate(source).slice(0,4), date:sourceDate(source),
            authors:people(source.authors), applicant:people(source.applicant), journal:source.source || "", tags:source.domainTags || source.tags || []
          };
        }),
        // 对照表中的论文和专利要点与对应资料的 ID 一同传递，保留各自的引用。
        topics: groups.map(({title,paper,patent,conclusion,relation,paperPoint,patentPoint}) => ({
          title,paper,patent,conclusion,relation,paperPoint,patentPoint,
          limit:answerLimit(sources.some(s => sourceInterface(s) === "专利"))
        }))
      };
    }
    return Object.freeze({ submit, cancel, input:get("ragQueryInput"), title:get("ragQuestionTitle"), snapshot, classifyFollowup });

  }
  root.PortalAiRagSearch = Object.freeze({ create });
})(typeof window !== "undefined" ? window : globalThis);
