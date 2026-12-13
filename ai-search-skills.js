/* AI 搜索结果页：选择技能。只展示本人已安装的技能，添加入口统一跳转至技能广场。
   只在 AI 搜索结果页提供，首页不提供。
   原型演示：技能清单和安装状态是示例数据，只保存在本机浏览器，不连接真实的 SkillHub。 */
(function (root) {
  "use strict";

  // 地址由 SkillHub 提供。仅使用独立技能广场入口，不在门户展示全量目录。
  const SKILLHUB_MARKET_URL = "";
  const STORE_KEY = "portal.ai-search.skills.installed.preview.v3";

  const doc = root.document;
  const reducedMotion = () => root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const ICONS = {
    spark: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/>',
    doc: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h7"/>',
    ppt: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8.5 20h7"/><path d="M7 12l3-3 2.5 2.5L16 8l1.5 1.5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6"/>',
    trend: '<path d="M4 19h16"/><path d="M4 15l5-5 4 4 7-8"/><path d="M15 6h5v5"/>',
    data: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
    external: '<path d="M13 5h6v6"/><path d="M19 5l-9 9"/><path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
    download: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    retry: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    "chevron-left": '<path d="M15 5l-7 7 7 7"/>',
    "chevron-right": '<path d="M9 5l7 7-7 7"/>'
  };
  const icon = (name, size = 16) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.spark}</svg>`;

  const fileStem = q => (q || "研究资料").replace(/[\\/:*?"<>|？\n]/gu,"").trim().slice(0,46) || "研究资料";
  const authorText = s => (s.isPatent ? s.applicant : s.authors).join("、");
  const cite = s => `<button class="rag-citation" type="button" data-rag-cite="${esc(s.id)}" aria-label="查看引用${s.number} ${esc(s.title)}">${s.number}</button>`;
  const reference = s => [authorText(s),`${s.title}[${s.isPatent?"P":s.isPaper?"J":s.type==="报告"?"R":"EB/OL"}]`,s.journal,s.date].filter(Boolean).join(". ")+".";
  function groupThemes(sources, topics) {
    const groups = [];
    const rest = new Map(sources.map(s => [s.id,s]));
    for (const topic of topics) {
      const matches = [topic.paper,topic.patent].map(id => rest.get(id)).filter(Boolean);
      if (!matches.length) continue;
      matches.forEach(s => rest.delete(s.id));
      const pair = matches.length === 2;
      groups.push({
        title:topic.title, items:matches, text:pair ? topic.conclusion : matches[0].abstract || matches[0].title,
        note:pair ? topic.relation : "", limit:topic.limit,
        evidence:matches.map(s => (s.id===topic.paper ? topic.paperPoint : topic.patentPoint) || s.abstract || s.title)
      });
    }
    const other = new Map();
    for(const s of rest.values()) {
      if(!other.has(s.type)) other.set(s.type,[]);
      other.get(s.type).push(s);
    }
    for(const [title,items] of other) {
      groups.push({title,items,extra:true,evidence:items.map(s => s.abstract || s.title)});
    }
    return groups;
  }
  function buildReview(sources,context){
    const themes=context.themes;
    const refs=themes.map(t=>{
      const body=t.extra ? t.items.map((s,i)=>`<p>${esc(t.evidence[i])}${cite(s)}</p>`).join("")
        : esc(t.text)+t.items.map(cite).join("")+(t.note?`<p>${esc(t.note)}</p>`:"");
      return `<li><strong>${esc(t.title)}</strong>　${body}</li>`;
    }).join("");
    return `<h3 data-sk-heading>${esc(fileStem(context.query))} · 文献综述</h3>
      <p>本综述依据 ${esc(context.scope)}，围绕${themes.map(t=>esc(t.title)).join("、")}梳理相关研究。</p>
      <ol class="sk-points">${refs}</ol>
      <h3>参考文献</h3><ol class="sk-refs">${sources.map(s=>`<li>${cite(s)} ${esc(reference(s))}</li>`).join("")}</ol>`;
  }
  function deckSlides(sources, context) {
    const {themes,query,scope}=context;
    const compact=(text,limit=49)=>{
      const chars=Array.from(String(text || "").replace(/\s+/gu," ").trim());
      return chars.length>limit ? chars.slice(0,limit-1).join("")+"…" : chars.join("");
    };
    const refs=items=>items.map(s=>"["+s.number+"]").join(" ");
    const slides=[{kind:"cover",title:"研究进展汇报",points:[compact(query,58),scope]}];
    // 每页最多三条双行要点，较短的末行可以一并排下。预览与下载使用同一组页。
    function pages(title,points) {
      const batches=[];
      for(let i=0;i<points.length;) {
        const size=points.length-i===4 && points[i+3].length<=28 ? 4 : 3;
        batches.push(points.slice(i,i+size));
        i+=size;
      }
      batches.forEach((points,i)=>slides.push({kind:"content",title:batches.length>1 ? title+" · "+(i+1)+"/"+batches.length : title,points}));
    }
    const main=themes.filter(t=>!t.extra);
    pages("研究概览",themes.map(t=>t.extra ? t.title+" · "+t.items.length+" 条资料" : t.title+"　"+refs(t.items)));
    for(const t of themes){
      const points=t.items.map((s,i)=>compact(t.evidence[i])+" "+refs([s]));
      if(t.note) points.push(compact(t.note,44)+" "+refs(t.items));
      pages(t.title,points);
    }
    // 对应正文“AI 总结”的概览结论。补充资料按各自摘要逐条说明，不合并为一条结论。
    const conclusions=main.map(t=>compact(t.text,44)+" "+refs(t.items));
    if(!main.length) conclusions.push(scope+"，共 "+sources.length+" 条资料。");
    conclusions.push(main[0]?.limit || "本轮仅汇总了检索到的资料摘要。");
    pages(main.length ? "主要结论" : "资料范围",conclusions);
    pages("参考资料",sources.map(s=>refs([s])+" "+compact([s.title,s.year].filter(Boolean).join(" · "),51)));
    return slides;
  }

  // 一页幻灯片。尺寸跟着所在容器的宽度缩放，缩略图和大图共用这一段
  function slideHtml(slide, index) {
    const kicker = slide.kind === "cover" ? "深圳国际科技信息中心" : slide.kind === "end" ? "" : String(index + 1).padStart(2, "0");
    return `<div class="sk-slide is-${slide.kind}"><span class="sk-slide-kicker">${kicker}</span><h5>${esc(slide.title)}</h5><ul>${slide.points.map((point, order) => `<li><i>${order + 1}</i><span>${esc(point)}</span></li>`).join("")}</ul></div>`;
  }

  function deckThumbnails(slides) {
    const picks = [...new Set([0, 1, 2, 3, slides.findIndex(s=>s.title.startsWith("主要结论"))])].filter(n => slides[n]);
    return `<div class="sk-deck">${picks.map(index => `<button class="sk-deck-thumb" type="button" data-sk-deck-open="${index}" title="第 ${index + 1} 页：${esc(slides[index].title)}">${slideHtml(slides[index], index)}</button>`).join("")}</div>
      <p class="sk-deck-more">共 ${slides.length} 页，点任意一页翻看全部</p>`;
  }

  function buildReferences(sources) {
    return `<p>按 GB/T 7714 整理本轮 ${sources.length} 条引用，复制后可以直接贴进稿件。</p>
      <ol class="sk-refs">${sources.map(source => `<li>[${source.number}] ${esc(reference(source))}</li>`).join("")}</ol>`;
  }

  function buildReading(sources) {
    const papers = sources.filter(source => source.isPaper).slice(0, 3);
    return papers.map((paper, index) => {
      const clauses = String(paper.abstract || "").split(/[，,]/u).map(part => part.replace(/。$/u, "")).filter(Boolean);
      // 摘要只有两段时，第二段算主要做法，结论写成提示，不替原文编结论
      const method = clauses.length > 2 ? clauses.slice(1, -1).join("，") : clauses[1] || "见原文";
      const conclusion = clauses.length > 2 ? clauses[clauses.length - 1] : "摘要里没有单独给出结论，建议阅读全文核对";
      return `<article class="sk-note"><h4>${index + 1}. ${esc(paper.title)}${cite(paper)}</h4><dl>
        <dt>研究问题</dt><dd>${esc(clauses[0] || "见原文")}</dd>
        <dt>主要做法</dt><dd>${esc(method)}</dd>
        <dt>结论</dt><dd>${esc(conclusion)}</dd>
        <dt>可追读</dt><dd>${esc(paper.journal)}，${esc(paper.date)}；作者 ${esc(authorText(paper))}</dd></dl></article>`;
    }).join("");
  }

  // 以下为原型中的 Agent 返回示例。展示层只读取内容块，不按技能名判断结果。
  const textPart = html => ({type:"text",html});
  const tablePart = (headers,rows) => ({type:"table",headers,rows});
  const filePart = (format, options={}) => ({type:"file",format,...options});
  const imagePart = () => ({type:"image",format:"PNG",title:"本轮资料的年份分布"});
  const sourceTable = sources => tablePart(["编号","资料名称","类型","日期"],
    sources.map(s=>[s.number,s.title,s.type,s.date]));

  function buildTrend(sources) {
    const types = new Map(), years = new Map();
    for (const s of sources) {
      types.set(s.type,(types.get(s.type)||0)+1);
      const year=s.year||s.date.slice(0,4);
      if(/^\d{4}$/u.test(year))years.set(year,(years.get(year)||0)+1);
    }
    const peak=Math.max(0,...years.values());
    const peakYears=[...years].filter(([,n])=>n===peak).map(([y])=>y+" 年").sort();
    const summary=years.size>1 ? `其中 ${peakYears.join("、")} 的资料最多（${peak} 条）。` : "";
    return [
      textPart(`<p>本轮共 ${sources.length} 条资料。${summary}以下统计仅反映本轮检索结果。</p>`),
      imagePart(),
      tablePart(["资料类型","条数"],[...types])
    ];
  }

  function buildClean(sources) {
    const missingYear = sources.filter(s=>!/^\d{4}$/u.test(s.year||s.date.slice(0,4))).length;
    const missingAuthor = sources.filter(s=>!authorText(s)).length;
    return [
      textPart(`<p>已检查本轮 ${sources.length} 条资料，检查结果如下。</p>`),
      tablePart(["检查项","结果","处理"],[
        ["重复记录","0 条","无需处理"],
        ["缺少发表或公开年份",missingYear+" 条",missingYear?"标记为待补充":"无需处理"],
        ["缺少作者或申请人",missingAuthor+" 条",missingAuthor?"标记为待补充":"无需处理"],
        ["来源、日期字段格式不一致","0 条","已统一"]
      ]),
      filePart("Excel")
    ];
  }

  function buildLinks(sources,context) {
    return context.themes.slice(0,3).map(t=>{
      const link=new URL(root.location.href);
      link.search="";
      link.hash="";
      link.searchParams.set("query",t.title);
      link.searchParams.set("mode","关键词");
      return {type:"link",name:t.title,url:link.href,description:"在门户中查看该主题的相关资料"};
    });
  }
  // 演示选项只模拟下一次发送的第一项返回，真实技能列表、选择和发送仍走原流程。
  const examples = {
    text:["纯文本", (s,c)=>[textPart(buildReview(s,c))]],
    table:["表格", s=>[sourceTable(s)]],
    image:["图片", ()=>[imagePart()]],
    file:["演示文稿", ()=>[filePart("PPT")]],
    link:["链接", buildLinks],
    multiple:["多个文件", (s,c)=>[textPart(`<p>本轮包含${esc(c.scope)}。涉及的主题包括${c.themes.map(t=>esc(t.title)).join("、")}。</p>`),
      filePart("Word",{name:`${fileStem(c.query)}_汇报摘要.docx`,title:"汇报摘要"}),filePart("PPT")]],
    mixed:["组合结果", buildClean],
    preview:["预览不可用", ()=>[filePart("PPT",{noPreview:true})]],
    partial:["部分文件保存失败", (s,c)=>[textPart(buildReview(s,c)),filePart("Word",{saveError:true})]],
    storage:["文件保存失败", ()=>[filePart("PPT",{saveError:true})]],
    unsuitable:["不适用本次任务"],
    missing:["输入条件不足"],
    unknown:["无法判断原因"],
    empty:["未返回有效内容", ()=>[]],
    failed:["执行失败"]
  };

  function fallbackText(kind,name,required) {
    switch(kind){
      case "unsuitable": return `「${name}」不适用于本次 AI 搜索。请换一个技能处理本轮结果。`;
      case "missing": return required
        ? `使用「${name}」需要${required}。本轮资料中没有${required}，请调整检索问题后再试。`
        : `本轮资料暂不满足「${name}」的使用条件。请调整检索问题后再试，或更换技能。`;
      case "unknown": return `「${name}」暂时无法处理本轮搜索结果。请调整检索问题，或更换技能。`;
      case "empty": return `「${name}」没有返回可展示的内容。请重试或更换技能。`;
      case "storage": return `「${name}」生成的文件未能保存。请重试。`;
      default: return `「${name}」执行失败，请重试。`;
    }
  }

  // ---------- 本地示例技能与输出模板。列表仅使用本人的安装记录 ----------
  const CATALOG = [
    {
      code: "SKILL202611270018", name: "文献综述", icon: "doc", tint: "blue", version: "V3", tags: ["文献", "写作"], category: "文献阅读",
      description: "按主题梳理研究进展，附引用和参考文献", installed: true,
      about: "基于 AI 搜索本轮的引用结果，按研究主题归纳论文与专利的观点，生成一篇带引用编号的短综述，可以复制，也可以下载 Word。",
      output: "含主要进展、研究依据和参考文献的综述",
      steps: ["读取资料", "按主题归纳观点", "生成综述"],
      stepNotes: count => [`读取本轮 ${count} 条资料和 AI 总结`, "论文与专利按研究主题配对", "逐条核对引用编号，生成参考文献"],
      done: count => `已生成综述，含 ${count} 条参考文献`,
      build: (s,c)=>[textPart(buildReview(s,c)),filePart("Word")]
    },
    {
      code: "SKILL202611280031", name: "汇报PPT", icon: "ppt", tint: "purple", version: "V1", tags: ["汇报", "PPT"], category: "写作汇报",
      description: "将主要结论和引用做成可翻页的演示文稿", installed: true,
      about: "把 AI 搜索本轮的综合结论和引用结果做成一份汇报 PPT，自动生成封面、资料概况、研究线索和结论页。不重新检索。",
      output: "可翻页预览和下载的 .pptx 文件",
      steps: ["读取资料", "搭建页面", "生成 PPT 文件"],
      stepNotes: count => [`读取本轮 ${count} 条资料和 AI 总结`, "按研究概览、主题、结论和参考资料组织页面", "生成可下载的 .pptx 文件"],
      done: () => "已生成汇报 PPT",
      build: ()=>[filePart("PPT")]
    },
    {
      code: "SKILL202611280047", name: "参考文献导出", icon: "list", tint: "teal", version: "V2", tags: ["引用", "导出"], category: "写作汇报",
      description: "按 GB/T 7714 整理本轮引用的参考文献", installed: false,
      about: "把本轮引用的论文、专利按 GB/T 7714 格式整理成参考文献列表，可以复制，也可以导出 Word。",
      output: "和页面引用编号一致的参考文献列表",
      steps: ["读取资料", "按 GB/T 7714 排版", "生成参考文献列表"],
      stepNotes: count => [`读取本轮 ${count} 条资料`, "论文按 [J]、专利按 [P] 排版", "核对作者、来源和年份"],
      done: count => `已生成参考文献列表，共 ${count} 条`,
      build: s=>[textPart(buildReferences(s)),filePart("Word")]
    },
    {
      code: "SKILL202612010012", name: "论文精读", icon: "book", tint: "amber", version: "V1", tags: ["文献", "阅读"], category: "文献阅读",
      description: "逐篇精读引用结果，输出阅读笔记", installed: false,
      about: "对本轮引用中的论文逐篇精读，按研究问题、主要做法、结论、可追读四个部分输出阅读笔记。",
      output: "每篇论文一份阅读笔记，最多 3 篇",
      steps: ["读取资料", "逐篇提炼问题、做法与结论", "生成阅读笔记"],
      stepNotes: count => [`读取本轮 ${count} 条资料，其中选论文，最多 3 篇`, "逐篇提炼研究问题、主要做法和结论", "整理成阅读笔记"],
      done: () => "已生成阅读笔记，最多 3 篇",
      required: "论文", check: sources=>!sources.some(s=>s.isPaper)?"missing":"",
      build: s=>[textPart(buildReading(s)),filePart("Word")]
    },
    {
      code: "SKILL202612020005", name: "研究趋势分析", icon: "trend", tint: "rose", version: "V1", tags: ["趋势", "分析"], category: "数据处理",
      description: "统计本轮引用的年份和类型分布，生成趋势图", installed: false,
      about: "统计本轮引用的发表年份和类型分布，生成趋势图，并说明可以继续检索的方向。",
      output: "趋势图（PNG）和一段说明",
      steps: ["读取资料", "统计年份和类型分布", "生成趋势图"],
      stepNotes: count => [`读取本轮 ${count} 条资料的年份和类型`, "按发表或公开年份、资料类型统计", "生成趋势图和一段说明"],
      done: () => "已生成趋势图和一段说明",
      build: buildTrend
    },
    {
      code: "SKILL202611270062", name: "数据清洗助手", icon: "data", tint: "teal", version: "V2", tags: ["数据清洗", "Python"], category: "数据处理",
      description: "整理资料明细，检查缺失字段并导出表格", installed: false,
      about: "检查检索结果的字段完整性，统一来源和日期格式，输出清洗后的表格和数据质量报告。",
      output: "清洗后的表格（.xlsx）和数据质量报告",
      steps: ["读取资料", "检查字段并统一格式", "生成表格和质量报告"],
      stepNotes: count => [`读取本轮 ${count} 条记录`, "统一来源、日期字段的格式，去重", "生成 .xlsx 文件和质量报告"],
      done: () => "已生成 .xlsx 表格和质量报告",
      build: buildClean
    }
  ];
  const getSkill = code => CATALOG.find(skill => skill.code === code) || null;

  // 原型按账号隔离示例数据。数组顺序模拟已安装接口按安装时间倒序返回。
  const params = new URLSearchParams(root.location.search);
  const identity = root.PortalSearchRecommend;
  const loggedIn = () => Boolean(identity?.snapshot().userId);
  const offline = params.get("hub")==="offline";
  const emptyDemo = params.get("skills")==="empty";
  const storeKey = () => `${STORE_KEY}.${identity?.snapshot().userId || "guest"}${emptyDemo?".empty":""}`;
  function defaultInstalled(){
    return new Set(emptyDemo?[]:CATALOG.filter(s=>s.installed).map(s=>s.code));
  }
  function loadInstalled(){
    if(!loggedIn() || offline)return new Set();
    try{
      const codes=JSON.parse(root.localStorage.getItem(storeKey())||"null");
      if(Array.isArray(codes))return new Set(codes.filter(code=>getSkill(code)));
    }catch{}
    return defaultInstalled();
  }
  function refreshInstalled(){
    if(!loggedIn() || offline)return;
    const next=loadInstalled();
    const changed=[...next].join(",")!==[...installed].join(",");
    if(!changed)return;
    installed=next;
    const removed=selectedCodes.filter(code=>!installed.has(code));
    if(removed.length){
      selectedCodes=selectedCodes.filter(code=>installed.has(code));
      toast(`已取消安装「${removed.map(c=>getSkill(c).name).join("、")}」，已从选择中移除`);
    }
    renderEntry();
    if(panelOpen)renderPanel(true);
  }
  function watchEntry(){
    let user=identity?.snapshot().userId;
    identity?.subscribe(()=>{
      const current=identity.snapshot().userId;
      if(current===user)return;
      user=current;
      closePanel();
      clearRun();
      hideToast();
      selectedCodes=[];
      installed=loadInstalled();
      renderEntry();
    });
    // 回到当前标签页时重新取本人安装列表，不重载搜索结果，也不自动选择新技能。
    const onReturn=()=>{
      if(!doc.hidden && workspace.closest("#searchResultsPage.is-ai:not([hidden])"))refreshInstalled();
    };
    doc.addEventListener("visibilitychange",onReturn);
    root.addEventListener("focus",onReturn);
    root.addEventListener("pageshow",onReturn);
    root.addEventListener("storage",event=>{if(event.key===storeKey() || !event.key)onReturn();});
    new ResizeObserver(fitPanel).observe(composer.parentElement);
    root.addEventListener("resize",fitPanel);
  }
  function goToSkillHub(){
    if(!loggedIn())return login();
    if(!SKILLHUB_MARKET_URL){
      const tip=panel.querySelector(".sk-tip");
      tip.textContent="技能广场地址暂未配置";
      return;
    }
    // 由统一用户中心复用登录态，无需将用户信息或搜索内容拼入地址。
    root.open(SKILLHUB_MARKET_URL,"_blank","noopener,noreferrer");
  }

  // ---------- 运行时的状态 ----------
  let rag = null;          // 页面里原来的 AI 搜索对象（已换成下面的包装）
  let workspace = null;    // .ai-rag-workspace
  let composer = null, input = null, chips = null, bar = null, panel = null, filterInput = null, turnTag = null;
  let installed = loadInstalled();
  let selectedCodes = [];
  let panelOpen = false, slash = null, composing = false, filter = "", items = [], activeIndex = -1;
  let runToken = 0;        // 每次执行加一，用来丢弃过期的定时器
  let timers = new Set();
  let toastNode = null, toastTimer = 0;

  const selectedSkills = () => selectedCodes.map(getSkill).filter(Boolean);

  function later(fn, ms) {
    const id = root.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  }

  function clearTimers() {
    timers.forEach(id => root.clearTimeout(id));
    timers.clear();
  }

  // ---------- 入口 ----------
  function init() {

    rag = root.__ragSearch;
    workspace = doc.querySelector(".ai-rag-workspace");
    if (!rag || !workspace) return;
    buildComposer();
    buildPanel();
    buildTurnTag();
    clearOrphanedFiles();
    buildDemoNote();
    watchEntry();
    hookRag();
    bindEvents();
    renderEntry();

    // 检索开始、结束时更新输入框的提示文字
    new MutationObserver(renderEntry).observe(doc.getElementById("ragAnswerContent"), { attributes: true, attributeFilter: ["aria-busy"] });
  }

  function hookRag() {
    const core = rag;
    rag = Object.freeze(Object.assign({}, core, {
      submit(value, force=false) { return afterSubmit(value, core, force); },
      cancel() { clearRun(); core.cancel(); renderEntry(); }
    }));
    root.__ragSearch = rag;
  }

  // 页面上所有「提交」都走这里：带技能的新一轮检索，等检索完成后接着执行技能

  function afterSubmit(value, core, force=false) {
    const skills=selectedSkills();
    closePanel();
    const snap=core.snapshot();
    if(!force && !snap.followupView && String(value||"").trim()===snap.query && snap.status==="ready"){
      input.value="";
      if(skills.length)runSkills(skills);
      else {updateAction();readingPane().scrollTop=0;}
      return Promise.resolve(true);
    }
    clearRun();
    hideToast();
    const result=core.submit(String(value || "").trim(),force);
    const ticket = runToken;
    input.value="";
    doc.getElementById("ragComposerError").hidden=true;
    workspace.querySelector(".rag-answer-scroll").scrollTop=0;
    pendingRun=skills.length>0;
    renderEntry();
    if (skills.length) {
      turnTag.hidden=false;
      turnTag.querySelector("[data-sk-turn-name]").textContent=skills.map(s=>s.name).join("、");
      (function wait() {
        if(ticket!==runToken) return;
        const snap=core.snapshot();
        if(snap.status==="loading") return later(wait,100);
        pendingRun=false;
        renderEntry();
        if(snap.status==="ready" && snap.sources.length) runSkills(skills);
        else {turnTag.hidden=true; toast("本轮没有可用资料，未执行技能");}
      })();
    }
    return result;
  }

  function buildComposer() {
    composer = doc.getElementById("ragComposer");
    input = doc.getElementById("ragQueryInput");
    composer.classList.add("sk-composer");
    bar = doc.createElement("div");
    bar.className = "sk-bar";
    composer.insertBefore(bar, doc.getElementById("ragSend"));
  }

  const selectionLimit=5;

  const canUse = code => !loggedIn() ? "登录后可以使用技能" : offline ? "技能服务暂不可用" :
    !installed.has(code) ? "该技能已取消安装" : params.get("syncing")===code ? "该技能正在准备中" :
    params.get("unavailable")===code ? "依赖的 MCP 服务暂不可用" : "";
  function login() {
    if(doc.getElementById("skLogin"))return;
    const dialog=doc.createElement("dialog");
    dialog.id="skLogin";
    dialog.setAttribute("aria-labelledby","skLoginTitle");
    dialog.innerHTML=`<h2 id="skLoginTitle">登录后可以使用技能</h2><p>使用本地演示账号体验技能选择与生成。</p><form method="dialog"><button class="sk-btn" value="cancel">取消</button><button class="sk-btn sk-btn-primary" value="login">登录演示账号</button></form>`;
    workspace.append(dialog);
    dialog.addEventListener("close",async()=>{
      dialog.remove();
      if(dialog.returnValue!=="login") {if(slash)leaveSlash();updateAction();return;}
      try {await identity.setDemoIdentity({userId:"demo-user",audience:"research"});renderEntry();openPanel();}
      catch {if(slash)leaveSlash();updateAction();toast("演示账号登录失败，请重试");}
    });
    dialog.showModal();
  }

  function renderEntry() {
    if (!chips) {
      const line=doc.createElement("div");
      line.className="sk-line";
      chips=doc.createElement("div");
      chips.className="sk-chips";
      chips.setAttribute("aria-live","polite");
      composer.insertBefore(line,input);
      line.append(chips,input);
      line.addEventListener("click",event=>{if(event.target===line)input.focus();});
      bar.innerHTML=`<button class="sk-trigger" aria-haspopup="dialog" aria-controls="skPanel" aria-expanded="false" type="button">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 7h3.5a2.8 2.8 0 1 1 5 0H16a1 1 0 0 1 1 1v3.5a2.8 2.8 0 1 1 0 5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3.5a2.8 2.8 0 1 0 0-5V8a1 1 0 0 1 1-1Z"/></svg>技能</button>`;
    }
    chips.innerHTML=selectedSkills().map(s=>`<span class="sk-chip" data-sk-code="${s.code}" title="${esc(canUse(s.code)||s.description)}">
       <span class="sk-chip-name">${esc(s.name)}</span><button class="sk-chip-x" type="button" aria-label="移除技能「${esc(s.name)}」">${icon("close",13)}</button></span>`).join("");
    updateAction();
    fitPanel();
  }
  function updateAction(){
    const snap=rag.snapshot();
    const ready=snap.status==="ready" && !!snap.sources.length;
    const value=input.value.trim();
    const fresh=!!value && !slash;
    const submit=doc.getElementById("ragSend");
    const skills=selectedSkills();
    const selected=skills.length>0;
    const waiting=snap.status==="loading"||pendingRun;
    const target=skills.length>1?` ${skills.length} 个技能`:skills[0]?.name;
    const label=running?"执行中":waiting?"检索中":selected?(fresh?"搜索并执行":"执行")+target:"发送问题";
    const scope=`本轮 ${snap.sources.length} 条资料和 AI 总结`;
    input.placeholder=!ready?(offline?"输入想要检索的问题":"输入想要检索的问题，或输入 / 选择技能"):
      skills.length>1?`使用${scope}，依次执行 ${skills.length} 个技能`:
      selected?`直接使用${scope}，或输入新问题重新搜索`:
      offline?"继续提问":"继续提问，或输入 / 选择技能";
    submit.setAttribute("aria-label",label);
    submit.title=label;
    submit.disabled=Boolean(running||waiting||slash||(!fresh&&!(selected&&ready)));
    const trigger=bar.querySelector(".sk-trigger");
    trigger.title=offline?"技能服务暂不可用":"选择技能";
    trigger.disabled=offline||running||waiting;
    composer.querySelectorAll(".sk-chip-x").forEach(b=>b.disabled=running||waiting);
  }
  function changeSelection(code){
    if(running||pendingRun||!getSkill(code))return false;
    if(selectedCodes.includes(code)){
      selectedCodes=selectedCodes.filter(c=>c!==code);
    }else{
      const blocked=canUse(code);
      if(blocked){toast(blocked);return false;}
      if(selectedCodes.length>=selectionLimit){
        const message=`每次最多选择 ${selectionLimit} 个技能`;
        if(panelOpen)panel.querySelector(".sk-tip").textContent=message;
        else toast(message);
        return false;
      }
      selectedCodes=[...selectedCodes,code];
    }
    doc.getElementById("ragComposerError").hidden=true;
    renderEntry();
    if(panelOpen)renderPanel();
    return true;
  }

  function buildPanel(){
    panel=doc.createElement("div");
    panel.className="sk-panel";
    panel.id="skPanel";
    panel.hidden=true;
    panel.setAttribute("role","dialog");
    panel.setAttribute("aria-label","选择技能");
    panel.innerHTML=`<div class="sk-panel-search"><input type="search" placeholder="搜索技能" aria-label="搜索已安装的技能" autocomplete="off" aria-controls="skList"></div>
      <div class="sk-slash-head">选择技能<span>↑↓ 切换　↵ 确认　Esc 退出</span></div>
      <div id="skList" class="sk-panel-body" role="listbox" aria-label="已安装的技能" aria-multiselectable="true"></div>
      <div class="sk-tip" role="status"></div>
      <div class="sk-panel-foot"><button class="sk-hub-link" type="button"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>去技能广场添加${icon("external",14)}</button></div>`;
    composer.parentElement.append(panel);
    filterInput=panel.querySelector("input");
    filterInput.addEventListener("input",()=>{filter=filterInput.value;renderPanel(true);});
  }
  function matchingSkills(term){
    const text=term.toLowerCase().replace(/\s/g,"");
    return Array.from(installed,getSkill).filter(skill=>skill&&
      [skill.name,...skill.tags].some(v=>v.toLowerCase().replace(/\s/g,"").includes(text)));
  }
  function renderPanel(reset=false){
    const available=matchingSkills(filter);
    const list=panel.querySelector("#skList");
    const before=reset?0:list.scrollTop;
    panel.classList.toggle("is-empty",installed.size===0);
    panel.querySelector(".sk-tip").textContent="";
    list.innerHTML=available.map(s=>{
      const chosen=selectedCodes.includes(s.code);
      const reason=canUse(s.code);
      const hint=reason||`${s.name} ${s.version} · ${s.description} · ${s.tags.join("、")}`;
      return `<div role="option" id="item-${s.code}" data-sk-item="${s.code}" aria-selected="${chosen}" aria-disabled="${!!reason}" title="${esc(hint)}" class="sk-item${chosen?" is-selected":""}">
        <span class="sk-item-icon sk-tint-${s.tint}">${icon(s.icon,16)}</span><span class="sk-item-name">${esc(s.name)}</span>
        <span class="sk-item-action">${reason?"暂不可用":chosen?icon("check",16):""}</span></div>`;
    }).join("")||`<div class="sk-empty" role="status">${installed.size?"未找到匹配的已安装技能":"暂未安装技能"}</div>`;
    items=[...list.querySelectorAll('[data-sk-item]:not([aria-disabled="true"])')];
    list.scrollTop=before;
    if(reset||activeIndex>=items.length)activeIndex=slash&&items.length?0:-1;
    setActive(false);
    fitPanel();
  }

  function fitPanel(){
    if(!panelOpen)return;
    const parent=composer.parentElement.getBoundingClientRect();
    const trigger=bar.querySelector(".sk-trigger").getBoundingClientRect();
    const below=root.innerHeight-trigger.bottom-18;
    const above=composer.getBoundingClientRect().top-18;
    const down=below>=340 || below>above;
    panel.style.left=`${trigger.left-parent.left}px`;
    panel.style.top=down?`${trigger.bottom-parent.top+8}px`:"auto";
    panel.style.bottom=down?"auto":`${parent.bottom-composer.getBoundingClientRect().top+8}px`;
    panel.style.maxHeight=`${Math.max(146,Math.min(418,down?below:above))}px`;
  }

  function openPanel(){
    if(running||pendingRun||offline)return;
    if(!loggedIn())return login();
    refreshInstalled();
    hideToast();
    panelOpen=true;panel.hidden=false;
    panel.classList.toggle("is-slash",!!slash);
    if(slash){
      input.setAttribute("aria-controls","skList");
      input.setAttribute("aria-autocomplete","list");
    }
    filterInput.value=filter;
    renderPanel(true);
    bar.querySelector(".sk-trigger").setAttribute("aria-expanded","true");
    (slash?input:installed.size?filterInput:panel.querySelector(".sk-hub-link")).focus({preventScroll:true});
  }
  function closePanel(restore=false){
    if(!panelOpen)return;
    if(slash)leaveSlash();
    panelOpen=false;filter="";panel.hidden=true;
    input.removeAttribute("aria-controls");
    input.removeAttribute("aria-autocomplete");
    input.removeAttribute("aria-activedescendant");
    filterInput.removeAttribute("aria-activedescendant");
    bar.querySelector(".sk-trigger").setAttribute("aria-expanded","false");
    updateAction();
    if(restore) input.focus({preventScroll:true});
  }
  // 只替换光标处的指令，保留它前后的问题、换行和已选技能。
  function leaveSlash(){
    input.setRangeText("",slash.start,slash.end,"preserve");
    slash=null;
    filter="";
  }
  function slashAtCaret(){
    const caret=input.selectionStart;
    if(caret!==input.selectionEnd)return null;
    const before=input.value.slice(0,caret);
    const match=/[/／]([^/／\n]*)$/u.exec(before);
    if(!match)return null;
    const start=match.index;
    const prefix=before.slice(0,start);
    // 保留网址、日期、DOI 以及「论文/专利」等检索词中的分隔符。
    if(/[:/／\\]$|(?:https?:\/\/|www\.)\S*$|\b10\.\d{4,9}$/iu.test(prefix))return null;
    if(/\d$/u.test(prefix)&&(!match[1]||/^\d/u.test(match[1])))return null;
    if(/[\p{L}\p{N}]$/u.test(prefix)&&match[1]&&!matchingSkills(match[1]).length)return null;
    const end=slash?.start===start&&input.value.endsWith(slash.tail)
      ?Math.max(caret,input.value.length-slash.tail.length):caret;
    return {start,end,tail:input.value.slice(end)};
  }
  function updateInput(){
    doc.getElementById("ragComposerError").hidden=true;
    const next=!offline&&!running&&!pendingRun?slashAtCaret():null;
    if(next){
      slash=next;
      filter=input.value.slice(slash.start+1,slash.end);
      if(panelOpen&&panel.classList.contains("is-slash"))renderPanel(true);
      else openPanel();
    }else if(slash){
      slash=null;
      closePanel();
    }
    updateAction();
  }
  function setActive(scroll){
    items.forEach((item,i)=>item.classList.toggle("is-active",i===activeIndex));
    const item=items[activeIndex];
    const field=slash?input:filterInput;
    if(item)field.setAttribute("aria-activedescendant",item.id);
    else field.removeAttribute("aria-activedescendant");
    if(scroll)item?.scrollIntoView({block:"nearest"});
  }
  function pick(code){
    if(!installed.has(code))return;
    if(canUse(code)) return;
    if(!changeSelection(code))return;
    if(slash)closePanel(true);
    else filterInput.focus({preventScroll:true});
  }

  const STAGE_MS = 480;   // 意图识别、加载 skill 各一步的时间
  const SUB_MS = 620;     // 技能里每个小步的时间
  const decks = new WeakMap();   // PPT 产物和它的页面数据
  let viewer = null, deckState = null;   // 翻页预览的浮层

  const simulatedFailures=new Set();
  let pendingRun=false, running=false, results=null, runOrder=[], runScope=null;
  const readingPane=()=>workspace.querySelector(".rag-answer-scroll");
  function clearRun(){
    ++runToken;
    clearTimers();
    running=pendingRun=false;
    doc.getElementById("skBackToResults")?.remove();
    releaseFiles(results);
    results?.remove();
    results=null;
    runOrder=[];
    runScope=null;
    turnTag.hidden=true;
    closeDeck();
  }
  function gotoResult(code){
    const area=readingPane();
    const node=results?.querySelector(`[data-output="${code}"]`);
    if(!node)return;
    const offset=node.getBoundingClientRect().top-area.getBoundingClientRect().top-results.querySelector(".sk-result-nav").offsetHeight-10;
    area.scrollBy({top:offset,behavior:reducedMotion()?"instant":"smooth"});
    results.querySelectorAll("[data-sk-jump]").forEach(b=>b.classList.toggle("is-current",b.dataset.skJump===code));
  }
  // 原型仅在本标签页为当前轮保存示例文件。正式环境由门户保存文件并校验访问权限。
  const assetPrefix="portal.skills.demo.asset.";
  const files=new WeakMap();
  function releaseFiles(container) {
    container?.querySelectorAll("[data-sk-asset]").forEach(card=>{
      const file=files.get(card);
      if(file)try{root.sessionStorage.removeItem(file.key);}catch{}
      files.delete(card);
    });
  }
  function clearOrphanedFiles(){
    try {
      Object.keys(root.sessionStorage).filter(key=>key.startsWith(assetPrefix)).forEach(key=>root.sessionStorage.removeItem(key));
    }catch{}
  }
  function persistFile(card,blob,name,token){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(reader.error);
      reader.onload=()=>{
        if(token!==runToken)return resolve();
        try {
          const key=assetPrefix+identity.snapshot().userId+"."+Array.from(root.crypto.getRandomValues(new Uint32Array(3))).join("-");
          root.sessionStorage.setItem(key,reader.result);
          files.set(card,{key,name});
          resolve(reader.result);
        } catch(error){reject(error);}
      };
      reader.readAsDataURL(blob);
    });
  }
  function readFile(card){
    const file=files.get(card);
    if(file)try{
      const url=root.sessionStorage.getItem(file.key);
      if(url)return {name:file.name,url};
    }catch{}
    toast("文件暂不可用，请重新执行技能");
  }
  function saveFile(card){
    const file=readFile(card);
    if(!file)return;
    const link=doc.createElement("a");
    link.href=file.url;
    link.download=file.name;
    doc.body.append(link);
    link.click();
    link.remove();
  }
  function openMedia(card){
    const file=readFile(card);
    if(!file)return;
    closeDeck();
    viewer=doc.createElement("dialog");
    viewer.className="sk-media-viewer";
    viewer.setAttribute("aria-label",file.name+" 预览");
    viewer.innerHTML=`<div class="sk-deck-viewer-bar"><strong>${esc(file.name)}</strong><button class="sk-btn" type="button" data-sk-deck-close>${icon("close",14)}关闭</button></div><div class="sk-media-stage"></div>`;
    const stage=viewer.querySelector(".sk-media-stage");
    if(card.dataset.skAsset==="PNG"){
      const img=doc.createElement("img");
      img.alt=file.name;
      img.src=file.url;
      stage.append(img);
    }else{
      const paper=doc.createElement("article");
      paper.className="sk-document";
      paper.innerHTML=files.get(card).preview;
      paper.querySelectorAll("[data-rag-cite]").forEach(b=>b.replaceWith("["+b.textContent+"]"));
      stage.append(paper);
    }
    doc.body.append(viewer);
    viewer.showModal();
  }

  function recordCall(skill,outcome,seconds) {
    // 仅在当前演示会话记录调用状态，不保存用户问题和资料内容。
    try {
      const key="portal.skills.demo.calls";
      const logs=JSON.parse(root.sessionStorage.getItem(key)||"[]");
      logs.push({code:skill.code,version:skill.version,state:outcome,seconds,at:Date.now()});
      root.sessionStorage.setItem(key,JSON.stringify(logs));
    }catch{}
  }

  function refreshNav(){
    const links=results.querySelector(".sk-result-nav");
    const count=results.querySelectorAll(".sk-output").length;
    links.hidden=false;
    let shortcut=doc.getElementById("skBackToResults");
    if(!shortcut){
      shortcut=doc.createElement("button");
      shortcut.type="button";
      shortcut.id="skBackToResults";
      doc.getElementById("ragUserMessage").append(shortcut);
    }
    shortcut.hidden=!results.querySelector("[data-output]:not([hidden])");
    shortcut.textContent=count?"查看生成结果 ("+count+") ↓":"查看执行结果 ↓";
    const items=runOrder.map(s=>{
      const node=results.querySelector(`[data-output="${s.code}"]`);
      if(!node || node.hidden)return "";
      const error=node.matches(".sk-warning")?node:node.querySelector(".sk-warning:not([hidden]),.sk-file-error");
      return `<button type="button" data-sk-jump="${s.code}"${error?' class="has-warning"':""}>${icon(s.icon,15)}${esc(s.name)}${error?" · "+(error.dataset.label||"部分完成"):""}</button>`;
    }).join("");
    links.innerHTML=`<strong>${count?`已生成 ${count} 组结果`:"执行结果"}</strong>${items}<span class="sk-nav-actions">
      ${running?"":`<button type="button" data-sk-details aria-controls="skProcess" aria-expanded="false">最近执行详情 ${icon("chevron-right",13)}</button>`}
      <button type="button" data-sk-top>返回总结 ↑</button></span>`;
    updateActiveResult();
  }
  function updateActiveResult(){
    if(!results)return;
    const area=readingPane();
    const line=area.getBoundingClientRect().top+results.querySelector(".sk-result-nav").offsetHeight+24;
    const cards=[...results.querySelectorAll("[data-output]:not([hidden])")];
    const bottom=area.scrollTop+area.clientHeight>=area.scrollHeight-2;
    const visible=bottom?cards.at(-1):cards.filter(n=>n.getBoundingClientRect().top<=line).pop()||cards[0];
    results.querySelectorAll("[data-sk-jump]").forEach(b=>b.classList.toggle("is-current",b.dataset.skJump===visible?.dataset.output));
  }

  function addResult(skill,node){
    const slot=results.querySelector(`[data-output="${skill.code}"]`);
    node.dataset.output=skill.code;
    releaseFiles(slot);
    slot.replaceWith(node);
    refreshNav();
  }

  function openDeck(output, index) {
    if(!readFile(output))return;
    const deck = decks.get(output);
    if (!deck) return;
    viewer?.remove();
    deckState = { deck, index: 0 };
    viewer = doc.createElement("div");
    viewer.className = "sk-deck-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-label", "PPT 预览");
    viewer.innerHTML = `
      <div class="sk-deck-viewer-bar"><strong>${esc(deck.file)}</strong><span data-sk-deck-page></span><button class="sk-btn" type="button" data-sk-deck-close>${icon("close", 14)}关闭</button></div>
      <div class="sk-deck-stage"><button class="sk-deck-nav" type="button" data-sk-deck-prev aria-label="上一页">${icon("chevron-left", 18)}</button><div class="sk-deck-full"></div><button class="sk-deck-nav" type="button" data-sk-deck-next aria-label="下一页">${icon("chevron-right", 18)}</button></div>
      <div class="sk-deck-strip">${deck.slides.map((slide, order) => `<button class="sk-deck-thumb${order === index ? " is-current" : ""}" type="button" data-sk-deck-go="${order}" title="第 ${order + 1} 页：${esc(slide.title)}">${slideHtml(slide, order)}</button>`).join("")}</div>`;
    doc.body.append(viewer);
    showDeckPage(index);
  }

  function showDeckPage(index) {
    if (!deckState) return;
    const { deck } = deckState;
    const last = deck.slides.length - 1;
    const page = Math.max(0, Math.min(last, index));
    deckState.index = page;
    viewer.querySelector(".sk-deck-full").innerHTML = slideHtml(deck.slides[page], page);
    viewer.querySelector("[data-sk-deck-page]").textContent = `第 ${page + 1} / ${deck.slides.length} 页`;
    const thumbs = [...viewer.querySelectorAll(".sk-deck-strip .sk-deck-thumb")];
    thumbs.forEach((thumb, order) => thumb.classList.toggle("is-current", order === page));
    thumbs[page]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    viewer.querySelector("[data-sk-deck-prev]").disabled = page === 0;
    viewer.querySelector("[data-sk-deck-next]").disabled = page === last;
  }

  function closeDeck() {
    viewer?.remove();
    viewer = null;
    deckState = null;
  }

  // 链路上的一步：圆点、名称、一行说明、右侧状态
  function chainStep(stage, title) {
    const step = doc.createElement("li");
    step.className = "rag-process-step sk-stage";
    step.dataset.skStage = stage;
    step.dataset.state = "waiting";
    step.hidden = true;
    step.innerHTML = `<span class="rag-process-marker" aria-hidden="true"></span><div><strong>${title}</strong><p></p></div><span class="rag-process-state"></span>`;
    return step;
  }

  function enterStage(step, note) {
    step.hidden = false;
    step.dataset.state = "running";
    step.querySelector("p").textContent = note;
    const label = step.querySelector(".rag-process-state");
    label.textContent = "进行中";
    label.classList.remove("sr-only");
  }

  function finishStage(step, note, seconds) {
    step.dataset.state = "complete";
    step.querySelector(".rag-process-marker").textContent = "✓";
    if (note) step.querySelector("p").textContent = note;
    const label = step.querySelector(".rag-process-state");
    label.textContent = `${seconds.toFixed(1)} 秒`;
    label.classList.remove("sr-only");
  }

  // 「执行 · 技能」这一步下面的小步
  function setSub(step, index, state, note) {
    const item = step.querySelectorAll(".sk-substep")[index];
    if (!item) return;
    item.dataset.state = state;
    if (note) item.querySelector("em").textContent = note;
  }

  // 选择代表下一次发送的任务，历史成果按本轮和技能分别保留。
  function runSkills(skills) {
    if(running || pendingRun || !skills.length)return;
    if(!loggedIn())return login();
    refreshInstalled();
    closePanel();
    hideToast();
    const snap=rag.snapshot();
    if(snap.status!=="ready" || !snap.sources.length) return toast("本轮没有可用资料，请先搜索");
    skills=applyExample(skills);
    const key=JSON.stringify([snap.query,snap.sources.map(s=>[s.id,s.number])]);
    if(!results || runScope.key!==key){
      doc.getElementById("skBackToResults")?.remove();
      releaseFiles(results);
      results?.remove();
      runScope={key,sources:snap.sources,query:snap.query,themes:groupThemes(snap.sources,snap.topics)};
      runOrder=[];
      results=doc.createElement("section");
      results.className="sk-results";
      results.innerHTML=`<nav class="sk-result-nav" aria-label="生成结果" hidden></nav>`;
      doc.getElementById("ragAnswerContent").after(results);
    }
    for(const skill of skills){
      if(runOrder.some(s=>s.code===skill.code))continue;
      runOrder.push(skill);
      const slot=doc.createElement("div");
      slot.dataset.output=skill.code;
      slot.hidden=true;
      results.append(slot);
    }
    running=true;
    renderEntry();
    const {sources,themes}=runScope;
    const token=++runToken;
    const process=doc.createElement("details");
    process.id="skProcess";
    process.className="rag-status sk-process";
    process.dataset.state="running";
    process.open=true;
    process.innerHTML=`<summary>${icon("spark",17)}<strong>Agent 执行</strong><span aria-live="polite"></span></summary>
      <ol class="rag-process-tree"></ol>`;
    results.querySelector("#skProcess")?.remove();
    results.prepend(process);
    if(results.querySelector('.sk-output'))refreshNav();
    const steps=process.querySelector("ol");
    const say=text=>process.querySelector("summary span").textContent=text;
    const intent=chainStep("intent","意图识别");
    const load=chainStep("load","加载技能");
    const runs=skills.map(skill=>{
      const step=chainStep("run",`执行 · ${skill.name}`);
      step.dataset.skStep=skill.code;
      step.classList.add("sk-run");
      step.insertAdjacentHTML("beforeend",`<ol class="sk-substeps">${skill.steps.map(name=>`<li class="sk-substep" data-state="waiting"><i></i><span>${esc(name)}</span><em></em></li>`).join("")}</ol>`);
      return step;
    });
    const output=chainStep("output","产出");
    steps.append(intent,load,...runs,output);
    enterStage(intent,`本轮 ${sources.length} 条资料和 AI 总结，不重新检索`);
    say(`准备执行${skills.map(s=>s.name).join("、")}`);
    const area=readingPane();
    const moveToStart=()=>{area.scrollTop+=results.getBoundingClientRect().top-area.getBoundingClientRect().top-10;};
    moveToStart();
    const startPosition=area.scrollTop;
    process.addEventListener("toggle",()=>{
      if(process.dataset.state!=="complete" || process.open)return;
      process.hidden=true;
      results?.querySelector("[data-sk-details]")?.setAttribute("aria-expanded","false");
    });
    const complete=[],missed=[];
    const next=(ms,fn)=>later(()=>{if(token===runToken)fn();},ms);
    next(STAGE_MS,()=>{
      finishStage(intent,null,STAGE_MS/1000);
      enterStage(load,"检查安装状态和依赖服务");
      say("检查技能可用性");
      next(STAGE_MS,()=>{
        finishStage(load,skills.map(s=>`${s.name} ${s.version} · ${canUse(s.code)||"已安装，依赖可用"}`).join("　"),STAGE_MS/1000);
        execute(0);
      });
    });
    function execute(index){
      if(index>=skills.length)return finish();
      const skill=skills[index], step=runs[index];
      const notes=skill.stepNotes(sources.length);
      const seconds=skill.steps.length*SUB_MS/1000;
      function skip(reason,state="skipped"){
        const failed=state==="failed"||state==="empty"||state==="storage";
        const label=({unsuitable:"不适用",missing:"条件未满足",unknown:"无法处理",empty:"无有效结果",storage:"保存失败",failed:"未完成"})[state]||"已跳过";
        missed.push(skill);
        step.hidden=false;
        step.dataset.state="skipped";
        step.querySelector(".rag-process-state").textContent=label;
        step.querySelector("p").textContent=reason;
        step.querySelector(".sk-substeps").remove();
        const slot=results.querySelector(`[data-output="${skill.code}"]`);
        const warning=doc.createElement("div");
        warning.className="sk-warning"+(failed?"":" is-notice");
        warning.dataset.reason=state;
        warning.dataset.label=label;
        warning.setAttribute("role","status");
        warning.innerHTML=`${icon("info",18)}<div><p>${esc(state==="skipped"?skill.name+" · "+reason:reason)}</p></div>
          ${failed?`<button type="button" class="sk-btn" data-sk-rerun="${skill.code}">重试</button><button type="button" class="sk-btn" data-sk-cancel="${skill.code}">取消</button>`:""}`;
        if(slot.classList.contains("sk-output")){
          warning.querySelector("p").append(" 上次生成的结果已保留。");
          slot.querySelector(".sk-warning")?.remove();
          slot.prepend(warning);
        }else addResult(skill,warning);
        recordCall(skill,state,failed?seconds:0);
        next(150,()=>execute(index+1));
      }
      const reason=canUse(skill.code);
      if(reason)return skip(reason);
      const issue=skill.issue || skill.check?.(sources);
      if(issue)return skip(fallbackText(issue,skill.name,skill.required),issue);
      enterStage(step,"");
      async function tick(i){
        if(i===skill.steps.length) {
          if(skill.sample==="failed" || (params.get("fail")===skill.code && !simulatedFailures.has(skill.code))){
            simulatedFailures.add(skill.code);
            return skip(fallbackText("failed",skill.name),"failed");
          }
          let node;
          try {node=await renderOutput(skill,sources,themes,seconds,token);}
          catch(error){
            if(token!==runToken)return;
            const kind=["storage","empty"].includes(error.message)?error.message:"failed";
            return skip(fallbackText(kind,skill.name),kind);
          }
          if(token!==runToken||!node)return;
          finishStage(step,node.querySelector(".sk-file-error")?"已保留可用内容，部分文件未能保存":skill.done(sources.length),seconds);
          complete.push(`${skill.name}（${node.dataset.kind}）`);
          recordCall(skill,node.querySelector(".sk-file-error")?"partial":"complete",seconds);
          addResult(skill,node);
          return execute(index+1);
        }
        say(`${skill.name} · ${skill.steps[i]}`);
        setSub(step,i,"running");
        next(SUB_MS,()=>{setSub(step,i,"complete",notes[i]);tick(i+1);});
      }
      tick(0);
    }
    function finish(){
      enterStage(output,"正在整理生成结果");
      next(320,()=>{
        const atStart=Math.abs(area.scrollTop-startPosition)<24;
        finishStage(output,complete.join("、")||"未生成内容",.32);
        process.dataset.state="complete";
        say([complete.length?`已返回 ${complete.length} 组结果`:"",missed.length?`${missed.length} 项未完成`:""].filter(Boolean).join("，"));
        process.open=false;
        process.hidden=true;
        running=false;
        refreshNav();
        renderEntry();
        if(atStart)moveToStart();
        if(atStart && runOrder.length>1)gotoResult(skills[0].code);
      });
    }
  }
  function tableHtml({headers,rows}) {
    const line=(cells,tag)=>"<tr>"+cells.map(c=>`<${tag}>${esc(c)}</${tag}>`).join("")+"</tr>";
    return `<div class="sk-grid-wrap"><table class="sk-table"><thead>${line(headers,"th")}</thead><tbody>${rows.map(row=>line(row,"td")).join("")}</tbody></table></div>`;
  }
  function linkHtml(part){
    try{
      const url=new URL(part.url);
      const localDemo=url.protocol==="file:" && root.location.protocol==="file:" && url.pathname===root.location.pathname;
      if(!["http:","https:"].includes(url.protocol) && !localDemo)return "";
      return `<a class="sk-result-link" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">
        ${icon("external",18)}<span><strong>${esc(part.name||url.href)}</strong><small>${esc(part.description||url.hostname)}</small></span>
        <span>打开链接 ${icon("chevron-right",14)}</span></a>`;
    }catch{return "";}
  }
  function sheetData(sources) {
    return tablePart(["引用编号","类型","题名","作者或申请人","年份","来源","发表或公开日期","摘要"],
      sources.map(s=>[s.number,s.type,s.title,authorText(s),Number(s.year||s.date.slice(0,4))||"",s.journal,s.date,s.abstract]));
  }
  async function renderAsset(part,skill,sources,context,output,token) {
    const {format}=part;
    const card=doc.createElement("div");
    card.dataset.skAsset=format;
    card.className="sk-asset";
    const name=part.name||({
      PPT:`${fileStem(context.query)}_研究进展汇报.pptx`,
      Word:`${fileStem(context.query)}_${skill.name}.docx`,
      Excel:"检索结果_清洗后.xlsx", PNG:`${fileStem(context.query)}_年份分布.png`
    })[format];
    if(format==="PPT")context.slides=deckSlides(sources,context);
    if(part.saveError)throw new Error("storage");
    const fileTitle=part.title||skill.name;
    const blob=makeSkillFile(format,fileTitle,sources,context,output);
    if(!blob?.size)throw new Error("empty");
    const url=await persistFile(card,blob,name,token);
    if(!url)return;
    const size=(blob.size/1024).toFixed(1)+" KB";
    const download=`<button class="sk-btn sk-btn-primary" type="button" data-sk-download>${icon("download",14)}下载 ${format}</button>`;
    if(format==="PNG"){
      card.innerHTML=`<button type="button" class="sk-image-preview" data-sk-media aria-label="放大查看图片"><img src="${url}" alt="${esc(part.title)}"></button>
        <div class="sk-image-caption"><span>${esc(name)} · ${size}</span><button type="button" class="sk-btn" data-sk-media>放大查看</button>${download}</div>`;
      return card;
    }
    const [badge,tint,info,action]={
      PPT:["PPT","",(context.slides?.length||0)+" 页","data-sk-deck-open='0'"],
      Excel:["XLSX","is-sheet","2 张表","data-sk-preview"],
      Word:["DOCX","is-doc","Word 文档","data-sk-media"]
    }[format];
    const meta=part.noPreview?"暂时无法预览，请下载查看":info+" · 可在线预览";
    card.innerHTML=`<div class="sk-file"><span class="sk-file-badge ${tint}">${badge}</span>
      <div class="sk-file-main"><strong title="${esc(name)}">${esc(name)}</strong><span>已保存 · ${size} · ${meta}</span></div>
      ${part.noPreview?"":`<button type="button" class="sk-btn" ${action}>预览</button>`}${download}</div>`;
    if(part.noPreview)return card;
    if(format==="PPT"){
      decks.set(card,{file:name,slides:context.slides});
      card.insertAdjacentHTML("beforeend",deckThumbnails(context.slides));
    }else if(format==="Excel"){
      const quality=output.querySelector(".sk-grid-wrap");
      card.insertAdjacentHTML("beforeend",`<div class="sk-sheet" hidden><h3>本轮资料</h3>${tableHtml(sheetData(sources))}<h3>质量检查</h3>${quality?.outerHTML||""}</div>`);
    }else{
      const content=documentContent(output);
      files.get(card).preview=`<h2>${esc(fileTitle)}</h2><p>${esc(context.query)}</p>${content.innerHTML}`;
    }
    return card;
  }

  async function renderOutput(skill,sources,themes,seconds,token) {
    const categories=new Map();
    sources.forEach(s=>{const type=s.isPaper?"论文":s.type;categories.set(type,(categories.get(type)||0)+1);});
    const scope=[...categories].map(([k,n])=>`${n} ${k==="论文"?"篇":k==="专利"?"项":"条"}${k}`).join("、");
    const context={query:runScope.query,themes,scope,total:sources.length};
    const parts=skill.build(sources,context);
    const output=doc.createElement("section");
    output.className="sk-output";
    output.setAttribute("aria-label",`${skill.name}生成结果`);
    output.innerHTML=`<header class="sk-output-head">
      <span class="sk-output-icon sk-tint-${skill.tint}">${icon(skill.icon,20)}</span>
      <div class="sk-output-title"><strong>${esc(skill.name)}</strong><span>只用了本轮 ${sources.length} 条资料和 AI 总结 · ${seconds.toFixed(1)} 秒</span></div>
      <div class="sk-output-actions">
      <button class="sk-btn" type="button" data-sk-rerun="${skill.code}">${icon("retry",14)}重新执行</button>
      </div></header><div class="sk-output-body"></div>`;
    const body=output.querySelector(".sk-output-body");
    const types=new Set();
    const append=(html,label)=>{
      if(!html)return;
      body.insertAdjacentHTML("beforeend",html);
      types.add(label);
    };
    for(const part of parts){
      if(part.type==="text" && part.html?.trim())append(part.html,"文本");
      else if(part.type==="table" && part.headers?.length && part.rows?.length)append(tableHtml(part),"表格");
      else if(part.type==="link")append(linkHtml(part),"链接");
      else if(part.type==="file"||part.type==="image"){
        let asset;
        try{asset=await renderAsset(part,skill,sources,context,output,token);}
        catch{
          body.insertAdjacentHTML("beforeend",'<p class="sk-file-error">文件未能保存，可重新执行该技能。其他内容仍可查看。</p>');
          continue;
        }
        if(token!==runToken){releaseFiles(output);return null;}
        if(asset){body.append(asset);types.add(part.format);}
      }else if(part.text?.trim())append(`<p>${esc(part.text)}</p>`,"文本");
    }
    if(!types.size)throw new Error(body.querySelector(".sk-file-error")?"storage":"empty");
    if(types.has("文本")||types.has("表格")){
      const copy=types.has("文本")?"复制":"复制表格";
      output.querySelector(".sk-output-actions").insertAdjacentHTML("afterbegin",
        `<button class="sk-btn" type="button" data-sk-copy>${icon("copy",14)}${copy}</button>`);
    }
    output.dataset.kind=[...types].join("、");
    return output;
  }

  function documentContent(output){
    const content=output.querySelector(".sk-output-body").cloneNode(true);
    content.querySelectorAll(".sk-asset,.sk-file-error").forEach(e=>e.remove());
    content.querySelector("[data-sk-heading]")?.remove();
    return content;
  }

  // 单文件原型离线导出。所有格式只使用当前产物和这一轮的资料。
  function makeSkillFile(format, fileTitle, sources, context, output) {
    const body = output.querySelector(".sk-output-body");
    const yearOf = s => /^\d{4}$/.test(s.year) ? String(s.year) : String(s.date || "").slice(0, 4);
    if (format === "PNG") {
      const counts = new Map();
      sources.map(yearOf).filter(y => /^\d{4}$/.test(y)).forEach(y => counts.set(y, (counts.get(y) || 0) + 1));
      const rows = [...counts].sort(), max = Math.max(1, ...counts.values());
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1440, 200 + rows.length * 115);
      canvas.height = 840;
      const g = canvas.getContext("2d"), width = canvas.width - 200;
      const label = (s, x, y, size, color, align = "left") => {
        g.fillStyle = color;
        g.font = `500 ${size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        g.textAlign = align;
        g.fillText(s, x, y, width);
      };
      g.fillStyle = "#fff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      label("本轮资料的年份分布", 100, 96, 46, "#142e52");
      label(`${context.query}   ·   共 ${sources.length} 条资料`, 100, 155, 28, "#4f6582");
      g.fillStyle = "#e1e8ef";
      for (let i = 0; i < 5; i++) g.fillRect(100, 650 - i * 100, width, 2);
      if (!rows.length) label("没有可统计的年份", 100, 450, 30, "#4f6582");
      rows.forEach(([year, count], i) => {
        const step = width / rows.length, x = 100 + (i + .5) * step;
        const height = 400 * count / max, w = Math.min(145, step * .55);
        g.fillStyle = "#2565dc";
        g.fillRect(x - w / 2, 650 - height, w, height);
        label(count + " 条", x, 630 - height, 27, "#154798", "center");
        label(year, x, 700, 26, "#334965", "center");
      });
      label("按发表或公开年份统计，仅反映本轮检索结果。", 100, 792, 23, "#62748f");
      return new Blob([Uint8Array.from(atob(canvas.toDataURL().split(",")[1]), c => c.charCodeAt(0))], { type: "image/png" });
    }

    // Office Open XML 文件由各 XML 部件、它们的关联关系和内容类型组成。
    const files = {}, parts = [];
    const xml = v => String(v ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const pkg = "http://schemas.openxmlformats.org/package/2006";
    const mime = "application/vnd.openxmlformats-officedocument.";
    function add(path, type, content) {
      if (type) parts.push(`<Override PartName="/${path}" ContentType="${mime}${type}+xml"/>`);
      files[path] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + content;
    }
    function rels(path, targets) {
      const i = path.lastIndexOf("/") + 1;
      const name = path.slice(0, i) + "_rels/" + path.slice(i) + ".rels";
      add(name, "", `<Relationships xmlns="${pkg}/relationships">${targets.map(([type, target], n) => `<Relationship Id="rId${n + 1}" Type="${office}/${type}" Target="${target}"/>`).join("")}</Relationships>`);
    }
    let extension;
    if (format === "Word") {
      extension = "wordprocessingml.document";
      rels("", [["officeDocument", "word/document.xml"]]);
      const copy = documentContent(output);
      copy.querySelectorAll("[data-rag-cite]").forEach(c => c.replaceWith("[" + c.textContent.trim().replace(/^\[|\]$/g, "") + "]"));
      const paragraph = (str, size = 22, color = "23364C", bold = false) =>
        `<w:p><w:pPr>${bold ? "<w:keepNext/>" : ""}<w:spacing w:before="${bold ? 200 : 0}" w:after="110" w:line="355" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="微软雅黑"/>${bold ? "<w:b/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(str)}</w:t></w:r></w:p>`;
      const paragraphs = [paragraph(fileTitle, 38, "123A76", true), paragraph(context.query, 22, "556988")];
      copy.querySelectorAll("h2,h3,h4,p,li,dt,dd").forEach(node => {
        const text = node.textContent.trim();
        if (!text || node.closest("li") && node.tagName !== "LI") return;
        if (/^H\d$/.test(node.tagName)) paragraphs.push(paragraph(text, 27, "154FAC", true));
        else if (node.tagName === "DT") paragraphs.push(paragraph(text, 22, "154FAC", true));
        else if (node.tagName === "LI" && !/^(\[\d+\]|\d+[.、])/.test(text)) paragraphs.push(paragraph((Array.from(node.parentElement.children).indexOf(node) + 1) + ". " + text));
        else paragraphs.push(paragraph(text));
      });
      if (paragraphs.length === 2) paragraphs.push(paragraph(copy.textContent.trim()));
      add("word/document.xml", extension + ".main", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1250" w:right="1350" w:bottom="1250" w:left="1350" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`);
    } else if (format === "Excel") {
      extension = "spreadsheetml.sheet";
      const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
      rels("", [["officeDocument", "xl/workbook.xml"]]);
      rels("xl/workbook.xml", [["worksheet", "worksheets/sheet1.xml"], ["worksheet", "worksheets/sheet2.xml"], ["styles", "styles.xml"]]);
      add("xl/workbook.xml", extension + ".main", `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets><sheet name="本轮资料" sheetId="1" r:id="rId1"/><sheet name="质量检查" sheetId="2" r:id="rId2"/></sheets></workbook>`);
      add("xl/styles.xml", "spreadsheetml.styles", `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="微软雅黑"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="微软雅黑"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF194985"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2">${[0, 1].map(i => `<xf numFmtId="0" fontId="${i}" fillId="${2*i}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
      function sheet(number, widths, rows) {
        const cols = widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("");
        const data = rows.map((row, i) => {
          const values = row.map((v, j) => {
            const ref = String.fromCharCode(65+j) + (i+1);
            return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr" s="${i ? 0 : 1}"><is><t>${xml(v)}</t></is></c>`;
          });
          return `<row r="${i+1}" ht="${!i ? 27 : number === 1 ? 60 : 34}" customHeight="1">${values.join("")}</row>`;
        });
        add(`xl/worksheets/sheet${number}.xml`, "spreadsheetml.worksheet", `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data.join("")}</sheetData><autoFilter ref="A1:${String.fromCharCode(64+widths.length)}${rows.length}"/></worksheet>`);
      }
      const data=sheetData(sources);
      sheet(1, [10, 13, 52, 32, 12, 28, 18, 66], [data.headers,...data.rows]);
      const checks = [...body.querySelectorAll("table tr")].map(tr => [...tr.cells].map(c => c.textContent.trim()));
      sheet(2, [45, 20, 50], checks.length ? checks : [["检查项", "结果", "说明"], ["本轮资料", sources.length, context.query]]);
    } else if (format === "PPT") {
      extension = "presentationml.presentation";
      const slides = context.slides;
      const ns = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="${office}"`;
      const tree = shapes => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree>`;
      const fill = color => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
      const pt = n => Math.round(n * 12700);
      rels("", [["officeDocument", "ppt/presentation.xml"]]);
      rels("ppt/presentation.xml", [["slideMaster", "slideMasters/slideMaster1.xml"], ...slides.map((_, i) => ["slide", `slides/slide${i+1}.xml`])]);
      add("ppt/presentation.xml", extension + ".main", `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${pt(960)}" cy="${pt(540)}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
      const master = "ppt/slideMasters/slideMaster1.xml", layout = "ppt/slideLayouts/slideLayout1.xml";
      rels(master, [["slideLayout", "../slideLayouts/slideLayout1.xml"], ["theme", "../theme/theme1.xml"]]);
      rels(layout, [["slideMaster", "../slideMasters/slideMaster1.xml"]]);
      add(master, "presentationml.slideMaster", `<p:sldMaster ${ns}><p:cSld>${tree("")}</p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
      add(layout, "presentationml.slideLayout", `<p:sldLayout ${ns} type="blank"><p:cSld name="空白">${tree("")}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
      const themeColors = {dk1:"102846", lt1:"FFFFFF", dk2:"173F7E", lt2:"F0F6FF", accent1:"1C5CD4", accent2:"17A196", accent3:"357998", accent4:"A774E1", accent5:"C4523C", accent6:"F6BA40", hlink:"216CED", folHlink:"714EB3"};
      const colors = Object.entries(themeColors).map(([key, color]) => `<a:${key}><a:srgbClr val="${color}"/></a:${key}>`).join("");
      const fonts = '<a:latin typeface="Calibri"/><a:ea typeface="微软雅黑"/><a:cs typeface="Arial"/>';
      const ph = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
      add("ppt/theme/theme1.xml", "theme", `<a:theme ${ns} name="门户"><a:themeElements><a:clrScheme name="门户">${colors}</a:clrScheme><a:fontScheme name="门户"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme><a:fmtScheme name="门户"><a:fillStyleLst>${ph.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${("<a:ln>" + ph + "</a:ln>").repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${ph.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
      slides.forEach(({ kind, title, points }, i) => {
        const path = `ppt/slides/slide${i+1}.xml`, dark = kind === "cover" || kind === "end";
        let id = 1, shapes = "";
        function box(x, y, w, h, color, text = "", size = 15, bold = false) {
          const style = text ? "<a:noFill/>" : fill(color);
          const run = text ? `<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr><a:buNone/></a:pPr><a:r><a:rPr lang="zh-CN" sz="${Math.round(size*100)}" b="${bold ? 1 : 0}">${fill(color)}${fonts}</a:rPr><a:t>${xml(text)}</a:t></a:r></a:p></p:txBody>` : "";
          shapes += `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="元素 ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${pt(x)}" y="${pt(y)}"/><a:ext cx="${pt(w)}" cy="${pt(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${style}<a:ln><a:noFill/></a:ln></p:spPr>${run}</p:sp>`;
        }
        const color = dark ? "B4D5FF" : "2B60B6";
        box(62, 31, 680, 24, color, "深圳国际科技信息中心   /   AI 搜索", 13, true);
        box(821, 31, 92, 24, color, String(i+1).padStart(2, "0") + "   /   " + slides.length, 13);
        box(62, dark ? 147 : 72, 62, 4, dark ? "65DBE1" : "246AFF");
        box(62, dark ? 167 : 81, 837, dark ? 92 : 66, dark ? "FFFFFF" : "153970", title, Math.min(dark ? 44 : 29, 805 / Math.max(title.length, 1)), true);
        const top = dark ? 277 : 158, step = Math.min(dark ? 66 : 118, (488-top) / Math.max(1, points.length));
        points.forEach((point, n) => {
          const y = top + n*step, size = Math.min(21, step*.52, Math.max(12, Math.sqrt(744*step*.68 / Math.max(1,point.length))));
          if (!dark) {
            box(62, y, 836, .7, "DBE6F5");
            box(62, y, 54, step, "2364D9", String(n+1).padStart(2,"0"), Math.min(17,size), true);
          }
          box(dark ? 62 : 125, y, dark ? 834 : 771, step, dark ? "D3E6FF" : "1D385C", point, size);
        });
        rels(path, [["slideLayout", "../slideLayouts/slideLayout1.xml"]]);
        add(path, "presentationml.slide", `<p:sld ${ns}><p:cSld><p:bg><p:bgPr>${fill(dark ? "0C2B5A" : "FFFFFF")}<a:effectLst/></p:bgPr></p:bg>${tree(shapes)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
      });
    } else throw new Error("无法识别下载格式");
    add("[Content_Types].xml", "", `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${parts.join("")}</Types>`);

    // 以 ZIP 的无压缩模式打包，保证离线打开时无需额外脚本。
    const encoder = new TextEncoder(), chunks = [], directory = [];
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [...u16(v), ...u16(v >>> 16)];
    let offset = 0;
    for (const [path, data] of Object.entries(files)) {
      const name = encoder.encode(path), bytes = encoder.encode(data);
      let crc = -1;
      for (const b of bytes) {
        crc ^= b;
        for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      const meta = [20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(~crc), ...u32(bytes.length), ...u32(bytes.length), ...u16(name.length), 0, 0];
      const header = new Uint8Array([80, 75, 3, 4, ...meta, ...name]);
      chunks.push(header, bytes);
      directory.push(80, 75, 1, 2, 20, 0, ...meta, ...Array(10).fill(0), ...u32(offset), ...name);
      offset += header.length + bytes.length;
    }
    const count = u16(chunks.length / 2);
    const end = [80, 75, 5, 6, 0, 0, 0, 0, ...count, ...count, ...u32(directory.length), ...u32(offset), 0, 0];
    return new Blob([...chunks, new Uint8Array(directory), new Uint8Array(end)], { type: mime + extension });
  }

  function copyOutput(button) {
    const body = button.closest(".sk-output").querySelector(".sk-output-body");
    const fail = () => toast("浏览器未允许复制，可以选中内容后手动复制");
    if (!root.navigator.clipboard || !root.navigator.clipboard.writeText) return fail();
    const copy=body.cloneNode(true);
    copy.querySelectorAll(".sk-asset,.sk-result-link,.sk-file-error").forEach(e=>e.remove());
    copy.querySelectorAll("[data-rag-cite]").forEach(c=>c.replaceWith("["+c.textContent+"]"));
    copy.style.cssText="position:fixed;left:-200vw;width:720px;";
    doc.body.append(copy);
    const text=copy.innerText;
    copy.remove();
    root.navigator.clipboard.writeText(text).then(() => toast("已复制"), fail);
  }

  // ---------- 用户消息旁的技能标记、原型说明 ----------
  function buildTurnTag() {
    turnTag = doc.createElement("span");
    turnTag.className = "rag-user-skill";
    turnTag.hidden = true;
    turnTag.innerHTML = `${icon("spark", 13)}<span data-sk-turn-name></span>`;
    doc.getElementById("ragUserMessage").append(turnTag);
  }

  function buildDemoNote() {
    const note = doc.createElement("div");
    note.className="sk-demo-note";
    const options=keys=>keys.map(key=>`<option value="${key}">${examples[key][0]}</option>`).join("");
    note.innerHTML=`<label title="模拟下次执行时第一个技能的返回内容"><select id="skSample" aria-label="切换示例数据，模拟下一次首个技能的返回">
      <option value="">示例数据</option>
      <optgroup label="模拟返回内容">${options(["text","table","image","file","link","mixed","multiple"])}</optgroup>
      <optgroup label="模拟执行提示">${options(["unsuitable","missing","unknown","empty","failed","preview","storage","partial"])}</optgroup>
      </select></label><button type="button" title="恢复默认技能和示例问题">${icon("retry",13)}重置演示</button>`;
    doc.querySelector("#searchResultsPage .portal-search-header").append(note);
    note.querySelector("select").addEventListener("change",event=>{
      const example=examples[event.target.value];
      toast(example?`下次发送时，第一个技能将演示「${example[0]}」`:"已恢复默认示例");
    });
  }
  function applyExample(skills){
    const selector=doc.getElementById("skSample");
    const sample=selector.value;
    if(!sample)return skills;
    selector.value="";
    const [label,build]=examples[sample];
    const first={...skills[0],sample,check:null,required:"",
      steps:["读取资料","执行技能","整理结果"],
      stepNotes:n=>[`使用本轮 ${n} 条资料和 AI 总结`,"处理本轮资料","检查返回内容"],
      done:()=>"已返回"+label};
    if(build)first.build=build;
    else if(sample!=="failed")first.issue=sample;
    return [first,...skills.slice(1)];
  }

  // ---------- 提示条 ----------
  function toast(text, actionLabel, action) {
    if (!toastNode) {
      toastNode = doc.createElement("div");
      toastNode.className = "sk-toast";
      toastNode.setAttribute("role", "status");
      composer.parentElement.append(toastNode);
    }
    toastNode.innerHTML = `<span>${esc(text)}</span>${actionLabel ? `<button type="button">${esc(actionLabel)}</button>` : ""}`;
    const button = toastNode.querySelector("button");
    if (button) button.addEventListener("click", () => { hideToast(); action(); });
    toastNode.hidden = false;
    root.clearTimeout(toastTimer);
    toastTimer = root.setTimeout(hideToast, actionLabel ? 20000 : 3500);
  }

  function hideToast() {
    if (toastNode) toastNode.hidden = true;
  }

  function bindEvents(){
    doc.addEventListener("click",e=>{
      const find=s=>e.target.closest(s);
      const picked=find("[data-sk-item]");
      if(picked)return pick(picked.dataset.skItem);
      if(find(".sk-chip-x")){
        const code=find("[data-sk-code]").dataset.skCode;
        changeSelection(code);
        closePanel();input.focus({preventScroll:true});
        return;
      }
      if(find(".sk-trigger"))return panelOpen?closePanel(true):openPanel();
      if(find(".sk-hub-link"))return goToSkillHub();
      if(find(".sk-demo-note button"))return resetDemo();
      if(panelOpen&&!panel.contains(e.target)&&!(slash && e.target===input))closePanel();
      const opener=find("[data-sk-deck-open]");
      if(opener)return openDeck(find(".sk-asset"),Number(opener.dataset.skDeckOpen));
      if(find("[data-sk-media]"))return openMedia(find(".sk-asset"));
      if(viewer){
        if(e.target===viewer||find("[data-sk-deck-close]"))return closeDeck();
        if(find("[data-sk-deck-go]"))return showDeckPage(Number(find("[data-sk-deck-go]").dataset.skDeckGo));
        if(find("[data-sk-deck-prev]"))return showDeckPage(deckState.index-1);
        if(find("[data-sk-deck-next]"))return showDeckPage(deckState.index+1);
        return;
      }
      if(find("#skBackToResults") && results){
        const area=readingPane();
        area.scrollBy({top:results.getBoundingClientRect().top-area.getBoundingClientRect().top-8,behavior:reducedMotion()?"instant":"smooth"});
        return;
      }
      if(find("[data-sk-details]")){
        const details=results.querySelector("#skProcess");
        const show=details.hidden;
        details.hidden=!show;
        details.open=show;
        find("[data-sk-details]").setAttribute("aria-expanded",String(show));
        readingPane().scrollTop+=results.getBoundingClientRect().top-readingPane().getBoundingClientRect().top-10;
        return;
      }
      if(find("[data-sk-top]"))return readingPane().scrollTo({top:0,behavior:reducedMotion()?"instant":"smooth"});
      if(find("[data-sk-jump]"))return gotoResult(find("[data-sk-jump]").dataset.skJump);
      if(find("[data-sk-copy]"))return copyOutput(find("[data-sk-copy]"));
      if(find("[data-sk-download]"))return saveFile(find(".sk-asset"));
      if(find("[data-sk-preview]")){
        if(!readFile(find(".sk-asset")))return;
        const detail=find(".sk-asset").querySelector(".sk-sheet");
        detail.hidden=!detail.hidden;
        find("[data-sk-preview]").textContent=detail.hidden?"预览":"收起";
        return;
      }
      if(find("[data-sk-rerun]")){
        if(running)return toast("当前技能执行完毕后可重试");
        return runSkills([getSkill(find("[data-sk-rerun]").dataset.skRerun)]);
      }
      if(find("[data-sk-cancel]")){
        const box=find(".sk-warning");
        box.hidden=true;
        refreshNav();
      }
    });
    doc.addEventListener("keydown",e=>{
      if(e.isComposing||e.keyCode===229||(composing&&e.target===input)){
        if(e.target===input&&e.key==="Enter")e.stopPropagation();
        return;
      }
      const stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
      if(e.target===input&&e.key==="Enter"&&e.repeat)return stop();
      if(viewer){
        if(e.key==="Escape" || (deckState && ["ArrowLeft","ArrowRight"].includes(e.key))){
          stop();
          return e.key==="Escape"?closeDeck():showDeckPage(deckState.index+(e.key==="ArrowRight"?1:-1));
        }
        return;
      }
      if(e.key==="Escape" && panelOpen){stop();return closePanel(true);}
      if(panelOpen&&(e.target===filterInput||slash&&e.target===input)){
        if(["ArrowDown","ArrowUp"].includes(e.key)){
          stop();
          if(!items.length)return;
          activeIndex=activeIndex<0?(e.key==="ArrowDown"?0:items.length-1):(activeIndex+(e.key==="ArrowDown"?1:-1)+items.length)%items.length;
          return setActive(true);
        }
        if(e.key==="Enter"){
          if(slash&&e.shiftKey)return closePanel(true);
          stop();
          const item=items[Math.max(0,activeIndex)];
          if(item)return pick(item.dataset.skItem);
          return;
        }
      }
      if(e.key==="Enter" && e.target===input && !e.shiftKey){
        if(running||rag.snapshot().status==="loading"){stop();return;}
        if(!input.value.trim() && selectedCodes.length){
          stop();
          if(!doc.getElementById("ragSend").disabled)runSkills(selectedSkills());
        }
      }
    },true);
    doc.addEventListener("submit",e=>{
      if(e.target!==composer)return;
      if(!running&&!slash&&rag.snapshot().status!=="loading"&&(!selectedCodes.length||input.value.trim()))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(!doc.getElementById("ragSend").disabled)runSkills(selectedSkills());
    },true);
    // 中文候选词上屏前，保留原指令范围，避免选字时误关列表。
    input.addEventListener("compositionstart",()=>{composing=true;});
    input.addEventListener("compositionend",()=>{composing=false;updateInput();});
    input.addEventListener("input",event=>{if(!composing&&!event.isComposing)updateInput();});
    input.addEventListener("selectionchange",()=>{
      if(!composing&&panelOpen&&slash&&doc.activeElement===input&&
         (input.selectionStart<=slash.start||input.selectionEnd>slash.end))closePanel();
    });
    readingPane().addEventListener("scroll",updateActiveResult,{passive:true});
  }
  function resetDemo(){
    try{root.localStorage.removeItem(storeKey());}catch{}
    installed=loadInstalled();
    selectedCodes=[];
    simulatedFailures.clear();
    doc.getElementById("skSample").value="";
    hideToast();closePanel();clearRun();
    input.value="";
    doc.getElementById("ragComposerError").hidden=true;
    rag.submit("人工智能在科研中有哪些应用？",true);
    renderEntry();
    toast("已重置本次演示");
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();
})(window);
