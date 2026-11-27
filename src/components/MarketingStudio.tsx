"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Zap,
  FileText,
  AlertCircle,
  Pause,
} from "lucide-react";
import {
  PLATFORM_LABELS,
  STYLE_LABELS,
  type ApprovalMode,
  type ChannelPlatform,
  type ContentType,
  type ImprovisationStyle,
  type RuleContentType,
  type SourceType,
} from "@/lib/types";

type TabKey = "overview" | "studio" | "sources" | "automations" | "settings";

interface BrandKit {
  id: string;
  name: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  toneOfVoice: string;
  targetAudience: string;
  defaultCta: string;
  defaultHashtags: string;
  language: string;
}

interface SourceItem {
  id: string;
  name: string;
  type: SourceType;
  url: string | null;
  rawContent: string | null;
  lastExtractedTitle: string | null;
  lastExtractedBody: string | null;
  lastSyncedAt: string | null;
  isActive: boolean;
  _count?: { contents: number; rules: number };
}

interface ChannelItem {
  id: string;
  name: string;
  platform: ChannelPlatform;
  configJson: string;
  isActive: boolean;
  dryRun: boolean;
  lastSentAt: string | null;
  _count?: { deliveryLogs: number };
}

interface AutomationRuleItem {
  id: string;
  name: string;
  sourceId: string;
  source?: { id: string; name: string; type: string };
  contentType: RuleContentType;
  style: ImprovisationStyle;
  cronExpression: string;
  approvalMode: ApprovalMode;
  targetChannelIds: string;
  isActive: boolean;
  lastRunAt: string | null;
  _count?: { contents: number };
}

interface DeliveryLogItem {
  id: string;
  platform: string;
  status: string;
  errorMessage: string | null;
  sentAt: string;
  channel?: { name: string; platform: string };
  contentItem?: { title: string; contentType: string };
}

interface ContentRecord {
  id: string;
  sourceId: string | null;
  source?: { id: string; name: string; type: string } | null;
  contentType: ContentType;
  style: ImprovisationStyle;
  status: string;
  title: string;
  hook: string;
  headline: string;
  subheadline: string;
  cta: string;
  caption: string;
  hashtags: string;
  assetUrl: string | null;
  thumbnailUrl: string | null;
  scheduledFor: string | null;
  publishedAt: string | null;
  errorMessage: string | null;
  aiProvider: string;
  createdAt: string;
  deliveryLogs?: DeliveryLogItem[];
}

interface JobLogItem {
  id: string;
  jobType: string;
  queueMode: string;
  status: string;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  completedAt: string | null;
}

interface OverviewPayload {
  system: {
    queueMode: string;
    aiMode: string;
    schedulerActive: boolean;
  };
  brandKit: BrandKit;
  stats: {
    sourcesCount: number;
    channelsCount: number;
    activeRulesCount: number;
    totalContents: number;
    pendingApprovalCount: number;
    publishedCount: number;
    posterCount: number;
    videoCount: number;
  };
  recentContents: ContentRecord[];
  recentJobs: JobLogItem[];
  recentDeliveries: DeliveryLogItem[];
}

const STATUS_BADGE: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  APPROVED: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  SCHEDULED: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  PUBLISHED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  FAILED: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  REJECTED: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  COMPLETED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  PROCESSING: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  PENDING: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  DRY_RUN: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  SUCCESS: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MarketingStudio() {
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [contents, setContents] = useState<ContentRecord[]>([]);
  const [rules, setRules] = useState<AutomationRuleItem[]>([]);
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [jobs, setJobs] = useState<JobLogItem[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryLogItem[]>([]);
  const [brandForm, setBrandForm] = useState<BrandKit | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; message: string } | null>(null);

  const [quickSourceId, setQuickSourceId] = useState("");
  const [quickType, setQuickType] = useState<ContentType>("POSTER");
  const [quickStyle, setQuickStyle] = useState<ImprovisationStyle>("VIRAL_HOOK");
  const [quickApproval, setQuickApproval] = useState<ApprovalMode>("REQUIRE_APPROVAL");
  const [quickInstruction, setQuickInstruction] = useState("");

  const [contentFilter, setContentFilter] = useState<string>("ALL");
  const [editingContentId, setEditingContentId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editHashtags, setEditHashtags] = useState("");
  const [scheduleInput, setScheduleInput] = useState("");

  const [newSourceName, setNewSourceName] = useState("");
  const [newSourceType, setNewSourceType] = useState<SourceType>("MANUAL_TEXT");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [newSourceRaw, setNewSourceRaw] = useState("");

  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleSourceId, setNewRuleSourceId] = useState("");
  const [newRuleType, setNewRuleType] = useState<RuleContentType>("BOTH");
  const [newRuleStyle, setNewRuleStyle] = useState<ImprovisationStyle>("VIRAL_HOOK");
  const [newRuleCron, setNewRuleCron] = useState("0 9 * * *");
  const [newRuleApproval, setNewRuleApproval] = useState<ApprovalMode>("REQUIRE_APPROVAL");
  const [newRuleChannels, setNewRuleChannels] = useState<string[]>([]);

  const [newChanName, setNewChanName] = useState("");
  const [newChanPlatform, setNewChanPlatform] = useState<ChannelPlatform>("TELEGRAM");
  const [newChanDryRun, setNewChanDryRun] = useState(true);
  const [newChanConfig, setNewChanConfig] = useState<Record<string, string>>({});

  const showToast = useCallback((type: "ok" | "err", message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [ovRes, srcRes, cntRes, rulRes, chRes, jobRes] = await Promise.all([
        fetch("/api/overview"),
        fetch("/api/sources"),
        fetch("/api/contents"),
        fetch("/api/automations"),
        fetch("/api/channels"),
        fetch("/api/jobs"),
      ]);

      const [ov, src, cnt, rul, ch, jb] = await Promise.all([
        ovRes.json(),
        srcRes.json(),
        cntRes.json(),
        rulRes.json(),
        chRes.json(),
        jobRes.json(),
      ]);

      setOverview(ov);
      setBrandForm(ov.brandKit);
      setSources(Array.isArray(src) ? src : []);
      setContents(Array.isArray(cnt) ? cnt : []);
      setRules(Array.isArray(rul) ? rul : []);
      setChannels(Array.isArray(ch) ? ch : []);
      setJobs(Array.isArray(jb.jobs) ? jb.jobs : []);
      setDeliveries(Array.isArray(jb.deliveries) ? jb.deliveries : []);

      if (Array.isArray(src) && src.length > 0) {
        setQuickSourceId((prev) => prev || src[0].id);
        setNewRuleSourceId((prev) => prev || src[0].id);
      }
      if (Array.isArray(ch) && ch.length > 0) {
        setNewRuleChannels((prev) => (prev.length > 0 ? prev : ch.map((c: ChannelItem) => c.id)));
      }
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  async function handleQuickGenerate(
    override?: { sourceId?: string; contentType?: ContentType }
  ) {
    const sourceId = override?.sourceId || quickSourceId;
    const contentType = override?.contentType || quickType;
    if (!sourceId) {
      showToast("err", "Pilih atau buat Source terlebih dahulu");
      return;
    }

    setBusyAction(`gen-${sourceId}-${contentType}`);
    try {
      const res = await fetch("/api/contents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId,
          contentType,
          style: quickStyle,
          approvalMode: quickApproval,
          customInstruction: quickInstruction || undefined,
          targetChannelIds: channels.filter((c) => c.isActive).map((c) => c.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal generate konten");

      showToast(
        "ok",
        `${contentType === "POSTER" ? "Poster" : "Video Pendek"} berhasil dibuat & diimprovisasi!`
      );
      setQuickInstruction("");
      await refreshAll();
      setActiveTab("studio");
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal generate konten");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePublishNow(contentId: string) {
    setBusyAction(`pub-${contentId}`);
    try {
      const res = await fetch(`/api/contents/${contentId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetChannelIds: channels.filter((c) => c.isActive).map((c) => c.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengirim konten");
      showToast("ok", `Konten terkirim ke ${data.result?.delivered ?? 0} channel!`);
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal mengirim konten");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateContentStatus(
    contentId: string,
    patch: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyAction(`upd-${contentId}`);
    try {
      const res = await fetch(`/api/contents/${contentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal update konten");
      showToast("ok", successMsg);
      setEditingContentId(null);
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal update konten");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteContent(contentId: string) {
    setBusyAction(`del-${contentId}`);
    try {
      await fetch(`/api/contents/${contentId}`, { method: "DELETE" });
      showToast("ok", "Konten dihapus");
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateSource(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create-source");
    try {
      const res = await fetch("/api/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newSourceName,
          type: newSourceType,
          url: newSourceUrl || undefined,
          rawContent: newSourceRaw || undefined,
          syncNow: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat source");
      setNewSourceName("");
      setNewSourceUrl("");
      setNewSourceRaw("");
      showToast(
        data.syncError ? "err" : "ok",
        data.syncError
          ? `Source tersimpan, tapi sync gagal: ${data.syncError}`
          : "Source ditambahkan & diekstrak!"
      );
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal membuat source");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncSource(sourceId: string) {
    setBusyAction(`sync-${sourceId}`);
    try {
      const res = await fetch(`/api/sources/${sourceId}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal sync source");
      showToast("ok", "Source berhasil di-sync ulang");
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal sync source");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteSource(sourceId: string) {
    setBusyAction(`del-src-${sourceId}`);
    try {
      await fetch(`/api/sources/${sourceId}`, { method: "DELETE" });
      showToast("ok", "Source dihapus");
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create-rule");
    try {
      const res = await fetch("/api/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newRuleName,
          sourceId: newRuleSourceId,
          contentType: newRuleType,
          style: newRuleStyle,
          cronExpression: newRuleCron,
          approvalMode: newRuleApproval,
          targetChannelIds: newRuleChannels,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat automation rule");
      setNewRuleName("");
      showToast("ok", "Automation rule aktif & terjadwal!");
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal membuat automation");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunRuleNow(ruleId: string) {
    setBusyAction(`run-rule-${ruleId}`);
    try {
      const res = await fetch(`/api/automations/${ruleId}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menjalankan automation");
      showToast(
        "ok",
        `Automation selesai! ${data.result?.createdIds?.length ?? 0} konten baru dibuat.`
      );
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal menjalankan automation");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleRule(rule: AutomationRuleItem) {
    setBusyAction(`tog-rule-${rule.id}`);
    try {
      await fetch(`/api/automations/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      await refreshAll();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteRule(ruleId: string) {
    await fetch(`/api/automations/${ruleId}`, { method: "DELETE" });
    showToast("ok", "Automation rule dihapus");
    await refreshAll();
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create-channel");
    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newChanName,
          platform: newChanPlatform,
          dryRun: newChanDryRun,
          config: newChanConfig,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menambah channel");
      setNewChanName("");
      setNewChanConfig({});
      showToast("ok", "Channel pengiriman ditambahkan!");
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal menambah channel");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleChannel(channel: ChannelItem, field: "isActive" | "dryRun") {
    await fetch(`/api/channels/${channel.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !channel[field] }),
    });
    await refreshAll();
  }

  async function handleDeleteChannel(channelId: string) {
    await fetch(`/api/channels/${channelId}`, { method: "DELETE" });
    showToast("ok", "Channel dihapus");
    await refreshAll();
  }

  async function handleSaveBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!brandForm) return;
    setBusyAction("save-brand");
    try {
      const res = await fetch("/api/brand", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(brandForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan Brand Kit");
      showToast("ok", "Brand Kit berhasil disimpan!");
      await refreshAll();
    } catch (error) {
      showToast("err", error instanceof Error ? error.message : "Gagal menyimpan Brand Kit");
    } finally {
      setBusyAction(null);
    }
  }

  const filteredContents = contents.filter((item) => {
    if (contentFilter === "ALL") return true;
    if (contentFilter === "POSTER" || contentFilter === "SHORT_VIDEO") {
      return item.contentType === contentFilter;
    }
    return item.status === contentFilter;
  });

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: "overview", label: "Overview", icon: <Activity className="h-4 w-4" /> },
    {
      key: "studio",
      label: "Content Studio",
      icon: <Sparkles className="h-4 w-4" />,
      badge: overview?.stats.pendingApprovalCount || undefined,
    },
    { key: "sources", label: "Sources", icon: <Globe className="h-4 w-4" /> },
    { key: "automations", label: "Automation & Queue", icon: <Zap className="h-4 w-4" /> },
    { key: "settings", label: "Channels & Brand Kit", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-slate-950/90 p-5 md:flex md:flex-col">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-amber-500 text-white shadow-lg shadow-indigo-500/20">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">
              {overview?.brandKit.name || "Veloce Studio"}
            </h1>
            <p className="text-xs text-slate-400">Marketing Automation</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Queue Engine</span>
            <span className="font-semibold text-emerald-400">
              {overview?.system.queueMode || "LOCAL_DB"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">AI Engine</span>
            <span className="font-semibold text-indigo-300">
              {overview?.system.aiMode || "LOCAL_TEMPLATE"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Scheduler</span>
            <span className="font-semibold text-amber-300">
              {overview?.system.schedulerActive ? "Active" : "Paused"}
            </span>
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/85 px-6 py-4 backdrop-blur">
          <div>
            <h2 className="text-lg font-bold text-white">
              {navItems.find((n) => n.key === activeTab)?.label}
            </h2>
            <p className="text-xs text-slate-400">
              Otomasi pembuatan & pengiriman konten Poster & Video Pendek berbasis AI
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex gap-1 md:hidden">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={`rounded-lg p-2 ${
                    activeTab === item.key
                      ? "bg-indigo-500/20 text-indigo-300"
                      : "text-slate-400 hover:bg-slate-900"
                  }`}
                  title={item.label}
                >
                  {item.icon}
                </button>
              ))}
            </div>
            <button
              onClick={() => refreshAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </header>

        {toast && (
          <div className="px-6 pt-4">
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
                toast.type === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              {toast.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        <main className="flex-1 p-6">
          {loading ? (
            <div className="flex h-64 items-center justify-center gap-2 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Memuat Marketing Automation Studio...</span>
            </div>
          ) : null}

          {!loading && activeTab === "overview" && overview && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-medium">Total Konten</span>
                    <Layers className="h-4 w-4 text-indigo-400" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-white">
                    {overview.stats.totalContents}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {overview.stats.posterCount} Poster • {overview.stats.videoCount} Video Pendek
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-medium">Menunggu Approval</span>
                    <Clock className="h-4 w-4 text-amber-400" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-white">
                    {overview.stats.pendingApprovalCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">Siap ditinjau & dikirim</p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-medium">Sudah Terkirim</span>
                    <Send className="h-4 w-4 text-emerald-400" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-white">
                    {overview.stats.publishedCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {overview.stats.channelsCount} channel aktif
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-medium">Automation Aktif</span>
                    <Zap className="h-4 w-4 text-violet-400" />
                  </div>
                  <p className="mt-2 text-3xl font-bold text-white">
                    {overview.stats.activeRulesCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Dari {overview.stats.sourcesCount} sumber konten
                  </p>
                </div>
              </div>

              <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/50 via-slate-900 to-slate-900 p-6">
                <div className="mb-4 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-400" />
                  <h3 className="text-base font-bold text-white">
                    Quick Generate & Improvisasi Konten
                  </h3>
                </div>
                <div className="grid gap-4 md:grid-cols-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Source Materi
                    </label>
                    <select
                      value={quickSourceId}
                      onChange={(e) => setQuickSourceId(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    >
                      {sources.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Format Konten
                    </label>
                    <select
                      value={quickType}
                      onChange={(e) => setQuickType(e.target.value as ContentType)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    >
                      <option value="POSTER">Poster (1080x1350 PNG)</option>
                      <option value="SHORT_VIDEO">Video Pendek 9:16 (MP4)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Gaya Improvisasi
                    </label>
                    <select
                      value={quickStyle}
                      onChange={(e) => setQuickStyle(e.target.value as ImprovisationStyle)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    >
                      {Object.entries(STYLE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Mode Publikasi
                    </label>
                    <select
                      value={quickApproval}
                      onChange={(e) => setQuickApproval(e.target.value as ApprovalMode)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                    >
                      <option value="REQUIRE_APPROVAL">Review & Approve Dulu</option>
                      <option value="AUTO_PUBLISH">Auto-Publish Langsung</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <input
                    type="text"
                    value={quickInstruction}
                    onChange={(e) => setQuickInstruction(e.target.value)}
                    placeholder="Instruksi improvisasi tambahan (opsional, misal: tekankan diskon 30% minggu ini)"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500"
                  />
                  <button
                    disabled={busyAction !== null || sources.length === 0}
                    onClick={() => handleQuickGenerate()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:opacity-95 disabled:opacity-50"
                  >
                    {busyAction?.startsWith("gen-") ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Generate Sekarang
                  </button>
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Konten Terbaru</h3>
                    <button
                      onClick={() => setActiveTab("studio")}
                      className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                    >
                      Lihat Semua →
                    </button>
                  </div>
                  {overview.recentContents.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-400">
                      Belum ada konten. Klik Generate Sekarang di atas untuk membuat Poster atau Video Pendek pertama.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {overview.recentContents.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                        >
                          <div className="flex items-center gap-3 overflow-hidden">
                            {item.thumbnailUrl ? (
                              <img
                                src={item.thumbnailUrl}
                                alt={item.title}
                                className="h-12 w-10 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800">
                                {item.contentType === "POSTER" ? (
                                  <ImageIcon className="h-4 w-4 text-indigo-400" />
                                ) : (
                                  <Film className="h-4 w-4 text-amber-400" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-400">
                                {item.contentType} • {formatDate(item.createdAt)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              STATUS_BADGE[item.status] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Log Pengiriman Terbaru</h3>
                    <button
                      onClick={() => setActiveTab("automations")}
                      className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                    >
                      Monitor Queue →
                    </button>
                  </div>
                  {overview.recentDeliveries.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-400">
                      Belum ada riwayat pengiriman ke channel.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {overview.recentDeliveries.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">
                              {log.contentItem?.title || "Konten"}
                            </p>
                            <p className="text-slate-400">
                              {log.channel?.name || log.platform} • {formatDate(log.sentAt)}
                            </p>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                              STATUS_BADGE[log.status] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {!loading && activeTab === "studio" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { k: "ALL", label: "Semua" },
                    { k: "POSTER", label: "Poster" },
                    { k: "SHORT_VIDEO", label: "Video Pendek" },
                    { k: "PENDING_APPROVAL", label: "Pending Approval" },
                    { k: "PUBLISHED", label: "Published" },
                  ].map((f) => (
                    <button
                      key={f.k}
                      onClick={() => setContentFilter(f.k)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                        contentFilter === f.k
                          ? "bg-indigo-500 text-white"
                          : "border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    disabled={busyAction !== null || sources.length === 0}
                    onClick={() => handleQuickGenerate({ contentType: "POSTER" })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />+ Generate Poster
                  </button>
                  <button
                    disabled={busyAction !== null || sources.length === 0}
                    onClick={() => handleQuickGenerate({ contentType: "SHORT_VIDEO" })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    <Film className="h-3.5 w-3.5" />+ Generate Video 9:16
                  </button>
                </div>
              </div>

              {filteredContents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 p-12 text-center text-sm text-slate-400">
                  Belum ada konten untuk filter ini.
                </div>
              ) : (
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {filteredContents.map((item) => {
                    const isEditing = editingContentId === item.id;
                    return (
                      <article
                        key={item.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
                      >
                        <div className="relative flex aspect-[4/5] items-center justify-center bg-slate-950">
                          {item.contentType === "SHORT_VIDEO" && item.assetUrl ? (
                            <video
                              src={item.assetUrl}
                              poster={item.thumbnailUrl || undefined}
                              controls
                              playsInline
                              className="h-full w-full object-contain"
                            />
                          ) : item.assetUrl ? (
                            <img
                              src={item.assetUrl}
                              alt={item.title}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="text-xs text-slate-500">Asset tidak tersedia</span>
                          )}

                          <div className="absolute left-3 top-3 flex gap-1.5">
                            <span className="rounded-lg bg-slate-950/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                              {item.contentType === "POSTER" ? "POSTER" : "SHORT VIDEO"}
                            </span>
                            <span className="rounded-lg bg-indigo-500/80 px-2 py-1 text-[10px] font-semibold text-white">
                              {item.aiProvider}
                            </span>
                          </div>

                          <span
                            className={`absolute right-3 top-3 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur ${
                              STATUS_BADGE[item.status] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col p-4">
                          <h4 className="line-clamp-1 text-sm font-bold text-white">
                            {item.title}
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {STYLE_LABELS[item.style]} • {formatDate(item.createdAt)}
                          </p>

                          {isEditing ? (
                            <div className="mt-3 space-y-2.5">
                              <textarea
                                rows={4}
                                value={editCaption}
                                onChange={(e) => setEditCaption(e.target.value)}
                                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 text-xs text-white outline-none focus:border-indigo-500"
                              />
                              <input
                                type="text"
                                value={editHashtags}
                                onChange={(e) => setEditHashtags(e.target.value)}
                                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-indigo-300 outline-none focus:border-indigo-500"
                              />
                              <input
                                type="datetime-local"
                                value={scheduleInput}
                                onChange={(e) => setScheduleInput(e.target.value)}
                                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-indigo-500"
                              />
                              <div className="flex gap-2">
                                <button
                                  onClick={() =>
                                    handleUpdateContentStatus(
                                      item.id,
                                      {
                                        caption: editCaption,
                                        hashtags: editHashtags,
                                        ...(scheduleInput
                                          ? {
                                              status: "SCHEDULED",
                                              scheduledFor: new Date(scheduleInput).toISOString(),
                                            }
                                          : {}),
                                      },
                                      "Perubahan konten disimpan"
                                    )
                                  }
                                  className="flex-1 rounded-lg bg-indigo-500 py-1.5 text-xs font-semibold text-white"
                                >
                                  Simpan
                                </button>
                                <button
                                  onClick={() => setEditingContentId(null)}
                                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-3 flex-1 space-y-2">
                              <p className="line-clamp-3 whitespace-pre-line text-xs text-slate-300">
                                {item.caption}
                              </p>
                              <p className="truncate text-xs text-indigo-400">{item.hashtags}</p>
                              {item.scheduledFor && item.status === "SCHEDULED" && (
                                <p className="text-xs text-violet-300">
                                  Terjadwal: {formatDate(item.scheduledFor)}
                                </p>
                              )}
                              {item.errorMessage && (
                                <p className="rounded-lg bg-rose-500/10 p-2 text-[11px] text-rose-300">
                                  {item.errorMessage}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                            <button
                              disabled={busyAction !== null}
                              onClick={() => handlePublishNow(item.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {busyAction === `pub-${item.id}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              Kirim Sekarang
                            </button>

                            <button
                              onClick={() => {
                                setEditingContentId(item.id);
                                setEditCaption(item.caption);
                                setEditHashtags(item.hashtags);
                                setScheduleInput("");
                              }}
                              className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                            >
                              Edit / Jadwal
                            </button>

                            {item.assetUrl && (
                              <a
                                href={item.assetUrl}
                                download
                                className="rounded-xl border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
                                title="Download Asset"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            )}

                            <button
                              onClick={() => handleDeleteContent(item.id)}
                              className="rounded-xl border border-slate-800 p-2 text-rose-400 hover:bg-rose-500/10"
                              title="Hapus"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === "sources" && (
            <div className="grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateSource}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-1"
              >
                <div className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Tambah Source Materi</h3>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Nama Source</label>
                  <input
                    required
                    value={newSourceName}
                    onChange={(e) => setNewSourceName(e.target.value)}
                    placeholder="Contoh: Blog Produk / Promo Akhir Bulan"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Tipe Source</label>
                  <select
                    value={newSourceType}
                    onChange={(e) => setNewSourceType(e.target.value as SourceType)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  >
                    <option value="MANUAL_TEXT">Manual Brief / Info Produk</option>
                    <option value="URL">Link Website / Artikel (Scraper)</option>
                    <option value="RSS">RSS Feed Otomatis</option>
                  </select>
                </div>

                {newSourceType === "MANUAL_TEXT" ? (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Isi Materi / Brief Produk
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={newSourceRaw}
                      onChange={(e) => setNewSourceRaw(e.target.value)}
                      placeholder="Tulis detail produk, keunggulan, promo, atau berita yang ingin diimprovisasi menjadi poster/video..."
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">URL Target</label>
                    <input
                      required
                      type="url"
                      value={newSourceUrl}
                      onChange={(e) => setNewSourceUrl(e.target.value)}
                      placeholder={
                        newSourceType === "RSS"
                          ? "https://example.com/feed.xml"
                          : "https://example.com/artikel-produk"
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  {busyAction === "create-source" ? "Menyimpan..." : "Simpan & Ekstrak Source"}
                </button>
              </form>

              <div className="space-y-4 lg:col-span-2">
                {sources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 rounded-xl bg-slate-800 p-2 text-indigo-300">
                          {src.type === "RSS" ? (
                            <Rss className="h-4 w-4" />
                          ) : src.type === "URL" ? (
                            <Globe className="h-4 w-4" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">{src.name}</h4>
                          <p className="text-xs text-slate-400">
                            {src.type} • Sync terakhir: {formatDate(src.lastSyncedAt)} •{" "}
                            {src._count?.contents ?? 0} konten dibuat
                          </p>
                          {src.url && (
                            <p className="mt-1 truncate text-xs text-indigo-400">{src.url}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={busyAction !== null}
                          onClick={() => handleSyncSource(src.id)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                        >
                          Sync
                        </button>
                        <button
                          disabled={busyAction !== null}
                          onClick={() =>
                            handleQuickGenerate({ sourceId: src.id, contentType: "POSTER" })
                          }
                          className="rounded-lg bg-indigo-500/20 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/30"
                        >
                          + Poster
                        </button>
                        <button
                          disabled={busyAction !== null}
                          onClick={() =>
                            handleQuickGenerate({ sourceId: src.id, contentType: "SHORT_VIDEO" })
                          }
                          className="rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
                        >
                          + Video
                        </button>
                        <button
                          onClick={() => handleDeleteSource(src.id)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {src.lastExtractedBody && (
                      <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                        <p className="font-semibold text-slate-200">{src.lastExtractedTitle}</p>
                        <p className="mt-1 line-clamp-3 text-slate-400">{src.lastExtractedBody}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && activeTab === "automations" && (
            <div className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-3">
                <form
                  onSubmit={handleCreateRule}
                  className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
                >
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">Buat Automation Rule</h3>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Nama Pipeline</label>
                    <input
                      required
                      value={newRuleName}
                      onChange={(e) => setNewRuleName(e.target.value)}
                      placeholder="Contoh: Reels Harian Jam 9 Pagi"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Source</label>
                    <select
                      value={newRuleSourceId}
                      onChange={(e) => setNewRuleSourceId(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none"
                    >
                      {sources.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Format</label>
                      <select
                        value={newRuleType}
                        onChange={(e) => setNewRuleType(e.target.value as RuleContentType)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="BOTH">Poster + Video</option>
                        <option value="POSTER">Poster Saja</option>
                        <option value="SHORT_VIDEO">Video Saja</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Mode Kirim</label>
                      <select
                        value={newRuleApproval}
                        onChange={(e) => setNewRuleApproval(e.target.value as ApprovalMode)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="REQUIRE_APPROVAL">Approval Dulu</option>
                        <option value="AUTO_PUBLISH">Auto-Publish</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Gaya Improvisasi</label>
                    <select
                      value={newRuleStyle}
                      onChange={(e) => setNewRuleStyle(e.target.value as ImprovisationStyle)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {Object.entries(STYLE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Jadwal Cron (contoh: 0 9 * * * = tiap jam 09:00)
                    </label>
                    <input
                      required
                      value={newRuleCron}
                      onChange={(e) => setNewRuleCron(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs text-slate-400">Target Channels</label>
                    <div className="space-y-1.5">
                      {channels.map((ch) => (
                        <label
                          key={ch.id}
                          className="flex items-center gap-2 text-xs text-slate-300"
                        >
                          <input
                            type="checkbox"
                            checked={newRuleChannels.includes(ch.id)}
                            onChange={(e) => {
                              setNewRuleChannels((prev) =>
                                e.target.checked
                                  ? [...prev, ch.id]
                                  : prev.filter((id) => id !== ch.id)
                              );
                            }}
                          />
                          <span>
                            {ch.name} ({ch.platform})
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction !== null || sources.length === 0}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    Simpan Automation Rule
                  </button>
                </form>

                <div className="space-y-4 lg:col-span-2">
                  {rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white">{rule.name}</h4>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              rule.isActive
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {rule.isActive ? "ACTIVE" : "PAUSED"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          Source: {rule.source?.name} • Format: {rule.contentType} • Cron:{" "}
                          <code className="text-indigo-300">{rule.cronExpression}</code> •{" "}
                          {rule.approvalMode}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Terakhir jalan: {formatDate(rule.lastRunAt)} • Total konten:{" "}
                          {rule._count?.contents ?? 0}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          disabled={busyAction !== null}
                          onClick={() => handleRunRuleNow(rule.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                        >
                          {busyAction === `run-rule-${rule.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          Jalankan Sekarang
                        </button>
                        <button
                          onClick={() => handleToggleRule(rule)}
                          className="rounded-xl border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
                          title={rule.isActive ? "Pause" : "Aktifkan"}
                        >
                          {rule.isActive ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => handleDeleteRule(rule.id)}
                          className="rounded-xl border border-slate-800 p-2 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-3 text-sm font-bold text-white">
                    Background Job Queue ({overview?.system.queueMode})
                  </h3>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {jobs.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada job tercatat.</p>
                    ) : (
                      jobs.map((job) => (
                        <div
                          key={job.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-white">{job.jobType}</p>
                            <p className="text-slate-400">
                              {job.queueMode} • Attempt {job.attempts} • {formatDate(job.createdAt)}
                            </p>
                            {job.errorMessage && (
                              <p className="text-rose-400">{job.errorMessage}</p>
                            )}
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              STATUS_BADGE[job.status] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {job.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-3 text-sm font-bold text-white">Riwayat Delivery Channel</h3>
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {deliveries.length === 0 ? (
                      <p className="text-xs text-slate-400">Belum ada pengiriman.</p>
                    ) : (
                      deliveries.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">
                              {d.channel?.name || d.platform}
                            </p>
                            <p className="truncate text-slate-400">
                              {d.contentItem?.title} • {formatDate(d.sentAt)}
                            </p>
                            {d.errorMessage && <p className="text-rose-400">{d.errorMessage}</p>}
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              STATUS_BADGE[d.status] || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {d.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {!loading && activeTab === "settings" && brandForm && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleSaveBrand}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
              >
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Brand Kit & Identitas Visual</h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Nama Brand</label>
                    <input
                      value={brandForm.name}
                      onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Tagline</label>
                    <input
                      value={brandForm.tagline}
                      onChange={(e) => setBrandForm({ ...brandForm, tagline: e.target.value })}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Primary</label>
                    <input
                      type="color"
                      value={brandForm.primaryColor}
                      onChange={(e) =>
                        setBrandForm({ ...brandForm, primaryColor: e.target.value })
                      }
                      className="h-10 w-full cursor-pointer rounded-xl border border-slate-700 bg-slate-950 p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Accent</label>
                    <input
                      type="color"
                      value={brandForm.accentColor}
                      onChange={(e) =>
                        setBrandForm({ ...brandForm, accentColor: e.target.value })
                      }
                      className="h-10 w-full cursor-pointer rounded-xl border border-slate-700 bg-slate-950 p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Background</label>
                    <input
                      type="color"
                      value={brandForm.backgroundColor}
                      onChange={(e) =>
                        setBrandForm({ ...brandForm, backgroundColor: e.target.value })
                      }
                      className="h-10 w-full cursor-pointer rounded-xl border border-slate-700 bg-slate-950 p-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Tone of Voice</label>
                  <input
                    value={brandForm.toneOfVoice}
                    onChange={(e) => setBrandForm({ ...brandForm, toneOfVoice: e.target.value })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Target Audience</label>
                  <input
                    value={brandForm.targetAudience}
                    onChange={(e) =>
                      setBrandForm({ ...brandForm, targetAudience: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Default CTA</label>
                    <input
                      value={brandForm.defaultCta}
                      onChange={(e) => setBrandForm({ ...brandForm, defaultCta: e.target.value })}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Default Hashtags</label>
                    <input
                      value={brandForm.defaultHashtags}
                      onChange={(e) =>
                        setBrandForm({ ...brandForm, defaultHashtags: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="w-full rounded-xl bg-indigo-500 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400"
                >
                  Simpan Brand Kit
                </button>
              </form>

              <div className="space-y-5">
                <form
                  onSubmit={handleCreateChannel}
                  className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
                >
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-emerald-400" />
                    <h3 className="text-sm font-bold text-white">Tambah Channel Pengiriman</h3>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      value={newChanName}
                      onChange={(e) => setNewChanName(e.target.value)}
                      placeholder="Nama Channel (misal: IG Official)"
                      className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                    <select
                      value={newChanPlatform}
                      onChange={(e) => {
                        setNewChanPlatform(e.target.value as ChannelPlatform);
                        setNewChanConfig({});
                      }}
                      className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    >
                      {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {newChanPlatform === "TELEGRAM" && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        placeholder="Bot Token"
                        value={newChanConfig.botToken || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, botToken: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                      <input
                        placeholder="Chat ID / @channel"
                        value={newChanConfig.chatId || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, chatId: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}

                  {newChanPlatform === "INSTAGRAM" && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        placeholder="IG User ID"
                        value={newChanConfig.igUserId || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, igUserId: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                      <input
                        placeholder="Meta Access Token"
                        value={newChanConfig.accessToken || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, accessToken: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}

                  {(newChanPlatform === "WEBHOOK" ||
                    newChanPlatform === "TIKTOK" ||
                    newChanPlatform === "YOUTUBE_SHORTS") && (
                    <input
                      placeholder="Webhook URL (n8n / Make / API endpoint)"
                      value={newChanConfig.webhookUrl || ""}
                      onChange={(e) =>
                        setNewChanConfig({ ...newChanConfig, webhookUrl: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  )}

                  {newChanPlatform === "WHATSAPP" && (
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        placeholder="Phone Number ID"
                        value={newChanConfig.phoneNumberId || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, phoneNumberId: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                      <input
                        placeholder="Access Token"
                        value={newChanConfig.accessToken || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, accessToken: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                      <input
                        placeholder="Recipient (628xxx)"
                        value={newChanConfig.recipientPhone || ""}
                        onChange={(e) =>
                          setNewChanConfig({ ...newChanConfig, recipientPhone: e.target.value })
                        }
                        className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={newChanDryRun}
                      onChange={(e) => setNewChanDryRun(e.target.checked)}
                    />
                    <span>Aktifkan Mode Dry Run (Simulasi aman di lokal tanpa API key asli)</span>
                  </label>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Tambah Channel
                  </button>
                </form>

                <div className="space-y-2.5">
                  {channels.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-xs"
                    >
                      <div>
                        <p className="font-bold text-white">{ch.name}</p>
                        <p className="text-slate-400">
                          {ch.platform} • Terkirim: {ch._count?.deliveryLogs ?? 0}x
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleChannel(ch, "dryRun")}
                          className={`rounded-lg px-2.5 py-1 font-semibold ${
                            ch.dryRun
                              ? "bg-indigo-500/20 text-indigo-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {ch.dryRun ? "DRY RUN" : "LIVE API"}
                        </button>
                        <button
                          onClick={() => handleToggleChannel(ch, "isActive")}
                          className={`rounded-lg px-2.5 py-1 font-semibold ${
                            ch.isActive
                              ? "bg-slate-800 text-slate-200"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {ch.isActive ? "Aktif" : "Nonaktif"}
                        </button>
                        <button
                          onClick={() => handleDeleteChannel(ch.id)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
