import { useState, useEffect, useMemo, useRef, Fragment } from "react";
import {
  BookOpen,
  LayoutDashboard,
  NotebookPen,
  Layers,
  ScanLine,
  FolderClock,
  ChartNoAxesCombined,
  Search,
  ChevronRight,
  ArrowUpRight,
  Plus,
  Check,
  Clock3,
  ArrowRight,
  Upload,
  Download,
  X,
  Filter,
  RotateCcw,
  GitCompareArrows,
  ShieldCheck,
  TriangleAlert,
  Target,
  CalendarDays,
  FileText,
  CheckCheck,
  Save,
  Copy,
  LoaderCircle,
  Menu,
  Settings2,
  Sigma,
  Bookmark,
  ChevronsUpDown,
  SkipForward,
  LockKeyhole,
  ChevronDown,
  LogOut,
  LogIn,
} from "lucide-react";
import katex from "katex";
import seed from "./data/seed.json";
import { apiFetch, BASE } from "./api";

function safeLink(value: string) {
  if (/^\/(?!\/)/.test(value || ""))
    return value.startsWith(BASE + "/") ? value : BASE + value;
  return /^https?:\/\//.test(value || "") ? value : undefined;
}

type Question = (typeof seed.questions)[number];
type Entry = {
  id: number;
  kind: string;
  entity: string;
  payload: any;
  createdAt: string;
};
type View = "desk" | "mistakes" | "topics" | "verify" | "files" | "stats";
const nav = [
  { id: "desk", name: "刷题工作台", icon: LayoutDashboard },
  { id: "mistakes", name: "我的错题本", icon: NotebookPen },
  { id: "topics", name: "专题索引", icon: Layers },
  { id: "verify", name: "独立核对", icon: ScanLine },
  { id: "files", name: "资料与版本", icon: FolderClock },
  { id: "stats", name: "学习统计", icon: ChartNoAxesCombined },
];
const coreTopics = [
  {
    name: "条件概率",
    formula: "P(A|B)",
    hint: "先确定条件，再找样本空间",
    terms: ["条件概率", "条件分布", "条件密度"],
  },
  {
    name: "随机变量分布",
    formula: "F_X(x)",
    hint: "从取值范围到分布函数",
    terms: ["分布", "随机变量", "密度"],
  },
  {
    name: "全概率公式",
    formula: "∑ P(Bᵢ)P(A|Bᵢ)",
    hint: "划分完整，条件概率逐项求和",
    terms: ["全概率"],
  },
  {
    name: "积分",
    formula: "∫ f(x) dx",
    hint: "画区域、定边界、再计算",
    terms: ["积分", "密度", "连续", "期望"],
  },
  {
    name: "尾概率",
    formula: "P(X > x)",
    hint: "先写尾事件，留意离散下标",
    terms: ["尾", "最值", "最大", "最小", "次序"],
  },
];
const date = (v: string) =>
  new Date(v).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const day = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
function MathText({
  text = "",
  ready = false,
}: {
  text?: string;
  ready?: boolean;
}) {
  return (
    <div className="math-text">
      {String(text)
        .replace(/\\\[([\s\S]*?)\\\]/g, (_, v) => "$$" + v + "$$")
        .replace(/\\\(([\s\S]*?)\\\)/g, (_, v) => "$" + v + "$")
        .split(/(\$\$[\s\S]*?\$\$|\$[^$]*?\$)/g)
        .map((part, i) => {
          if (part.startsWith("$") && part.endsWith("$")) {
            const block = part.startsWith("$$");
            const expr = part.slice(block ? 2 : 1, block ? -2 : -1);
            let html = "";
            try {
              if (ready)
                html = katex.renderToString(expr, {
                  throwOnError: false,
                  displayMode: block,
                  trust: false,
                  strict: false,
                });
            } catch {}
            return html ? (
              <span
                key={i}
                className={block ? "formula-block" : ""}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <span key={i} className="formula-raw">
                {expr}
              </span>
            );
          }
          return <Fragment key={i}>{part}</Fragment>;
        })}
    </div>
  );
}
function Pill({
  children,
  tone = "gray",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"pill " + tone}>{children}</span>;
}
function Empty({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <BookOpen size={30} />
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Diff({
  left,
  right,
  ready,
}: {
  left: any;
  right: any;
  ready: boolean;
}) {
  const fields = [
    ["statement", "题目"],
    ["answer", "答案"],
    ["derivation", "完整推导"],
    ["pitfall", "易错点"],
    ["assumption", "解题约定"],
    ["status", "核实状态"],
  ];
  return (
    <div className="diff-table">
      {fields.map(([key, label]) => (
        <div className="diff-row" key={key}>
          <div className="diff-label">
            {label}
            {String(left[key] || "") !== String(right[key] || "") && (
              <Pill tone="amber">有差异</Pill>
            )}
          </div>
          <div className={left[key] !== right[key] ? "diff-old" : ""}>
            <MathText text={left[key] || "—"} ready={ready} />
          </div>
          <div className={left[key] !== right[key] ? "diff-new" : ""}>
            <MathText text={right[key] || "—"} ready={ready} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Home({
  user,
  onLogout,
  onAuth,
}: {
  user: { username: string } | null;
  onLogout: () => void;
  onAuth: () => void;
}) {
  const [view, setView] = useState<View>("desk"),
    [events, setEvents] = useState<Entry[]>([]),
    [sync, setSync] = useState("正在连接"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState(""),
    [mathReady] = useState(true),
    [mobileNav, setMobileNav] = useState(false);
  const [year, setYear] = useState("全部年份"),
    [type, setType] = useState("全部题型"),
    [topic, setTopic] = useState("全部知识点"),
    [query, setQuery] = useState(""),
    [progress, setProgress] = useState("全部进度"),
    [hideFamiliar, setHideFamiliar] = useState(true);
  const drawerBody = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null),
    [reveal, setReveal] = useState(false),
    [tab, setTab] = useState("answer"),
    [draft, setDraft] = useState(""),
    [note, setNote] = useState(""),
    [mistake, setMistake] = useState("概念理解"),
    [started, setStarted] = useState(Date.now()),
    [nextDays, setNextDays] = useState("1");
  useEffect(() => {
    drawerBody.current?.scrollTo({ top: 0 });
  }, [selected]);
  const [modal, setModal] = useState<"version" | "compare" | "goal" | null>(
      null,
    ),
    [versionForm, setVersionForm] = useState<any>({}),
    [compareA, setCompareA] = useState("0"),
    [compareB, setCompareB] = useState("1"),
    [goal, setGoal] = useState("5");
  const [verifyQuestion, setVerifyQuestion] = useState(""),
    [verifyDerivation, setVerifyDerivation] = useState(""),
    [verifyAnswer, setVerifyAnswer] = useState(""),
    [verifyEvidence, setVerifyEvidence] = useState(""),
    [verifyStatus, setVerifyStatus] = useState("待核实"),
    [verifyRelated, setVerifyRelated] = useState(""),
    [verifyFile, setVerifyFile] = useState<any>(null),
    [verifyConclusion, setVerifyConclusion] = useState(""),
    [showReference, setShowReference] = useState(false);
  const [docTitle, setDocTitle] = useState(""),
    [docCategory, setDocCategory] = useState("整理资料"),
    [docVersion, setDocVersion] = useState(""),
    [docText, setDocText] = useState(""),
    [docNote, setDocNote] = useState(""),
    [docFile, setDocFile] = useState<any>(null),
    [docSeries, setDocSeries] = useState("new"),
    [activeDoc, setActiveDoc] = useState<any>(null),
    [docCompare, setDocCompare] = useState<any>(null),
    [docCompareA, setDocCompareA] = useState("0"),
    [docCompareB, setDocCompareB] = useState("1");
  const [issueOpen, setIssueOpen] = useState<any>(null),
    [issueEvidence, setIssueEvidence] = useState(""),
    [issueStatus, setIssueStatus] = useState("待核实");
  useEffect(() => {
    let alive = true;
    if (user)
      apiFetch("/api/workspace")
        .then(async (r) => {
          const data: any = await r.json();
          if (!r.ok) throw new Error(data.error);
          if (alive) {
            setEvents(data.events);
            setSync("已同步");
          }
        })
        .catch((e) => {
          if (alive) {
            setSync("尚未同步");
            setError(e.message);
          }
        });
    if (!user) setSync("浏览模式");
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const versions = events.filter((e) => e.kind === "version");
  const questions = useMemo(() => {
    const map = new Map<string, Question>(seed.questions.map((q) => [q.id, q]));
    for (const e of versions)
      map.set(e.entity, {
        ...(map.get(e.entity) || {}),
        ...e.payload,
        id: e.entity,
      } as Question);
    return [...map.values()];
  }, [events]);
  const attempts = events.filter((e) => e.kind === "attempt"),
    reviews = events.filter((e) => e.kind === "review");
  const latest = new Map<string, Entry>();
  attempts.forEach((a) => latest.set(a.entity, a));
  const familiarIds = new Set<string>();
  for (const e of events) {
    if (e.kind === "familiar") {
      if (e.payload.familiar) familiarIds.add(e.entity);
      else familiarIds.delete(e.entity);
    } else if (e.kind === "attempt") familiarIds.delete(e.entity);
  }
  const completed = latest.size,
    correct = attempts.filter((a) => a.payload.result === "正确").length,
    rate = attempts.length
      ? Math.round((correct / attempts.length) * 100)
      : null;
  const wrongIds = new Set(
    [...latest.values()]
      .filter((a) => a.payload.result !== "正确" && !familiarIds.has(a.entity))
      .map((a) => a.entity),
  );
  const dueIds = new Set(
    [...latest.values()]
      .filter(
        (a) =>
          !familiarIds.has(a.entity) &&
          a.payload.reviewAt &&
          a.payload.reviewAt <= day(),
      )
      .map((a) => a.entity),
  );
  const q = questions.find((q) => q.id === selected);
  const filters = (q: Question) => {
    const a = latest.get(q.id);
    return (
      (year === "全部年份" || String(q.year) === year) &&
      (type === "全部题型" || q.type === type) &&
      (topic === "全部知识点" ||
        q.tags.includes(topic) ||
        q.chapter === topic) &&
      (!hideFamiliar || progress === "已熟悉" || !familiarIds.has(q.id)) &&
      (progress === "全部进度" ||
        (progress === "未做" && !a && !familiarIds.has(q.id)) ||
        (progress === "已完成" && !!a) ||
        (progress === "待复习" && dueIds.has(q.id)) ||
        (progress === "已熟悉" && familiarIds.has(q.id))) &&
      (!query ||
        [q.id, q.number, q.statement, q.topic, q.method]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()))
    );
  };
  const filtered = questions
    .filter(filters)
    .filter((q) => view !== "mistakes" || wrongIds.has(q.id));
  const questionVersions = q
    ? [
        {
          ...(seed.questions.find((v) => v.id === q.id) || q),
          label: "v1.0 · 初始示例",
          status: "示例或用户录入",
          createdAt: "2026-12-25T00:00:00Z",
        },
        ...versions
          .filter((v) => v.entity === q.id)
          .map((v, i) => ({
            ...v.payload,
            label: `v${i + 2} · ${v.payload.label || "修订"}`,
            createdAt: v.createdAt,
          })),
      ]
    : [];
  const issues = seed.issues.map((issue) => {
    const updates = events.filter(
      (e) => e.kind === "issue" && e.entity === issue["项目ID"],
    );
    return { ...issue, ...updates.at(-1)?.payload };
  });
  const pending = issues.filter((i: any) => i.status !== "已核实").length;
  const docs = useMemo(() => {
    const all: any[] = seed.documents.map((d) => ({
      ...d,
      entity: d.id,
      createdAt: "2026-12-25T00:00:00Z",
    }));
    events
      .filter((e) => e.kind === "document")
      .forEach((e) =>
        all.push({
          ...e.payload,
          entity: e.entity,
          createdAt: e.createdAt,
          id: "event-" + e.id,
        }),
      );
    return all;
  }, [events]);
  const docLatest = [...new Map(docs.map((d) => [d.entity, d])).values()];
  const todayAttempts = attempts.filter(
    (a) =>
      new Date(a.createdAt).toLocaleDateString("sv-SE", {
        timeZone: "Asia/Shanghai",
      }) === day(),
  ).length;
  const dailyGoal = Number(
    events.filter((e) => e.kind === "goal").at(-1)?.payload.count || 5,
  );
  const topicStats = [...new Set(questions.flatMap((q) => q.tags))]
    .filter(Boolean)
    .map((t) => {
      const ids = new Set(
          questions.filter((q) => q.tags.includes(t)).map((q) => q.id),
        ),
        aa = attempts.filter((a) => ids.has(a.entity));
      return {
        name: t,
        total: ids.size,
        done: [...latest.keys()].filter((i) => ids.has(i)).length,
        attempts: aa.length,
        wrong: aa.filter((a) => a.payload.result !== "正确").length,
        rate: aa.length
          ? Math.round(
              (aa.filter((a) => a.payload.result === "正确").length /
                aa.length) *
                100,
            )
          : null,
      };
    })
    .sort(
      (a, b) =>
        b.wrong / (b.attempts || 1) - a.wrong / (a.attempts || 1) ||
        b.attempts - a.attempts,
    );
  const [newQuestionForm, setNewQuestionForm] = useState({
    year: String(new Date().getFullYear()),
    number: "1",
    type: "解答题",
    topic: "条件概率",
    points: "10",
  });
  async function addToBank() {
    if (!verifyQuestion.trim()) {
      setToast("请填写题目文字后加入题库");
      return;
    }
    const y = Number(newQuestionForm.year),
      n = Number(newQuestionForm.number),
      p = Number(newQuestionForm.points);
    if (
      !Number.isInteger(y) || y < 1900 ||
      y > 2100 ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > 50 ||
      p < 0 ||
      p > 30
    ) {
      setToast("请检查年份、题号和分值");
      return;
    }
    const entity = "CUSTOM-" + crypto.randomUUID();
    if (
      await save("version", entity, {
        id: entity,
        year: y,
        number: n,
        type: newQuestionForm.type,
        points: p,
        chapter: "自行补充题目",
        topic: newQuestionForm.topic,
        tags: [newQuestionForm.topic],
        difficulty: "未标定",
        method: "自行录入 / 待补充",
        source: "用户上传",
        sourceUrl: verifyFile?.url || "",
        sourcePosition: "用户上传或粘贴材料",
        sourceLevel: "用户提供；待核实",
        statement: verifyQuestion,
        answer: verifyAnswer || "待独立求解",
        derivation: verifyConclusion || "待补充完整推导",
        pitfall: "待复盘补充",
        assumption: "",
        related: verifyRelated,
        relationReason: "用户主动关联",
        status: "待核实",
        audit: "用户录入 / 待核实",
        statementStatus: "用户录入，待逐符号核对",
        answerStatus: "待独立核对",
        label: "自行补充题目",
        evidence: verifyEvidence,
        file: verifyFile,
      })
    ) {
      setToast("已加入题库，保留待核实状态");
      navigate("desk");
      openQuestion(entity);
    }
  }

  async function save(kind: string, entity: string, payload: any) {
    setBusy(true);
    try {
      const r = await apiFetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, entity, payload }),
      });
      const data: any = await r.json();
      if (!r.ok) throw new Error(data.error);
      setEvents((es) => [...es, data]);
      setSync("已同步");
      setError("");
      return true;
    } catch (e: any) {
      setToast(e.message || "保存失败，请重试");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function openQuestion(id: string) {
    setSelected(id);
    setReveal(false);
    setDraft("");
    setNote("");
    setTab("answer");
    setStarted(Date.now());
    setNextDays("1");
  }
  function navigate(v: View) {
    setView(v);
    setMobileNav(false);
    setQuery("");
    setYear("全部年份");
    setType("全部题型");
    setTopic("全部知识点");
    setProgress("全部进度");
  }
  async function markFamiliar(familiar: boolean) {
    if (!q) return;
    const ordered = [...filtered].sort(
        (a, b) => b.year - a.year || a.number - b.number,
      ),
      index = ordered.findIndex((item) => item.id === q.id);
    const next = [
      ...ordered.slice(index + 1),
      ...ordered.slice(0, Math.max(index, 0)),
    ].find((item) => item.id !== q.id && !familiarIds.has(item.id));
    if (await save("familiar", q.id, { familiar })) {
      if (familiar) {
        if (next) openQuestion(next.id);
        else setSelected(null);
        setToast(
          next
            ? "已标记熟悉，已切换到下一题"
            : "已标记熟悉，当前筛选下没有其他待练题目",
        );
      } else setToast("已取消熟悉标记，可以重新练习");
    }
  }
  async function record(result: string) {
    if (!q) return;
    const reviewAt = new Date();
    reviewAt.setDate(reviewAt.getDate() + Number(nextDays));
    if (
      await save("attempt", q.id, {
        result,
        draft,
        note,
        mistake: result === "正确" ? "" : mistake,
        seconds: Math.round((Date.now() - started) / 1000),
        reviewAt: reviewAt.toLocaleDateString("sv-SE", {
          timeZone: "Asia/Shanghai",
        }),
        answerVersion: questionVersions.at(-1)?.label || "v1.0",
      })
    ) {
      setToast("本次作答已保存，复习日期已更新");
    }
  }
  async function upload(file: File, target: "verify" | "doc") {
    setBusy(true);
    try {
      const f = new FormData();
      f.append("file", file);
      const r = await apiFetch("/api/files", { method: "POST", body: f });
      const data: any = await r.json();
      if (!r.ok) throw new Error(data.error);
      target === "verify" ? setVerifyFile(data) : setDocFile(data);
      if (/\.(txt|md|csv|json)$/i.test(file.name)) {
        const text = await file.text();
        target === "verify" ? setVerifyQuestion(text) : setDocText(text);
      }
      if (target === "doc" && !docTitle) setDocTitle(file.name);
      setToast("文件已上传。图片和PDF请补充题目文字后核对。");
    } catch (e: any) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  }
  function downloadJson() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "probability-workbench-v1",
            exportedAt: new Date().toISOString(),
            questions,
            events,
            issues,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = "概率刷题工作台备份-" + day() + ".json";
    a.click();
    URL.revokeObjectURL(u);
  }
  async function copyPrompt() {
    if (!verifyQuestion.trim() && !verifyFile) {
      setToast("请先粘贴题目或上传文件");
      return;
    }
    const prompt = `请独立核对以下概率题。先仅依据题面独立求解，写完整条件、取值范围、全概率求和下标、积分区域及结果；完成后再与我的推导对比，指出第一处错误和正确改法。不要把通常约定当作题目已知，证据不足保持“待核实”。请输出：独立答案、完整推导、易错点、与原解差异、结论及依据。\n\n题目：\n${verifyQuestion || "见我另行附上的原题文件"}\n\n我的推导（仅在独立解完后对比）：\n${verifyDerivation || "未提供"}\n\n关联题号：${verifyRelated || "未关联"}\n附件：${verifyFile?.name || "无"}（文件需要另行附上，链接不代替附件）`;
    try {
      await navigator.clipboard.writeText(prompt);
      setToast("核对提示词已复制，可粘贴到ChatGPT；附件需一并附上。");
    } catch {
      setVerifyEvidence(prompt);
      setToast("浏览器不支持复制，提示词已放入依据框，可手动复制。");
    }
  }
  function startVersion() {
    if (!q) return;
    setVersionForm({
      ...q,
      label: "修订答案与推导",
      status: (q as any).status || "待核实",
      evidence: "",
    });
    setModal("version");
  }
  const activeName = nav.find((n) => n.id === view)?.name;
  return (
    <div className="app-shell">
      {mobileNav && (
        <button
          className="nav-scrim"
          aria-label="关闭导航"
          onClick={() => setMobileNav(false)}
        />
      )}
      <aside className={"sidebar " + (mobileNav ? "mobile-open" : "")}>
        <div className="brand">
          <span className="brand-mark">
            <Sigma size={26} />
          </span>
          <div>
            <b>概率研习室</b>
            <span>开源概率学习平台</span>
          </div>
        </div>
        <div className="nav-caption">我的学习空间</div>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              className={view === n.id ? "active" : ""}
              onClick={() => navigate(n.id as View)}
            >
              <n.icon size={19} />
              <span>{n.name}</span>
              {n.id === "mistakes" && wrongIds.size > 0 && (
                <small>{wrongIds.size}</small>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-collection">
          <span className="nav-caption">原创练习集</span>
          <div className="collection-icon">
            <BookOpen size={19} />
            <span>
              数学 · 概率统计<small>原创示例，自由扩展</small>
            </span>
          </div>
          <div className="collection-track">
            <i style={{ width: (completed / questions.length) * 100 + "%" }} />
          </div>
          <p>
            {completed} / {questions.length} 题已完成
          </p>
        </div>
        <div className="sidebar-bottom">
          <BookOpen size={15} />
          <span>以做题为主，重点复盘错题。</span>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="top-identity">
            <button
              className="mobile-toggle"
              onClick={() => setMobileNav(!mobileNav)}
              aria-label={mobileNav ? "关闭导航" : "打开导航"}
              aria-expanded={mobileNav}
            >
              <Menu size={20} />
            </button>
            <b>概率研习室</b>
            <span>PROBABILITY LAB · OPEN EDITION</span>
          </div>
          <div className="top-actions">
            <span
              className="privacy-pill"
              title="个人学习记录仅本人可访问；公开题库可供所有访客浏览"
            >
              <LockKeyhole size={12} />
              <span className="privacy-scope">学习记录</span>仅本人可访问
            </span>
            <details className="account-menu">
              <summary aria-label="账号与备份">
                <span className="avatar">
                  {user?.username.slice(0, 1).toUpperCase() || "访"}
                </span>
                <ChevronDown size={12} />
              </summary>
              <div className="account-popover">
                <b>{user?.username || "访客浏览"}</b>
                <p>
                  {user ? "学习记录按账号独立保存" : "登录后保存你的学习记录"}
                </p>
                <button onClick={user ? onLogout : onAuth}>
                  {user ? <LogOut size={15} /> : <LogIn size={15} />}{" "}
                  {user ? "退出登录" : "登录 / 注册"}
                </button>
                <label className="button small backup-import">
                  <Upload size={15} />
                  导入旧记录
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={busy || !user}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 10 * 1024 * 1024) {
                        setToast("备份文件不能超过10 MB");
                        return;
                      }
                      setBusy(true);
                      try {
                        const body = JSON.parse(await file.text());
                        const r = await apiFetch("/api/import", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify(body),
                        });
                        const data = await r.json();
                        if (!r.ok) throw new Error(data.error);
                        setEvents(data.events);
                        setToast(
                          `已导入 ${data.imported} 条记录，重复记录已略过；旧附件需重新上传`,
                        );
                      } catch (err: any) {
                        setToast(err.message || "导入失败");
                      } finally {
                        setBusy(false);
                        e.target.value = "";
                      }
                    }}
                  />
                </label>
                <button onClick={downloadJson}>
                  <Download size={15} />
                  导出备份
                </button>
              </div>
            </details>
          </div>
        </header>
        <main>
          {error && (
            <div className="connection-error">
              <TriangleAlert size={17} />
              <span>{error} 当前可浏览题库，保存需连接成功。</span>
              <button className="text-link" onClick={onAuth}>
                登录 / 注册
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <div className="page-meta">
                <span>{activeName}</span>
                <span aria-hidden="true">/</span>
                <time dateTime={day()}>
                  {new Date().toLocaleDateString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                    month: "long",
                    day: "numeric",
                  })}
                </time>
                <span className="sync-status">
                  <i className={sync === "已同步" ? "ok" : ""} />
                  {user ? sync : "浏览模式 · 登录后同步记录"}
                </span>
              </div>
              <h1>{view === "desk" ? "今天，从一道题开始。" : activeName}</h1>
              <p>
                {view === "desk"
                  ? "先独立做题，再对照推导。把做错的地方，变成下一次的得分点。"
                  : view === "mistakes"
                    ? "从第一处错误开始复盘，让每次重做都有依据。"
                    : view === "verify"
                      ? "先独立求解，再对照已有答案；证据不足时，保留待核实。"
                      : view === "files"
                        ? "保存资料修订、审核结论与依据，随时回看不同版本。"
                        : view === "topics"
                          ? "按方法串起练习题，集中突破容易卡住的那一步。"
                          : "按真实作答记录，了解已完成题目、正确率与复习进度。"}
              </p>
            </div>
            <button
              className="button add-question"
              onClick={() => {
                navigate("verify");
                setVerifyQuestion("");
              }}
            >
              <Plus size={18} />
              添加 / 核对题目
            </button>
          </div>
          {(view === "desk" || view === "stats") && (
            <div className="stat-grid">
              <section className="stat-card">
                <div className="stat-label">
                  已完成题目
                  <BookOpen size={16} />
                </div>
                <strong>
                  {completed}
                  <small>/ {questions.length}</small>
                </strong>
                <div className="stat-foot">
                  <span>
                    {Math.round((completed / questions.length) * 100)}%
                    练习题覆盖率
                  </span>
                  <div
                    className="completion-track"
                    role="progressbar"
                    aria-label="题库完成进度"
                    aria-valuemin={0}
                    aria-valuemax={questions.length}
                    aria-valuenow={completed}
                  >
                    <i
                      style={{
                        width:
                          Math.min(completed / questions.length, 1) * 100 + "%",
                      }}
                    />
                  </div>
                </div>
              </section>
              <section className="stat-card">
                <div className="stat-label">
                  累计正确率
                  <Target size={16} />
                </div>
                <strong>
                  {rate === null ? "—" : rate}
                  <small>{rate === null ? "尚未作答" : "%"}</small>
                </strong>
                <p>
                  {attempts.length
                    ? `${correct} 次正确 / ${attempts.length} 次已判定作答`
                    : "记录第一次作答，开始积累。"}
                </p>
              </section>
              <section className="stat-card">
                <div className="stat-label">
                  待复习题目
                  <RotateCcw size={16} />
                </div>
                <strong>
                  {dueIds.size}
                  <small>题</small>
                </strong>
                <p>
                  {wrongIds.size
                    ? `${wrongIds.size} 道错题待攻克`
                    : "暂无到期题目，按自己的节奏来。"}
                </p>
              </section>
            </div>
          )}
          {(view === "desk" || view === "mistakes") && (
            <div className="study-layout">
              <div className="study-main">
                {view === "desk" && (
                  <div className="focus-banner">
                    <div>
                      <span className="banner-label">
                        <span />
                        专注练习
                      </span>
                      <h2>
                        {dueIds.size
                          ? "先复习到期的题目"
                          : "把注意力，放在解题过程。"}
                      </h2>
                      <p>
                        {dueIds.size
                          ? `${dueIds.size} 道题已到复习日期，重做后更新掌握情况。`
                          : "答案默认收起，写下你的思路后，再展开完整推导。"}
                      </p>
                      <button
                        className="button dark"
                        onClick={() =>
                          openQuestion(
                            questions.find((q) => dueIds.has(q.id))?.id ||
                              questions.find(
                                (q) =>
                                  !latest.has(q.id) && !familiarIds.has(q.id),
                              )?.id ||
                              questions.find((q) => !familiarIds.has(q.id))
                                ?.id ||
                              questions[0].id,
                          )
                        }
                      >
                        {dueIds.size ? "开始复习" : "专注练习"}
                        <ArrowRight size={16} />
                      </button>
                    </div>
                    <div className="banner-art" aria-hidden="true">
                      <span>P(A | B)</span>
                      <span>Σ ∫</span>
                    </div>
                  </div>
                )}
                <section className="panel bank-panel">
                  <div className="panel-title">
                    <div>
                      <h2>
                        {view === "mistakes"
                          ? "需要重新弄明白的题"
                          : "练习题题库"}
                        <span className="count">{filtered.length}</span>
                      </h2>
                      <p>
                        {view === "mistakes"
                          ? "按每道题最近一次结果筛选，重做正确后移出当前错题。"
                          : "内置原创演示题 · 可独立添加和修订新题"}
                      </p>
                    </div>
                    <div className="bank-actions">
                      <label className="toggle-label">
                        <input
                          type="checkbox"
                          role="switch"
                          checked={hideFamiliar}
                          onChange={(e) => setHideFamiliar(e.target.checked)}
                        />
                        <span className="toggle-track" aria-hidden="true" />
                        <span>隐藏已熟悉题目</span>
                      </label>
                      <button
                        className="icon-button"
                        aria-label="重置筛选"
                        title="重置筛选"
                        onClick={() => {
                          setYear("全部年份");
                          setTopic("全部知识点");
                          setType("全部题型");
                          setQuery("");
                          setProgress("全部进度");
                        }}
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="filter-bar">
                    <label>
                      <CalendarDays size={15} />
                      <select
                        aria-label="按年份筛选"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                      >
                        <option>全部年份</option>
                        {[...new Set(questions.map((q) => q.year))].sort((a, b) => b - a).map(
                          (y) => (
                            <option key={y}>{y}</option>
                          ),
                        )}
                      </select>
                    </label>
                    <label>
                      <Layers size={15} />
                      <select
                        aria-label="按知识点筛选"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                      >
                        <option>全部知识点</option>
                        {[...new Set(questions.flatMap((q) => q.tags))]
                          .filter(Boolean)
                          .sort()
                          .map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                      </select>
                    </label>
                    <label>
                      <Filter size={15} />
                      <select
                        aria-label="按题型筛选"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                      >
                        <option>全部题型</option>
                        <option>选择题</option>
                        <option>填空题</option>
                        <option>解答题</option>
                      </select>
                    </label>
                    <label>
                      <select
                        aria-label="按进度筛选"
                        value={progress}
                        onChange={(e) => setProgress(e.target.value)}
                      >
                        <option>全部进度</option>
                        <option>未做</option>
                        <option>已完成</option>
                        <option>待复习</option>
                        <option>已熟悉</option>
                      </select>
                    </label>
                    <div className="search">
                      <Search size={16} />
                      <input
                        aria-label="搜索年份题号或关键词"
                        placeholder="题号 / 关键词"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                  </div>

                  {filtered.length ? (
                    <div className="question-table">
                      <div className="table-head">
                        <span>年份 / 题号</span>
                        <span>题目与考点</span>
                        <span>题型</span>
                        <span>学习状态</span>
                        <span />
                      </div>
                      {[...filtered]
                        .sort((a, b) => b.year - a.year || a.number - b.number)
                        .map((item, i) => {
                          const a = latest.get(item.id);
                          return (
                            <button
                              className="question-row"
                              key={item.id}
                              onClick={() => openQuestion(item.id)}
                            >
                              <span className="q-num">
                                <b>{item.year}</b>
                                <small>
                                  第 {String(item.number).padStart(2, "0")} 题
                                </small>
                              </span>
                              <span className="q-title">
                                <strong>
                                  {item.topic}
                                  <span className="point">
                                    {item.points} 分
                                  </span>
                                </strong>
                                <span className="excerpt">{item.method}</span>
                                <span className="inline-tags">
                                  {item.tags.slice(0, 2).map((t) => (
                                    <span key={t}>{t}</span>
                                  ))}
                                  {(item as any).status === "待核实" && (
                                    <Pill tone="amber">待核实</Pill>
                                  )}
                                </span>
                              </span>
                              <span className="q-type">
                                {item.type}
                                <small>{item.difficulty}</small>
                              </span>
                              <span
                                className={
                                  "learning-state " +
                                  (familiarIds.has(item.id)
                                    ? "familiar"
                                    : a
                                      ? a.payload.result === "正确"
                                        ? "correct"
                                        : "retry"
                                      : "unstarted")
                                }
                              >
                                <i aria-hidden="true" />
                                {familiarIds.has(item.id)
                                  ? "已熟悉"
                                  : a
                                    ? a.payload.result === "正确"
                                      ? "已做对"
                                      : "待重做"
                                    : "未做"}
                              </span>
                              <ChevronRight size={16} />
                            </button>
                          );
                        })}
                    </div>
                  ) : (
                    <Empty
                      title={
                        view === "mistakes"
                          ? "这里还没有待重做的错题"
                          : "没有符合条件的题目"
                      }
                      detail={
                        view === "mistakes"
                          ? "完成题目并标记“做错了”或“部分做对”后，会自动加入错题本。"
                          : "试试更换筛选条件，或清空搜索词。"
                      }
                    />
                  )}
                  <div className="table-footer">
                    <span>
                      共 {questions.length} 题 ·{" "}
                      {questions.reduce((s, q) => s + q.points, 0)} 分 · 已熟悉{" "}
                      {familiarIds.size} 题
                    </span>
                    <span>
                      内置原创演示题，不来自历年考试试卷。
                    </span>
                  </div>
                </section>
              </div>
              <aside className="study-aside">
                <section className="panel daily">
                  <div className="aside-title">
                    <h3>今日小目标</h3>
                    <button
                      className="icon-button"
                      title="设置每日目标"
                      onClick={() => {
                        setGoal(String(dailyGoal));
                        setModal("goal");
                      }}
                    >
                      <Settings2 size={16} />
                    </button>
                  </div>
                  <div
                    className="goal-ring"
                    role="progressbar"
                    aria-label="今日作答目标"
                    aria-valuemin={0}
                    aria-valuemax={dailyGoal}
                    aria-valuenow={Math.min(todayAttempts, dailyGoal)}
                    aria-valuetext={`${todayAttempts} / ${dailyGoal} 次作答`}
                  >
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                      <circle className="ring-track" cx="60" cy="60" r="55" />
                      <circle
                        className="ring-value"
                        cx="60"
                        cy="60"
                        r="55"
                        pathLength="100"
                        strokeDasharray={`${Math.min(todayAttempts / dailyGoal, 1) * 100} 100`}
                      />
                    </svg>
                    <div>
                      <strong>
                        {todayAttempts}
                        <small>/{dailyGoal}</small>
                      </strong>
                      <span>次作答</span>
                    </div>
                  </div>
                  <p>稳稳做完，比匆匆看完更有用。</p>
                </section>
                <section className="panel topics-mini">
                  <div className="aside-title">
                    <h3>专题快捷入口</h3>
                    <Layers size={16} />
                  </div>
                  {coreTopics.map((t, i) => (
                    <button
                      key={t.name}
                      onClick={() => {
                        navigate("topics");
                        setQuery(t.name);
                      }}
                    >
                      <span className={"topic-index color-" + i}>0{i + 1}</span>
                      <span>{t.name}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </section>
                <details className="review-note">
                  <summary>
                    <ShieldCheck size={16} />
                    <b>资料核对提醒</b>
                    <span
                      className="issue-badge"
                      aria-label={`${pending} 项待核实`}
                    >
                      {pending}
                    </span>
                    <ChevronDown size={14} />
                  </summary>
                  <div>
                    <p>
                      解答一致不代表出处已认证。题目来源、模型约定与数学推导分别留证。
                    </p>
                    <button
                      className="text-link"
                      onClick={() => navigate("files")}
                    >
                      查看待核实清单 <ArrowRight size={13} />
                    </button>
                  </div>
                </details>
              </aside>
            </div>
          )}
          {view === "topics" && (
            <>
              <div className="topic-grid">
                {coreTopics.map((t, i) => {
                  const list = questions.filter((q) =>
                    t.terms.some((term) =>
                      [...q.tags, q.statement, q.derivation, q.method]
                        .join(" ")
                        .includes(term),
                    ),
                  );
                  return (
                    <button
                      className={
                        "topic-card " + (query === t.name ? "chosen" : "")
                      }
                      key={t.name}
                      onClick={() => setQuery(query === t.name ? "" : t.name)}
                    >
                      <div className="topic-card-top">
                        <span>专题 0{i + 1}</span>
                        <ArrowUpRight size={20} />
                      </div>
                      <div className="topic-formula">{t.formula}</div>
                      <h2>{t.name}</h2>
                      <p>{t.hint}</p>
                      <div className="topic-card-bottom">
                        <b>{list.length} 道相关练习题</b>
                        <span>
                          查看专题 <ArrowRight size={14} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <section className="panel">
                <div className="panel-title">
                  <div>
                    <h2>{query || "全部专题"} · 练习题索引</h2>
                    <p>按题目标签及内容匹配关联，相关题目可能属于多个专题。</p>
                  </div>
                  <button className="button small" onClick={() => setQuery("")}>
                    显示全部
                  </button>
                </div>
                <div className="topic-list">
                  {questions
                    .filter(
                      (q) =>
                        !query ||
                        coreTopics
                          .find((t) => t.name === query)
                          ?.terms.some((term) =>
                            [...q.tags, q.statement, q.derivation, q.method]
                              .join(" ")
                              .includes(term),
                          ),
                    )
                    .map((q) => (
                      <button key={q.id} onClick={() => openQuestion(q.id)}>
                        <span className="mono">{q.id}</span>
                        <strong>{q.topic}</strong>
                        <span>{q.method}</span>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                </div>
              </section>
              <section className="panel methods">
                <h2>做题时，先检查这几步</h2>
                <div>
                  {[
                    {
                      title: "条件概率",
                      content:
                        "写清条件事件 B，使用 P(A∩B)/P(B)。已使用条件密度时，不要重复乘条件事件概率。",
                    },
                    {
                      title: "全概率与分布",
                      content:
                        "先列完整划分及取值范围。随机变量的参数改变时，重新检查求和下标与归一化。",
                    },
                    {
                      title: "积分与尾概率",
                      content:
                        "先画积分区域。离散变量注意 P(X>m)=∑_{k=m+1}∞ P(X=k)，区分 > 与 ≥。",
                    },
                  ].map((m) => (
                    <article key={m.title}>
                      <h3>{m.title}</h3>
                      <p>{m.content}</p>
                    </article>
                  ))}
                </div>
              </section>
            </>
          )}
          {view === "verify" && (
            <>
              <div className="verify-info">
                <ScanLine size={21} />
                <div>
                  <b>独立核对流程</b>
                  <p>
                    上传或粘贴原题 → 独立推导 → 对照版本 →
                    记录结论与证据。当前未接入自动 AI 解题；可复制核对材料到
                    ChatGPT，再将结果存回本页。
                  </p>
                </div>
              </div>
              <div className="verify-grid">
                <section className="panel form-panel">
                  <div className="section-kicker">01 / 原始材料</div>
                  <h2>提交需要核对的题目</h2>
                  <Field label="关联已有练习题（可选）">
                    <select
                      value={verifyRelated}
                      onChange={(e) => setVerifyRelated(e.target.value)}
                    >
                      <option value="">新题 / 未确定题号</option>
                      {questions.map((q) => (
                        <option key={q.id}>{q.id}</option>
                      ))}
                    </select>
                  </Field>
                  <label className="upload-zone">
                    <Upload size={25} />
                    <strong>
                      {verifyFile
                        ? verifyFile.name
                        : "点击上传原题图片、PDF 或文本"}
                    </strong>
                    <span>
                      单个文件不超过 20 MB；图片 / PDF
                      需补充文字，暂不自动识别。
                    </span>
                    <input
                      type="file"
                      disabled={busy}
                      accept="image/*,.pdf,.txt,.md,.csv,.json"
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          upload(e.target.files[0], "verify");
                      }}
                    />
                  </label>
                  {verifyFile && (
                    <a className="text-link" href={safeLink(verifyFile.url)}>
                      下载已上传的原文件
                    </a>
                  )}
                  <Field label="题目文字（支持 $LaTeX$）">
                    <textarea
                      rows={9}
                      value={verifyQuestion}
                      onChange={(e) => setVerifyQuestion(e.target.value)}
                      placeholder="粘贴完整题面，保留变量、条件、取值范围和题号。"
                    />
                  </Field>
                  <Field label="我的独立推导">
                    <textarea
                      rows={7}
                      value={verifyDerivation}
                      onChange={(e) => setVerifyDerivation(e.target.value)}
                      placeholder="先写你自己的计算过程，尤其是卡住或不确定的那一步。"
                    />
                  </Field>
                  <button className="button" onClick={copyPrompt}>
                    <Copy size={16} />
                    复制独立核对材料
                  </button>
                  <details className="add-bank">
                    <summary>把此题作为补充题加入题库</summary>
                    <p className="muted">
                      使用独立编号，不覆盖已有题目；之后可追加答案与推导版本。
                    </p>
                    <div className="form-row">
                      <Field label="年份">
                        <input
                          type="number"
                          min="1900"
                          max="2100"
                          value={newQuestionForm.year}
                          onChange={(e) =>
                            setNewQuestionForm({
                              ...newQuestionForm,
                              year: e.target.value,
                            })
                          }
                        />
                      </Field>
                      <Field label="原题号">
                        <input
                          type="number"
                          min="1"
                          max="50"
                          value={newQuestionForm.number}
                          onChange={(e) =>
                            setNewQuestionForm({
                              ...newQuestionForm,
                              number: e.target.value,
                            })
                          }
                        />
                      </Field>
                      <Field label="分值">
                        <input
                          type="number"
                          min="0"
                          max="30"
                          value={newQuestionForm.points}
                          onChange={(e) =>
                            setNewQuestionForm({
                              ...newQuestionForm,
                              points: e.target.value,
                            })
                          }
                        />
                      </Field>
                    </div>
                    <div className="form-row">
                      <Field label="题型">
                        <select
                          value={newQuestionForm.type}
                          onChange={(e) =>
                            setNewQuestionForm({
                              ...newQuestionForm,
                              type: e.target.value,
                            })
                          }
                        >
                          <option>选择题</option>
                          <option>填空题</option>
                          <option>解答题</option>
                        </select>
                      </Field>
                      <Field label="知识点">
                        <input
                          value={newQuestionForm.topic}
                          onChange={(e) =>
                            setNewQuestionForm({
                              ...newQuestionForm,
                              topic: e.target.value,
                            })
                          }
                        />
                      </Field>
                    </div>
                    <button
                      className="button"
                      disabled={busy}
                      onClick={addToBank}
                    >
                      <Plus size={15} />
                      作为补充题保存
                    </button>
                  </details>
                </section>
                <section className="panel form-panel">
                  <div className="section-kicker">02 / 结论与依据</div>
                  <h2>留下可追溯的核对记录</h2>
                  <Field label="核对后的答案">
                    <textarea
                      rows={3}
                      value={verifyAnswer}
                      onChange={(e) => setVerifyAnswer(e.target.value)}
                      placeholder="在独立求解后填写答案，不会自动判定等价性。"
                    />
                  </Field>
                  <Field label="完整核对结论 / 第一处错误">
                    <textarea
                      rows={7}
                      value={verifyConclusion}
                      onChange={(e) => setVerifyConclusion(e.target.value)}
                      placeholder="填写独立推导、与原解差异、第一处错误和修正办法。"
                    />
                  </Field>
                  <Field label="证据与来源">
                    <textarea
                      rows={4}
                      value={verifyEvidence}
                      onChange={(e) => setVerifyEvidence(e.target.value)}
                      placeholder="例如：题目出处、具体公式、审核者与日期。"
                    />
                  </Field>
                  <Field label="保留核实状态">
                    <select
                      value={verifyStatus}
                      onChange={(e) => setVerifyStatus(e.target.value)}
                    >
                      <option>待核实</option>
                      <option>存在差异</option>
                      <option>已核实（数学推导）</option>
                      <option>已核实（题面比对）</option>
                    </select>
                  </Field>
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={async () => {
                      if (!verifyQuestion.trim() && !verifyFile) {
                        setToast("请先提交原题材料");
                        return;
                      }
                      if (
                        verifyStatus !== "待核实" &&
                        (!verifyConclusion.trim() || !verifyEvidence.trim())
                      ) {
                        setToast("填写核对结论和依据后再更改状态");
                        return;
                      }
                      if (
                        await save("review", crypto.randomUUID(), {
                          question: verifyQuestion,
                          derivation: verifyDerivation,
                          answer: verifyAnswer,
                          conclusion: verifyConclusion,
                          evidence: verifyEvidence,
                          status: verifyStatus,
                          related: verifyRelated,
                          file: verifyFile,
                        })
                      ) {
                        setToast("核对记录已保存，状态：" + verifyStatus);
                      }
                    }}
                  >
                    <Save size={16} />
                    保存核对记录
                  </button>
                  {verifyRelated && (
                    <div className="reference-box">
                      <button
                        className="text-link"
                        onClick={() => setShowReference(!showReference)}
                      >
                        {showReference ? "收起" : "独立解完后，查看"}
                        资料中已有答案 <ChevronRight size={14} />
                      </button>
                      {showReference && (
                        <MathText
                          text={
                            questions.find((q) => q.id === verifyRelated)
                              ?.answer
                          }
                          ready={mathReady}
                        />
                      )}
                    </div>
                  )}
                </section>
              </div>
              <section className="panel">
                <div className="panel-title">
                  <h2>
                    核对记录<span className="count">{reviews.length}</span>
                  </h2>
                </div>
                {!reviews.length ? (
                  <Empty
                    title="你的第一次核对，从这里开始"
                    detail="未填写结论也可保存原题，默认保留“待核实”。"
                  />
                ) : (
                  <div className="review-list">
                    {[...reviews].reverse().map((r) => (
                      <article key={r.id}>
                        <div className="row-between">
                          <b>{r.payload.related || "上传 / 粘贴题目"}</b>
                          <Pill
                            tone={
                              r.payload.status.includes("已核实")
                                ? "teal"
                                : "amber"
                            }
                          >
                            {r.payload.status}
                          </Pill>
                        </div>
                        <MathText
                          text={r.payload.question || r.payload.file?.name}
                          ready={mathReady}
                        />
                        <details>
                          <summary>查看推导、结论与依据</summary>
                          <h4>我的独立推导</h4>
                          <MathText
                            text={r.payload.derivation || "未填写"}
                            ready={mathReady}
                          />
                          <h4>核对答案与结论</h4>
                          <MathText
                            text={
                              [r.payload.answer, r.payload.conclusion]
                                .filter(Boolean)
                                .join("\n") || "待补充"
                            }
                            ready={mathReady}
                          />
                          <h4>证据</h4>
                          <p>{r.payload.evidence || "待补充"}</p>
                          {r.payload.file && (
                            <a href={safeLink(r.payload.file.url)}>
                              下载原始附件
                            </a>
                          )}
                        </details>
                        <small>{date(r.createdAt)}</small>
                        <button
                          className="text-link"
                          onClick={() => {
                            setVerifyQuestion(r.payload.question || "");
                            setVerifyDerivation(r.payload.derivation || "");
                            setVerifyAnswer(r.payload.answer || "");
                            setVerifyConclusion(r.payload.conclusion || "");
                            setVerifyEvidence(r.payload.evidence || "");
                            setVerifyStatus("待核实");
                            setVerifyRelated(r.payload.related || "");
                            setVerifyFile(r.payload.file || null);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          继续核对并追加记录 <ArrowRight size={13} />
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
          {view === "files" && (
            <>
              <section className="panel">
                <div className="panel-title">
                  <div>
                    <h2>
                      待核实清单<span className="count amber">{pending}</span>
                    </h2>
                    <p>沿用已有资料的待核实事项，保留每次状态修改及证据。</p>
                  </div>
                </div>
                <div className="issue-list">
                  {issues.map((i: any) => (
                    <button
                      key={i["项目ID"]}
                      onClick={() => {
                        setIssueOpen(i);
                        setIssueEvidence("");
                        setIssueStatus(i.status || "待核实");
                      }}
                    >
                      <TriangleAlert size={18} />
                      <div>
                        <strong>{i["问题"]}</strong>
                        <span>
                          {i["范围"]} · {i["状态"] || i["当前状态"] || "待核实"}
                        </span>
                        <small>{i["影响"]}</small>
                      </div>
                      <Pill tone={i.status === "已核实" ? "teal" : "amber"}>
                        {i.status || "待核实"}
                      </Pill>
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </div>
              </section>
              <div className="files-grid">
                <section className="panel">
                  <div className="panel-title">
                    <div>
                      <h2>资料版本库</h2>
                      <p>每次修订追加新版本，原稿继续保留。</p>
                    </div>
                    <FolderClock size={21} />
                  </div>
                  <div className="document-list">
                    {docLatest.map((d) => {
                      const history = docs.filter((v) => v.entity === d.entity);
                      return (
                        <article key={d.entity}>
                          <FileText size={25} />
                          <div>
                            <strong>{d.title}</strong>
                            <p>
                              {d.category} · {d.version} · {history.length}{" "}
                              个版本
                            </p>
                            <small>{d.note}</small>
                            <div className="document-actions">
                              {d.url && (
                                <a href={safeLink(d.url)} download>
                                  下载原文件 <Download size={12} />
                                </a>
                              )}
                              <button onClick={() => setActiveDoc(d)}>
                                查看内容与历史
                              </button>
                              {history.length > 1 && (
                                <button
                                  onClick={() => {
                                    setDocCompare(d.entity);
                                    setDocCompareA("0");
                                    setDocCompareB(String(history.length - 1));
                                  }}
                                >
                                  对比版本
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
                <section className="panel form-panel">
                  <h2>新增资料 / 追加版本</h2>
                  <Field label="版本归属">
                    <select
                      value={docSeries}
                      onChange={(e) => {
                        setDocSeries(e.target.value);
                        if (e.target.value !== "new") {
                          const d = docLatest.find(
                            (d) => d.entity === e.target.value,
                          );
                          setDocTitle(d.title);
                          setDocCategory(d.category);
                        }
                      }}
                    >
                      <option value="new">创建新资料</option>
                      {docLatest.map((d) => (
                        <option key={d.entity} value={d.entity}>
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="资料标题">
                    <input
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="例如：条件概率错题推导修订"
                    />
                  </Field>
                  <div className="form-row">
                    <Field label="类别">
                      <select
                        value={docCategory}
                        onChange={(e) => setDocCategory(e.target.value)}
                      >
                        <option>整理资料</option>
                        <option>审核报告</option>
                        <option>待核实清单</option>
                      </select>
                    </Field>
                    <Field label="版本名称">
                      <input
                        value={docVersion}
                        onChange={(e) => setDocVersion(e.target.value)}
                        placeholder="例如：v1.2"
                      />
                    </Field>
                  </div>
                  <Field label="正文（用于逐行版本对比）">
                    <textarea
                      rows={6}
                      value={docText}
                      onChange={(e) => setDocText(e.target.value)}
                      placeholder="粘贴文字，或上传TXT / Markdown / CSV文件自动读取。"
                    />
                  </Field>
                  <Field label="修订说明">
                    <input
                      value={docNote}
                      onChange={(e) => setDocNote(e.target.value)}
                      placeholder="这版改了什么、依据是什么？"
                    />
                  </Field>
                  <label className="button upload-button">
                    <Upload size={16} />
                    {docFile ? docFile.name : "上传附件（可选）"}
                    <input
                      type="file"
                      disabled={busy}
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          upload(e.target.files[0], "doc");
                      }}
                    />
                  </label>
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        !docTitle.trim() ||
                        !docVersion.trim() ||
                        (!docText.trim() && !docFile)
                      ) {
                        setToast("请填写标题、版本名称，以及正文或附件");
                        return;
                      }
                      if (
                        await save(
                          "document",
                          docSeries === "new" ? crypto.randomUUID() : docSeries,
                          {
                            title: docTitle,
                            category: docCategory,
                            version: docVersion,
                            text: docText,
                            note: docNote,
                            url: docFile?.url || "",
                            file: docFile,
                          },
                        )
                      ) {
                        setToast("资料新版本已保存");
                        setDocText("");
                        setDocFile(null);
                        setDocVersion("");
                        setDocNote("");
                      }
                    }}
                  >
                    <Plus size={16} />
                    保存新版本
                  </button>
                </section>
              </div>
              <section className="panel">
                <div className="panel-title">
                  <div>
                    <h2>已有修订记录</h2>
                    <p>
                      此处记录开源演示版的初始资料边界；个人修订可在版本库保存。
                    </p>
                  </div>
                </div>
                <div className="change-list">
                  {seed.changes.map((c: any, i) => (
                    <div key={i}>
                      <GitCompareArrows size={17} />
                      <div>
                        <b>
                          {c["审核项目"]} · {c["涉及范围"]}
                        </b>
                        <p>{c["处理结果"]}</p>
                        <small>{c["结论边界"]}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
          {view === "stats" && (
            <>
              <div className="stats-columns">
                <section className="panel">
                  <div className="panel-title">
                    <div>
                      <h2>年度复习进度</h2>
                      <p>完成数按不同题目计数；重做记录全部保留。</p>
                    </div>
                    <CalendarDays size={20} />
                  </div>
                  <div className="year-grid">
                    {[...new Set(questions.map((q) => q.year))].sort((a, b) => b - a).map((y) => {
                      const qs = questions.filter((q) => q.year === y),
                        n = qs.filter((q) => latest.has(q.id)).length;
                      return (
                        <button
                          key={y}
                          onClick={() => {
                            navigate("desk");
                            setYear(String(y));
                          }}
                        >
                          <b>{y}</b>
                          <span>
                            {n}/{qs.length}
                          </span>
                          <div className="progress-track">
                            <i style={{ width: (n / qs.length) * 100 + "%" }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-title">
                    <div>
                      <h2>薄弱知识点</h2>
                      <p>按错误率、作答次数排序，多标签题会计入各自知识点。</p>
                    </div>
                  </div>
                  {attempts.length ? (
                    <div className="weak-list">
                      {topicStats
                        .filter((t) => t.attempts > 0)
                        .map((t) => (
                          <button
                            key={t.name}
                            onClick={() => {
                              navigate("desk");
                              setTopic(t.name);
                            }}
                          >
                            <div>
                              <b>{t.name}</b>
                              <span>
                                {t.wrong} 次失误 / {t.attempts} 次作答
                              </span>
                            </div>
                            <div className="progress-track">
                              <i
                                style={{
                                  width: t.rate + "%",
                                  background:
                                    (t.rate || 0) < 60
                                      ? "var(--amber)"
                                      : "var(--green)",
                                }}
                              />
                            </div>
                            <strong>{t.rate}%</strong>
                          </button>
                        ))}
                    </div>
                  ) : (
                    <Empty
                      title="完成几道题后，再来看这里"
                      detail="这里会根据真实作答标记显示薄弱知识点，不预设你的学习水平。"
                    />
                  )}
                </section>
              </div>
              <section className="panel">
                <div className="panel-title">
                  <h2>最近作答记录</h2>
                  <p>
                    正确率 = 标记正确次数 ÷ 所有已判定作答次数（包含重做）。
                  </p>
                </div>
                {attempts.length ? (
                  <div className="history-list">
                    {[...attempts].reverse().map((a) => (
                      <button key={a.id} onClick={() => openQuestion(a.entity)}>
                        <span className="mono">{a.entity}</span>
                        <Pill
                          tone={a.payload.result === "正确" ? "teal" : "rose"}
                        >
                          {a.payload.result}
                        </Pill>
                        <span>{a.payload.mistake || "独立完成"}</span>
                        <span>
                          {Math.floor(a.payload.seconds / 60)} 分{" "}
                          {a.payload.seconds % 60} 秒
                        </span>
                        <small>{date(a.createdAt)}</small>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <Empty
                    title="学习记录还在等第一道题"
                    detail="展开一道练习题，完成独立作答后记录结果。"
                  />
                )}
              </section>
            </>
          )}
          <footer className="page-footer">
            <span>
              概率研习室开源版 <span>·</span> 让每一步推导都有来处
            </span>
            <span>原创示例 · 开放学习工具</span>
          </footer>
        </main>
      </div>
      {q && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <section
            className="question-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="drawer-header">
              <div>
                <span className="section-kicker">独立练习 / {q.id}</span>
                <h2>
                  {q.year} 年 · 第 {q.number} 题
                </h2>
                <div className="inline-tags">
                  <Pill tone="teal">{q.topic}</Pill>
                  <Pill>
                    {q.type} · {q.points} 分
                  </Pill>
                  <Pill tone="amber">{(q as any).status || "出处待核实"}</Pill>
                </div>
              </div>
              <button
                className="icon-button"
                aria-label="关闭题目"
                onClick={() => setSelected(null)}
              >
                <X size={22} />
              </button>
            </header>
            <div className="drawer-body" ref={drawerBody}>
              <section className="familiar-actions">
                <div>
                  <b>
                    {familiarIds.has(q.id)
                      ? "这道题已标记熟悉"
                      : "这道题已经熟悉？"}
                  </b>
                  <p>跳过后保留历史作答，不计入正确率。</p>
                </div>
                {familiarIds.has(q.id) ? (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => markFamiliar(false)}
                  >
                    <RotateCcw size={16} />
                    取消熟悉，重新练习
                  </button>
                ) : (
                  <button
                    className="button correct"
                    disabled={busy}
                    onClick={() => markFamiliar(true)}
                  >
                    <SkipForward size={17} />
                    已熟悉，跳过
                  </button>
                )}
              </section>
              <section className="question-statement">
                <div className="row-between">
                  <h3>题目</h3>
                  <span>学习题目</span>
                </div>
                <MathText text={q.statement} ready={mathReady} />
                {q.assumption && (
                  <div className="assumption">
                    <TriangleAlert size={15} />
                    <div>
                      <b>解题约定（区别于原题明示条件）</b>
                      <MathText text={q.assumption} ready={mathReady} />
                    </div>
                  </div>
                )}
                <div className="question-source">
                  {safeLink(q.sourceUrl) ? (
                    <a href={safeLink(q.sourceUrl)} target="_blank" rel="noreferrer">
                      题目来源：{q.source} · {q.sourcePosition} <ArrowUpRight size={12} />
                    </a>
                  ) : (
                    <span>题目来源：{q.source} · {q.sourcePosition}</span>
                  )}
                  <small>
                    {q.sourceLevel}。
                  </small>
                </div>
              </section>
              <section className="scratch">
                <div className="row-between">
                  <h3>我的解题过程</h3>
                  <span>先想清楚，再看答案</span>
                </div>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={7}
                  placeholder="写下你的推导、公式和不确定的步骤。支持 $LaTeX$。保存作答结果时会一并记录。"
                />
                {draft.includes("$") && (
                  <div className="draft-preview">
                    <small>公式预览</small>
                    <MathText text={draft} ready={mathReady} />
                  </div>
                )}
              </section>
              <section className="solution-section">
                {!reveal ? (
                  <button
                    className="reveal-button"
                    onClick={() => setReveal(true)}
                  >
                    <BookOpen size={19} />
                    <span>
                      <b>我已经独立尝试，展开答案与推导</b>
                      <small>保留自己的思路，再定位第一处差异。</small>
                    </span>
                    <ChevronRight size={19} />
                  </button>
                ) : (
                  <>
                    <div className="solution-tabs">
                      {[
                        { id: "answer", name: "答案与完整推导" },
                        { id: "pitfall", name: "易错点与关联题" },
                        { id: "history", name: "我的作答记录" },
                      ].map((t) => (
                        <button
                          className={tab === t.id ? "active" : ""}
                          key={t.id}
                          onClick={() => setTab(t.id)}
                        >
                          {t.name}
                        </button>
                      ))}
                      <button
                        className="collapse-link"
                        onClick={() => setReveal(false)}
                      >
                        收起
                      </button>
                    </div>
                    {tab === "answer" && (
                      <div className="solution-content">
                        <h4>参考答案</h4>
                        <div className="answer-box">
                          <MathText text={q.answer} ready={mathReady} />
                        </div>
                        <h4>完整推导</h4>
                        <MathText text={q.derivation} ready={mathReady} />
                        <div className="row-between version-toolbar">
                          <span>
                            当前版本：{questionVersions.at(-1)?.label}
                          </span>
                          <div>
                            <button
                              className="text-link"
                              onClick={startVersion}
                            >
                              <Plus size={13} />
                              追加修订
                            </button>
                            <button
                              className="text-link"
                              onClick={() => {
                                setCompareA("0");
                                setCompareB(
                                  String(questionVersions.length - 1),
                                );
                                setModal("compare");
                              }}
                            >
                              <GitCompareArrows size={14} />
                              对比版本
                            </button>
                          </div>
                        </div>
                        <div className="audit-detail">
                          <ShieldCheck size={15} />
                          <div>
                            <p>{q.answerStatus}</p>
                            <p>{q.statementStatus}</p>
                          </div>
                        </div>
                      </div>
                    )}
                    {tab === "pitfall" && (
                      <div className="solution-content">
                        <div className="pitfall-box">
                          <TriangleAlert size={19} />
                          <div>
                            <h4>这一步最容易出错</h4>
                            <MathText text={q.pitfall} ready={mathReady} />
                          </div>
                        </div>
                        <h4>解题方法</h4>
                        <p>{q.method}</p>
                        <h4>相关题目</h4>
                        <p className="muted">
                          {q.relationReason || "新录入题目，尚未建立关联。"}
                        </p>
                        <div className="related-links">
                          {q.related
                            ?.split("；")
                            .filter((id) => questions.some((q) => q.id === id))
                            .map((id) => (
                              <button key={id} onClick={() => openQuestion(id)}>
                                {id}
                                <ArrowUpRight size={12} />
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                    {tab === "history" && (
                      <div className="solution-content">
                        {attempts.filter((a) => a.entity === q.id).length ? (
                          [...attempts]
                            .reverse()
                            .filter((a) => a.entity === q.id)
                            .map((a) => (
                              <article className="attempt-entry" key={a.id}>
                                <div className="row-between">
                                  <Pill
                                    tone={
                                      a.payload.result === "正确"
                                        ? "teal"
                                        : "rose"
                                    }
                                  >
                                    {a.payload.result}
                                  </Pill>
                                  <small>{date(a.createdAt)}</small>
                                </div>
                                <h4>我的推导</h4>
                                <MathText
                                  text={a.payload.draft || "本次未填写推导"}
                                  ready={mathReady}
                                />
                                <h4>错误与复盘</h4>
                                <p>
                                  {a.payload.mistake}{" "}
                                  {a.payload.note || "未填写复盘"}
                                </p>
                                <small>
                                  下次复习：{a.payload.reviewAt} · 对照版本：
                                  {a.payload.answerVersion}
                                </small>
                              </article>
                            ))
                        ) : (
                          <Empty
                            title="这道题还没有作答记录"
                            detail="在下方记录本次结果，你的推导和复盘会一并保存。"
                          />
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
              <section className="reflection">
                <h3>记录本次作答</h3>
                <Field label="错因分类">
                  <select
                    value={mistake}
                    onChange={(e) => setMistake(e.target.value)}
                  >
                    {[
                      "概念理解",
                      "条件概率漏乘 / 重乘",
                      "全概率划分不完整",
                      "分布取值范围",
                      "积分区域或上下限",
                      "尾概率下标",
                      "运算错误",
                      "题意与模型约定",
                      "其他",
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field label="我的错题复盘">
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="第一处错在哪里？下次遇到时怎么判断？"
                  />
                </Field>
                <div className="row-between">
                  <label className="review-date">
                    下次复习
                    <select
                      value={nextDays}
                      onChange={(e) => setNextDays(e.target.value)}
                    >
                      <option value="1">1 天后</option>
                      <option value="3">3 天后</option>
                      <option value="7">7 天后</option>
                      <option value="14">14 天后</option>
                    </select>
                  </label>
                  <span className="muted">结果由你对照推导后标记</span>
                </div>
                <div className="result-buttons">
                  <button
                    className="button correct"
                    disabled={busy}
                    onClick={() => record("正确")}
                  >
                    <CheckCheck size={17} />
                    做对了
                  </button>
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => record("部分做对")}
                  >
                    部分做对
                  </button>
                  <button
                    className="button wrong"
                    disabled={busy}
                    onClick={() => record("错误")}
                  >
                    <RotateCcw size={16} />
                    做错了，加入错题
                  </button>
                </div>
              </section>
            </div>
          </section>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className={"modal " + (modal === "compare" ? "wide" : "")}
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <h2>
                {modal === "goal"
                  ? "设置今日小目标"
                  : modal === "compare"
                    ? "答案与推导版本对比"
                    : "追加题目修订版本"}
              </h2>
              <button
                className="icon-button"
                aria-label="关闭弹窗"
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </header>
            {modal === "goal" ? (
              <>
                <Field label="每日作答次数目标">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                  />
                </Field>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={async () => {
                    if (Number(goal) < 1 || Number(goal) > 100) {
                      setToast("目标范围为1—100次");
                      return;
                    }
                    if (await save("goal", "daily", { count: Number(goal) })) {
                      setModal(null);
                      setToast("每日目标已更新");
                    }
                  }}
                >
                  保存目标
                </button>
              </>
            ) : modal === "compare" ? (
              <>
                <div className="compare-selects">
                  {[compareA, compareB].map((value, i) => (
                    <Field key={i} label={i ? "右侧版本" : "左侧版本"}>
                      <select
                        value={value}
                        onChange={(e) =>
                          i
                            ? setCompareB(e.target.value)
                            : setCompareA(e.target.value)
                        }
                      >
                        {questionVersions.map((v, j) => (
                          <option key={j} value={j}>
                            {v.label} · {date(v.createdAt)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ))}
                </div>
                <p className="muted">
                  标色表示文本存在差异；不自动判定数学表达式是否等价。原版本永久保留。
                </p>
                {questionVersions.length && (
                  <Diff
                    left={
                      questionVersions[Number(compareA)] || questionVersions[0]
                    }
                    right={
                      questionVersions[Number(compareB)] || questionVersions[0]
                    }
                    ready={mathReady}
                  />
                )}
              </>
            ) : (
              <>
                <p className="muted">
                  修改将保存为新版本，不覆盖原始题目和先前推导。
                </p>
                {[
                  ["label", "修订标题"],
                  ["statement", "题目"],
                  ["answer", "答案"],
                  ["derivation", "完整推导"],
                  ["pitfall", "易错点"],
                  ["assumption", "解题约定"],
                  ["evidence", "修改依据"],
                ].map(([key, label]) => (
                  <Field label={label} key={key}>
                    {key === "label" ? (
                      <input
                        value={versionForm[key] || ""}
                        onChange={(e) =>
                          setVersionForm({
                            ...versionForm,
                            [key]: e.target.value,
                          })
                        }
                      />
                    ) : (
                      <textarea
                        rows={key === "derivation" ? 6 : 3}
                        value={versionForm[key] || ""}
                        onChange={(e) =>
                          setVersionForm({
                            ...versionForm,
                            [key]: e.target.value,
                          })
                        }
                      />
                    )}
                  </Field>
                ))}
                <Field label="核实状态">
                  <select
                    value={versionForm.status}
                    onChange={(e) =>
                      setVersionForm({ ...versionForm, status: e.target.value })
                    }
                  >
                    <option>待核实</option>
                    <option>存在差异</option>
                    <option>已核实（数学推导）</option>
                    <option>已核实（题面比对）</option>
                  </select>
                </Field>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !versionForm.statement?.trim() ||
                      !versionForm.answer?.trim() ||
                      !versionForm.derivation?.trim()
                    ) {
                      setToast("请保留完整题目、答案和推导");
                      return;
                    }
                    if (
                      versionForm.status !== "待核实" &&
                      !versionForm.evidence?.trim()
                    ) {
                      setToast("更改核实状态需要填写依据");
                      return;
                    }
                    if (
                      await save("version", selected!, {
                        ...versionForm,
                        answerStatus:
                          "本次修订：" +
                          versionForm.status +
                          "；" +
                          (versionForm.evidence || "核实依据待补充"),
                        statementStatus:
                          "本次修订未自动认证原题出处；原始定位：" +
                          versionForm.sourcePosition,
                      })
                    ) {
                      setModal(null);
                      setToast("修订已保存为新版本");
                    }
                  }}
                >
                  <Save size={15} />
                  保存新版本
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {issueOpen && (
        <div className="modal-backdrop" onClick={() => setIssueOpen(null)}>
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>核实事项 · {issueOpen["项目ID"]}</h2>
              <button
                className="icon-button"
                aria-label="关闭核实事项"
                onClick={() => setIssueOpen(null)}
              >
                <X size={20} />
              </button>
            </header>
            <h3>{issueOpen["问题"]}</h3>
            <p>{issueOpen["影响"]}</p>
            <div className="assumption">
              <p>
                建议依据：{issueOpen["下一步核实依据"] || issueOpen["复核建议"]}
              </p>
            </div>
            <Field label="新状态">
              <select
                value={issueStatus}
                onChange={(e) => setIssueStatus(e.target.value)}
              >
                <option>待核实</option>
                <option>核实中</option>
                <option>已核实</option>
                <option>存在差异</option>
              </select>
            </Field>
            <Field label="核实依据与结论（必填）">
              <textarea
                rows={5}
                value={issueEvidence}
                onChange={(e) => setIssueEvidence(e.target.value)}
                placeholder="记录具体材料、页码、公式以及本次结论的适用范围。"
              />
            </Field>
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                if (!issueEvidence.trim()) {
                  setToast("请填写依据与结论");
                  return;
                }
                if (
                  await save("issue", issueOpen["项目ID"], {
                    status: issueStatus,
                    evidence: issueEvidence,
                  })
                ) {
                  setIssueOpen(null);
                  setToast("已追加核实记录");
                }
              }}
            >
              保存状态与依据
            </button>
            <h3 className="history-heading">历次核实记录</h3>
            {events
              .filter(
                (e) => e.kind === "issue" && e.entity === issueOpen["项目ID"],
              )
              .map((e) => (
                <article className="attempt-entry" key={e.id}>
                  <div className="row-between">
                    <Pill tone="amber">{e.payload.status}</Pill>
                    <small>{date(e.createdAt)}</small>
                  </div>
                  <p>{e.payload.evidence}</p>
                </article>
              ))}
          </section>
        </div>
      )}
      {activeDoc && (
        <div className="modal-backdrop" onClick={() => setActiveDoc(null)}>
          <section className="modal wide" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{activeDoc.title}</h2>
              <button
                className="icon-button"
                aria-label="关闭资料"
                onClick={() => setActiveDoc(null)}
              >
                <X size={20} />
              </button>
            </header>
            <div className="document-history">
              {docs
                .filter((d) => d.entity === activeDoc.entity)
                .map((d, i) => (
                  <button
                    key={d.id}
                    className={activeDoc.id === d.id ? "active" : ""}
                    onClick={() => setActiveDoc(d)}
                  >
                    {d.version} · {date(d.createdAt)}
                    <small>{d.note}</small>
                  </button>
                ))}
            </div>
            {activeDoc.url && (
              <a
                className="button small"
                download
                href={safeLink(activeDoc.url)}
              >
                <Download size={14} />
                下载此版本
              </a>
            )}
            <pre className="doc-preview">
              {activeDoc.text ||
                "该版本为二进制附件。请下载原文件查看；后续可粘贴文字摘要用于版本对比。"}
            </pre>
          </section>
        </div>
      )}
      {docCompare &&
        (() => {
          const history = docs.filter((d) => d.entity === docCompare),
            a = history[Number(docCompareA)],
            b = history[Number(docCompareB)],
            al = (a?.text || "").split("\n"),
            bl = (b?.text || "").split("\n");
          return (
            <div className="modal-backdrop" onClick={() => setDocCompare(null)}>
              <section
                className="modal wide"
                onClick={(e) => e.stopPropagation()}
              >
                <header>
                  <h2>资料正文版本对比</h2>
                  <button
                    className="icon-button"
                    aria-label="关闭资料对比"
                    onClick={() => setDocCompare(null)}
                  >
                    <X size={20} />
                  </button>
                </header>
                <div className="compare-selects">
                  {[docCompareA, docCompareB].map((v, i) => (
                    <Field key={i} label={i ? "右侧版本" : "左侧版本"}>
                      <select
                        value={v}
                        onChange={(e) =>
                          i
                            ? setDocCompareB(e.target.value)
                            : setDocCompareA(e.target.value)
                        }
                      >
                        {history.map((d, j) => (
                          <option key={j} value={j}>
                            {d.version} · {date(d.createdAt)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ))}
                </div>
                <p className="muted">按文本行对比；二进制附件请下载核对。</p>
                <div className="doc-diff">
                  {Array.from(
                    { length: Math.max(al.length, bl.length) },
                    (_, i) => (
                      <div key={i} className={al[i] !== bl[i] ? "changed" : ""}>
                        <span>{al[i] || " "}</span>
                        <span>{bl[i] || " "}</span>
                      </div>
                    ),
                  )}
                </div>
              </section>
            </div>
          );
        })()}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
      {busy && (
        <div className="saving">
          <LoaderCircle size={15} className="spin" />
          正在保存…
        </div>
      )}
    </div>
  );
}
