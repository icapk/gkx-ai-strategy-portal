import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  ClipboardCheck,
  Copy,
  Database,
  FileBarChart,
  FileText,
  FolderOpen,
  GripVertical,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  Menu,
  MessageSquareMore,
  Minus,
  MoreHorizontal,
  Pin,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { cloneElement, createElement, isValidElement, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "../../../assets/announcement-scroll.js";
import "../../../assets/announcement-scroll.css";
import "./comment-queue.css";
import { OfficialAssets } from "./OfficialAssets";
import { officialLibraries, officialTemplates } from "./official-assets-data";

type PageKey =
  | "report-management"
  | "announcement-management"
  | "official-knowledge"
  | "official-templates"
  | "workflow-center"
  | "form-center"
  | "audit-content"
  | "event-info"
  | "event-dashboard"
  | "message-code-management"
  | "org-management"
  | "user-management"
  | "role-management"
  | "page-management"
  | "resource-management"
  | "permission-config";

type AuditContentTab = "comments" | "scholars" | "reports";

type ModalType =
  | "report"
  | "tracking"
  | "user"
  | "role"
  | "page"
  | "delete"
  | null;

type ModalMode = "create" | "edit" | "detail" | "batch";
type ModalPayload = Record<string, string>;
type ModalSave = (values: ModalPayload) => void;
type ModalOptions = {
  mode?: ModalMode;
  payload?: ModalPayload;
  onConfirm?: () => void;
  onSave?: ModalSave;
};
type OpenModal = (type: ModalType, options?: ModalOptions) => void;

type FeedbackNotice = {
  id: number;
  message: string;
  tone: FeedbackTone;
};

type FeedbackTone = "info" | "success" | "warning" | "error";
type Notify = (message: string, tone?: FeedbackTone) => void;

type NavChild = { key: PageKey; label: string };

type NavItem = {
  label: string;
  key?: PageKey;
  children?: NavChild[];
  adminOnly?: boolean;
};

type NavSection = {
  label: string;
  items: NavItem[];
};

const navSections: NavSection[] = [
  {
    label: "系统管理",
    items: [
      { key: "report-management", label: "报告管理" },
      { key: "announcement-management", label: "公告管理" },
      {
        label: "官方资产",
        children: [
          { key: "official-knowledge", label: "官方知识库" },
          { key: "official-templates", label: "官方模板" },
        ],
      },
      {
        label: "审核管理",
        children: [
          { key: "workflow-center", label: "流程中心" },
          { key: "form-center", label: "表单中心" },
          { key: "audit-content", label: "评论审核" },
        ],
      },
      {
        label: "埋点管理",
        children: [
          { key: "event-info", label: "埋点信息管理" },
          { key: "event-dashboard", label: "埋点数据统计" },
        ],
      },
    ],
  },
  {
    label: "权限管理",
    items: [
      { key: "user-management", label: "用户管理" },
      { key: "role-management", label: "角色管理" },
      { key: "page-management", label: "页面管理" },
      { key: "resource-management", label: "资源管理" },
      { key: "permission-config", label: "权限配置" },
    ],
  },
  {
    label: "消息待办",
    items: [
      { key: "message-code-management", label: "消息待办码管理", adminOnly: true },
    ],
  },
];

const currentAdminRole = "系统管理员";
const adminOnlyPages: ReadonlySet<PageKey> = new Set<PageKey>(["message-code-management"]);
const canAccessPage = (key: PageKey) => !adminOnlyPages.has(key) || currentAdminRole === "系统管理员";

const visibleNavSections = navSections
  .map((section) => ({
    ...section,
    items: section.items
      .map((item) => item.children
        ? { ...item, children: item.children.filter((child) => canAccessPage(child.key)) }
        : item)
      .filter((item) => item.key ? canAccessPage(item.key) : Boolean(item.children?.length)),
  }))
  .filter((section) => section.items.length > 0);

const allMenuItems = visibleNavSections.flatMap((section) =>
  section.items.flatMap((item) => item.key ? [{ key: item.key, label: item.label }] : item.children ?? [])
);

const pageLabels: Record<PageKey, string> = {
  "report-management": "报告管理",
  "announcement-management": "公告管理",
  "official-knowledge": "官方知识库",
  "official-templates": "官方模板",
  "workflow-center": "流程中心",
  "form-center": "表单中心",
  "audit-content": "评论审核",
  "event-info": "埋点信息管理",
  "event-dashboard": "埋点数据统计",
  "message-code-management": "消息待办码管理",
  "org-management": "组织管理",
  "user-management": "用户管理",
  "role-management": "角色管理",
  "page-management": "页面管理",
  "resource-management": "资源管理",
  "permission-config": "权限配置",
};

const ACTIVE_PAGE_STORAGE_KEY = "gkx-portal-admin:active-page:v1";
const AUDIT_TAB_STORAGE_KEY = "gkx-portal-admin:audit-tab:v1";
const REPORT_OPERATION_RECORDS_STORAGE_KEY = "gkx-portal-admin:operation-records-open:v1";

function readStoredActivePage(): PageKey {
  if (typeof window === "undefined") return "report-management";
  try {
    const pageParam = new URLSearchParams(window.location.search).get("page");
    if (pageParam === "audit-content") return "audit-content";
    if (pageParam === "message-code-management" && canAccessPage("message-code-management")) return "message-code-management";
    const stored = window.localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY);
    return stored && Object.prototype.hasOwnProperty.call(pageLabels, stored) && canAccessPage(stored as PageKey) ? stored as PageKey : "report-management";
  } catch {
    return "report-management";
  }
}

function readStoredAuditTab(): AuditContentTab {
  if (typeof window === "undefined") return "comments";
  try {
    if (new URLSearchParams(window.location.search).get("page") === "audit-content") return "comments";
    const stored = window.localStorage.getItem(AUDIT_TAB_STORAGE_KEY);
    return stored === "comments" || stored === "scholars" || stored === "reports" ? stored : "comments";
  } catch {
    return "comments";
  }
}

function readStoredReportOperationRecordsOpen() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(REPORT_OPERATION_RECORDS_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

const breadcrumbParents: Partial<Record<PageKey, string>> = {
  "workflow-center": "审核管理",
  "form-center": "审核管理",
  "event-info": "埋点管理",
  "event-dashboard": "埋点管理",
};

const breadcrumbParentTargets: Partial<Record<PageKey, PageKey>> = {
  "workflow-center": "workflow-center",
  "form-center": "workflow-center",
  "event-info": "event-info",
  "event-dashboard": "event-info",
};

const breadcrumbSections: Record<PageKey, "系统管理" | "权限管理" | "审核管理" | "官方资产" | "消息待办"> = {
  "report-management": "系统管理",
  "announcement-management": "系统管理",
  "official-knowledge": "官方资产",
  "official-templates": "官方资产",
  "workflow-center": "系统管理",
  "form-center": "系统管理",
  "audit-content": "审核管理",
  "event-info": "系统管理",
  "event-dashboard": "系统管理",
  "message-code-management": "消息待办",
  "org-management": "权限管理",
  "user-management": "权限管理",
  "role-management": "权限管理",
  "page-management": "权限管理",
  "resource-management": "权限管理",
  "permission-config": "权限管理",
};

const reportTypeOptions = ["研究报告", "洞察报告", "战略咨询报告"];
const reportSourceOptions = ["平台创作", "用户创造", "外部研报"];
const reportDomainOptions = ["机械运输", "信息电子", "化学与化学工程", "能源动力", "土木建筑", "环境与水利", "农业", "医药卫生"];
const reportTopicOptions = ["新能源专题库", "数字基建专题库", "公共卫生专题库", "环境保护专题库", "人工智能专题库"];
const reportSortFieldOptions = ["上传时间"] as const;
type ReportSortField = (typeof reportSortFieldOptions)[number];
type ReportSortDirection = "升序" | "降序";
type ReportStatus = "待上架" | "草稿" | "待审核" | "已驳回" | "已上架" | "已下架" | "发布失败";
type ReportRow = {
  报告标题: string;
  报告来源: string;
  报告类型: string;
  所属栏目: string;
  署名信息: string;
  行业分类: string;
  状态: ReportStatus;
  版本信息: string;
  上传时间: string;
  置顶: boolean;
  内容摘要?: string;
  主题分类?: string;
  发布机构?: string;
  发布时间?: string;
  驳回原因?: string;
  审核人?: string;
  审核时间?: string;
  下架原因?: string;
};
const statusOptions = ["启用", "禁用"];
const roleOptions = ["普通用户", "机构用户", "政府用户"];
const resourcePermissionOptions = ["人才库资源", "报告资源", "智库资源"];

const reportRows: ReportRow[] = [
  { 报告标题: "先进储能技术发展研究", 报告来源: "平台创作", 报告类型: "研究报告", 所属栏目: "研究报告", 署名信息: "作者：平台创作", 行业分类: "能源动力", 状态: "待上架", 版本信息: "V1.0 · 2026-09-30 09:50", 上传时间: "2026-09-30", 置顶: false, 主题分类: "新能源专题库", 发布机构: "国科信研究中心", 发布时间: "2026-09-30" },
  { 报告标题: "未来产业报告：智能制造", 报告来源: "平台创作", 报告类型: "研究报告", 所属栏目: "研究报告", 署名信息: "作者：平台创作", 行业分类: "机械运输", 状态: "草稿", 版本信息: "尚未提交", 上传时间: "2026-09-28", 置顶: false, 主题分类: "数字基建专题库", 发布机构: "国科信研究中心", 发布时间: "2026-09-28" },
  { 报告标题: "新能源汽车消费趋势洞察", 报告来源: "用户创造", 报告类型: "洞察报告", 所属栏目: "洞察报告", 署名信息: "作者：陈思敏", 行业分类: "机械运输", 状态: "待审核", 版本信息: "V1.2 · 2026-09-27 09:50", 上传时间: "2026-09-27", 置顶: false, 主题分类: "新能源专题库", 发布机构: "个人创作者", 发布时间: "2026-09-27" },
  { 报告标题: "TR报告：人工智能", 报告来源: "平台创作", 报告类型: "战略咨询报告", 所属栏目: "战略咨询报告", 署名信息: "作者：平台创作", 行业分类: "信息电子", 状态: "已驳回", 版本信息: "V1.0 · 2026-09-25 09:50", 上传时间: "2026-09-25", 置顶: false, 主题分类: "人工智能专题库", 发布机构: "国科信研究中心", 发布时间: "2026-09-25" },
  { 报告标题: "量子计算产业研究", 报告来源: "平台创作", 报告类型: "研究报告", 所属栏目: "研究报告", 署名信息: "作者：平台创作", 行业分类: "信息电子", 状态: "已上架", 版本信息: "线上 V1.1 · 2026-09-20 09:50", 上传时间: "2026-09-20", 置顶: false, 主题分类: "人工智能专题库", 发布机构: "国科信研究中心", 发布时间: "2026-09-20" },
  { 报告标题: "2026全球AI产业研报", 报告来源: "外部研报", 报告类型: "研究报告", 所属栏目: "研报库", 署名信息: "发布机构：IDC", 行业分类: "信息电子", 状态: "已下架", 版本信息: "V1.1 · 2026-09-18 09:50", 上传时间: "2026-09-18", 置顶: false, 主题分类: "人工智能专题库", 发布机构: "IDC", 发布时间: "2026-09-18" },
  { 报告标题: "全球机器人市场报告", 报告来源: "外部研报", 报告类型: "洞察报告", 所属栏目: "研报库", 署名信息: "发布机构：IFR", 行业分类: "机械运输", 状态: "发布失败", 版本信息: "V1.0 · 2026-09-16 09:50", 上传时间: "2026-09-16", 置顶: false, 主题分类: "人工智能专题库", 发布机构: "IFR", 发布时间: "2026-09-16" },
];

function isAdminEditableReport(report: ReportRow) {
  return report.报告来源 === "平台创作" || report.报告来源 === "外部研报";
}

function getReportActions(report: ReportRow) {
  if (report.状态 === "待上架") return ["查看", "上架"];
  if (report.状态 === "草稿") return ["查看", isAdminEditableReport(report) && "编辑", "提交审核", "删除"];
  if (report.状态 === "待审核") return ["查看", "撤回"];
  if (report.状态 === "已驳回") return ["查看", "查看原因", isAdminEditableReport(report) && "编辑", "提交审核"];
  if (report.状态 === "已上架") return ["查看", report.置顶 ? "取消置顶" : "置顶", "下架"];
  if (report.状态 === "已下架") return ["查看", isAdminEditableReport(report) && "编辑", "提交审核", "删除"];
  return ["查看"];
}

type ReportOperationRecord = {
  id: string;
  报告标题: string;
  操作类型: "上传" | "编辑" | "提交审核" | "撤回" | "上架" | "下架" | "置顶" | "取消置顶" | "删除";
  版本: string;
  操作人: string;
  操作时间: string;
  操作前: string;
  操作后: string;
  结果: "成功";
  "原因／说明": string;
};

const reportOperationRows: ReportOperationRecord[] = [
  { id: "record-1", 报告标题: "量子计算产业研究", 操作类型: "下架", 版本: "V1.0", 操作人: "管理员A", 操作时间: "2026-10-11 15:20", 操作前: "已上架", 操作后: "已下架", 结果: "成功", "原因／说明": "报告内容需要更新" },
  { id: "record-2", 报告标题: "未来产业报告：智能制造", 操作类型: "编辑", 版本: "V1.1", 操作人: "管理员A", 操作时间: "2026-10-10 14:06", 操作前: "已上架", 操作后: "已上架", 结果: "成功", "原因／说明": "使用已审核的修订版本" },
  { id: "record-3", 报告标题: "新能源汽车消费趋势洞察", 操作类型: "上架", 版本: "V1.2", 操作人: "管理员B", 操作时间: "2026-10-09 17:35", 操作前: "待上架", 操作后: "已上架", 结果: "成功", "原因／说明": "审核通过后手动上架" },
  { id: "record-4", 报告标题: "2026全球AI产业研报", 操作类型: "下架", 版本: "V1.1", 操作人: "管理员B", 操作时间: "2026-10-08 09:18", 操作前: "已上架", 操作后: "已下架", 结果: "成功", "原因／说明": "授权范围调整，暂停展示" },
  { id: "record-5", 报告标题: "量子计算产业研究", 操作类型: "上架", 版本: "V1.0", 操作人: "管理员A", 操作时间: "2026-10-03 10:22", 操作前: "待上架", 操作后: "已上架", 结果: "成功", "原因／说明": "审核通过后手动上架" },
];

function formatReportOperationVersion(record: ReportOperationRecord) {
  return `${record.版本.toUpperCase()} ${record.操作时间.slice(0, 16)}`;
}

type AnnouncementStatus = "草稿" | "待发布" | "已发布" | "已下线";
type AnnouncementLinkType = "无跳转" | "站内链接" | "外部链接";

type Announcement = {
  id: string;
  content: string;
  linkType: AnnouncementLinkType;
  linkUrl: string;
  publishAt: string;
  offlineAt: string;
  status: AnnouncementStatus;
  updatedAt: string;
};

const initialAnnouncementRows: Announcement[] = [
  {
    id: "ANN-202608-001",
    content: "门户服务持续优化中，欢迎体验智能科研、智能阅读与综合科技服务。",
    linkType: "无跳转",
    linkUrl: "",
    publishAt: "2026-08-16 09:00",
    offlineAt: "",
    status: "已发布",
    updatedAt: "2026-08-16 08:42",
  },
  {
    id: "ANN-202608-002",
    content: "科研数据服务将于8月20日22:00进行例行维护，预计30分钟。",
    linkType: "站内链接",
    linkUrl: "/service-status",
    publishAt: "2026-08-20 18:00",
    offlineAt: "2026-08-21 08:00",
    status: "待发布",
    updatedAt: "2026-08-17 15:20",
  },
  {
    id: "ANN-202608-003",
    content: "新用户使用指南已更新，欢迎查看门户常用功能说明。",
    linkType: "站内链接",
    linkUrl: "/help/getting-started",
    publishAt: "",
    offlineAt: "",
    status: "草稿",
    updatedAt: "2026-08-17 11:05",
  },
  {
    id: "ANN-202607-004",
    content: "门户首页功能升级已完成，感谢您的关注与支持。",
    linkType: "无跳转",
    linkUrl: "",
    publishAt: "2026-07-28 10:00",
    offlineAt: "2026-08-16 09:00",
    status: "已下线",
    updatedAt: "2026-08-16 09:00",
  },
  {
    id: "ANN-202608-005",
    content: "门户常见问题已整理，可查看使用说明。",
    linkType: "站内链接",
    linkUrl: "index.html?page=faq",
    publishAt: "2026-08-15 09:00",
    offlineAt: "",
    status: "已发布",
    updatedAt: "2026-08-15 09:00",
  },
];

const ANNOUNCEMENT_STORAGE_KEY = "gkx-portal-announcements-v1";

type StoredAnnouncement = {
  id: string;
  content: string;
  linkMode: "none" | "internal" | "external";
  link: string;
  publishMode: "immediate" | "scheduled";
  publishAt: string;
  autoOffline: boolean;
  offlineAt: string;
  status: "draft" | "scheduled" | "published" | "offline";
  updatedAt: string;
};

const announcementStatusFromStorage: Record<StoredAnnouncement["status"], AnnouncementStatus> = {
  draft: "草稿",
  scheduled: "待发布",
  published: "已发布",
  offline: "已下线",
};

const announcementStatusToStorage: Record<AnnouncementStatus, StoredAnnouncement["status"]> = {
  草稿: "draft",
  待发布: "scheduled",
  已发布: "published",
  已下线: "offline",
};

const announcementLinkFromStorage: Record<StoredAnnouncement["linkMode"], AnnouncementLinkType> = {
  none: "无跳转",
  internal: "站内链接",
  external: "外部链接",
};

const announcementLinkToStorage: Record<AnnouncementLinkType, StoredAnnouncement["linkMode"]> = {
  无跳转: "none",
  站内链接: "internal",
  外部链接: "external",
};

function announcementDateFromStorage(value: string) {
  return value ? value.replace("T", " ") : "";
}

function announcementDateToStorage(value: string) {
  return value ? value.replace(" ", "T") : "";
}

function reconcileAnnouncementRows(rows: Announcement[]) {
  const now = Date.now();
  const nowText = formatAnnouncementDate();
  let changed = false;
  const nextRows = rows.map((row) => {
    if (row.status !== "待发布" && row.status !== "已发布") return row;
    if (row.offlineAt && Date.parse(toDateTimeInput(row.offlineAt)) <= now) {
      changed = true;
      return { ...row, status: "已下线" as const, updatedAt: nowText };
    }
    if (row.status === "待发布" && Date.parse(toDateTimeInput(row.publishAt)) <= now) {
      changed = true;
      return { ...row, status: "已发布" as const, updatedAt: nowText };
    }
    return row;
  });
  return changed ? nextRows : rows;
}

function readAnnouncementRows() {
  try {
    const raw = localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
    if (raw === null) return reconcileAnnouncementRows(initialAnnouncementRows);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return reconcileAnnouncementRows(initialAnnouncementRows);
    const rows = parsed
      .filter((item): item is StoredAnnouncement => Boolean(item && typeof item.id === "string" && typeof item.content === "string" && announcementStatusFromStorage[item.status as StoredAnnouncement["status"]]))
      .map((item) => ({
        id: item.id,
        content: item.content.slice(0, 60),
        linkType: announcementLinkFromStorage[item.linkMode] || "无跳转",
        linkUrl: item.linkMode === "none" ? "" : String(item.link || ""),
        publishAt: announcementDateFromStorage(String(item.publishAt || "")),
        offlineAt: announcementDateFromStorage(String(item.offlineAt || "")),
        status: announcementStatusFromStorage[item.status],
        updatedAt: announcementDateFromStorage(String(item.updatedAt || item.publishAt || "")),
      }));
    return reconcileAnnouncementRows(rows);
  } catch {
    return reconcileAnnouncementRows(initialAnnouncementRows);
  }
}

function writeAnnouncementRows(rows: Announcement[]) {
  const storedRows: StoredAnnouncement[] = rows.map((row) => ({
    id: row.id,
    content: row.content,
    linkMode: announcementLinkToStorage[row.linkType],
    link: row.linkType === "无跳转" ? "" : row.linkUrl,
    publishMode: row.status === "待发布" ? "scheduled" : "immediate",
    publishAt: announcementDateToStorage(row.publishAt),
    autoOffline: ["待发布", "已发布"].includes(row.status) && Boolean(row.offlineAt),
    offlineAt: announcementDateToStorage(row.offlineAt),
    status: announcementStatusToStorage[row.status],
    updatedAt: announcementDateToStorage(row.updatedAt),
  }));
  try {
    localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(storedRows));
  } catch {
    // The page remains usable when storage is disabled; changes then last for this tab only.
  }
}

function isValidInternalAnnouncementLink(value: string) {
  const link = value.trim();
  return Boolean(link) && !/^[a-z][a-z\d+.-]*:/i.test(link) && !link.startsWith("//");
}

const initialWorkflowRows = [
  { id: "workflow-report", 流程ID: "FLOW-202607-001", 流程名称: "报告审核流程", 发布时间: "2026-07-08", 发布状态: "已发布" },
  { id: "workflow-scholar", 流程ID: "FLOW-202607-002", 流程名称: "认证学者审核流程", 发布时间: "2026-07-05", 发布状态: "未发布" },
  { id: "workflow-comment", 流程ID: "FLOW-202607-003", 流程名称: "评论审核流程", 发布时间: "2026-07-01", 发布状态: "已发布" },
];

const scholarRows = [
  {
    学者姓名: "张明远",
    机构: "中国科学院",
    职称: "研究员",
    手机号: "13800000001",
    申请资料: [
      { 材料名称: "身份证明", 文件名称: "张明远_身份证明.pdf", 上传时间: "2026-07-12 09:18" },
      { 材料名称: "机构任职证明", 文件名称: "中国科学院任职证明.pdf", 上传时间: "2026-07-12 09:20" },
      { 材料名称: "职称证明", 文件名称: "研究员职称证明.pdf", 上传时间: "2026-07-12 09:21" },
      { 材料名称: "学术成果材料", 文件名称: "代表性学术成果汇总.pdf", 上传时间: "2026-07-12 09:25" },
    ],
    状态: "待审核",
  },
  {
    学者姓名: "陈思敏",
    机构: "北京大学",
    职称: "教授",
    手机号: "13800000002",
    申请资料: [
      { 材料名称: "身份证明", 文件名称: "陈思敏_身份证明.pdf", 上传时间: "2026-07-11 15:06" },
      { 材料名称: "机构任职证明", 文件名称: "北京大学任职证明.pdf", 上传时间: "2026-07-11 15:08" },
      { 材料名称: "职称证明", 文件名称: "教授职称证明.pdf", 上传时间: "2026-07-11 15:09" },
      { 材料名称: "学术成果材料", 文件名称: "代表性学术成果汇总.pdf", 上传时间: "2026-07-11 15:12" },
    ],
    状态: "待审核",
  },
];

const auditReportTemplates = [
  { 报告名称: "低空经济政策环境研究", 入库方式: "外部调研", 展示栏目: "研报库" },
  { 报告名称: "V2G产业政策建议报告", 入库方式: "外部调研", 展示栏目: "研报库" },
  { 报告名称: "量子计算产业链研究", 入库方式: "平台创作", 展示栏目: "研报库" },
  { 报告名称: "无人机物流商业化路径", 入库方式: "外部调研", 展示栏目: "研究报告" },
  { 报告名称: "具身智能产业链研究", 入库方式: "平台创作", 展示栏目: "研报库" },
  { 报告名称: "低空经济政策环境研究", 入库方式: "外部调研", 展示栏目: "研究报告" },
  { 报告名称: "低空经济政策环境研究", 入库方式: "平台创作", 展示栏目: "研报库" },
  { 报告名称: "低空经济政策环境研究", 入库方式: "外部调研", 展示栏目: "研报库" },
  { 报告名称: "低空经济政策环境研究", 入库方式: "外部调研", 展示栏目: "洞察报告" },
] as const;

const auditReportRows = Array.from({ length: 150 }, (_, index) => {
  const template = auditReportTemplates[index % auditReportTemplates.length];
  return {
    id: `audit-report-${index + 1}`,
    ...template,
    报告类型: template.展示栏目,
    提交版本: "v1.1",
    提交人: "李志辉",
    提交时间: "2026-09-10 0:00:20",
    摘要预览: `${template.报告名称}的本次提交版本摘要。`,
    报告稿: [
      { 标题: "报告内容", 内容: `${template.报告名称}的本次提交版本内容。` },
    ],
  };
});

type AuditHistoryRecord = {
  id: string;
  报告标题: string;
  入库方式: string;
  展示栏目: string;
  提交版本: string;
  提交人: string;
  提交时间: string;
  处理结果: "已通过" | "已驳回" | "已撤回";
  处理人: string;
  处理时间: string;
};

const auditHistoryRows: AuditHistoryRecord[] = [
  { id: "history-1", 报告标题: "未来产业报告：智能制造", 入库方式: "平台创作", 展示栏目: "研究报告", 提交版本: "V1.2 · 2026-10-09 14:20", 提交人: "张明远", 提交时间: "2026-10-09 14:20", 处理结果: "已驳回", 处理人: "审核员B", 处理时间: "2026-10-10 17:40" },
  { id: "history-2", 报告标题: "2026全球AI产业研报", 入库方式: "外部研报", 展示栏目: "研报库", 提交版本: "V1.1 · 2026-10-09 08:40", 提交人: "管理员A", 提交时间: "2026-10-09 08:40", 处理结果: "已通过", 处理人: "审核员B", 处理时间: "2026-10-10 10:15" },
  { id: "history-3", 报告标题: "新能源汽车消费趋势洞察", 入库方式: "用户创造", 展示栏目: "洞察报告", 提交版本: "V1.3 · 2026-10-07 18:35", 提交人: "陈思敏", 提交时间: "2026-10-07 18:35", 处理结果: "已撤回", 处理人: "陈思敏", 处理时间: "2026-10-08 09:12" },
  { id: "history-4", 报告标题: "未来产业报告：智能制造", 入库方式: "平台创作", 展示栏目: "研究报告", 提交版本: "V1.1 · 2026-10-02 11:05", 提交人: "张明远", 提交时间: "2026-10-02 11:05", 处理结果: "已通过", 处理人: "审核员A", 处理时间: "2026-10-03 16:30" },
  { id: "history-5", 报告标题: "2026全球AI产业研报", 入库方式: "外部研报", 展示栏目: "研报库", 提交版本: "V1.0 · 2026-09-30 09:20", 提交人: "管理员A", 提交时间: "2026-09-30 09:20", 处理结果: "已驳回", 处理人: "审核员C", 处理时间: "2026-10-01 10:06" },
];

const trackingRows = [
  { 事件ID: "EVT_REPORT_VIEW", 所属功能模块: "报告管理", 埋点标签: "报告查看", 埋点路径: "/report/detail", 触发机制: "点击", 创建时间: "2026-07-08 10:20" },
  { 事件ID: "EVT_USER_REGISTER", 所属功能模块: "用户管理", 埋点标签: "用户注册", 埋点路径: "/user/register", 触发机制: "提交", 创建时间: "2026-07-06 14:35" },
  { 事件ID: "EVT_ROLE_CONFIG", 所属功能模块: "权限配置", 埋点标签: "权限配置", 埋点路径: "/permission/config", 触发机制: "保存", 创建时间: "2026-07-03 09:18" },
  { 事件ID: "EVT_FORM_PRINT", 所属功能模块: "审核管理", 埋点标签: "表单打印", 埋点路径: "/audit/form/print", 触发机制: "点击", 创建时间: "2026-07-02 16:42" },
];

type TimeInterval = "年" | "月" | "日";

type DashboardData = {
  stats: {
    eventTotal: { value: string; trend: string; direction: "up" | "down" };
    activeUsers: { value: string; trend: string; direction: "up" | "down" };
    clickRate: { value: string; trend: string; direction: "up" | "down" };
    pathConversion: { value: string; trend: string; direction: "up" | "down" };
  };
  trend: Array<{ label: string; eventValue: number; userValue: number }>;
  funnel: Array<{ label: string; value: string; rate: number }>;
  ranking: Array<{ 事件ID: string; 埋点标签: string; 触发次数: string; 页面停留均时: string }>;
};

const eventDashboardData: Record<TimeInterval, DashboardData> = {
  年: {
    stats: {
      eventTotal: { value: "248,600", trend: "+18.6% 较上年", direction: "up" },
      activeUsers: { value: "64,200", trend: "DAU/MAU 21.4%", direction: "up" },
      clickRate: { value: "46.8%", trend: "+6.2% 环比", direction: "up" },
      pathConversion: { value: "32.8%", trend: "+3.6% 较上年", direction: "up" },
    },
    trend: [{ label: "1月", eventValue: 18200, userValue: 4860 }, { label: "3月", eventValue: 23600, userValue: 6280 }, { label: "5月", eventValue: 31800, userValue: 5720 }, { label: "7月", eventValue: 40200, userValue: 7640 }, { label: "9月", eventValue: 47700, userValue: 6980 }, { label: "11月", eventValue: 53600, userValue: 8420 }],
      funnel: [{ label: "页面访问", value: "186,420", rate: 100 }, { label: "按钮点击", value: "87,256", rate: 68 }, { label: "业务提交", value: "52,938", rate: 48 }, { label: "完成转化", value: "32,846", rate: 32.8 }],
    ranking: [
      { 事件ID: "EVT_REPORT_VIEW", 埋点标签: "报告查看", 触发次数: "68,420", 页面停留均时: "3分18秒" },
      { 事件ID: "EVT_USER_REGISTER", 埋点标签: "用户注册", 触发次数: "42,600", 页面停留均时: "2分46秒" },
      { 事件ID: "EVT_ROLE_CONFIG", 埋点标签: "权限配置", 触发次数: "31,800", 页面停留均时: "4分12秒" },
      { 事件ID: "EVT_FORM_PRINT", 埋点标签: "表单打印", 触发次数: "18,620", 页面停留均时: "1分28秒" },
    ],
  },
  月: {
    stats: {
      eventTotal: { value: "28,460", trend: "+12.4% 较上月", direction: "up" },
      activeUsers: { value: "8,180", trend: "DAU/MAU 19.8%", direction: "up" },
      clickRate: { value: "43.6%", trend: "+2.8% 环比", direction: "up" },
      pathConversion: { value: "30.6%", trend: "-1.2% 较上月", direction: "down" },
    },
    trend: [{ label: "第1周", eventValue: 6260, userValue: 1800 }, { label: "第2周", eventValue: 7420, userValue: 1520 }, { label: "第3周", eventValue: 6780, userValue: 2140 }, { label: "第4周", eventValue: 8050, userValue: 1960 }],
      funnel: [{ label: "页面访问", value: "21,680", rate: 100 }, { label: "按钮点击", value: "9,452", rate: 70 }, { label: "业务提交", value: "5,816", rate: 50 }, { label: "完成转化", value: "3,548", rate: 30.6 }],
    ranking: [
      { 事件ID: "EVT_REPORT_VIEW", 埋点标签: "报告查看", 触发次数: "8,280", 页面停留均时: "3分06秒" },
      { 事件ID: "EVT_USER_REGISTER", 埋点标签: "用户注册", 触发次数: "5,460", 页面停留均时: "2分32秒" },
      { 事件ID: "EVT_ROLE_CONFIG", 埋点标签: "权限配置", 触发次数: "3,980", 页面停留均时: "4分08秒" },
      { 事件ID: "EVT_FORM_PRINT", 埋点标签: "表单打印", 触发次数: "2,120", 页面停留均时: "1分22秒" },
    ],
  },
  日: {
    stats: {
      eventTotal: { value: "1,286", trend: "+8.6% 较昨日", direction: "up" },
      activeUsers: { value: "438", trend: "DAU/MAU 18.6%", direction: "up" },
      clickRate: { value: "41.8%", trend: "+1.6% 环比", direction: "up" },
      pathConversion: { value: "28.4%", trend: "-0.8% 较昨日", direction: "down" },
    },
    trend: [{ label: "09:00", eventValue: 126, userValue: 52 }, { label: "11:00", eventValue: 214, userValue: 88 }, { label: "13:00", eventValue: 168, userValue: 60 }, { label: "15:00", eventValue: 246, userValue: 110 }, { label: "17:00", eventValue: 312, userValue: 84 }, { label: "19:00", eventValue: 220, userValue: 96 }],
      funnel: [{ label: "页面访问", value: "986", rate: 100 }, { label: "按钮点击", value: "412", rate: 72 }, { label: "业务提交", value: "268", rate: 50 }, { label: "完成转化", value: "186", rate: 28.4 }],
    ranking: [
      { 事件ID: "EVT_REPORT_VIEW", 埋点标签: "报告查看", 触发次数: "362", 页面停留均时: "3分12秒" },
      { 事件ID: "EVT_USER_REGISTER", 埋点标签: "用户注册", 触发次数: "216", 页面停留均时: "2分28秒" },
      { 事件ID: "EVT_ROLE_CONFIG", 埋点标签: "权限配置", 触发次数: "148", 页面停留均时: "4分16秒" },
      { 事件ID: "EVT_FORM_PRINT", 埋点标签: "表单打印", 触发次数: "96", 页面停留均时: "1分18秒" },
    ],
  },
};

type OrganizationNode = {
  id: string;
  label: string;
  children?: OrganizationNode[];
};

const initialOrganizationTree: OrganizationNode[] = [
  {
    id: "gkx",
    label: "国科信",
    children: [
      {
        id: "research-center",
        label: "研究中心",
        children: [
          { id: "ai-research", label: "人工智能研究部" },
          { id: "smart-manufacturing", label: "智能制造研究部" },
          { id: "strategy-group", label: "战略咨询组" },
        ],
      },
      {
        id: "operation-center",
        label: "运营中心",
        children: [
          { id: "data-operation", label: "数据运营部" },
          { id: "portal-operation", label: "门户运营部" },
        ],
      },
    ],
  },
];

const userRows = [
  { 用户ID: "U20260001", 用户姓名: "张明远", 所属组织名称: "研究中心", 手机号: "13800000001", 邮箱: "zhangmingyuan@gkx.cn", 创建时间: "2026-07-01", 账号状态: "启用" },
  { 用户ID: "U20260002", 用户姓名: "陈思敏", 所属组织名称: "战略咨询组", 手机号: "13800000002", 邮箱: "chensimin@gkx.cn", 创建时间: "2026-07-03", 账号状态: "禁用" },
  { 用户ID: "U20260003", 用户姓名: "王若琳", 所属组织名称: "人工智能研究部", 手机号: "13800000003", 邮箱: "wangruolin@gkx.cn", 创建时间: "2026-07-05", 账号状态: "启用" },
  { 用户ID: "U20260004", 用户姓名: "李致远", 所属组织名称: "智能制造研究部", 手机号: "13800000004", 邮箱: "lizhiyuan@gkx.cn", 创建时间: "2026-07-07", 账号状态: "启用" },
  { 用户ID: "U20260005", 用户姓名: "周岚", 所属组织名称: "数据运营部", 手机号: "13800000005", 邮箱: "zhoulan@gkx.cn", 创建时间: "2026-07-09", 账号状态: "禁用" },
];

const roleRows = [
  { 角色ID: "R001", 角色名称: "普通用户", 角色描述: "普通用户", 状态: "启用", 创建人: "系统管理员", 创建时间: "2026-07-01", 最近修改人: "系统管理员", 最近修改时间: "2026-07-08" },
  { 角色ID: "R002", 角色名称: "机构用户", 角色描述: "机构用户", 状态: "禁用", 创建人: "系统管理员", 创建时间: "2026-07-02", 最近修改人: "系统管理员", 最近修改时间: "2026-07-07" },
  { 角色ID: "R003", 角色名称: "政府用户", 角色描述: "政府用户", 状态: "废弃", 创建人: "系统管理员", 创建时间: "2026-07-03", 最近修改人: "系统管理员", 最近修改时间: "2026-07-06" },
];

type PageMenuNode = {
  id: string;
  title: string;
  url: string;
  enabled: "启用" | "禁用";
  children?: PageMenuNode[];
};

const initialPageMenuTree: PageMenuNode[] = [
  {
    id: "system-menu",
    title: "系统管理",
    url: "/system-management",
    enabled: "启用",
    children: [
      { id: "report-page", title: "报告管理", url: "/report-management", enabled: "启用" },
      {
        id: "audit-menu",
        title: "审核管理",
        url: "/audit-management",
        enabled: "启用",
        children: [
          { id: "workflow-page", title: "流程中心", url: "/workflow-center", enabled: "启用" },
          { id: "form-page", title: "表单中心", url: "/form-center", enabled: "启用" },
          { id: "audit-content-page", title: "评论审核", url: "/audit-content", enabled: "启用" },
        ],
      },
      { id: "tracking-page", title: "埋点管理", url: "/event-tracking", enabled: "启用" },
    ],
  },
  {
    id: "permission-menu",
    title: "权限管理",
    url: "/permission-management",
    enabled: "启用",
    children: [
      { id: "user-page", title: "用户管理", url: "/user-management", enabled: "启用" },
      { id: "role-page", title: "角色管理", url: "/role-management", enabled: "启用" },
      { id: "page-page", title: "页面管理", url: "/page-management", enabled: "启用" },
      { id: "resource-page", title: "资源管理", url: "/resource-management", enabled: "启用" },
      { id: "permission-page", title: "权限配置", url: "/permission-config", enabled: "禁用" },
    ],
  },
];

const apiLogRows = [
  { 调用时间: "2026-07-13 14:38:22", 调用方IP: "10.0.0.18", 接口名称: "查询人才库学者", 接口地址: "/api/v1/talents/scholars", 请求参数: "{\"talentPoolId\":\"TP-AI-001\",\"page\":1}", 响应结果: "成功", 调用耗时: "86ms", 错误信息: "-", 时间范围: "近1小时" },
  { 调用时间: "2026-07-13 14:21:08", 调用方IP: "10.0.0.32", 接口名称: "获取报告详情", 接口地址: "/api/v1/reports/TR001", 请求参数: "{\"includeSummary\":true}", 响应结果: "成功", 调用耗时: "112ms", 错误信息: "-", 时间范围: "近1小时" },
  { 调用时间: "2026-07-12 09:16:45", 调用方IP: "10.0.0.46", 接口名称: "查询智库列表", 接口地址: "/api/v1/think-tanks", 请求参数: "{\"keyword\":\"未来产业\"}", 响应结果: "失败", 调用耗时: "328ms", 错误信息: "请求参数 keyword 长度超出限制", 时间范围: "近7天" },
  { 调用时间: "2026-07-10 16:05:11", 调用方IP: "10.0.0.21", 接口名称: "查询人才库学者", 接口地址: "/api/v1/talents/scholars", 请求参数: "{\"talentPoolId\":\"TP-MAT-002\",\"page\":2}", 响应结果: "成功", 调用耗时: "94ms", 错误信息: "-", 时间范围: "近7天" },
];

const initialTokenRows = [
  { id: "token-portal", 应用名称: "国科信门户", Token字符串: "eyJhbGciOiJIUzI1NiJ9.portal.gkx.2026", 创建时间: "2026-07-01 09:30", 到期时间: "2027-07-01 09:30", 状态: "正常" },
  { id: "token-report", 应用名称: "报告服务", Token字符串: "eyJhbGciOiJIUzI1NiJ9.report.gkx.2026", 创建时间: "2026-06-18 14:20", 到期时间: "2026-12-18 14:20", 状态: "正常" },
  { id: "token-talent", 应用名称: "人才库同步服务", Token字符串: "eyJhbGciOiJIUzI1NiJ9.talent.gkx.2026", 创建时间: "2026-05-09 11:08", 到期时间: "2026-11-09 11:08", 状态: "已注销" },
];

type ApiDocument = {
  id: string;
  name: string;
  method: "GET" | "POST";
  path: string;
  description: string;
  parameters: Array<{ 参数名: string; 类型: string; 必填: string; 说明: string }>;
  response: string;
  errors: Array<{ 错误码: string; 说明: string }>;
};

const apiDocumentCatalog: Record<string, ApiDocument[]> = {
  人才库: [{
    id: "talent-list",
    name: "查询人才库学者（请求方法）",
    method: "GET",
    path: "/api/v1/talents/scholars",
    description: "按人才库查询已关联的学者数据。",
    parameters: [
      { 参数名: "talentPoolId", 类型: "string", 必填: "是", 说明: "人才库ID" },
      { 参数名: "page", 类型: "number", 必填: "否", 说明: "页码，默认 1" },
      { 参数名: "pageSize", 类型: "number", 必填: "否", 说明: "每页数量，默认 20" },
    ],
    response: `{
  "code": 0,
  "data": {
    "total": 128,
    "items": [{ "scholarId": "S10021", "name": "张明远" }]
  }
}`,
    errors: [{ 错误码: "40001", 说明: "人才库ID不能为空" }, { 错误码: "40401", 说明: "人才库不存在" }],
  }],
  报告: [{
    id: "report-detail",
    name: "获取报告详情",
    method: "GET",
    path: "/api/v1/reports/{reportId}",
    description: "根据报告ID获取报告基本信息及内容摘要。",
    parameters: [
      { 参数名: "reportId", 类型: "string", 必填: "是", 说明: "报告ID，路径参数" },
      { 参数名: "includeSummary", 类型: "boolean", 必填: "否", 说明: "是否返回内容摘要" },
    ],
    response: `{
  "code": 0,
  "data": {
    "reportId": "TR001",
    "reportName": "TR报告：人工智能",
    "reportType": "TR报告"
  }
}`,
    errors: [{ 错误码: "40402", 说明: "报告不存在" }, { 错误码: "40301", 说明: "无报告资源访问权限" }],
  }],
  智库: [{
    id: "think-tank-list",
    name: "查询智库列表",
    method: "POST",
    path: "/api/v1/think-tanks/search",
    description: "按关键词和研究领域检索智库资源。",
    parameters: [
      { 参数名: "keyword", 类型: "string", 必填: "否", 说明: "智库名称关键词" },
      { 参数名: "field", 类型: "string", 必填: "否", 说明: "研究领域" },
    ],
    response: `{
  "code": 0,
  "data": [{ "thinkTankId": "TT001", "name": "未来产业智库" }]
}`,
    errors: [{ 错误码: "40002", 说明: "检索条件格式错误" }, { 错误码: "50001", 说明: "智库服务暂不可用" }],
  }],
};

type BusinessResourceType = "talent" | "report" | "thinktank";

type BusinessDirectoryNode = {
  id: string;
  name: string;
  count: number;
  disabled?: boolean;
  children?: BusinessDirectoryNode[];
};

const businessResourceConfigs = {
  talent: {
    tab: "人才库资源",
    directoryTitle: "人才库目录",
    directories: [
      {
        id: "talent-ai",
        name: "人工智能人才库",
        count: 128,
        children: [
          { id: "talent-ai-ml", name: "机器学习", count: 52 },
          { id: "talent-ai-cv", name: "计算机视觉", count: 41 },
          { id: "talent-ai-nlp", name: "自然语言处理", count: 35 },
        ],
      },
      {
        id: "talent-material",
        name: "新材料人才库",
        count: 96,
        children: [
          { id: "talent-material-advanced", name: "先进材料", count: 38 },
          { id: "talent-material-nano", name: "纳米材料", count: 32 },
          { id: "talent-material-energy", name: "能源材料", count: 26 },
        ],
      },
      {
        id: "talent-life",
        name: "生命科学人才库",
        count: 74,
        children: [
          { id: "talent-life-biomed", name: "生物医药", count: 30 },
          { id: "talent-life-gene", name: "基因工程", count: 24 },
          { id: "talent-life-neuro", name: "神经科学", count: 20 },
        ],
      },
    ],
    info: { 名称: "人工智能人才库", 描述: "聚合人工智能领域重点学者资源", 总数标签: "学者总数", 总数: "128", 创建人: "系统管理员" },
    columns: ["学者名称", "所属学科", "职称", "关联时间"],
    requiredColumns: ["学者名称", "所属学科", "职称"],
    rows: [
      { 学者名称: "张明远", 所属学科: "计算机科学", 职称: "研究员", 关联时间: "2026-07-08 10:20" },
      { 学者名称: "陈思敏", 所属学科: "人工智能", 职称: "教授", 关联时间: "2026-07-06 14:35" },
      { 学者名称: "李博文", 所属学科: "自动化", 职称: "副研究员", 关联时间: "2026-07-03 09:18" },
    ],
  },
  report: {
    tab: "报告资源",
    directoryTitle: "报告资源目录",
    directories: [
      { id: "report-tr", name: "TR报告", count: 46 },
      { id: "report-strategy", name: "战略咨询报告", count: 32 },
      { id: "report-insight", name: "洞察分析报告", count: 28 },
      { id: "report-future", name: "未来产业报告", count: 20 },
      { id: "report-trend", name: "趋势分析报告", count: 15 },
    ],
    info: { 名称: "TR报告", 描述: "技术研究类报告资源集合", 总数标签: "报告总数", 总数: "46", 创建人: "系统管理员" },
    columns: ["报告名称", "报告类型ID", "所属学科", "领域", "关联时间"],
    requiredColumns: ["报告名称", "报告类型ID", "所属学科", "领域"],
    rows: [
      { 报告名称: "TR报告：人工智能", 报告类型ID: "TR001", 所属学科: "计算机科学", 领域: "人工智能", 关联时间: "2026-07-08 10:20" },
      { 报告名称: "TR报告：量子计算", 报告类型ID: "TR002", 所属学科: "物理学", 领域: "量子科技", 关联时间: "2026-07-05 16:42" },
    ],
  },
  thinktank: {
    tab: "智库资源",
    directoryTitle: "智库资源目录",
    directories: [
      { id: "thinktank-policy", name: "科技政策智库", count: 18 },
      { id: "thinktank-future", name: "未来产业智库", count: 12 },
      { id: "thinktank-region", name: "区域创新智库", count: 9 },
    ],
    info: { 名称: "科技政策智库", 描述: "科技政策研究与决策咨询资源集合", 总数标签: "智库总数", 总数: "18", 创建人: "系统管理员" },
    columns: ["智库名称", "所属领域", "创建人", "关联时间"],
    requiredColumns: ["智库名称", "所属领域"],
    rows: [
      { 智库名称: "国家科技战略研究中心", 所属领域: "科技政策", 创建人: "系统管理员", 关联时间: "2026-07-02 11:18" },
      { 智库名称: "未来产业研究院", 所属领域: "未来产业", 创建人: "系统管理员", 关联时间: "2026-06-28 09:46" },
    ],
  },
} satisfies Record<BusinessResourceType, {
  tab: string;
  directoryTitle: string;
  directories: BusinessDirectoryNode[];
  info: { 名称: string; 描述: string; 总数标签: string; 总数: string; 创建人: string };
  columns: string[];
  requiredColumns: string[];
  rows: Array<Record<string, string>>;
}>;

const reportResourceRows = [
  { 报告类型: "TR报告", 报告名称: "TR报告：人工智能", 报告类型ID: "TR001", 所属学科: "计算机科学", 领域: "人工智能" },
  { 报告类型: "未来产业报告", 报告名称: "未来产业报告：智能制造", 报告类型ID: "FI001", 所属学科: "工程技术", 领域: "智能制造" },
];

function StatusTag({ value, tone: toneOverride }: { value: string; tone?: "success" | "warning" | "danger" | "info" | "neutral" }) {
  const tone = toneOverride ?? (
    ["未发布", "启用", "禁用", "下架", "已下架", "废弃", "已注销"].includes(value)
      ? "neutral"
      : value === "待审核"
        ? "info"
      : value.includes("通过") || value === "上架" || value === "发布" || value === "已发布" || value === "成功" || value === "正常"
      ? "success"
      : value.includes("失败") || value.includes("驳回") || value.includes("取消展示")
        ? "danger"
        : value.includes("待")
          ? "warning"
          : "info"
  );
  return <span className={`status-tag ${tone}`}><i />{value}</span>;
}

function ReportStatusCell({ status }: { status: ReportStatus }) {
  const tone = status === "已上架"
    ? "success"
    : status === "待上架" || status === "待审核"
      ? "warning"
      : status === "已驳回" || status === "发布失败"
        ? "danger"
        : "neutral";
  return <StatusTag value={status} tone={tone} />;
}

function PinState({ pinned }: { pinned: boolean }) {
  return (
    <span className={`pin-state ${pinned ? "is-pinned" : ""}`}>
      {pinned && <Pin size={13} aria-hidden="true" />}
      {pinned ? "是" : "否"}
    </span>
  );
}

function FeedbackToasts({ notices, onDismiss }: { notices: FeedbackNotice[]; onDismiss: (id: number) => void }) {
  if (notices.length === 0) return null;
  return createPortal(
    <div className="feedback-viewport" aria-live="polite" aria-atomic="true">
      {notices.map((notice) => (
        <div className={`feedback-toast ${notice.tone}`} role={notice.tone === "error" ? "alert" : "status"} key={notice.id}>
          <span className="feedback-icon" aria-hidden="true">
            {notice.tone === "success" && <Check size={14} strokeWidth={3} />}
            {notice.tone === "error" && <X size={14} strokeWidth={3} />}
            {notice.tone === "info" && <b>i</b>}
            {notice.tone === "warning" && <b>!</b>}
          </span>
          <span className="feedback-message">{notice.message}</span>
          <button type="button" aria-label="关闭提示" onClick={() => onDismiss(notice.id)}><X size={15} /></button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

function ModalAlert({ tone = "info", title, children }: { tone?: FeedbackTone; title?: string; children: ReactNode }) {
  return (
    <div className={`modal-alert ${tone}`} role={tone === "error" || tone === "warning" ? "alert" : "status"}>
      <span className="modal-alert-icon" aria-hidden="true">
        {tone === "success" && <Check size={13} strokeWidth={3} />}
        {tone === "error" && <X size={13} strokeWidth={3} />}
        {tone === "info" && <b>i</b>}
        {tone === "warning" && <b>!</b>}
      </span>
      <div className="modal-alert-content">
        {title && <strong>{title}</strong>}
        <p>{children}</p>
      </div>
    </div>
  );
}

function Button({
  children,
  variant = "default",
  icon: Icon,
  onClick,
  type = "button",
  disabled = false,
}: {
  children: ReactNode;
  variant?: "primary" | "default" | "outline" | "linear" | "text" | "danger";
  icon?: LucideIcon;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  const arcoVariant = variant === "default" || variant === "outline" || variant === "linear"
    ? "outline"
    : variant === "danger"
      ? "primary arco-btn-status-danger"
      : variant;
  return (
    <button type={type} className={`btn ${variant} arco-btn arco-btn-size-default arco-btn-${arcoVariant}${disabled ? " arco-btn-disabled" : ""}`} disabled={disabled} onClick={onClick}>
      {Icon && <Icon size={16} strokeWidth={1.2} aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}

const compactActionLabels: Record<string, string> = {
  "报告上架": "报告上架",
  "报告下架": "报告下架",
  "报告删除": "报告删除",
  "信息修改": "信息修改",
  "查看详情": "查看",
  "查看资料": "查看",
  "权限配置": "配置",
  "审核通过": "通过",
  "审核驳回": "驳回",
  "审核失败/取消展示": "取消展示",
};

const actionPriorities: Record<string, number> = {
  "查询": 1,
  "预览": 2,
  "查看": 2,
  "编辑": 3,
  "配置": 4,
  "新增": 5,
  "上架": 6,
  "下架": 6,
  "下线": 6,
  "发布": 6,
  "取消定时": 7,
  "置顶": 7,
  "取消置顶": 7,
  "启用": 8,
  "禁用": 8,
  "通过": 8,
  "取消展示": 8,
  "驳回": 8,
  "注销": 90,
  "删除": 99,
};

const actionTips: Record<string, string> = {
  置顶: "置顶后，该报告将在列表顶部优先展示",
  取消置顶: "取消置顶后，该报告将恢复默认排序",
  重新生成: "重新生成后原 Code 和 Secret 立即失效",
};

type ActionSource = Array<string | false | null | undefined>;

type TableAction = {
  originalLabel: string;
  label: string;
  index: number;
  priority: number;
  isDanger: boolean;
  isDisabled: boolean;
};

function getOrderedActions(actions: ActionSource, disabledActions: string[] = [], preserveOrder = false): TableAction[] {
  const items = actions
    .filter(Boolean)
    .map((action, index) => {
      const originalLabel = action as string;
      const label = compactActionLabels[originalLabel] ?? originalLabel;
      const isDanger = label.includes("删除") || label.includes("注销") || label.includes("驳回") || label.includes("失败") || label.includes("禁用") || label.includes("取消展示");
      return { originalLabel, label, index, priority: actionPriorities[label] ?? 50, isDanger, isDisabled: disabledActions.includes(originalLabel) };
    });
  return preserveOrder ? items : items.sort((a, b) => a.priority - b.priority || a.index - b.index);
}

function partitionTableActions(actions: TableAction[], compact = false) {
  if (!compact || actions.length < 2) return { inline: actions, overflow: [] };
  const primary = actions.find((action) => !action.isDisabled) ?? actions[0];
  return { inline: [primary], overflow: actions.filter((action) => action !== primary) };
}

function ActionLinks({ actions, disabledActions = [], actionTipOverrides = {}, preserveOrder = false, compact = false, onAction }: { actions: ActionSource; disabledActions?: string[]; actionTipOverrides?: Record<string, string>; preserveOrder?: boolean; compact?: boolean; onAction?: (action: string) => void }) {
  const { inline, overflow } = partitionTableActions(getOrderedActions(actions, disabledActions, preserveOrder), compact);
  const id = useId();
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreMenu = useRef<HTMLDivElement>(null);
  const enterMenuOnOpen = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [actionTooltip, setActionTooltip] = useState<{ content: string; left: number; top: number } | null>(null);
  const nativeFocusGroup = "focusGroup" in HTMLElement.prototype;

  const menuButtons = () => Array.from(moreMenu.current?.querySelectorAll<HTMLButtonElement>('button:not([aria-disabled="true"])') ?? []);
  const closeMore = (restoreFocus = false) => {
    moreMenu.current?.hidePopover();
    if (restoreFocus) moreButton.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!moreOpen) return;
    const closeOnScroll = (event: Event) => {
      if (event.target instanceof Node && moreMenu.current?.contains(event.target)) return;
      moreMenu.current?.hidePopover();
    };
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnScroll);
    return () => {
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnScroll);
    };
  }, [moreOpen]);

  const renderAction = ({ originalLabel, label, isDanger, isDisabled }: TableAction, inMenu = false) => {
    const tip = actionTipOverrides[originalLabel] ?? (isDisabled && originalLabel === "报告删除" ? "已置顶的报告不能删除，请先取消置顶" : actionTips[originalLabel]);
    const showTooltip = tip && !inMenu ? (target: HTMLElement) => {
      const rect = target.getBoundingClientRect();
      setActionTooltip({ content: tip, left: Math.max(8, Math.min(rect.left + rect.width / 2, window.innerWidth - 8)), top: rect.top - 8 });
    } : undefined;
    return (
      <button
        type="button"
        role={inMenu && !nativeFocusGroup ? "menuitem" : undefined}
        tabIndex={inMenu && !nativeFocusGroup ? -1 : undefined}
        aria-label={originalLabel}
        aria-disabled={isDisabled || undefined}
        aria-description={inMenu ? tip : undefined}
        className={`arco-btn arco-btn-text ${isDanger ? "danger-action arco-btn-status-danger" : ""} ${tip && !inMenu ? "has-action-tip" : ""} ${isDisabled ? "disabled-action arco-btn-disabled" : ""}`.trim()}
        key={originalLabel}
        title={tip}
        onMouseEnter={showTooltip ? (event) => showTooltip(event.currentTarget) : undefined}
        onMouseLeave={showTooltip ? () => setActionTooltip(null) : undefined}
        onFocus={showTooltip ? (event) => showTooltip(event.currentTarget) : undefined}
        onBlur={showTooltip ? () => setActionTooltip(null) : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setActionTooltip(null);
          if (isDisabled) return;
          if (inMenu) closeMore(true);
          onAction?.(originalLabel);
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <>
      <div className="inline-actions">
        {inline.map((action) => renderAction(action))}
        {overflow.length > 0 && <>
          <button
            ref={moreButton}
            id={`${id}-trigger`}
            type="button"
            className="arco-btn arco-btn-text table-more-trigger"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            aria-controls={id}
            {...("commandForElement" in HTMLButtonElement.prototype ? { commandFor: id, command: "toggle-popover" } : { popoverTarget: id })}
            onClick={(event) => { event.stopPropagation(); setActionTooltip(null); enterMenuOnOpen.current = event.detail === 0; }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown") return;
              event.preventDefault();
              if (moreOpen) menuButtons()[0]?.focus({ preventScroll: true });
              else event.currentTarget.click();
            }}
          >更多</button>
          <div
            ref={moreMenu}
            id={id}
            className="table-action-popover"
            popover="auto"
            onToggle={(event) => {
              const menu = event.currentTarget;
              const open = menu.matches(":popover-open");
              setMoreOpen(open);
              if (!open || !moreButton.current) return;
              if (!CSS.supports("position-area: block-end")) {
                const anchor = moreButton.current.getBoundingClientRect();
                const bounds = menu.getBoundingClientRect();
                const left = Math.max(8, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 8));
                const top = anchor.bottom + 4 + bounds.height <= window.innerHeight - 8
                  ? anchor.bottom + 4 : Math.max(8, anchor.top - bounds.height - 4);
                Object.assign(menu.style, { left: `${left}px`, top: `${top}px` });
              }
              if (enterMenuOnOpen.current) menuButtons()[0]?.focus({ preventScroll: true });
            }}
          >
            <div
              {...{ focusgroup: "menu nomemory" }}
              role={nativeFocusGroup ? undefined : "menu"}
              aria-labelledby={`${id}-trigger`}
              onKeyDown={(event) => {
                if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeMore(true); return; }
                if (event.key === "Tab") { closeMore(true); return; }
                const end = event.key === "Home" || event.key === "End";
                const arrow = event.key === "ArrowDown" || event.key === "ArrowUp";
                if (!end && (!arrow || nativeFocusGroup)) return;
                const buttons = menuButtons();
                if (!buttons.length) return;
                event.preventDefault();
                const current = buttons.findIndex((button) => button === document.activeElement);
                const next = end ? (event.key === "Home" ? 0 : buttons.length - 1)
                  : (current + (event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
                buttons[next]?.focus({ preventScroll: true });
              }}
            >{overflow.map((action) => renderAction(action, true))}</div>
          </div>
        </>}
      </div>
      {actionTooltip && createPortal(
        <div className="action-tooltip" role="tooltip" style={{ left: actionTooltip.left, top: actionTooltip.top }}>{actionTooltip.content}</div>,
        document.body,
      )}
    </>
  );
}

type TableActionGroup = { items: TableAction[]; compact?: boolean };

function getActionGroup(actionNode: ReactNode): TableActionGroup {
  if (isValidElement<{ actions: ActionSource; disabledActions?: string[]; preserveOrder?: boolean; compact?: boolean }>(actionNode) && actionNode.type === ActionLinks) {
    const { actions, disabledActions, preserveOrder, compact } = actionNode.props;
    return { items: getOrderedActions(actions, disabledActions, preserveOrder), compact };
  }
  return { items: [] };
}

function getActionColumnWidth(actionRows: TableActionGroup[]) {
  return Math.max(60, ...actionRows.map(({ items, compact }) => {
    const { inline, overflow } = partitionTableActions(items, compact);
    const labels = inline.map((action) => action.label);
    if (overflow.length) labels.push("更多");
    const contentWidth = labels.reduce((width, label) => width + Array.from(label).length * 14, 0);
    return contentWidth + Math.max(0, labels.length - 1) * 12 + 32;
  }));
}

function FilterInput({
  label,
  ariaLabel = label,
  placeholder = label,
  searchable = false,
  clearable = false,
  value,
  onChange,
  onEnter,
}: {
  label: string;
  ariaLabel?: string;
  placeholder?: string;
  searchable?: boolean;
  clearable?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  onEnter?: () => void;
}) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || !onEnter) return;
    event.preventDefault();
    onEnter();
  };

  return (
    <label className={`filter-field ${label ? "" : "filter-field-unlabeled"}`.trim()}>
      {label && <span className="filter-label">{label}</span>}
      {searchable || clearable ? (
        <span className="filter-search-control">
          <input className="arco-input arco-input-size-default" aria-label={ariaLabel} placeholder={placeholder} value={value} onChange={(event) => onChange?.(event.target.value)} onKeyDown={handleKeyDown} />
        </span>
      ) : (
        <input className="filter-control arco-input arco-input-size-default" aria-label={ariaLabel} placeholder={placeholder} value={value} onChange={(event) => onChange?.(event.target.value)} onKeyDown={handleKeyDown} />
      )}
    </label>
  );
}

function FilterSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value?: string;
  onChange?: (value: string) => void;
}) {
  const [internalSelected, setInternalSelected] = useState<string | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selected = value ?? internalSelected;
  const defaultOption = options[0];
  const showFieldName = selected === undefined || (defaultOption === "全部" && selected === defaultOption);
  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!fieldRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);
  const chooseOption = (nextValue: string) => {
    if (value === undefined) setInternalSelected(nextValue);
    onChange?.(nextValue);
    setOpen(false);
  };
  return (
    <div className="filter-field filter-select-field" ref={fieldRef}>
      <span className="filter-label">{label}</span>
      <span className={`filter-select-control arco-select arco-select-size-default ${open ? "open" : ""}`}>
        <button
          type="button"
          className="filter-select-trigger"
          aria-label={label}
          aria-controls={listboxId}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <span>{showFieldName ? label : selected}</span>
          <ChevronDown aria-hidden="true" size={16} />
        </button>
        {open && (
          <div className="filter-select-menu" id={listboxId} role="listbox" aria-label={`${label}选项`}>
            {options.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={selected === option}
                className={selected === option ? "active" : ""}
                key={option}
                onClick={() => chooseOption(option)}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </span>
    </div>
  );
}

function SelectField({ label }: { label: string }) {
  return (
    <button className="select-field">
      <span>{label}</span>
      <ChevronDown size={15} />
    </button>
  );
}

function getPaginationItems(totalPages: number, currentPage: number) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (currentPage <= 3) return [1, 2, 3, 4, 5, "ellipsis", totalPages] as Array<number | "ellipsis">;
  if (currentPage >= totalPages - 2) return [1, "ellipsis", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages] as Array<number | "ellipsis">;
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) items.push("ellipsis");
  for (let page = start; page <= end; page += 1) items.push(page);
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

function Pagination({
  total,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  totalLabel,
  compactPageSizeLabel = false,
  pageCountOverride,
}: {
  total: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  totalLabel?: string;
  compactPageSizeLabel?: boolean;
  pageCountOverride?: number;
}) {
  const totalPages = pageCountOverride ?? Math.max(1, Math.ceil(total / pageSize));
  const pageItems = getPaginationItems(totalPages, currentPage);
  return (
    <nav className="pagination arco-pagination" aria-label="分页">
      {totalLabel !== "" && <span>{totalLabel ?? `共 ${total} 条`}</span>}
      <button className={`arco-pagination-item arco-pagination-item-size-default ${currentPage === 1 ? "arco-pagination-item-disabled" : ""}`} aria-label="上一页" disabled={currentPage === 1} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft size={16} /></button>
      {pageItems.map((item, index) => (
        item === "ellipsis"
          ? <span className="pagination-ellipsis" key={`ellipsis-${index}`}>…</span>
          : <button className={`arco-pagination-item arco-pagination-item-size-default ${item === currentPage ? "active arco-pagination-item-active" : ""}`} aria-current={item === currentPage ? "page" : undefined} key={item} onClick={() => onPageChange(item)}>{item}</button>
      ))}
      <button className={`arco-pagination-item arco-pagination-item-size-default ${currentPage === totalPages ? "arco-pagination-item-disabled" : ""}`} aria-label="下一页" disabled={currentPage === totalPages} onClick={() => onPageChange(currentPage + 1)}><ChevronRight size={16} /></button>
      <label className="pagination-size">
        <select aria-label="每页条数" value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
          {[10, 20, 50].map((size) => <option key={size} value={size}>{size}{compactPageSizeLabel ? "" : " "}条/页</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={16} />
      </label>
    </nav>
  );
}

function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="card-header">
      <div><h3>{title}</h3>{subtitle && <span>{subtitle}</span>}</div>
      {action}
    </header>
  );
}

function getTableText(value: ReactNode) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return null;
}

type TableColumnWidthKind = "long" | "name" | "date" | "identifier" | "contact" | "numeric" | "compact" | "default";

const tableColumnMinimumWidths: Record<string, number> = {
  流程ID: 200,
  流程名称: 240,
  报告标题: 200,
  报告类型: 128,
  报告来源: 160,
  所属领域: 120,
  上传时间: 120,
  版本: 220,
  内容摘要: 240,
  状态: 96,
  是否置顶: 96,
  名称: 200,
  发布时间: 120,
  发布状态: 96,
  评论内容: 240,
  渠道: 120,
  学者姓名: 120,
  机构: 180,
  职称: 96,
  手机号: 128,
  报告信息: 220,
  提交人: 120,
  事件ID: 180,
  所属功能模块: 140,
  埋点标签: 160,
  埋点路径: 220,
  触发机制: 96,
  组织姓名: 180,
  父组织名称: 180,
  用户ID: 120,
  用户姓名: 120,
  所属组织名称: 180,
  邮箱: 200,
  创建时间: 120,
  账号状态: 96,
  角色ID: 96,
  角色名称: 140,
  角色描述: 220,
  创建人: 128,
  最近修改人: 128,
  最近修改时间: 144,
  一级页面: 140,
  二级页面: 140,
  三级页面: 140,
  "地址(URL)": 240,
  启用属性: 96,
  接口名称: 160,
  请求方法: 96,
  参数列表: 240,
  返回格式: 120,
  示例请求: 200,
  响应结果: 96,
  错误码说明: 200,
  调用时间: 144,
  调用方IP: 128,
  接口地址: 220,
  请求参数: 200,
  调用耗时: 96,
  错误信息: 200,
  应用名称: 180,
  Token字符串: 220,
  到期时间: 144,
  人才库名称: 220,
  描述: 240,
  学者数量: 96,
  学者名称: 160,
  所属学科: 160,
  关联时间: 144,
  当前角色: 220,
  智库名称: 220,
  报告名称: 220,
  报告类型ID: 120,
  领域: 120,
};

const tableColumnMinimumWidthByKind: Record<TableColumnWidthKind, number> = {
  long: 224,
  name: 192,
  date: 144,
  identifier: 128,
  contact: 128,
  numeric: 104,
  compact: 96,
  default: 144,
};

function getTableColumnWidthKind(column: string): TableColumnWidthKind {
  if (/(时间|日期)/.test(column)) return "date";
  if (/(ID|编号)/.test(column)) return "identifier";
  if (/(手机号|邮箱|IP)/.test(column)) return "contact";
  if (/(数量|耗时)/.test(column)) return "numeric";
  if (/(状态|是否|渠道|领域|职称|属性|方法|机制|格式|结果)/.test(column)) return "compact";
  if (/(内容|摘要|描述|地址|路径|参数|错误|说明|示例请求|信息)/.test(column)) return "long";
  if (/(标题|名称)/.test(column)) return "name";
  return "default";
}

function getTextDisplayWidth(text: string, maximumUnits = 16) {
  const units = Array.from(text).reduce((total, character) => (
    total + (/^[\u2E80-\u9FFF\uF900-\uFAFF]$/.test(character) ? 1 : character === " " ? .35 : .58)
  ), 0);
  return Math.ceil(Math.min(units, maximumUnits) * 14 + 32);
}

function getColumnWidth<T extends Record<string, ReactNode>>(column: string, rows: T[], showFullText = false) {
  const contentWidth = rows.reduce((longest, row) => {
    const value = getTableText(row[column]);
    return Math.max(longest, value ? getTextDisplayWidth(value, showFullText ? Number.POSITIVE_INFINITY : 16) : 0);
  }, getTextDisplayWidth(column));
  const minimumWidth = tableColumnMinimumWidths[column] ?? tableColumnMinimumWidthByKind[getTableColumnWidthKind(column)];
  return Math.max(minimumWidth, contentWidth + (showFullText ? 24 : 0));
}

function TableCellContent({
  value,
  showFullText = false,
  onShowTooltip,
  onHideTooltip,
}: {
  value: ReactNode;
  showFullText?: boolean;
  onShowTooltip: (content: string, target: HTMLElement) => void;
  onHideTooltip: () => void;
}) {
  const text = getTableText(value);
  const shouldTruncate = Boolean(!showFullText && text && Array.from(text).length > 16);
  if (!shouldTruncate || !text) return <>{value}</>;
  const displayText = `${Array.from(text).slice(0, 16).join("")}…`;
  return (
    <span
      className="table-cell-text is-truncated"
      title={text}
      tabIndex={0}
      onMouseEnter={(event) => onShowTooltip(text, event.currentTarget)}
      onMouseLeave={onHideTooltip}
      onFocus={(event) => onShowTooltip(text, event.currentTarget)}
      onBlur={onHideTooltip}
    >
      {displayText}
    </span>
  );
}

function SortableTableHeader({
  field,
  activeField,
  activeDirection,
  onSort,
}: {
  field: ReportSortField;
  activeField: ReportSortField;
  activeDirection: ReportSortDirection;
  onSort: (field: ReportSortField, direction: ReportSortDirection) => void;
}) {
  const isActive = activeField === field;
  return (
    <span className={`arco-table-cell-with-sorter sortable-table-header ${isActive ? "is-active" : ""}`}>
      <span>{field}</span>
      <span className="arco-table-sorter table-sort-buttons" aria-label={`${field}排序`}>
        <button
          type="button"
          className={`arco-table-sorter-icon table-sort-button is-ascend ${isActive && activeDirection === "升序" ? "is-active arco-table-sorter-icon-active" : ""}`}
          aria-label={`排序规则设置：${field}升序`}
          aria-pressed={isActive && activeDirection === "升序"}
          title={`排序规则设置：${field}升序`}
          onClick={() => onSort(field, "升序")}
        >
          <span className="table-sort-caret" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`arco-table-sorter-icon table-sort-button is-descend ${isActive && activeDirection === "降序" ? "is-active arco-table-sorter-icon-active" : ""}`}
          aria-label={`排序规则设置：${field}降序`}
          aria-pressed={isActive && activeDirection === "降序"}
          title={`排序规则设置：${field}降序`}
          onClick={() => onSort(field, "降序")}
        >
          <span className="table-sort-caret" aria-hidden="true" />
        </button>
      </span>
    </span>
  );
}

function DataTable<T extends Record<string, ReactNode>>({
  columns,
  rows,
  actions,
  rowKey,
  label,
  emptyText,
  initialPageSize = 10,
  columnMinimums = {},
  onRowClick,
  activeRowKey,
  fullTextColumns = [],
  columnWidthOverrides = {},
  selectable = false,
  batchActions,
  actionWidth,
  renderHeader,
  footerNote,
  pageRowCount,
  paginationTotalLabel,
  compactPageSizeLabel = false,
  paginationPageCountOverride,
  resetScrollKey,
  hidePagination = false,
  sortableColumns = [],
  sortedColumn,
}: {
  columns: string[];
  rows: T[];
  actions?: (row: T) => ReactNode;
  rowKey?: (row: T, index: number) => string | number;
  label?: string;
  emptyText?: string;
  initialPageSize?: number;
  columnMinimums?: Partial<Record<string, number>>;
  onRowClick?: (row: T, index: number) => void;
  activeRowKey?: string | number | null;
  fullTextColumns?: string[];
  columnWidthOverrides?: Partial<Record<string, number>>;
  selectable?: boolean;
  batchActions?: (selectedRows: T[], clearSelection: () => void) => ReactNode;
  actionWidth?: number;
  renderHeader?: (column: string) => ReactNode;
  footerNote?: ReactNode;
  pageRowCount?: number;
  paginationTotalLabel?: string;
  compactPageSizeLabel?: boolean;
  paginationPageCountOverride?: number;
  resetScrollKey?: string | number;
  hidePagination?: boolean;
  sortableColumns?: string[];
  sortedColumn?: string;
}) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(() => new Set());
  const [scrollState, setScrollState] = useState({ hasOverflow: false, showLeftShadow: false, showRightShadow: false });
  const [tableViewportWidth, setTableViewportWidth] = useState(0);
  const [tooltip, setTooltip] = useState<{ content: string; left: number; top: number } | null>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const visiblePageSize = pageRowCount ?? pageSize;
  const pageStart = (activePage - 1) * visiblePageSize;
  const pageRows = rows.slice(pageStart, pageStart + visiblePageSize);
  const visibleRowIndexes = pageRows.map((_, index) => pageStart + index);
  const allVisibleRowsSelected = visibleRowIndexes.length > 0 && visibleRowIndexes.every((index) => selectedRows.has(index));
  const someVisibleRowsSelected = visibleRowIndexes.some((index) => selectedRows.has(index));
  const columnWidths = columns.map((column) => columnWidthOverrides[column] ?? columnMinimums[column] ?? getColumnWidth(column, rows, fullTextColumns.includes(column)));
  const actionRows = actions ? rows.map((row) => getActionGroup(actions(row))) : [];
  const actionColumnWidth = actions ? Math.max(actionWidth ?? 0, getActionColumnWidth(actionRows)) : 0;
  const selectedActionRows = Array.from(selectedRows, (rowIndex) => actionRows[rowIndex]?.items).filter((actionItems): actionItems is TableAction[] => Boolean(actionItems));
  const selectedDataRows = Array.from(selectedRows, (rowIndex) => rows[rowIndex]).filter((row): row is T => Boolean(row));
  const canBatchDelete = selectedActionRows.length > 0 && selectedActionRows.every((actionItems) => actionItems.some((action) => action.label.includes("删除") && !action.isDisabled));
  const contentColumnsWidth = columnWidths.reduce((total, width) => total + width, 0);
  const fixedColumnsWidth = (selectable ? 52 : 0) + actionColumnWidth;
  const tableMinWidth = fixedColumnsWidth + contentColumnsWidth;
  const renderedTableWidth = Math.max(tableMinWidth, tableViewportWidth);
  const contentFillWidth = Math.max(0, renderedTableWidth - tableMinWidth);
  const tableWidth = `${renderedTableWidth}px`;
  const renderedColumnWidths = columnWidths.map((width) => width + contentFillWidth * (width / contentColumnsWidth));

  const updateScrollState = () => {
    const tableWrap = tableWrapRef.current;
    if (!tableWrap) return;
    setTableViewportWidth((current) => current === tableWrap.clientWidth ? current : tableWrap.clientWidth);
    const maxScrollLeft = Math.max(0, tableWrap.scrollWidth - tableWrap.clientWidth);
    const hasOverflow = maxScrollLeft > 1;
    const nextState = {
      hasOverflow,
      showLeftShadow: hasOverflow && tableWrap.scrollLeft > 1,
      showRightShadow: hasOverflow && tableWrap.scrollLeft < maxScrollLeft - 1,
    };
    setScrollState((current) => (
      current.hasOverflow === nextState.hasOverflow
      && current.showLeftShadow === nextState.showLeftShadow
      && current.showRightShadow === nextState.showRightShadow
        ? current
        : nextState
    ));
  };

  useEffect(() => {
    const tableWrap = tableWrapRef.current;
    if (!tableWrap) return undefined;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(tableWrap);
    window.addEventListener("resize", updateScrollState);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [actions, columns.length, pageSize, rows.length, tableMinWidth]);

  useEffect(() => {
    const tableWrap = tableWrapRef.current;
    if (!tableWrap) return;
    tableWrap.scrollLeft = 0;
    updateScrollState();
  }, [resetScrollKey]);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleRowsSelected && !allVisibleRowsSelected;
    }
  }, [allVisibleRowsSelected, someVisibleRowsSelected]);

  const toggleVisibleRows = () => {
    setSelectedRows((current) => {
      const next = new Set(current);
      if (allVisibleRowsSelected) visibleRowIndexes.forEach((index) => next.delete(index));
      else visibleRowIndexes.forEach((index) => next.add(index));
      return next;
    });
  };

  const toggleRow = (rowIndex: number) => {
    setSelectedRows((current) => {
      const next = new Set(current);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const showTooltip = (content: string, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - 368);
    setTooltip({ content, left: Math.min(Math.max(8, rect.left), maxLeft), top: rect.bottom + 8 });
  };

  const pagination = (
    <Pagination
      total={rows.length}
      currentPage={activePage}
      pageSize={pageSize}
      onPageChange={setCurrentPage}
      totalLabel={paginationTotalLabel}
      compactPageSizeLabel={compactPageSizeLabel}
      pageCountOverride={paginationPageCountOverride}
      onPageSizeChange={(nextPageSize) => {
        setPageSize(nextPageSize);
        setCurrentPage(1);
      }}
    />
  );

  return (
    <div className={`data-table-frame ${selectable ? "is-selectable" : ""}`}>
      <div
        className={`table-wrap ${actions ? "has-actions" : ""} ${scrollState.hasOverflow ? "is-scrollable" : ""} ${scrollState.showLeftShadow ? "has-left-shadow" : ""} ${scrollState.showRightShadow ? "has-right-shadow" : ""}`}
        role={label ? "region" : undefined}
        aria-label={label}
        tabIndex={label ? 0 : undefined}
        ref={tableWrapRef}
        onScroll={updateScrollState}
      >
        <table className="arco-table" style={{ width: tableWidth, minWidth: `${tableMinWidth}px` }}>
          <colgroup>
            {selectable && <col className="table-select-column" style={{ width: 52 }} />}
            {renderedColumnWidths.map((width, index) => <col key={columns[index]} style={{ width }} />)}
            {actions && <col className="table-action-column" style={{ width: actionColumnWidth }} />}
          </colgroup>
          <thead>
            <tr>
              {selectable && <th className="table-select-cell table-sticky-left arco-table-th">
                <label className={`arco-checkbox ${allVisibleRowsSelected ? "arco-checkbox-checked" : someVisibleRowsSelected ? "arco-checkbox-indeterminate" : ""}`}>
                  <input ref={selectAllRef} type="checkbox" aria-label="选择当前页全部数据" checked={allVisibleRowsSelected} onChange={toggleVisibleRows} />
                  <span className="arco-checkbox-mask-wrapper"><span className="arco-checkbox-mask"><Check aria-hidden="true" className="arco-checkbox-mask-icon" size={10} strokeWidth={3} /></span></span>
                </label>
              </th>}
              {columns.map((column) => {
                const isSortable = sortableColumns.includes(column);
                const isSorted = sortedColumn === column;
                return <th className={`arco-table-th ${isSortable ? "arco-table-col-has-sorter" : ""} ${isSorted ? "arco-table-col-sorted" : ""}`.trim()} key={column}>{renderHeader?.(column) ?? column}</th>;
              })}
              {actions && <th className="table-action-cell table-sticky-right arco-table-th">操作</th>}
            </tr>
          </thead>
          <tbody>
            {emptyText && !pageRows.length && <tr><td className="arco-table-td table-empty-cell" colSpan={columns.length + Number(selectable) + Number(Boolean(actions))}>{emptyText}</td></tr>}
            {pageRows.map((row, pageIndex) => {
              const rowIndex = pageStart + pageIndex;
              const key = rowKey?.(row, rowIndex) ?? rowIndex;
              const isActiveRow = activeRowKey !== undefined && activeRowKey === key;
              return (
                <tr
                  className={`${selectedRows.has(rowIndex) ? "is-selected" : ""} ${isActiveRow ? "is-active" : ""}`.trim()}
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                >
                  {selectable && <td className="table-select-cell table-sticky-left arco-table-td">
                    <label className={`arco-checkbox ${selectedRows.has(rowIndex) ? "arco-checkbox-checked" : ""}`} onClick={(event) => event.stopPropagation()}>
                      <input type="checkbox" aria-label={`选择第 ${rowIndex + 1} 条数据`} checked={selectedRows.has(rowIndex)} onChange={() => toggleRow(rowIndex)} />
                      <span className="arco-checkbox-mask-wrapper"><span className="arco-checkbox-mask"><Check aria-hidden="true" className="arco-checkbox-mask-icon" size={10} strokeWidth={3} /></span></span>
                    </label>
                  </td>}
                  {columns.map((column) => (
                    <td className="arco-table-td" key={column}>
                      <TableCellContent value={row[column]} showFullText={fullTextColumns.includes(column)} onShowTooltip={showTooltip} onHideTooltip={() => setTooltip(null)} />
                    </td>
                  ))}
                  {actions && <td className="table-action-cell table-sticky-right arco-table-td">{actions(row)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footerNote && <div role="note">{footerNote}</div>}
      {(!hidePagination || (selectable && selectedRows.size > 0)) && <div className={`table-bottom-bar ${selectable && selectedRows.size > 0 ? "batch-selection-bar" : ""}`}>
        {selectable && selectedRows.size > 0 && (
          <div className="batch-selection-actions">
            <span>已选 {selectedRows.size} 条</span>
            {batchActions?.(selectedDataRows, () => setSelectedRows(new Set()))}
            {canBatchDelete && <button type="button" className="danger-action">批量删除</button>}
            <button type="button" onClick={() => setSelectedRows(new Set())}>取消选择</button>
          </div>
        )}
        {!hidePagination && pagination}
      </div>}
      {tooltip && createPortal(
        <div className="table-cell-tooltip" role="tooltip" style={{ left: tooltip.left, top: tooltip.top }}>{tooltip.content}</div>,
        document.body,
      )}
    </div>
  );
}

type ReportDialogType = "detail" | "edit" | "submit" | "withdraw" | "rejection" | "down";
type ReportDialogState = { type: ReportDialogType; report: ReportRow };

function ReportApplicationSummary({ report }: { report: ReportRow }) {
  return (
    <dl className="report-action-detail-grid">
      <div><dt>报告标题</dt><dd>{report.报告标题}</dd></div>
      <div><dt>当前状态</dt><dd><ReportStatusCell status={report.状态} /></dd></div>
      <div><dt>报告来源</dt><dd>{report.报告来源}</dd></div>
      <div><dt>报告类型</dt><dd>{report.报告类型}</dd></div>
      <div><dt>发布机构</dt><dd>{report.发布机构 || "未填写"}</dd></div>
      <div><dt>发布时间</dt><dd>{report.发布时间 || "未填写"}</dd></div>
      <div><dt>所属栏目</dt><dd>{report.所属栏目}</dd></div>
      <div><dt>行业分类</dt><dd>{report.行业分类}</dd></div>
      <div><dt>署名信息</dt><dd>{report.署名信息}</dd></div>
      <div><dt>版本信息</dt><dd>{report.版本信息}</dd></div>
      <div><dt>上传时间</dt><dd>{report.上传时间}</dd></div>
      <div><dt>主题分类</dt><dd>{report.主题分类 || "未分类"}</dd></div>
      <div className="report-action-summary"><dt>内容摘要</dt><dd>{report.内容摘要 || "暂无内容摘要"}</dd></div>
    </dl>
  );
}

function ReportActionDialog({
  dialog,
  close,
  onSave,
  onSubmit,
  onWithdraw,
  onDown,
}: {
  dialog: ReportDialogState;
  close: () => void;
  onSave: (values: ModalPayload, submit: boolean) => void;
  onSubmit: () => void;
  onWithdraw: () => void;
  onDown: (reason: string) => void;
}) {
  const { type, report } = dialog;
  const [values, setValues] = useState<ModalPayload>({
    报告标题: report.报告标题,
    报告类型: report.报告类型,
    报告来源: report.报告来源,
    行业分类: report.行业分类,
    发布机构: report.发布机构 || "",
    发布时间: report.发布时间 || "",
    主题分类: report.主题分类 || "",
    上传时间: report.上传时间,
    内容摘要: report.内容摘要 || "",
  });
  const [fileName, setFileName] = useState("");
  const [downReason, setDownReason] = useState("");
  const setValue = (field: string, value: string) => setValues((current) => ({ ...current, [field]: value }));
  const canSave = ["报告标题", "报告类型", "报告来源", "行业分类", "发布机构", "发布时间", "主题分类", "上传时间"].every((field) => values[field]?.trim());

  if (type === "withdraw") return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal confirm-modal report-withdraw-modal" role="dialog" aria-modal="true" aria-label="确认撤回审核">
        <ModalHeader title="确认撤回审核" close={close} />
        <div className="modal-form">
          <div className="confirm-modal-body">
            <p className="confirm-modal-message">确认撤回“{report.报告标题}”的本次审核申请吗？</p>
            <p className="confirm-modal-description">撤回后将取消当前审核待办，报告回到可编辑的草稿状态，并保留撤回记录。</p>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button variant="primary" onClick={onWithdraw}>确认撤回</Button></div>
        </div>
      </section>
    </div>,
    document.body,
  );

  if (type === "edit") return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal form-modal report-action-form-modal" role="dialog" aria-modal="true" aria-label="编辑报告">
        <ModalHeader title="编辑报告" subtitle={`当前状态：${report.状态}`} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (canSave) onSave(values, true); }}>
          <div className="modal-form-body">
            <FormField label="PDF格式文件"><FileUploadField onFileChange={setFileName} hint={fileName ? undefined : `当前成稿：${report.报告标题}.pdf，可不重新上传`} /></FormField>
            <div className="form-row">
              <FormField label="报告标题" required><input value={values.报告标题} onChange={(event) => setValue("报告标题", event.target.value)} /></FormField>
              <FormField label="报告类型" required><FormSelect options={reportTypeOptions} value={values.报告类型} onChange={(value) => setValue("报告类型", value)} /></FormField>
            </div>
            <div className="form-row">
              <FormField label="报告来源" required><FormSelect options={reportSourceOptions} value={values.报告来源} onChange={(value) => setValue("报告来源", value)} /></FormField>
              <FormField label="行业分类" required><FormSelect options={reportDomainOptions} value={values.行业分类} onChange={(value) => setValue("行业分类", value)} /></FormField>
            </div>
            <div className="form-row">
              <FormField label="发布机构" required><input value={values.发布机构} onChange={(event) => setValue("发布机构", event.target.value)} /></FormField>
              <FormField label="发布时间" required><DateField value={values.发布时间} onChange={(value) => setValue("发布时间", value)} /></FormField>
            </div>
            <div className="form-row">
              <FormField label="主题分类" required><FormSelect options={reportTopicOptions} value={values.主题分类} onChange={(value) => setValue("主题分类", value)} /></FormField>
              <FormField label="上传时间" required><DateField value={values.上传时间} onChange={(value) => setValue("上传时间", value)} /></FormField>
            </div>
            <FormField label="内容摘要"><textarea value={values.内容摘要} onChange={(event) => setValue("内容摘要", event.target.value)} /></FormField>
          </div>
          <div className="modal-footer">
            <Button onClick={close}>取消</Button>
            <Button disabled={!canSave} onClick={() => canSave && onSave(values, false)}>保存草稿</Button>
            <Button type="submit" variant="primary" disabled={!canSave}>提交审核</Button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );

  if (type === "down") return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal form-modal report-down-modal" role="dialog" aria-modal="true" aria-label="下架报告">
        <ModalHeader title="下架报告" subtitle={report.报告标题} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (downReason.trim()) onDown(downReason.trim()); }}>
          <div className="modal-form-body">
            <ModalAlert tone="warning">下架后，报告将停止在案例广场及公开链接中的访问，内容与历史记录继续保留。</ModalAlert>
            <FormField label="下架原因" required><textarea autoFocus value={downReason} onChange={(event) => setDownReason(event.target.value)} placeholder="请输入下架原因" /></FormField>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="danger" disabled={!downReason.trim()}>确认下架</Button></div>
        </form>
      </section>
    </div>,
    document.body,
  );

  const isDetail = type === "detail";
  const isSubmit = type === "submit";
  const title = isDetail ? "报告详情" : isSubmit ? "提交审核" : "查看驳回原因";
  const modalClass = isDetail ? "report-detail-modal" : "report-readonly-modal";
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className={`modal form-modal ${modalClass}`} role="dialog" aria-modal="true" aria-label={title}>
        <ModalHeader title={title} subtitle={report.报告标题} close={close} />
        <div className="modal-form">
          <div className="modal-form-body report-action-body">
            {isSubmit && <ModalAlert>提交后报告进入“待审核”，并生成新的审核待办。</ModalAlert>}
            {type === "rejection" ? (
              <dl className="report-action-detail-grid">
                <div><dt>被驳回版本</dt><dd>{report.版本信息}</dd></div>
                <div><dt>审核人</dt><dd>{report.审核人 || "审核管理员A"}</dd></div>
                <div><dt>审核时间</dt><dd>{report.审核时间 || "2026-09-26 14:30"}</dd></div>
                <div className="report-action-summary"><dt>驳回原因</dt><dd>{report.驳回原因 || "报告内容与申报信息存在不一致，请修改成稿或申请信息后重新提交审核。"}</dd></div>
              </dl>
            ) : <ReportApplicationSummary report={report} />}
            {isDetail && (
              <section className="report-manuscript-card">
                <div><span>当前处理版本成稿</span><strong>{report.报告标题}.pdf</strong></div>
                <p>{report.内容摘要 || "该版本成稿已完成归档，可在具备报告查看权限时查看完整内容。"}</p>
              </section>
            )}
          </div>
          <div className="modal-footer">{isSubmit ? <><Button onClick={close}>取消</Button><Button variant="primary" onClick={onSubmit}>提交审核</Button></> : <Button onClick={close}>关闭</Button>}</div>
        </div>
      </section>
    </div>,
    document.body,
  );
}

function ReportManagement({ openModal, notify, onOpenOperationRecords }: { openModal: OpenModal; notify: Notify; onOpenOperationRecords: () => void }) {
  const [reports, setReports] = useState(reportRows);
  const [searchValue, setSearchValue] = useState("");
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState<ReportSortField>("上传时间");
  const [sortDirection, setSortDirection] = useState<ReportSortDirection>("降序");
  const [reportDialog, setReportDialog] = useState<ReportDialogState | null>(null);
  const [modifiedReports, setModifiedReports] = useState<Set<string>>(() => new Set());

  const visibleReports = useMemo(() => reports
    .filter((report) => {
      const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
      if (!normalizedQuery) return true;
      return [report.报告标题, report.报告来源, report.报告类型, report.所属栏目, report.署名信息, report.行业分类, report.发布机构 || "", report.发布时间 || "", report.主题分类 || "", report.状态]
        .some((value) => value.toLocaleLowerCase("zh-CN").includes(normalizedQuery));
    })
    .map((report, index) => ({ report, index }))
    .sort((a, b) => {
      const pinnedOrder = Number(b.report.置顶) - Number(a.report.置顶);
      if (pinnedOrder !== 0) return pinnedOrder;

      const comparison = a.report.上传时间.localeCompare(b.report.上传时间);
      return (sortDirection === "升序" ? comparison : -comparison) || a.index - b.index;
    })
    .map(({ report }) => report), [query, reports, sortDirection, sortField]);

  const updateReport = (title: string, patch: Partial<ReportRow>) => {
    setReports((list) => list.map((report) => (report.报告标题 === title ? { ...report, ...patch } : report)));
  };

  return (
    <section className="card page-card report-management-page">
      <div className="list-toolbar report-management-toolbar">
        <div className="list-toolbar-actions">
          <Button
            variant="primary"
            onClick={() => openModal("report", {
              mode: "create",
              onSave: (values) => setReports((list) => [
                ...list,
                {
                  报告标题: values.报告标题,
                  报告来源: values.报告来源,
                  报告类型: values.报告类型,
                  所属栏目: values.报告类型,
                  署名信息: "作者：平台创作",
                  行业分类: values.行业分类,
                  状态: "草稿",
                  版本信息: "尚未提交",
                  上传时间: values.上传时间,
                  置顶: false,
                  内容摘要: values.内容摘要,
                  主题分类: values.主题分类,
                  发布机构: values.发布机构,
                  发布时间: values.发布时间,
                },
              ]),
            })}
          >报告上传</Button>
          <Button variant="default" onClick={onOpenOperationRecords}>查看操作记录</Button>
        </div>
        <div className="list-toolbar-filters report-search-group">
          <FilterInput label="" ariaLabel="搜索报告标题" placeholder="搜索报告标题" clearable value={searchValue} onChange={setSearchValue} onEnter={() => setQuery(searchValue)} />
          <Button variant="primary" onClick={() => setQuery(searchValue)}>查询</Button>
          <Button variant="default" onClick={() => { setSearchValue(""); setQuery(""); }}>重置</Button>
        </div>
      </div>
      <DataTable
        columns={["报告标题", "报告来源", "报告类型", "所属栏目", "署名信息", "行业分类", "发布机构", "发布时间", "主题分类", "状态", "版本", "上传时间"]}
        columnWidthOverrides={{ 报告标题: 190, 报告来源: 112, 报告类型: 112, 所属栏目: 120, 署名信息: 180, 行业分类: 112, 发布机构: 140, 发布时间: 120, 主题分类: 140, 状态: 104, 版本: 200, 上传时间: 120 }}
        rows={visibleReports.map((row) => ({ ...row, 状态: <ReportStatusCell status={row.状态} />, 版本: <span className="report-version-cell" title={row.版本信息}>{row.版本信息}</span>, 原始状态: row.状态 }))}
        renderHeader={(column) => reportSortFieldOptions.includes(column as ReportSortField)
          ? <SortableTableHeader field={column as ReportSortField} activeField={sortField} activeDirection={sortDirection} onSort={(field, direction) => { setSortField(field); setSortDirection(direction); }} />
          : column}
        sortableColumns={[...reportSortFieldOptions]}
        sortedColumn={sortField}
        rowKey={(row) => String(row.报告标题)}
        actions={(row) => (
          (() => {
            const title = String(row.报告标题);
            const report = reports.find((item) => item.报告标题 === title);
            if (!report) return null;
            const rejectedNeedsChange = report.状态 === "已驳回" && !modifiedReports.has(title);
            return (
              <ActionLinks
                actions={getReportActions(report)}
                disabledActions={rejectedNeedsChange ? ["提交审核"] : []}
                actionTipOverrides={rejectedNeedsChange ? { 提交审核: "请先编辑申请信息或重新上传成稿，再提交审核" } : {}}
                preserveOrder
                onAction={(action) => {
                  if (action === "查看") setReportDialog({ type: "detail", report });
                  if (action === "编辑") setReportDialog({ type: "edit", report });
                  if (action === "提交审核") setReportDialog({ type: "submit", report });
                  if (action === "撤回") setReportDialog({ type: "withdraw", report });
                  if (action === "查看原因") setReportDialog({ type: "rejection", report });
                  if (action === "下架") setReportDialog({ type: "down", report });
                  if (action === "上架") {
                    const publishedVersion = report.版本信息.replace(/^线上\s+/, "").replace(/^V/, "线上 V");
                    updateReport(title, { 状态: "已上架", 版本信息: publishedVersion });
                    notify("上架成功，报告已在案例广场对应栏目展示");
                  }
                  if (action === "置顶") {
                    setReports((list) => list.map((item) => ({ ...item, 置顶: item.报告标题 === title })));
                    notify("置顶成功，已同步更新推荐和列表排序");
                  }
                  if (action === "取消置顶") {
                    updateReport(title, { 置顶: false });
                    notify("已取消置顶，报告恢复默认排序");
                  }
                  if (action === "删除") {
                    openModal("delete", {
                      payload: {
                        message: `确认删除“${title}”吗？`,
                        description: "删除后将移除草稿或报告管理记录，已有审核及操作记录继续保留。",
                      },
                      onConfirm: () => setReports((list) => list.filter((item) => item.报告标题 !== title)),
                    });
                  }
                }}
              />
            );
          })()
        )}
      />
      {reportDialog && (
        <ReportActionDialog
          key={`${reportDialog.type}-${reportDialog.report.报告标题}`}
          dialog={reportDialog}
          close={() => setReportDialog(null)}
          onSave={(values, submit) => {
            const originalTitle = reportDialog.report.报告标题;
            const nextTitle = values.报告标题;
            const versionTime = formatAnnouncementDate();
            const nextVersion = reportDialog.report.版本信息 === "尚未提交"
              ? `V1.0 · ${versionTime}`
              : reportDialog.report.版本信息.replace(/^线上\s+/, "");
            setReports((list) => list.map((item) => item.报告标题 === originalTitle ? {
              ...item,
              报告标题: nextTitle,
              报告类型: values.报告类型,
              报告来源: values.报告来源,
              所属栏目: values.报告类型,
              行业分类: values.行业分类,
              上传时间: values.上传时间,
              内容摘要: values.内容摘要,
              主题分类: values.主题分类,
              发布机构: values.发布机构,
              发布时间: values.发布时间,
              状态: submit ? "待审核" : "草稿",
              版本信息: submit ? nextVersion : item.版本信息,
              置顶: false,
            } : item));
            setModifiedReports((current) => {
              const next = new Set(current);
              next.delete(originalTitle);
              if (!submit) next.add(nextTitle);
              return next;
            });
            notify(submit ? "已提交审核并生成审核待办" : "草稿保存成功，未进入审核");
            setReportDialog(null);
          }}
          onSubmit={() => {
            const title = reportDialog.report.报告标题;
            const versionTime = formatAnnouncementDate();
            updateReport(title, {
              状态: "待审核",
              版本信息: reportDialog.report.版本信息 === "尚未提交" ? `V1.0 · ${versionTime}` : reportDialog.report.版本信息.replace(/^线上\s+/, ""),
              置顶: false,
            });
            setModifiedReports((current) => { const next = new Set(current); next.delete(title); return next; });
            notify("已提交审核并生成审核待办");
            setReportDialog(null);
          }}
          onWithdraw={() => {
            const title = reportDialog.report.报告标题;
            const latest = reports.find((item) => item.报告标题 === title);
            if (!latest || latest.状态 !== "待审核") {
              notify("审核状态已发生变化，已刷新为最新结果", "warning");
            } else {
              updateReport(title, { 状态: "草稿" });
              notify("撤回成功，审核待办已取消并保留撤回记录");
            }
            setReportDialog(null);
          }}
          onDown={(reason) => {
            updateReport(reportDialog.report.报告标题, { 状态: "已下架", 置顶: false, 下架原因: reason });
            notify("下架成功，公开访问已停止并保留历史记录");
            setReportDialog(null);
          }}
        />
      )}
    </section>
  );
}

function ReportOperationRecords() {
  const [searchValue, setSearchValue] = useState("");
  const [operationType, setOperationType] = useState("全部");
  const [operationTime, setOperationTime] = useState("全部");
  const [filters, setFilters] = useState({ search: "", operationType: "全部", operationTime: "全部" });
  const visibleRecords = useMemo(() => {
    const normalizedSearch = filters.search.trim().toLocaleLowerCase("zh-CN");
    return reportOperationRows
      .filter((record) => !normalizedSearch || record.报告标题.toLocaleLowerCase("zh-CN").includes(normalizedSearch))
      .filter((record) => filters.operationType === "全部" || record.操作类型 === filters.operationType)
      .filter((record) => filters.operationTime === "全部" || record.操作时间.startsWith(filters.operationTime))
      .sort((a, b) => b.操作时间.localeCompare(a.操作时间));
  }, [filters]);

  return (
    <section className="card page-card report-operation-page">
      <form className="report-operation-filters" onSubmit={(event) => {
        event.preventDefault();
        setFilters({ search: searchValue, operationType, operationTime });
      }}>
        <FilterSelect label="操作类型" options={["全部", "上传", "编辑", "提交审核", "撤回", "上架", "下架", "置顶", "取消置顶", "删除"]} value={operationType} onChange={setOperationType} />
        <FilterSelect label="操作时间" options={["全部", "2026-10-11", "2026-10-10", "2026-10-09", "2026-10-08", "2026-10-03"]} value={operationTime} onChange={setOperationTime} />
        <FilterInput label="" ariaLabel="搜索报告标题" placeholder="搜索报告标题" clearable value={searchValue} onChange={setSearchValue} onEnter={() => setFilters({ search: searchValue, operationType, operationTime })} />
        <Button variant="primary" type="submit">查询</Button>
        <Button variant="default" onClick={() => {
          setSearchValue("");
          setOperationType("全部");
          setOperationTime("全部");
          setFilters({ search: "", operationType: "全部", operationTime: "全部" });
        }}>重置</Button>
      </form>
      <DataTable
        columns={["报告标题", "操作类型", "版本", "操作人", "操作时间", "结果", "原因／说明"]}
        columnWidthOverrides={{ 报告标题: 220, 操作类型: 96, 版本: 188, 操作人: 96, 操作时间: 164, 结果: 80, "原因／说明": 200 }}
        fullTextColumns={["版本", "操作时间", "原因／说明"]}
        rowKey={(row) => String(row.记录ID)}
        rows={visibleRecords.map((record) => ({
          记录ID: record.id,
          报告标题: record.报告标题,
          操作类型: record.操作类型,
          版本: formatReportOperationVersion(record),
          操作人: record.操作人,
          操作时间: record.操作时间,
          结果: <StatusTag value={record.结果} />,
          "原因／说明": record["原因／说明"],
        }))}
      />
    </section>
  );
}

const announcementStatusTones: Record<AnnouncementStatus, "success" | "warning" | "danger" | "neutral"> = {
  草稿: "neutral",
  待发布: "warning",
  已发布: "success",
  已下线: "danger",
};

type AnnouncementEditorValues = {
  content: string;
  linkType: AnnouncementLinkType;
  linkUrl: string;
  publishAt: string;
  offlineAt: string;
};

function formatAnnouncementDate(date = new Date()) {
  const part = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())} ${part(date.getHours())}:${part(date.getMinutes())}`;
}

function toDateTimeInput(value: string) {
  return value ? value.replace(" ", "T") : "";
}

function fromDateTimeInput(value: string) {
  return value ? value.replace("T", " ") : "";
}

function portalHomeUrl() {
  if (window.parent !== window) {
    try {
      const parentDocument = window.parent.document;
      if (parentDocument.getElementById("announcementBar")) return new URL(parentDocument.baseURI);
    } catch {
      // A cross-origin embed cannot expose its parent document.
    }
  }
  const current = new URL(document.baseURI);
  const adminPath = current.pathname.lastIndexOf("/apps/portal-admin/");
  const portalPath = adminPath < 0 ? "" : current.pathname.slice(0, adminPath);
  return new URL(portalPath + "/index.html", current);
}

function announcementPreviewHref(announcement?: AnnouncementEditorValues) {
  if (!announcement || announcement.linkType === "无跳转") return undefined;
  const link = announcement.linkUrl.trim();
  try {
    if (announcement.linkType === "外部链接") {
      return /^https:\/\/[^/\\\s]/i.test(link) ? new URL(link).href : undefined;
    }
    if (!isValidInternalAnnouncementLink(link)) return undefined;
    const home = portalHomeUrl();
    const target = new URL(link, home);
    return target.protocol === home.protocol && target.host === home.host ? target.href : undefined;
  } catch {
    return undefined;
  }
}

function AnnouncementStrip({ announcement, emptyText }: { announcement?: Announcement | AnnouncementEditorValues; emptyText?: string }) {
  return createElement("portal-announcement-strip", {
    className: "announcement-strip-preview",
    content: announcement?.content || emptyText || "当前暂无正在展示的公告",
    href: announcementPreviewHref(announcement),
    preview: "",
    empty: announcement ? undefined : "",
    "aria-label": "首页公告展示预览",
  });
}

function AnnouncementEditorModal({
  announcement,
  close,
  onSave,
}: {
  announcement: Announcement | null;
  close: () => void;
  onSave: (values: AnnouncementEditorValues, status: "草稿" | "待发布" | "已发布") => void;
}) {
  const [content, setContent] = useState(announcement?.content ?? "");
  const [linkType, setLinkType] = useState<AnnouncementLinkType>(announcement?.linkType ?? "无跳转");
  const [linkUrl, setLinkUrl] = useState(announcement?.linkUrl ?? "");
  const [publishMode, setPublishMode] = useState<"立即发布" | "定时发布">(announcement?.status === "待发布" ? "定时发布" : "立即发布");
  const [publishAt, setPublishAt] = useState(toDateTimeInput(announcement?.status === "待发布" ? announcement.publishAt : ""));
  const [offlineAt, setOfflineAt] = useState(toDateTimeInput(announcement && ["待发布", "已发布"].includes(announcement.status) ? announcement.offlineAt : ""));
  const trimmedContent = content.trim();
  const isPublished = announcement?.status === "已发布";
  const linkIsValid = linkType === "无跳转"
    || (linkType === "站内链接" ? isValidInternalAnnouncementLink(linkUrl) : /^https:\/\//i.test(linkUrl.trim()));
  const scheduledDate = publishAt ? new Date(publishAt) : null;
  const scheduleIsValid = publishMode === "立即发布" || Boolean(scheduledDate && scheduledDate.getTime() > Date.now());
  const offlineDate = offlineAt ? new Date(offlineAt) : null;
  const publishReference = publishMode === "定时发布" && scheduledDate ? scheduledDate.getTime() : Date.now();
  const offlineIsValid = !offlineDate || offlineDate.getTime() > publishReference;
  const canSave = Boolean(trimmedContent) && linkIsValid && offlineIsValid;
  const canPublish = canSave && scheduleIsValid;
  const previewValues: AnnouncementEditorValues = {
    content: trimmedContent,
    linkType,
    linkUrl: linkType === "无跳转" ? "" : linkUrl.trim(),
    publishAt: fromDateTimeInput(publishAt),
    offlineAt: fromDateTimeInput(offlineAt),
  };
  const publishStatus = publishMode === "定时发布" ? "待发布" : "已发布";

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal form-modal announcement-editor-modal">
        <ModalHeader title={announcement ? "编辑公告" : "新建公告"} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (canPublish) onSave(previewValues, publishStatus); }}>
          <div className="modal-form-body">
            {isPublished && (
              <ModalAlert tone="warning" title="将同步更新首页公告">
                保存后，修改内容会立即同步到门户首页。
              </ModalAlert>
            )}
            {publishMode === "定时发布" && (
              <ModalAlert>到达设定时间后，此公告将在首页展示。</ModalAlert>
            )}
            <div className="announcement-content-field">
              <FormField label="公告内容" required><textarea autoFocus maxLength={60} placeholder="请输入首页公告内容" value={content} onChange={(event) => setContent(event.target.value)} /></FormField>
              <span className="announcement-character-count">{Array.from(content).length}/60</span>
            </div>
            <div className="form-row">
              <FormField label="跳转方式" required><FormSelect options={["无跳转", "站内链接", "外部链接"]} value={linkType} onChange={(value) => { setLinkType(value as AnnouncementLinkType); if (value === "无跳转") setLinkUrl(""); }} /></FormField>
              <FormField label="发布方式" required><FormSelect options={["立即发布", "定时发布"]} value={publishMode} disabled={isPublished} onChange={(value) => setPublishMode(value as "立即发布" | "定时发布")} /></FormField>
            </div>
            {linkType !== "无跳转" && (
              <FormField label="链接地址" required>
                <div className="validated-control">
                  <input className={linkUrl && !linkIsValid ? "is-error" : ""} placeholder={linkType === "站内链接" ? "例如 recommendations.html 或 /service-status" : "请输入完整的 https:// 地址"} value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} />
                  {linkUrl && !linkIsValid && <span className="form-error-message">{linkType === "站内链接" ? "请填写门户内相对路径，不能包含外部协议" : "外部链接仅支持 https:// 安全地址"}</span>}
                </div>
              </FormField>
            )}
            <div className="form-row">
              {publishMode === "定时发布" && (
                <FormField label="定时发布时间" required>
                  <div className="validated-control">
                    <input type="datetime-local" value={publishAt} onChange={(event) => setPublishAt(event.target.value)} />
                    {publishAt && !scheduleIsValid && <span className="form-error-message">定时发布时间需晚于当前时间</span>}
                  </div>
                </FormField>
              )}
              <FormField label="自动下线时间">
                <div className="validated-control">
                  <input type="datetime-local" value={offlineAt} onChange={(event) => setOfflineAt(event.target.value)} />
                  {offlineAt && !offlineIsValid && <span className="form-error-message">下线时间需晚于发布时间</span>}
                </div>
              </FormField>
            </div>
            <div className="announcement-editor-preview">
              <div className="announcement-editor-preview-title"><span>首页效果预览</span><small>实际宽度随门户页面自适应</small></div>
              <AnnouncementStrip announcement={trimmedContent ? previewValues : undefined} emptyText="请输入公告内容" />
            </div>
          </div>
          <div className="modal-footer">
            <Button variant="default" onClick={close}>取消</Button>
            {!isPublished && <Button variant="default" disabled={!canSave} onClick={() => canSave && onSave(previewValues, "草稿")}>保存草稿</Button>}
            <Button type="submit" variant="primary" disabled={!canPublish}>{isPublished ? "保存并更新" : publishMode === "定时发布" ? (announcement?.status === "待发布" ? "保存定时" : "定时发布") : "立即发布"}</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function AnnouncementPreviewModal({ announcement, close }: { announcement: Announcement; close: () => void }) {
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal form-modal announcement-preview-modal">
        <ModalHeader title="公告预览" close={close} />
        <div className="modal-form">
          <div className="modal-form-body">
            <div className="announcement-home-preview">
              <div className="announcement-home-preview-nav"><strong>深圳国际科技信息中心</strong><span>首页</span><span>AI科研</span><span>战略咨询</span><span>未来教育</span></div>
              <AnnouncementStrip announcement={announcement} />
            </div>
            <dl className="announcement-preview-meta">
              <div><dt>当前状态</dt><dd><StatusTag value={announcement.status} tone={announcementStatusTones[announcement.status]} /></dd></div>
              <div><dt>跳转方式</dt><dd>{announcement.linkType}{announcement.linkUrl ? ` · ${announcement.linkUrl}` : ""}</dd></div>
              <div><dt>发布时间</dt><dd>{announcement.publishAt || "—"}</dd></div>
              <div><dt>下线时间</dt><dd>{announcement.offlineAt || "不自动下线"}</dd></div>
            </dl>
          </div>
          <div className="modal-footer"><Button variant="default" onClick={close}>关闭</Button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function AnnouncementManagement({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [announcements, setAnnouncements] = useState<Announcement[]>(readAnnouncementRows);
  const [contentQuery, setContentQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("全部");
  const [announcementFilters, setAnnouncementFilters] = useState({ content: "", status: "全部" });
  const [editorAnnouncement, setEditorAnnouncement] = useState<Announcement | null | undefined>(undefined);
  const [previewAnnouncementId, setPreviewAnnouncementId] = useState<string | null>(null);
  const [liveAnnouncementId, setLiveAnnouncementId] = useState<string | null>(null);
  const readLiveAnnouncement = useCallback((strip: (HTMLElement & { currentId?: string }) | null) => {
    if (strip) setLiveAnnouncementId(strip.currentId ?? null);
  }, []);
  useEffect(() => {
    writeAnnouncementRows(announcements);
  }, [announcements]);
  useEffect(() => {
    const syncFromStorage = (event: StorageEvent) => {
      if (event.key === ANNOUNCEMENT_STORAGE_KEY) setAnnouncements(readAnnouncementRows());
    };
    const refreshStatus = () => setAnnouncements(reconcileAnnouncementRows);
    const refreshWhenVisible = () => {
      if (!document.hidden) refreshStatus();
    };
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("pageshow", refreshStatus);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("pageshow", refreshStatus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);
  useEffect(() => {
    let nextChange = Infinity;
    for (const row of announcements) {
      if (row.status !== "待发布" && row.status !== "已发布") continue;
      const publishTime = row.status === "待发布" ? Date.parse(toDateTimeInput(row.publishAt)) : NaN;
      const offlineTime = Date.parse(toDateTimeInput(row.offlineAt));
      if (Number.isFinite(publishTime)) nextChange = Math.min(nextChange, publishTime);
      if (Number.isFinite(offlineTime)) nextChange = Math.min(nextChange, offlineTime);
    }
    if (!Number.isFinite(nextChange)) return;
    let timer: number;
    const refreshWhenDue = () => {
      const remaining = nextChange - Date.now();
      if (remaining <= 0) setAnnouncements(reconcileAnnouncementRows);
      else timer = window.setTimeout(refreshWhenDue, Math.min(remaining, 2_147_483_647));
    };
    refreshWhenDue();
    return () => window.clearTimeout(timer);
  }, [announcements]);
  const publishedAnnouncements = useMemo(() => announcements
    .filter((row) => row.status === "已发布" && row.content.trim())
    .sort((a, b) => b.publishAt.localeCompare(a.publishAt) || a.id.localeCompare(b.id))
    .map((row) => ({ id: row.id, content: row.content.trim(), href: announcementPreviewHref(row) })), [announcements]);
  const previewAnnouncement = announcements.find((row) => row.id === previewAnnouncementId);
  const liveAnnouncement = announcements.find((row) => row.id === liveAnnouncementId);
  const statusOrder: Record<AnnouncementStatus, number> = { 已发布: 0, 待发布: 1, 草稿: 2, 已下线: 3 };
  const filteredAnnouncements = useMemo(() => announcements
    .filter((announcement) => !announcementFilters.content.trim() || announcement.content.includes(announcementFilters.content.trim()))
    .filter((announcement) => announcementFilters.status === "全部" || announcement.status === announcementFilters.status)
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || b.updatedAt.localeCompare(a.updatedAt)), [announcements, announcementFilters]);

  const nextAnnouncementId = () => {
    const nextNumber = announcements.reduce((maximum, announcement) => {
      const value = Number(announcement.id.split("-").at(-1));
      return Number.isFinite(value) ? Math.max(maximum, value) : maximum;
    }, 0) + 1;
    const now = new Date();
    return `ANN-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${String(nextNumber).padStart(3, "0")}`;
  };

  const persistAnnouncement = (values: AnnouncementEditorValues, status: "草稿" | "待发布" | "已发布") => {
    const now = formatAnnouncementDate();
    const existing = editorAnnouncement ?? null;
    const isPublishedRevision = existing?.status === "已发布";
    const id = isPublishedRevision ? nextAnnouncementId() : existing?.id ?? nextAnnouncementId();
    const nextRecord: Announcement = {
      id,
      content: values.content,
      linkType: values.linkType,
      linkUrl: values.linkType === "无跳转" ? "" : values.linkUrl,
      publishAt: status === "已发布" ? (existing?.status === "已发布" ? existing.publishAt : now) : status === "待发布" ? values.publishAt : "",
      offlineAt: status === "草稿" ? "" : values.offlineAt,
      status,
      updatedAt: now,
    };
    setAnnouncements((list) => {
      if (isPublishedRevision) {
        const history = list.map((item) => item.id === existing.id
          ? { ...item, status: "已下线" as const, offlineAt: now, updatedAt: now }
          : item);
        return [nextRecord, ...history];
      }
      return existing ? list.map((item) => item.id === id ? nextRecord : item) : [nextRecord, ...list];
    });
    setEditorAnnouncement(undefined);
    if (status === "草稿") notify("草稿保存成功");
    else if (status === "待发布") notify("定时发布设置成功");
    else notify(existing?.status === "已发布" ? "公告更新成功，首页展示已同步" : "发布成功，首页公告已同步更新");
  };

  const publishNow = (id: string) => {
    const now = formatAnnouncementDate();
    setAnnouncements((list) => list.map((announcement) => {
      if (announcement.id === id) {
        const futureOfflineAt = announcement.offlineAt && new Date(announcement.offlineAt.replace(" ", "T")).getTime() > Date.now() ? announcement.offlineAt : "";
        return { ...announcement, status: "已发布" as const, publishAt: now, offlineAt: futureOfflineAt, updatedAt: now };
      }
      return announcement;
    }));
    notify("发布成功，首页公告已同步更新");
  };

  const updateStatus = (id: string, status: AnnouncementStatus) => {
    const now = formatAnnouncementDate();
    setAnnouncements((list) => list.map((announcement) => announcement.id === id ? {
      ...announcement,
      status,
      publishAt: status === "草稿" ? "" : announcement.publishAt,
      offlineAt: status === "已下线" ? now : status === "草稿" ? "" : announcement.offlineAt,
      updatedAt: now,
    } : announcement));
    notify(status === "草稿" ? "已取消定时发布并转为草稿" : "公告已下线");
  };

  return (
    <section className="card page-card announcement-management-page">
      <section className="announcement-live-panel" aria-labelledby="current-announcement-title">
        <div className="announcement-live-heading">
          <div><strong id="current-announcement-title">当前首页公告</strong><span>多条公告按发布时间从新到旧轮播，每条 10 秒 · 当前在线原型数据保存在本浏览器</span></div>
          {publishedAnnouncements.length ? <StatusTag value={`已发布 ${publishedAnnouncements.length} 条`} tone="success" /> : <StatusTag value="未发布" tone="neutral" />}
        </div>
        {createElement("portal-announcement-strip", {
          className: "announcement-strip-preview",
          ref: readLiveAnnouncement,
          "onannouncement-change": (event: CustomEvent<string | null>) => setLiveAnnouncementId(event.detail),
          announcements: publishedAnnouncements,
          preview: "",
          empty: publishedAnnouncements.length ? undefined : "",
          content: publishedAnnouncements.length ? undefined : "当前暂无正在展示的公告",
          "aria-label": "首页公告展示预览",
        })}
        {liveAnnouncement && (
          <div className="announcement-live-meta">
            <span>发布时间 {liveAnnouncement.publishAt || "—"}</span>
            <span>{liveAnnouncement.offlineAt ? `计划下线 ${liveAnnouncement.offlineAt}` : "不自动下线"}</span>
          </div>
        )}
      </section>
      <div className="list-toolbar announcement-list-toolbar">
        <div className="list-toolbar-actions"><Button variant="primary" onClick={() => setEditorAnnouncement(null)}>新建公告</Button></div>
        <form className="list-toolbar-filters filters announcement-filters" onSubmit={(event) => {
          event.preventDefault();
          setAnnouncementFilters({ content: contentQuery, status: statusFilter });
        }}>
          <FilterSelect label="发布状态" options={["全部", "草稿", "待发布", "已发布", "已下线"]} value={statusFilter} onChange={setStatusFilter} />
          <FilterInput label="" ariaLabel="搜索公告内容" placeholder="搜索公告内容" searchable clearable value={contentQuery} onChange={setContentQuery} onEnter={() => setAnnouncementFilters({ content: contentQuery, status: statusFilter })} />
          <Button variant="primary" type="submit">查询</Button>
          <Button variant="default" onClick={() => {
            setContentQuery("");
            setStatusFilter("全部");
            setAnnouncementFilters({ content: "", status: "全部" });
          }}>重置</Button>
        </form>
      </div>
      <DataTable
        columns={["公告内容", "跳转方式", "发布时间", "下线时间", "状态"]}
        rows={filteredAnnouncements.map((announcement) => ({
          公告ID: announcement.id,
          公告内容: announcement.content,
          跳转方式: announcement.linkType,
          发布时间: announcement.publishAt || "—",
          下线时间: announcement.offlineAt || "—",
          状态: <StatusTag value={announcement.status} tone={announcementStatusTones[announcement.status]} />,
          原始状态: announcement.status,
        }))}
        rowKey={(row) => String(row.公告ID)}
        actions={(row) => {
          const id = String(row.公告ID);
          const announcement = announcements.find((item) => item.id === id);
          const status = row.原始状态 as AnnouncementStatus;
          return (
            <ActionLinks
              actions={["预览", "编辑", status === "待发布" ? "取消定时" : status === "已发布" ? "下线" : "发布", status !== "已发布" && status !== "待发布" && "删除"]}
              onAction={(action) => {
                if (!announcement) return;
                if (action === "预览") setPreviewAnnouncementId(id);
                if (action === "编辑") setEditorAnnouncement(announcement);
                if (action === "发布") publishNow(id);
                if (action === "下线") updateStatus(id, "已下线");
                if (action === "取消定时") updateStatus(id, "草稿");
                if (action === "删除") openModal("delete", {
                  payload: {
                    title: "确认删除公告",
                    message: "确认删除这条公告？",
                    description: "此操作无法撤销，删除后公告数据将无法恢复。",
                    successMessage: "公告删除成功",
                  },
                  onConfirm: () => setAnnouncements((list) => list.filter((item) => item.id !== id)),
                });
              }}
            />
          );
        }}
      />
      {editorAnnouncement !== undefined && (
        <AnnouncementEditorModal
          announcement={editorAnnouncement}
          close={() => setEditorAnnouncement(undefined)}
          onSave={persistAnnouncement}
        />
      )}
      {previewAnnouncement && <AnnouncementPreviewModal announcement={previewAnnouncement} close={() => setPreviewAnnouncementId(null)} />}
    </section>
  );
}

type WorkflowNodeType = "start" | "process" | "cc" | "end";

type WorkflowCondition = {
  id: string;
  field: string;
  operator: "包含" | "等于";
  value: string;
};

type WorkflowNode = {
  id: string;
  type: WorkflowNodeType;
  节点名称: string;
  负责人: string[];
  节点提交条件: string;
  多位负责人规则: "所有负责人提交后进入下一节点" | "任一负责人提交后进入下一节点";
  找不到负责人处理: "自动提交当前待办" | "将待办转给指定人员进行处理";
  转交负责人: string;
  流转条件: WorkflowCondition[];
};

const workflowNodeLabels: Record<WorkflowNodeType, string> = {
  start: "流程发起节点",
  process: "流程节点",
  cc: "抄送节点",
  end: "流程结束节点",
};

function createWorkflowNodes(workflowId: string): WorkflowNode[] {
  const createNode = (type: WorkflowNodeType, suffix: string): WorkflowNode => ({
    id: `${workflowId}-${suffix}`,
    type,
    节点名称: workflowNodeLabels[type],
    负责人: [],
    节点提交条件: "",
    多位负责人规则: "所有负责人提交后进入下一节点",
    找不到负责人处理: "自动提交当前待办",
    转交负责人: "",
    流转条件: [],
  });
  return [createNode("start", "start"), createNode("process", "process"), createNode("end", "end")];
}

function WorkflowCenter({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [view, setView] = useState<"management" | "designer">("management");
  const [workflowList, setWorkflowList] = useState(initialWorkflowRows);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const [nodesByWorkflow, setNodesByWorkflow] = useState<Record<string, WorkflowNode[]>>(() => Object.fromEntries(initialWorkflowRows.map((workflow) => [workflow.id, createWorkflowNodes(workflow.id)])));
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [nodeMenuOpen, setNodeMenuOpen] = useState(false);
  const [propertyCollapsed, setPropertyCollapsed] = useState(false);
  const selectedWorkflow = workflowList.find((workflow) => workflow.id === selectedWorkflowId) ?? null;
  const currentNodes = selectedWorkflowId ? nodesByWorkflow[selectedWorkflowId] ?? [] : [];
  const selectedNode = currentNodes.find((node) => node.id === selectedNodeId) ?? currentNodes[0] ?? null;

  const openDesigner = (workflowId: string) => {
    const nodes = nodesByWorkflow[workflowId] ?? createWorkflowNodes(workflowId);
    if (!nodesByWorkflow[workflowId]) setNodesByWorkflow((current) => ({ ...current, [workflowId]: nodes }));
    setSelectedWorkflowId(workflowId);
    setSelectedNodeId(nodes[0]?.id ?? null);
    setCanvasZoom(100);
    setNodeMenuOpen(false);
    setPropertyCollapsed(false);
    setView("designer");
  };

  const updateWorkflow = (workflowId: string, patch: Partial<(typeof workflowList)[number]>) => {
    setWorkflowList((list) => list.map((workflow) => (workflow.id === workflowId ? { ...workflow, ...patch } : workflow)));
  };

  const updateWorkflowStatus = (workflowId: string, 发布状态: string) => {
    const 发布时间 = 发布状态 === "已发布"
      ? new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replaceAll("/", "-")
      : undefined;
    updateWorkflow(workflowId, { 发布状态, ...(发布时间 ? { 发布时间 } : {}) });
  };

  const getWorkflowPublishError = (workflowId: string) => {
    const workflow = workflowList.find((item) => item.id === workflowId);
    const nodes = nodesByWorkflow[workflowId] ?? [];
    if (!workflow?.流程名称.trim()) return "请先填写流程名称";
    if (!nodes.some((node) => node.type === "start") || !nodes.some((node) => node.type === "end")) return "流程必须包含发起节点和结束节点";
    const processNodes = nodes.filter((node) => node.type === "process");
    if (processNodes.length === 0) return "请至少添加一个流程节点";
    const unnamedNode = nodes.find((node) => !node.节点名称.trim());
    if (unnamedNode) return "请完善所有节点名称";
    const ownerlessNode = processNodes.find((node) => node.负责人.length === 0);
    if (ownerlessNode) return `请为“${ownerlessNode.节点名称}”配置负责人`;
    const missingTransferOwner = processNodes.find((node) => node.找不到负责人处理 === "将待办转给指定人员进行处理" && !node.转交负责人);
    if (missingTransferOwner) return `请为“${missingTransferOwner.节点名称}”选择待办转交人`;
    const incompleteCondition = processNodes.flatMap((node) => node.流转条件.map((condition) => ({ node, condition }))).find(({ condition }) => !condition.field.trim() || !condition.value.trim());
    if (incompleteCondition) return `请完善“${incompleteCondition.node.节点名称}”的流转条件`;
    return null;
  };

  const publishWorkflow = (workflowId: string, successMessage = "发布成功") => {
    const error = getWorkflowPublishError(workflowId);
    if (error) {
      notify(error, "warning");
      return;
    }
    updateWorkflowStatus(workflowId, "已发布");
    notify(successMessage);
  };

  const createWorkflowModel = () => {
    const id = `workflow-${Date.now()}`;
    const nextNumber = workflowList.reduce((maximum, item) => {
      const current = Number(item.流程ID.split("-").at(-1));
      return Number.isFinite(current) ? Math.max(maximum, current) : maximum;
    }, 0) + 1;
    const nextIndex = String(nextNumber).padStart(3, "0");
    const workflow = {
      id,
      流程ID: `FLOW-202607-${nextIndex}`,
      流程名称: "未命名流程",
      发布时间: "-",
      发布状态: "未发布",
    };
    const nodes = createWorkflowNodes(id);
    setWorkflowList((list) => [...list, workflow]);
    setNodesByWorkflow((current) => ({ ...current, [id]: nodes }));
    setSelectedWorkflowId(id);
    setSelectedNodeId(nodes[0]?.id ?? null);
    setCanvasZoom(100);
    setNodeMenuOpen(false);
    setPropertyCollapsed(false);
    setView("designer");
  };

  const updateNode = (nodeId: string, patch: Partial<WorkflowNode>) => {
    if (!selectedWorkflowId) return;
    setNodesByWorkflow((current) => ({
      ...current,
      [selectedWorkflowId]: (current[selectedWorkflowId] ?? []).map((node) => (node.id === nodeId ? { ...node, ...patch } : node)),
    }));
  };

  const addNode = (type: "process" | "cc") => {
    if (!selectedWorkflowId) return;
    const nodeId = `${selectedWorkflowId}-${type}-${Date.now()}`;
    const nextNode: WorkflowNode = {
      id: nodeId,
      type,
      节点名称: workflowNodeLabels[type],
      负责人: [],
      节点提交条件: "",
      多位负责人规则: "所有负责人提交后进入下一节点",
      找不到负责人处理: "自动提交当前待办",
      转交负责人: "",
      流转条件: [],
    };
    setNodesByWorkflow((current) => {
      const nodes = current[selectedWorkflowId] ?? [];
      const endIndex = Math.max(0, nodes.findIndex((node) => node.type === "end"));
      const next = [...nodes];
      next.splice(endIndex, 0, nextNode);
      return { ...current, [selectedWorkflowId]: next };
    });
    setSelectedNodeId(nextNode.id);
    setNodeMenuOpen(false);
    setPropertyCollapsed(false);
  };

  const updateCondition = (conditionId: string, patch: Partial<WorkflowCondition>) => {
    if (!selectedNode) return;
    updateNode(selectedNode.id, { 流转条件: selectedNode.流转条件.map((condition) => (condition.id === conditionId ? { ...condition, ...patch } : condition)) });
  };

  const addCondition = () => {
    if (!selectedNode) return;
    updateNode(selectedNode.id, { 流转条件: [...selectedNode.流转条件, { id: `${selectedNode.id}-${Date.now()}`, field: "", operator: "包含", value: "" }] });
  };

  const removeCondition = (conditionId: string) => {
    if (!selectedNode) return;
    updateNode(selectedNode.id, { 流转条件: selectedNode.流转条件.filter((condition) => condition.id !== conditionId) });
  };

  const removeNode = (nodeId: string) => {
    if (!selectedWorkflowId) return;
    const nodes = nodesByWorkflow[selectedWorkflowId] ?? [];
    const index = nodes.findIndex((node) => node.id === nodeId);
    const node = nodes[index];
    if (!node || node.type === "start" || node.type === "end") return;
    const remaining = nodes.filter((item) => item.id !== nodeId);
    setNodesByWorkflow((current) => ({ ...current, [selectedWorkflowId]: remaining }));
    setSelectedNodeId(remaining[Math.min(index, remaining.length - 1)]?.id ?? null);
    notify("节点已删除");
  };

  if (view === "management") {
    return (
      <section className="card page-card workflow-management">
        <div className="table-toolbar workflow-toolbar">
          <div><Button variant="primary" onClick={createWorkflowModel}>新建流程</Button></div>
        </div>
        <DataTable
          columns={["流程ID", "流程名称", "发布时间", "发布状态"]}
          fullTextColumns={["流程ID"]}
          rows={workflowList.map((workflow) => ({ ...workflow, 原始发布状态: workflow.发布状态, 发布状态: <StatusTag value={workflow.发布状态} /> }))}
          selectable
          rowKey={(row) => String(row.id)}
          activeRowKey={selectedWorkflowId}
          onRowClick={(row) => openDesigner(String(row.id))}
          actions={(row) => (
            <ActionLinks
              actions={["编辑", row.原始发布状态 === "已发布" ? "下架" : "发布", "删除"]}
              onAction={(action) => {
                const workflowId = String(row.id);
                if (action === "编辑") openDesigner(workflowId);
                if (action === "发布" || action === "下架") {
                  if (action === "发布") publishWorkflow(workflowId);
                  else {
                    updateWorkflowStatus(workflowId, "未发布");
                    notify("下架成功");
                  }
                }
                if (action === "删除") {
                  openModal("delete", {
                    payload: { message: `确认删除${row.流程名称}？` },
                    onConfirm: () => setWorkflowList((list) => list.filter((workflow) => workflow.id !== workflowId)),
                  });
                }
              }}
            />
          )}
        />
      </section>
    );
  }

  return (
    <section className={`process-designer workflow-designer ${propertyCollapsed ? "is-property-collapsed" : ""}`}>
      <header className="process-designer-header">
        <div className="workflow-designer-back">
          <Button variant="text" onClick={() => setView("management")}>返回</Button>
        </div>
        {selectedWorkflow && (
          <label className="workflow-name-field">
            <span>流程名称</span>
            <input aria-label="流程名称" value={selectedWorkflow.流程名称} onChange={(event) => updateWorkflow(selectedWorkflow.id, { 流程名称: event.target.value })} />
          </label>
        )}
        <div className="workflow-designer-publish">
          <Button onClick={() => notify("流程配置已保存")}>保存</Button>
          <Button variant="primary" onClick={() => {
            if (!selectedWorkflow) return;
            publishWorkflow(selectedWorkflow.id, "保存并发布成功");
          }}>保存并发布</Button>
        </div>
      </header>
      <div className="process-designer-main">
        <section className="designer-canvas" aria-label="流程设计器">
          <div className="designer-canvas-scroll">
            <div className="flow-strip" style={{ transform: `scale(${canvasZoom / 100})` }}>
              {currentNodes.map((node, index) => (
                <div className="flow-node-group" key={node.id}>
                  <button type="button" className={`workflow-canvas-node ${node.type} ${selectedNode?.id === node.id ? "active" : ""}`} onClick={() => { setSelectedNodeId(node.id); setPropertyCollapsed(false); }}>
                    <span className="workflow-node-card-head">
                      <span className={`workflow-node-card-icon ${node.type}`}>{node.type === "process" ? <CircleUserRound size={16} /> : node.type === "cc" ? <FileText size={16} /> : <i />}</span>
                      <strong>{node.节点名称}</strong>
                      <MoreHorizontal aria-hidden="true" size={16} />
                    </span>
                    <span className="workflow-node-card-meta">
                      {node.type === "start" || node.type === "end"
                        ? "系统默认，不可删除"
                        : `${node.type === "cc" ? "抄送人" : "负责人"}：${node.负责人.length ? node.负责人.join("、") : "待配置"}`}
                    </span>
                  </button>
                  {index < currentNodes.length - 1 && <i className="flow-connector" />}
                </div>
              ))}
            </div>
          </div>
          <div className="canvas-node-toolbar" onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setNodeMenuOpen(false);
          }}>
            <div className="canvas-zoom-controls" aria-label="画布比例">
              <button type="button" aria-label="缩小画布" disabled={canvasZoom <= 60} onClick={() => setCanvasZoom((value) => Math.max(60, value - 10))}><Minus size={16} /></button>
              <span aria-live="polite">{canvasZoom}%</span>
              <button type="button" aria-label="放大画布" disabled={canvasZoom >= 140} onClick={() => setCanvasZoom((value) => Math.min(140, value + 10))}><Plus size={16} /></button>
            </div>
            <span className="toolbar-divider" aria-hidden="true" />
            <div className="canvas-add-node">
              <button type="button" className="canvas-add-node-trigger" aria-haspopup="menu" aria-expanded={nodeMenuOpen} onClick={() => setNodeMenuOpen((open) => !open)}><Plus size={16} />添加节点<ChevronDown size={14} /></button>
              {nodeMenuOpen && (
                <div className="canvas-node-menu" role="menu" aria-label="选择节点类型">
                  <button type="button" role="menuitem" onClick={() => addNode("process")}><CircleUserRound size={16} /><span><b>流程节点</b><small>配置负责人及流转条件</small></span></button>
                  <button type="button" role="menuitem" onClick={() => addNode("cc")}><FileText size={16} /><span><b>抄送节点</b><small>将流程信息抄送给负责人</small></span></button>
                </div>
              )}
            </div>
          </div>
        </section>

        <aside className={`node-property ${propertyCollapsed ? "is-collapsed" : ""}`}>
          <div className="node-property-title">
            <span className="node-property-title-copy">
              <span>{propertyCollapsed ? "节点配置" : "节点配置表单"}</span>
              {!propertyCollapsed && <em>（流程控制）</em>}
            </span>
            <div className="node-property-title-actions">
              {!propertyCollapsed && selectedNode && selectedNode.type !== "start" && selectedNode.type !== "end" && (
                <button type="button" className="node-delete-button" aria-label="删除当前节点" onClick={() => openModal("delete", { payload: { message: `确认删除${selectedNode.节点名称}？` }, onConfirm: () => removeNode(selectedNode.id) })}><Trash2 size={16} /></button>
              )}
              <button type="button" aria-label={propertyCollapsed ? "展开节点配置" : "收起节点配置"} onClick={() => setPropertyCollapsed((collapsed) => !collapsed)}>{propertyCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}</button>
            </div>
          </div>
          {!propertyCollapsed && selectedNode && (
            <div className="node-property-body">
              <label className="designer-field"><span>节点名称</span><input type="text" value={selectedNode.节点名称} onChange={(event) => updateNode(selectedNode.id, { 节点名称: event.target.value })} /></label>
              {(selectedNode.type === "start" || selectedNode.type === "end") && <p className="workflow-default-node-note">系统默认节点，流程发布时必须保留，不可删除。</p>}
              {(selectedNode.type === "process" || selectedNode.type === "cc") && (
                <div className="designer-field"><span>{selectedNode.type === "cc" ? "抄送人" : "负责人"}</span><FormMultiSelect ariaLabel={selectedNode.type === "cc" ? "抄送人" : "负责人"} options={roleOptions} value={selectedNode.负责人} onChange={(负责人) => updateNode(selectedNode.id, { 负责人 })} /></div>
              )}
              {selectedNode.type === "process" && (
                <>
                  <label className="designer-field"><span>节点提交条件</span><input type="text" placeholder="例如：必须填写审核意见" value={selectedNode.节点提交条件} onChange={(event) => updateNode(selectedNode.id, { 节点提交条件: event.target.value })} /></label>
                  <div className="designer-field">
                    <span>有多位负责人时</span>
                    <div className="radio-stack">
                      {(["所有负责人提交后进入下一节点", "任一负责人提交后进入下一节点"] as const).map((rule) => (
                        <label key={rule}><input type="radio" name={`multi-user-${selectedNode.id}`} checked={selectedNode.多位负责人规则 === rule} onChange={() => updateNode(selectedNode.id, { 多位负责人规则: rule })} />{rule}</label>
                      ))}
                    </div>
                  </div>
                  <div className="designer-field">
                    <span>找不到节点负责人时</span>
                    <FormSelect ariaLabel="找不到节点负责人时" options={["自动提交当前待办", "将待办转给指定人员进行处理"]} value={selectedNode.找不到负责人处理} onChange={(找不到负责人处理) => updateNode(selectedNode.id, { 找不到负责人处理: 找不到负责人处理 as WorkflowNode["找不到负责人处理"] })} />
                  </div>
                  {selectedNode.找不到负责人处理 === "将待办转给指定人员进行处理" && (
                    <div className="designer-field"><span>待办转交人</span><FormSelect ariaLabel="待办转交人" options={roleOptions} value={selectedNode.转交负责人} placeholder="请选择" onChange={(转交负责人) => updateNode(selectedNode.id, { 转交负责人 })} /></div>
                  )}
                  <div className="condition-panel">
                    <h3>按条件流转</h3>
                    {selectedNode.流转条件.length === 0 && <p className="condition-empty">未配置条件，将按默认路径流转。</p>}
                    {selectedNode.流转条件.map((condition) => (
                      <div className="condition-row" key={condition.id}>
                        <input type="text" aria-label="流转条件字段" placeholder="字段名称" value={condition.field} onChange={(event) => updateCondition(condition.id, { field: event.target.value })} />
                        <FormSelect ariaLabel="流转条件运算符" options={["包含", "等于"]} value={condition.operator} onChange={(operator) => updateCondition(condition.id, { operator: operator as WorkflowCondition["operator"] })} />
                        <input type="text" aria-label="流转条件值" placeholder="条件值" value={condition.value} onChange={(event) => updateCondition(condition.id, { value: event.target.value })} />
                        <button type="button" className="delete-condition" onClick={() => removeCondition(condition.id)} aria-label="删除流转条件"><Trash2 size={16} /></button>
                      </div>
                    ))}
                    <button type="button" className="add-condition" onClick={addCondition}>添加流转条件</button>
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

const formComponentTypes = ["单行文本", "多行文本", "数字字段", "日期时间", "单选按钮组", "复选框组", "下拉框"] as const;
type FormComponentType = (typeof formComponentTypes)[number];

type FormComponentRules = {
  最大长度: string;
  最小值: string;
  最大值: string;
  最小日期: string;
  最大日期: string;
  可选项: string[];
  多选: boolean;
};

type FormDesignerComponent = {
  id: string;
  类型: FormComponentType;
  字段名称: string;
  规则: FormComponentRules;
};

type FormDefinition = {
  id: string;
  表单ID: string;
  表单名称: string;
  最近修改时间: string;
  组件: FormDesignerComponent[];
};

function createFormDesignerComponent(类型: FormComponentType, index: number, id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`): FormDesignerComponent {
  return {
    id,
    类型,
    字段名称: `${类型}${index}`,
    规则: {
      最大长度: 类型 === "多行文本" ? "500" : "100",
      最小值: "0",
      最大值: "100",
      最小日期: "",
      最大日期: "",
      可选项: ["选项一", "选项二"],
      多选: false,
    },
  };
}

const initialFormDefinitions: FormDefinition[] = [
  {
    id: "form-report",
    表单ID: "FORM-202607-001",
    表单名称: "报告审核表单",
    最近修改时间: "2026-07-10 14:30",
    组件: [
      createFormDesignerComponent("单行文本", 1, "form-report-title"),
      createFormDesignerComponent("下拉框", 2, "form-report-type"),
      createFormDesignerComponent("多行文本", 3, "form-report-summary"),
    ],
  },
  {
    id: "form-scholar",
    表单ID: "FORM-202607-002",
    表单名称: "认证学者审核表单",
    最近修改时间: "2026-07-09 10:15",
    组件: [
      createFormDesignerComponent("单行文本", 1, "form-scholar-name"),
      createFormDesignerComponent("日期时间", 2, "form-scholar-date"),
      createFormDesignerComponent("单选按钮组", 3, "form-scholar-radio"),
    ],
  },
];

const formComponentIcons: Record<FormComponentType, LucideIcon> = {
  单行文本: FileText,
  多行文本: FileText,
  数字字段: BarChart3,
  日期时间: CalendarDays,
  单选按钮组: CheckCircle2,
  复选框组: ClipboardCheck,
  下拉框: ChevronDown,
};

function getFormRuleSummary(component: FormDesignerComponent) {
  if (component.类型 === "单行文本" || component.类型 === "多行文本") return `最多 ${component.规则.最大长度 || "未设置"} 个字符`;
  if (component.类型 === "数字字段") return `取值范围：${component.规则.最小值 || "不限"} 至 ${component.规则.最大值 || "不限"}`;
  if (component.类型 === "日期时间") return `日期范围：${component.规则.最小日期 || "不限"} 至 ${component.规则.最大日期 || "不限"}`;
  if (component.类型 === "下拉框") return `${component.规则.可选项.length} 个选项${component.规则.多选 ? "，允许多选" : "，单选"}`;
  return `${component.规则.可选项.length} 个可选项`;
}

function getFormComponentRuleError(component: FormDesignerComponent) {
  if (!component.字段名称.trim()) return "字段名称不能为空";
  const rules = component.规则;
  if (component.类型 === "单行文本" || component.类型 === "多行文本") {
    const maximumLength = Number(rules.最大长度);
    if (!Number.isInteger(maximumLength) || maximumLength <= 0) return "最大长度必须是大于 0 的整数";
  }
  if (component.类型 === "数字字段") {
    const minimum = rules.最小值.trim() === "" ? null : Number(rules.最小值);
    const maximum = rules.最大值.trim() === "" ? null : Number(rules.最大值);
    if (minimum !== null && !Number.isFinite(minimum)) return "最小值必须是有效数字";
    if (maximum !== null && !Number.isFinite(maximum)) return "最大值必须是有效数字";
    if (minimum !== null && maximum !== null && minimum > maximum) return "最小值不能大于最大值";
  }
  if (component.类型 === "日期时间" && rules.最小日期 && rules.最大日期 && rules.最小日期 > rules.最大日期) return "最小日期不能晚于最大日期";
  if (component.类型 === "单选按钮组" || component.类型 === "复选框组" || component.类型 === "下拉框") {
    const options = rules.可选项.map((option) => option.trim()).filter(Boolean);
    if (options.length === 0) return "请至少配置一个可选项";
    if (options.length !== rules.可选项.length) return "可选项不能为空";
    if (new Set(options).size !== options.length) return "可选项不能重复";
  }
  return null;
}

function getFormValidationError(form: FormDefinition, requireComponents: boolean) {
  if (!form.表单名称.trim()) return "请先填写表单名称";
  if (requireComponents && form.组件.length === 0) return "请先添加表单组件";
  for (const component of form.组件) {
    const error = getFormComponentRuleError(component);
    if (error) return `“${component.字段名称 || component.类型}”：${error}`;
  }
  return null;
}

function FormComponentPreview({ component, interactive = false }: { component: FormDesignerComponent; interactive?: boolean }) {
  const options = component.规则.可选项.length > 0 ? component.规则.可选项 : ["选项"];
  const maximumLength = Number(component.规则.最大长度);
  return (
    <div className="form-component-preview">
      <label>{component.字段名称}</label>
      {component.类型 === "单行文本" && <input type="text" placeholder="请输入" maxLength={Number.isInteger(maximumLength) && maximumLength > 0 ? maximumLength : undefined} readOnly={!interactive} />}
      {component.类型 === "多行文本" && <textarea placeholder="请输入" maxLength={Number.isInteger(maximumLength) && maximumLength > 0 ? maximumLength : undefined} readOnly={!interactive} />}
      {component.类型 === "数字字段" && <input type="number" placeholder="请输入" min={component.规则.最小值 || undefined} max={component.规则.最大值 || undefined} readOnly={!interactive} />}
      {component.类型 === "日期时间" && <input type="date" min={component.规则.最小日期 || undefined} max={component.规则.最大日期 || undefined} readOnly={!interactive} />}
      {(component.类型 === "单选按钮组" || component.类型 === "复选框组") && (
        <div className="form-preview-options">
          {options.map((option, index) => (
            <label key={`${option}-${index}`}>
              <input
                type={component.类型 === "单选按钮组" ? "radio" : "checkbox"}
                name={`${component.id}-preview-options`}
                disabled={!interactive}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
      )}
      {component.类型 === "下拉框" && (
        <select disabled={!interactive} multiple={component.规则.多选} defaultValue={component.规则.多选 ? [] : ""}>
          <option value="" disabled>{component.规则.多选 ? "请选择，可多选" : "请选择"}</option>
          {options.map((option, index) => <option value={option} key={`${option}-${index}`}>{option}</option>)}
        </select>
      )}
      <small className="form-rule-summary">{getFormRuleSummary(component)}</small>
    </div>
  );
}

function FormOptionEditor({ options, onChange }: { options: string[]; onChange: (options: string[]) => void }) {
  return (
    <div className="form-option-editor">
      {options.map((option, index) => (
        <div className="form-option-row" key={`${index}-${option}`}>
          <input aria-label={`选项 ${index + 1}`} value={option} onChange={(event) => onChange(options.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
          <button type="button" aria-label={`删除选项 ${index + 1}`} disabled={options.length <= 1} onClick={() => onChange(options.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button>
        </div>
      ))}
      <button type="button" className="form-add-option" onClick={() => onChange([...options, `选项${options.length + 1}`])}>添加选项</button>
    </div>
  );
}

function FormRuleEditor({ component, onChange }: { component: FormDesignerComponent; onChange: (patch: Partial<FormComponentRules>) => void }) {
  const rules = component.规则;
  if (component.类型 === "单行文本" || component.类型 === "多行文本") {
    return <label className="designer-field"><span>最大长度</span><input type="number" min="1" value={rules.最大长度} onChange={(event) => onChange({ 最大长度: event.target.value })} /></label>;
  }
  if (component.类型 === "数字字段") {
    return (
      <div className="form-rule-pair">
        <label className="designer-field"><span>最小值</span><input type="number" value={rules.最小值} onChange={(event) => onChange({ 最小值: event.target.value })} /></label>
        <label className="designer-field"><span>最大值</span><input type="number" value={rules.最大值} onChange={(event) => onChange({ 最大值: event.target.value })} /></label>
      </div>
    );
  }
  if (component.类型 === "日期时间") {
    return (
      <div className="form-rule-pair">
        <label className="designer-field"><span>最小日期</span><input type="date" value={rules.最小日期} onChange={(event) => onChange({ 最小日期: event.target.value })} /></label>
        <label className="designer-field"><span>最大日期</span><input type="date" value={rules.最大日期} onChange={(event) => onChange({ 最大日期: event.target.value })} /></label>
      </div>
    );
  }
  return (
    <>
      <div className="designer-field"><span>可选项</span><FormOptionEditor options={rules.可选项} onChange={(可选项) => onChange({ 可选项 })} /></div>
      {component.类型 === "下拉框" && (
        <div className="form-switch-setting">
          <span>允许多选</span>
          <button
            type="button"
            role="switch"
            aria-label="允许多选"
            aria-checked={rules.多选}
            className={`form-switch ${rules.多选 ? "checked" : ""}`}
            onClick={() => onChange({ 多选: !rules.多选 })}
          ><span /></button>
        </div>
      )}
    </>
  );
}

function FormPrintTable({ form }: { form: FormDefinition }) {
  return (
    <div className="form-print-table-wrap">
      <table className="form-print-table">
        <caption>{form.表单名称}</caption>
        <thead><tr><th>字段</th><th>填写内容</th></tr></thead>
        <tbody>
          {form.组件.map((component) => (
            <tr key={component.id}>
              <th scope="row"><span>{component.字段名称}</span><small>{component.类型}</small></th>
              <td>{component.类型 === "单选按钮组" || component.类型 === "复选框组" || component.类型 === "下拉框" ? component.规则.可选项.map((option) => `□ ${option}`).join("    ") : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormCenter({ openModal, notify, onWorkspaceChange }: { openModal: OpenModal; notify: Notify; onWorkspaceChange: (open: boolean) => void }) {
  const [view, setView] = useState<"management" | "workspace">("management");
  const [forms, setForms] = useState<FormDefinition[]>(initialFormDefinitions);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"form" | "print" | null>(null);
  const selectedForm = forms.find((form) => form.id === selectedFormId) ?? null;
  const selectedComponent = selectedForm?.组件.find((component) => component.id === selectedComponentId) ?? selectedForm?.组件[0] ?? null;

  useEffect(() => {
    onWorkspaceChange(view === "workspace");
  }, [onWorkspaceChange, view]);

  const updateSelectedForm = (updater: (form: FormDefinition) => FormDefinition) => {
    if (!selectedFormId) return;
    setForms((list) => list.map((form) => form.id === selectedFormId ? updater(form) : form));
  };

  const openWorkspace = (formId: string, nextPreviewMode: "form" | "print" | null = null) => {
    const form = forms.find((item) => item.id === formId);
    if (!form) return;
    setSelectedFormId(formId);
    setSelectedComponentId(form?.组件[0]?.id ?? null);
    const error = nextPreviewMode ? getFormValidationError(form, true) : null;
    setPreviewMode(error ? null : nextPreviewMode);
    if (error) notify(error, "warning");
    setView("workspace");
  };

  const createForm = () => {
    const nextNumber = forms.reduce((maximum, form) => {
      const current = Number(form.表单ID.split("-").at(-1));
      return Number.isFinite(current) ? Math.max(maximum, current) : maximum;
    }, 0) + 1;
    const id = `form-${Date.now()}`;
    const nextForm: FormDefinition = {
      id,
      表单ID: `FORM-202607-${String(nextNumber).padStart(3, "0")}`,
      表单名称: "未命名表单",
      最近修改时间: "2026-07-13 14:00",
      组件: [],
    };
    setForms((list) => [...list, nextForm]);
    setSelectedFormId(id);
    setSelectedComponentId(null);
    setPreviewMode(null);
    setView("workspace");
  };

  const addComponent = (类型: FormComponentType) => {
    if (!selectedForm) return;
    const component = createFormDesignerComponent(类型, selectedForm.组件.length + 1);
    updateSelectedForm((form) => ({ ...form, 组件: [...form.组件, component] }));
    setSelectedComponentId(component.id);
    notify(`已添加${类型}`);
  };

  const updateComponent = (componentId: string, patch: Partial<FormDesignerComponent>) => {
    updateSelectedForm((form) => ({ ...form, 组件: form.组件.map((component) => component.id === componentId ? { ...component, ...patch } : component) }));
  };

  const updateComponentRules = (componentId: string, patch: Partial<FormComponentRules>) => {
    updateSelectedForm((form) => ({
      ...form,
      组件: form.组件.map((component) => component.id === componentId ? { ...component, 规则: { ...component.规则, ...patch } } : component),
    }));
  };

  const moveComponent = (componentId: string, direction: -1 | 1) => {
    updateSelectedForm((form) => {
      const index = form.组件.findIndex((component) => component.id === componentId);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= form.组件.length) return form;
      const components = [...form.组件];
      [components[index], components[targetIndex]] = [components[targetIndex], components[index]];
      return { ...form, 组件: components };
    });
  };

  const removeComponent = (componentId: string) => {
    if (!selectedForm) return;
    const remaining = selectedForm.组件.filter((component) => component.id !== componentId);
    updateSelectedForm((form) => ({ ...form, 组件: remaining }));
    setSelectedComponentId(remaining[0]?.id ?? null);
    notify("组件已删除");
  };

  const saveForm = () => {
    if (!selectedForm) return;
    const error = getFormValidationError(selectedForm, false);
    if (error) {
      notify(error, "warning");
      return;
    }
    updateSelectedForm((form) => ({ ...form, 最近修改时间: "2026-07-13 14:00" }));
    notify("表单配置已保存");
  };

  const openPreview = (mode: "form" | "print") => {
    if (!selectedForm) return;
    const error = getFormValidationError(selectedForm, true);
    if (error) {
      notify(error, "warning");
      return;
    }
    setPreviewMode(mode);
  };

  const printForm = () => {
    if (!selectedForm) return;
    const error = getFormValidationError(selectedForm, true);
    if (error) {
      notify(error, "warning");
      return;
    }
    notify("正在打开打印预览");
    window.print();
  };

  if (view === "management") {
    return (
      <section className="card page-card form-management">
        <div className="table-toolbar workflow-toolbar"><div><Button variant="primary" onClick={createForm}>新建表单</Button></div></div>
        <DataTable
          columns={["表单ID", "表单名称", "组件数量", "最近修改时间"]}
          fullTextColumns={["表单ID"]}
          rows={forms.map((form) => ({ id: form.id, 表单ID: form.表单ID, 表单名称: form.表单名称, 组件数量: form.组件.length, 最近修改时间: form.最近修改时间 }))}
          selectable
          rowKey={(row) => String(row.id)}
          onRowClick={(row) => openWorkspace(String(row.id))}
          actions={(row) => (
            <ActionLinks
              actions={["设计", "打印", "删除"]}
              onAction={(action) => {
                const formId = String(row.id);
                if (action === "设计") openWorkspace(formId);
                if (action === "打印") openWorkspace(formId, "print");
                if (action === "删除") openModal("delete", {
                  payload: { message: `确认删除${row.表单名称}？` },
                  onConfirm: () => setForms((list) => list.filter((form) => form.id !== formId)),
                });
              }}
            />
          )}
        />
      </section>
    );
  }

  if (!selectedForm) return null;

  return (
    <section className="form-workspace">
      <header className="form-workspace-header">
        <div className="form-workspace-identity">
          <Button variant="text" onClick={() => { setPreviewMode(null); setView("management"); }}>返回</Button>
          <label><span>表单名称</span><input aria-label="表单名称" value={selectedForm.表单名称} onChange={(event) => updateSelectedForm((form) => ({ ...form, 表单名称: event.target.value }))} /></label>
        </div>
        <div className="form-workspace-actions">
          <Button onClick={() => openPreview("form")}>预览</Button>
          <Button onClick={() => openPreview("print")}>打印</Button>
          <Button variant="primary" onClick={saveForm}>保存表单</Button>
        </div>
      </header>

      <div className="form-designer-layout">
          <aside className="form-component-palette">
            <div className="form-panel-title">组件库</div>
            <div className="form-component-list">
              {formComponentTypes.map((type) => {
                const Icon = formComponentIcons[type];
                return <button type="button" key={type} onClick={() => addComponent(type)}><Icon size={16} /><span>{type}</span><Plus size={14} /></button>;
              })}
            </div>
          </aside>

          <section className="form-designer-canvas" aria-label="表单设计画布">
            {selectedForm.组件.length === 0 ? (
              <div className="form-empty-state"><FileText size={34} /><b>暂无表单组件</b><span>从左侧组件库添加组件</span></div>
            ) : (
              <div className="form-canvas-fields">
                {selectedForm.组件.map((component, index) => (
                  <article className={`form-canvas-field ${selectedComponent?.id === component.id ? "active" : ""}`} key={component.id} onClick={() => setSelectedComponentId(component.id)}>
                    <GripVertical size={16} aria-hidden="true" />
                    <FormComponentPreview component={component} />
                    <div className="form-field-actions">
                      <button type="button" aria-label="上移组件" disabled={index === 0} onClick={(event) => { event.stopPropagation(); moveComponent(component.id, -1); }}><ArrowUp size={15} /></button>
                      <button type="button" aria-label="下移组件" disabled={index === selectedForm.组件.length - 1} onClick={(event) => { event.stopPropagation(); moveComponent(component.id, 1); }}><ArrowDown size={15} /></button>
                      <button type="button" aria-label="删除组件" onClick={(event) => { event.stopPropagation(); removeComponent(component.id); }}><Trash2 size={15} /></button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <aside className="form-component-property">
            <div className="form-panel-title">字段配置</div>
            {selectedComponent ? (
              <div className="form-property-body">
                <label className="designer-field"><span>字段名称</span><input value={selectedComponent.字段名称} onChange={(event) => updateComponent(selectedComponent.id, { 字段名称: event.target.value })} /></label>
                <div className="form-component-type"><span>组件类型</span><b>{selectedComponent.类型}</b></div>
                <section className="form-property-rules" aria-label="表单规则">
                  <div className="form-property-section-title">表单规则</div>
                  <FormRuleEditor component={selectedComponent} onChange={(patch) => updateComponentRules(selectedComponent.id, patch)} />
                  {getFormComponentRuleError(selectedComponent) && <p className="form-rule-error" role="alert">{getFormComponentRuleError(selectedComponent)}</p>}
                </section>
              </div>
            ) : <div className="form-panel-empty">请选择或添加组件</div>}
          </aside>
      </div>

      {selectedForm.组件.length > 0 && <section className="form-print-panel form-print-source" aria-hidden="true"><FormPrintTable form={selectedForm} /></section>}

      {previewMode && createPortal(
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setPreviewMode(null)}>
          <section className="modal form-preview-modal" role="dialog" aria-modal="true" aria-labelledby="form-preview-title">
            <header className="modal-header"><div><h2 id="form-preview-title">{previewMode === "form" ? "表单预览" : "打印预览"}</h2></div><button type="button" aria-label="关闭预览" onClick={() => setPreviewMode(null)}><X size={20} /></button></header>
            <div className="form-preview-modal-body">
              {previewMode === "form"
                ? <div className="form-preview-sheet">{selectedForm.组件.map((component) => <FormComponentPreview key={component.id} component={component} interactive />)}</div>
                : <FormPrintTable form={selectedForm} />}
            </div>
            <footer className="modal-footer"><Button onClick={() => setPreviewMode(null)}>关闭</Button>{previewMode === "print" && <Button variant="primary" onClick={printForm}>打印</Button>}</footer>
          </section>
        </div>,
        document.body,
      )}
    </section>
  );
}

function ReportAuditHistoryPage() {
  const [resultValue, setResultValue] = useState("全部");
  const [timeValue, setTimeValue] = useState("全部时间");
  const [searchValue, setSearchValue] = useState("");
  const [filters, setFilters] = useState({ result: "全部", time: "全部时间", search: "" });
  const visibleRows = useMemo(() => {
    const normalizedSearch = filters.search.trim().toLocaleLowerCase("zh-CN");
    return auditHistoryRows
      .filter((record) => filters.result === "全部" || record.处理结果 === filters.result)
      .filter((record) => filters.time === "全部时间" || record.处理时间.startsWith(filters.time))
      .filter((record) => !normalizedSearch || record.报告标题.toLocaleLowerCase("zh-CN").includes(normalizedSearch))
      .sort((a, b) => b.处理时间.localeCompare(a.处理时间));
  }, [filters]);
  const applyFilters = () => setFilters({ result: resultValue, time: timeValue, search: searchValue });
  return (
    <section className="card page-card audit-content-page audit-history-page">
      <div className="audit-history-title-row"><h2>历史审核记录</h2><span>按处理时间倒序</span></div>
      <form className="audit-history-filters" onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
        <FilterSelect label="处理结果" options={["全部", "已通过", "已驳回", "已撤回"]} value={resultValue} onChange={setResultValue} />
        <FilterSelect label="处理时间" options={["全部时间", "2026-10-10", "2026-10-08", "2026-10-03", "2026-10-01"]} value={timeValue} onChange={setTimeValue} />
        <FilterInput label="" ariaLabel="搜索报告标题" placeholder="搜索报告标题" value={searchValue} onChange={setSearchValue} onEnter={applyFilters} />
        <Button variant="primary" type="submit">查询</Button>
        <Button variant="default" onClick={() => {
          setResultValue("全部");
          setTimeValue("全部时间");
          setSearchValue("");
          setFilters({ result: "全部", time: "全部时间", search: "" });
        }}>重置</Button>
      </form>
      <DataTable
        columns={["报告标题", "入库方式", "展示栏目", "提交版本", "提交人", "提交时间", "处理结果", "处理人", "处理时间"]}
        columnWidthOverrides={{ 报告标题: 210, 入库方式: 110, 展示栏目: 110, 提交版本: 190, 提交人: 100, 提交时间: 160, 处理结果: 100, 处理人: 100, 处理时间: 160 }}
        fullTextColumns={["提交版本", "提交时间", "处理时间"]}
        paginationTotalLabel=""
        rowKey={(row) => String(row.记录ID)}
        rows={visibleRows.map((record) => ({
          记录ID: record.id,
          报告标题: record.报告标题,
          入库方式: record.入库方式,
          展示栏目: record.展示栏目,
          提交版本: record.提交版本,
          提交人: record.提交人,
          提交时间: record.提交时间,
          处理结果: <StatusTag value={record.处理结果} tone={record.处理结果 === "已通过" ? "success" : record.处理结果 === "已驳回" ? "danger" : "neutral"} />,
          处理人: record.处理人,
          处理时间: record.处理时间,
        }))}
      />
    </section>
  );
}

type CommentOutcome = "REVIEW" | "PASS" | "REJECT";
type ModerationNotification = { id: string; commentId: string; title: string; summary: string; createdAt: string; read: boolean };
type AuditComment = {
  commentId: string;
  text: string;
  authorUserId: string;
  authorName: string;
  source: string;
  title: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "RETURNED";
  version: number;
  createdAt: string;
  updatedAt: string;
  reason: string;
  review: {
    outcome: CommentOutcome;
    time: string | null;
    evidence: { field: string; quote: string; category: string; reason: string }[];
    check: string | null;
  };
  history: { actor: string; action: string; reason: string; time: string }[];
};

type CommentDecision = "APPROVE" | "REJECT" | "HIDE";
declare global {
  interface Window {
    PortalSearchRecommend: {
      getAdminComments: () => Promise<{ items: AuditComment[] }>;
      getModerationNotifications: () => ModerationNotification[];
      readModerationNotifications: (ids: string[]) => void;
      subscribe: (listener: () => void) => () => void;
      decideComment: (request: { commentId: string; version: number; decision: CommentDecision; reason: string; clientMutationId: string }) => Promise<AuditComment>;
    };
  }
}

const commentOutcomes = {
  REVIEW: { label: "需要人工复核", tone: "warning" },
  PASS: { label: "建议通过", tone: "success" },
  REJECT: { label: "AI直接驳回", tone: "danger" },
} as const;

function commentState(comment: AuditComment) {
  if (comment.status === "PENDING") return "待人工审核";
  if (comment.status === "REJECTED" && comment.history.some((event) => event.action === "取消展示" && event.time === comment.updatedAt)) return "已取消展示";
  return { APPROVED: "已通过", REJECTED: "已驳回", RETURNED: "退回修改" }[comment.status];
}

function reviewDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" }).slice(0, 16);
}

const initialCommentFilters = { status: "全部", outcome: "全部", source: "全部", query: "" };

function CommentQueue({ notify }: { notify: Notify }) {
  const [comments, setComments] = useState<AuditComment[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "failed">("loading");
  const [filters, setFilters] = useState(initialCommentFilters);
  const [draft, setDraft] = useState(initialCommentFilters);
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("commentId"));
  const [opinion, setOpinion] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = comments.find((comment) => comment.commentId === selectedId);
  const close = () => { removeQueryParameter("commentId"); setSelectedId(null); setReasonError(""); setOpinion(""); };
  useEffect(() => {
    let active = true;
    const service = window.PortalSearchRecommend;
    if (!service) { setLoadState("failed"); return; }
    const refresh = async () => {
      try {
        const { items } = await service.getAdminComments();
        if (active) { setComments(items); setLoadState("ready"); }
      } catch {
        if (active) setLoadState("failed");
      }
    };
    void refresh();
    const unsubscribe = service.subscribe(refresh);
    return () => { active = false; unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!selectedId) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [selectedId]);

  const visibleComments = comments.filter((comment) => (
    (filters.status === "全部" || filters.status === commentState(comment))
    && (filters.outcome === "全部" || filters.outcome === commentOutcomes[comment.review.outcome].label)
    && (filters.source === "全部" || filters.source === comment.source)
    && (!filters.query.trim() || [comment.text, comment.authorName, comment.title].some((text) => text?.includes(filters.query.trim())))
  ));
  function open(commentId: string) { setReasonError(""); setOpinion(""); setSelectedId(commentId); }
  const submit = (comment: AuditComment, decision: CommentDecision, reason: string) => (
    window.PortalSearchRecommend.decideComment({ commentId: comment.commentId, version: comment.version, decision, reason, clientMutationId: crypto.randomUUID() })
  );
  async function decide(decision: CommentDecision) {
    if (!selected || busy) return;
    if ((!opinion.trim()) && (decision !== "APPROVE" || selected.status !== "PENDING")) {
      setReasonError(decision === "HIDE" ? "请填写取消展示原因" : decision === "REJECT" ? "请填写驳回原因" : "请填写改判原因"); return;
    }
    setBusy(true);
    try {
      await submit(selected, decision, opinion.trim());
      close();
      notify(decision === "HIDE" ? "已取消展示" : decision === "APPROVE" ? "评论已通过，可在前台展示" : "评论已驳回");
    } catch (error) { notify(error instanceof Error ? error.message : "处理失败，请重试", "error"); }
    finally { setBusy(false); }
  }
  async function approveBatch(ids: string[], clearSelection: () => void) {
    const records = comments.filter((comment) => ids.includes(comment.commentId));
    if (busy || !records.length || records.some((comment) => comment.status !== "PENDING")) return;
    setBusy(true);
    let done = 0;
    try {
      for (const record of records) { await submit(record, "APPROVE", "人工批量审核通过"); done++; }
      notify(`已通过 ${done} 条评论`);
    } catch (error) { notify(`已通过 ${done} 条。${error instanceof Error ? error.message : "处理失败，请重试"}`, "error"); }
    finally { setBusy(false); clearSelection(); }
  }
  const tableRows = visibleComments.map((comment) => {
    const policy = commentOutcomes[comment.review.outcome];
    return {
      id: comment.commentId, status: comment.status,
      评论内容: <div className="cq-summary"><strong title={comment.text}>{comment.text}</strong><small>{comment.authorName || comment.authorUserId} · {reviewDate(comment.createdAt)}</small></div>,
      渠道: comment.source, "AI初审结果": <span className={`cq-outcome ${policy.tone}`}>{policy.label}</span>,
      审核状态: <StatusTag value={commentState(comment)} />,
    };
  });
  return (
    <div className="comment-queue">
      <form className="cq-filters" onSubmit={(event) => { event.preventDefault(); setFilters(draft); }}>
        <FilterSelect label="审核状态" options={["全部", "待人工审核", "已通过", "已驳回", "已取消展示", "退回修改"]} value={draft.status} onChange={(status) => setDraft({ ...draft, status })} />
        <FilterSelect label="AI初审结果" options={["全部", ...Object.values(commentOutcomes).map((value) => value.label)]} value={draft.outcome} onChange={(outcome) => setDraft({ ...draft, outcome })} />
        <FilterSelect label="审核渠道" options={["全部", ...new Set(comments.map((comment) => comment.source).filter(Boolean))]} value={draft.source} onChange={(source) => setDraft({ ...draft, source })} />
        <FilterInput label="" ariaLabel="搜索评论" placeholder="搜索评论、用户或关联内容" value={draft.query} onChange={(query) => setDraft({ ...draft, query })} clearable />
        <Button type="submit" variant="primary">查询</Button>
        <Button onClick={() => { setDraft(initialCommentFilters); setFilters(initialCommentFilters); }}>重置</Button>
      </form>
      <DataTable
        key={tableRows.map((row) => row.id).join("|")}
        columns={["评论内容", "渠道", "AI初审结果", "审核状态"]} columnWidthOverrides={{ 评论内容: 320, 渠道: 110, "AI初审结果": 135, 审核状态: 120 }}
        fullTextColumns={["评论内容"]} rows={tableRows} rowKey={(row) => row.id} actionWidth={78} selectable
        actions={(row) => <ActionLinks actions={[row.status === "PENDING" ? "审核" : "查看详情"]} onAction={() => open(row.id)} />}
        batchActions={(selection, clear) => <button type="button" disabled={busy || selection.some((row) => row.status !== "PENDING")} onClick={() => void approveBatch(selection.map((row) => row.id), clear)}>批量通过</button>}
        footerNote={!visibleComments.length && <p className="cq-empty">{loadState === "failed" ? "评论队列加载失败，请刷新重试" : loadState === "loading" ? "正在加载评论…" : "没有符合条件的评论"}</p>}
        paginationTotalLabel={`共计 ${visibleComments.length} 条`}
      />
      {selected && createPortal(
        <div className="modal-backdrop cq-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
          <section className="cq-drawer" role="dialog" aria-modal="true" aria-label="评论审核详情">
            <ModalHeader title="评论审核详情" close={close} />
            <div className="cq-drawer-body">
              <section className="cq-section">
                <div className="cq-section-title"><h3>评论原文</h3><StatusTag value={commentState(selected)} /></div>
                <p className="cq-quote">{selected.text}</p>
                <dl className="cq-meta">
                  <dt>提交用户</dt><dd>{selected.authorName || selected.authorUserId}</dd>
                  <dt>提交时间</dt><dd>{reviewDate(selected.createdAt)}</dd>
                  <dt>审核渠道</dt><dd>{selected.source}</dd>
                  <dt>前台展示</dt><dd>{selected.status === "APPROVED" ? "已展示" : "未展示"}</dd>
                  <dt>关联内容</dt><dd className="cq-wide">{selected.title || "—"}</dd>
                </dl>
              </section>
              <section className="cq-section">
                <div className="cq-section-title"><h3>AI初审结果</h3><span className={`cq-outcome ${commentOutcomes[selected.review.outcome].tone}`}>{commentOutcomes[selected.review.outcome].label}</span></div>
                <dl className="cq-meta">
                  <dt>处理时间</dt><dd>{reviewDate(selected.review.time)}</dd>
                </dl>
                {(selected.review.evidence || []).map((item, index) => <div className="cq-evidence" key={index}>
                  <div className="cq-evidence-title">{selected.review.outcome === "REJECT" ? "驳回依据" : selected.review.outcome === "REVIEW" ? "复核依据" : "通过依据"}</div>
                  <dl className="cq-evidence-list">
                    <dt>审核字段</dt><dd>{item.field}</dd>
                    <dt>风险类别</dt><dd>{item.category}</dd>
                    <dt>原文片段</dt><dd>“{item.quote}”</dd>
                    <dt>判断依据</dt><dd>{item.reason}</dd>
                  </dl>
                </div>)}
                {selected.review.check && <div className="cq-check"><strong>待核实事项</strong><p>{selected.review.check}</p></div>}
              </section>
              {selected.history.length > 0 && <section className="cq-section"><div className="cq-section-title"><h3>处理记录</h3></div><ol className="cq-history">{[...selected.history].sort((a, b) => b.time.localeCompare(a.time)).map((item, index) => <li key={index}><div><strong>{item.action}</strong><span>{item.actor} · {reviewDate(item.time)}</span></div>{item.reason && <p>{item.reason}</p>}</li>)}</ol></section>}
              {selected.status !== "RETURNED" && <section className="cq-section cq-opinion">
                <label htmlFor="cq-opinion">{selected.status === "PENDING" ? "审核意见" : "改判原因"}</label>
                <textarea id="cq-opinion" value={opinion} onChange={(event) => { setOpinion(event.target.value); setReasonError(""); }} placeholder={selected.status === "PENDING" ? "驳回时请填写原因" : "改变当前处理结果时，请填写原因"} aria-invalid={Boolean(reasonError)} />
                {reasonError && <small role="alert">{reasonError}</small>}
              </section>}
            </div>
            <footer className="cq-footer"><Button onClick={close}>关闭</Button>
              {selected.status === "PENDING" && <><Button disabled={busy} onClick={() => void decide("REJECT")}>驳回</Button><Button variant="primary" disabled={busy} onClick={() => void decide("APPROVE")}>通过</Button></>}
              {selected.status === "APPROVED" && <Button disabled={busy} onClick={() => void decide("HIDE")}>取消展示</Button>}
              {selected.status === "REJECTED" && <Button disabled={busy} variant="primary" onClick={() => void decide("APPROVE")}>改判通过</Button>}
            </footer>
          </section>
        </div>, document.body)}
    </div>
  );
}

function AuditContent({ historyOpen, onOpenHistory, notify }: { historyOpen: boolean; onOpenHistory: () => void; notify: Notify }) {
  const [tab, setTab] = useState<AuditContentTab>(readStoredAuditTab);
  const [scholars, setScholars] = useState(scholarRows);
  const [reports, setReports] = useState(auditReportRows);
  const [reportEntryMethod, setReportEntryMethod] = useState("全部");
  const [reportSubmitTime, setReportSubmitTime] = useState("全部");
  const [reportSearchValue, setReportSearchValue] = useState("");
  const [reportFilters, setReportFilters] = useState({ entryMethod: "全部", submitTime: "全部", search: "" });
  const [selectedScholar, setSelectedScholar] = useState<(typeof scholarRows)[number] | null>(null);
  const [selectedScholarMaterial, setSelectedScholarMaterial] = useState<(typeof scholarRows)[number]["申请资料"][number] | null>(null);
  const [selectedReport, setSelectedReport] = useState<(typeof auditReportRows)[number] | null>(null);
  const [rejectingReport, setRejectingReport] = useState<(typeof auditReportRows)[number] | null>(null);
  const [reportRejectReason, setReportRejectReason] = useState("");
  const [reportRejectSubmitted, setReportRejectSubmitted] = useState(false);
  const [, setReportAuditRecords] = useState<Array<{ reportId: string; reportTitle: string; reviewer: string; auditedAt: string; version: string; reason: string }>>([]);
  useEffect(() => {
    try {
      window.localStorage.setItem(AUDIT_TAB_STORAGE_KEY, tab);
    } catch {
      // Keep navigation usable when browser storage is unavailable.
    }
  }, [tab]);
  const visibleAuditReports = reports.filter((report) => {
    const normalizedSearch = reportFilters.search.trim().toLocaleLowerCase("zh-CN");
    return (reportFilters.entryMethod === "全部" || report.入库方式 === reportFilters.entryMethod)
      && (reportFilters.submitTime === "全部" || report.提交时间.startsWith(reportFilters.submitTime))
      && (!normalizedSearch || report.报告名称.toLocaleLowerCase("zh-CN").includes(normalizedSearch));
  });
  const closeReportReject = () => {
    setRejectingReport(null);
    setReportRejectReason("");
    setReportRejectSubmitted(false);
  };
  const saveReportReject = () => {
    if (!rejectingReport) return;
    const reason = reportRejectReason.trim();
    setReportRejectSubmitted(true);
    if (!reason) {
      notify("审核驳回失败，请填写驳回原因", "error");
      return;
    }
    setReportAuditRecords((records) => [
      ...records,
      {
        reportId: rejectingReport.id,
        reportTitle: rejectingReport.报告名称,
        reviewer: "系统管理员",
        auditedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
        version: rejectingReport.提交版本,
        reason,
      },
    ]);
    setReports((list) => list.filter((item) => item.id !== rejectingReport.id));
    notify("审核驳回成功");
    closeReportReject();
  };
  if (historyOpen) return <ReportAuditHistoryPage />;
  return (
    <section className="card page-card audit-content-page">
      <div className="subtabs gkx-tabs-primary arco-tabs-header arco-tabs-header-nav-line arco-tabs-header-nav-horizontal arco-tabs-header-size-small" role="tablist" aria-label="审核内容类型">
        <button type="button" role="tab" aria-selected={tab === "comments"} className={`arco-tabs-header-title ${tab === "comments" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("comments")}><span className="arco-tabs-header-title-text">评论审核</span></button>
        <button type="button" role="tab" aria-selected={tab === "scholars"} className={`arco-tabs-header-title ${tab === "scholars" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("scholars")}><span className="arco-tabs-header-title-text">认证学者审核</span></button>
        <button type="button" role="tab" aria-selected={tab === "reports"} className={`arco-tabs-header-title ${tab === "reports" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("reports")}><span className="arco-tabs-header-title-text">报告审核</span></button>
      </div>
      {tab === "comments" && <CommentQueue notify={notify} />}
      {tab === "scholars" && (
        <DataTable
          columns={["学者姓名", "机构", "职称", "手机号", "申请资料", "状态"]}
          rows={scholars.map((scholar) => ({
            学者姓名: scholar.学者姓名,
            机构: scholar.机构,
            职称: scholar.职称,
            手机号: scholar.手机号,
            申请资料: `${scholar.申请资料.length} 项材料`,
            状态: <StatusTag value={scholar.状态} />,
          }))}
          actions={(row) => (
            <ActionLinks
              actions={["查看资料", "审核通过", "审核驳回"]}
              disabledActions={String(scholars.find((item) => item.学者姓名 === String(row.学者姓名))?.状态) === "待审核" ? [] : ["审核通过", "审核驳回"]}
              onAction={(action) => {
                const scholar = scholars.find((item) => item.学者姓名 === String(row.学者姓名));
                if (!scholar) return;
                if (action === "查看资料") {
                  setSelectedScholar(scholar);
                  setSelectedScholarMaterial(null);
                  return;
                }
                setScholars((list) => list.map((item) => (
                  item.学者姓名 === scholar.学者姓名
                    ? { ...item, 状态: action === "审核通过" ? "审核通过" : "审核驳回" }
                    : item
                )));
              }}
            />
          )}
        />
      )}
      {tab === "reports" && (
        <div className="audit-report-list-page">
          <div className="list-toolbar is-stacked audit-report-list-toolbar">
            <div className="list-toolbar-actions audit-report-toolbar"><Button variant="primary" onClick={onOpenHistory}>查看审核记录</Button></div>
            <form
            className="list-toolbar-filters audit-report-filter-bar"
            onSubmit={(event) => {
              event.preventDefault();
              setReportFilters({ entryMethod: reportEntryMethod, submitTime: reportSubmitTime, search: reportSearchValue });
            }}
          >
            <FilterSelect label="入库方式" options={["全部", "外部调研", "平台创作"]} value={reportEntryMethod} onChange={setReportEntryMethod} />
            <FilterSelect label="提交时间" options={["全部", "2026-09-10"]} value={reportSubmitTime} onChange={setReportSubmitTime} />
            <FilterInput label="" ariaLabel="搜索报告标题" placeholder="搜索报告标题" clearable value={reportSearchValue} onChange={setReportSearchValue} onEnter={() => setReportFilters({ entryMethod: reportEntryMethod, submitTime: reportSubmitTime, search: reportSearchValue })} />
            <Button variant="primary" type="submit">查询</Button>
            <Button variant="default" onClick={() => {
              setReportEntryMethod("全部");
              setReportSubmitTime("全部");
              setReportSearchValue("");
              setReportFilters({ entryMethod: "全部", submitTime: "全部", search: "" });
            }}>重置</Button>
            </form>
          </div>
          <DataTable
            columns={["报告标题", "入库方式", "展示栏目", "提交版本", "提交人", "提交时间"]}
            columnWidthOverrides={{ 报告标题: 240, 入库方式: 140, 展示栏目: 140, 提交版本: 140, 提交人: 140, 提交时间: 216 }}
            fullTextColumns={["提交时间"]}
            pageRowCount={9}
            paginationTotalLabel={`共计 ${visibleAuditReports.length} 条`}
            paginationPageCountOverride={20}
            compactPageSizeLabel
            resetScrollKey={`${reportFilters.entryMethod}|${reportFilters.submitTime}|${reportFilters.search}|${visibleAuditReports.length}`}
            rowKey={(row) => String(row.报告ID)}
            rows={visibleAuditReports.map((report) => ({
              报告ID: report.id,
              报告标题: report.报告名称,
              入库方式: report.入库方式,
              展示栏目: report.展示栏目,
              提交版本: report.提交版本,
              提交人: report.提交人,
              提交时间: report.提交时间,
            }))}
            actions={(row) => (
              <ActionLinks
                actions={["查看", "通过", "驳回"]}
                preserveOrder
                onAction={(action) => {
                  const report = reports.find((item) => item.id === String(row.报告ID));
                  if (!report) {
                    notify("审核操作失败，记录不存在或状态已更新", "error");
                    return;
                  }
                  if (action === "查看") {
                    setSelectedReport(report);
                    return;
                  }
                  if (action === "驳回") {
                    setRejectingReport(report);
                    setReportRejectReason("2026年AI硬件产业链深度研究报告");
                    setReportRejectSubmitted(false);
                    return;
                  }
                  setReports((list) => list.filter((item) => item.id !== report.id));
                  setReportAuditRecords((records) => [
                    ...records,
                    {
                      reportId: report.id,
                      reportTitle: report.报告名称,
                      reviewer: "系统管理员",
                      auditedAt: new Date().toLocaleString("zh-CN", { hour12: false }),
                      version: report.提交版本,
                      reason: "审核通过",
                    },
                  ]);
                  notify("审核通过成功");
                }}
              />
            )}
          />
        </div>
      )}
      {rejectingReport && createPortal(
        <div className="modal-backdrop report-reject-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeReportReject()}>
          <section className="modal report-reject-modal" role="dialog" aria-modal="true" aria-labelledby="report-reject-title">
            <header className="report-reject-header">
              <h2 id="report-reject-title">驳回审核</h2>
              <button type="button" aria-label="关闭驳回审核" onClick={closeReportReject}><X aria-hidden="true" size={16} /></button>
            </header>
            <div className="report-reject-body">
              <div className="report-reject-alert" role="note">
                <span className="report-reject-info-icon" aria-hidden="true" />
                <span>提交后生成驳回记录，并保留审核人、时间、版本号和原因</span>
              </div>
              <label className="report-reject-field" htmlFor="report-reject-reason">
                <span><i aria-hidden="true">*</i>驳回原因</span>
                <textarea
                  id="report-reject-reason"
                  aria-invalid={reportRejectSubmitted && !reportRejectReason.trim() ? true : undefined}
                  aria-describedby={reportRejectSubmitted && !reportRejectReason.trim() ? "report-reject-error" : undefined}
                  value={reportRejectReason}
                  onChange={(event) => setReportRejectReason(event.target.value)}
                />
                {reportRejectSubmitted && !reportRejectReason.trim() && <small id="report-reject-error" role="alert">请输入驳回原因</small>}
              </label>
            </div>
            <footer className="report-reject-footer">
              <Button variant="default" onClick={closeReportReject}>取消</Button>
              <Button variant="primary" onClick={saveReportReject}>保存</Button>
            </footer>
          </section>
        </div>,
        document.body,
      )}
      {selectedReport && createPortal(
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSelectedReport(null)}>
          <div className="modal audit-report-detail-modal" role="dialog" aria-modal="true" aria-label="报告详情">
            <ModalHeader title="报告详情" close={() => setSelectedReport(null)} />
            <div className="modal-form">
              <div className="modal-form-body audit-report-detail">
                <dl>
                  <div><dt>报告名称</dt><dd>{selectedReport.报告名称}</dd></div>
                  <div><dt>报告类型</dt><dd>{selectedReport.报告类型}</dd></div>
                  <div className="audit-report-summary"><dt>摘要预览</dt><dd>{selectedReport.摘要预览}</dd></div>
                  <div><dt>提交人</dt><dd>{selectedReport.提交人}</dd></div>
                </dl>
                <article className="audit-report-manuscript">
                  <div className="audit-report-manuscript-heading">
                    <span>报告稿</span>
                    <h3>{selectedReport.报告名称}</h3>
                  </div>
                  {selectedReport.报告稿.map((section) => (
                    <section key={section.标题}>
                      <h4>{section.标题}</h4>
                      <p>{section.内容}</p>
                    </section>
                  ))}
                </article>
              </div>
              <div className="modal-footer"><Button onClick={() => setSelectedReport(null)}>关闭</Button></div>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {selectedScholar && createPortal(
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target !== event.currentTarget) return;
            setSelectedScholar(null);
            setSelectedScholarMaterial(null);
          }}
        >
          <div className="modal scholar-material-modal" role="dialog" aria-modal="true" aria-label="学者认证资料">
            <ModalHeader
              title="学者认证资料"
              close={() => {
                setSelectedScholar(null);
                setSelectedScholarMaterial(null);
              }}
            />
            <div className="modal-form">
              <div className="modal-form-body scholar-material-detail">
                <dl className="scholar-material-profile">
                  <div><dt>学者姓名</dt><dd>{selectedScholar.学者姓名}</dd></div>
                  <div><dt>机构</dt><dd>{selectedScholar.机构}</dd></div>
                  <div><dt>职称</dt><dd>{selectedScholar.职称}</dd></div>
                  <div><dt>手机号</dt><dd>{selectedScholar.手机号}</dd></div>
                </dl>
                <section className="scholar-material-section">
                  <div className="scholar-material-section-title">
                    <h3>申请资料</h3>
                    <span>共 {selectedScholar.申请资料.length} 项</span>
                  </div>
                  <div className="scholar-material-list" role="list">
                    {selectedScholar.申请资料.map((material) => (
                      <div className="scholar-material-item" role="listitem" key={material.材料名称}>
                        <span className="scholar-material-icon"><FileText size={18} /></span>
                        <div className="scholar-material-file">
                          <strong>{material.材料名称}</strong>
                          <span>{material.文件名称}</span>
                        </div>
                        <time>{material.上传时间}</time>
                        <button type="button" className="table-detail-link" onClick={() => setSelectedScholarMaterial(material)}>查看</button>
                      </div>
                    ))}
                  </div>
                </section>
                {selectedScholarMaterial && (
                  <section className="scholar-material-preview" aria-label="资料预览">
                    <div>
                      <span>资料预览</span>
                      <strong>{selectedScholarMaterial.材料名称}</strong>
                    </div>
                    <div className="scholar-material-preview-page">
                      <FileText size={28} />
                      <b>{selectedScholarMaterial.文件名称}</b>
                      <span>已提交的认证资料文件</span>
                    </div>
                  </section>
                )}
              </div>
              <div className="modal-footer"><Button onClick={() => { setSelectedScholar(null); setSelectedScholarMaterial(null); }}>关闭</Button></div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}

function DashboardMetric({ label, value, trend, direction, iconSrc }: { label: string; value: string; trend: string; direction: "up" | "down"; iconSrc: string }) {
  const compactTrend = trend.match(/[+-]?\d+(?:\.\d+)?%/)?.[0] ?? trend;
  return (
    <article className="dashboard-metric">
      <div className="dashboard-metric-icon"><img src={iconSrc} alt="" aria-hidden="true" /></div>
      <div className="dashboard-metric-content">
        <span className="dashboard-metric-label">{label}</span>
        <div className="dashboard-metric-value-row">
          <strong>{value}</strong>
          <small className={direction} aria-label={trend} title={trend}>{direction === "up" ? <ArrowUp size={15} /> : <ArrowDown size={15} />}{compactTrend}</small>
        </div>
      </div>
    </article>
  );
}

function EventGrowthTrend({ data }: { data: DashboardData }) {
  const [hoveredPoint, setHoveredPoint] = useState<{ index: number; label: string; x: number } | null>(null);
  const width = 680;
  const height = 240;
  const chartTop = 20;
  const chartBottom = 42;
  const chartLeft = 20;
  const chartRight = 20;
  const makePoints = (key: "eventValue" | "userValue") => {
    const values = data.trend.map((point) => point[key]);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = Math.max(1, max - min);
    return data.trend.map((point, index) => ({
      ...point,
      index,
      x: chartLeft + (index / Math.max(1, data.trend.length - 1)) * (width - chartLeft - chartRight),
      y: chartTop + ((max - point[key]) / span) * (height - chartTop - chartBottom),
    }));
  };
  const eventPoints = makePoints("eventValue");
  const userPoints = makePoints("userValue");
  return (
    <section className="dashboard-panel trend-panel">
      <div className="dashboard-panel-heading">
        <h3>事件增长趋势</h3>
        <div className="chart-legend"><span className="event">事件增长趋势</span><span className="user">活跃用户数</span></div>
      </div>
      <div className="trend-chart">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="事件增长趋势">
          {[0, 1, 2, 3].map((line) => {
            const y = chartTop + line * ((height - chartTop - chartBottom) / 3);
            return <line key={line} x1={chartLeft} x2={width - chartRight} y1={y} y2={y} className="trend-grid-line" />;
          })}
          <polyline className="trend-line event-line" points={eventPoints.map((point) => `${point.x},${point.y}`).join(" ")} />
          <polyline className="trend-line user-line" points={userPoints.map((point) => `${point.x},${point.y}`).join(" ")} />
          {eventPoints.map((point) => (
            <g key={`event-${point.label}`} className={`trend-point event-point ${hoveredPoint?.index === point.index ? "is-hovered" : ""}`}>
              <circle cx={point.x} cy={point.y} r="5" tabIndex={0} aria-label={`${point.label} 事件增长趋势 ${point.eventValue}`} onClick={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onFocus={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onBlur={() => setHoveredPoint(null)} onMouseEnter={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onMouseLeave={() => setHoveredPoint(null)}><title>{`${point.label} 事件 ${point.eventValue}`}</title></circle>
              <text x={point.x} y={height - 14} textAnchor="middle">{point.label}</text>
            </g>
          ))}
          {userPoints.map((point) => <circle key={`user-${point.label}`} className={`user-point ${hoveredPoint?.index === point.index ? "is-hovered" : ""}`} cx={point.x} cy={point.y} r="5" tabIndex={0} aria-label={`${point.label} 活跃用户数 ${point.userValue}`} onClick={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onFocus={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onBlur={() => setHoveredPoint(null)} onMouseEnter={() => setHoveredPoint({ index: point.index, label: point.label, x: point.x })} onMouseLeave={() => setHoveredPoint(null)}><title>{`${point.label} 活跃用户数 ${point.userValue}`}</title></circle>)}
          {hoveredPoint && (
            <g className="chart-hover-layer" pointerEvents="none">
              <line className="chart-hover-guide" x1={hoveredPoint.x} x2={hoveredPoint.x} y1={chartTop} y2={height - chartBottom} />
              <g transform={`translate(${Math.min(width - 172, Math.max(8, hoveredPoint.x - 80))},8)`}>
                <rect width="164" height="72" rx="4" />
                <text className="chart-hover-title" x="12" y="18">{hoveredPoint.label}</text>
                <circle className="chart-hover-marker event" cx="12" cy="38" r="3" />
                <text className="chart-hover-label" x="22" y="42">事件增长趋势</text>
                <text className="chart-hover-value" x="152" y="42" textAnchor="end">{data.trend[hoveredPoint.index].eventValue.toLocaleString()}</text>
                <circle className="chart-hover-marker user" cx="12" cy="58" r="3" />
                <text className="chart-hover-label" x="22" y="62">活跃用户数</text>
                <text className="chart-hover-value" x="152" y="62" textAnchor="end">{data.trend[hoveredPoint.index].userValue.toLocaleString()}</text>
              </g>
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}

function EventFunnel({ data }: { data: DashboardData }) {
  return (
    <section className="dashboard-panel funnel-panel">
      <h3>事件转化率</h3>
      <div className="event-funnel" aria-label="事件转化率">
        {data.funnel.map((step, index) => (
          <div className={`funnel-step step-${index + 1}`} style={{ width: `${56 + (step.rate / 100) * 44}%` }} title={`${step.label}：${step.value}，转化率 ${step.rate}%`} tabIndex={0} key={step.label}>
            <span>{step.label}</span><strong>{step.value}</strong><small>{step.rate}%</small>
          </div>
        ))}
      </div>
    </section>
  );
}

function EventRankingTable({ data }: { data: DashboardData }) {
  return (
    <section className="dashboard-ranking-section">
      <h3>事件排行</h3>
      <div className="event-ranking-table-wrap">
        <table className="event-ranking-table">
          <thead><tr><th>排名</th><th>事件ID</th><th>埋点标签</th><th>触发次数</th><th>页面停留均时</th></tr></thead>
          <tbody>{data.ranking.map((item, index) => <tr key={item.事件ID}><td><span className={`event-rank-number rank-${index + 1}`}>{index + 1}</span></td><td>{item.事件ID}</td><td>{item.埋点标签}</td><td>{item.触发次数}</td><td>{item.页面停留均时}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

function EventDashboard() {
  const [interval, setInterval] = useState<TimeInterval>("日");
  const presets: Record<TimeInterval, [string, string]> = {
    年: ["2026-01-01", "2026-12-31"],
    月: ["2026-07-01", "2026-07-31"],
    日: ["2026-07-13", "2026-07-13"],
  };
  const [dateRange, setDateRange] = useState<[string, string]>(presets.日);
  const data = eventDashboardData[interval];
  const selectInterval = (nextInterval: TimeInterval) => {
    setInterval(nextInterval);
    setDateRange(presets[nextInterval]);
  };
  return (
    <div className="event-dashboard">
      <div className="dashboard-topbar">
        <h2>埋点数据统计</h2>
        <div className="dashboard-date-toolbar">
          <span className="dashboard-date-label">日期范围</span>
          <label className="dashboard-date-input"><input aria-label="开始日期" type="date" value={dateRange[0]} onChange={(event) => setDateRange([event.target.value, dateRange[1]])} /><CalendarDays size={16} /></label>
          <i>—</i>
          <label className="dashboard-date-input"><input aria-label="结束日期" type="date" value={dateRange[1]} onChange={(event) => setDateRange([dateRange[0], event.target.value])} /><CalendarDays size={16} /></label>
          <div className="dashboard-date-shortcuts" aria-label="日期范围快捷筛选">
            {(["年", "月", "日"] as TimeInterval[]).map((item) => <button type="button" className={interval === item ? "active" : ""} aria-pressed={interval === item} onClick={() => selectInterval(item)} key={item}>{item}</button>)}
          </div>
        </div>
      </div>
      <div className="dashboard-metrics">
        <DashboardMetric label="事件总量" {...data.stats.eventTotal} iconSrc="./assets/dashboard-event-total-3d.png" />
        <DashboardMetric label="活跃用户数" {...data.stats.activeUsers} iconSrc="./assets/dashboard-active-users-3d.png" />
        <DashboardMetric label="按钮点击率" {...data.stats.clickRate} iconSrc="./assets/dashboard-click-rate-3d.png" />
        <DashboardMetric label="事件转化率" {...data.stats.pathConversion} iconSrc="./assets/dashboard-path-conversion-3d.png" />
      </div>
      <div className="dashboard-data-panels">
        <EventGrowthTrend data={data} />
        <EventFunnel data={data} />
      </div>
      <EventRankingTable data={data} />
    </div>
  );
}

function EventTracking({ openModal, initialTab }: { openModal: OpenModal; initialTab: "info" | "stats" }) {
  const [events, setEvents] = useState(trackingRows);
  const [moduleFilter, setModuleFilter] = useState("全部");
  const [eventIdFilter, setEventIdFilter] = useState("");
  const [appliedModuleFilter, setAppliedModuleFilter] = useState("全部");
  const [appliedEventIdFilter, setAppliedEventIdFilter] = useState("");

  const updateEvent = (eventId: string, patch: Partial<(typeof trackingRows)[number]>) => {
    setEvents((list) => list.map((event) => (event.事件ID === eventId ? { ...event, ...patch } : event)));
  };

  if (initialTab === "stats") return <section className="card page-card event-dashboard-page"><EventDashboard /></section>;

  const filteredEvents = events.filter((event) => (
    (appliedModuleFilter === "全部" || event.所属功能模块 === appliedModuleFilter)
    && event.事件ID.toLowerCase().includes(appliedEventIdFilter.trim().toLowerCase())
  ));

  return (
    <section className="card page-card">
      <form className="list-toolbar event-info-list-toolbar" onSubmit={(event) => {
        event.preventDefault();
        setAppliedModuleFilter(moduleFilter);
        setAppliedEventIdFilter(eventIdFilter);
      }}>
        <div className="list-toolbar-actions event-info-toolbar">
          <Button
            variant="primary"
            onClick={() => openModal("tracking", {
              mode: "create",
              onSave: (values) => setEvents((list) => [...list, {
                事件ID: values.事件ID,
                所属功能模块: values.所属功能模块,
                埋点标签: values.埋点标签,
                埋点路径: values.埋点路径,
                触发机制: values.触发机制,
                创建时间: "2026-07-13 14:30",
              }]),
            })}
          >新增埋点事件</Button>
          <Button onClick={() => openModal("tracking", { mode: "batch" })}>批量上传</Button>
        </div>
        <div className="list-toolbar-filters filters event-info-filters">
          <FilterSelect label="模块" options={["全部", "报告管理", "审核管理", "用户管理", "权限配置"]} value={moduleFilter} onChange={setModuleFilter} />
          <FilterInput label="" ariaLabel="搜索事件ID" placeholder="搜索事件ID" searchable clearable value={eventIdFilter} onChange={setEventIdFilter} onEnter={() => { setAppliedModuleFilter(moduleFilter); setAppliedEventIdFilter(eventIdFilter); }} />
          <Button variant="primary" type="submit">查询</Button>
          <Button variant="default" onClick={() => {
            setModuleFilter("全部");
            setEventIdFilter("");
            setAppliedModuleFilter("全部");
            setAppliedEventIdFilter("");
          }}>重置</Button>
        </div>
      </form>
      <DataTable
        columns={["事件ID", "所属功能模块", "埋点标签", "埋点路径", "触发机制", "创建时间"]}
        rows={filteredEvents}
        rowKey={(row) => String(row.事件ID)}
        fullTextColumns={["事件ID"]}
        actions={(row) => (
          <ActionLinks
            actions={["查看详情", "修改", "删除"]}
            onAction={(action) => {
              const eventId = String(row.事件ID);
              const event = events.find((item) => item.事件ID === eventId);
              if (!event) return;
              if (action === "修改") openModal("tracking", { mode: "edit", payload: event, onSave: (values) => updateEvent(eventId, values) });
              if (action === "查看详情") openModal("tracking", { mode: "detail", payload: event });
              if (action === "删除") openModal("delete", { payload: { message: `确认删除${eventId}？` }, onConfirm: () => setEvents((list) => list.filter((item) => item.事件ID !== eventId)) });
            }}
          />
        )}
      />
    </section>
  );
}

function filterOrganizationTree(nodes: OrganizationNode[], keyword: string): OrganizationNode[] {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();
  if (!normalizedKeyword) return nodes;
  return nodes.flatMap((node) => {
    const children = filterOrganizationTree(node.children ?? [], keyword);
    if (node.label.toLocaleLowerCase().includes(normalizedKeyword) || children.length) return [{ ...node, children }];
    return [];
  });
}

function findOrganizationNode(nodes: OrganizationNode[], nodeId: string): OrganizationNode | undefined {
  for (const node of nodes) {
    if (node.id === nodeId) return node;
    const child = findOrganizationNode(node.children ?? [], nodeId);
    if (child) return child;
  }
  return undefined;
}

function collectOrganizationLabels(node?: OrganizationNode): string[] {
  if (!node) return [];
  return [node.label, ...(node.children ?? []).flatMap((child) => collectOrganizationLabels(child))];
}

function updateOrganizationNodes(nodes: OrganizationNode[], nodeId: string, update: (node: OrganizationNode) => OrganizationNode): OrganizationNode[] {
  return nodes.map((node) => {
    if (node.id === nodeId) return update(node);
    if (!node.children?.length) return node;
    return { ...node, children: updateOrganizationNodes(node.children, nodeId, update) };
  });
}

function OrganizationTreeNodeRow({ node, level, selectedId, expandedIds, forceExpanded, activeMenuId, onSelect, onToggle, onOpenMenu, onAction }: {
  node: OrganizationNode;
  level: number;
  selectedId: string;
  expandedIds: Set<string>;
  forceExpanded: boolean;
  activeMenuId: string | null;
  onSelect: (node: OrganizationNode) => void;
  onToggle: (nodeId: string) => void;
  onOpenMenu: (nodeId: string | null) => void;
  onAction: (action: "add" | "rename" | "sync", node: OrganizationNode) => void;
}) {
  const hasChildren = Boolean(node.children?.length);
  const expanded = forceExpanded || expandedIds.has(node.id);
  return (
    <div className="organization-tree-node">
      <div className={`organization-tree-row ${selectedId === node.id ? "active" : ""}`} style={{ paddingLeft: 8 + level * 18 }} onClick={() => onSelect(node)}>
        <button type="button" className={`organization-tree-toggle ${hasChildren ? "" : "empty"}`} aria-label={expanded ? `收起${node.label}` : `展开${node.label}`} onClick={(event) => { event.stopPropagation(); if (hasChildren) onToggle(node.id); }}>
          {hasChildren && <ChevronRight size={20} strokeWidth={1.2} className={expanded ? "expanded" : ""} />}
        </button>
        <FolderOpen size={16} aria-hidden="true" />
        <span className="organization-tree-label">{node.label}</span>
        <div className="organization-tree-actions">
          <button type="button" className="organization-more-button" aria-label={`${node.label}组织操作`} aria-expanded={activeMenuId === node.id} onClick={(event) => { event.stopPropagation(); onOpenMenu(activeMenuId === node.id ? null : node.id); }}><MoreHorizontal size={16} /></button>
          {activeMenuId === node.id && (
            <div className="organization-node-menu" role="menu" onClick={(event) => event.stopPropagation()}>
              <button type="button" role="menuitem" onClick={() => onAction("add", node)}>新增子组织</button>
              <button type="button" role="menuitem" onClick={() => onAction("rename", node)}>重命名</button>
              <button type="button" role="menuitem" onClick={() => onAction("sync", node)}>组织数据管理</button>
            </div>
          )}
        </div>
      </div>
      {hasChildren && expanded && <div>{node.children?.map((child) => <OrganizationTreeNodeRow key={child.id} node={child} level={level + 1} selectedId={selectedId} expandedIds={expandedIds} forceExpanded={forceExpanded} activeMenuId={activeMenuId} onSelect={onSelect} onToggle={onToggle} onOpenMenu={onOpenMenu} onAction={onAction} />)}</div>}
    </div>
  );
}

function OrganizationEditorModal({ mode, organizationName, close, save }: { mode: "add" | "rename"; organizationName: string; close: () => void; save: (value: string) => void }) {
  const [value, setValue] = useState(mode === "rename" ? organizationName : "");
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal organization-editor-modal" role="dialog" aria-modal="true" aria-label={mode === "add" ? "新增子组织" : "重命名组织"}>
        <ModalHeader title={mode === "add" ? "新增子组织" : "重命名组织"} subtitle={mode === "add" ? `父组织：${organizationName}` : undefined} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (value.trim()) save(value.trim()); }}>
          <div className="modal-form-body"><FormField label="组织名称" required><input autoFocus value={value} placeholder="请输入组织名称" onChange={(event) => setValue(event.target.value)} /></FormField></div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!value.trim()}>确定</Button></div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

type OrganizationSyncConfig = {
  endpoint: string;
  method: "GET" | "POST";
  authType: "Bearer Token" | "API Key" | "无需认证";
  credential: string;
  scope: "全部组织" | "当前组织及下级";
  responsePath: string;
  externalIdField: string;
  nameField: string;
  parentIdField: string;
};

type OrganizationSyncConnectionState = "未测试" | "测试中" | "已通过" | "测试失败";

const defaultOrganizationSyncConfig: OrganizationSyncConfig = {
  endpoint: "",
  method: "GET",
  authType: "Bearer Token",
  credential: "",
  scope: "全部组织",
  responsePath: "data.organizations",
  externalIdField: "id",
  nameField: "name",
  parentIdField: "parentId",
};

function OrganizationSyncModal({ organizationName, close, notify }: { organizationName?: string; close: () => void; notify: Notify }) {
  const [config, setConfig] = useState<OrganizationSyncConfig>(() => ({ ...defaultOrganizationSyncConfig, scope: organizationName ? "当前组织及下级" : "全部组织" }));
  const [connectionState, setConnectionState] = useState<OrganizationSyncConnectionState>("未测试");
  const [syncing, setSyncing] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const updateConfig = (patch: Partial<OrganizationSyncConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
    setConnectionState("未测试");
  };

  const endpointError = (() => {
    if (!config.endpoint.trim()) return "请输入外部组织接口地址";
    try {
      const parsed = new URL(config.endpoint.trim());
      return parsed.protocol === "https:" ? "" : "接口地址必须使用 https:// 安全协议";
    } catch {
      return "请输入有效的 https:// 接口地址";
    }
  })();
  const credentialError = config.authType !== "无需认证" && !config.credential.trim() ? "请输入认证凭证" : "";
  const mappingError = !config.responsePath.trim() || !config.externalIdField.trim() || !config.nameField.trim() || !config.parentIdField.trim();
  const canTest = !endpointError && !credentialError && !mappingError;
  const connectionMessage = connectionState === "已通过"
    ? "接口地址、认证信息与字段映射校验通过"
    : connectionState === "测试失败"
      ? "请检查接口地址、认证凭证和字段映射"
      : connectionState === "测试中"
        ? "正在校验接口连通性与返回结构…"
        : "连接测试通过后才可开始对接";

  const testConnection = () => {
    setSubmitted(true);
    if (!canTest) {
      setConnectionState("测试失败");
      notify("请先完善外部接口配置", "warning");
      return;
    }
    setConnectionState("测试中");
    window.setTimeout(() => {
      setConnectionState("已通过");
      notify("接口连接测试通过", "success");
    }, 650);
  };

  const startSync = () => {
    setSubmitted(true);
    if (!canTest || connectionState !== "已通过") {
      notify("请先完善配置并完成连接测试", "warning");
      return;
    }
    setSyncing(true);
    window.setTimeout(() => {
      setSyncing(false);
      notify("组织数据管理完成：新增 2 个、更新 3 个、未变更 12 个", "success");
      close();
    }, 900);
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal organization-sync-modal" role="dialog" aria-modal="true" aria-label="组织数据管理">
        <ModalHeader title="组织数据管理" subtitle="配置外部组织接口，测试通过后同步最新组织架构" close={close} />
        <div className="modal-form">
          <div className="modal-form-body">
            <ModalAlert tone="info" title="同步说明">服务端按外部组织标识新增或更新，保留现有组织层级。</ModalAlert>
            <div className={`organization-sync-connection ${connectionState === "已通过" ? "success" : connectionState === "测试失败" ? "error" : connectionState === "测试中" ? "testing" : ""}`} role="status" aria-live="polite">
              <div className="organization-sync-connection-heading"><span>连接状态</span><StatusTag value={connectionState} /></div>
              <p>{connectionMessage}</p>
            </div>
            <div className="form-row organization-sync-endpoint-row">
              <FormField label="外部组织接口地址" required>
                <div className="validated-control">
                  <input className={submitted && endpointError ? "is-error" : ""} type="url" placeholder="https://org.example.com/api/v1/organizations" value={config.endpoint} onChange={(event) => updateConfig({ endpoint: event.target.value })} />
                  {submitted && endpointError && <span className="form-error-message">{endpointError}</span>}
                </div>
              </FormField>
              <FormField label="请求方式" required><FormSelect ariaLabel="请求方式" options={["GET", "POST"]} value={config.method} onChange={(value) => updateConfig({ method: value as OrganizationSyncConfig["method"] })} /></FormField>
            </div>
            <div className="form-row organization-sync-form-row">
              <FormField label="认证方式" required><FormSelect ariaLabel="认证方式" options={["Bearer Token", "API Key", "无需认证"]} value={config.authType} onChange={(value) => updateConfig({ authType: value as OrganizationSyncConfig["authType"], credential: value === "无需认证" ? "" : config.credential })} /></FormField>
              <FormField label="认证凭证" required={config.authType !== "无需认证"}>
                <div className="validated-control">
                  <input className={submitted && credentialError ? "is-error" : ""} type="password" autoComplete="new-password" disabled={config.authType === "无需认证"} placeholder={config.authType === "API Key" ? "请输入 API Key" : "请输入 Bearer Token"} value={config.credential} onChange={(event) => updateConfig({ credential: event.target.value })} />
                  {submitted && credentialError && <span className="form-error-message">{credentialError}</span>}
                </div>
              </FormField>
            </div>
            <div className="form-row organization-sync-form-row">
              <FormField label="同步范围" required><FormSelect ariaLabel="同步范围" options={["全部组织", "当前组织及下级"]} value={config.scope} onChange={(value) => updateConfig({ scope: value as OrganizationSyncConfig["scope"] })} /></FormField>
              <FormField label="返回组织数据路径" required><input className={submitted && !config.responsePath.trim() ? "is-error" : ""} placeholder="例如 data.organizations" value={config.responsePath} onChange={(event) => updateConfig({ responsePath: event.target.value })} /></FormField>
            </div>
            {config.scope === "当前组织及下级" && <p className="organization-sync-context">当前组织：{organizationName ?? "未指定"}（包含下级组织）</p>}
            <div className="organization-sync-mapping">
              <div className="organization-sync-section-title">组织字段映射</div>
              <p className="organization-sync-section-helper">服务端按映射读取外部返回数据，避免不同组织系统字段不一致导致同步失败。</p>
              <div className="organization-sync-mapping-grid">
                <FormField label="外部组织 ID 字段" required><input className={submitted && !config.externalIdField.trim() ? "is-error" : ""} placeholder="id" value={config.externalIdField} onChange={(event) => updateConfig({ externalIdField: event.target.value })} /></FormField>
                <FormField label="组织名称字段" required><input className={submitted && !config.nameField.trim() ? "is-error" : ""} placeholder="name" value={config.nameField} onChange={(event) => updateConfig({ nameField: event.target.value })} /></FormField>
                <FormField label="上级组织 ID 字段" required><input className={submitted && !config.parentIdField.trim() ? "is-error" : ""} placeholder="parentId" value={config.parentIdField} onChange={(event) => updateConfig({ parentIdField: event.target.value })} /></FormField>
              </div>
            </div>
            <p className="modal-helper-text">生产实现时，前端只提交接口配置到门户服务端，由服务端安全托管凭证、调用外部接口并创建可追踪的同步任务；当前原型用本地校验模拟连接测试结果。</p>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button disabled={syncing || connectionState === "测试中"} onClick={testConnection}>{connectionState === "测试中" ? "测试中" : "连接测试"}</Button><Button variant="primary" disabled={syncing || connectionState !== "已通过"} onClick={startSync}>{syncing ? "对接中" : "开始对接"}</Button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

type UserSyncConfig = {
  endpoint: string;
  method: "GET" | "POST";
  authType: "Bearer Token" | "API Key" | "无需认证";
  credential: string;
  scope: "全部用户" | "当前组织及下级";
  responsePath: string;
  userIdField: string;
  nameField: string;
  organizationField: string;
  mobileField: string;
  emailField: string;
  statusField: string;
};

const defaultUserSyncConfig: UserSyncConfig = {
  endpoint: "",
  method: "GET",
  authType: "Bearer Token",
  credential: "",
  scope: "全部用户",
  responsePath: "data.users",
  userIdField: "id",
  nameField: "name",
  organizationField: "organizationName",
  mobileField: "mobile",
  emailField: "email",
  statusField: "status",
};

function UserDataSyncModal({ organizationName, close, notify, onSync }: { organizationName?: string; close: () => void; notify: Notify; onSync: () => void }) {
  const [config, setConfig] = useState<UserSyncConfig>(() => ({ ...defaultUserSyncConfig, scope: organizationName ? "当前组织及下级" : "全部用户" }));
  const [connectionState, setConnectionState] = useState<OrganizationSyncConnectionState>("未测试");
  const [syncing, setSyncing] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const updateConfig = (patch: Partial<UserSyncConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
    setConnectionState("未测试");
  };
  const endpointError = (() => {
    if (!config.endpoint.trim()) return "请输入外部用户接口地址";
    try {
      const parsed = new URL(config.endpoint.trim());
      return parsed.protocol === "https:" ? "" : "接口地址必须使用 https:// 安全协议";
    } catch {
      return "请输入有效的 https:// 接口地址";
    }
  })();
  const credentialError = config.authType !== "无需认证" && !config.credential.trim() ? "请输入认证凭证" : "";
  const mappingFields = [config.responsePath, config.userIdField, config.nameField, config.organizationField, config.mobileField, config.emailField, config.statusField];
  const mappingError = mappingFields.some((value) => !value.trim());
  const canTest = !endpointError && !credentialError && !mappingError;
  const connectionMessage = connectionState === "已通过"
    ? "已读取用户数据示例，接口、认证信息及字段映射校验通过"
    : connectionState === "测试失败"
      ? "请检查接口地址、认证凭证和返回字段映射"
      : connectionState === "测试中"
        ? "正在验证接口连通性并读取用户数据示例…"
        : "请先填写接口配置，连接测试通过后才能开始对接";

  const testConnection = () => {
    setSubmitted(true);
    if (!canTest) {
      setConnectionState("测试失败");
      notify("请先完善用户接口配置", "warning");
      return;
    }
    setConnectionState("测试中");
    window.setTimeout(() => {
      setConnectionState("已通过");
      notify("用户接口连接测试通过", "success");
    }, 650);
  };
  const startSync = () => {
    setSubmitted(true);
    if (!canTest || connectionState !== "已通过") {
      notify("请先完善配置并完成连接测试", "warning");
      return;
    }
    setSyncing(true);
    window.setTimeout(() => {
      onSync();
      setSyncing(false);
      notify("用户数据对接完成：读取 7 条，新增 2 条、更新 5 条", "success");
      close();
    }, 900);
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal organization-sync-modal user-sync-modal" role="dialog" aria-modal="true" aria-label="用户数据对接">
        <ModalHeader title="用户数据对接" subtitle="填写外部用户接口，连接测试通过后导入用户数据" close={close} />
        <div className="modal-form">
          <div className="modal-form-body">
            <ModalAlert tone="info" title="对接规则">系统按外部用户 ID 新增或更新用户，接口返回的组织名称需与组织管理中的名称一致。</ModalAlert>
            <div className={`organization-sync-connection ${connectionState === "已通过" ? "success" : connectionState === "测试失败" ? "error" : connectionState === "测试中" ? "testing" : ""}`} role="status" aria-live="polite">
              <div className="organization-sync-connection-heading"><span>连接状态</span><StatusTag value={connectionState} /></div>
              <p>{connectionMessage}</p>
            </div>
            <div className="form-row organization-sync-endpoint-row">
              <FormField label="外部用户接口地址" required>
                <div className="validated-control">
                  <input aria-label="外部用户接口地址" className={submitted && endpointError ? "is-error" : ""} type="url" placeholder="https://user.example.com/api/v1/users" value={config.endpoint} onChange={(event) => updateConfig({ endpoint: event.target.value })} />
                  {submitted && endpointError && <span className="form-error-message">{endpointError}</span>}
                </div>
              </FormField>
              <FormField label="请求方式" required><FormSelect ariaLabel="请求方式" options={["GET", "POST"]} value={config.method} onChange={(value) => updateConfig({ method: value as UserSyncConfig["method"] })} /></FormField>
            </div>
            <div className="form-row organization-sync-form-row">
              <FormField label="认证方式" required><FormSelect ariaLabel="认证方式" options={["Bearer Token", "API Key", "无需认证"]} value={config.authType} onChange={(value) => updateConfig({ authType: value as UserSyncConfig["authType"], credential: value === "无需认证" ? "" : config.credential })} /></FormField>
              <FormField label="认证凭证" required={config.authType !== "无需认证"}>
                <div className="validated-control">
                  <input aria-label="认证凭证" className={submitted && credentialError ? "is-error" : ""} type="password" autoComplete="new-password" disabled={config.authType === "无需认证"} placeholder={config.authType === "API Key" ? "请输入 API Key" : "请输入 Bearer Token"} value={config.credential} onChange={(event) => updateConfig({ credential: event.target.value })} />
                  {submitted && credentialError && <span className="form-error-message">{credentialError}</span>}
                </div>
              </FormField>
            </div>
            <div className="form-row organization-sync-form-row">
              <FormField label="对接范围" required><FormSelect ariaLabel="对接范围" options={["全部用户", "当前组织及下级"]} value={config.scope} onChange={(value) => updateConfig({ scope: value as UserSyncConfig["scope"] })} /></FormField>
              <FormField label="返回用户数据路径" required><input aria-label="返回用户数据路径" className={submitted && !config.responsePath.trim() ? "is-error" : ""} placeholder="例如 data.users" value={config.responsePath} onChange={(event) => updateConfig({ responsePath: event.target.value })} /></FormField>
            </div>
            {config.scope === "当前组织及下级" && <p className="organization-sync-context">当前组织：{organizationName ?? "未指定"}（包含下级组织）</p>}
            <div className="organization-sync-mapping">
              <div className="organization-sync-section-title">用户字段映射</div>
              <p className="organization-sync-section-helper">填写外部接口返回字段，系统据此转换为门户用户数据。</p>
              <div className="organization-sync-mapping-grid">
                <FormField label="外部用户 ID 字段" required><input className={submitted && !config.userIdField.trim() ? "is-error" : ""} value={config.userIdField} onChange={(event) => updateConfig({ userIdField: event.target.value })} /></FormField>
                <FormField label="用户姓名字段" required><input className={submitted && !config.nameField.trim() ? "is-error" : ""} value={config.nameField} onChange={(event) => updateConfig({ nameField: event.target.value })} /></FormField>
                <FormField label="归属组织字段" required><input className={submitted && !config.organizationField.trim() ? "is-error" : ""} value={config.organizationField} onChange={(event) => updateConfig({ organizationField: event.target.value })} /></FormField>
                <FormField label="手机号字段" required><input className={submitted && !config.mobileField.trim() ? "is-error" : ""} value={config.mobileField} onChange={(event) => updateConfig({ mobileField: event.target.value })} /></FormField>
                <FormField label="邮箱字段" required><input className={submitted && !config.emailField.trim() ? "is-error" : ""} value={config.emailField} onChange={(event) => updateConfig({ emailField: event.target.value })} /></FormField>
                <FormField label="账号状态字段" required><input className={submitted && !config.statusField.trim() ? "is-error" : ""} value={config.statusField} onChange={(event) => updateConfig({ statusField: event.target.value })} /></FormField>
              </div>
            </div>
            <p className="modal-helper-text">生产实现时由门户服务端安全保存认证凭证、请求外部接口并记录同步日志；当前原型通过本地校验模拟接口连接和数据写入。</p>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button disabled={syncing || connectionState === "测试中"} onClick={testConnection}>{connectionState === "测试中" ? "测试中" : "连接测试"}</Button><Button variant="primary" disabled={syncing || connectionState !== "已通过"} onClick={startSync}>{syncing ? "对接中" : "开始对接"}</Button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function AccountStatusSwitch({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return <div className="account-status-control"><button type="button" role="switch" aria-checked={checked} aria-label={`${label}账号当前${checked ? "启用" : "禁用"}，点击切换`} className={`account-status-switch ${checked ? "checked" : ""}`} onClick={(event) => { event.stopPropagation(); onChange(); }}><span /></button><span className="account-status-text">{checked ? "启用" : "禁用"}</span></div>;
}

function UserManagement({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [organizations, setOrganizations] = useState(initialOrganizationTree);
  const [organizationKeyword, setOrganizationKeyword] = useState("");
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("gkx");
  const [expandedOrganizationIds, setExpandedOrganizationIds] = useState<Set<string>>(new Set(["gkx", "research-center", "operation-center"]));
  const [activeOrganizationMenu, setActiveOrganizationMenu] = useState<string | null>(null);
  const [organizationEditor, setOrganizationEditor] = useState<{ mode: "add" | "rename"; node: OrganizationNode } | null>(null);
  const [organizationSyncOpen, setOrganizationSyncOpen] = useState(false);
  const [organizationSyncTarget, setOrganizationSyncTarget] = useState<string | undefined>();
  const [userSyncOpen, setUserSyncOpen] = useState(false);
  const [users, setUsers] = useState(userRows);
  const [nameFilter, setNameFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("全部");
  const [userFilters, setUserFilters] = useState({ name: "", status: "全部" });
  const [userRoleMap, setUserRoleMap] = useState<Record<string, string[]>>({ U20260001: ["普通用户"], U20260002: ["机构用户", "政府用户"] });
  const [transferUser, setTransferUser] = useState<(typeof userRows)[number] | null>(null);

  const visibleOrganizations = useMemo(() => filterOrganizationTree(organizations, organizationKeyword), [organizations, organizationKeyword]);
  const selectedOrganization = useMemo(() => findOrganizationNode(organizations, selectedOrganizationId), [organizations, selectedOrganizationId]);
  const selectedOrganizationLabels = useMemo(() => collectOrganizationLabels(selectedOrganization), [selectedOrganization]);
  const filteredUsers = useMemo(() => users.filter((user) => {
    const matchesOrganization = !selectedOrganizationLabels.length || selectedOrganizationLabels.includes(user.所属组织名称);
    const matchesName = !userFilters.name || user.用户姓名.includes(userFilters.name.trim());
    const matchesStatus = userFilters.status === "全部" || user.账号状态 === userFilters.status;
    return matchesOrganization && matchesName && matchesStatus;
  }), [users, selectedOrganizationLabels, userFilters]);

  const updateUser = (userId: string, patch: Partial<(typeof userRows)[number]>) => setUsers((list) => list.map((user) => user.用户ID === userId ? { ...user, ...patch } : user));
  const toggleOrganization = (nodeId: string) => setExpandedOrganizationIds((current) => {
    const next = new Set(current);
    if (next.has(nodeId)) next.delete(nodeId); else next.add(nodeId);
    return next;
  });
  const handleOrganizationAction = (action: "add" | "rename" | "sync", node: OrganizationNode) => {
    setActiveOrganizationMenu(null);
    if (action === "sync") {
      setOrganizationSyncTarget(node.label);
      setOrganizationSyncOpen(true);
      return;
    }
    setOrganizationEditor({ mode: action, node });
  };
  const saveOrganization = (value: string) => {
    if (!organizationEditor) return;
    if (organizationEditor.mode === "rename") {
      setOrganizations((nodes) => updateOrganizationNodes(nodes, organizationEditor.node.id, (node) => ({ ...node, label: value })));
      notify("组织名称修改成功");
    } else {
      const newNode: OrganizationNode = { id: `org-${Date.now()}`, label: value };
      setOrganizations((nodes) => updateOrganizationNodes(nodes, organizationEditor.node.id, (node) => ({ ...node, children: [...(node.children ?? []), newNode] })));
      setExpandedOrganizationIds((current) => new Set([...current, organizationEditor.node.id]));
      notify("子组织新增成功");
    }
    setOrganizationEditor(null);
  };

  return (
    <section className="card page-card user-organization-page" onClick={() => setActiveOrganizationMenu(null)}>
      <div className="user-organization-layout">
        <aside className="organization-tree-panel">
          <div className="organization-tree-heading"><div><h2>组织管理（组织列表查看）</h2></div></div>
          <label className="filter-search-control organization-tree-search"><input aria-label="组织检索" placeholder="组织检索" value={organizationKeyword} onChange={(event) => setOrganizationKeyword(event.target.value)} /></label>
          <div className="organization-tree-list" role="tree">
            {visibleOrganizations.length ? visibleOrganizations.map((node) => <OrganizationTreeNodeRow key={node.id} node={node} level={0} selectedId={selectedOrganizationId} expandedIds={expandedOrganizationIds} forceExpanded={Boolean(organizationKeyword.trim())} activeMenuId={activeOrganizationMenu} onSelect={(selectedNode) => { setSelectedOrganizationId(selectedNode.id); setActiveOrganizationMenu(null); }} onToggle={toggleOrganization} onOpenMenu={setActiveOrganizationMenu} onAction={handleOrganizationAction} />) : <div className="organization-tree-empty">未找到相关组织</div>}
          </div>
        </aside>
        <section className="user-list-panel">
          <div className="organization-sync-toolbar"><Button onClick={() => { setOrganizationSyncTarget(selectedOrganization?.label); setOrganizationSyncOpen(true); }}>组织数据管理</Button></div>
          <div className="user-list-context"><h2>用户管理</h2><span>用户列表展示</span></div>
          <form className="list-toolbar is-stacked user-management-toolbar" onSubmit={(event) => {
            event.preventDefault();
            setUserFilters({ name: nameFilter, status: statusFilter });
          }}>
            <div className="list-toolbar-actions">
            <Button variant="primary" onClick={() => openModal("user", { mode: "create", onSave: (values) => {
              setUsers((list) => [...list, { 用户ID: `U2026${String(list.length + 1).padStart(4, "0")}`, 用户姓名: values.姓名, 所属组织名称: values.所属组织, 手机号: values.手机号, 邮箱: values.邮箱, 创建时间: "2026-07-14", 账号状态: "启用" }]);
              notify("用户注册成功");
            } })}>用户注册</Button>
            <Button onClick={() => setUserSyncOpen(true)}>用户数据对接</Button>
            </div>
            <div className="list-toolbar-filters filters user-management-filters">
              <FilterSelect label="账号状态" options={["全部", "启用", "禁用"]} value={statusFilter} onChange={setStatusFilter} />
              <FilterInput label="" ariaLabel="搜索用户姓名" placeholder="搜索用户姓名" searchable clearable value={nameFilter} onChange={setNameFilter} onEnter={() => setUserFilters({ name: nameFilter, status: statusFilter })} />
              <Button variant="primary" type="submit">查询</Button>
              <Button variant="default" onClick={() => {
                setNameFilter("");
                setStatusFilter("全部");
                setUserFilters({ name: "", status: "全部" });
              }}>重置</Button>
            </div>
          </form>
          <DataTable
            columns={["用户ID", "姓名", "归属组织名称", "手机号", "邮箱", "创建时间", "账号状态"]}
            rows={filteredUsers.map((user) => ({ ...user, 姓名: user.用户姓名, 归属组织名称: user.所属组织名称, 原始账号状态: user.账号状态, 账号状态: <AccountStatusSwitch checked={user.账号状态 === "启用"} label={user.用户姓名} onChange={() => { updateUser(user.用户ID, { 账号状态: user.账号状态 === "启用" ? "禁用" : "启用" }); notify(`账号已${user.账号状态 === "启用" ? "禁用" : "启用"}`); }} /> }))}
            rowKey={(row) => String(row.用户ID)}
            fullTextColumns={["用户ID", "手机号", "邮箱"]}
            actionWidth={220}
            actions={(row) => <div className="inline-actions user-row-actions"><button type="button" onClick={() => { const user = users.find((item) => item.用户ID === row.用户ID); if (user) openModal("user", { mode: "detail", payload: user }); }}>查看详情</button><button type="button" className="primary-action" onClick={() => setTransferUser(users.find((item) => item.用户ID === row.用户ID) ?? null)}>分配角色</button><button type="button" className="danger-action" onClick={() => { const user = users.find((item) => item.用户ID === row.用户ID); if (!user) return; openModal("delete", { payload: { title: "确认注销", message: `确定要注销用户“${user.用户姓名}”吗？`, description: "此操作无法撤销，注销后该用户将无法登录系统。", confirmLabel: "确认注销", successMessage: "用户注销成功" }, onConfirm: () => setUsers((list) => list.filter((item) => item.用户ID !== user.用户ID)) }); }}>注销用户</button></div>}
          />
        </section>
      </div>
      {organizationEditor && <OrganizationEditorModal mode={organizationEditor.mode} organizationName={organizationEditor.node.label} close={() => setOrganizationEditor(null)} save={saveOrganization} />}
      {organizationSyncOpen && <OrganizationSyncModal organizationName={organizationSyncTarget} close={() => { setOrganizationSyncOpen(false); setOrganizationSyncTarget(undefined); }} notify={notify} />}
      {userSyncOpen && <UserDataSyncModal organizationName={selectedOrganization?.label} close={() => setUserSyncOpen(false)} notify={notify} onSync={() => {
        setUsers((list) => {
          const syncedUsers = [
            { 用户ID: "EXT-1006", 用户姓名: "赵清扬", 所属组织名称: "人工智能研究部", 手机号: "13800000006", 邮箱: "zhaoqingyang@gkx.cn", 创建时间: "2026-08-26", 账号状态: "启用" },
            { 用户ID: "EXT-1007", 用户姓名: "林嘉禾", 所属组织名称: "门户运营部", 手机号: "13800000007", 邮箱: "linjiahe@gkx.cn", 创建时间: "2026-08-26", 账号状态: "启用" },
          ];
          const syncedIds = new Set(syncedUsers.map((user) => user.用户ID));
          return [...list.filter((user) => !syncedIds.has(user.用户ID)), ...syncedUsers];
        });
      }} />}
      {transferUser && <RoleTransferModal user={transferUser} roles={userRoleMap[transferUser.用户ID] ?? []} close={() => setTransferUser(null)} save={(roles) => { setUserRoleMap((current) => ({ ...current, [transferUser.用户ID]: roles })); setTransferUser(null); notify("角色分配成功"); }} />}
    </section>
  );
}

function RoleManagement({ openModal, onPermissionConfig }: { openModal: OpenModal; onPermissionConfig: () => void }) {
  const [roles, setRoles] = useState(roleRows);
  const [roleIdFilter, setRoleIdFilter] = useState("");
  const [roleNameFilter, setRoleNameFilter] = useState("");
  const [roleStatusFilter, setRoleStatusFilter] = useState("全部");
  const [roleFilters, setRoleFilters] = useState({ id: "", name: "", status: "全部" });

  const updateRole = (roleId: string, patch: Partial<(typeof roleRows)[number]>) => {
    setRoles((list) => list.map((role) => (role.角色ID === roleId ? { ...role, ...patch } : role)));
  };
  const filteredRoles = roles.filter((role) => (
    (!roleFilters.id.trim() || role.角色ID.toLowerCase().includes(roleFilters.id.trim().toLowerCase()))
    && (!roleFilters.name.trim() || role.角色名称.includes(roleFilters.name.trim()))
    && (roleFilters.status === "全部" || role.状态 === roleFilters.status)
  ));

  return (
    <section className="card page-card">
      <div className="workflow-management-label">角色检索 · 角色列表展示</div>
      <form className="list-toolbar is-stacked role-management-toolbar" onSubmit={(event) => {
        event.preventDefault();
        setRoleFilters({ id: roleIdFilter, name: roleNameFilter, status: roleStatusFilter });
      }}>
        <div className="list-toolbar-actions">
          <Button
            variant="primary"
            onClick={() => openModal("role", {
              mode: "create",
              onSave: (values) => setRoles((list) => [
                ...list,
                {
                  角色ID: `R${String(list.length + 1).padStart(3, "0")}`,
                  角色名称: values.角色名称,
                  角色描述: values.角色描述,
                  状态: values.状态,
                  创建人: "系统管理员",
                  创建时间: "2026-07-13",
                  最近修改人: "系统管理员",
                  最近修改时间: "2026-07-13",
                },
              ]),
            })}
          >创建</Button>
        </div>
        <div className="list-toolbar-filters filters role-management-filters">
          <FilterSelect label="状态" options={["全部", "启用", "禁用", "废弃"]} value={roleStatusFilter} onChange={setRoleStatusFilter} />
          <FilterInput label="" ariaLabel="搜索角色ID" placeholder="搜索角色ID" searchable value={roleIdFilter} onChange={setRoleIdFilter} onEnter={() => setRoleFilters({ id: roleIdFilter, name: roleNameFilter, status: roleStatusFilter })} />
          <FilterInput label="" ariaLabel="搜索角色名称" placeholder="搜索角色名称" searchable value={roleNameFilter} onChange={setRoleNameFilter} onEnter={() => setRoleFilters({ id: roleIdFilter, name: roleNameFilter, status: roleStatusFilter })} />
          <Button variant="primary" type="submit">查询</Button>
          <Button variant="default" onClick={() => {
            setRoleIdFilter("");
            setRoleNameFilter("");
            setRoleStatusFilter("全部");
            setRoleFilters({ id: "", name: "", status: "全部" });
          }}>重置</Button>
        </div>
      </form>
      <DataTable
        columns={["角色ID", "角色名称", "角色描述", "状态", "创建人", "创建时间", "最近修改人", "最近修改时间"]}
        rows={filteredRoles.map((row) => ({ ...row, 原始状态: row.状态, 状态: <StatusTag value={row.状态} /> }))}
        actions={(row) => (
          <ActionLinks
            actions={["编辑", row.原始状态 === "废弃" && "删除", "权限配置"]}
            onAction={(action) => {
              const roleId = String(row.角色ID);
              const role = roles.find((item) => item.角色ID === roleId);
              if (!role) return;
              if (action === "编辑") openModal("role", { mode: "edit", payload: role, onSave: (values) => updateRole(roleId, values) });
              if (action === "删除") {
                openModal("delete", {
                  payload: { message: `确认删除${role.角色名称}？` },
                  onConfirm: () => setRoles((list) => list.filter((item) => item.角色ID !== roleId)),
                });
              }
              if (action === "权限配置") onPermissionConfig();
            }}
          />
        )}
      />
    </section>
  );
}

function findPageMenuNode(nodes: PageMenuNode[], nodeId: string): PageMenuNode | undefined {
  for (const node of nodes) {
    if (node.id === nodeId) return node;
    const child = findPageMenuNode(node.children ?? [], nodeId);
    if (child) return child;
  }
  return undefined;
}

function findPageMenuPath(nodes: PageMenuNode[], nodeId: string, path: PageMenuNode[] = []): PageMenuNode[] | null {
  for (const node of nodes) {
    const nextPath = [...path, node];
    if (node.id === nodeId) return nextPath;
    const childPath = findPageMenuPath(node.children ?? [], nodeId, nextPath);
    if (childPath) return childPath;
  }
  return null;
}

function findPageParentId(nodes: PageMenuNode[], nodeId: string, parentId = ""): string {
  for (const node of nodes) {
    if (node.id === nodeId) return parentId;
    const childParent = findPageParentId(node.children ?? [], nodeId, node.id);
    if (childParent) return childParent;
  }
  return "";
}

function updatePageMenuNodes(nodes: PageMenuNode[], nodeId: string, update: (node: PageMenuNode) => PageMenuNode): PageMenuNode[] {
  return nodes.map((node) => node.id === nodeId ? update(node) : { ...node, children: node.children ? updatePageMenuNodes(node.children, nodeId, update) : undefined });
}

function removePageMenuNode(nodes: PageMenuNode[], nodeId: string): PageMenuNode[] {
  return nodes.filter((node) => node.id !== nodeId).map((node) => ({ ...node, children: node.children ? removePageMenuNode(node.children, nodeId) : undefined }));
}

function addPageMenuNode(nodes: PageMenuNode[], parentId: string, node: PageMenuNode): PageMenuNode[] {
  if (!parentId) return [...nodes, node];
  return updatePageMenuNodes(nodes, parentId, (parent) => ({ ...parent, children: [...(parent.children ?? []), node] }));
}

type VisiblePageMenuRow = { node: PageMenuNode; depth: number; parentId: string; parentTitle: string };

function getVisiblePageMenuRows(nodes: PageMenuNode[], expandedIds: Set<string>, depth = 1, parentId = "", parentTitle = "-"): VisiblePageMenuRow[] {
  return nodes.flatMap((node) => [
    { node, depth, parentId, parentTitle },
    ...(node.children?.length && expandedIds.has(node.id) ? getVisiblePageMenuRows(node.children, expandedIds, depth + 1, node.id, node.title) : []),
  ]);
}

function PageParentCascader({ nodes, value, disabled, excludedId, onChange }: { nodes: PageMenuNode[]; value: string; disabled: boolean; excludedId?: string; onChange: (value: string) => void }) {
  const availableRoots = nodes.filter((node) => node.id !== excludedId);
  const initialPath = value ? findPageMenuPath(availableRoots, value) : null;
  const [levelOneId, setLevelOneId] = useState(initialPath?.[0]?.id ?? "");
  const [levelTwoId, setLevelTwoId] = useState(initialPath?.[1]?.id ?? "");
  const levelOne = availableRoots.find((node) => node.id === levelOneId);
  const levelTwoOptions = (levelOne?.children ?? []).filter((node) => node.id !== excludedId);
  return (
    <div className="page-parent-cascader" aria-label="父页面级联选择器">
      <select aria-label="一级页面" value={levelOneId} disabled={disabled} onChange={(event) => {
        const nextId = event.target.value;
        setLevelOneId(nextId);
        setLevelTwoId("");
        onChange(nextId);
      }}>
        <option value="">无（新建页面）</option>
        {availableRoots.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
      </select>
      <select aria-label="二级页面" value={levelTwoId} disabled={disabled || !levelOneId} onChange={(event) => {
        const nextId = event.target.value;
        setLevelTwoId(nextId);
        onChange(nextId || levelOneId);
      }}>
        <option value="">{levelOneId ? "当前一级页面" : "请先选择一级页面"}</option>
        {levelTwoOptions.map((node) => <option key={node.id} value={node.id}>{node.title}</option>)}
      </select>
    </div>
  );
}

type PageEditorState = { mode: "create-root" | "create-child" | "edit"; nodeId?: string; parentId?: string };

function PageEditorModal({ state, nodes, close, save }: { state: PageEditorState; nodes: PageMenuNode[]; close: () => void; save: (values: { title: string; url: string; parentId: string; enabled: "启用" | "禁用" }) => void }) {
  const node = state.nodeId ? findPageMenuNode(nodes, state.nodeId) : undefined;
  const initialParentId = state.parentId ?? (node ? findPageParentId(nodes, node.id) : "");
  const [title, setTitle] = useState(node?.title ?? "");
  const [url, setUrl] = useState(node?.url ?? "");
  const [parentId, setParentId] = useState(initialParentId);
  const [enabled, setEnabled] = useState<"启用" | "禁用">(node?.enabled ?? "启用");
  const [submitted, setSubmitted] = useState(false);
  const parentLocked = state.mode === "create-root" || Boolean(node?.children?.length);
  const canSubmit = Boolean(title.trim() && url.trim());
  const modalTitle = state.mode === "edit" ? "修改页面" : "新建页面";
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal page-editor-modal" role="dialog" aria-modal="true" aria-label={modalTitle}>
        <ModalHeader title={modalTitle} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); if (canSubmit) save({ title: title.trim(), url: url.trim(), parentId, enabled }); }} noValidate>
          <div className="modal-form-body">
            <FormField label="标题" required><div className="validated-control"><input className={submitted && !title.trim() ? "is-error" : ""} value={title} placeholder="请输入页面标题" onChange={(event) => setTitle(event.target.value)} />{submitted && !title.trim() && <span className="form-error-message">请输入页面标题</span>}</div></FormField>
            <FormField label="地址(URL)" required><div className="validated-control"><input className={submitted && !url.trim() ? "is-error" : ""} value={url} placeholder="请输入路由地址" onChange={(event) => setUrl(event.target.value)} />{submitted && !url.trim() && <span className="form-error-message">请输入路由地址</span>}</div></FormField>
            <FormField label="父页面" required={state.mode === "create-child"}><PageParentCascader nodes={nodes} value={parentId} disabled={parentLocked} excludedId={node?.id} onChange={setParentId} /></FormField>
            <FormField label="启用属性" required><FormSelect ariaLabel="启用属性" options={["启用", "禁用"]} value={enabled} onChange={(value) => setEnabled(value as "启用" | "禁用")} /></FormField>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary">保存</Button></div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function PageManagement({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [pages, setPages] = useState(initialPageMenuTree);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set(["system-menu", "audit-menu", "permission-menu"]));
  const [editor, setEditor] = useState<PageEditorState | null>(null);
  const [scrollState, setScrollState] = useState({ hasOverflow: false, showLeftShadow: false, showRightShadow: false });
  const [tooltip, setTooltip] = useState<{ content: string; left: number; top: number } | null>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const visibleRows = useMemo(() => getVisiblePageMenuRows(pages, expandedIds), [pages, expandedIds]);
  const pageActionColumnWidth = getActionColumnWidth([{ items: getOrderedActions(["新建页面", "修改页面", "删除页面"]) }]);

  const updateScrollState = useCallback(() => {
    const tableWrap = tableWrapRef.current;
    if (!tableWrap) return;
    const maxScrollLeft = Math.max(0, tableWrap.scrollWidth - tableWrap.clientWidth);
    const hasOverflow = maxScrollLeft > 1;
    setScrollState({
      hasOverflow,
      showLeftShadow: hasOverflow && tableWrap.scrollLeft > 1,
      showRightShadow: hasOverflow && tableWrap.scrollLeft < maxScrollLeft - 1,
    });
  }, []);

  useEffect(() => {
    const tableWrap = tableWrapRef.current;
    if (!tableWrap) return undefined;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(tableWrap);
    window.addEventListener("resize", updateScrollState);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState, visibleRows.length]);

  const showTooltip = (content: string, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - 368);
    setTooltip({ content, left: Math.min(Math.max(8, rect.left), maxLeft), top: rect.bottom + 8 });
  };

  const toggleExpanded = (nodeId: string) => setExpandedIds((current) => {
    const next = new Set(current);
    if (next.has(nodeId)) next.delete(nodeId); else next.add(nodeId);
    return next;
  });
  const savePage = (values: { title: string; url: string; parentId: string; enabled: "启用" | "禁用" }) => {
    if (!editor) return;
    if (editor.mode === "edit" && editor.nodeId) {
      const current = findPageMenuNode(pages, editor.nodeId);
      if (!current) return;
      const editedNode: PageMenuNode = { ...current, title: values.title, url: values.url, enabled: values.enabled };
      const withoutCurrent = removePageMenuNode(pages, current.id);
      setPages(addPageMenuNode(withoutCurrent, values.parentId, editedNode));
      notify("页面修改成功");
    } else {
      const newNode: PageMenuNode = { id: `page-${Date.now()}`, title: values.title, url: values.url, enabled: values.enabled };
      setPages((current) => addPageMenuNode(current, values.parentId, newNode));
      if (values.parentId) setExpandedIds((current) => new Set([...current, values.parentId]));
      notify("页面新建成功");
    }
    setEditor(null);
  };

  return (
    <section className="card page-card page-menu-management-page">
      <div className="workflow-management-label">分级管理</div>
      <div className="table-toolbar page-menu-toolbar"><div><Button variant="primary" onClick={() => setEditor({ mode: "create-root", parentId: "" })}>新建页面</Button></div></div>
      <div className={`table-wrap page-tree-grid-wrap ${scrollState.hasOverflow ? "is-scrollable" : ""} ${scrollState.showLeftShadow ? "has-left-shadow" : ""} ${scrollState.showRightShadow ? "has-right-shadow" : ""}`} ref={tableWrapRef} onScroll={updateScrollState}>
        <table className="page-tree-grid">
          <colgroup><col /><col /><col style={{ width: 160 }} /><col style={{ width: 112 }} /><col style={{ width: pageActionColumnWidth }} /></colgroup>
          <thead><tr><th>菜单/页面标题</th><th>路由地址(URL)</th><th>父级页面</th><th>启用状态</th><th className="table-action-cell table-sticky-right" style={{ width: pageActionColumnWidth, minWidth: pageActionColumnWidth, maxWidth: pageActionColumnWidth }}>操作</th></tr></thead>
          <tbody>{visibleRows.map(({ node, depth, parentId, parentTitle }) => {
            const hasChildren = Boolean(node.children?.length);
            const expanded = expandedIds.has(node.id);
            const canCreateChild = depth < 3;
            return <tr key={node.id}>
              <td><div className="page-tree-title" style={{ paddingLeft: (depth - 1) * 24 }}><button type="button" className={`page-tree-toggle ${hasChildren ? "" : "empty"}`} aria-label={expanded ? `收起${node.title}` : `展开${node.title}`} onClick={() => hasChildren && toggleExpanded(node.id)}>{hasChildren && <ChevronRight size={18} className={expanded ? "expanded" : ""} />}</button><span className="page-tree-label-text"><TableCellContent value={node.title} onShowTooltip={showTooltip} onHideTooltip={() => setTooltip(null)} /></span></div></td>
              <td><span className="page-route-text"><TableCellContent value={node.url} onShowTooltip={showTooltip} onHideTooltip={() => setTooltip(null)} /></span></td>
              <td><TableCellContent value={parentTitle} onShowTooltip={showTooltip} onHideTooltip={() => setTooltip(null)} /></td>
              <td><StatusTag value={node.enabled} /></td>
              <td className="table-action-cell table-sticky-right" style={{ width: pageActionColumnWidth, minWidth: pageActionColumnWidth, maxWidth: pageActionColumnWidth }}><ActionLinks actions={["新建页面", "修改页面", "删除页面"]} disabledActions={canCreateChild ? [] : ["新建页面"]} actionTipOverrides={canCreateChild ? {} : { 新建页面: "最多支持三级页面" }} onAction={(action) => {
                if (action === "新建页面") setEditor({ mode: "create-child", parentId: node.id });
                if (action === "修改页面") setEditor({ mode: "edit", nodeId: node.id, parentId });
                if (action === "删除页面") openModal("delete", { payload: { message: `确定要删除页面“${node.title}”吗？`, description: "此操作将隐藏对应前端访问入口，且无法撤销。", successMessage: "页面删除成功" }, onConfirm: () => setPages((current) => removePageMenuNode(current, node.id)) });
              }} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {tooltip && createPortal(<div className="table-cell-tooltip" role="tooltip" style={{ left: tooltip.left, top: tooltip.top }}>{tooltip.content}</div>, document.body)}
      {editor && <PageEditorModal state={editor} nodes={pages} close={() => setEditor(null)} save={savePage} />}
    </section>
  );
}

function ResourceManagement({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [tab, setTab] = useState<"api" | BusinessResourceType>("api");
  return (
    <section className="card page-card resource-management-page">
      <div className="resource-tabs resource-primary-tabs gkx-tabs-primary arco-tabs-header arco-tabs-header-nav-line arco-tabs-header-nav-horizontal arco-tabs-header-size-small" role="tablist" aria-label="资源管理类型">
        <button type="button" role="tab" aria-selected={tab === "api"} className={`arco-tabs-header-title ${tab === "api" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("api")}><span className="arco-tabs-header-title-text">接口资源管理</span></button>
        {(Object.keys(businessResourceConfigs) as BusinessResourceType[]).map((type) => <button type="button" role="tab" aria-selected={tab === type} className={`arco-tabs-header-title ${tab === type ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab(type)} key={type}><span className="arco-tabs-header-title-text">{businessResourceConfigs[type].tab}</span></button>)}
      </div>
      {tab === "api" ? <ApiResources openModal={openModal} notify={notify} /> : <BusinessResourceWorkspace type={tab} openModal={openModal} notify={notify} key={tab} />}
    </section>
  );
}

function TokenValueCell({ value, onCopy }: { value: string; onCopy: () => void }) {
  return <span className="token-value-cell"><code className="masked-token">{`${value.slice(0, 2)}...****...${value.slice(-4)}`}</code><button type="button" aria-label="复制Token" title="复制Token" onClick={onCopy}><Copy size={15} /></button></span>;
}

function TokenEditorModal({ mode, initialName, initialExpiryDate, close, save }: { mode: "create" | "edit"; initialName?: string; initialExpiryDate?: string; close: () => void; save: (applicationName: string, expiryDate: string) => void }) {
  const [applicationName, setApplicationName] = useState(initialName ?? "");
  const [expiryDate, setExpiryDate] = useState(initialExpiryDate ?? "2027-07-13");
  const canSubmit = applicationName.trim().length > 0 && expiryDate.length > 0;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal token-editor-modal" role="dialog" aria-modal="true" aria-label={mode === "create" ? "生成Token" : "编辑Token"}>
        <ModalHeader
          title={mode === "create" ? "生成Token" : "编辑Token"}
          close={close}
        />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (canSubmit) save(applicationName.trim(), expiryDate); }}>
          <div className="modal-form-body token-editor-form">
            {mode === "create" && <ModalAlert tone="warning">Token 生成后仅在当前操作中完整复制，请妥善保存。</ModalAlert>}
            <FormField label="应用名称" required><input value={applicationName} placeholder="请输入应用名称" onChange={(event) => setApplicationName(event.target.value)} /></FormField>
            <FormField label="到期时间" required><DateField value={expiryDate} onChange={setExpiryDate} /></FormField>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>{mode === "create" ? "生成" : "保存"}</Button></div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function ApiResources({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [tab, setTab] = useState<"tokens" | "docs" | "logs">("tokens");
  const [tokens, setTokens] = useState(initialTokenRows);
  const [tokenEditor, setTokenEditor] = useState<{ mode: "create" | "edit"; tokenId?: string } | null>(null);
  const copyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      notify("Token 已复制");
    } catch {
      notify("复制失败，请重试", "error");
    }
  };
  return (
    <div className="api-resource-workspace">
      <div className="resource-subtabs gkx-tabs-secondary arco-tabs-header arco-tabs-header-nav-capsule arco-tabs-header-nav-horizontal" role="tablist" aria-label="接口资源管理功能">
        <button type="button" role="tab" aria-selected={tab === "tokens"} className={`arco-tabs-header-title ${tab === "tokens" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("tokens")}><span className="arco-tabs-header-title-text">令牌管理</span></button>
        <button type="button" role="tab" aria-selected={tab === "docs"} className={`arco-tabs-header-title ${tab === "docs" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("docs")}><span className="arco-tabs-header-title-text">接口调用文档展示</span></button>
        <button type="button" role="tab" aria-selected={tab === "logs"} className={`arco-tabs-header-title ${tab === "logs" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("logs")}><span className="arco-tabs-header-title-text">接口调用日志</span></button>
      </div>
      {tab === "tokens" && (
        <div className="resource-tab-content">
          <div className="table-toolbar">
            <div><Button variant="primary" onClick={() => setTokenEditor({ mode: "create" })}>创建令牌</Button></div>
          </div>
          <DataTable
            columns={["应用名称", "Token字符串", "创建时间", "到期时间", "状态"]}
            rows={tokens.map((item) => ({ ...item, 原始Token: item.Token字符串, 原始状态: item.状态, Token字符串: <TokenValueCell value={item.Token字符串} onCopy={() => copyToken(item.Token字符串)} />, 状态: <StatusTag value={item.状态} /> }))}
            rowKey={(row) => String(row.id)}
            selectable={false}
            actions={(row) => (
              <ActionLinks
                actions={["编辑", "注销", "删除"]}
                disabledActions={row.原始状态 === "已注销" ? ["注销"] : []}
                onAction={(action) => {
                  if (action === "编辑") {
                    setTokenEditor({ mode: "edit", tokenId: String(row.id) });
                    return;
                  }
                  if (action === "注销") {
                    setTokens((list) => list.map((item) => item.id === row.id ? { ...item, 状态: "已注销" } : item));
                    notify("Token 注销成功");
                    return;
                  }
                  openModal("delete", {
                    payload: { message: `确认删除${String(row.应用名称)}的Token？` },
                    onConfirm: () => setTokens((list) => list.filter((item) => item.id !== row.id)),
                  });
                }}
              />
            )}
          />
          {tokenEditor && <TokenEditorModal
            mode={tokenEditor.mode}
            initialName={tokenEditor.mode === "edit" ? tokens.find((item) => item.id === tokenEditor.tokenId)?.应用名称 : undefined}
            initialExpiryDate={tokenEditor.mode === "edit" ? tokens.find((item) => item.id === tokenEditor.tokenId)?.到期时间.slice(0, 10) : undefined}
            close={() => setTokenEditor(null)}
            save={(applicationName, expiryDate) => {
              if (tokenEditor.mode === "create") {
                const token = `eyJhbGciOiJIUzI1NiJ9.${Date.now().toString(36)}.gkx`;
                setTokens((list) => [...list, { id: `token-${Date.now()}`, 应用名称: applicationName, Token字符串: token, 创建时间: "2026-07-13 16:20", 到期时间: `${expiryDate} 23:59`, 状态: "正常" }]);
                notify("Token 生成成功");
              } else {
                setTokens((list) => list.map((item) => item.id === tokenEditor.tokenId ? { ...item, 应用名称: applicationName, 到期时间: `${expiryDate} 23:59` } : item));
                notify("Token 编辑成功");
              }
              setTokenEditor(null);
            }}
          />}
        </div>
      )}
      {tab === "docs" && <ApiDocumentViewer notify={notify} />}
      {tab === "logs" && <ApiLogList />}
    </div>
  );
}

type MessageCodeRecord = {
  id: string;
  code: string;
  secret: string;
  systemName: string;
  createdAt: string;
};

type RevealedMessageCode = {
  recordId: string;
  systemName: string;
  code: string;
  secret: string;
  generatedAt: string;
  mode: "create" | "regenerate";
};

const MESSAGE_CODE_MASK = "MSG-************";
const MESSAGE_SECRET_MASK = "****************";
const MESSAGE_CODE_ALPHABET = "0123456789ABCDEF";
const MESSAGE_SECRET_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const MESSAGE_CODE_STORAGE_KEY = "gkx-portal-admin:message-codes:v1";

const initialMessageCodeRows: MessageCodeRecord[] = [
  { id: "message-code-sso", code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK, systemName: "统一身份认证平台", createdAt: "2026-11-18 10:24" },
  { id: "message-code-research", code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK, systemName: "科研项目管理系统", createdAt: "2026-11-26 15:42" },
  { id: "message-code-oa", code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK, systemName: "OA 办公系统", createdAt: "2026-12-01 09:16" },
  { id: "message-code-data", code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK, systemName: "数据中台", createdAt: "2026-12-05 14:08" },
];

function readStoredMessageCodes(): MessageCodeRecord[] {
  if (typeof window === "undefined") return initialMessageCodeRows;
  try {
    const stored = window.localStorage.getItem(MESSAGE_CODE_STORAGE_KEY);
    if (!stored) return initialMessageCodeRows;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return initialMessageCodeRows;
    return parsed.filter((item): item is MessageCodeRecord => Boolean(item)
      && typeof item === "object"
      && typeof item.id === "string"
      && typeof item.code === "string"
      && typeof item.secret === "string"
      && typeof item.systemName === "string"
      && typeof item.createdAt === "string");
  } catch {
    return initialMessageCodeRows;
  }
}

function storeMessageCodes(records: MessageCodeRecord[]) {
  try {
    window.localStorage.setItem(MESSAGE_CODE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Keep the page usable when browser storage is unavailable.
  }
}

function randomMessageCodePart(length: number, alphabet: string) {
  const values = new Uint32Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(values);
  } else {
    for (let index = 0; index < length; index += 1) values[index] = Math.floor(Math.random() * alphabet.length);
  }
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

function generateMessageCode() {
  return `MSG-${randomMessageCodePart(4, MESSAGE_CODE_ALPHABET)}-${randomMessageCodePart(4, MESSAGE_CODE_ALPHABET)}-${randomMessageCodePart(4, MESSAGE_CODE_ALPHABET)}`;
}

function generateMessageSecret() {
  return randomMessageCodePart(32, MESSAGE_SECRET_ALPHABET);
}

function formatMessageCodeTime(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function copyMessageCodeText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  }
}

function MessageCodeEditorModal({ mode, initialSystemName, maskedCode, maskedSecret, close, save }: {
  mode: "create" | "edit";
  initialSystemName?: string;
  maskedCode?: string;
  maskedSecret?: string;
  close: () => void;
  save: (systemName: string) => void;
}) {
  const [systemName, setSystemName] = useState(initialSystemName ?? "");
  const canSubmit = systemName.trim().length > 0;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal message-code-editor-modal" role="dialog" aria-modal="true" aria-label={mode === "create" ? "新增消息待办码" : "编辑消息待办码"}>
        <ModalHeader title={mode === "create" ? "新增消息待办码" : "编辑消息待办码"} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (canSubmit) save(systemName.trim()); }}>
          <div className="modal-form-body">
            <ModalAlert tone={mode === "create" ? "info" : "warning"}>
              {mode === "create"
                ? "提交后系统将随机生成 Code 和 Secret，并仅在下一步弹窗中明文展示。"
                : "Code 和 Secret 由系统生成，修改系统名称不会改变已有凭据；如需更换，请使用“重新生成”。"}
            </ModalAlert>
            <FormField label="系统名称" required>
              <input autoFocus maxLength={50} value={systemName} placeholder="请输入系统名称" onChange={(event) => setSystemName(event.target.value)} />
            </FormField>
            {mode === "edit" && (
              <div className="message-code-readonly-grid">
                <FormField label="Code"><input value={maskedCode ?? MESSAGE_CODE_MASK} readOnly /></FormField>
                <FormField label="Secret"><input value={maskedSecret ?? MESSAGE_SECRET_MASK} readOnly /></FormField>
              </div>
            )}
          </div>
          <div className="modal-footer">
            <Button onClick={close}>取消</Button>
            <Button type="submit" variant="primary" disabled={!canSubmit}>{mode === "create" ? "生成" : "保存"}</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function MessageCodeRevealModal({ revealed, close, notify }: { revealed: RevealedMessageCode; close: () => void; notify: Notify }) {
  const copy = async (label: "Code" | "Secret", value: string) => {
    const copied = await copyMessageCodeText(value);
    notify(copied ? `${label} 已复制` : `${label} 复制失败，请重试`, copied ? "success" : "error");
  };
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal message-code-reveal-modal" role="dialog" aria-modal="true" aria-label={revealed.mode === "create" ? "消息待办码已生成" : "消息待办码已重新生成"}>
        <ModalHeader title={revealed.mode === "create" ? "消息待办码已生成" : "消息待办码已重新生成"} close={close} />
        <div className="modal-form">
          <div className="modal-form-body">
            <ModalAlert tone="warning" title="请立即复制并妥善保存">
              Code 和 Secret 仅在本次弹窗中明文展示，关闭后将显示为星号，且无法再次查看或复制。
            </ModalAlert>
            <div className="message-code-reveal-meta">
              <div><span>系统名称</span><b>{revealed.systemName}</b></div>
              <div><span>{revealed.mode === "create" ? "创建时间" : "本次生成时间"}</span><b>{revealed.generatedAt}</b></div>
            </div>
            <div className="message-code-reveal-field">
              <label>Code</label>
              <div className="message-code-reveal-control">
                <code>{revealed.code}</code>
                <button type="button" onClick={() => copy("Code", revealed.code)}><Copy size={15} />复制</button>
              </div>
            </div>
            <div className="message-code-reveal-field">
              <label>Secret</label>
              <div className="message-code-reveal-control">
                <code>{revealed.secret}</code>
                <button type="button" onClick={() => copy("Secret", revealed.secret)}><Copy size={15} />复制</button>
              </div>
            </div>
            {revealed.mode === "regenerate" && <p className="modal-helper-text">重新生成后，原 Code 和 Secret 已立即失效。</p>}
          </div>
          <div className="modal-footer">
            <Button variant="primary" onClick={close}>我已保存，关闭</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function MessageCodeManagement({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [records, setRecords] = useState<MessageCodeRecord[]>(readStoredMessageCodes);
  const [keyword, setKeyword] = useState("");
  const [editor, setEditor] = useState<{ mode: "create" | "edit"; recordId?: string } | null>(null);
  const [revealed, setRevealed] = useState<RevealedMessageCode | null>(null);
  useEffect(() => {
    storeMessageCodes(records);
  }, [records]);
  const filteredRecords = records.filter((record) => {
    const query = keyword.trim();
    return !query || record.systemName.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  });
  const editingRecord = editor?.mode === "edit" ? records.find((item) => item.id === editor.recordId) : undefined;

  const createRecord = (systemName: string) => {
    const code = generateMessageCode();
    const secret = generateMessageSecret();
    const createdAt = formatMessageCodeTime(new Date());
    const id = `message-code-${Date.now()}`;
    setRecords((list) => [...list, { id, code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK, systemName, createdAt }]);
    setEditor(null);
    setRevealed({ recordId: id, systemName, code, secret, generatedAt: createdAt, mode: "create" });
    notify("消息待办码生成成功");
  };

  const regenerateRecord = (recordId: string) => {
    const record = records.find((item) => item.id === recordId);
    if (!record) return;
    setRecords((list) => list.map((item) => item.id === recordId ? { ...item, code: MESSAGE_CODE_MASK, secret: MESSAGE_SECRET_MASK } : item));
    setRevealed({ recordId, systemName: record.systemName, code: generateMessageCode(), secret: generateMessageSecret(), generatedAt: formatMessageCodeTime(new Date()), mode: "regenerate" });
  };

  return (
    <section className="card page-card message-code-page">
      <div className="permission-note message-code-note">
        <ShieldCheck size={16} />
        <span>仅系统管理员可访问本页面。Code 和 Secret 仅在生成或重新生成时明文展示，关闭后以星号显示且无法再次查看或复制。</span>
      </div>
      <form className="list-toolbar message-code-toolbar" onSubmit={(event) => event.preventDefault()}>
        <div className="list-toolbar-actions">
          <Button variant="primary" icon={Plus} onClick={() => setEditor({ mode: "create" })}>新增</Button>
        </div>
        <div className="list-toolbar-filters filters message-code-filters">
          <FilterInput label="" ariaLabel="搜索系统名称" placeholder="搜索系统名称" searchable clearable value={keyword} onChange={setKeyword} />
        </div>
      </form>
      <DataTable
        columns={["Code", "Secret", "系统名称", "创建时间"]}
        rows={filteredRecords.map((record) => ({
          ...record,
          Code: <span className="message-code-mask" aria-label="Code 已隐藏">{record.code}</span>,
          Secret: <span className="message-code-mask" aria-label="Secret 已隐藏">{record.secret}</span>,
          系统名称: record.systemName,
          创建时间: record.createdAt,
        }))}
        rowKey={(row) => String(row.id)}
        selectable={false}
        columnWidthOverrides={{ Code: 200, Secret: 220, 系统名称: 240, 创建时间: 180 }}
        emptyText="未找到匹配的系统"
        actions={(row) => (
          <ActionLinks
            actions={["编辑", "重新生成", "删除"]}
            onAction={(action) => {
              const recordId = String(row.id);
              const record = records.find((item) => item.id === recordId);
              if (!record) return;
              if (action === "编辑") setEditor({ mode: "edit", recordId });
              if (action === "重新生成") regenerateRecord(recordId);
              if (action === "删除") {
                openModal("delete", {
                  payload: {
                    message: `确认删除“${record.systemName}”的消息待办码？`,
                    description: "删除后，该系统将无法继续使用原 Code 和 Secret 调用消息与待办接口。",
                    successMessage: "消息待办码删除成功",
                  },
                  onConfirm: () => setRecords((list) => list.filter((item) => item.id !== recordId)),
                });
              }
            }}
          />
        )}
      />
      {editor && (
        <MessageCodeEditorModal
          mode={editor.mode}
          initialSystemName={editingRecord?.systemName}
          maskedCode={editingRecord?.code}
          maskedSecret={editingRecord?.secret}
          close={() => setEditor(null)}
          save={(systemName) => {
            if (editor.mode === "create") {
              createRecord(systemName);
              return;
            }
            setRecords((list) => list.map((item) => item.id === editor.recordId ? { ...item, systemName } : item));
            setEditor(null);
            notify("系统名称修改成功");
          }}
        />
      )}
      {revealed && <MessageCodeRevealModal revealed={revealed} close={() => setRevealed(null)} notify={notify} />}
    </section>
  );
}

function ApiDocumentViewer({ notify }: { notify: Notify }) {
  const categories = Object.keys(apiDocumentCatalog);
  const [category, setCategory] = useState(categories[0]);
  const document = apiDocumentCatalog[category][0];
  return (
    <div className="api-document-layout">
      <aside className="api-document-nav">
        <h3>资源分类</h3>
        {categories.map((item) => (
          <button type="button" className={category === item ? "active" : ""} onClick={() => setCategory(item)} key={item}>
            <Database size={16} /><span>{item}</span><ChevronRight size={15} />
          </button>
        ))}
      </aside>
      <article className="api-document-content">
        <header>
          <div><h3>{document.name}</h3><p>{document.description}</p></div>
          <span className={`api-method ${document.method.toLowerCase()}`}>{document.method}</span>
        </header>
        <div className="api-path-row"><code>{document.path}</code><button type="button" aria-label="复制请求路径" title="复制请求路径" onClick={async () => { try { await navigator.clipboard.writeText(document.path); notify("请求路径已复制"); } catch { notify("复制失败，请重试", "error"); } }}><Copy size={15} /></button></div>
        <section>
          <h4>参数列表</h4>
          <div className="api-plain-table"><table><thead><tr><th>参数名</th><th>类型</th><th>必填</th><th>说明</th></tr></thead><tbody>{document.parameters.map((parameter) => <tr key={parameter.参数名}><td><code>{parameter.参数名}</code></td><td>{parameter.类型}</td><td>{parameter.必填}</td><td>{parameter.说明}</td></tr>)}</tbody></table></div>
        </section>
        <section>
          <h4>返回 JSON 示例</h4>
          <pre className="api-json-example"><code>{document.response}</code></pre>
        </section>
        <section>
          <h4>错误码说明</h4>
          <div className="api-plain-table"><table><thead><tr><th>错误码</th><th>说明</th></tr></thead><tbody>{document.errors.map((error) => <tr key={error.错误码}><td><code>{error.错误码}</code></td><td>{error.说明}</td></tr>)}</tbody></table></div>
        </section>
      </article>
    </div>
  );
}

function ApiLogList() {
  const [timeRange, setTimeRange] = useState("近1小时");
  const [result, setResult] = useState("全部");
  const [apiName, setApiName] = useState("");
  const [apiLogFilters, setApiLogFilters] = useState({ timeRange: "近1小时", result: "全部", apiName: "" });
  const [detail, setDetail] = useState<(typeof apiLogRows)[number] | null>(null);
  const rows = apiLogRows.filter((row) => (
    (apiLogFilters.timeRange === "近7天" || row.时间范围 === "近1小时")
    && (apiLogFilters.result === "全部" || row.响应结果 === apiLogFilters.result)
    && row.接口名称.includes(apiLogFilters.apiName.trim())
  ));
  return (
    <div className="resource-tab-content api-log-list">
      <form className="filters api-log-filters" onSubmit={(event) => {
        event.preventDefault();
        setApiLogFilters({ timeRange, result, apiName });
      }}>
        <FilterSelect label="时间范围" options={["近1小时", "近7天"]} value={timeRange} onChange={setTimeRange} />
        <FilterSelect label="调用结果" options={["全部", "成功", "失败"]} value={result} onChange={setResult} />
        <FilterInput label="" ariaLabel="搜索接口名称" placeholder="搜索接口名称" searchable clearable value={apiName} onChange={setApiName} onEnter={() => setApiLogFilters({ timeRange, result, apiName })} />
        <Button variant="primary" type="submit">查询</Button>
        <Button variant="default" onClick={() => {
          setTimeRange("近1小时");
          setResult("全部");
          setApiName("");
          setApiLogFilters({ timeRange: "近1小时", result: "全部", apiName: "" });
        }}>重置</Button>
      </form>
      <DataTable
        columns={["调用时间", "调用方IP", "接口地址", "响应结果", "调用耗时"]}
        rows={rows.map((row) => ({ ...row, 响应结果: <StatusTag value={row.响应结果} /> }))}
        actions={(row) => <ActionLinks actions={["查看"]} onAction={() => setDetail(rows.find((item) => item.调用时间 === String(row.调用时间)) ?? null)} />}
      />
      {detail && createPortal(
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setDetail(null)}>
          <div className="modal resource-log-modal" role="dialog" aria-modal="true" aria-label="调用详情">
            <ModalHeader title="调用详情" subtitle={detail.接口名称} close={() => setDetail(null)} />
            <div className="modal-form">
              <div className="modal-form-body resource-log-detail">
                <dl><div><dt>调用时间</dt><dd>{detail.调用时间}</dd></div><div><dt>调用方 IP</dt><dd>{detail.调用方IP}</dd></div><div><dt>接口地址</dt><dd><code>{detail.接口地址}</code></dd></div><div><dt>响应结果</dt><dd><StatusTag value={detail.响应结果} /></dd></div><div><dt>调用耗时</dt><dd>{detail.调用耗时}</dd></div><div><dt>错误信息</dt><dd>{detail.错误信息}</dd></div></dl>
                <h3>请求参数</h3><pre><code>{detail.请求参数}</code></pre>
              </div>
              <div className="modal-footer"><Button onClick={() => setDetail(null)}>关闭</Button></div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function BusinessResources({ openModal, notify }: { openModal: OpenModal; notify: Notify }) {
  const [tab, setTab] = useState<BusinessResourceType>("talent");
  return (
    <div className="business-resource-workspace">
      <div className="resource-subtabs gkx-tabs-secondary arco-tabs-header arco-tabs-header-nav-capsule arco-tabs-header-nav-horizontal" role="tablist" aria-label="业务资源类型">
        {(Object.keys(businessResourceConfigs) as BusinessResourceType[]).map((type) => <button type="button" role="tab" aria-selected={tab === type} className={`arco-tabs-header-title ${tab === type ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab(type)} key={type}><span className="arco-tabs-header-title-text">{businessResourceConfigs[type].tab}</span></button>)}
      </div>
      <BusinessResourceWorkspace type={tab} openModal={openModal} notify={notify} key={tab} />
    </div>
  );
}

type FlatBusinessDirectory = {
  node: BusinessDirectoryNode;
  level: number;
  parentId: string | null;
};

function flattenBusinessDirectories(nodes: BusinessDirectoryNode[], level = 0, parentId: string | null = null): FlatBusinessDirectory[] {
  return nodes.flatMap((node) => [
    { node, level, parentId },
    ...flattenBusinessDirectories(node.children ?? [], level + 1, node.id),
  ]);
}

function findBusinessDirectory(nodes: BusinessDirectoryNode[], directoryId: string): BusinessDirectoryNode | null {
  for (const node of nodes) {
    if (node.id === directoryId) return node;
    const child = findBusinessDirectory(node.children ?? [], directoryId);
    if (child) return child;
  }
  return null;
}

function updateBusinessDirectory(nodes: BusinessDirectoryNode[], directoryId: string, updater: (node: BusinessDirectoryNode) => BusinessDirectoryNode): BusinessDirectoryNode[] {
  return nodes.map((node) => {
    if (node.id === directoryId) return updater(node);
    if (!node.children?.length) return node;
    return { ...node, children: updateBusinessDirectory(node.children, directoryId, updater) };
  });
}

function removeBusinessDirectory(nodes: BusinessDirectoryNode[], directoryId: string): BusinessDirectoryNode[] {
  return nodes.reduce<BusinessDirectoryNode[]>((result, node) => {
    if (node.id === directoryId) return result;
    result.push(node.children?.length ? { ...node, children: removeBusinessDirectory(node.children, directoryId) } : node);
    return result;
  }, []);
}

function insertBusinessDirectory(nodes: BusinessDirectoryNode[], parentId: string | null, node: BusinessDirectoryNode): BusinessDirectoryNode[] {
  if (!parentId) return [...nodes, node];
  return updateBusinessDirectory(nodes, parentId, (parent) => ({ ...parent, children: [...(parent.children ?? []), node] }));
}

function getBusinessDirectorySubtreeIds(node: BusinessDirectoryNode): string[] {
  return [node.id, ...(node.children ?? []).flatMap(getBusinessDirectorySubtreeIds)];
}

function BusinessDirectoryTree({ nodes, selectedId, expandedIds, onSelect, onToggle, level = 0 }: {
  nodes: BusinessDirectoryNode[];
  selectedId: string;
  expandedIds: Set<string>;
  onSelect: (directoryId: string) => void;
  onToggle: (directoryId: string) => void;
  level?: number;
}) {
  return (
    <>
      {nodes.map((node) => {
        const hasChildren = Boolean(node.children?.length);
        const expanded = hasChildren && expandedIds.has(node.id);
        return (
          <div className="business-directory-node" key={node.id}>
            <div className="business-directory-row" style={{ paddingLeft: `${8 + level * 20}px` }}>
              {hasChildren
                ? <button type="button" className="business-directory-toggle" aria-label={`${expanded ? "收起" : "展开"}${node.name}`} onClick={() => onToggle(node.id)}><ChevronRight className={expanded ? "expanded" : ""} size={16} /></button>
                : <span className="business-directory-spacer" aria-hidden="true" />}
              <button
                type="button"
                role="treeitem"
                aria-level={level + 1}
                aria-selected={selectedId === node.id}
                aria-expanded={hasChildren ? expanded : undefined}
                className={`business-directory-item ${selectedId === node.id ? "active" : ""} ${node.disabled ? "is-disabled" : ""}`.trim()}
                onClick={() => onSelect(node.id)}
              >
                <FolderOpen size={16} /><span>{node.name}</span><b>{node.disabled ? "已禁用" : node.count}</b>
              </button>
            </div>
            {expanded && node.children && <div role="group"><BusinessDirectoryTree nodes={node.children} selectedId={selectedId} expandedIds={expandedIds} onSelect={onSelect} onToggle={onToggle} level={level + 1} /></div>}
          </div>
        );
      })}
    </>
  );
}

function DirectoryEditorModal({ mode, initialValue, initialParentId = null, parentOptions, close, save }: {
  mode: "create" | "edit";
  initialValue: string;
  initialParentId?: string | null;
  parentOptions?: Array<{ id: string; name: string; level: number }>;
  close: () => void;
  save: (value: string, parentId: string | null) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [parentId, setParentId] = useState(initialParentId ?? "");
  const canSubmit = value.trim().length > 0;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal directory-editor-modal" role="dialog" aria-modal="true" aria-label={mode === "create" ? "新增目录" : "编辑目录"}>
        <ModalHeader title={mode === "create" ? "新增目录" : "编辑目录"} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (canSubmit) save(value.trim(), parentId || null); }}>
          <div className="modal-form-body directory-editor-form">
            <FormField label="目录名称" required><input value={value} placeholder="请输入目录名称" onChange={(event) => setValue(event.target.value)} /></FormField>
            {parentOptions && (
              <FormField label="上级目录">
                <select aria-label="上级目录" value={parentId} onChange={(event) => setParentId(event.target.value)}>
                  <option value="">无（一级目录）</option>
                  {parentOptions.map((option) => <option value={option.id} key={option.id}>{`${"　".repeat(option.level)}${option.name}`}</option>)}
                </select>
              </FormField>
            )}
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function BusinessItemModal({ mode, columns, requiredColumns, values, close, save, showFileUpload = false }: { mode: "create" | "edit" | "detail"; columns: string[]; requiredColumns: string[]; values: Record<string, string>; close: () => void; save: (values: Record<string, string>) => void; showFileUpload?: boolean }) {
  const [formValues, setFormValues] = useState(values);
  const title = mode === "create" ? "新增资源" : mode === "edit" ? "编辑资源" : "资源详情";
  const canSubmit = requiredColumns.every((column) => String(formValues[column] ?? "").trim().length > 0);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal business-item-modal" role="dialog" aria-modal="true" aria-label={title}>
        <ModalHeader title={title} close={close} />
        <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (mode !== "detail" && canSubmit) save(formValues); }}>
          <div className="modal-form-body business-item-form">{showFileUpload && mode === "create" && <FormField label="报告文件"><FileUploadField accept="application/pdf,.doc,.docx" hint="支持 PDF、Word 格式文件" /></FormField>}{columns.map((column) => <FormField label={column} required={mode !== "detail" && requiredColumns.includes(column)} key={column}><input disabled={mode === "detail"} value={formValues[column] ?? ""} placeholder={`请输入${column}`} onChange={(event) => setFormValues((current) => ({ ...current, [column]: event.target.value }))} /></FormField>)}</div>
          <div className="modal-footer">{mode === "detail" ? <Button onClick={close}>关闭</Button> : <><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></>}</div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function BusinessResourceWorkspace({ type, openModal, notify }: { type: BusinessResourceType; openModal: OpenModal; notify: Notify }) {
  const config = businessResourceConfigs[type];
  const cloneDirectory = (node: BusinessDirectoryNode): BusinessDirectoryNode => ({ ...node, children: node.children?.map(cloneDirectory) });
  const [directories, setDirectories] = useState<BusinessDirectoryNode[]>(() => config.directories.map(cloneDirectory));
  const [directoryId, setDirectoryId] = useState(config.directories[0].id);
  const [expandedDirectoryIds, setExpandedDirectoryIds] = useState<Set<string>>(() => new Set(flattenBusinessDirectories(config.directories).filter(({ node }) => node.children?.length).map(({ node }) => node.id)));
  const [directoryEditor, setDirectoryEditor] = useState<"create" | "edit" | null>(null);
  const [resourceRows, setResourceRows] = useState<Array<Record<string, string>>>(() => config.rows.map((row) => ({ ...row })));
  const [itemEditor, setItemEditor] = useState<{ mode: "create" | "edit" | "detail"; index: number; values: Record<string, string> } | null>(null);
  const flatDirectories = useMemo(() => flattenBusinessDirectories(directories), [directories]);
  const selectedEntry = flatDirectories.find(({ node }) => node.id === directoryId) ?? flatDirectories[0];
  const selectedDirectory = selectedEntry?.node;
  const directoryName = selectedDirectory?.name ?? "";
  const selectedTotal = String(selectedDirectory?.count ?? 0);
  const selectedDirectoryDisabled = Boolean(selectedDirectory?.disabled);
  const selectedDescription = type === "talent" ? `聚合${directoryName}相关学者资源` : type === "report" ? `${directoryName}资源集合` : `${directoryName}数据资源集合`;
  const rowActions = type === "report" ? ["编辑", "删除"] : ["查看", "编辑", "删除"];
  const primaryColumn = config.columns[0];
  const emptyValues = Object.fromEntries(config.columns.map((column) => [column, column === "关联时间" ? "2026-07-13 16:10" : ""]));
  const selectedSubtreeIds = selectedDirectory ? getBusinessDirectorySubtreeIds(selectedDirectory) : [];
  const parentOptions = type === "talent"
    ? flatDirectories.filter(({ node }) => directoryEditor !== "edit" || !selectedSubtreeIds.includes(node.id)).map(({ node, level }) => ({ id: node.id, name: node.name, level }))
    : undefined;
  const initialParentId = directoryEditor === "create" && type === "talent" ? directoryId : selectedEntry?.parentId ?? null;
  const canDeleteDirectory = flatDirectories.length - selectedSubtreeIds.length > 0;

  const toggleDirectory = (targetId: string) => setExpandedDirectoryIds((current) => {
    const next = new Set(current);
    if (next.has(targetId)) next.delete(targetId); else next.add(targetId);
    return next;
  });

  const saveDirectory = (name: string, parentId: string | null) => {
    const parent = parentId ? findBusinessDirectory(directories, parentId) : null;
    const siblings = parentId ? parent?.children ?? [] : directories;
    if (siblings.some((item) => item.name === name && item.id !== directoryId)) {
      notify("目录名称已存在", "warning");
      return;
    }
    if (directoryEditor === "create") {
      const nextDirectory = { id: `directory-${Date.now()}`, name, count: 0 };
      setDirectories((list) => insertBusinessDirectory(list, parentId, nextDirectory));
      if (parentId) setExpandedDirectoryIds((current) => new Set([...current, parentId]));
      setDirectoryId(nextDirectory.id);
      notify("目录新增成功");
    } else if (selectedDirectory) {
      const movedDirectory = { ...selectedDirectory, name };
      setDirectories((list) => insertBusinessDirectory(removeBusinessDirectory(list, selectedDirectory.id), parentId, movedDirectory));
      if (parentId) setExpandedDirectoryIds((current) => new Set([...current, parentId]));
      setDirectoryId(selectedDirectory.id);
      notify("目录编辑成功");
    }
    setDirectoryEditor(null);
  };
  return (
    <div className="business-resource-layout">
      <aside className="business-directory">
        <div className="business-directory-heading"><h3>{config.directoryTitle}</h3><button type="button" aria-label="新增目录" title="新增目录" onClick={() => setDirectoryEditor("create")}><Plus size={16} /></button></div>
        <div className="business-tree-list" role="tree" aria-label={config.directoryTitle}>
          <BusinessDirectoryTree nodes={directories} selectedId={directoryId} expandedIds={expandedDirectoryIds} onSelect={setDirectoryId} onToggle={toggleDirectory} />
        </div>
        <div className="business-directory-actions">
          <button type="button" disabled={!selectedDirectory} onClick={() => setDirectoryEditor("edit")}>编辑</button>
          {type === "talent" && <button type="button" disabled={!selectedDirectory} onClick={() => {
            if (!selectedDirectory) return;
            setDirectories((list) => updateBusinessDirectory(list, selectedDirectory.id, (node) => ({ ...node, disabled: !node.disabled })));
            notify(selectedDirectoryDisabled ? "人才库已启用" : "人才库已禁用", "success");
          }}>{selectedDirectoryDisabled ? "启用" : "禁用"}</button>}
          <button type="button" className="danger-action" disabled={!canDeleteDirectory} onClick={() => {
            if (!selectedDirectory) return;
            const fallbackParentId = selectedEntry?.parentId ?? null;
            const hasChildren = Boolean(selectedDirectory.children?.length);
            openModal("delete", {
              payload: { message: `确认删除${directoryName}${hasChildren ? "及其下级目录" : ""}？` },
              onConfirm: () => {
                const remaining = removeBusinessDirectory(directories, selectedDirectory.id);
                const fallbackId = fallbackParentId && findBusinessDirectory(remaining, fallbackParentId)
                  ? fallbackParentId
                  : flattenBusinessDirectories(remaining)[0]?.node.id;
                setDirectories(remaining);
                if (fallbackId) setDirectoryId(fallbackId);
              },
            });
          }}>删除</button>
        </div>
      </aside>
      <section className="business-resource-content">
        <div className="business-resource-summary">
          <div><span>{type === "talent" ? "人才库名称" : type === "report" ? "报告资源名称" : "智库资源名称"}</span><strong>{directoryName}</strong></div>
          <div className="summary-description"><span>描述</span><p>{selectedDescription}</p></div>
          <div className="summary-count"><span>{config.info.总数标签}</span><strong>{selectedTotal}</strong></div>
          <div><span>创建人</span><strong>{config.info.创建人}</strong></div>
        </div>
        <div className="table-toolbar"><div><Button variant="primary" onClick={() => setItemEditor({ mode: "create", index: -1, values: emptyValues })}>新增</Button></div></div>
        <DataTable columns={config.columns} rows={resourceRows} actions={(row) => <ActionLinks actions={rowActions} onAction={(action) => {
          const rowIndex = resourceRows.findIndex((item) => item[primaryColumn] === String(row[primaryColumn]));
          const values = resourceRows[rowIndex] ?? emptyValues;
          if (action === "查看") setItemEditor({ mode: "detail", index: rowIndex, values });
          if (action === "编辑") setItemEditor({ mode: "edit", index: rowIndex, values });
          if (action === "删除") openModal("delete", { payload: { message: `确认删除${values[primaryColumn]}？` }, onConfirm: () => setResourceRows((list) => list.filter((_, index) => index !== rowIndex)) });
        }} />} />
      </section>
      {directoryEditor && <DirectoryEditorModal
        mode={directoryEditor}
        initialValue={directoryEditor === "edit" ? directoryName : ""}
        initialParentId={initialParentId}
        parentOptions={parentOptions}
        close={() => setDirectoryEditor(null)}
        save={saveDirectory}
      />}
      {itemEditor && <BusinessItemModal mode={itemEditor.mode} columns={config.columns} requiredColumns={config.requiredColumns} values={itemEditor.values} showFileUpload={type === "report"} close={() => setItemEditor(null)} save={(values) => {
        if (itemEditor.mode === "create") setResourceRows((list) => [...list, values]);
        else setResourceRows((list) => list.map((item, index) => index === itemEditor.index ? values : item));
        setItemEditor(null);
        notify(itemEditor.mode === "create" ? "新增成功" : "编辑成功");
      }} />}
    </div>
  );
}

const pagePermissionGroups = [
  { label: "系统管理", items: [{ key: "report", label: "报告管理", level: 0 }, { key: "workflow", label: "审核流程管理 / 流程中心", level: 0 }, { key: "form", label: "审核流程管理 / 表单中心", level: 1 }, { key: "audit", label: "审核内容管理 / 评论审核", level: 1 }, { key: "event-info", label: "埋点管理 / 埋点信息管理", level: 0 }, { key: "event-dashboard", label: "埋点管理 / 埋点数据统计", level: 1 }] },
  { label: "权限管理", items: [{ key: "user", label: "用户管理", level: 0 }, { key: "role", label: "角色管理", level: 0 }, { key: "page", label: "页面管理", level: 0 }, { key: "resource", label: "资源管理", level: 0 }, { key: "permission", label: "权限配置", level: 0 }] },
  { label: "消息待办", items: [{ key: "message-code", label: "消息待办码管理", level: 0 }] },
];

const resourcePermissionGroups = [
  { label: "人才库资源", items: ["人工智能人才库", "新材料人才库", "生命科学人才库"] },
  { label: "报告资源", items: ["TR报告", "战略咨询报告", "洞察分析报告", "未来产业报告", "趋势分析报告"] },
  { label: "智库资源", items: ["科技政策智库", "未来产业智库", "区域创新智库"] },
];

function RoleTransferModal({ user, roles, close, save }: { user: (typeof userRows)[number]; roles: string[]; close: () => void; save: (roles: string[]) => void }) {
  const [selected, setSelected] = useState(roles);
  const [availableChecked, setAvailableChecked] = useState<string[]>([]);
  const [selectedChecked, setSelectedChecked] = useState<string[]>([]);
  const available = roleOptions.filter((role) => !selected.includes(role));
  const toggleChecked = (value: string, list: string[], setter: (next: string[]) => void) => setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="modal role-transfer-modal" role="dialog" aria-modal="true" aria-label="分配角色">
        <ModalHeader title="分配角色" subtitle={`${user.用户姓名} · ${user.所属组织名称}`} close={close} />
        <div className="modal-form">
          <div className="modal-form-body role-transfer-body">
            <section className="transfer-pane"><header><h3>可选角色</h3><span>{available.length}</span></header><div>{available.length ? available.map((role) => <label key={role}><input className="gkx-checkbox" type="checkbox" checked={availableChecked.includes(role)} onChange={() => toggleChecked(role, availableChecked, setAvailableChecked)} /><span>{role}</span></label>) : <p>暂无可选角色</p>}</div></section>
            <div className="transfer-actions"><button type="button" disabled={!availableChecked.length} aria-label="添加所选角色" onClick={() => { setSelected((list) => [...list, ...availableChecked]); setAvailableChecked([]); }}><ChevronRight size={17} /></button><button type="button" disabled={!selectedChecked.length} aria-label="移除所选角色" onClick={() => { setSelected((list) => list.filter((role) => !selectedChecked.includes(role))); setSelectedChecked([]); }}><ChevronLeft size={17} /></button></div>
            <section className="transfer-pane"><header><h3>已选角色</h3><span>{selected.length}</span></header><div>{selected.length ? selected.map((role) => <label key={role}><input className="gkx-checkbox" type="checkbox" checked={selectedChecked.includes(role)} onChange={() => toggleChecked(role, selectedChecked, setSelectedChecked)} /><span>{role}</span></label>) : <p>暂未分配角色</p>}</div></section>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button variant="primary" onClick={() => save(selected)}>保存</Button></div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PagePermissionTree({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const toggleKeys = (keys: string[], checked: boolean) => onChange(checked ? Array.from(new Set([...selected, ...keys])) : selected.filter((key) => !keys.includes(key)));
  return <div className="permission-checkbox-tree">{pagePermissionGroups.map((group) => {
    const groupKeys = group.items.map((item) => item.key);
    const allChecked = groupKeys.every((key) => selected.includes(key));
    return <section key={group.label}><label className="permission-tree-parent"><input className="gkx-checkbox" type="checkbox" checked={allChecked} onChange={(event) => toggleKeys(groupKeys, event.target.checked)} /><span>{group.label}</span></label><div>{group.items.map((item) => <label className={`permission-tree-child level-${item.level}`} key={item.key}><input className="gkx-checkbox" type="checkbox" checked={selected.includes(item.key)} onChange={(event) => toggleKeys([item.key], event.target.checked)} /><span>{item.label}</span></label>)}</div></section>;
  })}</div>;
}

function ResourcePermissionTree({ selected, onChange }: { selected: string[]; onChange: (next: string[]) => void }) {
  const toggle = (key: string, checked: boolean) => onChange(checked ? Array.from(new Set([...selected, key])) : selected.filter((item) => item !== key));
  return <div className="resource-permission-tree"><div className="resource-permission-head"><span>资源范围</span><span>可见</span><span>可维护</span></div>{resourcePermissionGroups.map((group) => <section key={group.label}><h4>{group.label}</h4>{group.items.map((item) => <div className="resource-permission-row" key={item}><span><FolderOpen size={15} />{item}</span>{["view", "edit"].map((permission) => { const key = `${group.label}/${item}/${permission}`; return <label key={key}><input className="gkx-checkbox" type="checkbox" aria-label={`${item}${permission === "view" ? "可见" : "可维护"}`} checked={selected.includes(key)} onChange={(event) => toggle(key, event.target.checked)} /></label>; })}</div>)}</section>)}</div>;
}

function PermissionConfig({ notify }: { notify: Notify }) {
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [userKeyword, setUserKeyword] = useState("");
  const [appliedUserKeyword, setAppliedUserKeyword] = useState("");
  const [userRoleMap, setUserRoleMap] = useState<Record<string, string[]>>({ U20260001: ["普通用户"], U20260002: ["机构用户", "政府用户"] });
  const [transferUser, setTransferUser] = useState<(typeof userRows)[number] | null>(null);
  const roles = ["系统管理员", ...roleOptions];
  const [activeRole, setActiveRole] = useState("系统管理员");
  const [permissionTab, setPermissionTab] = useState<"pages" | "resources">("pages");
  const [pagePermissions, setPagePermissions] = useState<Record<string, string[]>>({ 系统管理员: pagePermissionGroups.flatMap((group) => group.items.map((item) => item.key)), 普通用户: ["report", "event-dashboard"], 机构用户: ["report", "workflow", "form", "event-info"], 政府用户: ["report", "event-dashboard"] });
  const [resourcePermissions, setResourcePermissions] = useState<Record<string, string[]>>({ 系统管理员: resourcePermissionGroups.flatMap((group) => group.items.flatMap((item) => [`${group.label}/${item}/view`, `${group.label}/${item}/edit`])), 普通用户: ["报告资源/TR报告/view"], 机构用户: ["人才库资源/人工智能人才库/view", "报告资源/TR报告/view"], 政府用户: ["智库资源/科技政策智库/view"] });
  const filteredUsers = userRows.filter((user) => user.用户姓名.includes(appliedUserKeyword.trim()));
  return (
    <section className="card permission-page permission-config-page">
      <div className="resource-tabs permission-primary-tabs gkx-tabs-primary arco-tabs-header arco-tabs-header-nav-line arco-tabs-header-nav-horizontal arco-tabs-header-size-small" role="tablist" aria-label="权限配置类型"><button type="button" role="tab" aria-selected={tab === "users"} className={`arco-tabs-header-title ${tab === "users" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("users")}><span className="arco-tabs-header-title-text">用户</span></button><button type="button" role="tab" aria-selected={tab === "roles"} className={`arco-tabs-header-title ${tab === "roles" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setTab("roles")}><span className="arco-tabs-header-title-text">角色</span></button></div>
      {tab === "users" ? (
        <div className="permission-user-list">
          <form className="filters permission-user-filters" onSubmit={(event) => { event.preventDefault(); setAppliedUserKeyword(userKeyword); }}>
            <FilterInput label="" ariaLabel="搜索用户姓名" placeholder="搜索用户姓名" searchable clearable value={userKeyword} onChange={setUserKeyword} onEnter={() => setAppliedUserKeyword(userKeyword)} />
            <Button variant="primary" type="submit">查询</Button>
            <Button variant="default" onClick={() => { setUserKeyword(""); setAppliedUserKeyword(""); }}>重置</Button>
          </form>
          <DataTable columns={["用户ID", "用户姓名", "所属组织名称", "手机号", "当前角色"]} rows={filteredUsers.map((user) => ({ ...user, 当前角色: (userRoleMap[user.用户ID] ?? []).join("、") || "未分配" }))} actions={(row) => <ActionLinks actions={["分配角色"]} onAction={() => setTransferUser(userRows.find((user) => user.用户ID === row.用户ID) ?? null)} />} />
        </div>
      ) : (
        <div className="role-permission-console">
          <aside className="role-selector"><h3>角色列表</h3>{roles.map((role) => <button type="button" className={activeRole === role ? "active" : ""} onClick={() => setActiveRole(role)} key={role}><ShieldCheck size={16} /><span><b>{role}</b><small>{role === "系统管理员" ? "全部系统权限" : "自定义权限"}</small></span><ChevronRight size={15} /></button>)}</aside>
          <section className="permission-workspace">
            <div className="permission-workspace-header"><div><h3>{activeRole}</h3><p>配置该角色可访问的页面与业务资源范围</p></div><Button variant="primary" onClick={() => notify("权限配置保存成功")}>保存配置</Button></div>
            <div className="resource-subtabs permission-workspace-tabs gkx-tabs-secondary arco-tabs-header arco-tabs-header-nav-capsule arco-tabs-header-nav-horizontal" role="tablist" aria-label="权限范围类型"><button type="button" role="tab" aria-selected={permissionTab === "pages"} className={`arco-tabs-header-title ${permissionTab === "pages" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setPermissionTab("pages")}><span className="arco-tabs-header-title-text">页面</span></button><button type="button" role="tab" aria-selected={permissionTab === "resources"} className={`arco-tabs-header-title ${permissionTab === "resources" ? "active arco-tabs-header-title-active" : ""}`} onClick={() => setPermissionTab("resources")}><span className="arco-tabs-header-title-text">资源</span></button></div>
            {permissionTab === "pages" ? <><div className="permission-note"><ShieldCheck size={16} /><span>若页面管理中页面已禁用，则优先覆盖此处配置。</span></div><PagePermissionTree selected={pagePermissions[activeRole] ?? []} onChange={(next) => setPagePermissions((current) => ({ ...current, [activeRole]: next }))} /></> : <ResourcePermissionTree selected={resourcePermissions[activeRole] ?? []} onChange={(next) => setResourcePermissions((current) => ({ ...current, [activeRole]: next }))} />}
          </section>
        </div>
      )}
      {transferUser && <RoleTransferModal user={transferUser} roles={userRoleMap[transferUser.用户ID] ?? []} close={() => setTransferUser(null)} save={(nextRoles) => { setUserRoleMap((current) => ({ ...current, [transferUser.用户ID]: nextRoles })); setTransferUser(null); notify("角色分配成功"); }} />}
    </section>
  );
}

const reportFormFields = ["报告标题", "报告类型", "报告来源", "行业分类", "发布机构", "发布时间", "主题分类", "上传时间", "内容摘要"] as const;
const trackingFormFields = ["事件ID", "所属功能模块", "埋点标签", "埋点路径", "触发机制"] as const;
const userFormFields = ["姓名", "手机号", "邮箱", "所属组织"] as const;
const roleFormFields = ["角色名称", "角色描述", "状态"] as const;
const pageFormFields = ["标题", "地址(URL)", "父页面", "启用属性"] as const;

function useModalValues(payload: ModalPayload, fields: readonly string[], aliases: Record<string, string> = {}) {
  const makeValues = () => Object.fromEntries(fields.map((field) => [field, payload[field] ?? payload[aliases[field] ?? ""] ?? ""]));
  const [values, setValues] = useState<ModalPayload>(makeValues);

  useEffect(() => {
    setValues(makeValues());
  }, [payload]);

  return {
    values,
    setValue: (field: string, value: string) => setValues((current) => ({ ...current, [field]: value })),
  };
}

function getModalSuccessMessage(type: ModalType, mode: ModalMode) {
  if (mode === "detail") return "";
  if (type === "report") return mode === "edit" ? "编辑成功" : "报告上传成功";
  if (type === "tracking") return mode === "batch" ? "批量上传成功" : mode === "edit" ? "编辑成功" : "新增成功";
  if (type === "user") return "用户注册成功";
  if (type === "role" || type === "page") return mode === "edit" ? "编辑成功" : "新建成功";
  return "保存成功";
}

function Modal({ type, mode = "create", payload = {}, onConfirm, onSave, close, notify }: { type: ModalType; mode?: ModalMode; payload?: ModalPayload; onConfirm?: () => void; onSave?: ModalSave; close: () => void; notify: Notify }) {
  if (!type) return null;
  const handleSave: ModalSave = (values) => {
    onSave?.(values);
    const message = getModalSuccessMessage(type, mode);
    if (message) notify(message);
  };
  if (type === "delete") return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal confirm-modal">
        <ModalHeader title={payload.title || "确认删除"} close={close} />
        <div className="modal-form">
          <div className="confirm-modal-body">
            <p className="confirm-modal-message">{payload.message}</p>
            <p className="confirm-modal-description">{payload.description || "此操作无法撤销，删除后数据将无法恢复。"}</p>
          </div>
          <div className="modal-footer"><Button onClick={close}>取消</Button><Button variant="danger" onClick={() => { onConfirm?.(); notify(payload.successMessage || "删除成功"); close(); }}>{payload.confirmLabel || "删除"}</Button></div>
        </div>
      </div>
    </div>
  );
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal form-modal">
        {type === "report" && <ReportModal close={close} mode={mode} payload={payload} onSave={handleSave} />}
        {type === "tracking" && mode === "batch" && <TrackingBatchModal close={close} onSuccess={() => notify(getModalSuccessMessage(type, mode))} />}
        {type === "tracking" && mode !== "batch" && <TrackingModal close={close} mode={mode} payload={payload} onSave={handleSave} />}
        {type === "user" && <UserModal close={close} mode={mode} payload={payload} onSave={handleSave} />}
        {type === "role" && <RoleModal close={close} payload={payload} onSave={handleSave} />}
        {type === "page" && <PageModal close={close} payload={payload} onSave={handleSave} />}
      </div>
    </div>
  );
}

function ReportModal({ close, mode, payload, onSave }: { close: () => void; mode: ModalMode; payload: ModalPayload; onSave?: ModalSave }) {
  const { values, setValue } = useModalValues(payload, reportFormFields);
  const [fileName, setFileName] = useState("");
  const isEdit = mode === "edit";
  const canSubmit = ["报告标题", "报告类型", "报告来源", "行业分类", "发布机构", "发布时间", "主题分类", "上传时间"].every((field) => values[field]?.trim()) && (isEdit || fileName.length > 0);
  return (
    <>
      <ModalHeader title="报告上传/信息修改" close={close} />
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); if (!canSubmit) return; onSave?.(values); close(); }}>
        <div className="modal-form-body">
          <FormField label="PDF格式文件" required={!isEdit}><FileUploadField onFileChange={setFileName} /></FormField>
          <div className="form-row">
            <FormField label="报告标题" required><input value={values.报告标题} onChange={(event) => setValue("报告标题", event.target.value)} /></FormField>
            <FormField label="报告类型" required><FormSelect options={reportTypeOptions} value={values.报告类型} onChange={(value) => setValue("报告类型", value)} /></FormField>
          </div>
          <div className="form-row">
            <FormField label="报告来源" required><FormSelect options={reportSourceOptions} value={values.报告来源} onChange={(value) => setValue("报告来源", value)} /></FormField>
            <FormField label="行业分类" required><FormSelect options={reportDomainOptions} value={values.行业分类} onChange={(value) => setValue("行业分类", value)} /></FormField>
          </div>
          <div className="form-row">
            <FormField label="发布机构" required><input value={values.发布机构} onChange={(event) => setValue("发布机构", event.target.value)} /></FormField>
            <FormField label="发布时间" required><DateField value={values.发布时间} onChange={(value) => setValue("发布时间", value)} /></FormField>
          </div>
          <div className="form-row">
            <FormField label="主题分类" required><FormSelect options={reportTopicOptions} value={values.主题分类} onChange={(value) => setValue("主题分类", value)} /></FormField>
            <FormField label="上传时间" required><DateField value={values.上传时间} onChange={(value) => setValue("上传时间", value)} /></FormField>
          </div>
          <FormField label="内容摘要"><textarea value={values.内容摘要} onChange={(event) => setValue("内容摘要", event.target.value)} /></FormField>
        </div>
        <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></div>
      </form>
    </>
  );
}

function TrackingBatchModal({ close, onSuccess }: { close: () => void; onSuccess: () => void }) {
  const [fileName, setFileName] = useState("");
  return (
    <>
      <ModalHeader title="批量上传埋点" close={close} />
      <form className="modal-form" onSubmit={(event) => { event.preventDefault(); if (!fileName) return; onSuccess(); close(); }}>
        <div className="modal-form-body"><FormField label="上传文件" required><FileUploadField accept=".xlsx,.xls,.csv" hint="支持 .xlsx、.xls、.csv 格式" onFileChange={setFileName} /></FormField></div>
        <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!fileName}>保存</Button></div>
      </form>
    </>
  );
}

function TrackingModal({ close, mode, payload, onSave }: { close: () => void; mode: Exclude<ModalMode, "batch">; payload: ModalPayload; onSave?: ModalSave }) {
  const { values, setValue } = useModalValues(payload, trackingFormFields);
  const isDetail = mode === "detail";
  const canSubmit = trackingFormFields.every((field) => values[field]?.trim());
  const moduleOptions = ["报告管理", "审核管理", "用户管理", "角色管理", "页面管理", "资源管理", "权限配置"];
  const triggerOptions = ["点击", "提交", "保存", "曝光", "页面加载"];
  return (
    <>
      <ModalHeader title={isDetail ? "查看详情" : mode === "edit" ? "修改埋点" : "新增埋点事件"} close={close} />
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); if (!isDetail && !canSubmit) return; onSave?.(values); close(); }}>
        <div className="modal-form-body">
          <FormField label="事件ID" required={!isDetail}><input readOnly={isDetail} value={values.事件ID} onChange={(event) => setValue("事件ID", event.target.value)} /></FormField>
          <FormField label="所属功能模块" required={!isDetail}><FormSelect ariaLabel="所属功能模块" options={moduleOptions} value={values.所属功能模块} disabled={isDetail} onChange={(value) => setValue("所属功能模块", value)} /></FormField>
          <FormField label="埋点标签" required={!isDetail}><input readOnly={isDetail} value={values.埋点标签} onChange={(event) => setValue("埋点标签", event.target.value)} /></FormField>
          <FormField label="埋点路径" required={!isDetail}><input readOnly={isDetail} value={values.埋点路径} onChange={(event) => setValue("埋点路径", event.target.value)} /></FormField>
          <FormField label="触发机制" required={!isDetail}><FormSelect ariaLabel="触发机制" options={triggerOptions} value={values.触发机制} disabled={isDetail} onChange={(value) => setValue("触发机制", value)} /></FormField>
        </div>
        <div className="modal-footer">{isDetail ? <Button variant="primary" onClick={close}>关闭</Button> : <><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></>}</div>
      </form>
    </>
  );
}

function findOrganizationPath(nodes: OrganizationNode[], label: string, path: OrganizationNode[] = []): OrganizationNode[] | null {
  for (const node of nodes) {
    const nextPath = [...path, node];
    if (node.label === label) return nextPath;
    const childPath = findOrganizationPath(node.children ?? [], label, nextPath);
    if (childPath) return childPath;
  }
  return null;
}

function OrganizationCascader({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (value: string) => void }) {
  const initialPath = findOrganizationPath(initialOrganizationTree, value) ?? [initialOrganizationTree[0]];
  const [levelOneId] = useState(initialPath[0]?.id ?? initialOrganizationTree[0].id);
  const [levelTwoId, setLevelTwoId] = useState(initialPath[1]?.id ?? "");
  const [levelThreeId, setLevelThreeId] = useState(initialPath[2]?.id ?? "");
  const levelOne = initialOrganizationTree.find((node) => node.id === levelOneId) ?? initialOrganizationTree[0];
  const levelTwoOptions = levelOne.children ?? [];
  const levelTwo = levelTwoOptions.find((node) => node.id === levelTwoId);
  const levelThreeOptions = levelTwo?.children ?? [];
  return (
    <div className="organization-cascader" aria-label="所属组织级联选择器">
      <select aria-label="一级组织" value={levelOneId} disabled={disabled}><option value={levelOne.id}>{levelOne.label}</option></select>
      <select aria-label="二级组织" value={levelTwoId} disabled={disabled} onChange={(event) => {
        const nextId = event.target.value;
        const nextNode = levelTwoOptions.find((node) => node.id === nextId);
        setLevelTwoId(nextId);
        setLevelThreeId("");
        onChange(nextNode?.label ?? levelOne.label);
      }}>
        <option value="">请选择</option>
        {levelTwoOptions.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
      </select>
      <select aria-label="三级组织" value={levelThreeId} disabled={disabled || !levelTwoId} onChange={(event) => {
        const nextId = event.target.value;
        const nextNode = levelThreeOptions.find((node) => node.id === nextId);
        setLevelThreeId(nextId);
        onChange(nextNode?.label ?? levelTwo?.label ?? levelOne.label);
      }}>
        <option value="">{levelTwoId ? "可选" : "请先选择上级"}</option>
        {levelThreeOptions.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
      </select>
    </div>
  );
}

function UserModal({ close, mode, payload, onSave }: { close: () => void; mode: ModalMode; payload: ModalPayload; onSave?: ModalSave }) {
  const { values, setValue } = useModalValues(payload, userFormFields, { 姓名: "用户姓名", 所属组织: "所属组织名称" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const isDetail = mode === "detail";
  const submit = () => {
    const nextErrors: Record<string, string> = {};
    if (!values.姓名.trim()) nextErrors.姓名 = "请输入姓名";
    if (!/^1[3-9]\d{9}$/.test(values.手机号.trim())) nextErrors.手机号 = "请输入正确的 11 位手机号";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.邮箱.trim())) nextErrors.邮箱 = "请输入正确的邮箱地址";
    if (!values.所属组织.trim()) nextErrors.所属组织 = "请选择所属组织";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSave?.(values);
    close();
  };
  const changeValue = (field: string, value: string) => {
    setValue(field, value);
    if (errors[field]) setErrors((current) => ({ ...current, [field]: "" }));
  };
  return (
    <>
      <ModalHeader title={isDetail ? "用户详情" : "用户注册"} close={close} />
      <form className="modal-form user-account-form" onSubmit={(event) => { event.preventDefault(); if (!isDetail) submit(); }} noValidate>
        <div className="modal-form-body">
          <FormField label="姓名" required={!isDetail}><div className="validated-control"><input readOnly={isDetail} className={errors.姓名 ? "is-error" : ""} placeholder="请输入姓名" value={values.姓名} onChange={(event) => changeValue("姓名", event.target.value)} />{errors.姓名 && <span className="form-error-message">{errors.姓名}</span>}</div></FormField>
          <FormField label="手机号" required={!isDetail}><div className="validated-control"><input readOnly={isDetail} className={errors.手机号 ? "is-error" : ""} type="tel" inputMode="numeric" maxLength={11} placeholder="请输入11位手机号" value={values.手机号} onChange={(event) => changeValue("手机号", event.target.value.replace(/\D/g, ""))} />{errors.手机号 && <span className="form-error-message">{errors.手机号}</span>}</div></FormField>
          <FormField label="邮箱" required={!isDetail}><div className="validated-control"><input readOnly={isDetail} className={errors.邮箱 ? "is-error" : ""} type="email" placeholder="请输入邮箱地址" value={values.邮箱} onChange={(event) => changeValue("邮箱", event.target.value)} />{errors.邮箱 && <span className="form-error-message">{errors.邮箱}</span>}</div></FormField>
          <FormField label="所属组织" required={!isDetail}><div className={`validated-control ${errors.所属组织 ? "is-error" : ""}`}><OrganizationCascader value={values.所属组织} disabled={isDetail} onChange={(value) => changeValue("所属组织", value)} />{errors.所属组织 && <span className="form-error-message">{errors.所属组织}</span>}</div></FormField>
        </div>
        <div className="modal-footer">{isDetail ? <Button variant="primary" onClick={close}>关闭</Button> : <><Button onClick={close}>取消</Button><Button type="submit" variant="primary">注册</Button></>}</div>
      </form>
    </>
  );
}

function RoleModal({ close, payload, onSave }: { close: () => void; payload: ModalPayload; onSave?: ModalSave }) {
  const { values, setValue } = useModalValues(payload, roleFormFields);
  const canSubmit = values.角色名称.trim().length > 0 && values.状态.trim().length > 0;
  return (
    <>
      <ModalHeader title="创建/编辑" close={close} />
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); if (!canSubmit) return; onSave?.(values); close(); }}>
        <div className="modal-form-body">
          <FormField label="角色名称" required><input value={values.角色名称} onChange={(event) => setValue("角色名称", event.target.value)} /></FormField>
          <FormField label="角色描述"><textarea value={values.角色描述} onChange={(event) => setValue("角色描述", event.target.value)} /></FormField>
          <FormField label="状态" required><FormSelect options={statusOptions} value={values.状态} onChange={(value) => setValue("状态", value)} /></FormField>
        </div>
        <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></div>
      </form>
    </>
  );
}

function PageModal({ close, payload, onSave }: { close: () => void; payload: ModalPayload; onSave?: ModalSave }) {
  const { values, setValue } = useModalValues(payload, pageFormFields);
  const canSubmit = values.标题.trim().length > 0 && values["地址(URL)"].trim().length > 0 && values.启用属性.trim().length > 0;
  return (
    <>
      <ModalHeader title="新建页面/修改页面" close={close} />
      <form className="modal-form" onSubmit={(e) => { e.preventDefault(); if (!canSubmit) return; onSave?.(values); close(); }}>
        <div className="modal-form-body">
          <FormField label="标题" required><input value={values.标题} onChange={(event) => setValue("标题", event.target.value)} /></FormField>
          <FormField label="地址(URL)" required><input value={values["地址(URL)"]} onChange={(event) => setValue("地址(URL)", event.target.value)} /></FormField>
          <FormField label="父页面"><input value={values.父页面} onChange={(event) => setValue("父页面", event.target.value)} /></FormField>
          <FormField label="启用属性" required><FormSelect options={statusOptions} value={values.启用属性} onChange={(value) => setValue("启用属性", value)} /></FormField>
        </div>
        <div className="modal-footer"><Button onClick={close}>取消</Button><Button type="submit" variant="primary" disabled={!canSubmit}>保存</Button></div>
      </form>
    </>
  );
}

function FileUploadField({ id, accept = "application/pdf", hint = "仅支持 PDF 格式文件", onFileChange }: { id?: string; accept?: string; hint?: string; onFileChange?: (fileName: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const clearFile = () => {
    if (inputRef.current) inputRef.current.value = "";
    setFileName("");
    onFileChange?.("");
  };
  return (
    <div className="upload-field">
      <input
        ref={inputRef}
        id={id}
        className="upload-file-input"
        type="file"
        accept={accept}
        onChange={(event) => {
          const nextFileName = event.target.files?.[0]?.name ?? "";
          setFileName(nextFileName);
          onFileChange?.(nextFileName);
        }}
      />
      <button className="upload-trigger" type="button" onClick={() => inputRef.current?.click()}>点击上传</button>
      <small className="upload-hint">{hint}</small>
      {fileName && (
        <div className="upload-file-row">
          <FileText size={16} />
          <span>{fileName}</span>
          <button type="button" aria-label="移除文件" onClick={clearFile}><X size={16} /></button>
        </div>
      )}
    </div>
  );
}

type FormSelectProps = {
  id?: string;
  options: string[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
};

type SelectMenuPosition = { left: number; top: number; width: number };

function FormSelect({ id, options, defaultValue, value, onChange, placeholder = "请选择", ariaLabel, disabled = false }: FormSelectProps) {
  const [internalSelected, setInternalSelected] = useState(defaultValue ?? options[0] ?? "");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.indexOf(value ?? defaultValue ?? options[0] ?? "")));
  const [menuPosition, setMenuPosition] = useState<SelectMenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selected = value ?? internalSelected;

  const updateMenuPosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition({ left: rect.left, top: rect.bottom + 4, width: rect.width });
  };

  useEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const closeOnExternalPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("pointerdown", closeOnExternalPointerDown);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("pointerdown", closeOnExternalPointerDown);
    };
  }, [open]);

  const openMenu = () => {
    if (disabled || !options.length) return;
    updateMenuPosition();
    setActiveIndex(Math.max(0, options.indexOf(selected)));
    setOpen(true);
  };

  const moveActive = (offset: number) => {
    if (!options.length) return;
    setActiveIndex((current) => (current + offset + options.length) % options.length);
  };

  const selectOption = (option: string) => {
    if (value === undefined) setInternalSelected(option);
    onChange?.(option);
    setOpen(false);
  };

  return (
    <div
      className={`gkx-select ${open ? "is-open" : ""}`}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className="gkx-select-trigger"
        aria-label={ariaLabel}
        aria-controls={menuId}
        aria-activedescendant={open ? `${menuId}-option-${activeIndex}` : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu();
            else moveActive(event.key === "ArrowDown" ? 1 : -1);
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            if (!open) openMenu();
            setActiveIndex(event.key === "Home" ? 0 : Math.max(0, options.length - 1));
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!open) openMenu();
            else if (options[activeIndex]) selectOption(options[activeIndex]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      >
        <span className={selected ? "" : "is-placeholder"}>{selected || placeholder}</span>
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      {open && menuPosition && createPortal(
        <div
          id={menuId}
          ref={menuRef}
          className="gkx-select-menu"
          role="listbox"
          aria-label={ariaLabel}
          style={menuPosition}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <button
              id={`${menuId}-option-${index}`}
              type="button"
              role="option"
              aria-selected={selected === option}
              className={`${selected === option ? "active" : ""} ${activeIndex === index ? "is-active" : ""}`.trim()}
              key={option}
              onClick={() => {
                setActiveIndex(index);
                selectOption(option);
              }}
            >
              {option}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

type FormMultiSelectProps = Omit<FormSelectProps, "defaultValue" | "value" | "onChange"> & {
  value?: string[];
  onChange?: (value: string[]) => void;
};

function FormMultiSelect({ id, options, value, onChange, placeholder = "请选择", ariaLabel }: FormMultiSelectProps) {
  const [internalSelected, setInternalSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState<SelectMenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selected = value ?? internalSelected;
  const selectedText = selected.join("、");

  const updateMenuPosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenuPosition({ left: rect.left, top: rect.bottom + 4, width: rect.width });
  };

  useEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const closeOnExternalPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("pointerdown", closeOnExternalPointerDown);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("pointerdown", closeOnExternalPointerDown);
    };
  }, [open]);

  const openMenu = () => {
    if (!options.length) return;
    updateMenuPosition();
    setActiveIndex(Math.max(0, options.findIndex((option) => selected.includes(option))));
    setOpen(true);
  };

  const moveActive = (offset: number) => {
    if (!options.length) return;
    setActiveIndex((current) => (current + offset + options.length) % options.length);
  };

  const toggleOption = (option: string) => {
    const next = selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option];
    if (value === undefined) setInternalSelected(next);
    onChange?.(next);
  };

  return (
    <div
      className={`gkx-select ${open ? "is-open" : ""}`}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className="gkx-select-trigger"
        aria-label={ariaLabel}
        aria-controls={menuId}
        aria-activedescendant={open ? `${menuId}-option-${activeIndex}` : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) openMenu();
            else moveActive(event.key === "ArrowDown" ? 1 : -1);
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            if (!open) openMenu();
            setActiveIndex(event.key === "Home" ? 0 : Math.max(0, options.length - 1));
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (!open) openMenu();
            else if (options[activeIndex]) toggleOption(options[activeIndex]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      >
        <span className={selectedText ? "" : "is-placeholder"}>{selectedText || placeholder}</span>
        <ChevronDown aria-hidden="true" size={16} />
      </button>
      {open && menuPosition && createPortal(
        <div
          id={menuId}
          ref={menuRef}
          className="gkx-select-menu gkx-multiselect-menu"
          role="listbox"
          aria-label={ariaLabel}
          aria-multiselectable="true"
          style={menuPosition}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => {
            const isSelected = selected.includes(option);
            return (
              <button
                id={`${menuId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`${isSelected ? "is-selected" : ""} ${activeIndex === index ? "is-active" : ""}`.trim()}
                key={option}
                onClick={() => {
                  setActiveIndex(index);
                  toggleOption(option);
                }}
              >
                <i aria-hidden="true" />
                {option}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

function parseDateValue(value = "") {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3]) ? date : null;
}

function formatDateValue(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function calendarDates(viewDate: Date) {
  const firstDay = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const start = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1 - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}

function DateField({ id, value = "", onChange }: { id?: string; value?: string; onChange?: (value: string) => void }) {
  const selectedDate = parseDateValue(value);
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => selectedDate || new Date());
  const [menuPosition, setMenuPosition] = useState<SelectMenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const today = new Date();
  const todayValue = formatDateValue(today);
  const days = useMemo(() => calendarDates(viewDate), [viewDate]);

  const updateMenuPosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(280, rect.width);
    const panelHeight = 354;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const top = rect.bottom + 4 + panelHeight <= window.innerHeight ? rect.bottom + 4 : Math.max(8, rect.top - panelHeight - 4);
    setMenuPosition({ left, top, width });
  };

  const openMenu = () => {
    setViewDate(selectedDate || new Date());
    updateMenuPosition();
    setOpen(true);
  };

  const selectDate = (date: Date) => {
    onChange?.(formatDateValue(date));
    setViewDate(date);
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const closeOnExternalPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("pointerdown", closeOnExternalPointerDown);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("pointerdown", closeOnExternalPointerDown);
    };
  }, [open]);

  return (
    <span className={`date-field-control ${open ? "is-open" : ""}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className="date-field-trigger"
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => open ? setOpen(false) : openMenu()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) openMenu();
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      >
        <span className={value ? "" : "is-placeholder"}>{value || "年 / 月 / 日"}</span>
        <CalendarDays aria-hidden="true" size={16} />
      </button>
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          className="arco-date-picker-panel"
          role="dialog"
          aria-label="选择日期"
          style={menuPosition}
          onMouseDown={(event) => event.preventDefault()}
        >
          <div className="arco-date-picker-header">
            <button type="button" aria-label="上一月" onClick={() => setViewDate((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><ChevronLeft aria-hidden="true" size={16} /></button>
            <strong>{viewDate.getFullYear()}年{viewDate.getMonth() + 1}月</strong>
            <button type="button" aria-label="下一月" onClick={() => setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><ChevronRight aria-hidden="true" size={16} /></button>
          </div>
          <div className="arco-date-picker-week" aria-hidden="true">{["一", "二", "三", "四", "五", "六", "日"].map((day) => <span key={day}>{day}</span>)}</div>
          <div className="arco-date-picker-grid">
            {days.map((date) => {
              const dateValue = formatDateValue(date);
              const isOutside = date.getMonth() !== viewDate.getMonth();
              return (
                <button
                  type="button"
                  aria-label={`${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`}
                  aria-pressed={dateValue === value}
                  className={`${isOutside ? "is-outside" : ""} ${dateValue === todayValue ? "is-today" : ""} ${dateValue === value ? "is-selected" : ""}`.trim()}
                  key={dateValue}
                  onClick={() => selectDate(date)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
          <div className="arco-date-picker-footer"><button type="button" onClick={() => selectDate(new Date())}>今天</button></div>
        </div>,
        document.body,
      )}
    </span>
  );
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  const fieldId = useId();
  const control = isValidElement<{ id?: string }>(children) ? cloneElement(children, { id: fieldId }) : children;
  return <div className="form-field"><label className="form-field-label" htmlFor={fieldId}>{required && <em>*</em>}{label}</label>{control}</div>;
}

function ModalHeader({ title, subtitle, close }: { title: string; subtitle?: string; close: () => void }) {
  return <header className="modal-header"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" aria-label="关闭对话框" onClick={close}><X size={20} /></button></header>;
}

function Sidebar({ active, setActive, collapsed, setCollapsed }: { active: PageKey; setActive: (p: PageKey) => void; collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ 官方资产: true, 审核管理: true, 埋点管理: true });
  return (
    <aside className={`sidebar sidebar-text-nav ${collapsed ? "collapsed" : ""}`}>
      <div className="brand">
        <img src="./assets/gkx-logo.png" alt="国科信" />
        {!collapsed && <strong>门户后台管理系统</strong>}
      </div>
      <button className="sidebar-fold" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "展开侧栏" : "收起侧栏"}>
        <img src={collapsed ? "./assets/sidebar-collapsed.svg" : "./assets/sidebar-expanded.svg"} alt="" />
      </button>
      <nav aria-label="后台管理导航">
        {visibleNavSections.map((section) => (
          <div className="nav-section-block" key={section.label}>
            {section.items.map((item) => {
              const isLeafActive = item.key === active;
              const hasActiveChild = item.children?.some((child) => child.key === active) ?? false;
              const isOpen = expanded[item.label] ?? hasActiveChild;
              if (item.key) {
                return (
                  <button className={`group-button nav-leaf ${isLeafActive ? "active" : ""}`} aria-current={isLeafActive ? "page" : undefined} onClick={() => setActive(item.key!)} key={item.label}>
                    <span>{item.label}</span>
                  </button>
                );
              }
              return (
                <div className={`nav-group ${hasActiveChild ? "has-active" : ""}`} key={item.label}>
                  <button className="group-button nav-parent" aria-expanded={isOpen} aria-controls={`sidebar-children-${item.label}`} onClick={() => setExpanded({ ...expanded, [item.label]: !isOpen })}>
                    <span>{item.label}</span><ChevronDown aria-hidden="true" className={`nav-chevron ${isOpen ? "rotate" : ""}`} size={16} strokeWidth={1.2} />
                  </button>
                  {isOpen && <div className="group-children" id={`sidebar-children-${item.label}`}>{item.children?.map((child) => <button className={active === child.key ? "active" : ""} aria-current={active === child.key ? "page" : undefined} onClick={() => setActive(child.key)} key={child.key}>{child.label}</button>)}</div>}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

const otherAdminNotices = [
  { id: "report", title: "报告管理", summary: "报告审核", time: "2分钟前", page: "report-management", icon: FileBarChart },
  { id: "workflow", title: "审核管理", summary: "流程中心", time: "1小时前", page: "workflow-center", icon: ClipboardCheck },
  { id: "tracking", title: "埋点管理", summary: "埋点数据统计", time: "昨天", page: "event-dashboard", icon: Activity },
] as const;
const adminNoticeReadKey = "gkx-portal-admin:read-notices:v1";

function removeQueryParameter(name: string) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(name)) return;
  url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", url);
}

function AdminMessageCenter({ open, onToggle, onNavigate }: { open: boolean; onToggle: () => void; onNavigate: (page: PageKey) => void }) {
  const service = window.PortalSearchRecommend;
  const [notices, setNotices] = useState<ModerationNotification[]>([]);
  const [otherRead, setOtherRead] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(adminNoticeReadKey) || "[]");
      return Array.isArray(stored) ? stored.filter((value) => typeof value === "string") : [];
    } catch { return []; }
  });
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!service) return;
    const refresh = () => setNotices(service.getModerationNotifications());
    refresh();
    return service.subscribe(refresh);
  }, [service]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!panel.current?.contains(event.target as Node)) onToggle(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onToggle(); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open, onToggle]);
  function markOtherRead(ids: string[]) {
    const updated = [...new Set([...otherRead, ...ids])];
    setOtherRead(updated);
    try { localStorage.setItem(adminNoticeReadKey, JSON.stringify(updated)); } catch { /* Read state still works for this visit. */ }
  }
  const unread = notices.some((notice) => !notice.read) || otherAdminNotices.some((notice) => !otherRead.includes(notice.id));
  return <div ref={panel} className="popover-wrap">
    <button type="button" className="top-icon" aria-label="消息中心" title="消息中心" aria-expanded={open} aria-controls="admin-notifications" onClick={onToggle}><Bell size={19} />{unread && <i aria-hidden="true" />}</button>
    {open && <section id="admin-notifications" className="popover notification-pop cq-notifications" role="region" aria-label="消息中心">
      <header><b>消息中心</b><button type="button" disabled={!unread} onClick={() => {
        const ids = notices.filter((notice) => !notice.read).map((notice) => notice.id);
        if (ids.length) service.readModerationNotifications(ids);
        markOtherRead(otherAdminNotices.map((notice) => notice.id));
      }}>全部已读</button></header>
      <div className="cq-notification-list">
        {notices.map((notice) => <article key={notice.id} data-review-notice={notice.commentId} className="notice-item cq-notification">
          <span className="notice-icon n2"><ClipboardCheck size={16} /></span>
          <div className="cq-notice-text">
            <a href={`?page=audit-content&commentId=${encodeURIComponent(notice.commentId)}`} onClick={() => { if (!notice.read) service.readModerationNotifications([notice.id]); }}>
              <b>{notice.title}</b><p>{notice.summary}</p>
            </a><small>{reviewDate(notice.createdAt)}</small>
          </div>
          {notice.read ? <span className="cq-read-state">已读</span> : <button type="button" className="cq-mark-read" onClick={() => service.readModerationNotifications([notice.id])}>标为已读</button>}
        </article>)}
        {otherAdminNotices.map(({ id, title, summary, time, page, icon: Icon }, index) => <article key={id} className="notice-item cq-notification">
          <span className={`notice-icon n${index + 1}`}><Icon size={16} /></span>
          <div className="cq-notice-text"><button type="button" onClick={() => { markOtherRead([id]); onToggle(); onNavigate(page); }}><b>{title}</b><p>{summary}</p></button><small>{time}</small></div>
          {otherRead.includes(id) && <span className="cq-read-state">已读</span>}
        </article>)}
      </div>
    </section>}
  </div>;
}

function TopBar({ collapsed, onMenu, onSearch, onNavigate }: { collapsed: boolean; onMenu: () => void; onSearch: () => void; onNavigate: (page: PageKey) => void }) {
  const [notifications, setNotifications] = useState(() => new URLSearchParams(window.location.search).get("panel") === "messages");
  const [profile, setProfile] = useState(false);
  return (
    <header className={`topbar ${collapsed ? "wide" : ""}`}>
      <button type="button" className="mobile-menu" aria-label="打开后台导航" onClick={onMenu}><Menu size={20} aria-hidden="true" /></button>
      <button className="global-search" onClick={onSearch}><span>搜索菜单</span><kbd>⌘ K</kbd></button>
      <div className="top-actions">
        <button className="top-link"><MessageSquareMore size={16} /><span>帮助</span></button>
        <button className="top-link"><LayoutGrid size={16} /><span>应用</span></button>
        <AdminMessageCenter open={notifications} onToggle={() => {
          if (notifications) removeQueryParameter("panel");
          setNotifications(!notifications); setProfile(false);
        }} onNavigate={onNavigate} />
        <div className="popover-wrap">
          <button className="profile-button" onClick={() => { setProfile(!profile); setNotifications(false); }}><img src="./assets/user-avatar.png" alt="系统管理员" /><b>系统管理员</b><ChevronDown size={12} /></button>
          {profile && <div className="popover profile-pop"><button><CircleUserRound size={16} />个人中心</button><button><LockKeyhole size={16} />修改密码</button><i /><button className="logout"><LogOut size={16} />退出登录</button></div>}
        </div>
      </div>
    </header>
  );
}

const officialAssetControls = { Button, DataTable, ActionLinks, StatusTag, FormField, ModalHeader };
export type OfficialAssetControls = typeof officialAssetControls;

export default function App() {
  const isPortalEmbedded = window.parent !== window && new URLSearchParams(window.location.search).get("embed") === "portal";
  const [active, setActive] = useState<PageKey>(readStoredActivePage);
  const [assetLibraries, setAssetLibraries] = useState(officialLibraries);
  const [assetTemplates, setAssetTemplates] = useState(officialTemplates);
  const [assetLibraryId, setAssetLibraryId] = useState<string | null>(null);
  const assetLibrary = assetLibraries.find((library) => library.id === assetLibraryId);
  const assetLibraryOpen = active === "official-knowledge" && assetLibrary;
  const [reportOperationRecordsOpen, setReportOperationRecordsOpen] = useState(readStoredReportOperationRecordsOpen);
  const [auditReportHistoryOpen, setAuditReportHistoryOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [formWorkspaceOpen, setFormWorkspaceOpen] = useState(false);
  const [formCenterVersion, setFormCenterVersion] = useState(0);
  const [modal, setModal] = useState<{ type: ModalType; mode: ModalMode; payload: ModalPayload; onConfirm?: () => void; onSave?: ModalSave }>({ type: null, mode: "create", payload: {} });
  const [command, setCommand] = useState(false);
  const [feedbackNotices, setFeedbackNotices] = useState<FeedbackNotice[]>([]);
  const feedbackId = useRef(0);
  const dismissFeedback = useCallback((id: number) => setFeedbackNotices((notices) => notices.filter((notice) => notice.id !== id)), []);
  const notify = useCallback<Notify>((message, tone = "success") => {
    const id = ++feedbackId.current;
    setFeedbackNotices((notices) => [...notices.slice(-2), { id, message, tone }]);
    window.setTimeout(() => dismissFeedback(id), tone === "warning" || tone === "error" ? 4500 : 3000);
  }, [dismissFeedback]);
  useEffect(() => {
    if (active !== "form-center") setFormWorkspaceOpen(false);
    if (active !== "report-management") setReportOperationRecordsOpen(false);
    if (active !== "audit-content") setAuditReportHistoryOpen(false);
  }, [active]);
  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, active);
    } catch {
      // Keep navigation usable when browser storage is unavailable.
    }
  }, [active]);
  useEffect(() => {
    try {
      window.localStorage.setItem(REPORT_OPERATION_RECORDS_STORAGE_KEY, String(reportOperationRecordsOpen));
    } catch {
      // Keep navigation usable when browser storage is unavailable.
    }
  }, [reportOperationRecordsOpen]);
  const currentTitle = pageLabels[active];
  const breadcrumbSection = breadcrumbSections[active];
  const breadcrumbParent = breadcrumbParents[active];
  const breadcrumbParentTarget = breadcrumbParentTargets[active];
  const openModal: OpenModal = (type, options = {}) => setModal({
    type,
    mode: options.mode ?? "create",
    payload: options.payload ?? {},
    onConfirm: options.onConfirm,
    onSave: options.onSave,
  });
  const go = (key: PageKey) => {
    if (key === "report-management") setReportOperationRecordsOpen(false);
    if (key === "audit-content") setAuditReportHistoryOpen(false);
    setActive(key);
    setAssetLibraryId(null);
    setMobileOpen(false);
  };
  const returnToReportManagement = () => setReportOperationRecordsOpen(false);
  const returnToAuditReports = () => setAuditReportHistoryOpen(false);
  const returnToFormCenter = () => {
    setFormWorkspaceOpen(false);
    setFormCenterVersion((version) => version + 1);
    go("form-center");
  };
  const page = useMemo(() => {
    if (active === "report-management") return reportOperationRecordsOpen
      ? <ReportOperationRecords />
      : <ReportManagement openModal={openModal} notify={notify} onOpenOperationRecords={() => setReportOperationRecordsOpen(true)} />;
    if (active === "announcement-management") return <AnnouncementManagement openModal={openModal} notify={notify} />;
    if (active === "official-knowledge" || active === "official-templates") return (
      <OfficialAssets
        key={active} mode={active} ui={officialAssetControls}
        libraries={assetLibraries} setLibraries={setAssetLibraries} templates={assetTemplates} setTemplates={setAssetTemplates}
        library={assetLibrary} openLibrary={setAssetLibraryId} notify={notify}
      />
    );
    if (active === "workflow-center") return <WorkflowCenter openModal={openModal} notify={notify} />;
    if (active === "form-center") return <FormCenter key={formCenterVersion} openModal={openModal} notify={notify} onWorkspaceChange={setFormWorkspaceOpen} />;
    if (active === "audit-content") return <AuditContent historyOpen={auditReportHistoryOpen} onOpenHistory={() => setAuditReportHistoryOpen(true)} notify={notify} />;
    if (active === "event-info") return <EventTracking key="event-info" initialTab="info" openModal={openModal} />;
    if (active === "event-dashboard") return <EventTracking key="event-dashboard" initialTab="stats" openModal={openModal} />;
    if (active === "message-code-management") return <MessageCodeManagement openModal={openModal} notify={notify} />;
    if (active === "org-management" || active === "user-management") return <UserManagement openModal={openModal} notify={notify} />;
    if (active === "role-management") return <RoleManagement openModal={openModal} onPermissionConfig={() => go("permission-config")} />;
    if (active === "page-management") return <PageManagement openModal={openModal} notify={notify} />;
    if (active === "resource-management") return <ResourceManagement openModal={openModal} notify={notify} />;
    return <PermissionConfig notify={notify} />;
  }, [active, auditReportHistoryOpen, formCenterVersion, reportOperationRecordsOpen, assetLibraries, assetTemplates, assetLibrary, notify]);
  return (
    <div className={`app-shell${collapsed ? " is-sidebar-collapsed" : ""}${isPortalEmbedded ? " is-portal-embedded" : ""}`}>
      <div className={mobileOpen ? "mobile-sidebar open" : "mobile-sidebar"}><Sidebar active={active} setActive={go} collapsed={collapsed} setCollapsed={setCollapsed} /></div>
      {mobileOpen && <button className="mobile-overlay" onClick={() => setMobileOpen(false)} aria-label="关闭导航" />}
      <TopBar onNavigate={go} collapsed={collapsed} onMenu={() => setMobileOpen(!mobileOpen)} onSearch={() => setCommand(true)} />
      <main className={collapsed ? "main collapsed" : "main"}>
        <div className={`page-heading ${(active === "report-management" && reportOperationRecordsOpen) || (active === "audit-content" && auditReportHistoryOpen) || assetLibraryOpen ? "has-back-action" : ""}`}>
          {active === "report-management" && reportOperationRecordsOpen && (
            <button type="button" className="breadcrumb-back" onClick={returnToReportManagement}><ChevronLeft aria-hidden="true" size={16} />返回</button>
          )}
          {active === "audit-content" && auditReportHistoryOpen && (
            <button type="button" className="breadcrumb-back" onClick={returnToAuditReports}><ChevronLeft aria-hidden="true" size={16} />返回</button>
          )}
          {assetLibraryOpen && (
            <button type="button" className="breadcrumb-back" onClick={() => setAssetLibraryId(null)}><ChevronLeft aria-hidden="true" size={16} />返回</button>
          )}
          <nav className="breadcrumb" aria-label="面包屑">
            {active === "report-management" && reportOperationRecordsOpen ? (
              <>
                <button type="button" className="breadcrumb-link" onClick={returnToReportManagement}>报告管理</button>
                <span className="breadcrumb-separator" aria-hidden="true">/</span>
                <span className="breadcrumb-current" aria-current="page">操作记录</span>
              </>
            ) : active === "audit-content" && auditReportHistoryOpen ? (
              <>
                <span className="breadcrumb-section">审核管理</span>
                <span className="breadcrumb-separator" aria-hidden="true">/</span>
                <button type="button" className="breadcrumb-link" onClick={returnToAuditReports}>评论审核</button>
                <span className="breadcrumb-separator" aria-hidden="true">/</span>
                <span className="breadcrumb-current" aria-current="page">历史审核记录</span>
              </>
            ) : (
              <>
                {active !== "report-management" && <><span className="breadcrumb-section">{breadcrumbSection}</span><span className="breadcrumb-separator" aria-hidden="true">/</span></>}
                {breadcrumbParent && breadcrumbParentTarget && (
                  <>
                    <button type="button" className="breadcrumb-link" onClick={() => go(breadcrumbParentTarget)}>{breadcrumbParent}</button>
                    <span className="breadcrumb-separator" aria-hidden="true">/</span>
                  </>
                )}
                {assetLibraryOpen ? (
                  <>
                    <button type="button" className="breadcrumb-link" onClick={() => setAssetLibraryId(null)}>{currentTitle}</button>
                    <span className="breadcrumb-separator" aria-hidden="true">/</span>
                    <span className="breadcrumb-current" aria-current="page">{assetLibraryOpen.name}</span>
                  </>
                ) : active === "form-center" && formWorkspaceOpen ? (
                  <>
                    <button type="button" className="breadcrumb-link" onClick={returnToFormCenter}>{currentTitle}</button>
                    <span className="breadcrumb-separator" aria-hidden="true">/</span>
                    <span className="breadcrumb-current" aria-current="page">表单设计器</span>
                  </>
                ) : (
                  <span className="breadcrumb-current" aria-current="page">{currentTitle}</span>
                )}
              </>
            )}
          </nav>
        </div>
        <div className="page-content">
          <div className="page-body">{page}</div>
        </div>
      </main>
      <Modal type={modal.type} mode={modal.mode} payload={modal.payload} onConfirm={modal.onConfirm} onSave={modal.onSave} notify={notify} close={() => setModal({ type: null, mode: "create", payload: {} })} />
      <FeedbackToasts notices={feedbackNotices} onDismiss={dismissFeedback} />
      {command && <div className="modal-backdrop command-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setCommand(false)}><div className="command-box"><label><input autoFocus placeholder="搜索菜单…" /><kbd>ESC</kbd></label><p>快速导航</p><div>{allMenuItems.map(item => <button key={item.key} onClick={() => { go(item.key); setCommand(false); }}><span><LayoutGrid size={16} />{item.label}</span><small>菜单 <ChevronRight size={14} /></small></button>)}</div></div></div>}
    </div>
  );
}
