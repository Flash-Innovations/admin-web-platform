import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";
import {
  ShieldCheck,
  Users,
  Swords,
  BookOpen,
  ArrowRight,
  RefreshCw,
  CreditCard,
  TrendingUp,
  TrendingDown,
  FileText,
  ShoppingBag,
  Activity,
  Share2,
  ShieldAlert,
  Code2,
  Award,
  CheckCircle2
} from "lucide-react";
import { adminService } from "../../services/adminService";
import arenaAdminService from "../../services/arenaAdminService";
import { useNotifications } from "../../context/NotificationContext";
import { Card } from "../../components/common/Card";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { cn } from "../../utils/cn";

const TIME_RANGES = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 28 days", days: 28 },
  { label: "Last 90 days", days: 90 }
];

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
}

function DeltaPill({ delta }) {
  if (delta === undefined || delta === null) return null;
  const isUp = delta > 0;
  const isDown = delta < 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border",
        isUp && "bg-emerald-50 text-emerald-700 border-emerald-200",
        isDown && "bg-rose-50 text-rose-700 border-rose-200",
        !isUp && !isDown && "bg-slate-100 text-slate-600 border-slate-200"
      )}
    >
      {isUp && <TrendingUp className="w-3 h-3" />}
      {isDown && <TrendingDown className="w-3 h-3" />}
      {isUp ? `+${delta}%` : `${delta}%`} vs prev
    </span>
  );
}

export function SuperAdminDashboard() {
  const { showError } = useNotifications();
  const showErrorRef = useRef(showError);
  showErrorRef.current = showError;
  const navigate = useNavigate();

  const [days, setDays] = useState(28);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [b2cSeries, setB2cSeries] = useState(null);
  const [arenaStats, setArenaStats] = useState(null);
  const [arenaSeries, setArenaSeries] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const loadDashboard = useCallback(async (selectedDays = days) => {
    try {
      setLoading(true);
      const [ovRes, b2cTsRes, arenaRes, arenaTsRes] = await Promise.all([
        adminService.getOverview().catch(() => null),
        adminService.getAnalyticsTimeseries(selectedDays).catch(() => null),
        arenaAdminService.getArenaStats().catch(() => null),
        arenaAdminService.getArenaTimeseries(selectedDays).catch(() => null)
      ]);

      if (ovRes?.success && ovRes.stats) setOverview(ovRes.stats);
      if (b2cTsRes?.success) setB2cSeries(b2cTsRes);
      if (arenaRes?.success && arenaRes.stats) setArenaStats(arenaRes.stats);
      if (arenaTsRes?.success) setArenaSeries(arenaTsRes);
      setLastSyncedAt(new Date());

      if (!ovRes && !arenaRes) {
        showErrorRef.current("Unable to load platform telemetry services.");
      }
    } catch (err) {
      console.error("Failed to load Play Console dashboard:", err);
      showErrorRef.current("Could not connect to analytics backend.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadDashboard(days);
  }, [days, loadDashboard]);

  // Merge B2C signup/revenue series and Arena match/active-player series by UTC date
  const combinedTimeline = useMemo(() => {
    const map = new Map();
    (b2cSeries?.series || []).forEach((row) => {
      map.set(row.date, {
        date: row.date,
        label: formatShortDate(row.date),
        newUsers: row.newUsers || 0,
        revenue: row.revenue || 0,
        paidOrders: row.paidOrders || 0,
        activeCompetitors: 0,
        totalMatches: 0,
        ranked: 0,
        casual: 0,
        aiRival: 0,
        contestStage: 0
      });
    });

    (arenaSeries?.series || []).forEach((row) => {
      const existing = map.get(row.date) || {
        date: row.date,
        label: formatShortDate(row.date),
        newUsers: 0,
        revenue: 0,
        paidOrders: 0
      };
      map.set(row.date, {
        ...existing,
        activeCompetitors: row.activeCompetitors || 0,
        totalMatches: row.totalMatches || 0,
        ranked: row.ranked || 0,
        casual: row.casual || 0,
        aiRival: row.aiRival || 0,
        contestStage: row.contestStage || 0
      });
    });

    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [b2cSeries, arenaSeries]);

  const inviteFunnelData = useMemo(() => {
    const inv = arenaStats?.invites || {};
    return [
      { stage: "Created", Duels: inv.duelCodesCreated || 0, Contests: inv.contestsCreated || 0 },
      { stage: "Shared", Duels: inv.duelShared || 0, Contests: inv.contestShared || 0 },
      { stage: "Clicks", Duels: inv.duelLinkClicks || 0, Contests: inv.contestLinkClicks || 0 },
      { stage: "Unique Opens", Duels: inv.duelUniqueOpens || 0, Contests: inv.contestUniqueOpens || 0 },
      { stage: "Joined", Duels: inv.duelJoined || 0, Contests: inv.contestJoined || 0 }
    ];
  }, [arenaStats]);

  const tierDistributionData = useMemo(() => {
    const dist = arenaStats?.gladiators?.tierDistribution || {};
    return Object.entries(dist).map(([tier, count]) => ({ tier, count }));
  }, [arenaStats]);

  const duelStats = arenaStats?.duels || {};
  const integrityStats = arenaStats?.integrity || {};
  const inviteStats = arenaStats?.invites || {};
  const arenaSummary = arenaSeries?.summary || {};
  const b2cSummary = b2cSeries?.summary || {};

  const totalInviteClicks = (inviteStats.duelLinkClicks || 0) + (inviteStats.contestLinkClicks || 0);
  const totalInviteJoined = (inviteStats.duelJoined || 0) + (inviteStats.contestJoined || 0);
  const inviteConversionPct = totalInviteClicks > 0
    ? ((totalInviteJoined / totalInviteClicks) * 100).toFixed(1)
    : "0.0";

  const cleanMatchRate = arenaSummary.cleanMatchRateCurrent ?? 100;
  const cleanDelta =
    arenaSummary.cleanMatchRateCurrent !== undefined && arenaSummary.cleanMatchRatePrevious !== undefined
      ? Number((arenaSummary.cleanMatchRateCurrent - arenaSummary.cleanMatchRatePrevious).toFixed(1))
      : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Play Console Top Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-200">
                <Activity className="w-3.5 h-3.5" />
                Platform App Analytics
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200">
                <CheckCircle2 className="w-3 h-3" />
                Zero-PII Telemetry Active
              </span>
              {lastSyncedAt && (
                <span className="text-[11px] text-slate-400 font-mono">
                  Synced {lastSyncedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Flash Platform Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Monitor user acquisition, active Arena engagement, match integrity vitals, invite conversion, and store revenue across Flash Arena and B2C services.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Selector Pills (Play Console Style) */}
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              {TIME_RANGES.map((range) => (
                <button
                  key={range.days}
                  onClick={() => setDays(range.days)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                    days === range.days
                      ? "bg-white text-indigo-700 shadow-xs border border-slate-200/80"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {range.label}
                </button>
              ))}
            </div>

            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={() => loadDashboard(days)}
              loading={loading}
              className="border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={FileText}
              onClick={() => navigate("/super-admin/reports")}
              className="bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              4-Pillar Reports
            </Button>
          </div>
        </div>
      </div>

      {/* Play Console 6-Tile App Performance Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. User Acquisition */}
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                New User Signups ({days}d)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  {(b2cSummary.newUsersCurrent ?? 0).toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">
                  / {(overview?.totalStudents ?? 0).toLocaleString()} total
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <DeltaPill delta={b2cSummary.newUsersDeltaPct ?? 0} />
            <span className="text-slate-400">
              {overview?.batch2028Percent ?? 0}% primary cohort
            </span>
          </div>
        </Card>

        {/* 2. Active Competitors (DAU / WAU / Window) */}
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Active Competitors ({days}d)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  {(arenaSummary.activeCompetitorsCurrent ?? 0).toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">
                  DAU {arenaSummary.dauToday ?? 0} | WAU {arenaSummary.wau7d ?? 0}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
              <Activity className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <DeltaPill delta={arenaSummary.activeCompetitorsDeltaPct ?? 0} />
            <span className="text-slate-400">
              Avg rating {arenaStats?.gladiators?.averageRating ?? 1200} ELO
            </span>
          </div>
        </Card>

        {/* 3. Matches & Contests Volume */}
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Arena Matches ({days}d)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  {(arenaSummary.matchesCurrent ?? 0).toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">
                  / {(duelStats.total ?? 0).toLocaleString()} all-time
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Swords className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <DeltaPill delta={arenaSummary.matchesDeltaPct ?? 0} />
            <span className="text-slate-400">
              {arenaSummary.completionRateCurrent ?? 100}% completed
            </span>
          </div>
        </Card>

        {/* 4. App & Integrity Vitals */}
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Clean Match Rate (Vitals)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span
                  className={cn(
                    "text-2xl font-black",
                    cleanMatchRate >= 95 ? "text-emerald-700" : cleanMatchRate >= 85 ? "text-amber-700" : "text-rose-700"
                  )}
                >
                  {cleanMatchRate}%
                </span>
                <span className="text-xs text-slate-400">
                  {arenaSummary.flaggedCurrent ?? 0} flagged ({days}d)
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <DeltaPill delta={cleanDelta} />
            <span className="text-slate-400">
              {integrityStats.bannedUsersCount ?? 0} suspended accounts
            </span>
          </div>
        </Card>

        {/* 5. Invite & Share Conversion */}
        <Card
          onClick={() => navigate("/super-admin/arena?tab=INVITES")}
          className="p-5 border-slate-200 bg-white cursor-pointer hover:border-indigo-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Invite Link Conversion
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  {inviteConversionPct}%
                </span>
                <span className="text-xs text-slate-400">
                  {totalInviteJoined} joined / {totalInviteClicks} clicks
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-violet-50 text-violet-600">
              <Share2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <Badge variant="primary" size="sm">Zero-PII Funnel</Badge>
            <span className="text-indigo-600 font-semibold inline-flex items-center gap-1">
              Open Funnel <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </Card>

        {/* 6. Store Revenue & Subscriptions */}
        <Card
          onClick={() => navigate("/super-admin/store")}
          className="p-5 border-slate-200 bg-white cursor-pointer hover:border-emerald-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Revenue ({days}d GMV)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  ₹{(b2cSummary.revenueCurrent ?? 0).toLocaleString()}
                </span>
                <span className="text-xs text-slate-400">
                  All-time ₹{(overview?.financials?.totalGmv ?? 0).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <DeltaPill delta={b2cSummary.revenueDeltaPct ?? 0} />
            <span className="text-slate-400">
              {overview?.subscribers?.totalPaid ?? 0} paid subscribers
            </span>
          </div>
        </Card>
      </div>

      {/* Primary Charts Row: User Growth & Daily Arena Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                User Acquisition vs Active Competitors
              </h3>
              <p className="text-xs text-slate-500">
                Daily new signups alongside unique active Arena players ({days}-day trend)
              </p>
            </div>
            <Badge variant="primary" size="sm">Daily Trend</Badge>
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={combinedTimeline} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradNewUsers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradActivePlayers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={16} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="newUsers"
                  name="New Signups"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  fill="url(#gradNewUsers)"
                />
                <Area
                  type="monotone"
                  dataKey="activeCompetitors"
                  name="Active Competitors"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  fill="url(#gradActivePlayers)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daily Matches by Queue
              </h3>
              <p className="text-xs text-slate-500">
                Ranked, Casual, AI Rival, and Contest Stage matches per day
              </p>
            </div>
            <Badge variant="warning" size="sm">{arenaSummary.matchesCurrent ?? 0} Matches</Badge>
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={combinedTimeline} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={16} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ranked" stackId="q" name="Ranked" fill="#4f46e5" radius={[0, 0, 0, 0]} />
                <Bar dataKey="casual" stackId="q" name="Casual" fill="#10b981" />
                <Bar dataKey="aiRival" stackId="q" name="AI Rival" fill="#f59e0b" />
                <Bar dataKey="contestStage" stackId="q" name="Contest Stage" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Secondary Charts Row: Revenue Trend vs Invite Acquisition Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Store &amp; Plan Revenue Trend
              </h3>
              <p className="text-xs text-slate-500">
                Daily verified INR GMV ({b2cSummary.paidOrdersCurrent ?? 0} paid orders in window)
              </p>
            </div>
            <Badge variant="success" size="sm">MRR ₹{overview?.financials?.mrrEstimate ?? 0}</Badge>
          </div>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={combinedTimeline} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={16} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  formatter={(value) => [`₹${Number(value).toLocaleString()}`, "Revenue"]}
                  contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue (INR)"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#gradRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Invite &amp; Share Conversion Funnel
              </h3>
              <p className="text-xs text-slate-500">
                Zero-PII attribution across 1v1 Duel rooms and Contest Studio links
              </p>
            </div>
            <button
              onClick={() => navigate("/super-admin/arena?tab=INVITES")}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
            >
              View Breakdown <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={inviteFunnelData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Duels" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Contests" fill="#06b6d4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* App Vitals, Gladiator ELO Distribution & Mode/Language Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Integrity Vitals (Play Console Android Vitals style) */}
        <Card className="p-5 border-slate-200 bg-white space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Arena Quality &amp; Vitals</h3>
                <p className="text-[11px] text-slate-500">Match health &amp; anti-cheat thresholds</p>
              </div>
            </div>
            <Badge variant={cleanMatchRate >= 90 ? "success" : "warning"} size="sm">
              {cleanMatchRate >= 90 ? "Healthy" : "Monitor"}
            </Badge>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <span>Clean Match Rate ({days}d)</span>
                <span>{cleanMatchRate}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, cleanMatchRate))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <span>Match Completion Rate ({days}d)</span>
                <span>{arenaSummary.completionRateCurrent ?? 100}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, arenaSummary.completionRateCurrent ?? 100))}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] text-slate-500">All-Time Flagged</div>
                <div className="text-base font-black text-amber-700">{integrityStats.flaggedMatchesCount ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] text-slate-500">Disqualified</div>
                <div className="text-base font-black text-rose-700">{integrityStats.disqualifiedMatchesCount ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] text-slate-500">Live Active Matches</div>
                <div className="text-base font-black text-indigo-700">{duelStats.inProgress ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[11px] text-slate-500">Matchmaking Queue</div>
                <div className="text-base font-black text-slate-800">{duelStats.activeQueueCount ?? 0}</div>
              </div>
            </div>
          </div>
        </Card>

        {/* Gladiator ELO Tier Distribution */}
        <Card className="p-5 border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Gladiator ELO Distribution</h3>
                <p className="text-[11px] text-slate-500">
                  {arenaStats?.gladiators?.activeCompetitors ?? 0} ranked contenders
                </p>
              </div>
            </div>
            <Badge variant="warning" size="sm">Avg {arenaStats?.gladiators?.averageRating ?? 1200}</Badge>
          </div>
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tierDistributionData} layout="vertical" margin={{ top: 0, right: 16, left: 16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis type="category" dataKey="tier" width={92} tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#e2e8f0", fontSize: 12 }} />
                <Bar dataKey="count" name="Players" fill="#f59e0b" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Game Modes & Languages */}
        <Card className="p-5 border-slate-200 bg-white space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <Code2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Mode &amp; Runtime Mix ({days}d)</h3>
                <p className="text-[11px] text-slate-500">Popular battle formats &amp; languages</p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Game Modes</div>
            <div className="grid grid-cols-2 gap-2">
              {(arenaSeries?.gameModes || []).map((item) => (
                <div key={item.mode} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 truncate">{item.label}</span>
                  <span className="text-xs font-black text-indigo-700 ml-2">{item.count}</span>
                </div>
              ))}
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pt-2">Top Languages</div>
            <div className="flex flex-wrap gap-2">
              {(arenaSeries?.languages || []).length > 0 ? (
                arenaSeries.languages.map((lang) => (
                  <span
                    key={lang.language}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold border border-indigo-100"
                  >
                    <span className="uppercase">{lang.language}</span>
                    <span className="font-black text-indigo-900">{lang.count}</span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No submissions recorded in selected range.</span>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Navigation Strip for Kept Modules Only */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => navigate("/super-admin/arena")}
          className="p-5 rounded-2xl bg-gradient-to-br from-rose-500/10 via-rose-500/5 to-white border border-rose-200/80 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-rose-600 text-white shadow-sm">
              <Swords className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-rose-600 group-hover:translate-x-1 transition-transform" />
          </div>
          <h4 className="mt-3 text-sm font-bold text-slate-900">1v1 Esports Arena</h4>
          <p className="mt-1 text-xs text-slate-500">
            God Mode match monitor, contests, integrity bans, and Invite Funnel.
          </p>
        </div>

        <div
          onClick={() => navigate("/super-admin/store")}
          className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-white border border-emerald-200/80 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-sm">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-1 transition-transform" />
          </div>
          <h4 className="mt-3 text-sm font-bold text-slate-900">Store &amp; Plans</h4>
          <p className="mt-1 text-xs text-slate-500">
            Configure plans, festive bundles, passes, and discount coupons.
          </p>
        </div>

        <div
          onClick={() => navigate("/super-admin/questions")}
          className="p-5 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-indigo-500/5 to-white border border-indigo-200/80 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-indigo-600 group-hover:translate-x-1 transition-transform" />
          </div>
          <h4 className="mt-3 text-sm font-bold text-slate-900">Question Bank</h4>
          <p className="mt-1 text-xs text-slate-500">
            Curate coding problems, MCQs, and topic banks across the platform.
          </p>
        </div>

        <div
          onClick={() => navigate("/super-admin/reports")}
          className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-white border border-amber-200/80 cursor-pointer hover:shadow-md transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-amber-500 text-white shadow-sm">
              <FileText className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 group-hover:translate-x-1 transition-transform" />
          </div>
          <h4 className="mt-3 text-sm font-bold text-slate-900">4-Pillar Reports</h4>
          <p className="mt-1 text-xs text-slate-500">
            Export financial, investor, college partnership, and brand CSV decks.
          </p>
        </div>
      </div>
    </div>
  );
}
