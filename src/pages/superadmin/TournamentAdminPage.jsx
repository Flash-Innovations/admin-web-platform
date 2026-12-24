import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Swords,
  Trophy,
  Users,
  Shield,
  Play,
  Eye,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Search,
  XCircle,
  Plus,
  Trash2,
  Star,
  Ban,
  CheckCircle2,
  Sliders,
  ShieldAlert,
  Activity,
  Share2
} from "lucide-react";
import arenaAdminService from "../../services/arenaAdminService";
import { useNotifications } from "../../context/NotificationContext";

export function TournamentAdminPage() {
  const { addNotification } = useNotifications();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = ["TOURNAMENT", "CONTESTS", "INVITES", "ANTICHEAT", "DUELS"].includes(searchParams.get("tab"))
    ? searchParams.get("tab")
    : "TOURNAMENT";

  const [activeDeckTab, setActiveDeckTab] = useState(initialTab); // 'TOURNAMENT' | 'CONTESTS' | 'INVITES' | 'ANTICHEAT' | 'DUELS'
  const [inviteSubTab, setInviteSubTab] = useState("DUELS"); // 'DUELS' | 'CONTESTS'
  const [inviteAnalytics, setInviteAnalytics] = useState(null);
  const [arenaStats, setArenaStats] = useState(null);
  const [overview, setOverview] = useState(null);
  const [matches, setMatches] = useState([]);
  const [allDuels, setAllDuels] = useState([]);
  const [arenaContests, setArenaContests] = useState([]);
  const [systemContestsVisible, setSystemContestsVisible] = useState(true);
  const [togglingSystemVisibility, setTogglingSystemVisibility] = useState(false);
  const [contestOriginFilter, setContestOriginFilter] = useState("ALL"); // 'ALL' | 'SYSTEM' | 'CUSTOM'
  const [flaggedMatches, setFlaggedMatches] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [arenaBackendError, setArenaBackendError] = useState(null);

  const [selectedWaveRound, setSelectedWaveRound] = useState(1);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [duelQueueFilter, setDuelQueueFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [generatingBracket, setGeneratingBracket] = useState(false);
  const [showSeedModal, setShowSeedModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);
  const [showCreateContestModal, setShowCreateContestModal] = useState(false);

  // Config Editor State
  const [cfgRegOpen, setCfgRegOpen] = useState(true);
  const [cfgStage, setCfgStage] = useState("REGISTRATION");
  const [cfgBracketSize, setCfgBracketSize] = useState(512);
  const [savingConfig, setSavingConfig] = useState(false);

  // Official Contest Creator State
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTier, setNewTier] = useState("FLASH_OFFICIAL");
  const [newFeatured, setNewFeatured] = useState(true);
  const [newEloEligible, setNewEloEligible] = useState(true);
  const [newMaxCap, setNewMaxCap] = useState(512);
  const [creatingContest, setCreatingContest] = useState(false);

  // Spectator God Mode Modal
  const [spectatingMatch, setSpectatingMatch] = useState(null);
  const [spectatingDetails, setSpectatingDetails] = useState(null);
  const [spectateLoading, setSpectateLoading] = useState(false);
  const [overrideLoading, setOverrideLoading] = useState(false);

  // ELO Adjust Modal
  const [eloTargetUser, setEloTargetUser] = useState(null);
  const [eloNewValue, setEloNewValue] = useState("");

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, overviewRes, matchesRes, contestsRes, flaggedRes, duelsRes, invitesRes] = await Promise.allSettled([
        arenaAdminService.getArenaStats(),
        arenaAdminService.getTournamentOverview(),
        arenaAdminService.getAllMatches({ matchType: "TOURNAMENT", roundNumber: selectedWaveRound, limit: 300 }),
        arenaAdminService.getAllArenaContests(),
        arenaAdminService.getFlaggedMatches(60),
        arenaAdminService.getAllMatches({ limit: 100 }),
        arenaAdminService.getInviteAnalytics({ limit: 100 })
      ]);

      if (statsRes.status === "fulfilled" && statsRes.value?.success) {
        setArenaStats(statsRes.value.stats);
      }
      if (invitesRes.status === "fulfilled" && invitesRes.value?.success) {
        setInviteAnalytics(invitesRes.value);
      }
      if (overviewRes.status === "fulfilled" && overviewRes.value?.success) {
        const t = overviewRes.value.tournament;
        setOverview(t);
        setCfgRegOpen(Boolean(t?.registrationOpen));
        setCfgStage(t?.currentStage || "REGISTRATION");
        setCfgBracketSize(t?.knockoutBracketSize || 512);
      }
      if (matchesRes.status === "fulfilled" && matchesRes.value?.success) {
        setMatches(matchesRes.value.matches || []);
      }
      if (contestsRes.status === "fulfilled" && contestsRes.value?.success) {
        setArenaContests(contestsRes.value.contests || []);
        if (typeof contestsRes.value.systemContestsVisible === "boolean") {
          setSystemContestsVisible(contestsRes.value.systemContestsVisible);
        }
      }
      if (flaggedRes.status === "fulfilled" && flaggedRes.value?.success) {
        setFlaggedMatches(flaggedRes.value.matches || []);
      }
      if (duelsRes.status === "fulfilled" && duelsRes.value?.success) {
        setAllDuels(duelsRes.value.matches || []);
      }

      if (contestsRes.status === "rejected" || statsRes.status === "rejected") {
        const errMsg = contestsRes.reason?.message || statsRes.reason?.message || "Failed to connect to Arena backend.";
        setArenaBackendError(errMsg);
        addNotification("error", errMsg);
      } else {
        setArenaBackendError(null);
      }
    } catch (err) {
      setArenaBackendError(err.message || "Failed to load Arena governance data.");
      addNotification("error", err.message || "Failed to load Arena governance data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 10000);
    return () => clearInterval(interval);
  }, [selectedWaveRound]);

  // Live poll inside God Mode Spectate Modal every 2.5s
  useEffect(() => {
    if (!spectatingMatch?.roomCode) return;
    const pollSpectate = setInterval(async () => {
      try {
        const res = await arenaAdminService.getMatchDetails(spectatingMatch.roomCode);
        if (res.success && res.match) {
          setSpectatingDetails(res);
          setSpectatingMatch(res.match);
        }
      } catch (e) {}
    }, 2500);
    return () => clearInterval(pollSpectate);
  }, [spectatingMatch?.roomCode]);

  const handleGenerateBracket = async () => {
    try {
      setGeneratingBracket(true);
      const res = await arenaAdminService.generateKnockoutBracket();
      if (res.success) {
        addNotification("success", res.message || "Bracket successfully seeded!");
        setShowSeedModal(false);
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to generate bracket.");
    } finally {
      setGeneratingBracket(false);
    }
  };

  const handleSaveTournamentConfig = async (e) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const res = await arenaAdminService.updateTournamentConfig({
        registrationOpen: cfgRegOpen,
        currentStage: cfgStage,
        knockoutBracketSize: Number(cfgBracketSize)
      });
      if (res.success) {
        addNotification("success", res.message || "Tournament configuration saved.");
        setShowConfigModal(false);
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to update configuration.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleOpenParticipants = async () => {
    setShowParticipantsModal(true);
    try {
      const res = await arenaAdminService.getTournamentParticipants();
      if (res.success) {
        setParticipants(res.participants || []);
      }
    } catch (err) {
      addNotification("error", "Failed to load tournament qualifiers.");
    }
  };

  const handleOpenSpectator = async (match) => {
    setSpectatingMatch(match);
    setSpectateLoading(true);
    try {
      const res = await arenaAdminService.getMatchDetails(match.roomCode);
      if (res.success) {
        setSpectatingDetails(res);
        if (res.match) setSpectatingMatch(res.match);
      }
    } catch (err) {
      addNotification("error", "Failed to load live match telemetry.");
    } finally {
      setSpectateLoading(false);
    }
  };

  const handleForceResolve = async (winnerSlot, winReason) => {
    if (!spectatingMatch) return;
    try {
      setOverrideLoading(true);
      const res = await arenaAdminService.forceResolveMatch({
        roomCode: spectatingMatch.roomCode,
        winnerSlot,
        winReason,
        forceOverride: true
      });
      if (res.success) {
        addNotification("success", res.message || "Match winner declared.");
        setSpectatingMatch(null);
        setSpectatingDetails(null);
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to resolve match.");
    } finally {
      setOverrideLoading(false);
    }
  };

  const handleCreateOfficialContest = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      setCreatingContest(true);
      const res = await arenaAdminService.createArenaContest({
        title: newTitle.trim(),
        description: newDesc.trim() || "Official Flash Arena Championship",
        organizerType: newTier,
        isFeaturedHero: newFeatured,
        eloImpactEligible: newEloEligible,
        isPublic: true,
        maxParticipants: Number(newMaxCap) || 512,
        stages: [
          {
            stageId: `stg_quiz_${Date.now()}`,
            stageType: "MCQ_QUIZ",
            title: "Round 1: Aptitude & CS Screening",
            durationMinutes: 15,
            cutoffValue: 64
          },
          {
            stageId: `stg_1v1_${Date.now() + 1}`,
            stageType: "SPEED_DSA_1V1",
            title: "Round 2: Knockout 1v1 Bracket",
            durationMinutes: 20,
            cutoffValue: 1,
            bracketSize: 64
          }
        ]
      });
      if (res.success) {
        addNotification("success", `Created Arena contest "${res.contest?.title}"!`);
        setShowCreateContestModal(false);
        setNewTitle("");
        setNewDesc("");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to create official Arena contest.");
    } finally {
      setCreatingContest(false);
    }
  };

  const handleContestGovernanceToggle = async (contest, patch) => {
    try {
      const res = await arenaAdminService.updateArenaContestGovernance(contest.slug, patch);
      if (res.success) {
        addNotification("success", res.message || "Updated contest governance.");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to update contest.");
    }
  };

  const handleToggleSystemContestsVisibility = async (nextVisible) => {
    try {
      setTogglingSystemVisibility(true);
      const res = await arenaAdminService.toggleSystemContestsVisibility(nextVisible);
      if (res.success) {
        setSystemContestsVisible(Boolean(res.systemContestsVisible));
        addNotification("success", res.message || "Updated system contests visibility.");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to toggle system contests visibility.");
    } finally {
      setTogglingSystemVisibility(false);
    }
  };

  const handleDeleteArenaContest = async (contest) => {
    if (!window.confirm(`Delete contest "${contest.title}" permanently?`)) return;
    try {
      const res = await arenaAdminService.deleteArenaContest(contest.slug);
      if (res.success) {
        addNotification("success", res.message || "Contest deleted.");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to delete contest.");
    }
  };

  const handleContestStageAction = async (contest, action) => {
    try {
      const stageIdx = contest.activeStageIndex || 0;
      const res =
        action === "start"
          ? await arenaAdminService.startContestStage(contest.slug, stageIdx)
          : await arenaAdminService.advanceContestQualifiers(contest.slug, stageIdx);
      if (res.success) {
        addNotification("success", res.message || "Stage updated.");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Stage action failed.");
    }
  };

  const handleBanToggle = async (player) => {
    if (!player?.userId) return;
    const willBan = !player.isArenaBanned;
    const reason = willBan
      ? window.prompt(`Reason for suspending ${player.name}:`, "Repeated anti-cheat / tab-blur violations")
      : "";
    if (willBan && reason === null) return;

    try {
      const res = await arenaAdminService.banArenaUser(player.userId, {
        banned: willBan,
        reason: reason || ""
      });
      if (res.success) {
        addNotification("success", res.message);
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to update suspension status.");
    }
  };

  const handleAdjustEloSubmit = async (e) => {
    e.preventDefault();
    if (!eloTargetUser?.userId || !eloNewValue) return;
    try {
      const res = await arenaAdminService.adjustUserElo(eloTargetUser.userId, {
        newRating: Number(eloNewValue)
      });
      if (res.success) {
        addNotification("success", res.message);
        setEloTargetUser(null);
        setEloNewValue("");
        await fetchDashboardData();
      }
    } catch (err) {
      addNotification("error", err.message || "Failed to adjust ELO.");
    }
  };

  const filteredMatches = matches.filter((m) => {
    const matchesStatus = statusFilter === "ALL" || m.status === statusFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      m.roomCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.player1?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.player2?.name?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredDuels = allDuels.filter((m) => {
    if (duelQueueFilter === "AI" && !m.isAiRival) return false;
    if (duelQueueFilter === "RANKED" && (m.queueType !== "RANKED" || m.isAiRival)) return false;
    if (duelQueueFilter === "CASUAL" && (m.queueType !== "CASUAL" || m.isAiRival)) return false;
    if (
      searchQuery.trim() &&
      !m.roomCode.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !m.player1?.name?.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !m.player2?.name?.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 rounded-2xl border border-slate-800/80 m-3 sm:m-6 overflow-hidden">
      <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-mono text-indigo-400 mb-2">
            <Swords className="w-3.5 h-3.5" />
            SuperAdmin Esports Governance Deck
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            1v1 Battle Arena & Contest Command
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Tournament wave seeding, Contest Studio hero/ELO governance, anti-cheat moderation, and God-Mode spectating.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowCreateContestModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Official Contest</span>
          </button>

          <button
            onClick={() => setShowSeedModal(true)}
            className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Seed Knockout Tree</span>
          </button>

          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
            title="Refresh Live Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-indigo-400" : ""}`} />
          </button>
        </div>
      </div>

      {/* Live Arena Stats Overview */}
      {arenaBackendError && (
        <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-200">
          <div className="flex items-center gap-2 font-mono">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Arena Governance Connection Error: {arenaBackendError}</span>
          </div>
          <button
            type="button"
            onClick={fetchDashboardData}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-100 font-bold cursor-pointer self-start sm:self-center"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>TOTAL ARENA DUELS</span>
            <Activity className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {arenaStats?.duels?.total ?? matches.length}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            Live Now: {arenaStats?.duels?.inProgress || 0} · Queue: {arenaStats?.duels?.activeQueueCount || 0}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ARENA CONTESTS</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-white">
            {arenaStats?.contests?.total ?? arenaContests.length}
          </div>
          <div className="text-[11px] font-mono text-amber-400 truncate">
            Hero: {arenaStats?.contests?.featuredTitle || "None Set"}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>INTEGRITY ALERTS</span>
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400">
            {arenaStats?.integrity?.flaggedMatchesCount ?? flaggedMatches.length}
          </div>
          <div className="text-[11px] font-mono text-slate-400">
            DQs: {arenaStats?.integrity?.disqualifiedMatchesCount || 0} · Banned: {arenaStats?.integrity?.bannedUsersCount || 0}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>GLADIATOR POOL</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white">
            Avg {arenaStats?.gladiators?.averageRating || 1200} ELO
          </div>
          <div className="text-[11px] font-mono text-emerald-400">
            {arenaStats?.gladiators?.activeCompetitors || 0} Ranked Competitors
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        {[
          { key: "TOURNAMENT", label: "Flagship Waves & Bracket", count: matches.length },
          { key: "CONTESTS", label: "Arena Contests (CustomContest)", count: arenaContests.length },
          {
            key: "INVITES",
            label: "Invite & Share Funnel",
            count: (inviteAnalytics?.duels?.summary?.totalCodesCreated || 0) + (inviteAnalytics?.contests?.summary?.totalContestsCreated || 0)
          },
          { key: "ANTICHEAT", label: "Anti-Cheat & User Bans", count: flaggedMatches.length },
          { key: "DUELS", label: "Live 1v1 Match Monitor", count: allDuels.length }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveDeckTab(tab.key);
              setSearchParams({ tab: tab.key });
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeDeckTab === tab.key
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            <span>{tab.label}</span>
            <span className="px-1.5 py-0.2 rounded bg-black/30 text-[10px]">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: FLAGSHIP TOURNAMENT & WAVES */}
      {activeDeckTab === "TOURNAMENT" && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-xs font-mono">
              <div>
                <span className="text-slate-500 block">STAGE</span>
                <span className="text-white font-bold">{overview?.currentStage || "REGISTRATION"}</span>
              </div>
              <div>
                <span className="text-slate-500 block">REGISTRATION</span>
                <span className={overview?.registrationOpen ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                  {overview?.registrationOpen ? "OPEN" : "CLOSED"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">CAPACITY</span>
                <span className="text-white font-bold">{overview?.knockoutBracketSize || 512} Bracket</span>
              </div>
              <div>
                <span className="text-slate-500 block">REGISTERED</span>
                <span className="text-indigo-400 font-bold">{overview?.totalRegisteredCount || 0} Contenders</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleOpenParticipants}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 border border-slate-700 cursor-pointer flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" />
                <span>View Qualifiers</span>
              </button>
              <button
                onClick={() => setShowConfigModal(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono text-amber-300 border border-slate-700 cursor-pointer flex items-center gap-1.5"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Tournament Config</span>
              </button>
            </div>
          </div>

          {/* Wave Selector */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {[
                { r: 1, name: "Round 1 (R512)" },
                { r: 2, name: "Round 2 (R256)" },
                { r: 3, name: "Round 3 (R128)" },
                { r: 4, name: "Super 64" },
                { r: 5, name: "Sweet 16" },
                { r: 6, name: "Quarter-Finals" },
                { r: 7, name: "Semi-Finals" },
                { r: 8, name: "Grand Finals" }
              ].map((round) => (
                <button
                  key={round.r}
                  onClick={() => setSelectedWaveRound(round.r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                    selectedWaveRound === round.r
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                      : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  {round.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search Room or Player..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="CHECKIN_OPEN">Check-in Open</option>
                <option value="COMPLETED">Completed</option>
                <option value="WALKOVER">Walkover</option>
              </select>
            </div>
          </div>

          {filteredMatches.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
              <Swords className="w-8 h-8 mx-auto text-slate-600" />
              <h3 className="text-base font-bold text-white">No Tournament Matches in Round {selectedWaveRound}</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click "Seed Knockout Tree" after qualifiers finish the Stage 1 Quiz, or inspect live ranked duels in the "Live 1v1 Match Monitor" tab.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMatches.map((m) => renderMatchCard(m))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ARENA CONTESTS (CUSTOMCONTEST GOVERNANCE) */}
      {activeDeckTab === "CONTESTS" && (() => {
        const systemContestsList = arenaContests.filter((c) => c.isSystemAutomated);
        const visibleSystemCount = systemContestsList.filter((c) => c.isPublic).length;
        const displayedContests = arenaContests.filter((c) => {
          if (contestOriginFilter === "SYSTEM") return Boolean(c.isSystemAutomated);
          if (contestOriginFilter === "CUSTOM") return !c.isSystemAutomated;
          return true;
        });

        return (
        <div className="space-y-4">
          {/* System-Generated Contests Master Visibility Bar */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
                  System-Generated Contests Visibility
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                    systemContestsVisible
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                      : "bg-rose-500/20 text-rose-300 border-rose-500/40"
                  }`}
                >
                  {systemContestsVisible ? "VISIBLE ON ARENA" : "HIDDEN FROM ARENA"}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  ({visibleSystemCount}/{systemContestsList.length} live)
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Show or hide automated Daily, Weekly, and Monthly system contests on Flash Arena (also sets visibility for newly rolled-over contests).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-mono">
                {[
                  { id: "ALL", label: `All (${arenaContests.length})` },
                  { id: "SYSTEM", label: `System (${systemContestsList.length})` },
                  { id: "CUSTOM", label: `Custom (${arenaContests.length - systemContestsList.length})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setContestOriginFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                      contestOriginFilter === f.id
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={togglingSystemVisibility}
                onClick={() => handleToggleSystemContestsVisibility(!systemContestsVisible)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer disabled:opacity-60 ${
                  systemContestsVisible
                    ? "bg-rose-500/20 hover:bg-rose-500/30 border-rose-500/50 text-rose-200"
                    : "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/50 text-emerald-200"
                }`}
              >
                {togglingSystemVisibility
                  ? "Updating..."
                  : systemContestsVisible
                    ? "Hide All System Contests"
                    : "Show All System Contests"}
              </button>
            </div>
          </div>

          {displayedContests.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-2">
              <Trophy className="w-8 h-8 mx-auto text-slate-600" />
              <p className="text-sm font-bold text-white">No Arena Contests Found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedContests.map((c) => (
                <div
                  key={c.id || c.slug}
                  className={`p-5 rounded-2xl bg-slate-900 border space-y-4 ${
                    c.isFeaturedHero ? "border-amber-500/70 shadow-lg shadow-amber-500/10" : "border-slate-800"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {c.isFeaturedHero && (
                          <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-mono font-black uppercase flex items-center gap-1">
                            <Star className="w-3 h-3 fill-current" /> HERO BANNER
                          </span>
                        )}
                        {c.isSystemAutomated && (
                          <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/70 text-[10px] font-mono font-bold uppercase">
                            SYSTEM · {(c.automationCadence || "AUTO").replace(/_/g, " ")}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-800 text-[10px] font-mono uppercase">
                          {c.organizerType}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-mono uppercase">
                          {c.status}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white truncate">{c.title}</h3>
                      <p className="text-[11px] font-mono text-slate-400">
                        slug: {c.slug} · Host: {c.creatorName} ({c.creatorCollege})
                      </p>
                    </div>

                    <button
                      onClick={() => handleDeleteArenaContest(c)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      title="Delete Contest"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs font-mono p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-500 block">PLAYERS</span>
                      <span className="text-white font-bold">{c.participantCount} / {c.maxParticipants || "Unl."}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">STAGES</span>
                      <span className="text-white font-bold">{c.stages?.length || 0}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">ELO RATED</span>
                      <span className={c.eloImpactEligible ? "text-emerald-400 font-bold" : "text-slate-400"}>
                        {c.eloImpactEligible ? "YES" : "CASUAL"}
                      </span>
                    </div>
                  </div>

                  {/* Governance Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => handleContestGovernanceToggle(c, { isFeaturedHero: !c.isFeaturedHero })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-colors ${
                        c.isFeaturedHero
                          ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                          : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                      }`}
                    >
                      {c.isFeaturedHero ? "Unset Hero" : "Set Hero Banner"}
                    </button>

                    <button
                      onClick={() => handleContestGovernanceToggle(c, { eloImpactEligible: !c.eloImpactEligible })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-colors ${
                        c.eloImpactEligible
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                      }`}
                    >
                      {c.eloImpactEligible ? "ELO: ON" : "ELO: OFF"}
                    </button>

                    <select
                      value={c.organizerType}
                      onChange={(e) => handleContestGovernanceToggle(c, { organizerType: e.target.value })}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200 cursor-pointer"
                    >
                      <option value="COMMUNITY">COMMUNITY</option>
                      <option value="COLLEGE_PARTNERED">COLLEGE_PARTNERED</option>
                      <option value="FLASH_OFFICIAL">FLASH_OFFICIAL</option>
                    </select>

                    <button
                      onClick={() => handleContestGovernanceToggle(c, { isPublic: !c.isPublic })}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-colors ${
                        c.isPublic
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30"
                          : "bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30"
                      }`}
                    >
                      {c.isPublic ? "Visible (Public)" : "Hidden"}
                    </button>
                  </div>

                  {/* Remote Host Deck Stage Controls */}
                  {c.status !== "COMPLETED" && (
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        Active Stage #{(c.activeStageIndex || 0) + 1}: {c.stages?.[c.activeStageIndex || 0]?.title || "Stage"}
                      </span>
                      <div className="flex items-center gap-2">
                        {c.stages?.[c.activeStageIndex || 0]?.status !== "ACTIVE" ? (
                          <button
                            onClick={() => handleContestStageAction(c, "start")}
                            className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" /> Start Stage
                          </button>
                        ) : (
                          <button
                            onClick={() => handleContestStageAction(c, "advance")}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Advance Stage
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 2.5: ZERO-PII INVITE & SHARE FUNNEL */}
      {activeDeckTab === "INVITES" && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-indigo-400 uppercase">
                <Share2 className="w-4 h-4" />
                <span>Zero-PII Invite & Viral Funnel Telemetry</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Aggregate counts per invite code and contest only (no personal visitor identity is stored or exposed).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setInviteSubTab("DUELS")}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                  inviteSubTab === "DUELS"
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                1v1 Duel Invites ({inviteAnalytics?.duels?.summary?.totalCodesCreated || 0})
              </button>
              <button
                onClick={() => setInviteSubTab("CONTESTS")}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                  inviteSubTab === "CONTESTS"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-950 border border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                Contest Studio Links ({inviteAnalytics?.contests?.summary?.totalContestsCreated || 0})
              </button>
            </div>
          </div>

          {inviteSubTab === "DUELS" && (() => {
            const sum = inviteAnalytics?.duels?.summary || {};
            const rows = (inviteAnalytics?.duels?.rows || []).filter(r =>
              !searchQuery.trim() ||
              r.roomCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
              (r.gameMode || "").toLowerCase().includes(searchQuery.toLowerCase())
            );
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Invite Codes Made</span>
                    <div className="text-2xl font-black text-white mt-1">{sum.totalCodesCreated || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">{sum.totalCodesShared || 0} Shared by Host</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Share Actions</span>
                    <div className="text-2xl font-black text-emerald-400 mt-1">{sum.totalShareActions || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">WA: {sum.whatsappShares || 0} · Copy: {sum.copyShares || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Invite Link Clicks</span>
                    <div className="text-2xl font-black text-indigo-400 mt-1">{sum.totalLinkClicks || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">Unique Opens: {sum.totalUniqueOpens || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Joined From Invite</span>
                    <div className="text-2xl font-black text-amber-400 mt-1">{sum.totalJoined || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">Checked In: {sum.totalCheckedIn || 0} · Extra Visits: {sum.totalExtraVisitors || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Click-to-Join Rate</span>
                    <div className="text-2xl font-black text-white mt-1">{sum.clickToJoinRate || 0}%</div>
                    <div className="text-[11px] font-mono text-slate-400">Create-to-Join: {sum.createToJoinRate || 0}%</div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Filter by Invite Code..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Invite Code</th>
                        <th className="py-3 px-4">Format</th>
                        <th className="py-3 px-4">Shared (WA / Copy)</th>
                        <th className="py-3 px-4">Link Clicks</th>
                        <th className="py-3 px-4">Unique Opens</th>
                        <th className="py-3 px-4">Code Entries</th>
                        <th className="py-3 px-4">Joined</th>
                        <th className="py-3 px-4">Extra Visitors</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan="9" className="py-8 text-center text-slate-500">
                            No Create Duel invite codes recorded yet.
                          </td>
                        </tr>
                      ) : rows.map((r) => (
                        <tr key={r.roomCode} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4 font-bold text-amber-400">{r.roomCode}</td>
                          <td className="py-3 px-4 text-slate-300">{r.gameMode} · {r.queueType}</td>
                          <td className="py-3 px-4 text-slate-300">{r.sharedCount} ({r.whatsappShares} / {r.copyShares})</td>
                          <td className="py-3 px-4 text-indigo-400 font-bold">{r.linkClicks}</td>
                          <td className="py-3 px-4 text-white font-bold">{r.uniqueOpens}</td>
                          <td className="py-3 px-4 text-slate-300">{r.codeEntries}</td>
                          <td className="py-3 px-4">
                            {r.joinedAsPlayer ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px]">
                                YES ({r.joinedVia}){r.checkedInFromInvite ? " · Ready" : ""}
                              </span>
                            ) : (
                              <span className="text-slate-500">NO</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-300">{r.extraVisitorsAfterFull}</td>
                          <td className="py-3 px-4 text-slate-400">{r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {inviteSubTab === "CONTESTS" && (() => {
            const sum = inviteAnalytics?.contests?.summary || {};
            const rows = (inviteAnalytics?.contests?.rows || []).filter(r =>
              !searchQuery.trim() ||
              (r.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
              (r.slug || "").toLowerCase().includes(searchQuery.toLowerCase())
            );
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Contests Created</span>
                    <div className="text-2xl font-black text-white mt-1">{sum.totalContestsCreated || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">{sum.totalContestsShared || 0} Shared</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Share Actions</span>
                    <div className="text-2xl font-black text-emerald-400 mt-1">{sum.totalShareActions || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">WA: {sum.whatsappShares || 0} · Copy: {sum.copyShares || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Invite Link Clicks</span>
                    <div className="text-2xl font-black text-indigo-400 mt-1">{sum.totalLinkClicks || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">Unique Opens: {sum.totalUniqueOpens || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Joined From Invite</span>
                    <div className="text-2xl font-black text-amber-400 mt-1">{sum.totalJoinedViaInvite || 0}</div>
                    <div className="text-[11px] font-mono text-slate-400">Total Non-Creator Joins: {sum.totalJoined || 0}</div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Invite Conversion</span>
                    <div className="text-2xl font-black text-white mt-1">{sum.clickToJoinRate || 0}%</div>
                    <div className="text-[11px] font-mono text-slate-400">Click-to-Register</div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Filter by Contest Title or Slug..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Contest Title / Slug</th>
                        <th className="py-3 px-4">Tier</th>
                        <th className="py-3 px-4">Shared (WA / Copy)</th>
                        <th className="py-3 px-4">Link Clicks</th>
                        <th className="py-3 px-4">Unique Opens</th>
                        <th className="py-3 px-4">Invite Joins</th>
                        <th className="py-3 px-4">Total Registered</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="py-8 text-center text-slate-500">
                            No Contest Studio contests recorded yet.
                          </td>
                        </tr>
                      ) : rows.map((c) => (
                        <tr key={c.slug} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">{c.title}</div>
                            <div className="text-[10px] text-slate-400">{c.slug}</div>
                          </td>
                          <td className="py-3 px-4 text-indigo-300">{c.organizerType}</td>
                          <td className="py-3 px-4 text-slate-300">{c.sharedCount} ({c.whatsappShares} / {c.copyShares})</td>
                          <td className="py-3 px-4 text-indigo-400 font-bold">{c.linkClicks}</td>
                          <td className="py-3 px-4 text-white font-bold">{c.uniqueOpens}</td>
                          <td className="py-3 px-4 text-amber-400 font-bold">{c.joinedViaInviteCount}</td>
                          <td className="py-3 px-4 text-emerald-400 font-bold">{c.participantCount}</td>
                          <td className="py-3 px-4 text-slate-400">{c.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: ANTI-CHEAT & USER GOVERNANCE */}
      {activeDeckTab === "ANTICHEAT" && (
        <div className="space-y-4">
          {flaggedMatches.length === 0 ? (
            <div className="p-12 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-2">
              <Shield className="w-8 h-8 mx-auto text-emerald-500" />
              <p className="text-sm font-bold text-white">No Flagged Matches Found</p>
              <p className="text-xs text-slate-400">All Arena sessions are currently clean.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {flaggedMatches.map((m) => (
                <div key={m.roomCode} className="p-4 rounded-2xl bg-slate-900 border border-rose-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="font-bold text-rose-400">{m.roomCode}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-300">{m.queueType}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-400">{m.winReason || m.status}</span>
                    </div>
                    <button
                      onClick={() => handleOpenSpectator(m)}
                      className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-mono cursor-pointer flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect Match & Code
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {[m.player1, m.player2].filter(Boolean).map((p, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-2">
                            <span className="truncate">{p.name}</span>
                            {p.malpracticeDisqualified && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[10px] font-mono">DQ</span>
                            )}
                            {p.isArenaBanned && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[10px] font-mono">BANNED</span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            Tab Blurs: <strong className={p.tabBlurCount >= 2 ? "text-rose-400" : "text-slate-200"}>{p.tabBlurCount || 0}</strong> ·
                            Paste Bursts: <strong className={p.pasteBurstCount > 0 ? "text-amber-400" : "text-slate-200"}>{p.pasteBurstCount || 0}</strong> ·
                            ELO: {p.currentRating || p.newRating || 1200}
                          </div>
                        </div>

                        {p.userId && !(idx === 1 && m.isAiRival) && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => {
                                setEloTargetUser(p);
                                setEloNewValue(String(p.currentRating || p.newRating || 1200));
                              }}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-mono cursor-pointer"
                            >
                              ELO
                            </button>
                            <button
                              onClick={() => handleBanToggle(p)}
                              className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold cursor-pointer flex items-center gap-1 ${
                                p.isArenaBanned
                                  ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/30"
                                  : "bg-rose-600/20 text-rose-300 border border-rose-500/30"
                              }`}
                            >
                              <Ban className="w-3 h-3" />
                              <span>{p.isArenaBanned ? "Unban" : "Ban"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: LIVE 1V1 MATCH MONITOR */}
      {activeDeckTab === "DUELS" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {["ALL", "RANKED", "CASUAL", "AI"].map((q) => (
                <button
                  key={q}
                  onClick={() => setDuelQueueFilter(q)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                    duelQueueFilter === q
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-900 border border-slate-800 text-slate-400"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Search Room or Player..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDuels.map((m) => renderMatchCard(m))}
          </div>
        </div>
      )}

      {/* Helper Modals */}
      {showSeedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Seed Knockout Bracket Tree</h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                This will rank qualifying quiz participants by Score and Time, take the Top{" "}
                <strong className="text-white">{overview?.knockoutBracketSize || 512}</strong>, and
                generate standard power-of-two pairings.
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowSeedModal(false)}
                className="px-4 py-2 rounded-xl text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleGenerateBracket}
                disabled={generatingBracket}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {generatingBracket ? "Seeding Bracket..." : "Confirm & Seed"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form onSubmit={handleSaveTournamentConfig} className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="text-lg font-bold text-white">Tournament Lifecycle Config</h2>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs cursor-pointer">
              <span>Registration Open</span>
              <input type="checkbox" checked={cfgRegOpen} onChange={(e) => setCfgRegOpen(e.target.checked)} />
            </label>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Current Stage</label>
              <select value={cfgStage} onChange={(e) => setCfgStage(e.target.value)} className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
                <option value="REGISTRATION">REGISTRATION</option>
                <option value="STAGE_1_QUIZ">STAGE_1_QUIZ</option>
                <option value="KNOCKOUT_ACTIVE">KNOCKOUT_ACTIVE</option>
                <option value="FINALS">FINALS</option>
                <option value="COMPLETED">COMPLETED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Bracket Size</label>
              <select value={cfgBracketSize} onChange={(e) => setCfgBracketSize(Number(e.target.value))} className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
                {[8, 16, 32, 64, 128, 256, 512, 1024].map((k) => (
                  <option key={k} value={k}>{k} Players</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowConfigModal(false)} className="px-4 py-2 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingConfig} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">
                {savingConfig ? "Saving..." : "Save Config"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showParticipantsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="max-w-3xl w-full max-h-[80vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Tournament Qualifiers ({participants.length})</h2>
              <button onClick={() => setShowParticipantsModal(false)} className="text-slate-400 hover:text-white cursor-pointer"><XCircle className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {participants.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No participants registered yet.</p>
              ) : (
                <table className="w-full text-left text-xs font-mono">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2">#</th>
                      <th className="py-2">Name</th>
                      <th className="py-2">College</th>
                      <th className="py-2">Quiz Score</th>
                      <th className="py-2">Seed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {participants.map((p, idx) => (
                      <tr key={p._id || idx}>
                        <td className="py-2">{p.registrationNumber || idx + 1}</td>
                        <td className="py-2 font-bold text-white">{p.name}</td>
                        <td className="py-2 text-slate-400">{p.collegeName}</td>
                        <td className="py-2 text-emerald-400">{p.quizAttempted ? `${p.quizScore}%` : "Pending"}</td>
                        <td className="py-2 text-amber-400">{p.seed || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {showCreateContestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form onSubmit={handleCreateOfficialContest} className="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="text-lg font-bold text-white">Launch Official Arena Contest</h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Contest Title</label>
              <input required type="text" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Flash Winter Championship 2026" className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Description</label>
              <textarea rows={2} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="National 2-stage knockout series..." className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Organizer Tier</label>
                <select value={newTier} onChange={(e) => setNewTier(e.target.value)} className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
                  <option value="FLASH_OFFICIAL">FLASH_OFFICIAL</option>
                  <option value="COLLEGE_PARTNERED">COLLEGE_PARTNERED</option>
                  <option value="COMMUNITY">COMMUNITY</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Max Capacity</label>
                <input type="number" value={newMaxCap} onChange={(e) => setNewMaxCap(e.target.value)} className="w-full p-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
              </div>
            </div>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Promote as Arena Hero Banner</span>
              <input type="checkbox" checked={newFeatured} onChange={(e) => setNewFeatured(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Ranked ELO Impact Eligible</span>
              <input type="checkbox" checked={newEloEligible} onChange={(e) => setNewEloEligible(e.target.checked)} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreateContestModal(false)} className="px-4 py-2 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" disabled={creatingContest} className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer">
                {creatingContest ? "Creating..." : "Create Contest"}
              </button>
            </div>
          </form>
        </div>
      )}

      {eloTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form onSubmit={handleAdjustEloSubmit} className="max-w-sm w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <h2 className="text-base font-bold text-white">Adjust ELO: {eloTargetUser.name}</h2>
            <input type="number" min="100" max="4000" value={eloNewValue} onChange={(e) => setEloNewValue(e.target.value)} className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEloTargetUser(null)} className="px-3 py-1.5 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer">Update ELO</button>
            </div>
          </form>
        </div>
      )}

      {/* Spectator God Mode Modal */}
      {spectatingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <span>God Mode Live Spectator (2.5s Sync)</span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      {spectatingMatch.roomCode}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Challenge: {spectatingMatch.problemTitle || "Algorithmic Duel"} · Status: {spectatingMatch.status}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSpectatingMatch(null);
                  setSpectatingDetails(null);
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {spectateLoading ? (
                <div className="py-20 text-center font-mono text-xs text-slate-400">
                  Loading live match state...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[
                    { slot: "player1", label: "Player 1", data: spectatingDetails?.match?.player1 || spectatingMatch.player1, color: "indigo" },
                    { slot: "player2", label: "Player 2", data: spectatingDetails?.match?.player2 || spectatingMatch.player2, color: "violet" }
                  ].map((side) => (
                    <div key={side.slot} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <div>
                          <span className={`text-[10px] font-mono uppercase font-bold ${side.color === "indigo" ? "text-indigo-400" : "text-violet-400"}`}>
                            {side.label}
                          </span>
                          <h4 className="text-sm font-bold text-white">{side.data?.name || side.label}</h4>
                        </div>
                        <span className="text-xs font-mono font-bold text-emerald-400">
                          {side.data?.testCasesPassed || 0}/{side.data?.totalTestCases || 5} Tests
                        </span>
                      </div>
                      <div className="text-xs font-mono text-slate-400 space-y-1">
                        <div>College: {side.data?.collegeName || "N/A"}</div>
                        <div>Tab Blurs: {side.data?.tabBlurCount || 0} · Paste Bursts: {side.data?.pasteBurstCount || 0}</div>
                      </div>
                      <div className="pt-2">
                        <label className="text-[10px] font-mono uppercase text-slate-500 block mb-1">
                          Active Solution Code ({side.data?.language || "python"})
                        </label>
                        <pre className="p-3 rounded-xl bg-slate-900 border border-slate-850 text-xs font-mono text-slate-300 overflow-x-auto max-h-48">
                          {side.data?.code || "// No code submitted yet"}
                        </pre>
                      </div>
                      <button
                        onClick={() => handleForceResolve(side.slot, "WALKOVER")}
                        disabled={overrideLoading}
                        className={`w-full py-2 rounded-xl text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50 ${
                          side.color === "indigo" ? "bg-indigo-600 hover:bg-indigo-500" : "bg-violet-600 hover:bg-violet-500"
                        }`}
                      >
                        Declare Winner: {side.label}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );

  function renderMatchCard(m) {
    const p1 = m.player1 || {};
    const p2 = m.player2 || {};
    const hasCheatWarning = (p1.tabBlurCount || 0) > 2 || (p2.tabBlurCount || 0) > 2;

    return (
      <div
        key={m.roomCode}
        className={`p-5 rounded-2xl bg-slate-900 border space-y-4 transition-all shadow-md ${
          m.status === "IN_PROGRESS" ? "border-indigo-500/50 shadow-indigo-600/10" : "border-slate-800"
        }`}
      >
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-indigo-400">{m.roomCode}</span>
          <div className="flex items-center gap-1.5">
            {hasCheatWarning && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-400 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                <span>Blur Alert</span>
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
              {m.status}
            </span>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          {[p1, p2].map((pl, i) => (
            <div
              key={i}
              className={`p-2.5 rounded-xl border flex items-center justify-between ${
                m.winnerId && m.winnerId.toString() === pl.userId?.toString()
                  ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-bold"
                  : "bg-slate-950/70 border-slate-800 text-slate-300"
              }`}
            >
              <div className="truncate pr-2">
                <span>{pl.name || `TBD (Slot ${i + 1})`}</span>
                <span className="block text-[10px] text-slate-500 truncate">{pl.collegeName || "Candidate"}</span>
              </div>
              <div className="text-right font-mono text-[11px] shrink-0">
                <span className="text-indigo-400 font-bold">
                  {pl.testCasesPassed || 0}/{pl.totalTestCases || 5}
                </span>
                {pl.tabBlurCount > 0 && (
                  <span className="block text-[9px] text-red-400">{pl.tabBlurCount} Blurs</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-800 flex gap-2">
          <button
            onClick={() => handleOpenSpectator(m)}
            className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-750 text-indigo-300 text-xs font-bold font-mono flex items-center justify-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Spectate God Mode</span>
          </button>
        </div>
      </div>
    );
  }
}

export default TournamentAdminPage;
