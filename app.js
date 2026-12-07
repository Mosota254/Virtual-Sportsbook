const LIVE_ODDS_CONFIG = {
  enabled: true,
  provider: "api-football",
  apiKey: "5cb50d786803cc3121e76788b0dbfcb8",
  oddsApiSportKey: "soccer_epl",
  oddsApiRegions: "uk",
  timezone: "Africa/Nairobi",
  allowSimulationFallback: false
};

const INITIAL_BALANCE = 0;
const INITIAL_BONUS = 0;
const MIN_DEPOSIT_KES = 200;
const MIN_WITHDRAWAL_KES = 200;
const WINDOW_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const STORAGE_KEY = "virtual_sportsbook_football_state_v1";

const SUPABASE_URL = "https://xfqbeaxjzqjscqmlkmhj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_P-xiX17K7-UCoIzzbleJvQ_1g34aMEZ";
const supabaseClient =
  window.supabase && SUPABASE_ANON_KEY.trim().length > 0
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;
    
const FEATURED_LEAGUE_PRIORITY = [
  { name: "premier league", country: "england" },
  { name: "uefa champions league", country: "" },
  { name: "champions league", country: "" },
  { name: "la liga", country: "spain" },
  { name: "laliga", country: "spain" },
  { name: "copa del rey", country: "spain" },
  { name: "serie a", country: "italy" },
  { name: "bundesliga", country: "germany" },
  { name: "ligue 1", country: "france" },
  { name: "uefa europa league", country: "" },
  { name: "europa league", country: "" },
  { name: "uefa conference league", country: "" },
  { name: "conference league", country: "" },
  { name: "fa cup", country: "england" },
  { name: "efl cup", country: "england" },
  { name: "carabao cup", country: "england" },
  { name: "coppa italia", country: "italy" },
  { name: "dfb pokal", country: "germany" },
  { name: "coupe de france", country: "france" },
  { name: "championship", country: "england" },
  { name: "serie b", country: "italy" },
  { name: "2. bundesliga", country: "germany" },
  { name: "ligue 2", country: "france" },
  { name: "segunda division", country: "spain" }
];

let liveMatches = [];
let upcomingMatches = [];
let allMatches = [];
let dataSourceLabel = "API-Football";
let isRefreshingMatches = false;
let activeModalMatchId = null;

function getDateStringInTz(offsetDays = 0) {
  const tz = LIVE_ODDS_CONFIG.timezone || "Africa/Nairobi";
  const target = new Date(Date.now() + offsetDays * MS_PER_DAY);
  return target.toLocaleDateString("en-CA", { timeZone: tz });
}

const state = {
  playerName: "Player One",
  balance: INITIAL_BALANCE,
  bonus: INITIAL_BONUS,
  statusFilter: "home",
  selectedDate: getDateStringInTz(0),
  activeMarket: "1x2",
  leagueFilter: "all",
  sortBy: "league-asc",
  searchQuery: "",
  slip: [],
  bets: [],
  transactions: [],
  supportTickets: []
};

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed.playerName === "string" && parsed.playerName.trim()) {
      state.playerName = parsed.playerName.trim();
    }
    if (typeof parsed.profilePhone === "string") {
  state.profilePhone = parsed.profilePhone.trim();
}
    if (typeof parsed.balance === "number" && !Number.isNaN(parsed.balance)) {
      state.balance = parsed.balance;
    }
    if (typeof parsed.bonus === "number" && !Number.isNaN(parsed.bonus)) {
      state.bonus = parsed.bonus;
    }
    if (Array.isArray(parsed.bets)) state.bets = parsed.bets;
    if (Array.isArray(parsed.transactions)) state.transactions = parsed.transactions;
    if (Array.isArray(parsed.supportTickets)) state.supportTickets = parsed.supportTickets;
  } catch (err) {
    console.warn("Could not load saved state:", err);
  }
}

function persistState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        playerName: state.playerName,
        profilePhone: state.profilePhone || "",
        balance: state.balance,
        bonus: state.bonus,
        bets: state.bets,
        transactions: state.transactions,
        supportTickets: state.supportTickets
      })
    );
  } catch (err) {
    console.warn("Could not save state:", err);
  }
}

loadPersistedState();
window.alert = () => {};

function formatMoney(amount) {
  return `${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} KES`;
}

function roundOdd(val) {
  return Math.max(1.05, Number(Number(val).toFixed(2)));
}

const MARKET_SECTIONS = [
  { key: "1x2", title: "1X2" },
  { key: "double_chance", title: "Double Chance" },
  { key: "gg_ng", title: "GG / NG (Both Teams to Score)" },
  { key: "home_total", title: "Home Team Total Goals (O/U 1.5)" },
  { key: "away_total", title: "Away Team Total Goals (O/U 1.5)" },
  { key: "x12_gg", title: "1X2 & GG" },
  { key: "x12_total", title: "1X2 & Total (O/U 2.5)" },
  { key: "total_gg", title: "Total (O/U 2.5) & GG" },
  { key: "dc_total", title: "Double Chance & Total (O/U 2.5)" },
  { key: "dc_gg", title: "Double Chance & GG" },
  { key: "correct_score", title: "Correct Score" },
  { key: "ht_winner", title: "1st Half Winner" },
  { key: "ht_total", title: "1st Half Total Goals (O/U 1.5)" },
  { key: "ht_home_total", title: "1st Half Home Team Total (O/U 0.5)" },
  { key: "ht_away_total", title: "1st Half Away Team Total (O/U 0.5)" },
  { key: "ht_gg", title: "1st Half GG / NG" },
  { key: "ht_dc_gg", title: "1st Half Double Chance & GG" },
  { key: "ht_dc_total", title: "1st Half Double Chance & Total (O/U 1.5)" },
  { key: "sh_winner", title: "2nd Half Winner" },
  { key: "sh_total", title: "2nd Half Total Goals (O/U 1.5)" },
  { key: "sh_home_total", title: "2nd Half Home Team Total (O/U 0.5)" },
  { key: "sh_away_total", title: "2nd Half Away Team Total (O/U 0.5)" },
  { key: "sh_gg", title: "2nd Half GG / NG" },
  { key: "sh_dc_gg", title: "2nd Half Double Chance & GG" },
  { key: "sh_dc_total", title: "2nd Half Double Chance & Total (O/U 1.5)" }
];

function buildDerivedMarkets(base1x2) {
  const h = Number(base1x2.home) || 2.1;
  const d = Number(base1x2.draw) || 3.3;
  const a = Number(base1x2.away) || 3.4;

  const dc1x = roundOdd((1 / (1 / h + 1 / d)) * 0.94);
  const dc12 = roundOdd((1 / (1 / h + 1 / a)) * 0.94);
  const dcx2 = roundOdd((1 / (1 / d + 1 / a)) * 0.94);

  const ggYes = roundOdd(1.78 + Math.abs(h - a) * 0.08);
  const ggNo = roundOdd(1 / (1 - 1 / (ggYes * 1.06)));

  const homeOver15 = roundOdd(Math.max(1.35, h * 0.92));
  const homeUnder15 = roundOdd(Math.max(1.25, 1 / (1 - 0.88 / homeOver15)));

  const awayOver15 = roundOdd(Math.max(1.4, a * 0.95));
  const awayUnder15 = roundOdd(Math.max(1.22, 1 / (1 - 0.88 / awayOver15)));

  const over25 = roundOdd(Math.max(1.35, 2.35 - (1 / h + 1 / a) * 0.7));
  const under25 = roundOdd(Math.max(1.35, 1 / (1 - 0.92 / over25)));

  return {
    "1x2": [
      { key: "1", label: "1 (Home)", odd: roundOdd(h) },
      { key: "X", label: "X (Draw)", odd: roundOdd(d) },
      { key: "2", label: "2 (Away)", odd: roundOdd(a) }
    ],
    double_chance: [
      { key: "1X", label: "1X", odd: dc1x },
      { key: "12", label: "12", odd: dc12 },
      { key: "X2", label: "X2", odd: dcx2 }
    ],
    gg_ng: [
      { key: "GG", label: "GG (Yes)", odd: ggYes },
      { key: "NG", label: "NG (No)", odd: ggNo }
    ],
    home_total: [
      { key: "HOME_O15", label: "Home Over 1.5", odd: homeOver15 },
      { key: "HOME_U15", label: "Home Under 1.5", odd: homeUnder15 }
    ],
    away_total: [
      { key: "AWAY_O15", label: "Away Over 1.5", odd: awayOver15 },
      { key: "AWAY_U15", label: "Away Under 1.5", odd: awayUnder15 }
    ],
    x12_gg: [
      { key: "1_GG", label: "1 & GG", odd: roundOdd(h * 1.45) },
      { key: "X_GG", label: "X & GG", odd: roundOdd(d * 1.25) },
      { key: "2_GG", label: "2 & GG", odd: roundOdd(a * 1.48) },
      { key: "1_NG", label: "1 & NG", odd: roundOdd(h * 1.38) },
      { key: "X_NG", label: "X & NG", odd: roundOdd(d * 1.55) },
      { key: "2_NG", label: "2 & NG", odd: roundOdd(a * 1.42) }
    ],
    x12_total: [
      { key: "1_O25", label: "1 & Over 2.5", odd: roundOdd(h * 1.42) },
      { key: "1_U25", label: "1 & Under 2.5", odd: roundOdd(h * 1.46) },
      { key: "X_O25", label: "X & Over 2.5", odd: roundOdd(d * 1.85) },
      { key: "X_U25", label: "X & Under 2.5", odd: roundOdd(d * 1.22) },
      { key: "2_O25", label: "2 & Over 2.5", odd: roundOdd(a * 1.45) },
      { key: "2_U25", label: "2 & Under 2.5", odd: roundOdd(a * 1.48) }
    ],
    total_gg: [
      { key: "O25_GG", label: "Over 2.5 & GG", odd: roundOdd(over25 * 1.18) },
      { key: "U25_GG", label: "Under 2.5 & GG", odd: roundOdd(under25 * 1.95) },
      { key: "O25_NG", label: "Over 2.5 & NG", odd: roundOdd(over25 * 2.1) },
      { key: "U25_NG", label: "Under 2.5 & NG", odd: roundOdd(under25 * 1.24) }
    ],
    dc_total: [
      { key: "1X_O25", label: "1X & Over 2.5", odd: roundOdd(dc1x * 1.38) },
      { key: "1X_U25", label: "1X & Under 2.5", odd: roundOdd(dc1x * 1.32) },
      { key: "12_O25", label: "12 & Over 2.5", odd: roundOdd(dc12 * 1.35) },
      { key: "12_U25", label: "12 & Under 2.5", odd: roundOdd(dc12 * 1.48) },
      { key: "X2_O25", label: "X2 & Over 2.5", odd: roundOdd(dcx2 * 1.42) },
      { key: "X2_U25", label: "X2 & Under 2.5", odd: roundOdd(dcx2 * 1.28) }
    ],
    dc_gg: [
      { key: "1X_GG", label: "1X & GG", odd: roundOdd(dc1x * 1.45) },
      { key: "12_GG", label: "12 & GG", odd: roundOdd(dc12 * 1.36) },
      { key: "X2_GG", label: "X2 & GG", odd: roundOdd(dcx2 * 1.48) },
      { key: "1X_NG", label: "1X & NG", odd: roundOdd(dc1x * 1.34) },
      { key: "12_NG", label: "12 & NG", odd: roundOdd(dc12 * 1.56) },
      { key: "X2_NG", label: "X2 & NG", odd: roundOdd(dcx2 * 1.38) }
    ],
    correct_score: [
      { key: "CS_1_0", label: "1 - 0", odd: roundOdd(6.8) },
      { key: "CS_2_0", label: "2 - 0", odd: roundOdd(8.5) },
      { key: "CS_2_1", label: "2 - 1", odd: roundOdd(8.2) },
      { key: "CS_0_0", label: "0 - 0", odd: roundOdd(8.0) },
      { key: "CS_1_1", label: "1 - 1", odd: roundOdd(6.2) },
      { key: "CS_0_1", label: "0 - 1", odd: roundOdd(8.4) },
      { key: "CS_0_2", label: "0 - 2", odd: roundOdd(11.5) },
      { key: "CS_1_2", label: "1 - 2", odd: roundOdd(10.5) }
    ],
    ht_winner: [
      { key: "HT_1", label: "1st Half 1", odd: roundOdd(h * 1.28) },
      { key: "HT_X", label: "1st Half X", odd: roundOdd(d * 0.68) },
      { key: "HT_2", label: "1st Half 2", odd: roundOdd(a * 1.32) }
    ],
    ht_total: [
      { key: "HT_O15", label: "1st Half Over 1.5", odd: roundOdd(2.65) },
      { key: "HT_U15", label: "1st Half Under 1.5", odd: roundOdd(1.44) }
    ],
    ht_home_total: [
      { key: "HT_H_O05", label: "1st Half Home Over 0.5", odd: roundOdd(1.85) },
      { key: "HT_H_U05", label: "1st Half Home Under 0.5", odd: roundOdd(1.88) }
    ],
    ht_away_total: [
      { key: "HT_A_O05", label: "1st Half Away Over 0.5", odd: roundOdd(2.15) },
      { key: "HT_A_U05", label: "1st Half Away Under 0.5", odd: roundOdd(1.64) }
    ],
    ht_gg: [
      { key: "HT_GG_Y", label: "1st Half GG (Yes)", odd: roundOdd(4.1) },
      { key: "HT_GG_N", label: "1st Half NG (No)", odd: roundOdd(1.2) }
    ],
    ht_dc_gg: [
      { key: "HT_1X_GG", label: "1st Half 1X & GG", odd: roundOdd(dc1x * 2.45) },
      { key: "HT_12_GG", label: "1st Half 12 & GG", odd: roundOdd(dc12 * 2.35) },
      { key: "HT_X2_GG", label: "1st Half X2 & GG", odd: roundOdd(dcx2 * 2.55) },
      { key: "HT_1X_NG", label: "1st Half 1X & NG", odd: roundOdd(dc1x * 1.25) },
      { key: "HT_12_NG", label: "1st Half 12 & NG", odd: roundOdd(dc12 * 1.32) },
      { key: "HT_X2_NG", label: "1st Half X2 & NG", odd: roundOdd(dcx2 * 1.28) }
    ],
    ht_dc_total: [
      { key: "HT_1X_O15", label: "1st Half 1X & Over 1.5", odd: roundOdd(dc1x * 2.85) },
      { key: "HT_1X_U15", label: "1st Half 1X & Under 1.5", odd: roundOdd(dc1x * 1.18) },
      { key: "HT_12_O15", label: "1st Half 12 & Over 1.5", odd: roundOdd(dc12 * 2.75) },
      { key: "HT_12_U15", label: "1st Half 12 & Under 1.5", odd: roundOdd(dc12 * 1.24) },
      { key: "HT_X2_O15", label: "1st Half X2 & Over 1.5", odd: roundOdd(dcx2 * 2.95) },
      { key: "HT_X2_U15", label: "1st Half X2 & Under 1.5", odd: roundOdd(dcx2 * 1.2) }
    ],
    sh_winner: [
      { key: "SH_1", label: "2nd Half 1", odd: roundOdd(h * 1.22) },
      { key: "SH_X", label: "2nd Half X", odd: roundOdd(d * 0.76) },
      { key: "SH_2", label: "2nd Half 2", odd: roundOdd(a * 1.26) }
    ],
    sh_total: [
      { key: "SH_O15", label: "2nd Half Over 1.5", odd: roundOdd(2.15) },
      { key: "SH_U15", label: "2nd Half Under 1.5", odd: roundOdd(1.65) }
    ],
    sh_home_total: [
      { key: "SH_H_O05", label: "2nd Half Home Over 0.5", odd: roundOdd(1.68) },
      { key: "SH_H_U05", label: "2nd Half Home Under 0.5", odd: roundOdd(2.08) }
    ],
    sh_away_total: [
      { key: "SH_A_O05", label: "2nd Half Away Over 0.5", odd: roundOdd(1.92) },
      { key: "SH_A_U05", label: "2nd Half Away Under 0.5", odd: roundOdd(1.82) }
    ],
    sh_gg: [
      { key: "SH_GG_Y", label: "2nd Half GG (Yes)", odd: roundOdd(3.35) },
      { key: "SH_GG_N", label: "2nd Half NG (No)", odd: roundOdd(1.28) }
    ],
    sh_dc_gg: [
      { key: "SH_1X_GG", label: "2nd Half 1X & GG", odd: roundOdd(dc1x * 2.15) },
      { key: "SH_12_GG", label: "2nd Half 12 & GG", odd: roundOdd(dc12 * 2.05) },
      { key: "SH_X2_GG", label: "2nd Half X2 & GG", odd: roundOdd(dcx2 * 2.25) },
      { key: "SH_1X_NG", label: "2nd Half 1X & NG", odd: roundOdd(dc1x * 1.32) },
      { key: "SH_12_NG", label: "2nd Half 12 & NG", odd: roundOdd(dc12 * 1.38) },
      { key: "SH_X2_NG", label: "2nd Half X2 & NG", odd: roundOdd(dcx2 * 1.34) }
    ],
    sh_dc_total: [
      { key: "SH_1X_O15", label: "2nd Half 1X & Over 1.5", odd: roundOdd(dc1x * 2.35) },
      { key: "SH_1X_U15", label: "2nd Half 1X & Under 1.5", odd: roundOdd(dc1x * 1.26) },
      { key: "SH_12_O15", label: "2nd Half 12 & Over 1.5", odd: roundOdd(dc12 * 2.25) },
      { key: "SH_12_U15", label: "2nd Half 12 & Under 1.5", odd: roundOdd(dc12 * 1.32) },
      { key: "SH_X2_O15", label: "2nd Half X2 & Over 1.5", odd: roundOdd(dcx2 * 2.45) },
      { key: "SH_X2_U15", label: "2nd Half X2 & Under 1.5", odd: roundOdd(dcx2 * 1.28) }
    ]
  };
}

function hasApiErrors(errObj) {
  if (!errObj) return false;
  if (Array.isArray(errObj)) return errObj.length > 0;
  return typeof errObj === "object" && Object.keys(errObj).length > 0;
}

async function loadFootballData() {
  if (!LIVE_ODDS_CONFIG.enabled || !LIVE_ODDS_CONFIG.apiKey) {
    liveMatches = [];
    upcomingMatches = [];
    allMatches = [];
    dataSourceLabel = "API Disabled";
    return;
  }

  try {
    const headers = { "x-apisports-key": LIVE_ODDS_CONFIG.apiKey };
    const tz = LIVE_ODDS_CONFIG.timezone || "Africa/Nairobi";
    const todayStr = getDateStringInTz(0);
    const nowMs = Date.now();

    const [liveRes, todayRes] = await Promise.all([
      fetch(`https://v3.football.api-sports.io/fixtures?live=all&timezone=${encodeURIComponent(tz)}`, { headers }),
      fetch(`https://v3.football.api-sports.io/fixtures?date=${todayStr}&timezone=${encodeURIComponent(tz)}`, { headers })
    ]);

    const liveJson = await liveRes.json();
    const todayJson = await todayRes.json();

    if (hasApiErrors(liveJson.errors)) {
      console.error("API-Football live errors:", liveJson.errors);
    }
    if (hasApiErrors(todayJson.errors)) {
      console.error("API-Football today errors:", todayJson.errors);
    }

    const activeLiveStatuses = new Set(["1H", "HT", "2H"]);
    const excludedLeagueKeywords = ["kings league", "kings cup"];

    const isExcludedLeague = (leagueName = "") => {
      const lower = leagueName.toLowerCase();
      return excludedLeagueKeywords.some((kw) => lower.includes(kw));
    };

    const defaultBase = { home: 2.1, draw: 3.3, away: 3.4 };

    liveMatches = (liveJson.response || [])
      .filter((item) => {
        const leagueName = item.league?.name || "";
        const statusShort = item.fixture?.status?.short || "";
        const elapsed = item.fixture?.status?.elapsed;
        const ts = item.fixture?.timestamp || 0;

        if (!ts || isExcludedLeague(leagueName)) return false;
        if (!activeLiveStatuses.has(statusShort)) return false;
        if (statusShort !== "HT" && (typeof elapsed !== "number" || elapsed <= 0)) {
          return false;
        }
        return true;
      })
      .map((item, idx) => {
        const statusShort = item.fixture?.status?.short;
        const isHt = statusShort === "HT";
        const elapsed = item.fixture?.status?.elapsed;

        return {
          id: `api_live_${item.fixture?.id || idx}`,
          sport: "football",
          isLive: true,
          minute: elapsed,
          ht: isHt,
          homeGoals: item.goals?.home ?? 0,
          awayGoals: item.goals?.away ?? 0,
          league: item.league?.name || "Football League",
          country: item.league?.country || "",
          homeTeam: item.teams?.home?.name || "Home Team",
          awayTeam: item.teams?.away?.name || "Away Team",
          kickoffMs: item.fixture.timestamp * 1000,
          kickoffLabel: isHt ? "HT" : `${elapsed}'`,
          baseOdds1x2: { ...defaultBase },
          markets: buildDerivedMarkets(defaultBase),
          lastOddChange: {}
        };
      });

    const liveIds = new Set(liveMatches.map((m) => m.id.replace("api_live_", "")));

    upcomingMatches = (todayJson.response || [])
      .filter((item) => {
        const fixtureId = String(item.fixture?.id || "");
        const leagueName = item.league?.name || "";
        const statusShort = item.fixture?.status?.short || "";
        const ts = item.fixture?.timestamp || 0;
        const kickoffMs = ts * 1000;

        if (!ts || liveIds.has(fixtureId) || isExcludedLeague(leagueName)) {
          return false;
        }
        if (statusShort !== "NS") return false;
        if (kickoffMs < nowMs) return false;

        return true;
      })
      .map((item, idx) => {
        const kickoffMs = item.fixture.timestamp * 1000;
        return {
          id: `api_today_${item.fixture?.id || idx}`,
          sport: "football",
          isLive: false,
          statusShort: item.fixture?.status?.short || "NS",
          league: item.league?.name || "Football League",
          country: item.league?.country || "",
          homeTeam: item.teams?.home?.name || "Home Team",
          awayTeam: item.teams?.away?.name || "Away Team",
          kickoffMs,
          kickoffLabel: new Date(kickoffMs).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
          }),
          baseOdds1x2: { ...defaultBase },
          markets: buildDerivedMarkets(defaultBase),
          lastOddChange: {}
        };
      });

    if (state.statusFilter === "schedule" && state.selectedDate && state.selectedDate !== todayStr) {
      const targetRes = await fetch(
        `https://v3.football.api-sports.io/fixtures?date=${encodeURIComponent(state.selectedDate)}&timezone=${encodeURIComponent(tz)}`,
        { headers }
      );
      const targetJson = await targetRes.json();

      if (hasApiErrors(targetJson.errors)) {
        console.error("API-Football selected date errors:", targetJson.errors);
      }

      const existingIds = new Set(upcomingMatches.map((m) => m.id));

      const dateMatches = (targetJson.response || [])
        .filter((item) => {
          const fixtureId = String(item.fixture?.id || "");
          const leagueName = item.league?.name || "";
          const statusShort = item.fixture?.status?.short || "";
          const ts = item.fixture?.timestamp || 0;
          const kickoffMs = ts * 1000;

          if (!ts || liveIds.has(fixtureId) || isExcludedLeague(leagueName)) {
            return false;
          }
          if (statusShort !== "NS") return false;
          if (kickoffMs < nowMs) return false;
          return true;
        })
        .map((item, idx) => {
          const kickoffMs = item.fixture.timestamp * 1000;
          return {
            id: `api_date_${item.fixture?.id || idx}`,
            sport: "football",
            isLive: false,
            statusShort: item.fixture?.status?.short || "NS",
            league: item.league?.name || "Football League",
            country: item.league?.country || "",
            homeTeam: item.teams?.home?.name || "Home Team",
            awayTeam: item.teams?.away?.name || "Away Team",
            kickoffMs,
            kickoffLabel: new Date(kickoffMs).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit"
            }),
            baseOdds1x2: { ...defaultBase },
            markets: buildDerivedMarkets(defaultBase),
            lastOddChange: {}
          };
        })
        .filter((m) => !existingIds.has(m.id));

      upcomingMatches = [...upcomingMatches, ...dateMatches];
    }

    allMatches = [...liveMatches, ...upcomingMatches];
    dataSourceLabel = "API-Football";
  } catch (err) {
    console.error("Fetch error:", err);
    liveMatches = [];
    upcomingMatches = [];
    allMatches = [];
    dataSourceLabel = "Fetch Error";
  }
}

// DOM references
const balanceAmountEl = document.getElementById("balance-amount");
const playerNameLabelEl = document.getElementById("player-name-label");
const liveCountEl = document.getElementById("live-count");
const upcomingCountEl = document.getElementById("upcoming-count");
const matchesListEl = document.getElementById("matches-list");
const leagueFilterEl = document.getElementById("league-filter");
const sortSelectEl = document.getElementById("sort-select");
const searchInputEl = document.getElementById("search-input");
const statusTabsEl = document.getElementById("status-tabs");
const marketTabsEl = document.getElementById("market-tabs");
const refreshLiveBtn = document.getElementById("refresh-live-btn");

const slipItemsEl = document.getElementById("slip-items");
const stakeInputEl = document.getElementById("stake-input");
const totalOddsEl = document.getElementById("total-odds");
const potentialPayoutEl = document.getElementById("potential-payout");
const placeBetBtn = document.getElementById("place-bet-btn");
const clearSlipBtn = document.getElementById("clear-slip-btn");

const sideMenuEl = document.getElementById("side-menu");
const backdropEl = document.getElementById("drawer-backdrop");
const menuBonusLabelEl = document.getElementById("menu-bonus-label");
const menuBalanceLabelEl = document.getElementById("menu-balance-label");
const myBetsListEl = document.getElementById("my-bets-list");

function getLeaguePriorityRank(leagueName = "", countryName = "") {
  const normalizedLeague = String(leagueName || "").toLowerCase().trim();
  const normalizedCountry = String(countryName || "").toLowerCase().trim();

  if (
    normalizedLeague === "premier league" ||
    normalizedLeague.includes("premier league")
  ) {
    if (normalizedCountry === "england") {
      return 0;
    }
    return FEATURED_LEAGUE_PRIORITY.length + 2;
  }

  for (let i = 0; i < FEATURED_LEAGUE_PRIORITY.length; i++) {
    const entry = FEATURED_LEAGUE_PRIORITY[i];
    const matchesName =
      normalizedLeague === entry.name || normalizedLeague.includes(entry.name);
    if (!matchesName) continue;

    if (!entry.country || normalizedCountry === entry.country) {
      return i;
    }
  }

  if (
    normalizedLeague.includes("division 1") ||
    normalizedLeague.includes("1st") ||
    normalizedLeague.includes("top")
  ) {
    return FEATURED_LEAGUE_PRIORITY.length + 1;
  }
  if (
    normalizedLeague.includes("2nd") ||
    normalizedLeague.includes("second") ||
    normalizedLeague.includes("division 2")
  ) {
    return FEATURED_LEAGUE_PRIORITY.length + 3;
  }
  if (
    normalizedLeague.includes("3rd") ||
    normalizedLeague.includes("third") ||
    normalizedLeague.includes("division 3")
  ) {
    return FEATURED_LEAGUE_PRIORITY.length + 4;
  }

  return FEATURED_LEAGUE_PRIORITY.length + 5;
}

function getLeagueDisplayLabel(leagueName = "", countryName = "") {
  if (countryName && !leagueName.toLowerCase().includes(countryName.toLowerCase())) {
    return `${countryName} • ${leagueName}`;
  }
  return leagueName;
}

function renderScheduleBar() {
  const barEl = document.getElementById("schedule-bar");
  const pillsEl = document.getElementById("schedule-day-pills");
  const dateInputEl = document.getElementById("schedule-date-input");
  if (!barEl || !pillsEl || !dateInputEl) return;

  const isSchedule = state.statusFilter === "schedule";
  barEl.classList.toggle("hidden", !isSchedule);
  if (!isSchedule) return;

  const tz = LIVE_ODDS_CONFIG.timezone || "Africa/Nairobi";
  const dayOptions = Array.from({ length: 7 }, (_, idx) => {
    const dateStr = getDateStringInTz(idx);
    const dateObj = new Date(`${dateStr}T12:00:00`);
    let label = dateObj.toLocaleDateString([], { weekday: "long", timeZone: tz });
    if (idx === 0) label = "Today";
    if (idx === 1) label = "Tomorrow";
    return { dateStr, label };
  });

  pillsEl.innerHTML = dayOptions
    .map(
      (d) => `
        <button
          type="button"
          class="day-pill ${state.selectedDate === d.dateStr ? "active" : ""}"
          data-date="${d.dateStr}"
        >
          ${d.label}
        </button>
      `
    )
    .join("");

  dateInputEl.min = getDateStringInTz(0);
  dateInputEl.max = getDateStringInTz(WINDOW_DAYS);
  dateInputEl.value = state.selectedDate || getDateStringInTz(0);
}

function renderRefreshButtonVisibility() {
  if (!refreshLiveBtn) return;
  refreshLiveBtn.classList.toggle("hidden", state.statusFilter !== "live");
}

function renderWalletAndMenuCounts() {
  if (balanceAmountEl) balanceAmountEl.textContent = formatMoney(state.balance);
  if (playerNameLabelEl) playerNameLabelEl.textContent = state.playerName;
  if (menuBonusLabelEl) {
    menuBonusLabelEl.textContent = `${Number(state.bonus || 0).toLocaleString()} KES`;
  }
  if (menuBalanceLabelEl) menuBalanceLabelEl.textContent = formatMoney(state.balance);
  if (liveCountEl) liveCountEl.textContent = String(liveMatches.length);
  if (upcomingCountEl) upcomingCountEl.textContent = String(upcomingMatches.length);

  const nameInput = document.getElementById("acc-name-input");
  const balDisplay = document.getElementById("acc-balance-display");
  if (nameInput && document.activeElement !== nameInput) nameInput.value = state.playerName;
  const phoneEl = document.getElementById("profile-phone");
if (phoneEl && document.activeElement !== phoneEl) phoneEl.value = state.profilePhone || "";
const emailEl = document.getElementById("profile-email");
if (emailEl) {
  const sessionEmail =
    (typeof getActiveSession === "function" && getActiveSession()?.identifier) ||
    state.accountEmail ||
    "";
  emailEl.value = sessionEmail;
  emailEl.readOnly = true;
}
  if (balDisplay) balDisplay.textContent = formatMoney(state.balance);
}

function getDateOrTabMatches() {
  const q = state.searchQuery.trim().toLowerCase();
  const tz = LIVE_ODDS_CONFIG.timezone || "Africa/Nairobi";
  const todayStr = getDateStringInTz(0);
  const nowMs = Date.now();

  return allMatches.filter((m) => {
    const matchDateStr = new Date(m.kickoffMs || 0).toLocaleDateString("en-CA", { timeZone: tz });

    if (state.statusFilter === "home") {
      if (m.isLive) return false;
      if (matchDateStr !== todayStr) return false;
      if ((m.kickoffMs || 0) < nowMs) return false;
    } else if (state.statusFilter === "live") {
      if (!m.isLive) return false;
    } else if (state.statusFilter === "schedule") {
      if (m.isLive) return false;
      const targetDate = state.selectedDate || todayStr;
      if (matchDateStr !== targetDate) return false;
      if ((m.kickoffMs || 0) < nowMs) return false;
    }

    if (q) {
      const hay = `${m.homeTeam} ${m.awayTeam} ${m.league} ${m.country}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderLeagueOptions() {
  if (!leagueFilterEl) return;
  const current = state.leagueFilter;
  const activePool = getDateOrTabMatches();

  const leagueCountryMap = new Map();
  for (const m of activePool) {
    if (!leagueCountryMap.has(m.league)) {
      leagueCountryMap.set(m.league, m.country || "");
    }
  }

  const leagues = Array.from(leagueCountryMap.keys()).sort((a, b) => {
    const rankA = getLeaguePriorityRank(a, leagueCountryMap.get(a) || "");
    const rankB = getLeaguePriorityRank(b, leagueCountryMap.get(b) || "");
    if (rankA !== rankB) return rankA - rankB;
    return getLeagueDisplayLabel(a, leagueCountryMap.get(a) || "").localeCompare(
      getLeagueDisplayLabel(b, leagueCountryMap.get(b) || "")
    );
  });

  leagueFilterEl.innerHTML =
    `<option value="all">All Leagues (${leagues.length})</option>` +
    leagues
      .map(
        (lg) =>
          `<option value="${lg}">${getLeagueDisplayLabel(lg, leagueCountryMap.get(lg) || "")}</option>`
      )
      .join("");

  leagueFilterEl.value = leagues.includes(current) ? current : "all";
  state.leagueFilter = leagueFilterEl.value;
}

function getFilteredSortedMatches() {
  const selectedLeague = state.leagueFilter;
  let list = getDateOrTabMatches().filter((m) => {
    if (selectedLeague && selectedLeague !== "all" && m.league !== selectedLeague) {
      return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (state.sortBy === "kickoff-asc") {
      return (a.kickoffMs || 0) - (b.kickoffMs || 0);
    }
    if (state.sortBy === "kickoff-desc") {
      return (b.kickoffMs || 0) - (a.kickoffMs || 0);
    }

    const rankA = getLeaguePriorityRank(a.league, a.country);
    const rankB = getLeaguePriorityRank(b.league, b.country);
    if (rankA !== rankB) return rankA - rankB;

    const labelA = getLeagueDisplayLabel(a.league, a.country);
    const labelB = getLeagueDisplayLabel(b.league, b.country);
    const byLeague = labelA.localeCompare(labelB);
    if (byLeague !== 0) return byLeague;

    return (a.kickoffMs || 0) - (b.kickoffMs || 0);
  });

  return list;
}

function renderOddButtonHtml(matchId, marketKey, opt) {
  const picked = state.slip.some(
    (s) => s.matchId === matchId && s.market === marketKey && s.pickKey === opt.key
  );
  return `
    <button
      type="button"
      class="odd-btn ${picked ? "selected" : ""}"
      data-match-id="${matchId}"
      data-market="${marketKey}"
      data-pick-key="${opt.key}"
      data-label="${opt.label}"
      data-odd="${opt.odd}"
    >
      <span>${opt.label}</span>
      <strong>${Number(opt.odd).toFixed(2)}</strong>
    </button>
  `;
}

function renderMatchMarketsModal(matchId) {
  const match = allMatches.find((m) => m.id === matchId);
  const titleEl = document.getElementById("match-markets-title");
  const leagueEl = document.getElementById("match-markets-league");
  const bodyEl = document.getElementById("match-markets-body");
  if (!match || !bodyEl) return;

  if (titleEl) titleEl.textContent = `${match.homeTeam} vs ${match.awayTeam}`;
  if (leagueEl) {
    leagueEl.textContent = `${getLeagueDisplayLabel(match.league, match.country)} • ${match.kickoffLabel}`;
  }

  bodyEl.innerHTML = MARKET_SECTIONS.map((sec) => {
    const opts = match.markets?.[sec.key] || [];
    return `
      <div class="market-group">
        <h3 class="market-group-title">${sec.title}</h3>
        <div class="odds-row">
          ${opts.map((opt) => renderOddButtonHtml(match.id, sec.key, opt)).join("")}
        </div>
      </div>
    `;
  }).join("");
}

function openMatchMarkets(matchId) {
  activeModalMatchId = matchId;
  renderMatchMarketsModal(matchId);
  openModal("match-markets-modal");
}

function renderMatches() {
  if (!matchesListEl) return;
  const list = getFilteredSortedMatches();

  if (list.length === 0) {
    matchesListEl.innerHTML = `<div class="empty-state">No real football fixtures available for this filter right now.</div>`;
    return;
  }

  matchesListEl.innerHTML = list
    .map((m) => {
      const options = m.markets?.["1x2"] || [];
      const badgeHtml = m.isLive
        ? `<span class="live-pill">● ${m.kickoffLabel}</span>`
        : `<span class="time-pill">${m.kickoffLabel}</span>`;

      const scoreHtml = m.isLive
        ? `<div class="score-box">${m.homeGoals} - ${m.awayGoals}</div>`
        : "";

      const buttonsHtml = options
        .map((opt) => renderOddButtonHtml(m.id, "1x2", opt))
        .join("");

      const leagueLabelText = getLeagueDisplayLabel(m.league, m.country);

      return `
        <div class="match-card ${m.isLive ? "is-live" : ""}" data-open-match="${m.id}">
          <div class="match-top">
            <span class="league-label">${leagueLabelText} ${m.isLive ? "• In-Play" : ""}</span>
            ${badgeHtml}
          </div>
          <div class="match-main">
            <div class="teams-col">${m.homeTeam} vs ${m.awayTeam}</div>
            ${scoreHtml}
          </div>
          <div class="odds-row">${buttonsHtml}</div>
        </div>
      `;
    })
    .join("");
}

function handleOddSelection(btn) {
  const match = allMatches.find((m) => m.id === btn.dataset.matchId);
  if (!match) return;

  const market = btn.dataset.market;
  const pickKey = btn.dataset.pickKey;
  const label = btn.dataset.label;
  const odd = Number(btn.dataset.odd);
  const matchName = `${match.homeTeam} vs ${match.awayTeam}`;

  const existingIdx = state.slip.findIndex((item) => item.matchId === match.id);
  if (
    existingIdx !== -1 &&
    state.slip[existingIdx].market === market &&
    state.slip[existingIdx].pickKey === pickKey
  ) {
    state.slip.splice(existingIdx, 1);
  } else {
    const newPick = { matchId: match.id, matchName, market, pickKey, label, odd };
    if (existingIdx !== -1) {
      state.slip[existingIdx] = newPick;
    } else {
      state.slip.push(newPick);
    }
  }

  renderMatches();
  if (activeModalMatchId) renderMatchMarketsModal(activeModalMatchId);
  renderBetSlip();
}

function getTotalOdds() {
  if (state.slip.length === 0) return 0;
  return Number(state.slip.reduce((acc, item) => acc * Number(item.odd || 1), 1).toFixed(2));
}

function renderBetSlip() {
  if (!slipItemsEl) return;

  if (state.slip.length === 0) {
    slipItemsEl.innerHTML = `<div class="empty-slip">Select odds on any football fixture to build your slip.</div>`;
  } else {
    slipItemsEl.innerHTML = state.slip
      .map(
        (item, idx) => `
          <div class="slip-item">
            <div>
              <div class="slip-match">${item.matchName}</div>
              <div class="slip-pick">${item.label} @ <strong>${Number(item.odd).toFixed(2)}</strong></div>
            </div>
            <button type="button" class="remove-btn" data-index="${idx}">✕</button>
          </div>
        `
      )
      .join("");
  }

  const totalOdds = getTotalOdds();
  const stake = Number(stakeInputEl?.value) || 0;
  const payout = Number((stake * totalOdds).toFixed(2));

  if (totalOddsEl) totalOddsEl.textContent = totalOdds > 0 ? totalOdds.toFixed(2) : "0.00";
  if (potentialPayoutEl) potentialPayoutEl.textContent = formatMoney(payout);
 if (placeBetBtn) {
  placeBetBtn.disabled = state.slip.length === 0 || stake <= 0;
}
if (typeof syncBetslipBonusAndStakeUI === "function") {
  syncBetslipBonusAndStakeUI();
}
}

function renderMyBets() {
  if (!myBetsListEl) return;
  if (state.bets.length === 0) {
    myBetsListEl.innerHTML = `<div class="empty-state">No bet tickets placed yet.</div>`;
    return;
  }

  myBetsListEl.innerHTML = state.bets
    .slice()
    .reverse()
    .map(
      (b) => `
        <div class="bet-ticket">
          <div class="ticket-head">
            <strong>Ticket #${b.id}</strong>
            <span>${b.status}</span>
          </div>
          <div class="ticket-meta">${b.placedAt} • Odds ${Number(b.totalOdds).toFixed(2)}</div>
          <div class="ticket-picks">
            ${b.selections
              .map((s) => `<div>• ${s.matchName}: <strong>${s.label}</strong> (${Number(s.odd).toFixed(2)})</div>`)
              .join("")}
          </div>
          <div class="ticket-foot">
            Stake: ${formatMoney(b.stake)} • Potential Payout: <strong>${formatMoney(b.payout)}</strong>
          </div>
        </div>
      `
    )
    .join("");
}

function ensureTransactionsModal() {
  let modalEl = document.getElementById("transactions-modal");
  if (!modalEl) {
    modalEl = document.createElement("div");
    modalEl.id = "transactions-modal";
    modalEl.className = "modal hidden";
    modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-labelledby", "transactions-title");
    modalEl.innerHTML = `
      <div class="modal-card wide-card">
        <div class="modal-header">
          <h2 id="transactions-title">My Transactions</h2>
          <button type="button" class="icon-btn close-modal" aria-label="Close modal">✕</button>
        </div>
        <div id="my-transactions-list" class="transactions-list"></div>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.querySelector(".close-modal")?.addEventListener("click", () => {
      closeModal("transactions-modal");
    });
  }

  const listEl = document.getElementById("my-transactions-list");
  if (listEl) {
    if (!Array.isArray(state.transactions) || state.transactions.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No transactions recorded yet.</div>`;
    } else {
      listEl.innerHTML = state.transactions
        .slice()
        .reverse()
        .map(
          (tx) => `
            <div class="tx-item">
              <span><strong>${tx.type}</strong> • ${tx.date}</span>
              <strong>${formatMoney(tx.amount)}</strong>
            </div>
          `
        )
        .join("");
    }
  }

  return modalEl;
}

function getDepositFormAndInput() {
  const modal =
    document.getElementById("deposit-modal") ||
    Array.from(document.querySelectorAll(".modal, [role='dialog']")).find((el) =>
      /deposit/i.test(el.textContent || "")
    );

  const form =
    document.getElementById("deposit-form") ||
    modal?.querySelector("form") ||
    document.querySelector("form[id*='deposit' i], form[class*='deposit' i]");

  const input =
    document.getElementById("deposit-amount") ||
    form?.querySelector("input[type='number'], input[type='text'], input");

  return { modal, form, input };
}

function ensureDepositUi() {
  const { form, input } = getDepositFormAndInput();
  if (!form) return;

  if (form.dataset.mpesaBound !== "true") {
    form.dataset.mpesaBound = "true";
    form.addEventListener("submit", (e) => {
      const rawAmount = Number(input?.value || 0);
      if (!Number.isFinite(rawAmount) || rawAmount < MIN_DEPOSIT_KES) return;

      const defaultPhone =
        (state?.profilePhone || "").trim() ||
        document.getElementById("deposit-phone")?.value.trim() ||
        document.getElementById("mpesa-phone")?.value.trim() ||
        "254769625824";

      const phoneResult = getMpesaPhoneInput(
        `Enter your M-Pesa phone number to deposit ${rawAmount} KES:`,
        defaultPhone
      );

      if (phoneResult.cancelled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }

      if (phoneResult.error) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (typeof showAuthPopup === "function") {
          showAuthPopup(phoneResult.error, "error");
        }
        return;
      }

      if (typeof showAuthPopup === "function") {
        showAuthPopup(
          `M-Pesa STK prompt sent to ${phoneResult.phone} for ${rawAmount} KES — enter your M-Pesa PIN to complete deposit.`,
          "success"
        );
      }
    }, true);
  }

  if (!document.getElementById("deposit-min-note")) {
    const note = document.createElement("div");
    note.id = "deposit-min-note";
    note.className = "min-limit-note";
    note.textContent = `Minimum to deposit is ${MIN_DEPOSIT_KES}KES`;
    if (input && input.parentNode) {
      input.parentNode.insertBefore(note, input.nextSibling);
    } else {
      form.prepend(note);
    }
  }

  if (!document.getElementById("deposit-error")) {
    const err = document.createElement("div");
    err.id = "deposit-error";
    err.className = "form-error hidden";
    err.setAttribute("role", "alert");
    const submitBtn = form.querySelector('button[type="submit"], button');
    if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(err, submitBtn);
    } else {
      form.appendChild(err);
    }
  }
}

function closeDrawer() {
  if (sideMenuEl) sideMenuEl.classList.add("hidden");
  if (backdropEl) backdropEl.classList.add("hidden");
}

function openDrawer() {
  if (sideMenuEl) sideMenuEl.classList.remove("hidden");
  if (backdropEl) backdropEl.classList.remove("hidden");
}

function openModal(id) {
  closeDrawer();
  if (id === "bets-modal") renderMyBets();
  if (id === "transactions-modal") ensureTransactionsModal();
  if (id === "deposit-modal") {
    ensureDepositUi();
    const errEl = document.getElementById("deposit-error");
    if (errEl) {
      errEl.textContent = "";
      errEl.classList.add("hidden");
    }
  }
  if (id === "withdraw-modal") {
    const errEl = document.getElementById("withdraw-error");
    if (errEl) {
      errEl.textContent = "";
      errEl.classList.add("hidden");
    }
  }
  renderWalletAndMenuCounts();
  const el = document.getElementById(id);
  if (el) el.classList.remove("hidden");
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("hidden");
  if (id === "match-markets-modal") {
    activeModalMatchId = null;
  }
}

async function refreshLiveMatches() {
  if (isRefreshingMatches) return;
  isRefreshingMatches = true;

  if (refreshLiveBtn) {
    refreshLiveBtn.disabled = true;
    refreshLiveBtn.textContent = "↻ Refreshing...";
  }

  try {
    await loadFootballData();
    renderWalletAndMenuCounts();
    renderScheduleBar();
    renderRefreshButtonVisibility();
    renderMatches();
    renderLeagueOptions();
    if (activeModalMatchId) renderMatchMarketsModal(activeModalMatchId);
    renderBetSlip();

    if (refreshLiveBtn) {
      refreshLiveBtn.textContent = "✓ Updated";
      setTimeout(() => {
        if (refreshLiveBtn) refreshLiveBtn.textContent = "↻ Refresh Live";
      }, 1500);
    }
  } finally {
    isRefreshingMatches = false;
    if (refreshLiveBtn) refreshLiveBtn.disabled = false;
  }
}

refreshLiveBtn?.addEventListener("click", refreshLiveMatches);

document.getElementById("schedule-day-pills")?.addEventListener("click", async (e) => {
  const pill = e.target.closest(".day-pill");
  if (!pill) return;
  state.selectedDate = pill.dataset.date;
  renderScheduleBar();
  await loadFootballData();
  renderMatches();
  renderLeagueOptions();
});

document.getElementById("schedule-date-input")?.addEventListener("change", async (e) => {
  if (!e.target.value) return;
  state.selectedDate = e.target.value;
  renderScheduleBar();
  await loadFootballData();
  renderMatches();
  renderLeagueOptions();
});

document.getElementById("menu-btn")?.addEventListener("click", openDrawer);
document.getElementById("close-menu-btn")?.addEventListener("click", closeDrawer);
backdropEl?.addEventListener("click", closeDrawer);

document.getElementById("my-transactions-btn")?.addEventListener("click", () => {
  ensureTransactionsModal();
  openModal("transactions-modal");
});

document.querySelectorAll(".menu-link[data-modal]").forEach((btn) => {
  btn.addEventListener("click", () => openModal(btn.dataset.modal));
});

document.getElementById("open-deposit-btn")?.addEventListener("click", () => openModal("deposit-modal"));
document.getElementById("open-withdraw-btn")?.addEventListener("click", () => openModal("withdraw-modal"));

syncTransactionPhoneInputs();

document.querySelectorAll(".close-modal").forEach((btn) => {
  btn.addEventListener("click", () => {
    const modal = btn.closest(".modal");
    if (!modal) return;
    modal.classList.add("hidden");
    if (modal.id === "match-markets-modal") {
      activeModalMatchId = null;
    }
  });
});

leagueFilterEl?.addEventListener("change", (e) => {
  state.leagueFilter = e.target.value;
  renderMatches();
});

sortSelectEl?.addEventListener("change", (e) => {
  state.sortBy = e.target.value;
  renderMatches();
});

statusTabsEl?.addEventListener("click", async (e) => {
  const tab = e.target.closest(".status-tab");
  if (!tab) return;
  state.statusFilter = tab.dataset.status;
  document.querySelectorAll(".status-tab").forEach((t) =>
    t.classList.toggle("active", t === tab)
  );
  renderScheduleBar();
  renderRefreshButtonVisibility();
  if (state.statusFilter === "schedule") {
    await loadFootballData();
  }
  renderMatches();
  renderLeagueOptions();
});

marketTabsEl?.addEventListener("click", (e) => {
  const tab = e.target.closest(".market-tab");
  if (!tab) return;
  state.activeMarket = tab.dataset.market;
  document.querySelectorAll(".market-tab").forEach((t) =>
    t.classList.toggle("active", t === tab)
  );
  renderMatches();
});

searchInputEl?.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderMatches();
  renderLeagueOptions();
});

matchesListEl?.addEventListener("click", (e) => {
  const oddBtn = e.target.closest(".odd-btn");
  if (oddBtn) {
    e.stopPropagation();
    handleOddSelection(oddBtn);
    return;
  }

  const card = e.target.closest("[data-open-match]");
  if (card) {
    openMatchMarkets(card.dataset.openMatch);
  }
});

document.getElementById("match-markets-body")?.addEventListener("click", (e) => {
  const oddBtn = e.target.closest(".odd-btn");
  if (!oddBtn) return;
  handleOddSelection(oddBtn);
});

slipItemsEl?.addEventListener("click", (e) => {
  const rem = e.target.closest(".remove-btn");
  if (!rem) return;
  state.slip.splice(Number(rem.dataset.index), 1);
  renderMatches();
  if (activeModalMatchId) renderMatchMarketsModal(activeModalMatchId);
  renderBetSlip();
});

clearSlipBtn?.addEventListener("click", () => {
  state.slip = [];
  renderMatches();
  if (activeModalMatchId) renderMatchMarketsModal(activeModalMatchId);
  renderBetSlip();
});

document.querySelectorAll(".chip-btn").forEach((chip) => {
  chip.addEventListener("click", () => {
    if (!stakeInputEl) return;
    stakeInputEl.value = chip.dataset.stake;
    renderBetSlip();
  });
});

stakeInputEl?.addEventListener("input", renderBetSlip);

placeBetBtn?.addEventListener("click", () => {
 const stake = Number(stakeInputEl?.value) || 0;
const totalOdds = getTotalOdds();
if (state.slip.length === 0 || stake <= 0) return;

const check = validateBetStakeAndWallet(stake);
if (!check.valid) return;

if (check.useBonus) {
  state.bonus = Number((Number(state.bonus || 0) - check.amount).toFixed(2));
} else {
  state.balance = Number((Number(state.balance || 0) - check.amount).toFixed(2));
}

const payout = Number((check.amount * totalOdds).toFixed(2));

state.bets.push({
  id: Math.floor(100000 + Math.random() * 900000),
  placedAt: new Date().toLocaleString(),
  selections: [...state.slip],
  stake: check.amount,
  totalOdds,
  payout,
  usedBonus: check.useBonus,
  status: "Open"
});

persistState();
renderWalletAndMenuCounts();
syncBetslipBonusAndStakeUI();

if (typeof showAuthPopup === "function") {
  const walletUsed = check.useBonus ? "Sports Bonus" : "main balance";
  showAuthPopup(`Bet placed for ${check.amount} KES using ${walletUsed}!`, "success");
}

  state.slip = [];
  renderMatches();
  if (activeModalMatchId) renderMatchMarketsModal(activeModalMatchId);
  renderBetSlip();
});
if (!window.__pfDirectAuthBound) {
  window.__pfDirectAuthBound = true;

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("#login-submit-btn, #register-submit-btn, #verify-submit-btn");
    if (!btn) return;

    const form = btn.closest("form");
    if (form) {
      form.noValidate = true;
      form.addEventListener("submit", (ev) => ev.preventDefault(), { once: true });
    }
    e.preventDefault();
    e.stopImmediatePropagation();

    // --- 1. LOGIN ---
    if (btn.id === "login-submit-btn") {
      const email = (document.getElementById("login-identifier")?.value || "").trim().toLowerCase();
      const password = document.getElementById("login-password")?.value || "";
      const errEl = document.getElementById("login-error");

      if (errEl) { errEl.textContent = ""; errEl.classList.add("hidden"); errEl.style.display = "none"; }
      if (!email || !password) {
        const msg = "Wrong password or email";
        if (errEl) { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.style.display = "block"; }
        showAuthPopup(msg, "error");
        return;
      }
      if (!supabaseClient) {
        showAuthPopup("Supabase is not connected.", "error");
        return;
      }

      btn.disabled = true;
      btn.textContent = "Logging in...";
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      btn.textContent = "Log In";

      if (error || !data?.user) {
        const msg = "Wrong password or email";
        if (errEl) { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.style.display = "block"; }
        showAuthPopup(msg, "error");
        return;
      }

      const displayName = data.user.user_metadata?.full_name || email.split("@")[0] || "Player";
      localStorage.setItem("pf_login_timestamp", String(Date.now()));
      setActiveSession({ name: displayName, identifier: data.user.email || email });
      state.playerName = displayName;
      persistState();
      renderWalletAndMenuCounts();
      if (typeof refreshAuthBanner === "function") refreshAuthBanner();
      syncAuthVisibility();
      closeModal("auth-modal");
      showAuthPopup("Login Successful", "success");
    }

    // --- 2. REGISTER ---
    if (btn.id === "register-submit-btn") {
      const fullName = (document.getElementById("register-name")?.value || "").trim();
      const email = (document.getElementById("register-identifier")?.value || "").trim().toLowerCase();
      const password = document.getElementById("register-password")?.value || "";
      const confirmPass = document.getElementById("register-confirm-password")?.value || "";
      const errEl = document.getElementById("register-error");

      if (errEl) { errEl.textContent = ""; errEl.classList.add("hidden"); errEl.style.display = "none"; }
      if (password !== confirmPass) {
        const msg = "Passwords do not match. Please enter the same password in both bars.";
        if (errEl) { errEl.textContent = msg; errEl.classList.remove("hidden"); errEl.style.display = "block"; }
        showAuthPopup(msg, "error");
        return;
      }
      if (!supabaseClient) {
        showAuthPopup("Supabase is not connected.", "error");
        return;
      }

      btn.disabled = true;
      btn.textContent = "Sending Code...";
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });
      btn.disabled = false;
      btn.textContent = "Send Verification Code";

      const alreadyExists =
        (error && /already registered|already exists|user repeated/i.test(error.message)) ||
        (!error && data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0);

      if (alreadyExists) {
        const msg = "This account exists ! Please login to continue";
        switchAuthMode("login");
        const loginEmailInput = document.getElementById("login-identifier");
        if (loginEmailInput) loginEmailInput.value = email;
        const loginErrEl = document.getElementById("login-error");
        if (loginErrEl) { loginErrEl.textContent = msg; loginErrEl.classList.remove("hidden"); loginErrEl.style.display = "block"; }
        showAuthPopup(msg, "error");
        return;
      }

      if (error) {
        if (errEl) { errEl.textContent = error.message; errEl.classList.remove("hidden"); errEl.style.display = "block"; }
        showAuthPopup(error.message, "error");
        return;
      }

      window.__pendingAuthEmail = email;
      window.__pendingAuthName = fullName;
      document.getElementById("register-form")?.classList.add("hidden");
      document.getElementById("verify-code-form")?.classList.remove("hidden");
      const titleEl = document.getElementById("auth-modal-title");
      const emailNote = document.getElementById("verify-code-email");
      if (titleEl) titleEl.textContent = "Verify Your Email";
      if (emailNote) emailNote.textContent = `Enter the 8-digit code sent to ${email}`;
    }

    // --- 3. VERIFY CODE ---
    if (btn.id === "verify-submit-btn") {
      const tokenInput = document.getElementById("verification-code-input");
      const token = (tokenInput?.value || "").trim();
      const email = window.__pendingAuthEmail || "";
      const codeErr = document.getElementById("verify-code-error");

      if (codeErr) { codeErr.textContent = ""; codeErr.classList.add("hidden"); codeErr.style.display = "none"; }
      if (!supabaseClient || !email || !token) return;

      btn.disabled = true;
      btn.textContent = "Verifying...";
      const { data, error } = await supabaseClient.auth.verifyOtp({ email, token, type: "signup" });
      btn.disabled = false;
      btn.textContent = "Verify & Create Account";

      if (error || !data?.user) {
        const msg = error?.message || "Invalid or expired code.";
        if (codeErr) { codeErr.textContent = msg; codeErr.classList.remove("hidden"); codeErr.style.display = "block"; }
        showAuthPopup(msg, "error");
        return;
      }

      await supabaseClient.auth.signOut();
      setActiveSession(null);
      syncAuthVisibility();

      window.__pendingAuthEmail = "";
      window.__pendingAuthName = "";
      if (tokenInput) tokenInput.value = "";
      document.getElementById("verify-code-form")?.classList.add("hidden");

      switchAuthMode("login");
      const loginEmailInput = document.getElementById("login-identifier");
      if (loginEmailInput) loginEmailInput.value = email;
      showAuthPopup("Account successfully created . please login to continue.", "success");
    }
  }, true);
}

document.getElementById("withdraw-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const errorEl = document.getElementById("withdraw-error");
  const amt = Number(document.getElementById("withdraw-amount")?.value) || 0;

  if (errorEl) {
    errorEl.textContent = "";
    errorEl.classList.add("hidden");
  }

  if (amt < MIN_WITHDRAWAL_KES) {
    if (errorEl) {
      errorEl.textContent = "⚠️SORRY MINIMUM TO WITHDRAW IS 200 KES";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  if (amt > state.balance) {
    if (errorEl) {
      errorEl.textContent = "⚠️INSUFFICIENT BALANCE FOR THIS WITHDRAWAL";
      errorEl.classList.remove("hidden");
    }
    return;
  }

  const defaultPhone =
    (state?.profilePhone || "").trim() ||
    document.getElementById("withdraw-phone")?.value.trim() ||
    document.getElementById("mpesa-phone")?.value.trim() ||
    "254769625824";

  const phoneResult = getMpesaPhoneInput(
    `Confirm or enter M-Pesa number to receive ${amt} KES:`,
    defaultPhone
  );

  if (phoneResult.cancelled) {
    return;
  }

  if (phoneResult.error) {
    if (errorEl) {
      errorEl.textContent = `⚠️${phoneResult.error}`;
      errorEl.classList.remove("hidden");
    }
    if (typeof showAuthPopup === "function") {
      showAuthPopup(phoneResult.error, "error");
    }
    return;
  }

  const mpesaTarget = phoneResult.phone;

  state.balance = Number((state.balance - amt).toFixed(2));
  state.transactions = state.transactions || [];
  state.transactions.push({
    type: "Withdrawal",
    amount: amt,
    phone: mpesaTarget,
    date: new Date().toLocaleString()
  });

  if (typeof showAuthPopup === "function") {
    showAuthPopup(
      `${amt} KES sent directly to your M-Pesa (${mpesaTarget}).`,
      "success"
    );
  }

  persistState();
  renderWalletAndMenuCounts();
  renderBetSlip();
  closeModal("withdraw-modal");
});

document.getElementById("account-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const newName = document.getElementById("acc-name-input")?.value.trim();
  const newPhone = document.getElementById("profile-phone")?.value.trim() || "";
  if (!newName) return;
  state.playerName = newName;
  state.profilePhone = newPhone;
  persistState();
  renderWalletAndMenuCounts();
  syncTransactionPhoneInputs();

  showAuthPopup("Profile updated", "success");
});

document.getElementById("care-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const topic = document.getElementById("care-topic")?.value || "General";
  const message = document.getElementById("care-message")?.value.trim();
  if (!message) return;

  state.supportTickets.push({
    id: `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
    topic,
    message,
    createdAt: new Date().toLocaleString()
  });
  persistState();

  const confirmBox = document.getElementById("care-confirm");
  if (confirmBox) {
    confirmBox.textContent = "Support request logged. Customer care will review your ticket.";
    confirmBox.classList.remove("hidden");
  }
  const msgEl = document.getElementById("care-message");
  if (msgEl) msgEl.value = "";
});

const AUTH_USERS_KEY = "virtual_sportsbook_users_v1";
const AUTH_SESSION_KEY = "virtual_sportsbook_session_v1";

function getStoredUsers() {
  try {
    const raw = localStorage.getItem(AUTH_USERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn("Could not read users:", err);
    return [];
  }
}

function saveStoredUsers(users) {
  try {
    localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users));
  } catch (err) {
    console.warn("Could not save users:", err);
  }
}

function getActiveSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setActiveSession(session) {
  try {
    if (session) {
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch (err) {
    console.warn("Could not update session:", err);
  }
}
function showAuthPopup(message, type = "error") {
  let toast = document.getElementById("auth-toast-popup");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "auth-toast-popup";
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      color: #ffffff;
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 0.95rem;
      font-weight: 600;
      z-index: 99999;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
      text-align: center;
      max-width: 90vw;
      transition: opacity 0.25s ease;
    `;
    document.body.appendChild(toast);
  }

  const isSuccess = type === "success";
  toast.style.background = isSuccess ? "#16a34a" : "#dc2626";
  toast.style.border = isSuccess ? "1px solid #86efac" : "1px solid #fca5a5";
  toast.textContent = message;
  toast.style.opacity = "1";
  toast.style.display = "block";

  clearTimeout(window.__authToastTimer);
  window.__authToastTimer = setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => {
      toast.style.display = "none";
    }, 250);
  }, 4000);
}

function showAuthErrorPopup(message) {
  showAuthPopup(message, "error");
}

function bindPasswordEyeButtons(container) {
  container.querySelectorAll(".password-eye-btn").forEach((btn) => {
    if (btn.dataset.eyeBound) return;
    btn.dataset.eyeBound = "true";
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.textContent = showing ? "👁️" : "🙈";
      btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    });
  });
}

function ensureAuthUi() {
  let modal = document.getElementById("auth-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "auth-modal";
    modal.className = "modal hidden";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "auth-modal-title");
    modal.innerHTML = `
      <div class="modal-card" style="max-width: 420px; width: 92%; margin: auto; position: relative; z-index: 10001;">
        <div class="modal-header">
          <h2 id="auth-modal-title">Account Access</h2>
          <button type="button" class="icon-btn close-modal" aria-label="Close modal">✕</button>
        </div>

        <div id="auth-session-banner" class="auth-session-banner hidden">
          <span id="auth-session-text"></span>
          <button type="button" id="auth-logout-btn" class="auth-logout-btn">Log Out</button>
        </div>

        <div class="auth-tabs" role="tablist">
          <button type="button" id="tab-login" class="auth-tab active" data-auth-mode="login">Log In</button>
          <button type="button" id="tab-register" class="auth-tab" data-auth-mode="register">Create Account</button>
        </div>

        <form id="login-form" class="auth-form">
          <label class="auth-field">
            <span>Email</span>
            <input type="email" id="login-identifier" placeholder="you@example.com" required />
          </label>
          <label class="auth-field">
            <span>Password</span>
            <div class="password-input-wrap">
              <input type="password" id="login-password" placeholder="Enter your password" required />
              <button type="button" class="password-eye-btn" data-target="login-password" aria-label="Show password">👁️</button>
            </div>
          </label>
          <div id="login-error" class="form-error hidden" role="alert"></div>
          <button type="submit" id="login-submit-btn" class="auth-submit-btn">Log In</button>
          <div class="auth-switch-row">
            New to Pure Football?
            <button type="button" class="auth-switch-link" data-switch-auth="register">Create Account</button>
          </div>
        </form>

        <form id="register-form" class="auth-form hidden">
          <label class="auth-field">
            <span>Full Name</span>
            <input type="text" id="register-name" placeholder="Your full name" required />
          </label>
          <label class="auth-field">
            <span>Email</span>
            <input type="email" id="register-identifier" placeholder="you@example.com" required />
          </label>
          <label class="auth-field">
            <span>Password</span>
            <div class="password-input-wrap">
              <input type="password" id="register-password" placeholder="Create a password (min 6 chars)" minlength="6" required />
              <button type="button" class="password-eye-btn" data-target="register-password" aria-label="Show password">👁️</button>
            </div>
          </label>
          <label class="auth-field">
            <span>Confirm Password</span>
            <div class="password-input-wrap">
              <input type="password" id="register-confirm-password" placeholder="Re-enter your password" minlength="6" required />
              <button type="button" class="password-eye-btn" data-target="register-confirm-password" aria-label="Show password">👁️</button>
            </div>
          </label>
          <div id="register-error" class="form-error hidden" role="alert"></div>
          <button type="submit" id="register-submit-btn" class="auth-submit-btn">Send Verification Code</button>
          <div class="auth-switch-row">
            Already have an account?
            <button type="button" class="auth-switch-link" data-switch-auth="login">Log In</button>
          </div>
        </form>

        <form id="verify-code-form" class="auth-form hidden">
          <p id="verify-code-email" style="margin: 0 0 10px; font-size: 0.9rem;"></p>
          <label class="auth-field">
            <span>6-Digit Verification Code</span>
           <input type="text" id="verification-code-input" inputmode="numeric" maxlength="8" placeholder="12345678" required />
          </label>
          <div id="verify-code-error" class="form-error hidden" role="alert"></div>
          <button type="submit" id="verify-submit-btn" class="auth-submit-btn">Verify & Create Account</button>
          <div class="auth-switch-row" style="display: flex; justify-content: space-between; gap: 8px; margin-top: 10px;">
            <button type="button" id="resend-code-btn" class="auth-switch-link">Resend Code</button>
            <button type="button" class="auth-switch-link" data-switch-auth="register">Change Email</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    bindPasswordEyeButtons(modal);

    modal.querySelector(".close-modal")?.addEventListener("click", () => closeModal("auth-modal"));
    modal.querySelectorAll("[data-auth-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("verify-code-form")?.classList.add("hidden");
        switchAuthMode(btn.dataset.authMode);
      });
    });
    modal.querySelectorAll("[data-switch-auth]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("verify-code-form")?.classList.add("hidden");
        switchAuthMode(btn.dataset.switchAuth);
      });
    });
document.getElementById("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (document.getElementById("login-identifier")?.value || "").trim().toLowerCase();
      const password = document.getElementById("login-password")?.value || "";
      const errEl = document.getElementById("login-error");
      const submitBtn = document.getElementById("login-submit-btn");

      if (errEl) {
        errEl.textContent = "";
        errEl.classList.add("hidden");
        errEl.style.display = "none";
      }

      if (!supabaseClient) {
        showAuthPopup("Supabase is not connected.", "error");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Logging in...";
      }

      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Log In";
      }

      if (error || !data?.user) {
        const msg = "Wrong password or email";
        if (errEl) {
          errEl.textContent = msg;
          errEl.classList.remove("hidden");
          errEl.style.display = "block";
        }
        showAuthPopup(msg, "error");
        return;
      }

      const displayName = data.user.user_metadata?.full_name || email.split("@")[0] || "Player";
      setActiveSession({ name: displayName, identifier: data.user.email || email });
      state.playerName = displayName;
      persistState();
      renderWalletAndMenuCounts();
      refreshAuthBanner();
      syncAuthVisibility();
      closeModal("auth-modal");
      showAuthPopup("Login Successful", "success");
    });

    document.getElementById("register-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();

      const fullName = (document.getElementById("register-name")?.value || "").trim();
      const email = (document.getElementById("register-identifier")?.value || "").trim().toLowerCase();
      const password = document.getElementById("register-password")?.value || "";
      const confirmPass = document.getElementById("register-confirm-password")?.value || "";
      const errEl = document.getElementById("register-error");
      const submitBtn = document.getElementById("register-submit-btn");

      if (errEl) {
        errEl.textContent = "";
        errEl.classList.add("hidden");
        errEl.style.display = "none";
      }

      if (password !== confirmPass) {
        const msg = "Passwords do not match. Please enter the same password in both bars.";
        if (errEl) {
          errEl.textContent = msg;
          errEl.classList.remove("hidden");
          errEl.style.display = "block";
        }
        showAuthPopup(msg, "error");
        return;
      }

      if (!supabaseClient) {
        showAuthPopup("Supabase is not connected.", "error");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending Code...";
      }

      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Verification Code";
      }

      const alreadyExists =
        (error && /already registered|already exists|user repeated/i.test(error.message)) ||
        (!error && data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0);

      if (alreadyExists) {
        const msg = "This account exists ! Please login to continue";
        switchAuthMode("login");
        const loginEmailInput = document.getElementById("login-identifier");
        if (loginEmailInput) loginEmailInput.value = email;
        const loginErrEl = document.getElementById("login-error");
        if (loginErrEl) {
          loginErrEl.textContent = msg;
          loginErrEl.classList.remove("hidden");
          loginErrEl.style.display = "block";
        }
        showAuthPopup(msg, "error");
        return;
      }

      if (error) {
        if (errEl) {
          errEl.textContent = error.message;
          errEl.classList.remove("hidden");
          errEl.style.display = "block";
        }
        showAuthPopup(error.message, "error");
        return;
      }

      window.__pendingAuthEmail = email;
      window.__pendingAuthName = fullName;

      document.getElementById("register-form")?.classList.add("hidden");
      document.getElementById("verify-code-form")?.classList.remove("hidden");
      const titleEl = document.getElementById("auth-modal-title");
      const emailNote = document.getElementById("verify-code-email");
      if (titleEl) titleEl.textContent = "Verify Your Email";
      if (emailNote) emailNote.textContent = `Enter the 8-digit code sent to ${email}`;
    });

   document.getElementById("verify-code-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const tokenInput = document.getElementById("verification-code-input");
      const token = (tokenInput?.value || "").trim();
      const email = window.__pendingAuthEmail || "";
      const codeErr = document.getElementById("verify-code-error");
      const verifyBtn = document.getElementById("verify-submit-btn");

      if (codeErr) {
        codeErr.textContent = "";
        codeErr.classList.add("hidden");
        codeErr.style.display = "none";
      }

      if (!supabaseClient || !email || !token) return;

      if (verifyBtn) {
        verifyBtn.disabled = true;
        verifyBtn.textContent = "Verifying...";
      }

      const { data, error } = await supabaseClient.auth.verifyOtp({
        email,
        token,
        type: "signup"
      });

      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Verify & Create Account";
      }

      if (error || !data?.user) {
        const msg = error?.message || "Invalid or expired code.";
        if (codeErr) {
          codeErr.textContent = msg;
          codeErr.classList.remove("hidden");
          codeErr.style.display = "block";
        }
        showAuthPopup(msg, "error");
        return;
      }

      await supabaseClient.auth.signOut();
      setActiveSession(null);
      syncAuthVisibility();

      window.__pendingAuthEmail = "";
      window.__pendingAuthName = "";
      if (tokenInput) tokenInput.value = "";
      document.getElementById("verify-code-form")?.classList.add("hidden");

      switchAuthMode("login");
      const loginEmailInput = document.getElementById("login-identifier");
      if (loginEmailInput) loginEmailInput.value = email;
      showAuthPopup("Account successfully created . please login to continue.", "success");
    });

    document.getElementById("resend-code-btn")?.addEventListener("click", async () => {
      const email = window.__pendingAuthEmail || "";
      const resendBtn = document.getElementById("resend-code-btn");
      if (!supabaseClient || !email) return;

      if (resendBtn) {
        resendBtn.disabled = true;
        resendBtn.textContent = "Resending...";
      }

      const { error } = await supabaseClient.auth.resend({ type: "signup", email });

      if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = "Resend Code";
      }

      showAuthErrorPopup(error ? `⚠️ ${error.message}` : `✅ Verification code resent to ${email}.`);
    });

    document.getElementById("auth-logout-btn")?.addEventListener("click", async () => {
      if (supabaseClient) await supabaseClient.auth.signOut();
      setActiveSession(null);
      state.playerName = "Player One";
      persistState();
      renderWalletAndMenuCounts();
      refreshAuthBanner();
      syncAuthVisibility();
      switchAuthMode("login");
      openModal("auth-modal");
    });
  }

  bindPasswordEyeButtons(modal);
  const session = getActiveSession();
  if (session?.name) state.playerName = session.name;
  refreshAuthBanner();
}

function switchAuthMode(mode = "login") {
  ensureAuthUi();
  const isRegister = mode === "register";
  const titleEl = document.getElementById("auth-modal-title");
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const verifyForm = document.getElementById("verify-code-form");
  const loginErr = document.getElementById("login-error");
  const regErr = document.getElementById("register-error");
  const codeErr = document.getElementById("verify-code-error");

  if (verifyForm) verifyForm.classList.add("hidden");
  if (titleEl) {
    titleEl.textContent = isRegister ? "Create Account" : "Log In";
  }

  tabLogin?.classList.toggle("active", !isRegister);
  tabRegister?.classList.toggle("active", isRegister);

  loginForm?.classList.toggle("hidden", isRegister);
  registerForm?.classList.toggle("hidden", !isRegister);

  [loginErr, regErr, codeErr].forEach((el) => {
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
    el.style.display = "none";
  });
}
function openAuthModal(mode = "login") {
  closeDrawer();
  switchAuthMode(mode);
  openModal("auth-modal");
}

document.addEventListener("click", (e) => {
  const trigger = e.target.closest(
    "a, button, [data-auth], [data-modal='auth-modal'], [data-modal='login-modal'], [data-modal='register-modal']"
  );
  if (!trigger) return;

  const explicitMode = trigger.dataset.auth;
  const modalTarget = trigger.dataset.modal;
  const href = (trigger.getAttribute("href") || "").toLowerCase();
  const label = (trigger.textContent || "").trim().toLowerCase();

  const isAuthLink =
    Boolean(explicitMode) ||
    modalTarget === "auth-modal" ||
    modalTarget === "login-modal" ||
    modalTarget === "register-modal" ||
    href.includes("login") ||
    href.includes("register") ||
    href.includes("signup") ||
    href.includes("sign-up") ||
    href.includes("account") ||
    /\b(log\s*in|login|sign\s*up|create\s*account|register)\b/.test(label);

  if (!isAuthLink) return;

  e.preventDefault();
  e.stopPropagation();

  if (
    explicitMode === "register" ||
    modalTarget === "register-modal" ||
    /sign\s*up|create\s*account|register/.test(label)
  ) {
    openAuthModal("register");
  } else {
    openAuthModal("login");
  }
});

function syncAuthVisibility() {
  const isLoggedIn = Boolean(getActiveSession());
  const header = document.querySelector("header") || document.body.firstElementChild;

  if (header && !document.getElementById("pf-brand-badge")) {
    const brandHeading = Array.from(header.querySelectorAll("h1, a, span, div")).find(
      (el) => el.children.length === 0 && el.textContent.trim() === "Pure Football"
    );
    if (brandHeading) {
      const badge = document.createElement("span");
      badge.id = "pf-brand-badge";
      badge.className = "pf-brand-badge";
      badge.textContent = "PF";
      brandHeading.parentNode.insertBefore(badge, brandHeading);
    }
  }

  if (header && !document.getElementById("header-auth-entry-btn")) {
    const entryBtn = document.createElement("button");
    entryBtn.type = "button";
    entryBtn.id = "header-auth-entry-btn";
    entryBtn.className = "header-auth-entry-btn";
    entryBtn.textContent = "Log In / Create Account";
    entryBtn.addEventListener("click", () => openAuthModal("login"));
    header.appendChild(entryBtn);
  }

  if (header) {
    header.querySelectorAll("button, a, div, span, [data-action], [id]").forEach((el) => {
      if (el === header) return;
      if (el.id === "header-auth-entry-btn" || el.id === "pf-brand-badge") return;
      if (el.querySelector("#header-auth-entry-btn") || el.querySelector("#pf-brand-badge")) return;

      const text = (el.textContent || "").toLowerCase();
      const idOrAttr = `${el.id || ""} ${el.getAttribute("aria-label") || ""} ${el.dataset.action || ""}`.toLowerCase();
      const isGatedControl =
        text.includes("player one") ||
        /\bbal\b|\bbalance\b|\bdeposit\b|\bwithdraw\b|\baccount\b|\bmenu\b/.test(text) ||
        /\b(deposit|withdraw|balance|account|menu|drawer|hamburger|wallet|player)\b/.test(idOrAttr);

      if (isGatedControl) {
        const pillContainer = el.closest("div, a, button");
        const target = pillContainer && pillContainer !== header && !pillContainer.querySelector("#header-auth-entry-btn")
          ? pillContainer
          : el;
        target.classList.add("auth-gated");
      }
    });
  }

  document.querySelectorAll(".auth-gated").forEach((el) => {
    el.classList.toggle("logged-out-hidden", !isLoggedIn);
    el.style.display = !isLoggedIn ? "none" : "";
  });

  const entryBtn = document.getElementById("header-auth-entry-btn");
  if (entryBtn) {
    entryBtn.classList.toggle("hidden", isLoggedIn);
    entryBtn.style.display = isLoggedIn ? "none" : "inline-flex";
  }

  if (!isLoggedIn && typeof closeDrawer === "function") {
    closeDrawer();
  }
}

function refreshAuthBanner() {
  const banner = document.getElementById("auth-session-banner");
  const textEl = document.getElementById("auth-session-text");
  const session = typeof getActiveSession === "function" ? getActiveSession() : null;
  if (!banner || !textEl) return;

  if (session && (session.name || session.identifier)) {
    const label = session.name || session.identifier;
    textEl.textContent = `Signed in as ${label}`;
    banner.classList.remove("hidden");
  } else {
    textEl.textContent = "";
    banner.classList.add("hidden");
  }
}
function syncProfilePhoneField() {
  const phoneInput = document.getElementById("profile-phone");
  if (!phoneInput) return;
  phoneInput.value = state?.profilePhone || "";
}

document.addEventListener("input", (e) => {
  if (e.target?.id === "profile-phone") {
    state.profilePhone = e.target.value;
    if (typeof persistState === "function") persistState();
  }
});

function syncTransactionPhoneInputs() {
  const savedPhone = (state?.profilePhone || "").trim();
  if (!savedPhone) return;
  document.querySelectorAll(
    "#deposit-phone, #withdraw-phone, #mpesa-phone, [data-phone-input='transaction']"
  ).forEach((input) => {
    if (!input.value.trim() || document.activeElement !== input) {
      input.value = savedPhone;
    }
  });
}

if (!window.__pfLogoutBound) {
  window.__pfLogoutBound = true;

  document.addEventListener("click", async (e) => {
    const logoutBtn = e.target.closest("#logout-btn");
    if (!logoutBtn) return;
    e.preventDefault();
    localStorage.removeItem("pf_login_timestamp");

    if (supabaseClient?.auth) {
      await supabaseClient.auth.signOut();
    }

    if (typeof setActiveSession === "function") {
      setActiveSession(null);
    }

    if (typeof closeModal === "function") {
      closeModal("menu-modal");
    }

    if (typeof refreshAuthBanner === "function") {
      refreshAuthBanner();
    }

    if (typeof syncAuthVisibility === "function") {
      syncAuthVisibility();
    }

    if (typeof showAuthPopup === "function") {
      showAuthPopup("Logged out", "success");
    }
  }, true);
}

async function enforceOneWeekLoginExpiry() {
  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const loginTime = Number(localStorage.getItem("pf_login_timestamp") || "0");
  if (!loginTime) return;

  if (Date.now() - loginTime >= ONE_WEEK_MS) {
    localStorage.removeItem("pf_login_timestamp");
    if (supabaseClient?.auth) {
      await supabaseClient.auth.signOut();
    }
    if (typeof setActiveSession === "function") {
      setActiveSession(null);
    }
    if (typeof refreshAuthBanner === "function") {
      refreshAuthBanner();
    }
    if (typeof syncAuthVisibility === "function") {
      syncAuthVisibility();
    }
  }
}

function normalizeKenyanPhone(rawPhone) {
  const digitsOnly = String(rawPhone || "").replace(/\D/g, "");

  if (/^254[17]\d{8}$/.test(digitsOnly)) {
    return digitsOnly;
  }

  if (/^0[17]\d{8}$/.test(digitsOnly)) {
    return `254${digitsOnly.slice(1)}`;
  }

  return null;
}

function getMpesaPhoneInput(promptMessage, defaultPhone = "") {
  const entered = window.prompt(promptMessage, defaultPhone);
  if (entered === null) {
    return { cancelled: true, phone: null };
  }

  const normalized = normalizeKenyanPhone(entered);
  if (!normalized) {
    return {
      cancelled: false,
      phone: null,
      error: "Enter a valid Kenyan M-Pesa number (e.g., 0712345678 or 254712345678)."
    };
  }

  return { cancelled: false, phone: normalized };
}

const MIN_BET_STAKE_KES = 20;

function syncBetslipBonusAndStakeUI() {
  const bonusAvailableEl = document.getElementById("betslip-bonus-available");
  const bonusToggleEl = document.getElementById("use-bonus-toggle");
  const stakeInputEl = document.getElementById("stake-input");
  const minStakeNoteEl = document.getElementById("min-stake-note");

  const bonusAmount = Number(state?.bonus ?? 0);
  if (bonusAvailableEl) {
    bonusAvailableEl.textContent = `KES ${bonusAmount.toFixed(2)} available`;
  }

  if (stakeInputEl && minStakeNoteEl) {
    const currentStake = Number(stakeInputEl.value || 0);
    const isBelowMin = currentStake > 0 && currentStake < MIN_BET_STAKE_KES;
    minStakeNoteEl.classList.toggle("is-invalid", isBelowMin);
  }

  if (bonusToggleEl && bonusToggleEl.dataset.bound !== "true") {
    bonusToggleEl.dataset.bound = "true";
    bonusToggleEl.addEventListener("change", () => {
      state.useBonusForBet = bonusToggleEl.checked;
      if (typeof renderBalances === "function") {
        renderBalances();
      }
      syncBetslipBonusAndStakeUI();
    });
  }

  if (stakeInputEl && stakeInputEl.dataset.minBound !== "true") {
    stakeInputEl.dataset.minBound = "true";
    stakeInputEl.addEventListener("input", () => {
      syncBetslipBonusAndStakeUI();
    });
  }
}

function validateBetStakeAndWallet(stakeAmount) {
  const numericStake = Number(stakeAmount);

  if (!Number.isFinite(numericStake) || numericStake < MIN_BET_STAKE_KES) {
    if (typeof showAuthPopup === "function") {
      showAuthPopup(`Minimum stake is ${MIN_BET_STAKE_KES} KES.`, "error");
    }
    return { valid: false, useBonus: false, amount: numericStake };
  }

  const useBonus = Boolean(document.getElementById("use-bonus-toggle")?.checked);
  const availableFunds = useBonus
    ? Number(state?.bonus ?? 0)
    : Number(state?.balance ?? 0);

  if (numericStake > availableFunds) {
    const walletLabel = useBonus ? "Sports Bonus" : "main balance";
    if (typeof showAuthPopup === "function") {
      showAuthPopup(`Insufficient ${walletLabel} for a ${numericStake} KES bet.`, "error");
    }
    return { valid: false, useBonus, amount: numericStake };
  }

  return { valid: true, useBonus, amount: numericStake };
}

function deductActiveWalletAndNotifyBetSuccess(amount, useBonus) {
  if (useBonus) {
    state.bonus = Math.max(0, Number(state.bonus || 0) - amount);
  } else {
    state.balance = Math.max(0, Number(state.balance || 0) - amount);
  }

  if (typeof saveState === "function") {
    saveState();
  }
  if (typeof renderBalances === "function") {
    renderBalances();
  }
  syncBetslipBonusAndStakeUI();

  if (typeof showAuthPopup === "function") {
    const sourceText = useBonus ? "Sports Bonus" : "main balance";
    showAuthPopup(`Bet placed for ${amount} KES using ${sourceText}!`, "success");
  }
}

async function initApp() {
  await enforceOneWeekLoginExpiry();
  if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    const activeUser = data?.session?.user;
    if (activeUser) {
      const displayName =
        activeUser.user_metadata?.full_name ||
        (activeUser.email ? activeUser.email.split("@")[0] : "Player");
      setActiveSession({ name: displayName, identifier: activeUser.email || "" });
      state.playerName = displayName;
    }
  }
if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    const activeUser = data?.session?.user;
    if (activeUser) {
      const displayName =
        activeUser.user_metadata?.full_name ||
        (activeUser.email ? activeUser.email.split("@")[0] : "Player");
      setActiveSession({ name: displayName, identifier: activeUser.email || "" });
      state.playerName = displayName;
    }
  }
  await loadFootballData();
  renderWalletAndMenuCounts();
  ensureDepositUi();
  ensureAuthUi();
  syncAuthVisibility();
  renderScheduleBar();
  renderRefreshButtonVisibility();
  renderMatches();
  renderLeagueOptions();
  renderBetSlip();
  if (supabaseClient && !window.__pureFootballAuthListenerAttached) {
    window.__pureFootballAuthListenerAttached = true;
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (user) {
        const displayName =
          user.user_metadata?.full_name ||
          (user.email ? user.email.split("@")[0] : "Player");
        setActiveSession({ name: displayName, identifier: user.email || "" });
        state.playerName = displayName;
      } else {
        setActiveSession(null);
        state.playerName = "Player One";
      }
      persistState();
      renderWalletAndMenuCounts();
      if (typeof refreshAuthBanner === "function") refreshAuthBanner();
      syncAuthVisibility();
    });
  }
  if (supabaseClient && !window.__pureFootballAuthListenerAttached) {
    window.__pureFootballAuthListenerAttached = true;
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (user) {
        const displayName = user.user_metadata?.full_name || (user.email ? user.email.split("@")[0] : "Player");
        setActiveSession({ name: displayName, identifier: user.email || "" });
        state.playerName = displayName;
      } else {
        setActiveSession(null);
        state.playerName = "Player One";
      }
      persistState();
      renderWalletAndMenuCounts();
      refreshAuthBanner();
      syncAuthVisibility();
    });
  }

  if (!getActiveSession()) {
    syncAuthVisibility();
    openAuthModal("login");
  }
}
initApp();
