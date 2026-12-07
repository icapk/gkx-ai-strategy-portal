export type ParseState = "done" | "parsing" | "failed";
type AssetFileInfo = { name: string; size: number };

export type KnowledgeFile = AssetFileInfo & {
  id: string; updatedAt: string; parseState: ParseState; published: boolean;
};
export type OfficialLibrary = {
  id: string; name: string; description: string; updatedAt: string; published: boolean; files: KnowledgeFile[];
};
export type OutlineModule = { id: string; name: string; skills: string[] };
export type OutlineChapter = OutlineModule & { children: OutlineModule[] };
export type TemplateOutline = { title: OutlineModule; chapters: OutlineChapter[]; ending: OutlineModule };
export type OfficialTemplate = {
  id: string; name: string; category: string; prompt: string; file: AssetFileInfo;
  published: boolean; updatedAt: string; edited: boolean; outline: TemplateOutline;
};
export type TemplateSkill = {
  id: string; name: string; desc: string; category: string; tags: string[];
  calls: string; updated: string; prompts: string[]; cases: [string, string][]; intro: string;
};

export function assetTimestamp() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace("T", " ");
}

export function assetFileSize(size: number) {
  return size >= 1_048_576 ? `${(size / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function assetFileKind(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const kinds: Record<string, string> = { pdf: "PDF", doc: "Word", docx: "Word", xls: "Excel", xlsx: "Excel", md: "Markdown" };
  return kinds[extension] ?? extension.toUpperCase();
}

export function outlineModule(name: string, skills: string[] = []): OutlineModule {
  return { id: crypto.randomUUID(), name, skills };
}

function makeOutline(name: string, chapters: string[]): TemplateOutline {
  const numbering = ["一", "二", "三", "四", "五", "六", "七", "八"];
  return {
    title: outlineModule(name),
    chapters: chapters.map((chapter, index) => ({ ...outlineModule(chapter === "附件" ? chapter : `${numbering[index] ?? index + 1}、${chapter}`), children: [] })),
    ending: outlineModule("结语"),
  };
}

export const officialLibraries: OfficialLibrary[] = [
  {
    "id": "kb2",
    "name": "国家政策文件库",
    "description": "收录国家层面低空经济相关政策文件，包括指导意见、实施方案、管理规定和扶持政策。",
    "published": true,
    "updatedAt": "2026-11-26 16:02",
    "files": [
      {
        "id": "f1",
        "name": "低空经济发展指导意见（2024）.pdf",
        "size": 2202010,
        "updatedAt": "2026-11-20 09:12",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f2",
        "name": "通用航空装备创新应用实施方案.pdf",
        "size": 3565158,
        "updatedAt": "2026-11-20 09:15",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f3",
        "name": "民用无人驾驶航空器运行安全管理规定.docx",
        "size": 629146,
        "updatedAt": "2026-11-18 14:40",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f4",
        "name": "低空空域管理改革试点政策汇编.pdf",
        "size": 8598323,
        "updatedAt": "2026-11-26 16:02",
        "parseState": "parsing",
        "published": true
      },
      {
        "id": "f5",
        "name": "各地低空经济扶持政策对照表.xlsx",
        "size": 1363149,
        "updatedAt": "2026-11-18 14:42",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f6",
        "name": "国家低空经济标准化建设指南.pdf",
        "size": 1887437,
        "updatedAt": "2026-11-15 11:20",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f7",
        "name": "低空基础设施建设支持政策摘要.docx",
        "size": 419430,
        "updatedAt": "2026-11-15 11:22",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f8",
        "name": "无人机产业税收优惠目录.pdf",
        "size": 5872026,
        "updatedAt": "2026-11-10 08:05",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f14",
        "name": "低空经济试点政策（2023—2025年）.pdf",
        "size": 1258291,
        "updatedAt": "2026-11-10 08:08",
        "parseState": "done",
        "published": false
      }
    ]
  },
  {
    "id": "kb3",
    "name": "统计公报库",
    "description": "国家和省市统计公报、统计年鉴，用于报告中的宏观数据引用。",
    "published": true,
    "updatedAt": "2026-11-22 17:10",
    "files": [
      {
        "id": "f21",
        "name": "国民经济和社会发展统计公报（2025）.pdf",
        "size": 4404019,
        "updatedAt": "2026-11-22 17:10",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f22",
        "name": "广东省国民经济和社会发展统计公报（2025）.pdf",
        "size": 3774874,
        "updatedAt": "2026-11-22 17:12",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f23",
        "name": "民用航空行业发展统计公报（2025）.pdf",
        "size": 2936013,
        "updatedAt": "2026-11-21 10:30",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f24",
        "name": "交通运输行业发展统计公报（2025）.pdf",
        "size": 5347738,
        "updatedAt": "2026-11-21 10:32",
        "parseState": "failed",
        "published": true
      },
      {
        "id": "f25",
        "name": "深圳统计年鉴2026.pdf",
        "size": 12582912,
        "updatedAt": "2026-11-20 15:40",
        "parseState": "done",
        "published": true
      }
    ]
  },
  {
    "id": "kb4",
    "name": "行业研报库",
    "description": "采购的行业研报，已获准用于报告检索；原文不开放预览和下载。",
    "published": true,
    "updatedAt": "2026-11-18 11:05",
    "files": [
      {
        "id": "f31",
        "name": "2026低空经济发展报告.pdf",
        "size": 7130317,
        "updatedAt": "2026-11-18 11:05",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f32",
        "name": "eVTOL整机厂商竞争力分析.pdf",
        "size": 1153434,
        "updatedAt": "2026-11-18 11:06",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f33",
        "name": "城市空中交通市场展望.pdf",
        "size": 4613734,
        "updatedAt": "2026-11-16 09:50",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f34",
        "name": "低空物流应用场景研究.pdf",
        "size": 2306867,
        "updatedAt": "2026-11-16 09:52",
        "parseState": "done",
        "published": true
      },
      {
        "id": "f35",
        "name": "低空经济基础设施投资测算.pdf",
        "size": 943718,
        "updatedAt": "2026-11-12 10:20",
        "parseState": "done",
        "published": false
      }
    ]
  }
];

export const templateCategories = [
  "战略规划",
  "产业研究",
  "政策解读",
  "专题研判",
  "调研评估",
  "汇报总结"
];

const templateSeeds = [
  ["tp1", "行业研究报告模板", "产业研究", "研究【地域范围】的【行业】产业，梳理【时间范围】内的市场格局、产业链环节和发展趋势。", "2026-11-27 09:40", 38, ["研究背景", "市场格局", "产业链分析", "趋势研判", "策略建议"]],
  ["tp2", "战略规划报告模板", "战略规划", "为【规划主体】编制【规划期限】的发展战略规划，目标定位是【目标定位】。", "2026-11-25 15:12", 52, ["基础与形势", "总体思路", "重点任务", "保障措施", "附件"]],
  ["tp3", "政策解读报告模板", "政策解读", "解读【政策文件】，面向【面向的读者】说明核心条款、影响对象和落地建议。", "2026-11-20 11:05", 31, ["出台背景", "核心条款", "影响对象", "落地建议"]],
  ["tp4", "专题研判简报模板", "专题研判", "围绕【时间范围】的【事件或议题】编写专题研判简报，提示风险并给出建议。", "2026-11-18 16:30", 27, ["要点提示", "态势分析", "风险提示", "建议"]],
  ["tp5", "科技态势分析报告模板", "专题研判", "分析【技术领域】的技术态势，重点关注【国家或区域】的研发布局、领军团队和产业化进展。", "2026-11-12 10:10", 64, ["技术路线", "研发布局", "领军团队", "产业化进展"]],
  ["tp6", "对标分析报告模板", "调研评估", "以【对标主体】为对象，对标【对标对象】，重点比较【重点指标】并提出追赶建议。", "2026-11-08 10:20", 45, ["对标对象", "指标对比", "能力对比", "举措对比", "追赶建议"]],
  ["tp7", "专家观点综述模板", "专题研判", "围绕【综述主题】汇总专家观点，议题范围包括【议题范围】，观点来源为【观点来源】。", "2026-11-05 14:22", 88, ["议题分类", "各方观点", "共识与分歧"]],
  ["tp13", "区域产业规划报告模板", "战略规划", "为【市或区】编制【主导产业】产业规划，规划期限为【规划期限】。", "2026-10-28 11:20", 76, ["发展基础", "空间布局", "重点工程", "实施保障"]],
  ["tp8", "年度重点课题报告模板", "汇报总结", "撰写课题《【课题名称】》的结题报告，该课题于【立项时间】立项，主要结论方向为【主要结论方向】。", "2026-11-18 14:52", 42, ["研究背景", "研究过程", "主要结论", "政策建议"]],
  ["tp9", "调研报告模板", "调研评估", "围绕【调研主题】撰写调研报告，调研走访了【地区或单位】。", "2026-11-16 17:00", 35, ["调研背景", "调研情况", "发现的问题", "对策建议"]],
  ["tp10", "决策参考（内参）模板", "专题研判", "针对【情况或问题】撰写决策参考，给出判断和建议。", "2026-11-10 09:30", 58, ["情况", "判断", "建议"]],
  ["tp11", "人才发展分析报告模板", "产业研究", "分析【地区或行业】的【人才类别】发展情况，统计口径为【统计口径】。", "2026-11-06 11:15", 47, ["人才现状", "结构分析", "人才需求", "引育建议"]],
  ["tp12", "态势周报模板", "专题研判", "汇总【跟踪领域】在【本期起止日期】的动态，形成态势周报。", "2026-10-30 16:40", 29, ["本周要点", "动向跟踪", "下期关注"]]
] as const;

export const officialTemplates: OfficialTemplate[] = templateSeeds.map(([id, name, category, prompt, updatedAt, size, chapters]) => ({
  id, name, category, prompt: prompt + "完成后交付 Word 格式文档。", updatedAt,
  file: { name: name + ".docx", size: size * 1024 }, published: true, edited: false, outline: makeOutline(name, [...chapters]),
}));

export const templateSkills: TemplateSkill[] = [
  {
    "id": "strategy",
    "name": "战略分析",
    "desc": "把模糊方向问题转化为可比较的战略选项，呈现评价维度、推荐理由、替代方案与实施条件。",
    "category": "战略分析",
    "tags": [
      "赛道选择",
      "多方案比较"
    ],
    "calls": "6.8K",
    "updated": "2026-10-28",
    "prompts": [
      "比较深圳低空经济三个优先布局方向，并解释推荐与暂缓理由。",
      "评估该赛道是否适合未来三年重点布局，列出关键条件。",
      "为战略建议补充替代方案、退出条件和监测指标。"
    ],
    "cases": [
      [
        "方向选择",
        "比较方向、权重与优先级"
      ],
      [
        "资源配置",
        "对照优势短板安排投入"
      ],
      [
        "战略落地",
        "形成阶段任务与判断指标"
      ]
    ],
    "intro": "组合战略选项比较、赛道优先级研判和风险边界检查。优先调用已授权的专题结论和指标，逐项保留依据。"
  },
  {
    "id": "industry",
    "name": "产业研究",
    "desc": "串联产业链、技术链、企业梯队和区域竞争信息，识别产业环节、关键短板与补链机会。",
    "category": "产业研究",
    "tags": [
      "产业链分析",
      "七链结论"
    ],
    "calls": "5.4K",
    "updated": "2026-10-26",
    "prompts": [
      "分析低空经济产业链的关键环节、短板与目标企业。",
      "比较大湾区城市在重点产业环节的竞争位置。",
      "识别未来三年的补链机会与需要核实的假设。"
    ],
    "cases": [
      [
        "产业链诊断",
        "识别节点、堵点与本地配套"
      ],
      [
        "区域对标",
        "统一口径比较区域能力"
      ],
      [
        "企业筛选",
        "形成企业梯队与纳入理由"
      ]
    ],
    "intro": "优先复用科技专题服务系统已沉淀的链条结论，再补充本次任务所需证据，避免重复从头分析。"
  },
  {
    "id": "argument",
    "name": "观点论证",
    "desc": "围绕一个判断整理支持证据、推理链、反方观点、关键假设和可证伪条件。",
    "category": "观点论证",
    "tags": [
      "反方校验",
      "假设边界"
    ],
    "calls": "3.1K",
    "updated": "2026-10-24",
    "prompts": [
      "论证“优先发展运行服务而非全面布局整机制造”是否成立。",
      "针对核心结论提出最强反方观点和失败条件。",
      "判断现有证据是否足以支持该结论。"
    ],
    "cases": [
      [
        "观点形成",
        "将决策问题凝练成可检验论点"
      ],
      [
        "依据审查",
        "检查证据与结论是否匹配"
      ],
      [
        "边界识别",
        "明确成立条件和反例"
      ]
    ],
    "intro": "既协助形成论点，也主动暴露证据缺口；观点经用户确认后再进入报告正文。"
  },
  {
    "id": "evidence",
    "name": "证据核验",
    "desc": "检查关键结论的来源、时效、相关性和引用关系，区分原文引用、指标计算与事实推断。",
    "category": "证据核验",
    "tags": [
      "数据溯源",
      "质量检查"
    ],
    "calls": "8.2K",
    "updated": "2026-11-02",
    "prompts": [
      "检查报告中哪些关键判断缺少直接支撑。",
      "找出过期、口径不一致或彼此冲突的引用。",
      "评估结论证据覆盖度并列出人工核查项。"
    ],
    "cases": [
      [
        "提交前检查",
        "检查引用完整度和结论覆盖"
      ],
      [
        "数据更新",
        "识别新数据影响的结论"
      ],
      [
        "证据审阅",
        "核对原文、指标和推断边界"
      ]
    ],
    "intro": "把可信度问题转成可定位的来源缺失、过期资料、口径冲突和人工复核事项。"
  },
  {
    "id": "technology",
    "name": "技术研判",
    "desc": "结合技术链、科研活动、论文专利与产业化指标，分析路线差异、技术阶段和潜在瓶颈。",
    "category": "技术研判",
    "tags": [
      "技术路线",
      "成熟度"
    ],
    "calls": "2.7K",
    "updated": "2026-10-22",
    "prompts": [
      "比较该领域主要技术路线及其产业化准备程度。",
      "识别未来三年值得关注的技术短板和潜在拐点。",
      "检查论文、专利和产业化指标是否共同支持当前判断。"
    ],
    "cases": [
      [
        "路线比较",
        "识别路线差异与关键取舍"
      ],
      [
        "技术窗口",
        "评估趋势、成熟度与不确定性"
      ],
      [
        "研发规划",
        "提出可验证的研发重点"
      ]
    ],
    "intro": "优先调用专题系统已有技术链阶段结论，并呈现数据更新时间、指标口径与待核验假设。"
  },
  {
    "id": "policy",
    "name": "政策分析",
    "desc": "按适用主体、申报条件和有效期筛选政策，并结合区域指标解释匹配理由。",
    "category": "政策分析",
    "tags": [
      "政策比对",
      "区域适配"
    ],
    "calls": "4.6K",
    "updated": "2026-10-29",
    "prompts": [
      "筛选适用于科技企业的政策，说明匹配条件和材料要求。",
      "比较相关地区的产业政策重点与适用对象。",
      "分析政策变化是否影响当前布局建议。"
    ],
    "cases": [
      [
        "政策比对",
        "识别差异与适用范围"
      ],
      [
        "政策匹配",
        "按主体条件筛选政策"
      ],
      [
        "影响分析",
        "评估政策变化对既有结论的影响"
      ]
    ],
    "intro": "结合科技信息展示系统政策和区域指标；政策适配结论仍应回到正式政策来源核验。"
  },
  {
    "id": "writer",
    "name": "研究报告写作",
    "desc": "将已确认的研究问题、结论和证据组织为层次清楚、适合目标读者的报告结构。",
    "category": "报告写作",
    "tags": [
      "报告结构",
      "表达优化"
    ],
    "calls": "12.4K",
    "updated": "2026-11-01",
    "prompts": [
      "把已确认的研究结论整理为领导摘要和完整章节结构。",
      "检查章节之间是否重复、断层或结论不一致。",
      "优化表达，但不要改变事实、口径和结论边界。"
    ],
    "cases": [
      [
        "结构编排",
        "组织摘要、结论与分析章节"
      ],
      [
        "表达润色",
        "提升清晰度与阅读节奏"
      ],
      [
        "版本适配",
        "生成决策版和研究版"
      ]
    ],
    "intro": "只负责结构和表达组织，不补造研究事实；证据不足时保留待核查标记。"
  },
  {
    "id": "deep-research",
    "name": "深度研究编排",
    "desc": "拆解研究问题，安排多源检索、交叉验证与结论合并，适合产业和技术专题研究。",
    "category": "产业研究",
    "tags": [
      "研究计划",
      "证据合并"
    ],
    "calls": "18.4K",
    "updated": "2026-11-03",
    "prompts": [
      "把研究问题拆成可执行的检索与分析任务。",
      "列出需要交叉核验的关键判断和信源。",
      "汇总已有分析成果并指出仍缺少的证据。"
    ],
    "cases": [
      [
        "问题拆解",
        "形成研究问题树"
      ],
      [
        "证据收集",
        "安排信源与交叉核验"
      ],
      [
        "结论综合",
        "区分事实、推断与假设"
      ]
    ],
    "intro": "支持多阶段研究编排。正式接入时需以项目授权的数据与服务能力为准。"
  }
];

const generationExamples: { match: RegExp; category: string; chapters: string[]; skills: string[] }[] = [
  { match: /规划|方案/, category: "战略规划", chapters: ["发展基础", "总体思路", "重点任务", "保障措施"], skills: ["研究报告写作", "战略分析"] },
  { match: /调研|走访|考察|对标|评估/, category: "调研评估", chapters: ["调研背景", "调研情况", "发现的问题", "对策建议"], skills: ["研究报告写作", "证据核验"] },
  { match: /政策|解读/, category: "政策解读", chapters: ["出台背景", "核心条款", "影响对象", "落地建议"], skills: ["政策分析", "研究报告写作"] },
  { match: /技术|科技/, category: "专题研判", chapters: ["技术路线", "研发布局", "领军团队", "产业化进展"], skills: ["技术研判", "产业研究"] },
  { match: /周报|月报|动态|态势/, category: "专题研判", chapters: ["本期要点", "动向跟踪", "下期关注"], skills: ["证据核验", "研究报告写作"] },
  { match: /产业|行业|市场/, category: "产业研究", chapters: ["研究背景", "市场格局", "产业链分析", "趋势研判", "策略建议"], skills: ["产业研究", "观点论证", "研究报告写作"] },
  { match: /战略|决策|建议/, category: "战略规划", chapters: ["情况", "判断", "建议"], skills: ["战略分析", "观点论证"] },
  { match: /年度|课题|总结|汇报/, category: "汇报总结", chapters: ["背景与目标", "工作进展", "主要成果", "下一步安排"], skills: ["研究报告写作", "证据核验"] },
];

export function demoTemplate(name: string, file: AssetFileInfo): OfficialTemplate {
  const fileBase = file.name.replace(/\.[^.]+$/, "");
  const example = generationExamples.find((rule) => rule.match.test(fileBase));
  const outline = makeOutline(fileBase, example?.chapters ?? ["背景与目的", "主要情况", "分析判断", "结论与建议"]);
  const recommended = example?.skills ?? ["研究报告写作", "证据核验"];
  outline.title.skills = ["研究报告写作"];
  outline.ending.skills = ["研究报告写作"];
  outline.chapters.forEach((chapter, index) => { chapter.skills = [recommended[index % recommended.length]]; });
  outline.chapters[0].children = [outlineModule("研究范围"), outlineModule("分析框架")];
  const kind = fileBase.match(/报告|规划|方案|简报|综述|总结|周报|建议书/)?.[0] ?? "报告";
  return {
    id: crypto.randomUUID(), name, file, outline, category: example?.category ?? "战略规划",
    prompt: `请参照上传文件的结构和写法，以【报告主题】为主题撰写一份${kind}，重点说明【核心议题】，数据截至【数据截止时间】。完成后交付 Word 格式文档。`,
    published: true, updatedAt: assetTimestamp(), edited: false,
  };
}
