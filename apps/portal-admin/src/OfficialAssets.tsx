import { Check, FileText, GripVertical, Plus, Trash2, Upload, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import type { OfficialAssetControls } from "./App";
import {
  assetFileKind, assetFileSize, assetTimestamp, demoTemplate, outlineModule, templateCategories, templateSkills,
  type KnowledgeFile, type OfficialLibrary, type OfficialTemplate, type OutlineModule, type TemplateOutline, type TemplateSkill,
} from "./official-assets-data";

type Notify = (message: string, tone?: "info" | "success" | "warning" | "error") => void;
type FileItem = { name: string; size: number };
type AssetMode = "official-knowledge" | "official-templates";

const knowledgeAccept = ".pdf,.doc,.docx,.xls,.xlsx";
const templateAccept = ".doc,.docx,.md,.json,.txt";
const parseLabels = { done: "已解析", parsing: "解析中", failed: "解析失败" } as const;
const parseTones = { done: "success", parsing: "info", failed: "danger" } as const;

function AssetDialog({ ui, title, subtitle, width = 640, close, children, footer }: {
  ui: OfficialAssetControls; title: string; subtitle?: string; width?: 560 | 640 | 960 | 1280;
  close: () => void; children: ReactNode; footer: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { ModalHeader } = ui;
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={`modal asset-dialog asset-dialog-${width}`}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <ModalHeader title={title} subtitle={subtitle} close={close} />
      <div className="modal-form">
        <div className="modal-form-body asset-dialog-body">{children}</div>
        <div className="modal-footer">{footer}</div>
      </div>
    </dialog>,
    document.body,
  );
}

function AssetFilePicker({ accept, multiple, title, hint, onFiles }: {
  accept: string; multiple?: boolean; title: string; hint: string; onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div>
      <input
        ref={input} type="file" hidden accept={accept} multiple={multiple}
        onChange={(event) => { onFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }}
      />
      <button
        className={`asset-dropzone${over ? " is-drag-over" : ""}`}
        type="button" onClick={() => input.current?.click()}
        onDragOver={(event) => { if (!event.dataTransfer.types.includes("Files")) return; event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); onFiles(Array.from(event.dataTransfer.files)); }}
      >
        <Upload size={20} strokeWidth={1.2} aria-hidden="true" />
        <span>{title}</span><small>{hint}</small>
      </button>
    </div>
  );
}

function FileQueue({ files, remove }: { files: FileItem[]; remove: (index: number) => void }) {
  if (!files.length) return null;
  return (
    <ul className="arco-upload-list asset-file-queue" role="list" aria-label="已选择的文件">
      {files.map((file, index) => (
        <li className="upload-file-row" key={`${file.name}-${file.size}`}>
          <FileText size={16} strokeWidth={1.2} aria-hidden="true" />
          <span title={file.name}>{file.name}</span>
          <small>{assetFileSize(file.size)}</small>
          <button type="button" aria-label={`移除 ${file.name}`} onClick={() => remove(index)}><X size={16} aria-hidden="true" /></button>
        </li>
      ))}
    </ul>
  );
}

function LibraryForm({ ui, current, close, save }: {
  ui: OfficialAssetControls; current?: OfficialLibrary; close: () => void; save: (name: string, description: string) => boolean;
}) {
  const { Button, FormField } = ui;
  const [name, setName] = useState(current?.name ?? "");
  const [description, setDescription] = useState(current?.description ?? "");
  const [error, setError] = useState("");
  const submit = () => {
    if (!name.trim()) return;
    if (save(name.trim(), description.trim())) close();
    else setError("已有同名知识库，请换一个名称");
  };
  return (
    <AssetDialog ui={ui} title={current ? "编辑知识库" : "新建知识库"} close={close} footer={<>
      <Button variant="outline" onClick={close}>取消</Button><Button variant="primary" disabled={!name.trim()} onClick={submit}>保存</Button>
    </>}>
      <FormField label="知识库名称" required><input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
      }} placeholder="请输入知识库名称" /></FormField>
      <FormField label="说明"><textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="说明收录范围，例如：收录国家层面相关政策文件" /></FormField>
      {error && <p className="asset-form-error" role="alert">{error}</p>}
    </AssetDialog>
  );
}

function KnowledgeUpload({ ui, library, close, upload }: {
  ui: OfficialAssetControls; library: OfficialLibrary; close: () => void; upload: (items: FileItem[]) => void;
}) {
  const { Button } = ui;
  const [queue, setQueue] = useState<FileItem[]>([]);
  const [error, setError] = useState("");
  const add = (files: File[]) => {
    const entries = [...queue];
    files.forEach((file) => {
      if (file.size && /\.(pdf|docx?|xlsx?)$/i.test(file.name) && !entries.some((item) => item.name === file.name && item.size === file.size)) {
        entries.push({ name: file.name, size: file.size });
      }
    });
    setQueue(entries);
    setError(entries.length === queue.length ? "没有可添加的文件（格式不支持、空文件或已在列表中）" : "");
  };
  return (
    <AssetDialog ui={ui} title="上传文件" subtitle={`上传到「${library.name}」，解析完成后可以被报告引用。`} width={960} close={close} footer={<>
      <Button variant="outline" onClick={close}>取消</Button>
      <Button variant="primary" disabled={!queue.length} onClick={() => { upload(queue); close(); }}>{queue.length ? `开始上传（${queue.length}）` : "开始上传"}</Button>
    </>}>
      <AssetFilePicker title="将文件拖拽到此处，或点击选择文件" hint="支持 PDF / Word / Excel，可多选；上传后自动解析" accept={knowledgeAccept} multiple onFiles={add} />
      <FileQueue files={queue} remove={(index) => setQueue((current) => current.filter((_, at) => index !== at))} />
      {error && <p className="asset-form-error" role="alert">{error}</p>}
    </AssetDialog>
  );
}

function RenameFile({ ui, file, close, rename }: { ui: OfficialAssetControls; file: KnowledgeFile; close: () => void; rename: (name: string) => boolean }) {
  const { Button, FormField } = ui;
  const [name, setName] = useState(file.name);
  const [error, setError] = useState("");
  const submit = () => {
    if (!name.trim()) return;
    if (rename(name.trim())) close();
    else setError("这个知识库里已有同名文件，请换一个名称");
  };
  return <AssetDialog ui={ui} title="重命名" close={close} footer={<>
    <Button variant="outline" onClick={close}>取消</Button><Button variant="primary" disabled={!name.trim()} onClick={submit}>保存</Button>
  </>}>
    <FormField label="文件名" required><input value={name} onChange={(event) => { setName(event.target.value); setError(""); }} onKeyDown={(event) => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing) submit();
    }} /></FormField>
    {error && <p className="asset-form-error" role="alert">{error}</p>}
  </AssetDialog>;
}

function SkillDetail({ ui, skill, selected, choose, close }: { ui: OfficialAssetControls; skill: TemplateSkill; selected: boolean; choose: () => void; close: () => void }) {
  const { Button } = ui;
  return (
    <AssetDialog ui={ui} title={skill.name} subtitle={`更新于 ${skill.updated}`} close={close} footer={
      <Button variant="primary" disabled={selected} onClick={() => { choose(); close(); }}>{selected ? "已选择" : "选择"}</Button>
    }>
      <div className="asset-preview-text">
        <p>{skill.intro}</p>
        <h3>可以这样用</h3><ul>{skill.prompts.map((prompt) => <li key={prompt}>{prompt}</li>)}</ul>
        <h3>适用场景</h3>
        <dl className="asset-skill-cases">{skill.cases.map(([title, description]) => <div key={title}><dt>{title}</dt><dd>{description}</dd></div>)}</dl>
      </div>
    </AssetDialog>
  );
}

function SkillPicker({ ui, initial, close, save }: {
  ui: OfficialAssetControls; initial: string[]; close: () => void; save: (values: string[]) => void;
}) {
  const { Button } = ui;
  const [chosen, setChosen] = useState(initial);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("全部");
  const [sort, setSort] = useState("默认排序");
  const [detail, setDetail] = useState<TemplateSkill | null>(null);
  const search = keyword.trim().toLowerCase();
  const categories = ["全部", ...new Set(templateSkills.map((skill) => skill.category))];
  const matching = templateSkills.filter((skill) => (category === "全部" || skill.category === category)
    && [skill.name, skill.desc, ...skill.tags].join(" ").toLowerCase().includes(search));
  if (sort === "使用最多") matching.sort((a, b) => parseFloat(b.calls) - parseFloat(a.calls));
  if (sort === "最近更新") matching.sort((a, b) => b.updated.localeCompare(a.updated));
  const toggle = (name: string) => setChosen((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);

  return <>
    <AssetDialog ui={ui} title="配置 Skill" width={960} close={close} footer={<>
      <Button variant="outline" onClick={close}>取消</Button><Button variant="primary" onClick={() => { save(chosen); close(); }}>确认</Button>
    </>}>
      <div className="asset-selected-skills"><span>当前配置：</span>{chosen.length ? chosen.map((name) => (
        <span className="asset-skill-chip" key={name}>{name}<button type="button" aria-label={`移除 ${name}`} onClick={() => toggle(name)}><X size={12} /></button></span>
      )) : <span>暂无</span>}</div>
      <h3 className="asset-section-title">Skill 广场</h3>
      <div className="resource-subtabs asset-skill-categories" role="group" aria-label="Skill 分类">{categories.map((name) => (
        <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>
      ))}</div>
      <div className="asset-skill-controls">
        <input className="filter-control" type="search" aria-label="搜索 Skill" placeholder="搜索 Skill" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
        <select className="filter-control" aria-label="Skill 排序" value={sort} onChange={(event) => setSort(event.target.value)}>{["默认排序", "使用最多", "最近更新"].map((option) => <option key={option}>{option}</option>)}</select>
      </div>
      <div className="asset-skill-grid">{matching.length ? matching.map((skill) => (
        <article className="asset-skill-card" key={skill.id}>
          <button type="button" className="asset-name-link" onClick={() => setDetail(skill)}>{skill.name}</button>
          <p>{skill.desc}</p>
          <div className="asset-skill-card-action"><button className={`btn ${chosen.includes(skill.name) ? "text" : "default"}`} type="button" aria-pressed={chosen.includes(skill.name)} onClick={() => toggle(skill.name)}>{chosen.includes(skill.name) ? "已选择" : "选择"}</button></div>
        </article>
      )) : <p>没有匹配的 Skill</p>}</div>
    </AssetDialog>
    {detail && <SkillDetail ui={ui} skill={detail} selected={chosen.includes(detail.name)} choose={() => toggle(detail.name)} close={() => setDetail(null)} />}
  </>;
}

function moveOutlineItems<T extends OutlineModule>(items: T[], sourceId: string, targetId: string, before: boolean) {
  const source = items.find((item) => item.id === sourceId);
  if (!source || sourceId === targetId) return items;
  const remaining = items.filter((item) => item.id !== sourceId);
  const targetIndex = remaining.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return items;
  const index = targetIndex + (before ? 0 : 1);
  return [...remaining.slice(0, index), source, ...remaining.slice(index)];
}

function TemplateOutlineEditor({ ui, value, onChange }: { ui: OfficialAssetControls; value: TemplateOutline; onChange: (value: TemplateOutline) => void }) {
  const { Button } = ui;
  const [skillModule, setSkillModule] = useState<string | null>(null);
  const [dragged, setDragged] = useState<{ id: string; parent: string | null } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; before: boolean } | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const modules = [value.title, ...value.chapters.flatMap((chapter) => [chapter, ...chapter.children]), value.ending];
  const selectedModule = modules.find((module) => module.id === skillModule);
  const updateModule = (id: string, patch: Partial<Pick<OutlineModule, "name" | "skills">>) => {
    const edit = <T extends OutlineModule>(module: T): T => module.id === id ? { ...module, ...patch } : module;
    onChange({ title: edit(value.title), chapters: value.chapters.map((chapter) => ({ ...edit(chapter), children: chapter.children.map(edit) })), ending: edit(value.ending) });
  };
  const move = (sourceId: string, targetId: string, parent: string | null, before: boolean) => {
    const chapters = parent
      ? value.chapters.map((chapter) => chapter.id === parent ? { ...chapter, children: moveOutlineItems(chapter.children, sourceId, targetId, before) } : chapter)
      : moveOutlineItems(value.chapters, sourceId, targetId, before);
    onChange({ ...value, chapters });
  };
  const deleteModule = (id: string, parent: string | null) => {
    const chapters = parent
      ? value.chapters.map((chapter) => chapter.id === parent ? { ...chapter, children: chapter.children.filter((child) => child.id !== id) } : chapter)
      : value.chapters.filter((chapter) => chapter.id !== id);
    onChange({ ...value, chapters });
  };
  const moduleField = (module: OutlineModule, label: string, level: "fixed" | "chapter" | "child", parent: string | null = null, children?: ReactNode) => {
    const siblings = parent ? value.chapters.find((chapter) => chapter.id === parent)?.children ?? [] : value.chapters;
    const position = siblings.findIndex((item) => item.id === module.id);
    const drop = dropTarget?.id === module.id ? (dropTarget.before ? " drop-before" : " drop-after") : "";
    return (
      <div
        key={module.id}
        role="group"
        aria-label={module.name || label}
        className={`asset-outline-node asset-outline-${level}${drop}`}
        onDragOver={(event) => {
          if (level === "fixed" || !dragged || dragged.parent !== parent || dragged.id === module.id) return;
          event.preventDefault(); event.stopPropagation();
          const bounds = event.currentTarget.getBoundingClientRect();
          setDropTarget({ id: module.id, before: event.clientY < bounds.top + bounds.height / 2 });
        }}
        onDrop={(event) => {
          if (level === "fixed" || !dragged || dragged.parent !== parent || dropTarget?.id !== module.id) return;
          event.preventDefault(); event.stopPropagation();
          move(dragged.id, module.id, parent, dropTarget.before); setDragged(null); setDropTarget(null);
        }}
      >
        <div className="asset-outline-name-row">
          {level !== "fixed" && <button
            type="button" className="icon-btn asset-outline-grip" draggable title="拖拽或按上下方向键调整顺序"
            aria-label={`调整${module.name || label}的顺序`}
            onDragStart={(event) => { event.stopPropagation(); event.dataTransfer.setData("text/plain", module.id); event.dataTransfer.effectAllowed = "move"; setDragged({ id: module.id, parent }); }}
            onDragEnd={() => { setDragged(null); setDropTarget(null); }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              const before = event.key === "ArrowUp", next = siblings[position + (before ? -1 : 1)];
              if (next) move(module.id, next.id, parent, before);
            }}
          ><GripVertical size={16} aria-hidden="true" /></button>}
          <input className="filter-control" aria-label={`${label}名称`} autoFocus={pendingFocus.current === module.id} value={module.name} onChange={(event) => updateModule(module.id, { name: event.target.value })} />
          {level === "chapter" && <button type="button" className="icon-btn" aria-label="添加二级标题" title="添加二级标题" onClick={() => {
            const child = outlineModule("");
            pendingFocus.current = child.id;
            onChange({ ...value, chapters: value.chapters.map((chapter) => chapter.id === module.id ? { ...chapter, children: [...chapter.children, child] } : chapter) });
          }}><Plus size={16} aria-hidden="true" /></button>}
          {level !== "fixed" && <button type="button" className="icon-btn asset-outline-delete" aria-label="删除章节" title="删除章节" onClick={() => deleteModule(module.id, parent)}><Trash2 size={16} aria-hidden="true" /></button>}
        </div>
        <div className="asset-module-skills">
          {module.skills.map((skill) => <span className="asset-skill-chip" key={skill}>
            <span>{skill}</span>
            <button type="button" aria-label={`移除 ${skill}`} onClick={() => updateModule(module.id, { skills: module.skills.filter((item) => item !== skill) })}><X size={12} aria-hidden="true" /></button>
          </span>)}
          <button type="button" className="asset-outline-skill-trigger" onClick={() => setSkillModule(module.id)}>
            {module.skills.length ? "修改 Skill" : "配置 Skill"}
          </button>
        </div>
        {children && <div className="asset-outline-subsections">{children}</div>}
      </div>
    );
  };
  const addChapter = () => {
    const chapter = { ...outlineModule(""), children: [] };
    pendingFocus.current = chapter.id;
    onChange({ ...value, chapters: [...value.chapters, chapter] });
  };
  return (
    <section className="asset-template-outline" aria-label="模板内容">
      <header className="asset-outline-header">
        <h3 className="asset-section-title">模板内容</h3>
        <Button variant="text" icon={Plus} onClick={addChapter}>添加一级标题</Button>
      </header>
      <div className="asset-outline-groups">
        <section className="asset-outline-group" aria-label="标题">
          <h4>标题</h4>
          {moduleField(value.title, "标题", "fixed")}
        </section>
        <section className="asset-outline-group" aria-label="正文">
          <h4>正文</h4>
          {value.chapters.map((chapter) => moduleField(chapter, "正文", "chapter", null, chapter.children.length > 0
            ? chapter.children.map((child) => moduleField(child, "二级子章节", "child", chapter.id))
            : undefined))}
        </section>
        <section className="asset-outline-group" aria-label="结语">
          <h4>结语</h4>
          {moduleField(value.ending, "结语", "fixed")}
        </section>
      </div>
      {selectedModule && <SkillPicker ui={ui} initial={selectedModule.skills} close={() => setSkillModule(null)} save={(skills) => updateModule(selectedModule.id, { skills })} />}
    </section>
  );
}

function TemplateForm({ ui, initial, templates, close, save }: {
  ui: OfficialAssetControls; initial?: OfficialTemplate; templates: OfficialTemplate[];
  close: () => void; save: (template: OfficialTemplate) => void;
}) {
  const { Button, FormField } = ui;
  const promptHelp = useId();
  const [step, setStep] = useState<"upload" | "generating" | "edit">(initial ? "edit" : "upload");
  const [file, setFile] = useState<FileItem | null>(null);
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<OfficialTemplate | null>(initial ?? null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (step !== "generating" || !file) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const value = Math.min(100, Math.floor((Date.now() - started) / 18));
      setProgress(value);
      if (value === 100) {
        window.clearInterval(timer);
        setDraft(demoTemplate(name.trim(), file));
        setStep("edit");
      }
    }, 80);
    return () => window.clearInterval(timer);
  }, [step, name, file]);

  const chooseFile = ([picked]: File[]) => {
    if (!picked) return;
    const base = picked.name.replace(/\.[^.]+$/, "");
    const sameFile = templates.some((template) => template.file.name.replace(/\.[^.]+$/, "") === base && template.file.size === picked.size);
    if (!picked.size || !/\.(docx?|md|json|txt)$/i.test(picked.name) || picked.size > 50 * 1024 * 1024 || sameFile) {
      setError(sameFile ? "该文件已在官方模板中" : "请选择非空的 Word、Markdown、JSON 或 TXT 文件，且不超过 50 MB");
      return;
    }
    setError("");
    setFile({ name: picked.name, size: picked.size });
    setName(base.slice(0, 30));
  };
  const duplicateName = (value: string) => templates.some((template) => template.id !== initial?.id && template.name === value.trim());
  const next = () => {
    if (!file || !name.trim()) return;
    if (duplicateName(name)) { setError("模板名称重复，请修改后再导入"); return; }
    setError(""); setProgress(0); setStep("generating");
  };
  const change = (patch: Partial<OfficialTemplate>) => { setError(""); setDraft((current) => current ? { ...current, ...patch } : current); };
  const complete = () => {
    if (!draft?.name.trim() || !draft.prompt.trim()) { setError("请填写模板名称和默认提示词"); return; }
    if (duplicateName(draft.name)) { setError("已有同名模板，请换一个名称"); return; }
    const sections = [draft.outline.title, ...draft.outline.chapters.flatMap((chapter) => [chapter, ...chapter.children]), draft.outline.ending];
    if (sections.some((section) => !section.name.trim())) { setError("标题、章节和结语的名称不能为空"); return; }
    const edited = Boolean(initial && (initial.edited || JSON.stringify(initial.outline) !== JSON.stringify(draft.outline)));
    save({ ...draft, name: draft.name.trim(), prompt: draft.prompt.trim(), edited, updatedAt: assetTimestamp() });
    close();
  };
  return (
    <AssetDialog ui={ui} title={initial ? "编辑模板" : "新建模板"} width={step === "upload" ? 640 : 960} close={close} footer={<>
      <Button variant="outline" onClick={() => { if (!initial && step !== "upload") { if (draft) setName(draft.name); setError(""); setDraft(null); setStep("upload"); } else close(); }}>{!initial && step !== "upload" ? "上一步" : "取消"}</Button>
      <Button
        variant="primary"
        disabled={step === "generating" || (step === "upload" ? !file || !name.trim() : !draft?.name.trim() || !draft.prompt.trim())}
        onClick={step === "upload" ? next : complete}
      >{initial ? "保存" : step === "upload" ? "导入" : step === "generating" ? "生成中…" : "确认加入模板"}</Button>
    </>}>
      {!initial && (
        <ol className="arco-steps asset-template-steps" role="list" aria-label="新建模板步骤">
          <li className={step === "upload" ? "arco-steps-item-process" : "arco-steps-item-finish"} aria-current={step === "upload" ? "step" : undefined}>
            <span className="arco-steps-icon" aria-hidden="true">
              {step === "upload" ? "1" : <Check size={16} />}
            </span>
            <span>上传文件{step !== "upload" && <span className="asset-step-status">，已完成</span>}</span>
          </li>
          <li aria-current={step !== "upload" ? "step" : undefined}>
            <span className="arco-steps-icon" aria-hidden="true">2</span>
            <span>确认模板</span>
          </li>
        </ol>
      )}
      {step === "upload" && <>
        <AssetFilePicker accept={templateAccept} title="将模板文件拖拽到此处，或点击选择文件" hint="支持 Word、Markdown、JSON、TXT，单个不超过 50 MB" onFiles={chooseFile} />
        <FileQueue files={file ? [file] : []} remove={() => { setFile(null); setName(""); }} />
        <FormField label="模板名称" required><input maxLength={30} value={name} disabled={!file} onChange={(event) => { setName(event.target.value); setError(""); }} placeholder="选择文件后自动填入，可修改" /></FormField>
      </>}
      {step === "generating" && <div className="asset-template-progress" role="status"><span>正在解析模板…</span><progress max={100} value={progress} aria-label="模板解析进度" /><span>{progress}%</span></div>}
      {step === "edit" && draft && <div className="asset-template-editor">
        <TemplateOutlineEditor ui={ui} value={draft.outline} onChange={(outline) => change({ outline })} />
        <div className="asset-template-settings">
          <FormField label="模板名称" required><input maxLength={initial ? undefined : 30} value={draft.name} onChange={(event) => change({ name: event.target.value })} /></FormField>
          <FormField label="分类"><select value={draft.category} onChange={(event) => change({ category: event.target.value })}>{templateCategories.map((category) => <option key={category}>{category}</option>)}</select></FormField>
          <div className="asset-template-prompt-field">
            <FormField label="默认提示词" required>
              <textarea className="asset-template-prompt" rows={8} aria-describedby={promptHelp} value={draft.prompt} onChange={(event) => change({ prompt: event.target.value })} />
            </FormField>
            <p className="asset-field-note" id={promptHelp}>使用模板时，默认提示词可直接修改。用【】标出需替换的内容。</p>
          </div>
        </div>
      </div>}
      {error && <p className="asset-form-error" role="alert">{error}</p>}
    </AssetDialog>
  );
}

function TemplatePreview({ template }: { template: OfficialTemplate }) {
  const { title, chapters, ending } = template.outline;
  const module = (item: OutlineModule, level: "h3" | "h4" | "h5") => {
    const Heading = level;
    return <div key={item.id}><Heading>{item.name}</Heading>{item.skills.length > 0 && <p>Skill：{item.skills.join("、")}</p>}</div>;
  };
  return <div className="asset-preview-text">
    {module(title, "h3")}
    {chapters.map((chapter) => <section key={chapter.id}>{module(chapter, "h4")}<div className="asset-preview-subsections">{chapter.children.map((child) => module(child, "h5"))}</div></section>)}
    {module(ending, "h4")}
  </div>;
}

export function OfficialAssets({ mode, ui, libraries, setLibraries, templates, setTemplates, library, openLibrary, notify }: {
  mode: AssetMode; ui: OfficialAssetControls; libraries: OfficialLibrary[]; setLibraries: Dispatch<SetStateAction<OfficialLibrary[]>>;
  templates: OfficialTemplate[]; setTemplates: Dispatch<SetStateAction<OfficialTemplate[]>>;
  library?: OfficialLibrary; openLibrary: (id: string | null) => void; notify: Notify;
}) {
  const { Button, DataTable, ActionLinks, StatusTag } = ui;
  const [dialog, setDialog] = useState<ReactNode>(null);
  const replacement = useRef<HTMLInputElement>(null);
  const replacing = useRef<KnowledgeFile | null>(null);
  const close = () => setDialog(null);

  const published = (value: boolean) => <StatusTag value={value ? "已上架" : "已下线"} tone={value ? "success" : "danger"} />;
  const updateLibrary = (id: string, update: (item: OfficialLibrary) => OfficialLibrary) => {
    setLibraries((current) => current.map((item) => item.id === id ? update(item) : item));
  };
  const patchFile = (libraryId: string, id: string, update: (file: KnowledgeFile) => KnowledgeFile) => {
    updateLibrary(libraryId, (item) => ({ ...item, updatedAt: assetTimestamp(), files: item.files.map((file) => file.id === id ? update(file) : file) }));
  };
  const confirm = (action: "删除" | "下架" | "下线", message: string, description: string, commit: () => void) => {
    setDialog(<AssetDialog ui={ui} title={`确认${action}`} width={560} close={close} footer={<>
      <Button variant="outline" onClick={close}>取消</Button><Button variant={action === "删除" ? "danger" : "primary"} onClick={() => { commit(); close(); }}>{action}</Button>
    </>}><p className="confirm-modal-message">{message}</p><p className="confirm-modal-description">{description}</p></AssetDialog>);
  };
  const editLibrary = (current?: OfficialLibrary) => setDialog(<LibraryForm ui={ui} current={current} close={close} save={(name, description) => {
    if (libraries.some((item) => item.id !== current?.id && item.name === name)) {
      return false;
    }
    if (current) updateLibrary(current.id, (item) => ({ ...item, name, description, updatedAt: assetTimestamp() }));
    else setLibraries((items) => [{ id: crypto.randomUUID(), name, description, files: [], published: true, updatedAt: assetTimestamp() }, ...items]);
    notify(current ? "知识库编辑成功" : "知识库新建成功");
    return true;
  }} />);

  const finishParse = (libraryId: string, files: KnowledgeFile[]) => {
    window.setTimeout(() => {
      const names = new Map(files.map((file) => [file.id, file.name]));
      updateLibrary(libraryId, (item) => ({
        ...item, files: item.files.map((file) => names.get(file.id) === file.name && file.parseState === "parsing"
          ? { ...file, parseState: file.name.includes("失败") ? "failed" : "done" } : file),
      }));
    }, 1500);
  };
  const uploadFiles = (current: OfficialLibrary, items: FileItem[]) => {
    const added: KnowledgeFile[] = items.map((file) => ({ ...file, id: crypto.randomUUID(), updatedAt: assetTimestamp(), parseState: "parsing", published: true }));
    updateLibrary(current.id, (item) => ({ ...item, updatedAt: assetTimestamp(), files: [...item.files, ...added] }));
    finishParse(current.id, added);
    notify(`已上传 ${added.length} 个文件，正在解析`);
  };

  if (mode === "official-knowledge" && !library) {
    return <section className="card page-card official-assets-page" aria-label="官方知识库">
      <div className="asset-toolbar"><Button variant="primary" onClick={() => editLibrary()}>新建知识库</Button></div>
      <DataTable
        columns={["知识库", "内容简述", "文件数", "状态", "更新时间"]} label="官方知识库列表" initialPageSize={20} fullTextColumns={["更新时间"]}
        emptyText="暂无官方知识库" columnMinimums={{ 知识库: 176, 内容简述: 240, 文件数: 96, 状态: 96, 更新时间: 164 }}
        rows={libraries.map((item) => ({ id: item.id, 知识库: <button type="button" className="asset-name-link" onClick={() => openLibrary(item.id)}>{item.name}</button>,
          内容简述: item.description || "—", 文件数: `${item.files.length} 个文件`, 状态: published(item.published), 更新时间: item.updatedAt }))}
        rowKey={(row) => row.id}
        actions={(row) => {
          const item = libraries.find((entry) => entry.id === row.id)!;
          return <ActionLinks preserveOrder actions={["编辑", item.published ? "下线" : "上架", "删除"]} onAction={(action) => {
            switch (action) {
              case "编辑": editLibrary(item); break;
              case "上架": updateLibrary(item.id, (entry) => ({ ...entry, published: true, updatedAt: assetTimestamp() })); notify("上架成功"); break;
              case "下线": confirm("下线", `确认下线「${item.name}」？`, "下线后用户端将看不到此知识库。", () => {
                updateLibrary(item.id, (entry) => ({ ...entry, published: false, updatedAt: assetTimestamp() })); notify("下线成功");
              }); break;
              case "删除": confirm("删除", `确认删除「${item.name}」？`, `库内 ${item.files.length} 个文件会一并删除，此操作不可撤销。`, () => {
                setLibraries((items) => items.filter((entry) => entry.id !== item.id)); notify("删除成功");
              }); break;
            }
          }} />;
        }}
      />
      {dialog}
    </section>;
  }

  if (mode === "official-knowledge" && library) {
    const current = library;
    const counts = [
      ["文件总数", current.files.length],
      ["已解析", current.files.filter((file) => file.parseState === "done").length],
      ["解析中", current.files.filter((file) => file.parseState === "parsing").length],
      ["解析失败", current.files.filter((file) => file.parseState === "failed").length],
      ["已上架", current.files.filter((file) => file.published && file.parseState !== "parsing").length],
    ] as const;
    const runFileAction = (file: KnowledgeFile, action: string) => {
      switch (action) {
        case "预览":
          setDialog(<AssetDialog ui={ui} title={file.name} width={960} close={close} footer={<Button variant="outline" onClick={close}>关闭</Button>}>
            <div className="asset-preview-text"><p className="asset-field-note">原型示意内容：正式产品在此展示解析后的原文，可定位到页码。</p>
              <h4>一、概述</h4><p>《{file.name.replace(/\.[^.]+$/, "")}》是「{current.name}」中的一份{assetFileKind(file.name)}文件。</p>
              <h4>二、主要内容</h4><p>文件包括发展背景、现状、重点方向及相关案例。</p>
              <h4>三、使用说明</h4><p>引用本文件时定位到原文段落，具体数据和口径以原文件为准。</p>
            </div>
          </AssetDialog>);
          break;
        case "重试解析":
          patchFile(current.id, file.id, (entry) => ({ ...entry, parseState: "parsing", updatedAt: assetTimestamp() }));
          finishParse(current.id, [file]); break;
        case "替换":
          replacing.current = file; replacement.current?.click(); break;
        case "重命名":
          setDialog(<RenameFile ui={ui} file={file} close={close} rename={(name) => {
            if (current.files.some((entry) => entry.id !== file.id && entry.name === name)) return false;
            if (name !== file.name) {
              patchFile(current.id, file.id, (entry) => ({ ...entry, name, updatedAt: assetTimestamp() }));
              if (file.parseState === "parsing") finishParse(current.id, [{ ...file, name }]);
              notify("已重命名");
            }
            return true;
          }} />);
          break;
        case "上架":
          patchFile(current.id, file.id, (entry) => ({ ...entry, published: true }));
          notify("上架成功"); break;
        case "下架":
          confirm("下架", `确认下架「${file.name}」？`, "下架后文件不再参与报告检索和引用。", () => {
            patchFile(current.id, file.id, (entry) => ({ ...entry, published: false }));
            notify("下架成功");
          }); break;
        case "删除":
          confirm("删除", `确认从「${current.name}」删除「${file.name}」？`, "删除后文件无法恢复。", () => {
            updateLibrary(current.id, (item) => ({ ...item, updatedAt: assetTimestamp(), files: item.files.filter((entry) => entry.id !== file.id) }));
            notify("删除成功");
          }); break;
      }
    };
    return <section className="card page-card official-assets-page" aria-label={current.name}>
      <dl className="asset-file-stats">{counts.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
      <div className="asset-toolbar">
        <Button variant="primary" onClick={() => setDialog(<KnowledgeUpload ui={ui} library={current} close={close} upload={(items) => uploadFiles(current, items)} />)}>上传文件</Button>
      </div>
      <DataTable
        columns={["文件名", "文件类型", "文件大小", "解析状态", "状态", "更新时间"]} label="知识库文件列表" initialPageSize={20} fullTextColumns={["更新时间"]}
        columnMinimums={{ 文件名: 234, 文件类型: 96, 文件大小: 96, 解析状态: 108, 状态: 96, 更新时间: 164 }} emptyText="暂无文件"
        rows={current.files.map((file) => ({
          id: file.id, 文件名: file.name, 文件类型: assetFileKind(file.name), 文件大小: assetFileSize(file.size),
          解析状态: <StatusTag value={parseLabels[file.parseState]} tone={parseTones[file.parseState]} />,
          状态: file.parseState === "parsing" ? "—" : published(file.published),
          更新时间: file.updatedAt,
        }))}
        rowKey={(row) => row.id}
        actions={(row) => {
          const file = current.files.find((entry) => entry.id === row.id)!;
          return <ActionLinks
            preserveOrder compact actions={[file.parseState === "failed" ? "重试解析" : "预览", "替换", "重命名", file.parseState !== "parsing" && (file.published ? "下架" : "上架"), "删除"]}
            disabledActions={!file.published && file.parseState !== "done" ? ["上架"] : []}
            actionTipOverrides={!file.published && file.parseState !== "done" ? { 上架: "解析完成的文件才能上架" } : undefined}
            onAction={(action) => runFileAction(file, action)}
          />;
        }}
      />
      <input ref={replacement} type="file" hidden accept={knowledgeAccept} onChange={(event) => {
        const next = event.target.files?.[0], previous = replacing.current;
        event.target.value = ""; replacing.current = null;
        if (!next || !previous) return;
        if (!next.size || !/\.(pdf|docx?|xlsx?)$/i.test(next.name) || (next.name === previous.name && next.size === previous.size)) {
          notify("请选择格式正确且与当前文件不同的非空文件", "warning"); return;
        }
        const nextFile: KnowledgeFile = { ...previous, name: next.name, size: next.size, updatedAt: assetTimestamp(), parseState: "parsing" };
        patchFile(current.id, previous.id, (entry) => ({ ...entry, ...nextFile, published: entry.published }));
        finishParse(current.id, [nextFile]); notify("已替换文件，正在重新解析");
      }} />
      {dialog}
    </section>;
  }

  const editTemplate = (initial?: OfficialTemplate) => setDialog(<TemplateForm ui={ui} initial={initial} templates={templates} close={close} save={(template) => {
    setTemplates((current) => initial ? current.map((item) => item.id === template.id ? template : item) : [...current, template]);
    notify(initial ? "模板编辑成功" : "模板新建成功");
  }} />);
  const toggleTemplate = (template: OfficialTemplate, published: boolean) => {
    setTemplates((items) => items.map((item) => item.id === template.id ? { ...item, published, updatedAt: assetTimestamp() } : item));
    notify(published ? "上架成功" : "下线成功");
  };
  return <section className="card page-card official-assets-page" aria-label="官方模板">
    <div className="asset-toolbar"><Button variant="primary" onClick={() => editTemplate()}>新建模板</Button></div>
    <DataTable
      columns={["模板", "分类", "状态", "更新时间"]} label="官方模板列表" initialPageSize={20} fullTextColumns={["更新时间"]}
      columnMinimums={{ 模板: 208, 分类: 104, 状态: 96, 更新时间: 164 }} emptyText="暂无官方模板"
      rows={templates.map((template) => ({
        id: template.id, 模板: template.edited ? <span className="asset-edited-template"><span title={template.name}>{template.name}</span><small>内容已编辑</small></span> : template.name,
        分类: template.category, 状态: published(template.published), 更新时间: template.updatedAt,
      }))}
      rowKey={(row) => row.id}
      actions={(row) => {
        const template = templates.find((item) => item.id === row.id)!;
        return <ActionLinks preserveOrder actions={["编辑模板", "预览", template.published ? "下线" : "上架", "删除"]} onAction={(action) => {
          switch (action) {
            case "编辑模板": editTemplate(template); break;
            case "预览": setDialog(<AssetDialog ui={ui} title={template.name} width={960} close={close} footer={<Button variant="outline" onClick={close}>关闭</Button>}><TemplatePreview template={template} /></AssetDialog>); break;
            case "上架": toggleTemplate(template, true); break;
            case "下线": confirm("下线", `确认下线「${template.name}」？`, "下线后用户端将看不到此模板。", () => toggleTemplate(template, false)); break;
            case "删除": confirm("删除", `确认删除「${template.name}」？`, "删除后模板无法恢复。", () => {
              setTemplates((items) => items.filter((item) => item.id !== template.id)); notify("删除成功");
            }); break;
          }
        }} />;
      }}
    />
    {dialog}
  </section>;
}
