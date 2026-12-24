const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const rawArenaUrl = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ARENA_API_URL) || '';
const isLocalTargetInProd = !isLocalHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(rawArenaUrl);

const ARENA_API_BASE_URL = (
  (!rawArenaUrl || isLocalTargetInProd)
    ? (isLocalHost ? 'http://localhost:5050' : 'https://arena-backend-cemb.onrender.com')
    : rawArenaUrl
).replace(/\/+$/, '');

function getAuthToken() {
  try {
    return localStorage.getItem('sips_token') || localStorage.getItem('token') || '';
  } catch (e) {
    return '';
  }
}

async function arenaAdminRequest(endpoint, options = {}) {
  const url = `${ARENA_API_BASE_URL}${endpoint}`;
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include'
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Arena Admin Request Failed: ${response.status}`);
  }

  return data;
}

export const arenaAdminService = {
  // Zero-PII Arena Telemetry Stats (Command Center & Reports)
  getArenaStats: () =>
    arenaAdminRequest('/api/arena/battle/admin/stats', { method: 'GET' }),

  // Zero-PII Play-Console Style Arena Timeseries & Vitals
  getArenaTimeseries: (days = 28) =>
    arenaAdminRequest(`/api/arena/battle/admin/timeseries?days=${days}`, { method: 'GET' }),

  // Zero-PII Invite & Share Funnel Analytics (Duels & Contests)
  getInviteAnalytics: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return arenaAdminRequest(`/api/arena/battle/admin/invites${query ? `?${query}` : ''}`, { method: 'GET' });
  },

  // Tournament overview, config, participants & bracket
  getTournamentOverview: () =>
    arenaAdminRequest('/api/arena/tournament/overview', { method: 'GET' }),

  updateTournamentConfig: (payload) =>
    arenaAdminRequest('/api/arena/tournament/admin/config', {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  getTournamentParticipants: () =>
    arenaAdminRequest('/api/arena/tournament/admin/participants', { method: 'GET' }),

  generateKnockoutBracket: (payload = {}) =>
    arenaAdminRequest('/api/arena/tournament/admin/generate-bracket', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getTournamentBracket: () =>
    arenaAdminRequest('/api/arena/tournament/bracket', { method: 'GET' }),

  // God Mode: Match listing, spectate & override
  getAllMatches: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/api/arena/battle/admin/all${query ? `?${query}` : ''}`;
    return arenaAdminRequest(endpoint, { method: 'GET' });
  },

  getMatchDetails: (roomCode) =>
    arenaAdminRequest(`/api/arena/battle/${roomCode}`, { method: 'GET' }),

  forceResolveMatch: ({ roomCode, winnerSlot, winReason = 'WALKOVER', forceOverride = true }) =>
    arenaAdminRequest('/api/arena/battle/admin/resolve', {
      method: 'POST',
      body: JSON.stringify({ roomCode, winnerSlot, winReason, forceOverride })
    }),

  // Integrity Moderation & User Governance
  getFlaggedMatches: (limit = 50) =>
    arenaAdminRequest(`/api/arena/battle/admin/flagged?limit=${limit}`, { method: 'GET' }),

  banArenaUser: (userId, payload) =>
    arenaAdminRequest(`/api/arena/battle/admin/users/${userId}/ban`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  adjustUserElo: (userId, payload) =>
    arenaAdminRequest(`/api/arena/battle/admin/users/${userId}/elo`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  // Arena CustomContest Governance (Hero Banner, FLASH_OFFICIAL, Rated ELO, Host Deck)
  getAllArenaContests: () =>
    arenaAdminRequest('/api/arena/contest/admin/all', { method: 'GET' }),

  toggleSystemContestsVisibility: (visible) =>
    arenaAdminRequest('/api/arena/contest/admin/system-visibility', {
      method: 'PUT',
      body: JSON.stringify({ visible })
    }),

  createArenaContest: (payload) =>
    arenaAdminRequest('/api/arena/contest/create', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateArenaContestGovernance: (slug, payload) =>
    arenaAdminRequest(`/api/arena/contest/admin/${slug}/governance`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteArenaContest: (slug) =>
    arenaAdminRequest(`/api/arena/contest/admin/${slug}`, { method: 'DELETE' }),

  startContestStage: (slug, stageIndex) =>
    arenaAdminRequest(`/api/arena/contest/${slug}/start-stage`, {
      method: 'POST',
      body: JSON.stringify({ stageIndex })
    }),

  advanceContestQualifiers: (slug, stageIndex) =>
    arenaAdminRequest(`/api/arena/contest/${slug}/advance-qualifiers`, {
      method: 'POST',
      body: JSON.stringify({ stageIndex })
    })
};

export default arenaAdminService;
