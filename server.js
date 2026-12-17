const express = require('express');
const app = express();

// ================= CORS & BODY PARSER =================
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.text({ type: '*/*', limit: '1mb' }));

// ================= CONFIGURATION (V5.3.1-PRO: THONG V12.8 FAKEOUT SUPPORT + FAST-ACK /tv-webhook + ADR PRICE FALLBACK + TV SKIP NOTIFY) =================
const VERSION = '5.3.1-PRO';
const STRICT_SNIPER_MODE = true;          // 🎯 បើករបៀប Sniper តឹងរ៉ឹង៖ បាញ់តែ Signal ច្បាស់ A/A+ • មិនច្បាស់ SKIP អូតូ
const TV_XAUUSD_ONLY = true;              // 🔒 ចាក់សោ /tv-webhook ទទួលតែ XAUUSD ប៉ុណ្ណោះ (មិនលាយ BTC/Crypto)
const NOTIFY_ON_TV_SKIP = true;           // 🔔 ប្រាប់ខ្លីលើ Telegram ពេល TV Signal ត្រូវ Shield/AI ច្រោះ (មិនឱ្យច្រឡំថាដាច់ Webhook)
const CLOSE_100_AT_TP1 = true;            // 🎯 បិទយកចំណេញ 100% ត្រង់ TP1 (គណនា R:R តាមចម្ងាយ TP1 ពិត + កុំរាប់ tpCount ស្ទួន)
const ADR_EXHAUSTION_PCT = 95;            // ព្រមានពេលមាសប្រើ ADR ប្រចាំថ្ងៃអស់ >= 95%
const ADR_CACHE_MS = 2 * 3600000;         // Cache ADR 14-day & PDH/PDL ២ ម៉ោង
const LIE_DETECTOR_CACHE_MS = 10 * 60000; // Cache ផ្ទៀង USD Lie Detector ១០ នាទី
const REVENGE_LOCK_MINUTES = 45;          // បង្កកអារម្មណ៍ ៤៥ នាទីពេលប៉ះ SL ឬ /loss
const NEWS_BLOCK_BEFORE_MIN = 10;         // ប្លុកមុន News ប្រអប់ក្រហម ១០ នាទី
const NEWS_BLOCK_AFTER_MIN = 3;           // ប្លុកក្រោយ News ប្រអប់ក្រហម ៣ នាទី
const POST_NEWS_WINDOW_MIN = 30;          // នាទីទី ៤–៣០ ក្រោយ News បើក 🔥 POST-NEWS MODE
const NEWS_PRE_WARN_MINUTES = 26;         // ដាស់តឿនមុន News ១១–២៦ នាទី (ទាំងក្រហម និងទឹកក្រូច — ស៊ីគ្នានឹង Cron 10 នាទី)
const SIDEWAYS_ADX_MIN = 20;              // ប្លុកសញ្ញា TradingView បើ ADX < 20
const AUTO_SCAN_INTERVAL_MIN = 9;         // ស៊ីគ្នានឹង cron-job 10 នាទីម្តង (មិនរំលងវដ្តដល់ 20 នាទីទៀតទេ)
const AUTO_SCAN_ADX_MIN = 24;             // Sniper តម្រូវ ADX >= 24 វគ្គ London/NY (14:00-23:59)
const AUTO_SCAN_MIN_SCORE = 80;           // Sniper ពិន្ទុអប្បបរមា 80/100 វគ្គ London/NY (ទទួលតែ A/A+)
const ASIAN_SCAN_ADX_MIN = 26;            // វគ្គ Asian (06:00-13:59) តម្រូវ ADX >= 26
const ASIAN_SCAN_MIN_SCORE = 88;          // វគ្គ Asian តម្រូវពិន្ទុ >= 88/100 + Grade A/A+ សុទ្ធ (កាត់ Lot 50%)
const NIGHT_SCAN_ADX_MIN = 26;            // វគ្គ Night Sniper (00:00-03:59) តម្រូវ ADX >= 26
const NIGHT_SCAN_MIN_SCORE = 85;          // វគ្គ Night Sniper (ពេលបើក /nighton) ពិន្ទុ >= 85/100 + Grade A/A+ សុទ្ធ
const MIN_SCORE_DOMINANCE_GAP = 40;       // គម្លាតពិន្ទុ BUY vs SELL ត្រូវដាច់ >= 40 ពិន្ទុ (មិនយកសញ្ញាប្រដំប្រសង)
const MAX_EMA20_STRETCH_ATR = 2.2;        // ហាមដេញតម្លៃបើរត់ឆ្ងាយពី M15 EMA20 លើស 2.2 ATR
const MIN_RR_TP1 = 1.15;                  // តម្រូវ TP1 មាន R:R យ៉ាងតិច 1:1.15 ទើបអនុញ្ញាតឱ្យបាញ់
const MAX_OPEN_AUTO_TRADES = 1;           // ការពារដើមទុនតូច៖ បើកតាមដានម្តងតែ ១ ដៃ (មិនបាញ់ជាន់ដៃ)
const AUTO_SCAN_COOLDOWN_MS = 45 * 60000; // គម្លាត ៤៥ នាទីរវាងសញ្ញា Auto-Scan ទិសដៅដូចគ្នា
const BREAKING_COOLDOWN_MS = 15 * 60000;  // គម្លាតអប្បបរមា ១៥ នាទីរវាងសារ Breaking News
const NEWS_BIAS_REFRESH_MS = 90 * 60000;  // អាប់ដេត AI Daily News Bias រៀងរាល់ ៩០ នាទី
const CALENDAR_TTL_MS = 60 * 60000;       // Cache ប្រតិទិនជោគជ័យ ៦០ នាទី (ការពារ 429)
const CALENDAR_FAIL_BACKOFF_MS = 12 * 60000; // បើប្រតិទិនជាប់ 429/Error សម្រាក ១២ នាទីមុនសាកថ្មី
const DEDUP_COOLDOWN_MS = 120000;         // ការពារសារស្ទួន TradingView ២ នាទី
const ADX_CACHE_MS = 180000;              // Cache ADX ៣ នាទី
const PRICE_CACHE_MS = 15000;             // Cache តម្លៃផ្ទាល់ ១៥ វិនាទី
const SCAN_CACHE_MS = 60000;              // Cache ស្កេនក្រាហ្វ ៦០ វិនាទី
const GEMINI_TIMEOUT_MS = 35000;          // ពេលរង់ចាំ Gemini AI ៣៥ វិនាទី
const GEMINI_MAX_OUTPUT_TOKENS = 2500;    // កំណត់ maxOutputTokens >= 2048 កុំឱ្យសារ AI ខ្មែរកាត់ពាក់កណ្តាល
const TELEGRAM_MAX_MESSAGE_LEN = 4000;    // បំបែកសារ Telegram អូតូបើវែងលើស 4000 តួអក្សរ
const MAX_SIGNAL_HISTORY = 40;            // រក្សាប្រវត្តិសញ្ញា Auto/TradingView ៤០ ចុងក្រោយ
const MAX_DAILY_SL_HITS = 2;              // ចាក់សោការពារដើមទុនបើប៉ះ SL ២ ដងក្នុង ១ ថ្ងៃ
const NOTIFY_ON_NEWS_BLOCK = true;
const NOTIFY_ON_ORANGE_PRE_WARN = true;   // ដាស់តឿនមុន News ប្រអប់ទឹកក្រូច USD
const NOTIFY_ON_SIDEWAYS = false;
const ENABLE_AUTO_SCANNER = true;         // បើកម៉ាស៊ីន Render Auto-Scan XAUUSD
const ENABLE_BREAKING_RADAR = true;       // បើករ៉ាដាចាប់ព័ត៌មានបន្ទាន់ Finnhub
const ENABLE_AUTO_TRADE_TRACKER = true;   // តាមដាន TP1 / Break-Even / TP2 / SL អូតូសម្រាប់ Auto-Scan
const ENABLE_CLOUD_BACKUP = true;         // ☁️ Auto Cloud Backup (GitHub Gist) ការពារបាត់ទិន្នន័យពេល Restart
const ENABLE_SWEEP_SNIPER = true;         // 🎯 Auto Liquidity Sweep Sniper (Asian High/Low & PDH/PDL)
const ENABLE_FLASH_RADAR = true;          // ⚡ Flash Spike / Crash Radar (មាសលោតខ្លាំង >= $13 ក្រៅប្រតិទិន)
const ENABLE_POST_NEWS_VERDICT = true;    // 📰 Auto Post-News Actual Verdict (ប្រៀប Actual vs Forecast)
const ENABLE_WEEKLY_COACH = true;         // 📊 Weekly AI Coach Report (រៀងរាល់ព្រឹកថ្ងៃសៅរ៍ 08:00-10:59 KH)
const FLASH_SPIKE_USD = 13.0;             // កម្រិតមាសលោតខ្លាំងក្នុង ១៥ នាទី (ដុល្លារ)
const FLASH_SPIKE_COOLDOWN_MS = 20 * 60000; // គម្លាត ២០ នាទីរវាងសារ Flash Spike
const SWEEP_COOLDOWN_MS = 45 * 60000;     // គម្លាត ៤៥ នាទីរវាងសារ Sweep Sniper
const POST_NEWS_VERDICT_MAX_MIN = 18;     // តាមដានរកតួលេខ Actual ដល់នាទីទី ១៨ ក្រោយ News
const ENABLE_DANGER_SHIELD = true;        // 🛡️ Danger Shield ការពារដេញ ADR អស់សាំង, Fake Move & របៀបការពារក្រោយ SL
const ENABLE_SMART_TRAILING = true;       // 🔒 Smart Trailing SL រំកិល SL ការពារចំណេញអូតូក្រោយប៉ះ TP1
const ENABLE_WEEKEND_GUARD = true;        // 🗓️ Friday Close Guard (23:00 KH) & Sunday Weekly Roadmap
const ENABLE_PULLBACK_SNIPER = true;      // 🎯 Auto Pullback Sniper តាមដានតំបន់ Pullback ដល់ចំណុចចូលអូតូ
const ENABLE_EARLY_EXIT_SHIELD = true;    // 🛡️ Auto Early-Exit Shield ព្រមានរត់គេចមុនប៉ះ SL ពេល News/Flash/USD បញ្ច្រាស
const ENABLE_BREAKOUT_RADAR = true;       // 🚀 Auto Breakout Radar ដាស់តឿនពេលមាសដាច់ Sideways ឬបំបែក Asian Box
const ENABLE_AUTO_PNL = true;             // 💵 Auto P&L Tracker គណនាចំណេញ-ខាតជា $ អូតូតាម Balance & Risk
const PULLBACK_WATCH_HOURS = 3;           // រយៈពេលតាមដានតំបន់ Pullback អូតូ (៣ ម៉ោង)
const BREAKOUT_COOLDOWN_MS = 60 * 60000;  // គម្លាតអប្បបរមា ៦០ នាទីរវាងសារ Breakout Radar

// ================= IN-MEMORY STATE =================
let cachedModel = '';
let cachedModelsList = [];
let lastAiError = '';
let lastAiOkKh = '';
let aiConsecutiveFails = 0;
let aiQueueTail = Promise.resolve();      // តម្រង់ជួរ AI កុំឱ្យបាញ់បុកគ្នាជាប់ 429 RPM
let tgWebhookReady = false;

let calendarCache = {
  updatedAt: 0,
  lastAttemptAt: 0,
  source: 'pending',
  lastError: '',
  events: []
};
let finnhubCache = { updatedAt: 0, items: [] };
const priceCacheMap = new Map();
const scanCacheMap = new Map();
const adxCacheMap = new Map();
const notifiedNewsIds = new Set();
const sentBriefDates = new Set();
const sentRecapDates = new Set();
const watchdogNotified = new Set();
const recentSignalMap = new Map();
const seenBreakingIds = new Set();
let breakingSeeded = false;
let lastBreakingAlertMs = 0;
let isCronCycleRunning = false;

const mtfMemory = {};        // { XAUUSD: { '4H': {...}, '1H': {...}, '15M': {...} } }
const signalHistory = [];    // ប្រវត្តិសញ្ញា & Update ៤០ ចុងក្រោយ (មើលតាម /logs)
const activeAutoTrades = []; // តាមដាន Order ពី Auto-Scan ដើម្បីប្រាប់ពេលប៉ះ TP1 / Trailing / TP2 / SL
let tdDailyCalls = { dateKey: '', count: 0 };

let dailyCircuit = {
  dateKey: '',
  slCount: 0,
  tpCount: 0,
  estPnlUsd: 0,
  estPnlR: 0,
  closedTrades: 0,
  tripped: false,
  manualPaused: false
};

let dailyNewsBias = {
  bias: 'NEUTRAL',      // BULLISH | BEARISH | VOLATILE | NEUTRAL
  label: '⚪ អព្យាក្រឹត (រង់ចាំទិន្នន័យ News)',
  summary: 'មិនទាន់មានព័ត៌មានធំអង្រួនមាសនៅឡើយទេ',
  updatedAt: 0,
  updatedKh: '--:--',
  model: ''
};

let autoScanState = {
  lastRunMs: 0,
  lastRunKh: '--:--',
  lastSignalMs: 0,
  lastSignalDir: '',
  lastSummary: 'រង់ចាំវដ្តស្កេនដំបូង...',
  lastScore: 0,
  lastDir: 'WAIT',
  lastAdx: null,
  lastPrice: null,
  nightSniperEnabled: false
};

// V4.7-AUTO States: ADR Exhaustion, Session Liquidity Map, USD Lie Detector, Voice Journal & Anti-Revenge Lock
let adrCache = {
  updatedAt: 0,
  dateKey: '',
  adr14: 45.0,
  pdh: null,
  pdl: null,
  todayOpen: null,
  todayHigh: null,
  todayLow: null,
  todayClose: null
};
let lieDetectorCache = {
  updatedAt: 0,
  status: 'NEUTRAL',
  label: '⚪ មិនទាន់ផ្ទៀង USD',
  goldChgPct: 0,
  usdChgPct: 0,
  detail: ''
};
let lastLiquidityMap = null;
const sentAdrAlertDates = new Set();
const sentSessionMapKeys = new Set();
let revengeLock = {
  untilMs: 0,
  reason: '',
  notifiedUnlock: true
};

// Cloud Backup (GitHub Gist Only) + Boot Race-Condition Lock
let cloudBackupState = {
  provider: 'none',
  lastSyncKh: '--:--',
  lastRestoreKh: '--:--',
  lastError: '',
  restoredCount: 0
};
let cloudReadyPromise = null;
let cloudRestoreCompleted = false;
let cloudRestoreSucceeded = false;
let cloudSaveTimer = null;
const sentSweepKeys = new Set();
let lastSweepAlertMs = 0;
let lastFlashAlertMs = 0;
const sentPostNewsVerdictIds = new Set();
const sentWeeklyReportKeys = new Set();

// V5.3.0-PRO States: Cent-First Dynamic Lot Config (Default $5 Fixed Risk) & Weekend Guard Tracking
let accountConfig = {
  balance: getDefaultBalance(),
  riskPct: getDefaultRiskPct(),
  riskUsd: getDefaultRiskUsd(),
  riskMode: 'FIXED_USD', // 'FIXED_USD' (Default $5/ត្រេត) | 'PERCENT'
  updatedKh: '--:--'
};
const sentFridayCloseDates = new Set();
const sentSundayRoadmapDates = new Set();

// V5.0.0-PRO States: Pending Pullback Zones & Breakout Regime Tracking
const pendingPullbacks = [];
const sentBreakoutKeys = new Set();
let marketRegimeState = {
  wasSideways: false,
  sidewaysSinceMs: 0,
  lastBreakoutAlertMs: 0
};

// ================= ENV & HELPERS =================
function getGeminiKey() { return (process.env.GEMINI_API_KEY || process.env.Gemini || '').trim(); }
function getPreferredGeminiModel() { return (process.env.GEMINI_MODEL || '').trim(); }
function getFinnhubKey() { return (process.env.FINNHUB_API_KEY || process.env.Finnhub || '').trim(); }
function getTwelveDataKey() { return (process.env.TWELVEDATA_API_KEY || process.env.TwelveData || '').trim(); }
function getTgToken() { return (process.env.TG_BOT_TOKEN || '').trim(); }
function getTgChat() { return (process.env.TG_CHAT_ID || '').trim(); }
function getAdminKey() { return (process.env.ADMIN_KEY || '').trim(); }
function getTvWebhookKey() { return (process.env.TV_WEBHOOK_KEY || process.env.ADMIN_KEY || '').trim(); }
function getGithubToken() { return (process.env.GITHUB_TOKEN || '').trim(); }
function getGithubGistId() { return (process.env.GITHUB_GIST_ID || '').trim(); }
function getPublicBaseUrl() {
  return String(process.env.RENDER_EXTERNAL_URL || 'https://thong-1.onrender.com').trim().replace(/\/+$/, '');
}
function getDefaultBalance() {
  const v = Number(process.env.ACCOUNT_BALANCE);
  return Number.isFinite(v) && v > 0 ? v : 120;
}
function getDefaultRiskPct() {
  const v = Number(process.env.RISK_PERCENT);
  return Number.isFinite(v) && v > 0 && v <= 20 ? v : 4;
}
function getDefaultRiskUsd() {
  const v = Number(process.env.RISK_USD);
  return Number.isFinite(v) && v > 0 ? v : 5;
}
function getTradeRiskUsd(isHalfLot = false, cfg = accountConfig) {
  const mult = isHalfLot ? 0.5 : 1;
  const bal = Number(cfg?.balance) > 0 ? Number(cfg.balance) : getDefaultBalance();
  const baseRisk = (cfg && cfg.riskMode === 'PERCENT')
    ? bal * ((Number(cfg.riskPct) > 0 ? Number(cfg.riskPct) : getDefaultRiskPct()) / 100)
    : (Number(cfg?.riskUsd) > 0 ? Number(cfg.riskUsd) : getDefaultRiskUsd());
  return +(baseRisk * mult).toFixed(2);
}
function formatRiskConfigBadge(cfg = accountConfig) {
  const riskAmt = getTradeRiskUsd(false, cfg);
  if (cfg && cfg.riskMode === 'PERCENT') {
    return `${cfg.riskPct}% ($${riskAmt}/ដៃ)`;
  }
  return `$${riskAmt}/ដៃ (Fixed)`;
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

// លាងសម្អាតសញ្ញា $, %, ក្បៀស និងដកឃ្លាចេញពីតួលេខដែលបងវាយលើ Telegram
function cleanNum(val) {
  const s = String(val ?? '').replace(/[$,%\s,]/g, '').trim();
  if (!s) return NaN;
  return Number(s);
}

function checkAdminAuth(req, res) {
  const secret = getAdminKey();
  if (!secret) return true;
  const provided = String(req.query.key || req.headers['x-admin-key'] || '').trim();
  if (provided === secret) return true;
  res.status(403).json({ ok: false, error: 'Forbidden: Invalid ADMIN_KEY' });
  return false;
}

// ការពារ /tv-webhook តាម URL Query (?key=...) ព្រោះ TradingView មិនគាំទ្រ Custom Header
function checkTvWebhookAuth(req, res) {
  const secret = getTvWebhookKey();
  if (!secret) return true;
  const provided = String(req.query.key || req.query.secret || '').trim();
  if (provided === secret) return true;
  res.status(403).json({ ok: false, error: 'Forbidden: Invalid Webhook ?key=' });
  return false;
}

function getKhParts(dateObj = new Date()) {
  const kh = new Date(dateObj.getTime() + 7 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  const year = kh.getUTCFullYear();
  const month = pad(kh.getUTCMonth() + 1);
  const day = pad(kh.getUTCDate());
  const hour = kh.getUTCHours();
  const min = kh.getUTCMinutes();
  const sec = kh.getUTCSeconds();
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    dateKey: `${year}-${month}-${day}`,
    shortDate: `${day} ${monthsShort[kh.getUTCMonth()]}`,
    dayOfWeek: kh.getUTCDay(), // 0=Sun, 1=Mon ... 6=Sat
    hour,
    min,
    timeStr: `${pad(hour)}:${pad(min)}:${pad(sec)} (KH)`,
    shortTime: `${pad(hour)}:${pad(min)}`,
    logTime: `${day}/${month} ${pad(hour)}:${pad(min)}`
  };
}

function getDailyCircuit() {
  const today = getKhParts().dateKey;
  if (dailyCircuit.dateKey !== today) {
    dailyCircuit = {
      dateKey: today,
      slCount: 0,
      tpCount: 0,
      estPnlUsd: 0,
      estPnlR: 0,
      closedTrades: 0,
      tripped: false,
      manualPaused: dailyCircuit.manualPaused
    };
  }
  if (!Number.isFinite(dailyCircuit.estPnlUsd)) dailyCircuit.estPnlUsd = 0;
  if (!Number.isFinite(dailyCircuit.estPnlR)) dailyCircuit.estPnlR = 0;
  if (!Number.isFinite(dailyCircuit.closedTrades)) dailyCircuit.closedTrades = 0;
  return dailyCircuit;
}

function formatPnlBadge(usd, rVal = null) {
  const u = Number(usd) || 0;
  const uTxt = `${u >= 0 ? '+' : '-'}$${Math.abs(u).toFixed(2)}`;
  if (rVal === null || rVal === undefined || !Number.isFinite(Number(rVal))) return uTxt;
  const r = Number(rVal);
  const rTxt = `${r >= 0 ? '+' : '-'}${Math.abs(r).toFixed(2)}R`;
  return `${uTxt} (${rTxt})`;
}

function addAutoTradePnl(circuit, deltaUsd, deltaR, isFinalClose = false) {
  if (!ENABLE_AUTO_PNL || !circuit) return;
  circuit.estPnlUsd = +((Number(circuit.estPnlUsd) || 0) + (Number(deltaUsd) || 0)).toFixed(2);
  circuit.estPnlR = +((Number(circuit.estPnlR) || 0) + (Number(deltaR) || 0)).toFixed(2);
  if (isFinalClose) circuit.closedTrades = (Number(circuit.closedTrades) || 0) + 1;
}

function isGoldMarketOpen(kh = getKhParts()) {
  if (kh.dayOfWeek === 6 && kh.hour >= 5) return false;
  if (kh.dayOfWeek === 0) return false;
  if (kh.dayOfWeek === 1 && kh.hour < 6) return false;
  return true;
}

function isGoldenTradingHour(khHour) {
  return khHour >= 14 && khHour <= 23;
}

function canonicalSymbol(raw) {
  const cleaned = String(raw || 'XAUUSD')
    .toUpperCase()
    .replace(/^.*:/, '')
    .replace(/[^A-Z0-9]/g, '')
    .replace(/(MICRO|PRO|RAW|ECN|STD|MINI|CENT|M|C)$/i, (m, g1, off, str) => {
      return /^(XAUUSD|GOLD|BTCUSD|BTCUSDT|ETHUSD|ETHUSDT|SOLUSD|EURUSD|GBPUSD|USDJPY)/.test(str) ? '' : m;
    });

  if (/^(GOLD|XAUUSD|XAUUSDT|XAU)$/i.test(cleaned)) return 'XAUUSD';
  if (/^(BTCUSD|BTCUSDT|XBTUSD)$/i.test(cleaned)) return 'BTCUSD';
  if (/^(ETHUSD|ETHUSDT)$/i.test(cleaned)) return 'ETHUSD';
  if (/^(SOLUSD|SOLUSDT)$/i.test(cleaned)) return 'SOLUSD';
  return cleaned.replace(/USDT$/, 'USD') || 'XAUUSD';
}

function smartTrimKhmer(text, maxLen = 580) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastPeriod = Math.max(slice.lastIndexOf('។'), slice.lastIndexOf('.'), slice.lastIndexOf('!'));
  if (lastPeriod >= Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLen * 0.6)) {
    return slice.slice(0, lastSpace).trim() + '...';
  }
  return slice.trim() + '...';
}

// លាងសម្អាតពាក្យថៃដែលម៉ូដែល Lite ងាយលាយចូលភាសាខ្មែរ (Cross-Lingual Leakage Fix)
function sanitizeKhmerOutput(text) {
  let out = String(text || '');
  const map = [
    [/กรอบราคา/g, 'ប្រអប់តម្លៃ'],
    [/กรอบ/g, 'ប្រអប់'],
    [/บริเวณ/g, 'តំបន់'],
    [/พื้นที่/g, 'តំបន់'],
    [/โซน/g, 'តំបន់'],
    [/แนวรับ/g, 'តំបន់ទ្រ (Support)'],
    [/แนวต้าน/g, 'តំបន់ទប់ (Resistance)'],
    [/แนวโน้ม/g, 'និន្នាការ'],
    [/จุดสูงสุด/g, 'ចំណុចកំពូល'],
    [/จุดต่ำสุด/g, 'ចំណុចបាត'],
    [/จุดเข้า/g, 'ចំណុចចូល'],
    [/ตัดขาดทุน/g, 'កាត់ខាត (SL)'],
    [/ทำกำไร/g, 'យកចំណេញ (TP)'],
    [/เป้าหมาย/g, 'គោលដៅ'],
    [/แข็งแกร่ง/g, 'ខ្លាំង'],
    [/อ่อนตัว/g, 'ចុះខ្សោយ'],
    [/ผันผวน/g, 'ប្រែប្រួលខ្លាំង'],
    [/ข่าว/g, 'ព័ត៌មាន'],
    [/ราคา/g, 'តម្លៃ'],
    [/ตลาด/g, 'ទីផ្សារ'],
    [/สัญญาณ/g, 'សញ្ញា'],
    [/กำไร/g, 'ចំណេញ'],
    [/ขาดทุน/g, 'ខាត'],
    [/เทรนด์/g, 'និន្នាការ'],
    [/กลับตัว/g, 'បកក្បាល'],
    [/ชัดเจน/g, 'ច្បាស់លាស់'],
    [/ระวัง/g, 'ប្រយ័ត្ន'],
    [/รอ/g, 'រង់ចាំ']
  ];
  for (const [rx, rep] of map) out = out.replace(rx, rep);
  return out;
}

function recordSignalHistory(entry) {
  const kh = getKhParts();
  const item = {
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timeMs: Date.now(),
    time: kh.logTime,
    source: entry.source || 'Render',
    symbol: canonicalSymbol(entry.symbol || 'XAUUSD'),
    tf: entry.tf || '1H',
    event: entry.event || 'XAUUSD Signal',
    grade: entry.grade || 'B',
    prob: entry.prob || entry.signal || '--',
    price: entry.price ? String(entry.price) : '--',
    pnlUsd: Number.isFinite(Number(entry.pnlUsd)) ? +Number(entry.pnlUsd).toFixed(2) : null,
    pnlR: Number.isFinite(Number(entry.pnlR)) ? +Number(entry.pnlR).toFixed(2) : null,
    summary: smartTrimKhmer(entry.summary || '', 220)
  };
  signalHistory.unshift(item);
  if (signalHistory.length > MAX_SIGNAL_HISTORY) signalHistory.pop();
  scheduleCloudSave('signalHistory');
  return item;
}

function extractGradeFromAi(aiText, fallback = 'B') {
  const m = String(aiText || '').match(/Grade\s*[:*]*\s*(A\+|A|B\+|B|SKIP)/i);
  return m ? m[1].toUpperCase() : fallback;
}

// គណនា Safe Lot ស្វ័យប្រវត្តិ (ផ្តោតលើគណនី Cent XAUUSDc ជាគោល — Default Fixed Risk $5/ត្រេត)
function computeSafeLotInfo({
  entry,
  sl,
  aiText = '',
  isHalfLot = false,
  preferAiLevels = false,
  balance = accountConfig.balance,
  riskPct = accountConfig.riskPct,
  riskUsd = accountConfig.riskUsd,
  riskMode = accountConfig.riskMode
}) {
  let entNum = Number(String(entry || '').replace(/[^0-9.]/g, ''));
  let slNum = Number(String(sl || '').replace(/[^0-9.]/g, ''));

  if (aiText) {
    const aiStr = String(aiText);
    const aiSlMatch = aiStr.match(/(?:Safe\s*SL|SL)[^\d$]{0,40}\$?(\d{3,5}(?:\.\d+)?)/i);
    const aiEntMatch = aiStr.match(/(?:Pullback\s*(?:\/|\s)?\s*Entry|Pullback|Entry)[^\d$]{0,45}\$?(\d{3,5}(?:\.\d+)?)/i);
    const parsedAiSl = aiSlMatch ? Number(aiSlMatch[1]) : NaN;
    const parsedAiEnt = aiEntMatch ? Number(aiEntMatch[1]) : NaN;

    if (preferAiLevels && Number.isFinite(parsedAiEnt) && Number.isFinite(parsedAiSl)) {
      const nearRef = !entNum || Math.abs(parsedAiEnt - entNum) <= 80;
      const dist = Math.abs(parsedAiEnt - parsedAiSl);
      if (nearRef && dist >= 1.5 && dist <= 80) {
        entNum = parsedAiEnt;
        slNum = parsedAiSl;
      }
    } else if ((!slNum || isNaN(slNum)) && Number.isFinite(parsedAiSl)) {
      slNum = parsedAiSl;
    }
  }

  if (!entNum || !slNum || isNaN(entNum) || isNaN(slNum)) return null;
  const slDist = Math.abs(entNum - slNum);
  if (slDist < 1.5 || slDist > 80) return null;

  const mult = isHalfLot ? 0.5 : 1;
  const effectiveMode = riskMode === 'PERCENT' ? 'PERCENT' : 'FIXED_USD';
  const baseRisk = effectiveMode === 'PERCENT'
    ? (balance * (riskPct / 100))
    : (Number(riskUsd) > 0 ? Number(riskUsd) : getDefaultRiskUsd());
  const riskAmt = +(baseRisk * mult).toFixed(2);
  const effRiskPct = balance > 0 ? +((riskAmt / balance) * 100).toFixed(1) : riskPct;

  // គណនី Cent (XAUUSDc): Cent Lot = Risk_USD / SL_Distance_USD
  const centLot = Math.max(0.01, Math.floor((riskAmt / slDist) * 100) / 100);
  const centActualRisk = +(centLot * slDist).toFixed(2);

  // គណនី Standard (XAUUSD): 0.01 Std Lot ខាតស្មើ SL_Distance_USD (ព្រោះ 0.01 lot = $1/$1)
  const stdLot = Math.max(0.01, Math.floor((riskAmt / (slDist * 100)) * 100) / 100);
  const stdMinLossUsd = +(0.01 * slDist * 100).toFixed(2);
  const stdOverRisk = stdMinLossUsd > riskAmt + 0.01;
  const stdOverRiskPct = balance > 0 ? +((stdMinLossUsd / balance) * 100).toFixed(1) : 0;

  return {
    balance: +Number(balance).toFixed(2),
    riskMode: effectiveMode,
    riskPct: effRiskPct,
    isHalfLot,
    slDist: +slDist.toFixed(2),
    riskAmt,
    centLot: centLot.toFixed(2),
    centActualRisk,
    stdLot: stdLot.toFixed(2),
    stdMinLossUsd,
    stdOverRisk,
    stdOverRiskPct
  };
}

function formatSafeLotLine(lotInfo) {
  if (!lotInfo) return '';
  const riskTag = lotInfo.riskMode === 'PERCENT'
    ? `${lotInfo.riskPct}% ($${lotInfo.riskAmt})`
    : `$${lotInfo.riskAmt}${lotInfo.isHalfLot ? ' ÷2' : ''}`;
  let out = `\n⚖️ <b>Safe Lot ($${lotInfo.balance} | Risk ${riskTag}):</b> SL <code>$${lotInfo.slDist}</code> → 🔵 <b>Cent (XAUUSDc):</b> <code>${lotInfo.centLot}</code> | Std: <code>${lotInfo.stdLot}</code>`;
  if (lotInfo.stdOverRisk) {
    out += `\n⚠️ <i>ប្រយ័ត្ន Std 0.01 lot ខាត <code>$${lotInfo.stdMinLossUsd}</code> (${lotInfo.stdOverRiskPct}% ដើមទុន) លើសហានិភ័យ <code>$${lotInfo.riskAmt}</code> → ប្រើគណនី Cent <code>${lotInfo.centLot} lot</code>!</i>`;
  }
  return out;
}

function trackTdCalls(n = 1) {
  const today = getKhParts().dateKey;
  if (tdDailyCalls.dateKey !== today) tdDailyCalls = { dateKey: today, count: 0 };
  tdDailyCalls.count += n;
  return tdDailyCalls.count;
}

function getTdCallsCount() {
  const today = getKhParts().dateKey;
  if (tdDailyCalls.dateKey !== today) tdDailyCalls = { dateKey: today, count: 0 };
  return tdDailyCalls.count;
}

function getSessionInfo(khHour) {
  if (khHour >= 19 && khHour <= 23) return { name: 'London–NY / NY Session', icon: '🔥', note: 'វគ្គមាសដើរខ្លាំងបំផុត', active: true };
  if (khHour >= 14 && khHour <= 18) return { name: 'London Session', icon: '🇬🇧', note: 'វគ្គមាសដើរល្អ', active: true };
  if (khHour >= 6 && khHour <= 13) return { name: 'Asian Session', icon: '🌏', note: 'Volume តិច ប្រយ័ត្ន Sideways', active: false };
  return { name: 'Late NY / Off-Hours', icon: '🌙', note: 'Volume ថយចុះ / Spread ធំ', active: false };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTgHtml(str) {
  return escapeHtml(str)
    .replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>')
    .replace(/^\s*\*\s+/gm, '• ');
}

// បំបែកសារ Telegram អូតូបើលើស 4000 តួអក្សរ ដោយរក្សា HTML Tags (b, i, code, pre) កុំឱ្យខូច
function splitTelegramMessage(text, maxLen = TELEGRAM_MAX_MESSAGE_LEN) {
  const full = String(text || '');
  if (full.length <= maxLen) return [full];

  const rawChunks = [];
  let remaining = full;
  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf('\n', maxLen);
    if (splitIdx < Math.floor(maxLen * 0.45)) {
      splitIdx = remaining.lastIndexOf(' ', maxLen);
    }
    if (splitIdx < Math.floor(maxLen * 0.35)) {
      splitIdx = maxLen;
    }
    rawChunks.push(remaining.slice(0, splitIdx).trimEnd());
    remaining = remaining.slice(splitIdx).replace(/^\n+/, '');
  }
  if (remaining.length) rawChunks.push(remaining);

  // ជួសជុល HTML tags ដែលបើកឆ្លងកាត់ពី chunk មួយទៅ chunk មួយទៀត
  const balanced = [];
  let openStack = [];
  const tagRe = /<(\/?)(b|i|code|pre|u|s)>/gi;
  for (let i = 0; i < rawChunks.length; i++) {
    let chunk = (openStack.length ? openStack.map((t) => `<${t}>`).join('') : '') + rawChunks[i];
    const stack = [...openStack];
    let m;
    tagRe.lastIndex = 0;
    while ((m = tagRe.exec(rawChunks[i])) !== null) {
      const isClose = m[1] === '/';
      const tag = m[2].toLowerCase();
      if (!isClose) {
        stack.push(tag);
      } else {
        const lastIdx = stack.lastIndexOf(tag);
        if (lastIdx !== -1) stack.splice(lastIdx, 1);
      }
    }
    if (stack.length) {
      chunk += stack.slice().reverse().map((t) => `</${t}>`).join('');
    }
    balanced.push(chunk);
    openStack = stack;
  }
  return balanced;
}

function parseJsonBody(body) {
  if (body && typeof body === 'object') return body;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try { return JSON.parse(trimmed); } catch {}
    }
  }
  return {};
}

async function fetchTextWithTimeout(url, options = {}, timeoutMs = 7500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return text;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error(`Timeout (${Math.round(timeoutMs / 1000)}s)`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 7500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error(`Timeout (${Math.round(timeoutMs / 1000)}s)`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendTelegramSingleChunk(tgToken, tgChat, chunkText, parseMode = 'HTML') {
  try {
    const payload = { chat_id: tgChat, text: chunkText, disable_web_page_preview: true };
    if (parseMode) payload.parse_mode = parseMode;
    const tgRes = await fetchJsonWithTimeout(
      `https://api.telegram.org/bot${tgToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      },
      8000
    );
    if (!tgRes || !tgRes.ok) console.error('Telegram Error:', tgRes);
    return tgRes || { ok: false, error: 'Empty Telegram response' };
  } catch (err) {
    console.error('Telegram Send Failed:', err.message);
    if (parseMode === 'HTML' && /400|parse|entities|tag|too long/i.test(String(err.message || ''))) {
      try {
        const plainText = String(chunkText || '')
          .replace(/<[^>]+>/g, '')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .slice(0, 4050);
        const fallbackRes = await fetchJsonWithTimeout(
          `https://api.telegram.org/bot${tgToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: tgChat, text: plainText, disable_web_page_preview: true })
          },
          8000
        );
        return fallbackRes || { ok: false, error: 'Empty Telegram fallback response' };
      } catch (fbErr) {
        console.error('Telegram Plain Fallback Failed:', fbErr.message);
      }
    }
    return { ok: false, error: err.message };
  }
}

async function sendTelegram(text, parseMode = 'HTML') {
  const tgToken = getTgToken();
  const tgChat = getTgChat();
  if (!tgToken || !tgChat) return { ok: false, error: 'Missing TG_BOT_TOKEN or TG_CHAT_ID on Render' };
  const chunks = splitTelegramMessage(String(text || ''), TELEGRAM_MAX_MESSAGE_LEN);
  let lastRes = { ok: false, error: 'Empty message' };
  for (let i = 0; i < chunks.length; i++) {
    lastRes = await sendTelegramSingleChunk(tgToken, tgChat, chunks[i], parseMode);
    if (i < chunks.length - 1) await sleep(250);
  }
  return lastRes;
}

// ចុះបញ្ជី Telegram Webhook ស្វ័យប្រវត្តិ ដើម្បីឱ្យបងវាយពាក្យបញ្ជាក្នុងឆាត Telegram បាន ២ ផ្លូវ
async function registerTelegramWebhook() {
  const tgToken = getTgToken();
  if (!tgToken) return { ok: false, error: 'Missing TG_BOT_TOKEN' };
  const hookUrl = `${getPublicBaseUrl()}/tg-webhook`;
  try {
    const res = await fetchJsonWithTimeout(
      `https://api.telegram.org/bot${tgToken}/setWebhook`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: hookUrl,
          allowed_updates: ['message'],
          drop_pending_updates: false
        })
      },
      8000
    );
    tgWebhookReady = !!(res && res.ok);

    // ចុះបញ្ជីប៊ូតុង Menu ពាក្យបញ្ជា ១ ចុចក្នុង Telegram (setMyCommands)
    try {
      await fetchJsonWithTimeout(
        `https://api.telegram.org/bot${tgToken}/setMyCommands`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commands: [
              { command: 'market', description: '🧠 វិភាគផ្សារ Anti-FOMO (មូលហេតុឡើង/ចុះ + តំបន់ BUY/SELL)' },
              { command: 'scan', description: '🔍 ស្កេនមាស M15/H1 + Pullback + AI ភ្លាមៗ' },
              { command: 'status', description: '📊 តម្លៃមាស, ADR, ADX, USD, P&L & MTF' },
              { command: 'check', description: '🚦 ភ្លើងស្តុបឆែក 5 វិនាទី (/check SELL 3660 3673)' },
              { command: 'map', description: '🗺️ ផែនទីបោស SL (Asian/PDH) + ADR + USD' },
              { command: 'pullbacks', description: '🎯 មើលតំបន់ Pullback ដែល Bot កំពុងតាមដានអូតូ' },
              { command: 'news', description: '📅 ប្រតិទិន USD & ព័ត៌មានបន្ទាន់' },
              { command: 'balance', description: '💰 កំណត់ដើមទុន & Risk ថេរ $ (ឧ. /balance 120 5)' },
              { command: 'risk', description: '💵 កំណត់ហានិភ័យ $ ឬ % (ឧ. /risk 5 ឬ /risk 2%)' },
              { command: 'lot', description: '🧮 គណនា Cent Safe Lot (ឧ. /lot 10 ឬ /lot 120 10)' },
              { command: 'logs', description: '📋 មើលប្រវត្តិសញ្ញា & Update ១០ ចុងក្រោយ' },
              { command: 'loss', description: '🧊 រាប់ SL ចូល Circuit Breaker + បង្កក 45 នាទី' },
              { command: 'roadmap', description: '🗺️ ផែនទី News ប្រចាំសប្តាហ៍ថ្មី' },
              { command: 'weekly', description: '📊 របាយការណ៍គ្រូបង្វឹក AI ប្រចាំសប្តាហ៍' },
              { command: 'nighton', description: '🌙 បើក Night Sniper (00:00-03:59 • A/A+)' },
              { command: 'nightoff', description: '😴 បិទ Night Sniper ម៉ោងយប់ជ្រៅ' },
              { command: 'backup', description: '☁️ ឆែក & រក្សាទុកទិន្នន័យលើ GitHub Gist' },
              { command: 'pause', description: '⏸️ ផ្អាក Auto-Scan បណ្តោះអាសន្ន' },
              { command: 'resume', description: '▶️ បើក Auto-Scan & ដោះសោវិញ' },
              { command: 'help', description: '🤖 មើលបញ្ជីពាក្យបញ្ជាទាំងអស់' }
            ]
          })
        },
        6000
      );
    } catch {}

    return { ok: tgWebhookReady, url: hookUrl, result: res };
  } catch (err) {
    console.error('Telegram setWebhook Warning:', err.message);
    return { ok: false, url: hookUrl, error: err.message };
  }
}

// ទាញឯកសាររូបភាពពី Telegram ទៅជា Base64 សម្រាប់ Gemini Vision (Chart Sniper)
async function downloadTelegramFileBase64(fileId, fallbackMime = 'image/jpeg') {
  const tgToken = getTgToken();
  if (!tgToken || !fileId) return { ok: false, error: 'Missing token or file_id' };
  try {
    const info = await fetchJsonWithTimeout(
      `https://api.telegram.org/bot${tgToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
      {},
      8000
    );
    const filePath = info?.result?.file_path;
    const fileSize = info?.result?.file_size || 0;
    if (!filePath) return { ok: false, error: 'Telegram getFile មិនមាន file_path' };
    if (fileSize > 8 * 1024 * 1024) return { ok: false, error: 'រូបភាពធំពេក (> 8MB)' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(`https://api.telegram.org/file/bot${tgToken}/${filePath}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arrBuf = await res.arrayBuffer();
      const lower = filePath.toLowerCase();
      const mimeType = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
          ? 'image/webp'
          : (fallbackMime || 'image/jpeg');
      return { ok: true, data: Buffer.from(arrBuf).toString('base64'), mimeType };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ================= 1. USD CALENDAR (MULTI-SOURCE FALLBACK + 429 BACKOFF + GROUPED ALERTS) =================
function decodeXmlText(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseFfXmlDateToMs(dateStr, timeStr) {
  const dm = String(dateStr || '').match(/(\d{2})-(\d{2})-(\d{4})/);
  if (!dm) return NaN;
  const month = Number(dm[1]), day = Number(dm[2]), year = Number(dm[3]);
  let hour = 13, min = 30;
  const tm = String(timeStr || '').match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (tm) {
    hour = Number(tm[1]);
    min = Number(tm[2]);
    const ap = (tm[3] || '').toLowerCase();
    if (ap === 'pm' && hour < 12) hour += 12;
    if (ap === 'am' && hour === 12) hour = 0;
  }
  return Date.UTC(year, month - 1, day, hour, min, 0);
}

function normalizeCalendarEvents(rawList, prefix = 'ff') {
  return rawList
    .filter((ev) => ev && ev.title && !isNaN(ev.timeMs))
    .map((ev) => {
      const kh = getKhParts(new Date(ev.timeMs));
      const isHigh = /high|3/i.test(String(ev.impact || ''));
      const isInverse = /unemployment|jobless|claims/i.test(ev.title || '');
      return {
        id: `${prefix}_${ev.title}_${ev.timeMs}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
        title: ev.title,
        impact: isHigh ? 'High' : 'Medium',
        dateIso: new Date(ev.timeMs).toISOString(),
        timeMs: ev.timeMs,
        khTime: kh.shortTime,
        khDate: kh.shortDate,
        khDateKey: kh.dateKey,
        rule: isInverse ? 'inverse' : 'normal',
        forecast: ev.forecast || '',
        previous: ev.previous || '',
        actual: ev.actual || ''
      };
    })
    .sort((a, b) => a.timeMs - b.timeMs);
}

async function fetchCalendarFromFFJson() {
  const data = await fetchJsonWithTimeout(
    'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
        'Accept': 'application/json'
      }
    },
    6500
  );
  if (!Array.isArray(data)) throw new Error('FF JSON invalid');
  const filtered = data
    .filter((ev) => ev.country === 'USD' && /high|medium/i.test(ev.impact || ''))
    .map((ev) => ({
      title: ev.title,
      impact: ev.impact,
      timeMs: new Date(ev.date).getTime(),
      forecast: ev.forecast || '',
      previous: ev.previous || '',
      actual: ev.actual || ''
    }));
  return normalizeCalendarEvents(filtered, 'ffj');
}

async function fetchCalendarFromFFXml() {
  const xml = await fetchTextWithTimeout(
    'https://nfs.faireconomy.media/ff_calendar_thisweek.xml',
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
        'Accept': 'application/xml, text/xml, */*'
      }
    },
    6500
  );
  const events = [];
  const blocks = xml.match(/<event>[\s\S]*?<\/event>/gi) || [];
  const getTag = (blk, tag) => {
    const m = blk.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return m ? decodeXmlText(m[1]) : '';
  };
  for (const blk of blocks) {
    const country = getTag(blk, 'country');
    const impact = getTag(blk, 'impact');
    if (country !== 'USD' || !/high|medium/i.test(impact)) continue;
    const title = getTag(blk, 'title');
    const dateStr = getTag(blk, 'date');
    const timeStr = getTag(blk, 'time');
    const timeMs = parseFfXmlDateToMs(dateStr, timeStr);
    if (!isNaN(timeMs)) {
      events.push({
        title,
        impact,
        timeMs,
        forecast: getTag(blk, 'forecast'),
        previous: getTag(blk, 'previous'),
        actual: ''
      });
    }
  }
  if (!events.length) throw new Error('FF XML empty');
  return normalizeCalendarEvents(events, 'ffx');
}

async function fetchCalendarFromFinnhub() {
  const fhKey = getFinnhubKey();
  if (!fhKey) throw new Error('No Finnhub key');
  const now = new Date();
  const from = new Date(now.getTime() - 24 * 3600000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 24 * 3600000).toISOString().slice(0, 10);
  const data = await fetchJsonWithTimeout(
    `https://finnhub.io/api/v1/calendar/economic?from=${from}&to=${to}&token=${encodeURIComponent(fhKey)}`,
    {},
    6500
  );
  const list = Array.isArray(data?.economicCalendar) ? data.economicCalendar : [];
  const filtered = list
    .filter((ev) => /US/i.test(ev.country || '') && /high|medium/i.test(ev.impact || ''))
    .map((ev) => ({
      title: ev.event,
      impact: ev.impact,
      timeMs: new Date(String(ev.time || '').replace(' ', 'T') + 'Z').getTime(),
      forecast: ev.estimate !== null && ev.estimate !== undefined ? String(ev.estimate) : '',
      previous: ev.prev !== null && ev.prev !== undefined ? String(ev.prev) : '',
      actual: ev.actual !== null && ev.actual !== undefined ? String(ev.actual) : ''
    }));
  if (!filtered.length) throw new Error('Finnhub calendar empty');
  return normalizeCalendarEvents(filtered, 'fhc');
}

async function getUsdEconomicNews({ force = false, cacheOnly = false } = {}) {
  const now = Date.now();
  if (cacheOnly) return calendarCache.events;

  if (!force && calendarCache.events.length && now - calendarCache.updatedAt < CALENDAR_TTL_MS) {
    return calendarCache.events;
  }

  if (!force && calendarCache.lastAttemptAt && now - calendarCache.lastAttemptAt < CALENDAR_FAIL_BACKOFF_MS) {
    return calendarCache.events;
  }

  calendarCache.lastAttemptAt = now;
  const errors = [];

  const providers = [
    { name: 'ForexFactory-JSON', fn: fetchCalendarFromFFJson },
    { name: 'ForexFactory-XML', fn: fetchCalendarFromFFXml },
    { name: 'Finnhub-Calendar', fn: fetchCalendarFromFinnhub }
  ];

  for (const p of providers) {
    try {
      const events = await p.fn();
      if (Array.isArray(events) && events.length) {
        calendarCache = {
          updatedAt: now,
          lastAttemptAt: now,
          source: p.name,
          lastError: '',
          events
        };
        if (notifiedNewsIds.size > 150) notifiedNewsIds.clear();
        return events;
      }
    } catch (err) {
      errors.push(`${p.name}: ${err.message}`);
    }
  }

  calendarCache.lastError = errors.join(' | ');
  calendarCache.source = calendarCache.events.length ? `${calendarCache.source} (stale)` : 'rate-limited';
  console.error('Calendar All Providers Warning:', calendarCache.lastError);
  return calendarCache.events;
}

async function checkUsdNewsWindow({ cacheOnly = false } = {}) {
  const allEvents = await getUsdEconomicNews({ cacheOnly });
  const highEvents = allEvents.filter((e) => e.impact === 'High');
  const medEvents = allEvents.filter((e) => e.impact === 'Medium');
  const now = Date.now();

  let dangerEvent = null;
  let postNewsEvent = null;
  let prepEvent = null;
  let mediumSoonEvent = null;
  let nextEvent = null;

  for (const ev of highEvents) {
    const diffExact = (ev.timeMs - now) / 60000;
    const diffMin = Math.round(diffExact);
    if (diffExact >= -NEWS_BLOCK_AFTER_MIN && diffExact <= NEWS_BLOCK_BEFORE_MIN) {
      dangerEvent = { ...ev, diffMin };
      break;
    }
    if (!postNewsEvent && diffExact < -NEWS_BLOCK_AFTER_MIN && diffExact >= -POST_NEWS_WINDOW_MIN) {
      postNewsEvent = { ...ev, elapsedMin: Math.abs(diffMin) };
    }
    if (!prepEvent && diffExact > NEWS_BLOCK_BEFORE_MIN && diffExact <= 60) {
      prepEvent = { ...ev, diffMin };
    }
    if (!nextEvent && diffExact > 0) {
      nextEvent = { ...ev, diffMin };
    }
  }

  for (const ev of medEvents) {
    const diffExact = (ev.timeMs - now) / 60000;
    const diffMin = Math.round(diffExact);
    if (diffExact >= -10 && diffExact <= 45) {
      mediumSoonEvent = { ...ev, diffMin };
      break;
    }
  }

  if (!nextEvent) {
    for (const ev of allEvents) {
      const diffMin = Math.round((ev.timeMs - now) / 60000);
      if (diffMin > 0) {
        nextEvent = { ...ev, diffMin };
        break;
      }
    }
  }

  return {
    dangerEvent,
    postNewsEvent,
    prepEvent,
    mediumSoonEvent,
    nextEvent,
    totalWeekHigh: highEvents.length,
    totalWeekMedium: medEvents.length,
    calendarSource: calendarCache.source,
    calendarError: calendarCache.lastError
  };
}

// ================= 2. FINNHUB BREAKING NEWS RADAR + AI DAILY BIAS =================
const TIER1_GOLD_URGENT_RE = /\b(fed|fomc|powell|interest rate|rate cut|rate hike|cpi|ppi|pce|nfp|nonfarm|payroll|jobless claims|gdp|retail sales|ism|inflation|recession|tariff|sanction|shutdown|war|missile|airstrike|invasion|ceasefire|central bank|pboc|boj|ecb|treasury yield|bond yield|safe.?haven|oil\s+(surges|plunges|jumps|spikes)|strait of hormuz|middle east)\b|gold\s+(surges|plunges|jumps|drops|tumbles|hits|record|rallies|falls|slides|breaks|spikes)|dollar\s+(surges|plunges|dives|rallies|jumps|drops)|iran|israel|ukraine|russia/i;
const MACRO_GOLD_RE = /gold|xau|usd|dollar|fed|fomc|powell|cpi|ppi|inflation|rate|treasury|yield|war|missile|tariff|shutdown|geopolit|recession|gdp|jobless|unemployment|pmi|retail sales|central bank|oil/i;

async function fetchRawFinnhubPool(force = false) {
  const fhKey = getFinnhubKey();
  if (!fhKey) return [];

  const now = Date.now();
  if (!force && finnhubCache.items.length && now - finnhubCache.updatedAt < 8 * 60 * 1000) {
    return finnhubCache.items;
  }

  try {
    const [genRes, fxRes] = await Promise.allSettled([
      fetchJsonWithTimeout(`https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(fhKey)}`, {}, 6500),
      fetchJsonWithTimeout(`https://finnhub.io/api/v1/news?category=forex&token=${encodeURIComponent(fhKey)}`, {}, 6500)
    ]);

    const combined = [];
    if (genRes.status === 'fulfilled' && Array.isArray(genRes.value)) combined.push(...genRes.value.slice(0, 40));
    if (fxRes.status === 'fulfilled' && Array.isArray(fxRes.value)) combined.push(...fxRes.value.slice(0, 30));

    const seen = new Set();
    const deduped = [];
    for (const item of combined) {
      const key = String(item.headline || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    deduped.sort((a, b) => (b.datetime || 0) - (a.datetime || 0));

    if (deduped.length) {
      finnhubCache = { updatedAt: now, items: deduped.slice(0, 60) };
    }
  } catch (err) {
    console.error('Finnhub Pool Warning:', err.message);
  }
  return finnhubCache.items;
}

async function getFinnhubNewsItems(symbol = 'XAUUSD', limit = 10, force = false) {
  const pool = await fetchRawFinnhubPool(force);
  if (!pool.length) return [];

  const isCrypto = /BTC|ETH|SOL|ONDO|XRP|BNB|DOGE/i.test(symbol);
  const kw = isCrypto
    ? /bitcoin|btc|crypto|ethereum|eth|solana|fed|rate|cpi|sec|etf|usd|inflation/i
    : MACRO_GOLD_RE;

  const filtered = pool.filter((n) => kw.test(`${n.headline || ''} ${n.summary || ''}`));
  const list = (filtered.length ? filtered : pool).slice(0, limit);

  return list.map((n) => {
    const h = n.headline || '';
    const textAll = `${h} ${n.summary || ''}`;
    const isUrgent = TIER1_GOLD_URGENT_RE.test(h);
    const goldBull = /cut|dovish|escalat|missile|airstrike|attack|tariff|shutdown|gold surge|gold jump|record high|recession|weak|cool|drop.*yield|dollar.*drop|safe.?haven/i.test(textAll) && !/temper|ceasefire|truce|peace|cool.*war|ease|avert|avoid|reopen/i.test(textAll);
    const usdBull = /hike|hawkish|strong.*job|hot inflation|surge.*yield|dollar rall|dollar surg|gold drop|gold plunge|gold fall|ceasefire|truce|temper.*war|ease.*tension|avert.*shutdown|avoid.*shutdown|reopen/i.test(textAll);
    const tag = goldBull && !usdBull ? '🟢 មាសឡើង' : (usdBull && !goldBull ? '🔴 មាសចុះ/USDខ្លាំង' : '🟡 អព្យាក្រឹត');
    const dtMs = (n.datetime || Date.now() / 1000) * 1000;
    const kh = getKhParts(new Date(dtMs));
    return {
      id: String(n.id || h.slice(0, 40)),
      hm: kh.shortTime,
      datetimeMs: dtMs,
      headline: h,
      source: n.source || 'Finnhub',
      tag,
      isUrgent,
      url: n.url || '#'
    };
  });
}

async function getFinnhubHeadlines(symbol) {
  const items = await getFinnhubNewsItems(symbol, 5);
  return items.map((n) => `- [${n.hm} | ${n.tag}] ${n.headline}`);
}

function buildSmartHeadlineFallback(topList) {
  const joined = topList.map((n) => n.headline).join(' | ');
  const isDeescalate = /temper.*war|ceasefire|truce|peace|de-?escalat|ease.*tension|avert.*shutdown|avoid.*shutdown|reopen|deal reached/i.test(joined);
  const isEscalate = /missile|airstrike|attack|invad|strike|escalat|sanction|tariff|shutdown|recession/i.test(joined) && !isDeescalate;
  const isDovish = /rate cut|dovish|cool.*inflation|weak.*job|unemployment.*rise|yield.*drop|dollar.*drop/i.test(joined);
  const isHawkish = /rate hike|hawkish|hot.*inflation|strong.*job|payroll.*beat|yield.*surg|dollar.*surg/i.test(joined);

  if (isDeescalate || isHawkish) {
    const reason = isDeescalate
      ? 'សញ្ញាបន្ធូរបន្ថយភាពតានតឹងសង្គ្រាម/នយោបាយ កាត់បន្ថយតម្រូវការទិញមាសការពារហានិភ័យ។'
      : 'ទិន្នន័យ/សញ្ញាគាំទ្រប្រាក់ដុល្លារ USD និងទិន្នផលប័ណ្ណរដ្ឋាភិបាលឡើង ធ្វើឱ្យគាបតម្លៃមាសចុះ។';
    return {
      bias: 'BEARISH',
      text:
        `📊 **ផលប៉ះពាល់លើមាស:** 🔴 គាបមាសចុះ (Bearish / ប្រយ័ត្នទៀនដាំក្បាល)\n` +
        `💡 **មូលហេតុ:** ${reason}\n` +
        `🛡️ **ការណែនាំភ្លាមៗ:** ហាមដេញ BUY បាតភ្លាមៗ រង់ចាំមើលប្រតិកម្មត្រង់ EMA 200 និងពិនិត្យ SL ឱ្យច្បាស់។`
    };
  }

  if (isEscalate || isDovish) {
    const reason = isEscalate
      ? 'ភាពតានតឹងភូមិសាស្ត្រនយោបាយ/ហានិភ័យសេដ្ឋកិច្ចកើនឡើង ជំរុញលំហូរលុយចូលទិញមាស (Safe-Haven)។'
      : 'សញ្ញាបន្ថយការប្រាក់/ប្រាក់ដុល្លារចុះខ្សោយ គាំទ្រឱ្យតម្លៃមាសបន្តងើបឡើង។';
    return {
      bias: 'BULLISH',
      text:
        `📊 **ផលប៉ះពាល់លើមាស:** 🟢 ជំរុញមាសឡើង (Bullish)\n` +
        `💡 **មូលហេតុ:** ${reason}\n` +
        `🛡️ **ការណែនាំភ្លាមៗ:** ប្រយ័ត្នទៀនបោស SL ចុះក្រោមមុនស្ទុះឡើង រង់ចាំ Pullback ស្អាត និងកាត់ Lot តាមហានិភ័យ។`
    };
  }

  return {
    bias: 'VOLATILE',
    text:
      `📊 **ផលប៉ះពាល់លើមាស:** ⚠️ អង្រួនខ្លាំង (Indicator អាចដើរខុសបណ្តោះអាសន្ន)\n` +
      `💡 **មូលហេតុ:** មានព័ត៌មានម៉ាក្រូ/ភូមិសាស្ត្រនយោបាយបន្ទាន់ ធ្វើឱ្យទីផ្សារប្រែប្រួលលឿន។\n` +
      `🛡️ **ការណែនាំភ្លាមៗ:** រង់ចាំឱ្យទៀនស្ងប់ ១៥–៣០ នាទីសិន មុនសម្រេចចិត្តចូលដៃថ្មី។`
  };
}

async function refreshDailyNewsBias(force = false) {
  const now = Date.now();
  if (!force && dailyNewsBias.updatedAt && now - dailyNewsBias.updatedAt < NEWS_BIAS_REFRESH_MS) {
    return dailyNewsBias;
  }

  const [events, newsItems] = await Promise.all([
    getUsdEconomicNews({ force }),
    getFinnhubNewsItems('XAUUSD', 8, force)
  ]);

  const kh = getKhParts();
  const todayEvents = events.filter((e) => e.khDateKey === kh.dateKey);
  let calTxt = '';
  if (todayEvents.length) {
    calTxt = todayEvents.map((e) => `- [${e.impact}] ${e.khTime} KH: ${e.title} (Fc: ${e.forecast || '-'}, Prev: ${e.previous || '-'})`).join('\n');
  } else if (calendarCache.lastError && !events.length) {
    calTxt = 'ប្រតិទិនប្រចាំសប្តាហ៍កំពុងជាប់ Rate-Limit បណ្តោះអាសន្ន';
  } else {
    calTxt = 'ថ្ងៃនេះគ្មាន News ប្រអប់ក្រហម/ទឹកក្រូច USD ក្នុងប្រតិទិនទេ';
  }

  const newsTxt = newsItems.length
    ? newsItems.slice(0, 6).map((n) => `- [${n.hm}] ${n.headline}`).join('\n')
    : 'គ្មានចំណងជើងព័ត៌មានថ្មី';

  const prompt = `អ្នកជាអ្នកវិភាគម៉ាក្រូសេដ្ឋកិច្ចមាស XAUUSD។ សង្ខេបឥទ្ធិពល News ប្រចាំថ្ងៃលើតម្លៃមាស៖
1. ប្រតិទិន USD ថ្ងៃនេះ (${kh.dateKey}):
${calTxt}
2. ព័ត៌មានបន្ទាន់ Finnhub:
${newsTxt}

ឆ្លើយតាមទម្រង់ ២ បន្ទាត់នេះបេះបិទ (មិនបាច់បុព្វកថា និងសរសេរឱ្យចប់ប្រយោគស្អាត):
BIAS: [ជ្រើសតែ ១: BULLISH / BEARISH / VOLATILE / NEUTRAL]
SUMMARY: [សង្ខេបជាភាសាខ្មែរខ្លី ចប់សេចក្តី ត្រឹម ១-២ ប្រយោគ ប្រាប់ថា News ថ្ងៃនេះជំរុញមាសឡើង ឬចុះ និងគួរប្រយ័ត្នម៉ោងណា]`;

  const ai = await callGeminiAuto(prompt);
  if (ai.ok) {
    const bMatch = ai.text.match(/BIAS\s*:\s*(BULLISH|BEARISH|VOLATILE|NEUTRAL)/i);
    const sMatch = ai.text.match(/SUMMARY\s*:\s*([\s\S]+)/i);
    const bias = bMatch ? bMatch[1].toUpperCase() : 'NEUTRAL';
    const rawSummary = sMatch
      ? sMatch[1]
      : ai.text.replace(/^\s*BIAS\s*:?\s*(BULLISH|BEARISH|VOLATILE|NEUTRAL)?\s*/i, '').replace(/^\s*SUMMARY\s*:?\s*/i, '');
    const cleanedSummary = smartTrimKhmer(rawSummary, 580);
    const defaultSummaryMap = {
      BULLISH: 'ព័ត៌មានថ្ងៃនេះមានទំនោរគាំទ្រតម្លៃមាសឡើង សូមរង់ចាំ Pullback ស្អាតមុនចូល BUY។',
      BEARISH: 'ព័ត៌មានថ្ងៃនេះគាបតម្លៃមាសចុះ សូមប្រយ័ត្នកុំដេញ BUY បាត និងផ្ទៀង SL ឱ្យច្បាស់។',
      VOLATILE: 'មានព័ត៌មានសំខាន់អង្រួនទីផ្សារ សូមប្រយ័ត្នទៀនបោស SL និងបន្ថយ Lot 50%។',
      NEUTRAL: 'ទីផ្សារ News ថ្ងៃនេះស្ងប់ស្ងាត់ អាចតាមដានសញ្ញាបច្ចេកទេស 1H ជាគោល។'
    };
    const summary = (cleanedSummary.length >= 12 && !/^BIAS$/i.test(cleanedSummary))
      ? cleanedSummary
      : (defaultSummaryMap[bias] || defaultSummaryMap.NEUTRAL);
    const labelMap = {
      BULLISH: '🟢 News ជំរុញមាសឡើង (Bullish)',
      BEARISH: '🔴 News គាបមាសចុះ (Bearish)',
      VOLATILE: '⚠️ News ញ័រខ្លាំង (ប្រយ័ត្ន Indicator ខុស)',
      NEUTRAL: '⚪ News ស្ងប់/អព្យាក្រឹត (តាមបច្ចេកទេស)'
    };
    dailyNewsBias = {
      bias,
      label: labelMap[bias] || labelMap.NEUTRAL,
      summary,
      updatedAt: now,
      updatedKh: kh.shortTime,
      model: ai.model
    };
    scheduleCloudSave('dailyNewsBias');
  }
  return dailyNewsBias;
}

// ផ្ញើសារផែនការ News + AI Daily Gold Bias រៀងរាល់ព្រឹក (7:00-10:59 AM KH — ផ្ញើ ១ ដង/ថ្ងៃ កុំឱ្យខកម៉ោង ៧)
async function sendDailyGoldNewsBriefing({ force = false } = {}) {
  const kh = getKhParts();
  if (!force) {
    if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return { sent: false, reason: 'weekend' };
    if (kh.hour < 7 || kh.hour > 10 || sentBriefDates.has(kh.dateKey)) return { sent: false, reason: 'not_time' };
  }

  const [events, newsItems, biasObj] = await Promise.all([
    getUsdEconomicNews({ force }),
    getFinnhubNewsItems('XAUUSD', 5, force),
    refreshDailyNewsBias(true)
  ]);

  if (!force) {
    sentBriefDates.add(kh.dateKey);
    if (sentBriefDates.size > 14) sentBriefDates.clear();
    scheduleCloudSave('dailyBriefSent');
  }

  const todayEvents = events.filter((ev) => ev.khDateKey === kh.dateKey);
  const line = '━━━━━━━━━━━━━━━━━━';

  let calBody = '';
  if (todayEvents.length) {
    calBody = todayEvents
      .map((ev) => {
        const icon = ev.impact === 'High' ? '🔴' : '🟠';
        return `${icon} <code>${ev.khTime} KH</code> — <b>${escapeHtml(ev.title)}</b>\n    └ Fc: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>`;
      })
      .join('\n');
  } else if (calendarCache.lastError && !events.length) {
    calBody = `⚠️ <i>ប្រភពប្រតិទិនជាប់ Rate-Limit បណ្តោះអាសន្ន — សូមផ្ទៀងលើ ForexFactory.com បន្ថែម</i>`;
  } else {
    calBody = `✅ <b>ថ្ងៃនេះគ្មាន News ប្រអប់ក្រហម/ទឹកក្រូច USD ទេ!</b>`;
  }

  const topHeadlines = newsItems.length
    ? newsItems.slice(0, 3).map((n) => `• [${n.tag}] ${escapeHtml(n.headline.slice(0, 110))}`).join('\n')
    : '• គ្មានព័ត៌មានបន្ទាន់ថ្មី';

  const msg =
    `${force ? '🧪 ' : '☀️ '}<b>របាយការណ៍ NEWS ប្រចាំថ្ងៃ & ទិសដៅមាស (${kh.dateKey})</b>\n` +
    `${line}\n` +
    `🧭 <b>AI Gold Bias:</b> <b>${escapeHtml(biasObj.label)}</b>\n` +
    `💡 ${escapeHtml(biasObj.summary)}\n` +
    `${line}\n` +
    `📅 <b>ប្រតិទិន USD ថ្ងៃនេះ (🔴 High / 🟠 Medium):</b>\n${calBody}\n` +
    `${line}\n` +
    `🗞️ <b>ព័ត៌មានបន្ទាន់ Finnhub:</b>\n${topHeadlines}\n` +
    `${line}\n` +
    `🤖 <i>Render V${VERSION} កំពុងបើករ៉ាដាចាប់ Breaking News & Auto-Scan មាស ២៤ ម៉ោង!</i>`;

  await sendTelegram(msg);
  return { sent: true, bias: biasObj.bias, todayEvents: todayEvents.length, calendarSource: calendarCache.source };
}

// ដាស់តឿនមុន News ១១–២៦ នាទី (បង្រួមព្រឹត្តិការណ៍ម៉ោងដូចគ្នា ដូច FOMC 3 ជួរ មកជា ១ សារស្អាត!)
async function checkPreNewsTelegramAlert() {
  const events = await getUsdEconomicNews();
  const now = Date.now();
  const line = '━━━━━━━━━━━━━━━━━━';

  const dueEvents = events.filter((ev) => {
    if (ev.impact === 'Medium' && !NOTIFY_ON_ORANGE_PRE_WARN) return false;
    const diffMin = Math.round((ev.timeMs - now) / 60000);
    return diffMin >= 11 && diffMin <= NEWS_PRE_WARN_MINUTES && !notifiedNewsIds.has(ev.id);
  });

  if (!dueEvents.length) return;

  const groups = [];
  for (const ev of dueEvents) {
    notifiedNewsIds.add(ev.id);
    const existing = groups.find((g) => Math.abs(g.timeMs - ev.timeMs) <= 5 * 60000);
    if (existing) existing.items.push(ev);
    else groups.push({ timeMs: ev.timeMs, items: [ev] });
  }
  scheduleCloudSave('preNewsNotified');

  for (const grp of groups) {
    const diffMin = Math.round((grp.timeMs - now) / 60000);
    const evTime = getKhParts(new Date(grp.timeMs)).timeStr;
    const hasHigh = grp.items.some((i) => i.impact === 'High');

    const header = hasHigh
      ? `⏰ <b>ត្រៀមត្រេតម៉ោង News ប្រអប់ក្រហម (USD HIGH${grp.items.length > 1 ? ` • ${grp.items.length} ជួរព្រមគ្នា` : ''})</b>`
      : `🟠 <b>ប្រយ័ត្ន News ប្រអប់ទឹកក្រូច (USD MEDIUM)</b>`;

    const eventsLines = grp.items
      .map((ev) => {
        const ic = ev.impact === 'High' ? '🔴' : '🟠';
        return `${ic} <b>${escapeHtml(ev.title)}</b>\n    └ Fc: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>`;
      })
      .join('\n');

    const footer = hasHigh
      ? `🛡️ <b>Smart News Filter:</b> ប្លុក Auto <b>មុន ${NEWS_BLOCK_BEFORE_MIN} នាទី – ក្រោយ ${NEWS_BLOCK_AFTER_MIN} នាទី</b> រួចបើក <b>🔥 POST-NEWS MODE</b> នាទីទី ៤!`
      : `⚠️ <i>មាសអាចញ័រ ៥–១០ ដុល្លារ ធ្វើឱ្យ Indicator លានកន្ទុយ — ប្រយ័ត្នដាក់ SL ជិតពេក!</i>`;

    const msg =
      `${header}\n` +
      `${line}\n` +
      `${eventsLines}\n` +
      `⏳ <b>នៅសល់:</b> ប្រហែល <b>${diffMin} នាទី</b> (${evTime})\n` +
      `${line}\n` +
      `${footer}`;

    await sendTelegram(msg);
  }
}

// រ៉ាដាចាប់ព័ត៌មានបន្ទាន់ក្រៅប្រតិទិន (មាន Gemini AI + Smart Keyword Fallback ១០០%)
async function checkBreakingNewsRadar({ forceTest = false } = {}) {
  if (!ENABLE_BREAKING_RADAR && !forceTest) return { sent: false, reason: 'disabled' };
  if (!getFinnhubKey()) return { sent: false, reason: 'missing_finnhub_key' };

  const items = await getFinnhubNewsItems('XAUUSD', 20, true);
  if (!items.length) return { sent: false, reason: 'no_items' };

  const now = Date.now();
  let topList = [];

  if (forceTest) {
    const urgentItems = items.filter((n) => n.isUrgent);
    topList = (urgentItems.length ? urgentItems : items).slice(0, 2);
  } else {
    if (!breakingSeeded) {
      items.forEach((n) => seenBreakingIds.add(n.id));
      breakingSeeded = true;
      return { sent: false, reason: 'seeded' };
    }

    const freshUrgent = items.filter((n) =>
      n.isUrgent &&
      !seenBreakingIds.has(n.id) &&
      (now - n.datetimeMs) < 3 * 3600000
    );

    items.forEach((n) => seenBreakingIds.add(n.id));
    if (seenBreakingIds.size > 300) {
      const arr = Array.from(seenBreakingIds).slice(-150);
      seenBreakingIds.clear();
      arr.forEach((id) => seenBreakingIds.add(id));
    }

    if (!freshUrgent.length) return { sent: false, reason: 'no_fresh_urgent' };
    if (now - lastBreakingAlertMs < BREAKING_COOLDOWN_MS) return { sent: false, reason: 'cooldown' };
    lastBreakingAlertMs = now;
    topList = freshUrgent.slice(0, 3);
  }

  const headlinesBlock = topList.map((n) => `- [${n.hm}] ${n.headline} (${n.source})`).join('\n');
  const prompt = `អ្នកជាអ្នកវិភាគម៉ាក្រូសេដ្ឋកិច្ចសម្រាប់អ្នកត្រេតមាស XAUUSD។ សូមវាយតម្លៃឥទ្ធិពលទីផ្សារនៃចំណងជើងព័ត៌មានហិរញ្ញវត្ថុខាងក្រោម៖
${headlinesBlock}

ឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត ៣ បន្ទាត់បេះបិទ (មិនបាច់បុព្វកថា)៖
📊 **ផលប៉ះពាល់លើមាស:** [🟢 ជំរុញមាសឡើង / 🔴 គាបមាសចុះ / ⚠️ អង្រួនខ្លាំង Indicator អាចដើរខុស]
💡 **មូលហេតុ:** [ពន្យល់ខ្លី ១ បន្ទាត់]
🛡️ **ការណែនាំភ្លាមៗ:** [ប្រាប់អ្នកត្រេតថាគួរប្រយ័ត្នអ្វី ឬរង់ចាំបោស SL]`;

  const aiRes = await callGeminiAuto(prompt);
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';

  let analysisBody = '';
  let usedEngine = '';

  if (aiRes.ok) {
    analysisBody = aiRes.text;
    usedEngine = aiRes.model;
    const txt = aiRes.text;
    const isBull = /ជំរុញមាសឡើង|bullish/i.test(txt);
    const isBear = /គាបមាសចុះ|bearish/i.test(txt);
    const isVol = /អង្រួនខ្លាំង|volatile|ដើរខុស/i.test(txt);
    dailyNewsBias = {
      bias: isVol ? 'VOLATILE' : (isBull && !isBear ? 'BULLISH' : isBear && !isBull ? 'BEARISH' : 'VOLATILE'),
      label: isVol ? '⚠️ Breaking News ញ័រខ្លាំង' : (isBull ? '🟢 Breaking News ជំរុញមាសឡើង' : isBear ? '🔴 Breaking News គាបមាសចុះ' : '⚠️ Breaking News ថ្មី'),
      summary: smartTrimKhmer(topList[0].headline, 240),
      updatedAt: now,
      updatedKh: kh.shortTime,
      model: aiRes.model
    };
  } else {
    const fb = buildSmartHeadlineFallback(topList);
    analysisBody = fb.text;
    usedEngine = 'Smart-Radar-Fallback';
    dailyNewsBias = {
      bias: fb.bias,
      label: fb.bias === 'BEARISH' ? '🔴 Breaking News គាបមាសចុះ' : fb.bias === 'BULLISH' ? '🟢 Breaking News ជំរុញមាសឡើង' : '⚠️ Breaking News ញ័រខ្លាំង',
      summary: smartTrimKhmer(topList[0].headline, 240),
      updatedAt: now,
      updatedKh: kh.shortTime,
      model: usedEngine
    };
  }

  recordSignalHistory({
    source: forceTest ? '🧪 Test Radar' : '🚨 Breaking Radar',
    symbol: 'XAUUSD',
    tf: 'NEWS',
    event: '🚨 Breaking News Radar',
    grade: 'NEWS',
    prob: dailyNewsBias.bias,
    price: autoScanState.lastPrice || '--',
    summary: topList[0].headline
  });

  const headerTitle = forceTest
    ? `🧪 <b>TEST BREAKING NEWS RADAR • មាស (XAUUSD)</b>`
    : `🚨 <b>BREAKING NEWS RADAR • ប៉ះពាល់មាស (XAUUSD)</b>`;

  const msg =
    `${headerTitle}\n` +
    `${line}\n` +
    topList.map((n) => `📰 <code>[${n.hm}]</code> ${escapeHtml(n.headline)}`).join('\n') +
    `\n${line}\n` +
    `${formatTgHtml(analysisBody)}\n` +
    `${line}\n` +
    `🤖 <code>${escapeHtml(usedEngine)}</code>  |  ⏰ <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);

  if (!forceTest && (dailyNewsBias.bias === 'BEARISH' || dailyNewsBias.bias === 'BULLISH')) {
    const dirThreatened = dailyNewsBias.bias === 'BEARISH' ? 'BUY' : 'SELL';
    await checkEarlyExitShield({
      triggerType: 'BREAKING_NEWS',
      directionAgainst: dirThreatened,
      detail: `Breaking News ប្តូរទិសជា ${dailyNewsBias.bias}: ${smartTrimKhmer(topList[0].headline, 110)}`,
      curPrice: autoScanState.lastPrice
    });
  }

  return {
    sent: true,
    engine: usedEngine,
    aiOk: aiRes.ok,
    aiError: aiRes.ok ? '' : aiRes.error,
    bias: dailyNewsBias.bias,
    headlines: topList.map((n) => n.headline)
  };
}

// ================= 3. TECHNICAL ENGINE, PRICE ALERTS, TRADE TRACKER & CIRCUIT BREAKER =================
function calcEMA(values, period) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  const initLen = Math.min(period, values.length);
  let ema = values.slice(0, initLen).reduce((a, b) => a + b, 0) / initLen;
  for (let i = period; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return ema;
}

function calcATR(candles, period = 14) {
  if (candles.length < period + 1) return 5.0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) atr = (atr * (period - 1) + trs[i]) / period;
  return atr;
}

function calcRSI(closes, period = 14) {
  if (closes.length <= period) return 50;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let avgG = gains / period, avgL = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgG = (avgG * (period - 1) + (d > 0 ? d : 0)) / period;
    avgL = (avgL * (period - 1) + (d < 0 ? -d : 0)) / period;
  }
  if (avgL === 0) return 100;
  const rs = avgG / avgL;
  return 100 - 100 / (1 + rs);
}

function calcADX(candles, period = 14) {
  if (candles.length < period * 2) return 22;
  const trs = [], pDMs = [], mDMs = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    const up = c.high - p.high;
    const dn = p.low - c.low;
    pDMs.push(up > dn && up > 0 ? up : 0);
    mDMs.push(dn > up && dn > 0 ? dn : 0);
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  let sTR = trs.slice(0, period).reduce((a, b) => a + b, 0);
  let sP = pDMs.slice(0, period).reduce((a, b) => a + b, 0);
  let sM = mDMs.slice(0, period).reduce((a, b) => a + b, 0);
  const dxs = [];
  for (let i = period; i < trs.length; i++) {
    sTR = sTR - sTR / period + trs[i];
    sP = sP - sP / period + pDMs[i];
    sM = sM - sM / period + mDMs[i];
    const pDI = sTR ? (sP / sTR) * 100 : 0;
    const mDI = sTR ? (sM / sTR) * 100 : 0;
    const sum = pDI + mDI;
    dxs.push(sum ? (Math.abs(pDI - mDI) / sum) * 100 : 0);
  }
  if (dxs.length < period) return 20;
  let adx = dxs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dxs.length; i++) adx = (adx * (period - 1) + dxs[i]) / period;
  return adx;
}

function calcSessionVWAP(candles) {
  const slice = candles.slice(-32);
  let pv = 0, vSum = 0;
  slice.forEach((c) => {
    const tp = (c.high + c.low + c.close) / 3;
    const vol = c.volume > 0 ? c.volume : 1;
    pv += tp * vol;
    vSum += vol;
  });
  return vSum ? pv / vSum : candles[candles.length - 1].close;
}

function detectFVGs(candles, price) {
  let bearFvg = null, bullFvg = null;
  for (let i = candles.length - 2; i >= 2; i--) {
    if (!bearFvg && candles[i].high < candles[i - 2].low && candles[i - 2].low > price) {
      bearFvg = (candles[i].high + candles[i - 2].low) / 2;
    }
    if (!bullFvg && candles[i].low > candles[i - 2].high && candles[i - 2].high < price) {
      bullFvg = (candles[i].low + candles[i - 2].high) / 2;
    }
    if (bearFvg && bullFvg) break;
  }
  return {
    bearFvg: bearFvg || +(price + 18).toFixed(2),
    bullFvg: bullFvg || +(price - 18).toFixed(2)
  };
}

function detectSweep(candles) {
  if (candles.length < 25) return 'គ្មាន';
  const ref = candles.slice(-24, -4);
  const recent = candles.slice(-4);
  const swingH = Math.max(...ref.map((c) => c.high));
  const swingL = Math.min(...ref.map((c) => c.low));
  for (let i = recent.length - 1; i >= 0; i--) {
    const c = recent[i];
    if (c.high > swingH && c.close < swingH) return '🔴 បោស SL លើ (Bear Sweep)';
    if (c.low < swingL && c.close > swingL) return '🟢 បោស SL ក្រោម (Bull Sweep)';
  }
  return 'មិនទាន់បោស';
}

// តាមដាន TP1 (បិទ 100% តាម R:R ពិត) / SL ដោយប្រើ High/Low ទៀន M15 + Daily Drawdown Circuit Breaker
async function checkActiveAutoTrades(curPrice, highPrice = curPrice, lowPrice = curPrice, m15Candles = null) {
  if (!ENABLE_AUTO_TRADE_TRACKER || !activeAutoTrades.length || !curPrice) return;
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();
  const now = Date.now();
  const circuit = getDailyCircuit();

  for (let i = activeAutoTrades.length - 1; i >= 0; i--) {
    const tr = activeAutoTrades[i];
    if (now - tr.openedMs > 18 * 3600000) {
      activeAutoTrades.splice(i, 1);
      scheduleCloudSave('tradeExpired');
      continue;
    }

    // គណនា High/Low ពីទៀន M15 ដែលចាប់ផ្តើមក្រោយពេលបើកដៃ (ការពារកុំឱ្យកន្ទុយមុនបើកដៃមកប៉ះ SL/TP ដោយច្រឡំ)
    let evalHigh = highPrice;
    let evalLow = lowPrice;
    if (Array.isArray(m15Candles) && m15Candles.length) {
      const validBars = m15Candles.filter((b) => b && Number.isFinite(b.startMs) && b.startMs >= (tr.openedMs - 60000));
      if (validBars.length) {
        evalHigh = Math.max(curPrice, ...validBars.map((b) => b.high));
        evalLow = Math.min(curPrice, ...validBars.map((b) => b.low));
      } else {
        evalHigh = curPrice;
        evalLow = curPrice;
      }
    }

    const isBuy = tr.dir === 'BUY';
    const hitTp1 = isBuy ? evalHigh >= tr.tp1 : evalLow <= tr.tp1;
    const hitSl = isBuy ? evalLow <= tr.sl : evalHigh >= tr.sl;

    const riskUsd = Number(tr.riskAmtUsd) > 0
      ? Number(tr.riskAmtUsd)
      : getTradeRiskUsd(!!tr.isHalfLot);
    const baseSlDist = Math.max(
      Number(tr.slDist) || Math.abs(tr.entry - (tr.initialSl || tr.sl)) || 5,
      0.5
    );
    const realTp1Dist = Math.abs(tr.tp1 - tr.entry);
    const realTp1R = +(realTp1Dist / baseSlDist).toFixed(2);

    // បើទៀនតែ ១ ប៉ះទាំង TP1 និង SL ព្រមគ្នា៖ ពិនិត្យតម្លៃបច្ចុប្បន្ន — បើមិនទាន់ឈរផុត TP1 គិត SL មុនដើម្បីសុវត្ថិភាព
    const tp1WinsTie = isBuy ? curPrice >= tr.tp1 : curPrice <= tr.tp1;
    const resolvedTp1 = hitTp1 && (!hitSl || tp1WinsTie);
    const resolvedSl = hitSl && !resolvedTp1;

    if (resolvedTp1) {
      // បិទយកចំណេញ 100% ត្រង់ TP1 (រាប់ tpCount តែ ១ ដងគត់ មិនរាប់ស្ទួន!)
      activeAutoTrades.splice(i, 1);
      circuit.tpCount += 1;
      const tp1Usd = +(realTp1R * riskUsd).toFixed(2);
      addAutoTradePnl(circuit, tp1Usd, realTp1R, true);
      scheduleCloudSave('tp1Hit100');
      recordSignalHistory({
        source: '🎯 Auto-Scan Result',
        symbol: 'XAUUSD',
        tf: 'M15/H1',
        event: `🎯 TP1 HIT 100% (${tr.dir})`,
        grade: 'WIN',
        prob: formatPnlBadge(tp1Usd, realTp1R),
        price: tr.tp1.toFixed(2),
        pnlUsd: tp1Usd,
        pnlR: realTp1R,
        summary: `ប៉ះ TP1 $${tr.tp1.toFixed(2)} — បិទ 100% (R:R 1:${realTp1R.toFixed(2)} • ${formatPnlBadge(tp1Usd, realTp1R)})`
      });
      await sendTelegram(
        `🎯 <b>AUTO-SCAN • TP1 HIT — បិទយកចំណេញ 100% (+${realTp1R.toFixed(2)}R)</b>\n` +
        `${line}\n` +
        `🟡 <code>XAUUSD (${tr.dir})</code> • Entry: <code>$${tr.entry.toFixed(2)}</code>\n` +
        `✅ <b>ប៉ះ TP1:</b> <code>$${tr.tp1.toFixed(2)}</code> (R:R ពិត <code>1:${realTp1R.toFixed(2)}</code> | M15 H/L: <code>$${evalHigh.toFixed(2)}/$${evalLow.toFixed(2)}</code>)\n` +
        `💵 <b>Est. P&amp;L ដៃនេះ (100%):</b> <code>${formatPnlBadge(tp1Usd, realTp1R)}</code> | ថ្ងៃនេះ: <code>${formatPnlBadge(circuit.estPnlUsd, circuit.estPnlR)}</code>\n` +
        `💰 <i>បិទយកចំណេញ <b>100%</b> រួចរាល់ — ចាក់សោលុយចូលហោប៉ៅ! (TP2 យោង: <code>$${tr.tp2.toFixed(2)}</code>)</i>\n` +
        `${line}\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
    } else if (resolvedSl) {
      activeAutoTrades.splice(i, 1);
      const legR = -1.0;
      const legUsd = +(-riskUsd).toFixed(2);
      addAutoTradePnl(circuit, legUsd, legR, true);
      circuit.slCount += 1;

      await triggerRevengeLock(REVENGE_LOCK_MINUTES, `Auto-Scan ប៉ះ SL (${tr.dir} @ $${tr.sl.toFixed(2)})`, false);
      let breakerNote = `\n🧊 <b>Anti-Revenge Lock:</b> ផ្អាក Auto-Scan <b>${REVENGE_LOCK_MINUTES} នាទី</b> ការពារចិត្តសាស្ត្រ!`;
      if (circuit.slCount >= MAX_DAILY_SL_HITS && !circuit.tripped) {
        circuit.tripped = true;
        breakerNote += `\n🚨 <b>CIRCUIT BREAKER៖</b> ថ្ងៃនេះប៉ះ SL <b>${circuit.slCount}/${MAX_DAILY_SL_HITS}</b> ហើយ — Bot <b>ផ្អាក Auto-Scan ថ្ងៃនេះដោយស្វ័យប្រវត្តិ</b> ដើម្បីការពារដើមទុន! (វាយ <code>/resume</code> បើចង់បើកវិញ)`;
      } else if (circuit.slCount === 1) {
        breakerNote += `\n🛡️ <b>Defense Mode (SL 1/${MAX_DAILY_SL_HITS}):</b> ដៃបន្ទាប់តម្រូវ Grade A/A+ + កាត់ Lot 50%!`;
      }
      scheduleCloudSave('slHit');

      recordSignalHistory({
        source: '📌 Auto-Scan Result',
        symbol: 'XAUUSD',
        tf: 'M15/H1',
        event: `🛑 SL HIT (${tr.dir})`,
        grade: 'EXIT',
        prob: formatPnlBadge(legUsd, legR),
        price: tr.sl.toFixed(2),
        pnlUsd: legUsd,
        pnlR: legR,
        summary: `ប៉ះ SL $${tr.sl.toFixed(2)} (M15 H/L: $${evalHigh.toFixed(2)}/$${evalLow.toFixed(2)}) • ${formatPnlBadge(legUsd, legR)}`
      });
      await sendTelegram(
        `🛑 <b>AUTO-SCAN • SL HIT (-1.0R)</b>\n` +
        `${line}\n` +
        `🟡 <code>XAUUSD (${tr.dir})</code> • Entry: <code>$${tr.entry.toFixed(2)}</code>\n` +
        `📍 <b>តម្លៃ SL:</b> <code>$${tr.sl.toFixed(2)}</code> (M15 H/L: <code>$${evalHigh.toFixed(2)}/$${evalLow.toFixed(2)}</code>)\n` +
        `💵 <b>Est. P&amp;L ដៃនេះ:</b> <code>${formatPnlBadge(legUsd, legR)}</code> | ថ្ងៃនេះ: <code>${formatPnlBadge(circuit.estPnlUsd, circuit.estPnlR)}</code>\n` +
        `💡 <i>កាត់ខាតតាមវិន័យ រង់ចាំ Setup ថ្មីស្អាតជាងនេះ។</i>${breakerNote}\n` +
        `${line}\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
    }
  }
}

// ទាញទៀន M15 ចុងក្រោយ (outputsize=3 — ចំណាយត្រឹម 1 credit ដូច /price) ដើម្បីឆែក High/Low សម្រាប់ Trade & Pullback ១០០%
async function fetchLatestGoldM15Monitor() {
  const tdKey = getTwelveDataKey();
  if (!tdKey) return null;
  const now = Date.now();
  try {
    const r15 = await fetchJsonWithTimeout(
      `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent('XAU/USD')}&interval=15min&outputsize=3&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`,
      {},
      7500
    );
    if (Array.isArray(r15?.values) && r15.values.length >= 2) {
      trackTdCalls(1);
      const bars = r15.values.slice().reverse().map((x) => ({
        datetime: x.datetime || '',
        startMs: new Date(String(x.datetime || '').replace(' ', 'T') + 'Z').getTime(),
        open: +x.open,
        high: +x.high,
        low: +x.low,
        close: +x.close,
        volume: +(x.volume || 0)
      }));
      const lastM15 = bars[bars.length - 1];
      const prevM15 = bars[bars.length - 2] || lastM15;
      const cur = lastM15.close;
      const hi = Math.max(cur, prevM15.high, lastM15.high);
      const lo = Math.min(cur, prevM15.low, lastM15.low);
      priceCacheMap.set('XAU/USD', { price: cur, timeMs: now });
      await checkActiveAutoTrades(cur, hi, lo, [prevM15, lastM15]);
      await checkPendingPullbacks(cur, Math.max(cur, lastM15.high), Math.min(cur, lastM15.low), prevM15, lastM15);
      return cur;
    }
  } catch (err) {
    console.error('M15 Monitor Fallback Warning:', err.message);
  }
  return fetchQuickGoldPrice();
}

async function fetchQuickGoldPrice() {
  const tdKey = getTwelveDataKey();
  if (!tdKey) return null;
  const now = Date.now();
  const cached = priceCacheMap.get('XAU/USD');
  if (cached && now - cached.timeMs < PRICE_CACHE_MS) return cached.price;
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.twelvedata.com/price?symbol=${encodeURIComponent('XAU/USD')}&apikey=${encodeURIComponent(tdKey)}`,
      {},
      6000
    );
    if (data && data.price) {
      const p = parseFloat(data.price);
      priceCacheMap.set('XAU/USD', { price: p, timeMs: now });
      trackTdCalls(1);
      return p;
    }
  } catch {}
  return cached ? cached.price : null;
}

async function performFullMarketScan(symbol = 'XAU/USD', { force = false, runRadars = false } = {}) {
  const tdKey = getTwelveDataKey();
  if (!tdKey) return { ok: false, error: 'មិនទាន់មាន TwelveData Key លើ Render' };

  const sym = mapToTwelveDataSymbol(symbol) || 'XAU/USD';
  const now = Date.now();
  const cached = scanCacheMap.get(sym);
  if (!force && cached && now - cached.timeMs < SCAN_CACHE_MS) {
    return { ok: true, ...cached.result, tdCalls: getTdCallsCount(), cached: true };
  }

  const [r15, r1h] = await Promise.all([
    fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=15min&outputsize=210&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`, {}, 9500),
    fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=1h&outputsize=210&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`, {}, 9500)
  ]);

  if (!r15?.values || !r1h?.values) {
    return { ok: false, error: r15?.message || r1h?.message || 'TwelveData ទាញទៀនមិនបាន' };
  }

  const calls = trackTdCalls(2);
  const mapC = (arr) => arr.slice().reverse().map((x) => ({
    datetime: x.datetime || '',
    startMs: new Date(String(x.datetime || '').replace(' ', 'T') + 'Z').getTime(),
    open: +x.open, high: +x.high, low: +x.low, close: +x.close, volume: +(x.volume || 0)
  }));
  const m15 = mapC(r15.values);
  const h1 = mapC(r1h.values);

  const lastM15 = m15[m15.length - 1];
  const prevM15 = m15[m15.length - 2] || lastM15;
  const cur = lastM15.close;

  if (sym === 'XAU/USD') {
    const hi = Math.max(cur, prevM15.high, lastM15.high);
    const lo = Math.min(cur, prevM15.low, lastM15.low);
    await checkActiveAutoTrades(cur, hi, lo, [prevM15, lastM15]);
    await checkPendingPullbacks(cur, Math.max(cur, lastM15.high), Math.min(cur, lastM15.low), prevM15, lastM15);
  }

  const h1Closes = h1.map((c) => c.close);
  const m15Closes = m15.map((c) => c.close);

  const ema200 = calcEMA(h1Closes, 200);
  const ema50H1 = calcEMA(h1Closes, 50);
  const ema20M15 = calcEMA(m15Closes, 20);
  const ema50M15 = calcEMA(m15Closes, 50);
  const ema200M15 = calcEMA(m15Closes, 200);
  const vwap = calcSessionVWAP(m15);
  const rsi = calcRSI(m15Closes, 14);
  const rsiH1 = calcRSI(h1Closes, 14);
  const adx = calcADX(m15, 14);
  const atr = calcATR(m15, 14);
  const fvgs = detectFVGs(m15, cur);
  const sweep = detectSweep(m15);
  const isSideways = adx < SIDEWAYS_ADX_MIN;
  const h1CleanUp = cur > ema50H1 && ema50H1 > ema200;
  const h1CleanDown = cur < ema50H1 && ema50H1 < ema200;
  const h1CleanTrend = h1CleanUp ? 'UP' : h1CleanDown ? 'DOWN' : 'CHOP';
  const h1Trend = h1CleanUp ? 'UP' : h1CleanDown ? 'DOWN' : (cur > ema200 ? 'UP' : 'DOWN');
  const m15AlignedUp = ema20M15 > ema50M15 && cur > ema50M15;
  const m15AlignedDown = ema20M15 < ema50M15 && cur < ema50M15;
  const trend = isSideways ? 'SIDEWAYS' : h1Trend;

  const kh = getKhParts();
  const session = getSessionInfo(kh.hour);
  const cRange = prevM15.high - prevM15.low;
  const prevBody = Math.abs(prevM15.close - prevM15.open);
  const prevUpperWick = prevM15.high - Math.max(prevM15.open, prevM15.close);
  const prevLowerWick = Math.min(prevM15.open, prevM15.close) - prevM15.low;
  const bodyRatio = cRange > 0 ? prevBody / cRange : 0;
  const strongBullCandle = prevM15.close > prevM15.open && bodyRatio >= 0.4;
  const strongBearCandle = prevM15.close < prevM15.open && bodyRatio >= 0.4;
  const prevBullConfirm = (prevM15.close > prevM15.open && bodyRatio >= 0.35)
    || (cRange > 0 && prevLowerWick >= Math.max(prevBody * 0.75, atr * 0.28) && prevM15.close >= prevM15.low + cRange * 0.55)
    || /Bull Sweep/i.test(sweep);
  const prevBearConfirm = (prevM15.close < prevM15.open && bodyRatio >= 0.35)
    || (cRange > 0 && prevUpperWick >= Math.max(prevBody * 0.75, atr * 0.28) && prevM15.close <= prevM15.high - cRange * 0.55)
    || /Bear Sweep/i.test(sweep);
  const emaStretchAtr = +((cur - ema20M15) / Math.max(atr, 1)).toFixed(2);

  const nearBullPullback = (prevM15.low <= ema20M15 + atr * 0.45 && cur >= ema20M15 - atr * 0.45) ||
    Math.abs(cur - vwap) <= atr * 0.7 || Math.abs(cur - fvgs.bullFvg) <= atr * 1.0;
  const nearBearPullback = (prevM15.high >= ema20M15 - atr * 0.45 && cur <= ema20M15 + atr * 0.45) ||
    Math.abs(cur - vwap) <= atr * 0.7 || Math.abs(cur - fvgs.bearFvg) <= atr * 1.0;

  let buyScore = 0;
  if (h1Trend === 'UP') buyScore += 25;
  if (ema20M15 > ema50M15 && cur > ema200M15) buyScore += 20;
  if (nearBullPullback) buyScore += 15;
  if (strongBullCandle || /Bull Sweep/i.test(sweep)) buyScore += 15;
  if (rsi >= 42 && rsi <= 68 && rsiH1 < 70) buyScore += 10;
  if (adx >= AUTO_SCAN_ADX_MIN) buyScore += 10;
  if (session.active) buyScore += 5;

  let sellScore = 0;
  if (h1Trend === 'DOWN') sellScore += 25;
  if (ema20M15 < ema50M15 && cur < ema200M15) sellScore += 20;
  if (nearBearPullback) sellScore += 15;
  if (strongBearCandle || /Bear Sweep/i.test(sweep)) sellScore += 15;
  if (rsi <= 58 && rsi >= 32 && rsiH1 > 30) sellScore += 10;
  if (adx >= AUTO_SCAN_ADX_MIN) sellScore += 10;
  if (session.active) sellScore += 5;

  const bestDir = buyScore >= sellScore ? 'BUY' : 'SELL';
  const bestScore = Math.max(buyScore, sellScore);
  const scoreGap = Math.abs(buyScore - sellScore);

  const slDist = Math.max(atr * 1.7, 5.0);
  const estSl = bestDir === 'BUY' ? +(cur - slDist).toFixed(2) : +(cur + slDist).toFixed(2);
  const estTp1 = bestDir === 'BUY' ? +(cur + slDist * 1.2).toFixed(2) : +(cur - slDist * 1.2).toFixed(2);
  const estTp2 = bestDir === 'BUY' ? +(cur + slDist * 2.4).toFixed(2) : +(cur - slDist * 2.4).toFixed(2);

  const result = {
    symbol: sym,
    cur: +cur.toFixed(2),
    ema200: +ema200.toFixed(2),
    ema50H1: +ema50H1.toFixed(2),
    ema20M15: +ema20M15.toFixed(2),
    ema50M15: +ema50M15.toFixed(2),
    vwap: +vwap.toFixed(2),
    rsi: +rsi.toFixed(1),
    rsiH1: +rsiH1.toFixed(1),
    adx: +adx.toFixed(1),
    atr: +atr.toFixed(2),
    bearFvg: +fvgs.bearFvg.toFixed(2),
    bullFvg: +fvgs.bullFvg.toFixed(2),
    sweep,
    isSideways,
    trend,
    h1Trend,
    h1CleanTrend,
    m15AlignedUp,
    m15AlignedDown,
    prevBullConfirm,
    prevBearConfirm,
    emaStretchAtr,
    buyScore,
    sellScore,
    scoreGap,
    bestDir,
    bestScore,
    estSl,
    estTp1,
    estTp2,
    live: true
  };

  // ទាញ Asian High/Low ដោយឥតគិតថ្លៃពីទៀន 1H ដែលទើបទាញរួច (ZERO extra TwelveData calls)
  let scanAsianHigh = null, scanAsianLow = null;
  if (sym === 'XAU/USD') {
    for (const bar of h1) {
      if (!bar.datetime) continue;
      const dtMs = new Date(String(bar.datetime).replace(' ', 'T') + 'Z').getTime();
      if (isNaN(dtMs)) continue;
      const bKh = getKhParts(new Date(dtMs));
      if (bKh.dateKey === kh.dateKey && bKh.hour >= 6 && bKh.hour <= 13) {
        scanAsianHigh = scanAsianHigh === null ? bar.high : Math.max(scanAsianHigh, bar.high);
        scanAsianLow = scanAsianLow === null ? bar.low : Math.min(scanAsianLow, bar.low);
      }
    }
    result.asianHigh = scanAsianHigh !== null ? +scanAsianHigh.toFixed(2) : (lastLiquidityMap?.asianHigh || null);
    result.asianLow = scanAsianLow !== null ? +scanAsianLow.toFixed(2) : (lastLiquidityMap?.asianLow || null);
    result.lastM15 = lastM15;
    result.prevM15 = prevM15;
  }

  scanCacheMap.set(sym, { result, timeMs: now });
  priceCacheMap.set(sym, { price: result.cur, timeMs: now });

  // ដំណើរការ Background Radars តែក្នុងវដ្ត Auto-Scanner ប៉ុណ្ណោះ (មិនឱ្យលោតច្រឡំពេលបងវាយ /check ឬ /scan)
  if (sym === 'XAU/USD' && runRadars) {
    checkAutoLiquiditySweep(result).catch((e) => console.error('Sweep Sniper Warning:', e.message));
    checkFlashSpikeRadar(result).catch((e) => console.error('Flash Radar Warning:', e.message));
    checkAutoBreakoutRadar(result).catch((e) => console.error('Breakout Radar Warning:', e.message));
    if (activeAutoTrades.length > 0 && (lieDetectorCache.status === 'FAKE_PUMP' || lieDetectorCache.status === 'FAKE_DUMP')) {
      const dirThreatened = lieDetectorCache.status === 'FAKE_PUMP' ? 'BUY' : 'SELL';
      checkEarlyExitShield({
        triggerType: 'USD_LIE',
        directionAgainst: dirThreatened,
        detail: `${lieDetectorCache.label} (${lieDetectorCache.detail || ''})`,
        curPrice: result.cur
      }).catch((e) => console.error('Early-Exit USD Warning:', e.message));
    }
  }

  return { ok: true, ...result, tdCalls: calls, cached: false };
}

// តម្រង Sniper តឹងរ៉ឹង ៧ ចំណុច (V5.2.0-PRO): ជម្រុះសញ្ញា Sideways / Chop / ដេញកំពូល-បាត / ផ្ទុយ News មុនបាញ់
function evaluateStrictSniperGate({ scan, newsStatus, biasObj }) {
  const reasons = [];
  const isBuy = scan.bestDir === 'BUY';
  const isNewsOpposite = (isBuy && biasObj.bias === 'BEARISH') || (!isBuy && biasObj.bias === 'BULLISH');

  if (!newsStatus.postNewsEvent && scan.h1CleanTrend !== scan.bestDir) {
    reasons.push(`H1 នៅតំបន់ច្របូកច្របល់ EMA50–200 (${scan.h1CleanTrend})`);
  }
  if ((isBuy && !scan.m15AlignedUp) || (!isBuy && !scan.m15AlignedDown)) {
    reasons.push(`M15 EMA20/50 មិនទាន់ស្របទិស ${scan.bestDir}`);
  }
  if (scan.scoreGap < MIN_SCORE_DOMINANCE_GAP) {
    reasons.push(`ពិន្ទុ ២ ផ្លូវប្រដំប្រសងគ្នា (Gap ${scan.scoreGap}% < ${MIN_SCORE_DOMINANCE_GAP}%)`);
  }
  if (isBuy && (scan.rsi >= 70 || scan.rsiH1 >= 70)) {
    reasons.push(`RSI Overbought (${scan.rsi}/${scan.rsiH1}) — ហាមដេញ BUY`);
  }
  if (!isBuy && (scan.rsi <= 30 || scan.rsiH1 <= 30)) {
    reasons.push(`RSI Oversold (${scan.rsi}/${scan.rsiH1}) — ហាមដេញ SELL`);
  }
  if (isBuy && scan.emaStretchAtr > MAX_EMA20_STRETCH_ATR) {
    reasons.push(`តម្លៃរត់ឆ្ងាយពី EMA20 (+${scan.emaStretchAtr} ATR) — ចាំ Pullback`);
  }
  if (!isBuy && scan.emaStretchAtr < -MAX_EMA20_STRETCH_ATR) {
    reasons.push(`តម្លៃរត់ឆ្ងាយពី EMA20 (${scan.emaStretchAtr} ATR) — ចាំ Pullback`);
  }
  if ((isBuy && !scan.prevBullConfirm) || (!isBuy && !scan.prevBearConfirm)) {
    reasons.push(`គ្មានទៀន M15 បិទ/ដកកន្ទុយបញ្ជាក់ទិស ${scan.bestDir}`);
  }
  if (isNewsOpposite && !newsStatus.postNewsEvent) {
    reasons.push(`ផ្ទុយទិស Daily News Bias (${biasObj.bias})`);
  }

  return {
    pass: reasons.length === 0,
    reasons,
    primaryReason: reasons[0] || 'OK'
  };
}

// ផ្ទៀងគុណភាពចម្លើយ AI ដោយកូដផ្ទាល់ (ទិសដៅស្រប + SL មានសុវត្ថិភាព + R:R >= 1:1.15)
function validateAiSignalQuality(aiText, expectedDir, curPrice, atr = 5.0) {
  const txt = String(aiText || '');
  const isBuy = expectedDir === 'BUY';

  const dirLineMatch = txt.match(/(?:ទិសដៅ|ណែនាំ)[^\n]{0,40}/i);
  if (dirLineMatch) {
    const dl = dirLineMatch[0];
    if (/SKIP|រង់ចាំ|WAIT|NO\s*TRADE/i.test(dl)) {
      return { ok: false, reason: 'AI ណែនាំឱ្យរង់ចាំ/SKIP', rr1: 0, slDist: 0 };
    }
    if (isBuy && /\bSELL\b/i.test(dl) && !/\bBUY\b/i.test(dl)) {
      return { ok: false, reason: 'ទិសដៅ AI (SELL) ផ្ទុយនឹង Scanner (BUY)', rr1: 0, slDist: 0 };
    }
    if (!isBuy && /\bBUY\b/i.test(dl) && !/\bSELL\b/i.test(dl)) {
      return { ok: false, reason: 'ទិសដៅ AI (BUY) ផ្ទុយនឹង Scanner (SELL)', rr1: 0, slDist: 0 };
    }
  }

  const pbBlockMatch = txt.match(/(?:Pullback\s*(?:\/|\s)?\s*Entry|ចំណុចចូលដៃស្អាត|ចំណុចរង់ចាំ)[^\n]*\n?[^\n]{0,80}/i);
  const pbSearchText = pbBlockMatch ? pbBlockMatch[0] : '';
  const rangeMatch = pbSearchText.match(/\$?(\d{3,5}(?:\.\d+)?)\s*[-–—~]\s*\$?(\d{3,5}(?:\.\d+)?)/);
  const singleMatch = pbSearchText.match(/\$?(\d{3,5}(?:\.\d+)?)/);

  let entry = Number(curPrice) || 0;
  if (rangeMatch) {
    entry = (Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2;
  } else if (singleMatch) {
    entry = Number(singleMatch[1]);
  }

  const slMatch = txt.match(/(?:Safe\s*SL|SL)[^\d$]{0,40}\$?(\d{3,5}(?:\.\d+)?)/i);
  const tp1Match = txt.match(/TP1[^\d$]{0,25}\$?(\d{3,5}(?:\.\d+)?)/i);
  const sl = slMatch ? Number(slMatch[1]) : NaN;
  const tp1 = tp1Match ? Number(tp1Match[1]) : NaN;

  if (!Number.isFinite(entry) || !Number.isFinite(sl) || !Number.isFinite(tp1)) {
    return { ok: false, reason: 'AI មិនបានផ្តល់តម្លៃ Entry/SL/TP1 ច្បាស់លាស់', rr1: 0, slDist: 0 };
  }

  const slSideOk = isBuy ? sl < entry : sl > entry;
  const tp1SideOk = isBuy ? tp1 > entry : tp1 < entry;
  const slDist = +Math.abs(entry - sl).toFixed(2);
  const tp1Dist = +Math.abs(tp1 - entry).toFixed(2);
  const minSl = +Math.max((Number(atr) || 5.0) * 1.05, 4.0).toFixed(2);

  if (!slSideOk || !tp1SideOk) {
    return { ok: false, reason: 'ទីតាំង SL ឬ TP1 ខុសទិសដៅ', rr1: 0, slDist };
  }
  if (slDist < minSl || slDist > 38.0) {
    return { ok: false, reason: `ចម្ងាយ SL ($${slDist}) មិនសមស្រប ($${minSl}–$38)`, rr1: 0, slDist };
  }
  const rr1 = +(tp1Dist / slDist).toFixed(2);
  if (rr1 < MIN_RR_TP1) {
    return { ok: false, reason: `R:R TP1 ទាបពេក (1:${rr1} < 1:${MIN_RR_TP1})`, rr1, slDist };
  }
  return { ok: true, reason: 'OK', rr1, slDist };
}

// ម៉ាស៊ីនស្កេនសញ្ញាល្អៗដោយស្វ័យប្រវត្តិ (V5.2.0-PRO Ultra-Strict Sniper: ច្បាស់ A/A+ ទើបបាញ់ • មិនច្បាស់ SKIP)
async function runAutonomousGoldScanner({ force = false } = {}) {
  if (!ENABLE_AUTO_SCANNER && !force) return { status: 'DISABLED' };
  const kh = getKhParts();
  const now = Date.now();
  const circuit = getDailyCircuit();

  if (!force) {
    if (circuit.manualPaused) {
      autoScanState.lastSummary = '⏸️ ផ្អាកដោយដៃ (/pause — វាយ /resume ដើម្បីបើកវិញ)';
      return { status: 'PAUSED_MANUAL' };
    }
    if (circuit.tripped) {
      autoScanState.lastSummary = `🚨 Circuit Breaker (SL ${circuit.slCount}/${MAX_DAILY_SL_HITS} ថ្ងៃនេះ)`;
      return { status: 'PAUSED_CIRCUIT_BREAKER' };
    }
    const revMin = getRevengeLockRemainingMin();
    if (revMin > 0) {
      autoScanState.lastSummary = `🧊 បង្កកអារម្មណ៍ (នៅសល់ ${revMin} នាទី • /resume ដើម្បីដោះសោ)`;
      return { status: 'PAUSED_REVENGE_LOCK', remainingMin: revMin };
    }
    if (activeAutoTrades.length >= MAX_OPEN_AUTO_TRADES) {
      autoScanState.lastSummary = `⏳ មានដៃកំពុងតាមដានស្រាប់ (${activeAutoTrades.length}/${MAX_OPEN_AUTO_TRADES}) — រង់ចាំបិទសិន`;
      return { status: 'MAX_OPEN_TRADES_WAIT' };
    }
    if (!isGoldMarketOpen(kh)) return { status: 'MARKET_CLOSED' };
    // ផ្អាកតែម៉ោង Daily Rollover (04:00-05:59 KH) ដែលផ្សារមាសប្តូរថ្ងៃ & Spread រីកខ្លាំង
    if (kh.hour >= 4 && kh.hour < 6) {
      autoScanState.lastSummary = '🌙 ផ្អាកម៉ោងប្តូរថ្ងៃ Rollover (04:00-05:59 KH)';
      return { status: 'ROLLOVER_SKIP' };
    }
    const isNightWindow = kh.hour >= 0 && kh.hour < 4;
    if (isNightWindow && !autoScanState.nightSniperEnabled) {
      autoScanState.lastSummary = '😴 បិទ Night Sniper (/nighton ដើម្បីបើកវិញ)';
      return { status: 'NIGHT_SNIPER_OFF' };
    }

    const intervalMs = AUTO_SCAN_INTERVAL_MIN * 60000;
    if (now - autoScanState.lastRunMs < intervalMs) {
      return { status: 'INTERVAL_WAIT' };
    }
  }

  const [newsStatus, biasObj] = await Promise.all([
    checkUsdNewsWindow(),
    refreshDailyNewsBias(false)
  ]);

  if (!force && newsStatus.dangerEvent) {
    autoScanState.lastRunMs = now;
    autoScanState.lastRunKh = kh.shortTime;
    autoScanState.lastSummary = `⛔ ផ្អាកស្កេន (News ប្រអប់ក្រហម: ${newsStatus.dangerEvent.title})`;
    return { status: 'BLOCKED_RED_NEWS', news: newsStatus.dangerEvent.title };
  }

  const scan = await performFullMarketScan('XAU/USD', { force, runRadars: !force });
  if (!force) {
    autoScanState.lastRunMs = now;
    autoScanState.lastRunKh = kh.shortTime;
  }

  if (!scan.ok) {
    if (!force) autoScanState.lastSummary = `⚠️ ស្កេនមិនបាន: ${scan.error}`;
    return { status: 'SCAN_ERROR', error: scan.error };
  }

  autoScanState.lastPrice = scan.cur;
  if (!force) {
    autoScanState.lastAdx = scan.adx;
    autoScanState.lastScore = scan.bestScore;
    autoScanState.lastDir = scan.bestDir;
  }

  const inGoldenHours = isGoldenTradingHour(kh.hour);
  const isNightSniper = kh.hour >= 0 && kh.hour < 4;
  const minAdxRequired = newsStatus.postNewsEvent
    ? (isNightSniper ? 20 : 18)
    : (inGoldenHours ? AUTO_SCAN_ADX_MIN : (isNightSniper ? NIGHT_SCAN_ADX_MIN : ASIAN_SCAN_ADX_MIN));
  const minScoreRequired = inGoldenHours
    ? AUTO_SCAN_MIN_SCORE
    : (isNightSniper ? NIGHT_SCAN_MIN_SCORE : ASIAN_SCAN_MIN_SCORE);

  if (!force && scan.adx < minAdxRequired) {
    autoScanState.lastSummary = `⚪ Sideways (ADX ${scan.adx} < ${minAdxRequired}${isNightSniper ? ' • Night' : ''}) • មិនផ្ញើសញ្ញា`;
    return { status: 'SKIP_SIDEWAYS', adx: scan.adx, score: scan.bestScore };
  }

  if (!force && scan.bestScore < minScoreRequired) {
    autoScanState.lastSummary = `🟡 កំពុងរង់ចាំ (${scan.bestDir} ${scan.bestScore}% < ${minScoreRequired}%${isNightSniper ? ' • Night' : (!inGoldenHours ? ' • Asian' : '')})`;
    return { status: 'SKIP_LOW_SCORE', dir: scan.bestDir, score: scan.bestScore };
  }

  if (!force && autoScanState.lastSignalDir === scan.bestDir && (now - autoScanState.lastSignalMs) < AUTO_SCAN_COOLDOWN_MS) {
    autoScanState.lastSummary = `⏳ Cooldown (${scan.bestDir} ${scan.bestScore}%)`;
    return { status: 'SKIP_COOLDOWN', dir: scan.bestDir, score: scan.bestScore };
  }

  const isNewsOpposite = (scan.bestDir === 'BUY' && biasObj.bias === 'BEARISH') || (scan.bestDir === 'SELL' && biasObj.bias === 'BULLISH');
  const sniperGate = evaluateStrictSniperGate({ scan, newsStatus, biasObj });

  if (!force && STRICT_SNIPER_MODE && !sniperGate.pass) {
    autoScanState.lastSummary = `⏭️ Skip (មិនច្បាស់): ${sniperGate.primaryReason}`;
    return { status: 'SKIP_STRICT_GATE', dir: scan.bestDir, score: scan.bestScore, reason: sniperGate.primaryReason, reasons: sniperGate.reasons };
  }

  const [adrCheck, lieCheck] = await Promise.all([
    getGoldAdrData({ force: false, liveCur: scan.cur }),
    checkUsdLieDetector({ force: false })
  ]);
  const dangerShield = evaluateDangerShield({ dir: scan.bestDir, adr: adrCheck, lie: lieCheck, circuit, kh });

  if (!force && dangerShield.blocked) {
    autoScanState.lastSummary = dangerShield.reason;
    return { status: 'BLOCKED_DANGER_SHIELD', dir: scan.bestDir, reason: dangerShield.reason };
  }
  if (!force && dangerShield.scoreBonus > 0 && scan.bestScore < minScoreRequired + dangerShield.scoreBonus) {
    autoScanState.lastSummary = `🛡️ Defense Mode: រង់ចាំ (${scan.bestDir} ${scan.bestScore}% < ${minScoreRequired + dangerShield.scoreBonus}%)`;
    return { status: 'SKIP_DEFENSE_SCORE', dir: scan.bestDir, score: scan.bestScore };
  }

  let newsConflictTxt = '✅ ស្រប/មិនផ្ទុយ News ប្រចាំថ្ងៃ';
  if (isNewsOpposite) {
    newsConflictTxt = '⚠️ ប្រយ័ត្ន! ផ្ទុយទិស News ប្រចាំថ្ងៃ (បើហានិភ័យខ្ពស់ សូមឱ្យ Grade = SKIP)';
  } else if (biasObj.bias === 'VOLATILE') {
    newsConflictTxt = '⚠️ News ថ្ងៃនេះអង្រួនខ្លាំង (ត្រូវបន្ថយ Lot 50% និងចាំ Pullback)';
  }

  const headlines = await getFinnhubHeadlines('XAUUSD');
  const session = getSessionInfo(kh.hour);
  let calWarning = 'គ្មាន News ប្រអប់ក្រហមក្នុង ១ ម៉ោងខាងមុខទេ';
  if (newsStatus.postNewsEvent) calWarning = `🔥 POST-NEWS MODE: "${newsStatus.postNewsEvent.title}" ចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី`;
  else if (newsStatus.prepEvent) calWarning = `⚠️ មាន News ប្រអប់ក្រហម "${newsStatus.prepEvent.title}" ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត`;
  else if (newsStatus.mediumSoonEvent) calWarning = `🟠 មាន News ប្រអប់ទឹកក្រូច "${newsStatus.mediumSoonEvent.title}" (${newsStatus.mediumSoonEvent.diffMin >= 0 ? 'ក្នុង ' + newsStatus.mediumSoonEvent.diffMin + ' នាទី' : 'ទើបចេញ'})`;

  const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD កម្រិតអាជីពប្រព័ន្ធ THONG 12.5 (SMC + Macro News Filter)។
ប្រព័ន្ធ Render Auto-Scanner ទើបស្កេនឃើញ Setup លើ XAUUSD (M15 + H1)៖
- ទិសដៅស្កេន: ${scan.bestDir} | ពិន្ទុបច្ចេកទេស: ${scan.bestScore}/100
- តម្លៃបច្ចុប្បន្ន: $${scan.cur} | VWAP: $${scan.vwap} | M15 EMA20: $${scan.ema20M15} | H1 EMA50: $${scan.ema50H1} | H1 EMA200: $${scan.ema200}
- ADX(14): ${scan.adx} | RSI M15: ${scan.rsi} | RSI H1: ${scan.rsiH1} | ATR: $${scan.atr}
- FVG លើ/ក្រោម: $${scan.bearFvg} / $${scan.bullFvg} | Sweep: ${scan.sweep}
- កម្រិតប៉ាន់ស្មាន: SL=$${scan.estSl}, TP1=$${scan.estTp1}, TP2=$${scan.estTp2}
- វគ្គទីផ្សារ: ${session.name}
- AI Daily News Bias: ${biasObj.label} (${biasObj.summary})
- ភាពស៊ីគ្នានឹង News: ${newsConflictTxt}
- ប្រតិទិន USD: ${calWarning}
- ព័ត៌មានបន្ទាន់ Finnhub:
${headlines.length ? headlines.join('\n') : 'គ្មាន'}

ច្បាប់តឹងរ៉ឹងបំផុត (ULTRA-STRICT SNIPER MODE — បើមិនច្បាស់ ១០០% ត្រូវដាក់ SKIP ឱ្យបងរង់ចាំ កុំបង្ខំចូលនាំប៉ះ SL!)៖
- ដាក់ Grade: A+ ឬ A តែពេល H1 Trend (${scan.h1CleanTrend}) + M15 EMA + ទៀនបញ្ជាក់ + ADX + News ស្របគ្នាខ្លាំងច្បាស់លាស់ និង TP1 មាន R:R >= 1:1.2 ឡើងទៅ។
- ដាក់ Grade: B+ ឬ SKIP ដោយត្រង់ៗ បើមានចំណុចសង្ស័យណាមួយ (RSI ជ្រុល, នៅចន្លោះ EMA50–200, ឆ្ងាយពី EMA20 ត្រូវចាំ Pullback ឆ្ងាយ, ផ្ទុយ News ឬ R:R មិនស្អាត)!
- សញ្ញាដែលប្រព័ន្ធស្កេនឃើញមានបញ្ហា: ${sniperGate.pass ? '✅ ជាប់តម្រង Sniper ទាំងអស់' : '⚠️ ' + sniperGate.reasons.join(' | ')}
សូមឆ្លើយជាភាសាខ្មែរសុទ្ធខ្លី ស្អាត តាមទម្រង់ខាងក្រោមនេះបេះបិទ៖

⭐ **Grade:** [A+ / A / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
📰 **ភាពស៊ីគ្នានឹង News:** [ស្រប ឬ ប្រយ័ត្ន News + ណែនាំ Lot]

🎯 **ចំណុចចូលដៃស្អាត (Pullback / Entry):**
↳ [តម្លៃជាក់ស្តែង]

🛡️ **ការពារហានិភ័យ (Safe SL):**
↳ [តម្លៃជាក់ស្តែង]

💰 **គោលដៅចំណេញ (Take Profit):**
✅ **TP1:** [តម្លៃងាយប៉ះ]
🚀 **TP2:** [តម្លៃបន្ទាប់]`;

  const aiRes = await callGeminiAuto(prompt);
  if (!aiRes.ok) {
    if (!force) autoScanState.lastSummary = `⚠️ AI Error ពេល Auto-Scan`;
    return { status: 'AI_ERROR', error: aiRes.error };
  }

  const grade = extractGradeFromAi(aiRes.text, 'SKIP');
  const isGradeA = grade === 'A+' || grade === 'A';
  const rrCheck = validateAiSignalQuality(aiRes.text, scan.bestDir, scan.cur, scan.atr);
  const isSkip = STRICT_SNIPER_MODE ? !isGradeA : (grade === 'SKIP' || grade === 'B');
  const rejectedByNight = isNightSniper && !isGradeA;
  const rejectedByDefense = dangerShield.requireGradeA && !isGradeA;

  if ((isSkip || rejectedByNight || rejectedByDefense || !rrCheck.ok) && !force) {
    const why = !isGradeA
      ? `Sniper ទទួលតែ A/A+ (បាន ${grade} → Skip រង់ចាំ)`
      : !rrCheck.ok
        ? `Skip R:R/ទិសដៅ (${rrCheck.reason})`
        : `AI ជម្រុះចោល ${grade}`;
    autoScanState.lastSummary = `⏭️ ${why} (${scan.bestDir} ${scan.bestScore}%)`;
    return { status: !isGradeA ? 'AI_REJECTED_LOW_GRADE' : 'AI_REJECTED_RR', dir: scan.bestDir, score: scan.bestScore, grade, reason: why };
  }

  const manualShouldSkip = force && (!sniperGate.pass || !isGradeA || !rrCheck.ok || dangerShield.blocked);
  const manualSkipReasons = [];
  if (force) {
    if (dangerShield.blocked) manualSkipReasons.push(dangerShield.note || dangerShield.reason);
    if (!sniperGate.pass) manualSkipReasons.push(...sniperGate.reasons.slice(0, 2));
    if (!isGradeA) manualSkipReasons.push(`Grade ${grade} (មិនទាន់ដល់កម្រិត Sniper A/A+)`);
    if (!rrCheck.ok) manualSkipReasons.push(rrCheck.reason);
  }

  const isHalfLot = !!(newsStatus.postNewsEvent || biasObj.bias === 'VOLATILE' || !inGoldenHours || grade === 'B+' || dangerShield.halfLot);
  const lotInfo = computeSafeLotInfo({
    entry: scan.cur,
    sl: scan.estSl,
    aiText: aiRes.text,
    isHalfLot,
    preferAiLevels: true
  });
  const tradeRiskUsd = lotInfo ? lotInfo.riskAmt : getTradeRiskUsd(isHalfLot);

  const canRegisterPb = !manualShouldSkip && isGradeA && rrCheck.ok;
  const registeredPb = canRegisterPb
    ? registerPendingPullback({
        dir: scan.bestDir,
        aiText: aiRes.text,
        curPrice: scan.cur,
        sl: scan.estSl,
        tp1: scan.estTp1,
        tp2: scan.estTp2,
        source: force ? 'Manual /scan' : 'Auto-Scan',
        isHalfLot,
        grade,
        autoActivateTrade: !force,
        atr: scan.atr,
        riskAmtUsd: tradeRiskUsd
      })
    : null;

  if (!force) {
    autoScanState.lastSignalMs = now;
    autoScanState.lastSignalDir = scan.bestDir;
    autoScanState.lastSummary = registeredPb
      ? `🎯 រង់ចាំ Pullback ${scan.bestDir} ($${registeredPb.zoneLow.toFixed(0)}–$${registeredPb.zoneHigh.toFixed(0)})`
      : `✅ បាញ់សញ្ញា ${scan.bestDir} (${scan.bestScore}%) @ $${scan.cur}`;

    // បើ AI ឱ្យចាំ Pullback មិនទាន់បើក Trade Tracker នៅតម្លៃ Market ទេ — ចាំដល់តំបន់ Pullback សិនទើបបើកអូតូ!
    if (ENABLE_AUTO_TRADE_TRACKER && !registeredPb) {
      const lv = extractAiTradeLevels(aiRes.text, scan.bestDir, scan.cur, scan.estSl, scan.estTp1, scan.estTp2);
      activeAutoTrades.push({
        id: `tr_${now}`,
        dir: scan.bestDir,
        entry: lv.entry,
        initialSl: lv.sl,
        sl: lv.sl,
        slDist: +Math.abs(lv.entry - lv.sl).toFixed(2),
        atr: scan.atr,
        tp1: lv.tp1,
        tp2: lv.tp2,
        tp1Hit: false,
        trailingStage: 0,
        peakPrice: lv.entry,
        isHalfLot,
        riskAmtUsd: tradeRiskUsd,
        realizedUsd: 0,
        realizedR: 0,
        earlyExitWarned: [],
        openedMs: now
      });
      if (activeAutoTrades.length > 5) activeAutoTrades.shift();
      scheduleCloudSave('openAutoTrade');
    }
  }

  recordSignalHistory({
    source: force ? '🧪 Manual / Test Scan' : '🤖 Render Auto-Scan',
    symbol: 'XAUUSD',
    tf: 'M15/H1',
    event: `🤖 AI Auto-Scan (${scan.bestDir})`,
    grade,
    prob: `${scan.bestDir} ${scan.bestScore}% (ADX ${scan.adx})`,
    price: scan.cur.toFixed(2),
    summary: aiRes.text
  });

  const line = '━━━━━━━━━━━━━━━━━━';
  const sigIcon = scan.bestDir === 'BUY' ? '🟢' : '🔴';
  const titleLine = force
    ? (manualShouldSkip
        ? `🔍 <b>MANUAL SCAN • 🟡 មិនទាន់ច្បាស់ (គួរ SKIP / រង់ចាំ • NO FOMO)</b>`
        : `🔍 <b>MANUAL SCAN • ✅ ជាប់ SNIPER (${grade} | R:R 1:${rrCheck.rr1})</b>`)
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS SNIPER (${grade}) • XAUUSD</b>`
      : isNightSniper
        ? `🌙 <b>NIGHT SNIPER (${grade}) • XAUUSD</b>`
        : `🎯 <b>SNIPER AUTO-SIGNAL (${grade} | R:R 1:${rrCheck.rr1}) • XAUUSD</b>`;

  const skipWarningLine = (force && manualSkipReasons.length)
    ? `🚫 <b>Sniper ណែនាំឱ្យរង់ចាំ:</b> <i>${escapeHtml(manualSkipReasons.slice(0, 3).join(' • '))}</i>\n`
    : '';

  const msg =
    `${titleLine}\n` +
    `${line}\n` +
    `🟡 <b>គូប្រាក់:</b> <code>XAUUSD (M15 + H1)</code> | H1: <code>${scan.h1CleanTrend}</code>\n` +
    `${sigIcon} <b>សញ្ញា:</b> <b>${scan.bestDir}</b> @ <code>$${scan.cur}</code> (ពិន្ទុ <b>${scan.bestScore}%</b> • Gap <b>${scan.scoreGap}%</b>)\n` +
    `📊 <b>ADX:</b> <code>${scan.adx}</code>  |  <b>RSI:</b> <code>${scan.rsi}/${scan.rsiH1}</code>  |  🤖 <code>${escapeHtml(aiRes.model)}</code>` +
    `${formatSafeLotLine(lotInfo)}\n` +
    `${session.icon} <b>វគ្គ:</b> ${session.name} | 🛡️ <b>Shield:</b> ${escapeHtml(dangerShield.note || dangerShield.reason || '🟢 Normal')}\n` +
    `${skipWarningLine}` +
    `🧭 <b>News Bias:</b> ${escapeHtml(biasObj.label)}\n` +
    `📅 <b>News:</b> ${escapeHtml(calWarning)}\n` +
    `${line}\n` +
    `${formatTgHtml(aiRes.text)}\n` +
    (registeredPb ? `🎯 <i>Auto Pullback Sniper កំពុងតាមដានតំបន់ <code>$${registeredPb.zoneLow.toFixed(2)}–$${registeredPb.zoneHigh.toFixed(2)}</code> ឱ្យបងអូតូ (${PULLBACK_WATCH_HOURS}h)!</i>\n` : '') +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
  return {
    status: 'SIGNAL_SENT',
    dir: scan.bestDir,
    score: scan.bestScore,
    price: scan.cur,
    adx: scan.adx,
    bias: biasObj.bias,
    grade,
    safeLot: lotInfo,
    aiSkipped: isSkip,
    model: aiRes.model
  };
}

// សង្ខេបលទ្ធផលប្រចាំថ្ងៃម៉ោង 23:45–23:59 KH (ចំពេលបិទវគ្គ Golden Hours របស់បង)
async function sendEndOfDayRecap() {
  const kh = getKhParts();
  if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return;
  if (kh.hour !== 23 || kh.min < 45 || sentRecapDates.has(kh.dateKey)) return;

  sentRecapDates.add(kh.dateKey);
  if (sentRecapDates.size > 14) sentRecapDates.clear();
  scheduleCloudSave('eodRecapSent');

  const todayPrefix = kh.logTime.slice(0, 5);
  const todayLogs = signalHistory.filter((s) => String(s.time || '').startsWith(todayPrefix));
  const circuit = getDailyCircuit();
  if (!todayLogs.length && circuit.tpCount === 0 && circuit.slCount === 0) return;

  const wins = todayLogs.filter((s) => s.grade === 'WIN').length;
  const exits = todayLogs.filter((s) => s.grade === 'EXIT').length;
  const tvCount = todayLogs.filter((s) => /TradingView/i.test(s.source) && !/Update/i.test(s.source)).length;
  const tvUpdates = todayLogs.filter((s) => /TradingView\s*Update/i.test(s.source)).length;
  const autoCount = todayLogs.filter((s) => /Render Auto-Scan/i.test(s.source)).length;
  const pbHits = todayLogs.filter((s) => /Pullback Sniper/i.test(s.source)).length;
  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  const nextTxt = newsInfo.nextEvent
    ? `${newsInfo.nextEvent.title} (${newsInfo.nextEvent.khDate} ${newsInfo.nextEvent.khTime} KH)`
    : 'គ្មាន News ធំបន្ទាន់ទេ';

  const pnlLine = ENABLE_AUTO_PNL
    ? `💵 <b>Auto Est. P&amp;L ($${accountConfig.balance} | Risk ${formatRiskConfigBadge()}):</b> <code>${formatPnlBadge(circuit.estPnlUsd, circuit.estPnlR)}</code>\n`
    : '';

  const line = '━━━━━━━━━━━━━━━━━━';
  const msg =
    `🌙 <b>សង្ខេបលទ្ធផលប្រចាំថ្ងៃ (${kh.dateKey})</b>\n` +
    `${line}\n` +
    `📡 សញ្ញាចូលដៃ TV: <b>${tvCount}</b>${tvUpdates ? ` (Update: ${tvUpdates})` : ''} | 🤖 Auto-Scan: <b>${autoCount}</b>${pbHits ? ` | 🎯 PB: <b>${pbHits}</b>` : ''}\n` +
    `🎯 ប៉ះ TP: <b>${wins}</b> | 🛑 ប៉ះ SL: <b>${exits}</b> | ⏳ កំពុងបើក: <b>${activeAutoTrades.length}</b>\n` +
    `${pnlLine}` +
    `🧭 <b>News Bias:</b> ${escapeHtml(dailyNewsBias.label)}\n` +
    `📅 <b>News បន្ទាប់:</b> ${escapeHtml(nextTxt)}\n` +
    `${line}\n` +
    `🛡️ <i>បិទវគ្គ Golden Hours (23:55 KH) — សម្រាកយកកម្លាំង និងការពារដើមទុន!</i>`;

  await sendTelegram(msg);
}

// Self-Healing Watchdog: ដាស់តឿនបង ១ ដងក្នុង Telegram បើកូតា TwelveData ជិតអស់ ឬ AI ជាប់ Error ផ្ទួនៗ
async function checkSystemWatchdog() {
  const kh = getKhParts();
  const calls = getTdCallsCount();
  const line = '━━━━━━━━━━━━━━━━━━';

  if (calls >= 720 && !watchdogNotified.has(`${kh.dateKey}_td720`)) {
    watchdogNotified.add(`${kh.dateKey}_td720`);
    await sendTelegram(
      `⚠️ <b>SYSTEM WATCHDOG • កូតា TwelveData ប្រើអស់ ${calls}/800</b>\n` +
      `${line}\n` +
      `💡 ប្រើកូតាជិតអស់ថ្ងៃនេះ — សូមកាត់បន្ថយការវាយ <code>/scan</code> ឬ <code>/map</code> ញឹកញាប់ ដើម្បីទុកកូតាឱ្យ Auto-Scanner រត់ដល់ចប់យប់នេះ។`
    );
  }

  if (aiConsecutiveFails >= 3 && !watchdogNotified.has(`${kh.dateKey}_ai_fail`)) {
    watchdogNotified.add(`${kh.dateKey}_ai_fail`);
    await sendTelegram(
      `⚠️ <b>SYSTEM WATCHDOG • Gemini AI ជាប់ Error ផ្ទួនៗ</b>\n` +
      `${line}\n` +
      `🔎 <b>មូលហេតុ:</b> <code>${escapeHtml(lastAiError.slice(0, 180))}</code>\n` +
      `🛡️ <i>រ៉ាដា News និង TradingView Webhook នៅតែដើរធម្មតាដោយប្រើប្រព័ន្ធបម្រុង។</i>`
    );
  }

  if (watchdogNotified.size > 30) watchdogNotified.clear();
}

// ================= 4. SMART PARSER, DEDUP, MTF CONFLUENCE & TWELVEDATA =================
function normalizeTf(tf) {
  const t = String(tf || '1H').toUpperCase().replace(/\s+/g, '');
  const map = {
    '1': '1M', 'M1': '1M', '1M': '1M',
    '5': '5M', 'M5': '5M', '5M': '5M',
    '15': '15M', 'M15': '15M', '15M': '15M',
    '30': '30M', 'M30': '30M', '30M': '30M',
    '60': '1H', 'H1': '1H', '1H': '1H',
    '240': '4H', 'H4': '4H', '4H': '4H',
    '1D': '1D', 'D1': '1D', 'D': '1D'
  };
  return map[t] || t;
}

function parseSignalInput(rawBody) {
  let jsonData = null;
  if (rawBody.startsWith('{')) {
    try { jsonData = JSON.parse(rawBody); } catch {}
  }

  if (jsonData) {
    return {
      mode: 'JSON',
      isStatusUpdate: false,
      symbol: canonicalSymbol(jsonData.symbol || 'XAUUSD'),
      tf: normalizeTf(jsonData.tf || '1H'),
      signal: String(jsonData.signal || 'BUY').toUpperCase(),
      price: jsonData.price !== undefined ? String(jsonData.price) : '',
      adx: jsonData.adx !== undefined && jsonData.adx !== '' ? Number(jsonData.adx) : null,
      indSl: jsonData.sl ? String(jsonData.sl) : '',
      indTp1: jsonData.tp1 ? String(jsonData.tp1) : '',
      indTp2: jsonData.tp2 ? String(jsonData.tp2) : '',
      indLot: jsonData.lot ? String(jsonData.lot) : '',
      fakeoutTag: jsonData.fakeout ? String(jsonData.fakeout) : '',
      note: String(jsonData.note || ''),
      rawText: rawBody
    };
  }

  const txt = rawBody || 'XAUUSD THONG V12.8 Signal';
  const symMatch = txt.match(/\b(?:[A-Z0-9_]+:)?(XAUUSD[a-zA-Z0-9._-]*|GOLD[a-zA-Z0-9._-]*|XAGUSD[a-zA-Z0-9.]*|BTCUSD[T]?|ETHUSD[T]?|SOLUSD[T]?|XRPUSD[T]?|BNBUSD[T]?|DOGEUSD[T]?|ADAUSD[T]?|AVAXUSD[T]?|LINKUSD[T]?|ONDOUSD[T]?|EURUSD|GBPUSD|USDJPY|AUDUSD|USDCAD|USDCHF|NZDUSD|US30|NAS100|US100|USTEC|SPX500|GER40|DE40|USOIL|UKOIL|WTI|DXY|[A-Z]{3,5}USD[T]?)\b/i);
  const tfMatch = txt.match(/\b(1m|3m|5m|15m|30m|45m|1h|2h|4h|1d|M1|M5|M15|M30|H1|H4|D1)\b/i);
  const priceMatch = txt.match(/(?:entry|@|price|at)\s*[:=]?\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const adxMatch = txt.match(/adx\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const slMatch = txt.match(/\bsl\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const tp1Match = txt.match(/\btp\s*1\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const tp2Match = txt.match(/\btp\s*2\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const lotMatch = txt.match(/(?:cent\s*lot(?:\s*\([^)]*\))?|lot)\s*[:=]\s*(\d+(?:\.\d+)?)/i);
  const fakeoutMatch = txt.match(/\|\s*((?:Sweep|Warn)\s*:\s*[^|\n]+)/i);

  const isSell = /\b(SELL|SHORT|BEARISH)\b/i.test(txt);
  const isBuy = /\b(BUY|LONG|BULLISH)\b/i.test(txt);
  const signal = isSell && !isBuy ? 'SELL' : isBuy ? 'BUY' : 'ALERT';

  const hasEntryField = /\bentry\s*[:=]/i.test(txt);
  const looksLikeResult = /\b(TP\s*1?\s*(?:100%\s*)?HIT|TP\s*2\s*HIT|HIT\s*TP|REACHED|BREAKEVEN|SL\s*[-–>→]+\s*BE|SL\s*HIT|STOP\s*LOSS\s*HIT|CLOSED|PROFIT\s*TAKEN|EARLY\s*EXIT)\b|ប៉ះ\s*(TP|SL)|កាត់ខាត|យកចំណេញ/i.test(txt);
  const isStatusUpdate = looksLikeResult && !hasEntryField;

  return {
    mode: 'TEXT',
    isStatusUpdate,
    symbol: canonicalSymbol(symMatch ? symMatch[1] : 'XAUUSD'),
    tf: normalizeTf(tfMatch ? tfMatch[1] : '1H'),
    signal,
    price: priceMatch ? priceMatch[1].replace(/,/g, '') : '',
    adx: adxMatch ? Number(adxMatch[1]) : null,
    indSl: slMatch ? slMatch[1].replace(/,/g, '') : '',
    indTp1: tp1Match ? tp1Match[1].replace(/,/g, '') : '',
    indTp2: tp2Match ? tp2Match[1].replace(/,/g, '') : '',
    indLot: lotMatch ? lotMatch[1] : '',
    fakeoutTag: fakeoutMatch ? fakeoutMatch[1].trim() : '',
    note: txt,
    rawText: txt
  };
}

function isDuplicateSignal(symbol, tf, signal) {
  const key = `${canonicalSymbol(symbol)}_${tf}_${signal}`;
  const now = Date.now();
  const prev = recentSignalMap.get(key);
  if (prev && now - prev < DEDUP_COOLDOWN_MS) return true;
  recentSignalMap.set(key, now);
  if (recentSignalMap.size > 100) {
    for (const [k, t] of recentSignalMap.entries()) {
      if (now - t > DEDUP_COOLDOWN_MS) recentSignalMap.delete(k);
    }
  }
  return false;
}

function updateAndGetMtfSummary(symbol, tf, signal, price) {
  const sym = canonicalSymbol(symbol);
  const now = Date.now();
  if (!mtfMemory[sym]) mtfMemory[sym] = {};

  if (signal === 'BUY' || signal === 'SELL') {
    mtfMemory[sym][tf] = { signal, price, timeMs: now, timeKh: getKhParts().shortTime };
  }

  const maxAgeMs = { '4H': 24 * 3600000, '1H': 12 * 3600000, '15M': 4 * 3600000 };
  const tfs = ['4H', '1H', '15M'];
  const active = {};
  const parts = [];

  for (const k of tfs) {
    const rec = mtfMemory[sym][k];
    if (rec && now - rec.timeMs <= (maxAgeMs[k] || 6 * 3600000)) {
      active[k] = rec.signal;
      const ic = rec.signal === 'BUY' ? '🟢' : '🔴';
      parts.push(`${k}: ${ic}${rec.signal}`);
    }
  }

  let verdict = '';
  if (signal === 'BUY' || signal === 'SELL') {
    const higher = [active['4H'], active['1H']].filter(Boolean);
    if (higher.length === 2 && higher[0] === signal && higher[1] === signal) {
      verdict = '🔥 ស្របទិស 4H + 1H (ខ្លាំងបំផុត!)';
    } else if (higher.length >= 1 && higher.every((s) => s === signal)) {
      verdict = '✅ ស្របទិស Timeframe ធំ';
    } else if (higher.length >= 1 && higher.some((s) => s !== signal)) {
      verdict = '⚠️ ប្រយ័ត្នបញ្ច្រាសទិស Timeframe ធំ (Counter-Trend)';
    }
  }

  return { lineText: parts.length > 1 ? parts.join(' | ') : '', verdict };
}

function mapToTwelveDataSymbol(symbol) {
  const s = canonicalSymbol(symbol);
  const map = {
    XAUUSD: 'XAU/USD',
    BTCUSD: 'BTC/USD',
    ETHUSD: 'ETH/USD',
    SOLUSD: 'SOL/USD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY'
  };
  return map[s] || (String(symbol || '').includes('/') ? symbol : null);
}

function mapToTwelveDataInterval(tf) {
  const t = String(tf).toLowerCase().replace(/[^a-z0-9]/g, '');
  const map = {
    '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min',
    '1h': '1h', '4h': '4h', '1d': '1day'
  };
  return map[t] || '1h';
}

async function fetchLiveAdx(symbol, tf) {
  const tdKey = getTwelveDataKey();
  const tdSym = mapToTwelveDataSymbol(symbol);
  if (!tdKey || !tdSym) return null;

  const interval = mapToTwelveDataInterval(tf);
  const cacheKey = `${tdSym}_${interval}`;
  const now = Date.now();
  const cached = adxCacheMap.get(cacheKey);
  if (cached && now - cached.timeMs < ADX_CACHE_MS) return cached.val;

  try {
    const data = await fetchJsonWithTimeout(
      `https://api.twelvedata.com/adx?symbol=${encodeURIComponent(tdSym)}&interval=${interval}&outputsize=1&apikey=${encodeURIComponent(tdKey)}`,
      {},
      5500
    );
    trackTdCalls(1);
    const raw = data?.values?.[0]?.adx;
    const val = raw ? Number(parseFloat(raw).toFixed(1)) : null;
    if (val !== null) adxCacheMap.set(cacheKey, { val, timeMs: now });
    return val;
  } catch (err) {
    console.error('TwelveData ADX Warning:', err.message);
    return null;
  }
}

function getSymbolEmoji(symbol) {
  if (/XAU|GOLD/i.test(symbol)) return '🟡';
  if (/BTC/i.test(symbol)) return '₿';
  if (/ETH|SOL|ONDO|XRP/i.test(symbol)) return '🪙';
  return '💱';
}

// ================= 5. GEMINI AUTO-DISCOVERY + MAX-TOKENS + FALLBACK + QUEUED RETRY =================
function getModelVersion(name) {
  const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
  return m ? parseFloat(`${m[1]}.${m[2] || 0}`) : 0;
}

async function getAvailableGeminiModels(apiKey, forceRefresh = false) {
  if (!forceRefresh && cachedModelsList.length) {
    return cachedModel
      ? [cachedModel, ...cachedModelsList.filter((m) => m !== cachedModel)]
      : [...cachedModelsList];
  }
  try {
    const res = await fetchJsonWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      {},
      8000
    );
    if (!Array.isArray(res?.models)) return [...cachedModelsList];

    const badPattern = /tts|image|audio|embedding|live|vision|aqa|gemma|learnlm|robotics|computer-use|veo|imagen/i;
    const valid = res.models
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((name) => /^gemini-/i.test(name) && !/^gemini-2\.0-flash/i.test(name) && !badPattern.test(name));

    valid.sort((a, b) => {
      const aFlash = /flash/i.test(a) ? 1 : 0;
      const bFlash = /flash/i.test(b) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      const vDiff = getModelVersion(b) - getModelVersion(a);
      if (vDiff !== 0) return vDiff;
      const aLite = /lite/i.test(a) ? 1 : 0;
      const bLite = /lite/i.test(b) ? 1 : 0;
      return aLite - bLite;
    });

    cachedModelsList = valid.slice(0, 5);
    if (cachedModelsList.length && !cachedModel) cachedModel = cachedModelsList[0];
    return [...cachedModelsList];
  } catch (err) {
    console.error('ListModels Error:', err.message);
    return [...cachedModelsList];
  }
}

async function executeGeminiRequest(prompt, inlineData = null, options = {}) {
  const geminiKey = getGeminiKey();
  if (!geminiKey) return { ok: false, error: 'មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ', model: '' };

  const preferred = getPreferredGeminiModel();
  const discovered = await getAvailableGeminiModels(geminiKey);
  const priorityPool = [
    ...(preferred ? [preferred] : []),
    ...(cachedModel ? [cachedModel] : []),
    ...discovered,
    'gemini-2.5-flash'
  ].filter((m) => m && !/^gemini-2\.0-flash/i.test(m));

  const models = Array.from(new Set(priorityPool));

  const safetySettings = [
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
  ];

  const khmerGuard = /RETURN_RAW_JSON_ONLY/.test(prompt)
    ? prompt
    : `${prompt}\n\n[ច្បាប់ភាសាតឹងរ៉ឹង៖ ប្រើភាសាខ្មែរសុទ្ធ ១០០% (អាចលាយពាក្យបច្ចេកទេសអង់គ្លេសដូច FVG, SL, TP, ADR, EMA, R:R បាន) — ហាមដាច់ខាតលាយអក្សរថៃដូច กรอบ ឬ แนวรับ ក្នុងចម្លើយ!]`;
  const parts = [{ text: khmerGuard }];
  if (inlineData && inlineData.data) {
    parts.push({
      inline_data: {
        mime_type: inlineData.mimeType || 'image/jpeg',
        data: inlineData.data
      }
    });
  }
  const timeoutMs = inlineData ? 45000 : GEMINI_TIMEOUT_MS;

  const errList = [];
  for (let idx = 0; idx < models.length; idx++) {
    const model = models[idx];
    try {
      const gRes = await fetchJsonWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            safetySettings,
            generationConfig: {
              maxOutputTokens: Number(options.maxOutputTokens) >= 512 ? Number(options.maxOutputTokens) : GEMINI_MAX_OUTPUT_TOKENS,
              temperature: options.temperature !== undefined ? options.temperature : 0.4
            }
          })
        },
        timeoutMs
      );
      const cand = gRes?.candidates?.[0];
      const txt = cand?.content?.parts?.[0]?.text;
      if (txt) {
        cachedModel = model;
        lastAiError = '';
        lastAiOkKh = getKhParts().shortTime;
        aiConsecutiveFails = 0;
        return { ok: true, text: sanitizeKhmerOutput(txt.trim()), model };
      } else {
        const reason = cand?.finishReason || gRes?.promptFeedback?.blockReason || gRes?.error?.message || 'Empty response';
        errList.push(`[${model}] ${reason}`);
        if (model === cachedModel) cachedModel = '';
      }
    } catch (err) {
      errList.push(`[${model}] ${err.message}`);
      console.error(`Gemini fallback after error (${model}):`, err.message);
      if (model === cachedModel) cachedModel = '';
      if (/429|503|quota|rate|overload|timeout/i.test(err.message) && idx < models.length - 1) {
        await sleep(1800);
      }
    }
  }
  aiConsecutiveFails += 1;
  lastAiError = errList.join(' | ') || 'Gemini request failed';
  return { ok: false, error: lastAiError, model: '' };
}

function callGeminiAuto(prompt, inlineData = null, options = {}) {
  const run = async () => {
    const res = await executeGeminiRequest(prompt, inlineData, options);
    await sleep(900);
    return res;
  };
  const next = aiQueueTail.then(run, run);
  aiQueueTail = next.catch(() => {});
  return next;
}

// ================= CORE TRADINGVIEW SIGNAL PROCESSOR =================
async function processSignal(rawBody, { bypassDedup = false, isTest = false } = {}) {
  const parsed = parseSignalInput(rawBody);
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();
  const session = getSessionInfo(kh.hour);

  console.log(`[TV-WEBHOOK] Parsed: ${parsed.symbol} ${parsed.tf} ${parsed.signal} @ ${parsed.price || 'N/A'} | Update=${parsed.isStatusUpdate} | Lot=${parsed.indLot || 'N/A'} | Fakeout=${parsed.fakeoutTag || 'None'}`);

  // -១. ចាក់សោទទួលតែ XAUUSD ប៉ុណ្ណោះ (មិនលាយ BTC / Crypto / គូប្រាក់ផ្សេង)
  if (!isTest && TV_XAUUSD_ONLY && parsed.symbol !== 'XAUUSD') {
    return {
      status: 'REJECTED_XAUUSD_ONLY',
      symbol: parsed.symbol,
      allowed: 'XAUUSD'
    };
  }

  // ០. សារ Update បន្ទាន់ (TP Hit / SL→BE / Early Exit) → បាញ់ក្នុង ១ វិនាទី (រំលង AI)
  if (parsed.isStatusUpdate) {
    const isUrgentExit = /EARLY\s*EXIT|កាត់ខាត|SL\s*HIT/i.test(parsed.rawText);
    const isWin = /TP|PROFIT|WIN|BE|យកចំណេញ/i.test(parsed.rawText);
    const headerIcon = isUrgentExit ? '🚨' : isWin ? '🎯' : '📌';

    recordSignalHistory({
      source: '📡 TradingView Update',
      symbol: parsed.symbol,
      tf: parsed.tf,
      event: `${headerIcon} TV Update (${parsed.symbol} ${parsed.tf})`,
      grade: isWin ? 'WIN' : isUrgentExit ? 'EXIT' : 'INFO',
      prob: parsed.signal,
      price: parsed.price || '--',
      summary: parsed.rawText
    });

    const msg =
      `${headerIcon} <b>THONG V12.8 PRO • TRADE UPDATE</b>\n` +
      `${line}\n` +
      `${getSymbolEmoji(parsed.symbol)} <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>\n` +
      `📩 ${escapeHtml(parsed.rawText)}\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;
    await sendTelegram(msg);
    return { status: 'OK_UPDATE', symbol: parsed.symbol, tf: parsed.tf };
  }

  // ១. ការពារសារស្ទួន (២ នាទី)
  if (!bypassDedup && isDuplicateSignal(parsed.symbol, parsed.tf, parsed.signal)) {
    return { status: 'SKIPPED_DUPLICATE', symbol: parsed.symbol, tf: parsed.tf, signal: parsed.signal };
  }

  // ២. ឆែក Smart News + Daily News Bias + Finnhub + TwelveData ADX + ADR/USD Shield ព្រមគ្នា
  const [newsStatus, headlines, liveAdx, biasObj, tvAdr, tvLie] = await Promise.all([
    checkUsdNewsWindow(),
    getFinnhubHeadlines(parsed.symbol),
    parsed.adx === null ? fetchLiveAdx(parsed.symbol, parsed.tf) : Promise.resolve(parsed.adx),
    refreshDailyNewsBias(false),
    parsed.symbol === 'XAUUSD' ? getGoldAdrData({ force: false }) : Promise.resolve(null),
    parsed.symbol === 'XAUUSD' ? checkUsdLieDetector({ force: false }) : Promise.resolve(null)
  ]);

  const finalAdx = parsed.adx !== null ? parsed.adx : liveAdx;

  // ៣. ប្លុកមុន News ប្រអប់ក្រហម ១០ នាទី ដល់ ក្រោយ ៣ នាទី
  if (!isTest && newsStatus.dangerEvent) {
    const ev = newsStatus.dangerEvent;
    const timingTxt = ev.diffMin >= 0 ? `នៅសល់ ${ev.diffMin} នាទី` : `ទើបចេញបាន ${Math.abs(ev.diffMin)} នាទី`;
    if (NOTIFY_ON_NEWS_BLOCK) {
      await sendTelegram(
        `⛔ <b>ប្លុកបណ្តោះអាសន្ន (SMART NEWS FILTER)</b>\n` +
        `${line}\n` +
        `📌 ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) • <b>${escapeHtml(parsed.signal)}</b>\n` +
        `📰 News: <b>${escapeHtml(ev.title)}</b> (${timingTxt})\n` +
        `🛡️ <i>ជៀសវាង Spread រីក និងទៀនបោស SL ដំបូង — ក្រោយនាទីទី ៣ Bot នឹងបើកទទួលសញ្ញា Pullback វិញភ្លាម!</i>`
      );
    }
    return { status: 'BLOCKED_SMART_NEWS', news: ev.title, diffMin: ev.diffMin };
  }

  // ៤. ប្លុក Sideways (ADX < 20) + Danger Shield + Revenge Lock / Circuit Breaker
  if (!isTest && !newsStatus.postNewsEvent && finalAdx !== null && !isNaN(finalAdx) && finalAdx < SIDEWAYS_ADX_MIN) {
    if (NOTIFY_ON_SIDEWAYS || NOTIFY_ON_TV_SKIP) {
      await sendTelegram(`⛔ <b>TV SIGNAL FILTERED (Sideways)</b>: ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) • <b>${escapeHtml(parsed.signal)}</b> — ADX = <code>${finalAdx}</code>`);
    }
    return { status: 'BLOCKED_SIDEWAYS', symbol: parsed.symbol, adx: finalAdx };
  }

  const tvCircuit = getDailyCircuit();
  const tvShield = (!isTest && parsed.symbol === 'XAUUSD' && (parsed.signal === 'BUY' || parsed.signal === 'SELL'))
    ? evaluateDangerShield({ dir: parsed.signal, adr: tvAdr, lie: tvLie, circuit: tvCircuit, kh })
    : { blocked: false, halfLot: false, requireGradeA: false, note: '🟢 Normal' };

  if (!isTest && STRICT_SNIPER_MODE && parsed.symbol === 'XAUUSD') {
    const revMin = getRevengeLockRemainingMin();
    const blockReason = tvCircuit.tripped
      ? `Circuit Breaker (SL ${tvCircuit.slCount}/${MAX_DAILY_SL_HITS})`
      : revMin > 0
        ? `Anti-Revenge Lock (${revMin}m)`
        : tvShield.blocked
          ? tvShield.reason
          : '';
    if (blockReason) {
      recordSignalHistory({
        source: '🛡️ TV Skipped',
        symbol: parsed.symbol,
        tf: parsed.tf,
        event: `⏭️ TV Skip (${parsed.signal})`,
        grade: 'SKIP',
        prob: blockReason.slice(0, 40),
        price: parsed.price || '--',
        summary: `ប្លុកសញ្ញា TradingView ដើម្បីការពារដើមទុន: ${blockReason}`
      });
      if (NOTIFY_ON_TV_SKIP) {
        await sendTelegram(
          `🛡️ <b>TV SIGNAL FILTERED • THONG V12.8 (${escapeHtml(parsed.signal)})</b>\n` +
          `${line}\n` +
          `🟡 <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>${parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : ''}\n` +
          `🚫 <b>មូលហេតុ Shield ប្លុក:</b> ${escapeHtml(blockReason)}\n` +
          `${parsed.indSl ? `📌 <i>V12.8 Levels: SL <code>$${escapeHtml(parsed.indSl)}</code>${parsed.indTp1 ? ` | TP1 <code>$${escapeHtml(parsed.indTp1)}</code>` : ''}${parsed.indLot ? ` | Lot <code>${escapeHtml(parsed.indLot)}</code>` : ''}</i>\n` : ''}` +
          `${parsed.fakeoutTag ? `🪤 <b>Fakeout:</b> <code>${escapeHtml(parsed.fakeoutTag)}</code>\n` : ''}` +
          `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
        );
      }
      return { status: 'SKIPPED_SHIELD', symbol: parsed.symbol, reason: blockReason };
    }
  }

  // ៥. MTF Confluence
  const mtf = updateAndGetMtfSummary(parsed.symbol, parsed.tf, parsed.signal, parsed.price);

  // ៦. Gemini AI
  let newsNote = 'គ្មាន News ប្រអប់ក្រហមក្នុង ១ ម៉ោងខាងមុខទេ';
  let extraRule = '';
  if (newsStatus.postNewsEvent) {
    newsNote = `🔥 POST-NEWS MODE: News "${newsStatus.postNewsEvent.title}" ទើបចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី`;
    extraRule = '\n⚠️ ជាម៉ោង Post-News: ផ្តោតលើ Pullback ចូល FVG ក្រោយបោស SL ចប់ ណែនាំបន្ថយ Lot 50% និងយក TP1 ងាយប៉ះ។';
  } else if (newsStatus.prepEvent) {
    newsNote = `🔴 ប្រយ័ត្ន! មាន News ប្រអប់ក្រហម "${newsStatus.prepEvent.title}" ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត`;
  } else if (newsStatus.mediumSoonEvent) {
    newsNote = `🟠 ប្រយ័ត្ន News ប្រអប់ទឹកក្រូច "${newsStatus.mediumSoonEvent.title}" (${newsStatus.mediumSoonEvent.diffMin >= 0 ? 'ក្នុង ' + newsStatus.mediumSoonEvent.diffMin + ' នាទី' : 'ទើបចេញ'})`;
  }

  const newsConflict = (parsed.symbol === 'XAUUSD' && ((parsed.signal === 'BUY' && biasObj.bias === 'BEARISH') || (parsed.signal === 'SELL' && biasObj.bias === 'BULLISH')));

  const indLevels = [
    parsed.indSl ? `SL=${parsed.indSl}` : '',
    parsed.indTp1 ? `TP1=${parsed.indTp1}` : '',
    parsed.indTp2 ? `TP2=${parsed.indTp2}` : '',
    parsed.indLot ? `CentLot=${parsed.indLot}` : ''
  ].filter(Boolean).join(', ');

  const headlinesTxt = headlines.length ? headlines.join('\n') : 'គ្មានព័ត៌មានបន្ទាន់ថ្មី';
  const prompt = `អ្នកជាអ្នកវិភាគទីផ្សារអាជីពប្រព័ន្ធ THONG V12.8 PRO (SMC, Liquidity Sweep, FVG, Trapped Volume Fakeout + Macro News Shield)។
វិភាគសញ្ញា TradingView ខាងក្រោម៖
- គូប្រាក់: ${parsed.symbol} | Timeframe: ${parsed.tf} | សញ្ញា: ${parsed.signal}${parsed.price ? ` @ $${parsed.price}` : ''}
- វគ្គទីផ្សារ: ${session.name} (${session.note})
- ADX: ${finalAdx !== null ? finalAdx : 'N/A'}
- MTF Confluence: ${mtf.lineText || 'ទើបទទួល 1 TF'} ${mtf.verdict ? `(${mtf.verdict})` : ''}
- កម្រិតពី Indicator: ${indLevels || 'គ្មាន'}
- ទិន្នន័យ Fakeout / Trapped Volume (V12.8): ${parsed.fakeoutTag || 'គ្មាន'}
- សារដើមពី Indicator: ${parsed.note}
- ស្ថានភាពប្រតិទិន USD: ${newsNote}
- AI Daily News Bias: ${biasObj.label} (${biasObj.summary})
- ការផ្ទៀង News vs Indicator: ${newsConflict ? '⚠️ ប្រយ័ត្នខ្លាំង! សញ្ញា Indicator ផ្ទុយនឹង News ប្រចាំថ្ងៃ — បើហានិភ័យខ្ពស់ សូមព្រមានឱ្យបន្ថយ Lot ឬ SKIP' : 'ស្រប ឬមិនផ្ទុយ News'}
- ព័ត៌មានបន្ទាន់ Finnhub:
${headlinesTxt}${extraRule}

ច្បាប់តឹងរ៉ឹង (ULTRA-STRICT SNIPER): ដាក់ Grade A+ ឬ A តែពេល Trend + MTF + ADX + News ស្របគ្នាខ្លាំងច្បាស់លាស់ប៉ុណ្ណោះ — បើមានចំណុចសង្ស័យ ផ្ទុយ News ឬជាប់ Warn Trap ត្រូវដាក់ Grade: B+ ឬ SKIP!
សូមឆ្លើយជាភាសាខ្មែរសុទ្ធខ្លី ស្អាត និងធ្វើតាមទម្រង់ Emoji ខាងក្រោមនេះបេះបិទ (មិនបាច់បន្ថែមបុព្វកថាទេ)៖

⭐ **Grade:** [A+ / A / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
💡 [ហេតុផលខ្លី ១ បន្ទាត់ បញ្ជាក់ Trend/MTF/Fakeout/News និង Lot]

🎯 **ចំណុចរង់ចាំ (Pullback / បោស SL):**
↳ [តម្លៃជាក់ស្តែង]

🛡️ **ការពារហានិភ័យ (Safe SL):**
↳ [តម្លៃជាក់ស្តែង និងចំណាំខ្លី]

💰 **គោលដៅចំណេញ (Take Profit):**
✅ **TP1:** [តម្លៃងាយប៉ះ]
🚀 **TP2:** [តម្លៃបន្ទាប់]`;

  const aiRes = await callGeminiAuto(prompt);
  const usedModel = aiRes.model;
  const aiText = aiRes.ok
    ? aiRes.text
    : `⚠️ Gemini AI រវល់បណ្តោះអាសន្ន (${String(aiRes.error).slice(0, 90)})\n💡 បងអាចមើលក្រាហ្វផ្ទាល់តាមសញ្ញា TradingView ខាងលើបាន។`;

  const grade = extractGradeFromAi(aiText, aiRes.ok ? 'SKIP' : 'A');
  const isGradeA = grade === 'A+' || grade === 'A';

  if (!isTest && STRICT_SNIPER_MODE && !isGradeA) {
    recordSignalHistory({
      source: '⏭️ TV Skipped',
      symbol: parsed.symbol,
      tf: parsed.tf,
      event: `⏭️ TV Skip ${parsed.signal} (${grade})`,
      grade: 'SKIP',
      prob: `${parsed.signal} | ADX ${finalAdx !== null ? finalAdx : 'N/A'}`,
      price: parsed.price || '--',
      summary: `AI វាយតម្លៃ ${grade} (មិនទាន់ដល់កម្រិត Sniper A/A+)`
    });
    if (NOTIFY_ON_TV_SKIP) {
      await sendTelegram(
        `⏭️ <b>TV SIGNAL • AI ឱ្យប្រយ័ត្ន (Grade ${escapeHtml(grade)})</b>\n` +
        `${line}\n` +
        `🟡 <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code> • <b>${escapeHtml(parsed.signal)}</b>${parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : ''}\n` +
        `📌 <b>V12.8:</b> SL <code>${escapeHtml(parsed.indSl || 'N/A')}</code> | TP1 <code>${escapeHtml(parsed.indTp1 || 'N/A')}</code>${parsed.indLot ? ` | Lot <code>${escapeHtml(parsed.indLot)}</code>` : ''}\n` +
        `${parsed.fakeoutTag ? `🪤 <b>Fakeout:</b> <code>${escapeHtml(parsed.fakeoutTag)}</code>\n` : ''}` +
        `🤖 <i>Gemini វាយតម្លៃ <b>${escapeHtml(grade)}</b> — គួររង់ចាំ ឬបន្ថយ Lot 50%!</i>\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
    }
    return { status: 'SKIPPED_LOW_GRADE', symbol: parsed.symbol, tf: parsed.tf, grade };
  }

  const isHalfLot = !!(newsStatus.postNewsEvent || biasObj.bias === 'VOLATILE' || newsConflict || tvShield.halfLot);
  const lotInfo = parsed.symbol === 'XAUUSD'
    ? computeSafeLotInfo({ entry: parsed.price, sl: parsed.indSl, aiText, isHalfLot, preferAiLevels: true })
    : null;

  recordSignalHistory({
    source: isTest ? '🧪 Test TV' : '📡 TradingView',
    symbol: parsed.symbol,
    tf: parsed.tf,
    event: `📡 TV ${parsed.symbol} (${parsed.tf})`,
    grade,
    prob: `${parsed.signal}${finalAdx !== null ? ` | ADX ${finalAdx}` : ''}`,
    price: parsed.price || '--',
    summary: aiText
  });

  const symIcon = getSymbolEmoji(parsed.symbol);
  const sigIcon = /SELL|SHORT/i.test(parsed.signal) ? '🔴' : /BUY|LONG/i.test(parsed.signal) ? '🟢' : '⚡';
  const pricePart = parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : '';
  const adxPart = finalAdx !== null ? `📊 <b>ADX:</b> <code>${finalAdx}</code>` : '📊 <b>ADX:</b> <code>Auto</code>';
  const modelPart = usedModel ? `  |  🤖 <code>${escapeHtml(usedModel)}</code>` : '';

  const titleLine = isTest
    ? `🧪 <b>TEST SIGNAL • THONG V12.8 PRO V${VERSION}</b>`
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS MODE • THONG V12.8 PRO</b>`
      : `🏆 <b>THONG V12.8 PRO • AI SIGNAL</b>`;

  let extraLines = `${formatSafeLotLine(lotInfo)}`;
  if (!lotInfo && parsed.indLot) {
    extraLines += `\n🔵 <b>Cent Lot (V12.8):</b> <code>${escapeHtml(parsed.indLot)}</code>`;
  }
  if (parsed.fakeoutTag) {
    const fkIcon = /^Warn/i.test(parsed.fakeoutTag) ? '⚠️' : '🪤';
    extraLines += `\n${fkIcon} <b>Fakeout (V12.8):</b> <code>${escapeHtml(parsed.fakeoutTag)}</code>`;
  }
  extraLines += `\n${session.icon} <b>វគ្គ:</b> ${escapeHtml(session.name)}`;
  if (parsed.symbol === 'XAUUSD') {
    extraLines += `\n🧭 <b>News Bias:</b> ${escapeHtml(biasObj.label)}`;
    if (newsConflict) extraLines += `\n⚠️ <b>ប្រយ័ត្ន:</b> Indicator ផ្ទុយទិស News ប្រចាំថ្ងៃ!`;
  }
  if (mtf.lineText) extraLines += `\n🧭 <b>MTF:</b> ${escapeHtml(mtf.lineText)}`;
  if (mtf.verdict) extraLines += `\n${escapeHtml(mtf.verdict)}`;

  if (newsStatus.postNewsEvent) {
    extraLines += `\n🔥 <b>Post-News:</b> ${escapeHtml(newsStatus.postNewsEvent.title)} (ចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី • បន្ថយ Lot 50%)`;
  } else if (newsStatus.prepEvent) {
    extraLines += `\n🔴 <b>ប្រយ័ត្ន News:</b> ${escapeHtml(newsStatus.prepEvent.title)} (ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត)`;
  } else if (newsStatus.mediumSoonEvent) {
    extraLines += `\n🟠 <b>News ទឹកក្រូច:</b> ${escapeHtml(newsStatus.mediumSoonEvent.title)}`;
  }

  if (parsed.mode === 'TEXT') {
    extraLines += `\n📩 <i>${escapeHtml(parsed.rawText.slice(0, 160))}</i>`;
  }

  const tvPb = (!isTest && parsed.symbol === 'XAUUSD' && grade !== 'SKIP' && (parsed.signal === 'BUY' || parsed.signal === 'SELL'))
    ? registerPendingPullback({
        dir: parsed.signal,
        aiText,
        curPrice: Number(parsed.price) || autoScanState.lastPrice || 0,
        sl: Number(parsed.indSl) || 0,
        tp1: Number(parsed.indTp1) || 0,
        tp2: Number(parsed.indTp2) || 0,
        source: `TV ${parsed.tf}`,
        isHalfLot,
        grade
      })
    : null;

  const msg =
    `${titleLine}\n` +
    `${line}\n` +
    `${symIcon} <b>គូប្រាក់:</b> <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>\n` +
    `${sigIcon} <b>សញ្ញា:</b> <b>${escapeHtml(parsed.signal)}</b>${pricePart}\n` +
    `${adxPart}${modelPart}${extraLines}\n` +
    `${line}\n` +
    `${formatTgHtml(aiText)}\n` +
    (tvPb ? `🎯 <i>Auto Pullback Sniper កំពុងតាមដានតំបន់ <code>$${tvPb.zoneLow.toFixed(2)}–$${tvPb.zoneHigh.toFixed(2)}</code> ឱ្យបងអូតូ!</i>\n` : '') +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);

  return {
    status: 'OK',
    version: VERSION,
    mode: newsStatus.postNewsEvent ? 'POST_NEWS' : 'NORMAL',
    symbol: parsed.symbol,
    tf: parsed.tf,
    adx: finalAdx,
    grade,
    fakeout: parsed.fakeoutTag,
    safeLot: lotInfo,
    newsBias: biasObj.bias,
    model: usedModel
  };
}

// ================= 5.5 V4.7-AUTO PRO TRADING MODULES (ADR + LIQUIDITY MAP + LIE DETECTOR + REVENGE LOCK + GATEKEEPER + VOICE JOURNAL) =================

// មុខងារទី ៦: 🧊 ប្រព័ន្ធបង្កកអារម្មណ៍ពេលចាញ់ (Anti-Revenge Cooldown Lock)
function getRevengeLockRemainingMin() {
  const diff = revengeLock.untilMs - Date.now();
  return diff > 0 ? Math.ceil(diff / 60000) : 0;
}

async function triggerRevengeLock(minutes = REVENGE_LOCK_MINUTES, reason = 'ប៉ះ SL / កាត់ខាត', notifyTg = true) {
  const mins = Math.max(10, Math.min(240, Number(minutes) || REVENGE_LOCK_MINUTES));
  revengeLock = {
    untilMs: Date.now() + mins * 60000,
    reason,
    notifiedUnlock: false
  };
  scheduleCloudSave('revengeLock');
  const unlockKh = getKhParts(new Date(revengeLock.untilMs)).shortTime;
  const line = '━━━━━━━━━━━━━━━━━━';

  if (notifyTg) {
    await sendTelegram(
      `🧊 <b>បើកមុខងារបង្កកអារម្មណ៍ (ANTI-REVENGE LOCK • ${mins} នាទី)</b>\n` +
      `${line}\n` +
      `📌 <b>មូលហេតុ:</b> ${escapeHtml(reason)}\n` +
      `⏳ <b>ដោះសោវិញនៅម៉ោង:</b> <code>${unlockKh} KH</code>\n` +
      `🛡️ <b>សកម្មភាព៖</b> Bot ផ្អាក Auto-Scan បណ្តោះអាសន្ន — សូមផឹកទឹក ងើបចេញពីក្រាហ្វ MT5 មួយភ្លែត កុំបង្កើន Lot សងសឹកផ្សារ រង់ចាំទៀន 1H បន្ទាប់បិទស្អាតសិន!\n` +
      `${line}\n` +
      `<i>(បើអារម្មណ៍ស្ងប់ 100% ហើយ វាយ <code>/resume</code> ដើម្បីដោះសោមុនកំណត់)</i>`
    );
  }
  return { minutes: mins, unlockKh };
}

async function checkRevengeLockExpiry() {
  if (!revengeLock.notifiedUnlock && revengeLock.untilMs > 0 && Date.now() >= revengeLock.untilMs) {
    revengeLock.notifiedUnlock = true;
    revengeLock.untilMs = 0;
    const line = '━━━━━━━━━━━━━━━━━━';
    await sendTelegram(
      `🔓 <b>ផុតម៉ោងបង្កកអារម្មណ៍ហើយ! (COOLDOWN COMPLETE)</b>\n` +
      `${line}\n` +
      `✅ អារម្មណ៍ត្រជាក់ + ទៀនថ្មីស្អាត — Auto-Scanner បើកដំណើរការវិញហើយ!\n` +
      `💡 មុនចូលដៃថ្មី កុំភ្លេចឆែកភ្លើងស្តុប <code>/check BUY/SELL Entry SL</code> ឬ <code>/map</code>។`
    );
  }
}

// មុខងារទី ១: 🔋 រ៉ាដាវាស់ «មាសអស់សាំង» ប្រចាំថ្ងៃ (ADR 14-Day Exhaustion Radar)
async function getGoldAdrData({ force = false, liveCur = null } = {}) {
  const now = Date.now();
  const kh = getKhParts();
  const tdKey = getTwelveDataKey();

  if (tdKey && (force || !adrCache.updatedAt || adrCache.dateKey !== kh.dateKey || now - adrCache.updatedAt > ADR_CACHE_MS)) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=1day&outputsize=18&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`,
        {},
        8500
      );
      if (Array.isArray(data?.values) && data.values.length >= 2) {
        trackTdCalls(1);
        const vals = data.values; // newest first: [0]=today, [1]=yesterday
        const todayBar = vals[0];
        const prevBar = vals[1];
        const past14 = vals.slice(1, 15);
        const ranges = past14.map((b) => Math.abs(parseFloat(b.high) - parseFloat(b.low))).filter((x) => x > 0);
        const adr14 = ranges.length ? ranges.reduce((a, b) => a + b, 0) / ranges.length : 45.0;

        adrCache = {
          updatedAt: now,
          dateKey: kh.dateKey,
          adr14: +adr14.toFixed(2),
          pdh: +parseFloat(prevBar.high).toFixed(2),
          pdl: +parseFloat(prevBar.low).toFixed(2),
          todayOpen: +parseFloat(todayBar.open).toFixed(2),
          todayHigh: +parseFloat(todayBar.high).toFixed(2),
          todayLow: +parseFloat(todayBar.low).toFixed(2),
          todayClose: +parseFloat(todayBar.close).toFixed(2)
        };
      }
    } catch (err) {
      console.error('ADR Fetch Warning:', err.message);
    }
  }

  // អាប់ដេត Today High / Low ភ្លាមៗតាមតម្លៃផ្ទាល់ (Fallback យក todayClose ការពារ $--)
  const cur = liveCur || autoScanState.lastPrice || priceCacheMap.get('XAU/USD')?.price || adrCache.todayClose || null;
  if (cur && adrCache.todayHigh !== null && adrCache.todayLow !== null) {
    if (cur > adrCache.todayHigh) adrCache.todayHigh = +cur.toFixed(2);
    if (cur < adrCache.todayLow) adrCache.todayLow = +cur.toFixed(2);
  }

  const todayRange = (adrCache.todayHigh !== null && adrCache.todayLow !== null)
    ? +(adrCache.todayHigh - adrCache.todayLow).toFixed(2)
    : 0;
  const adr14 = adrCache.adr14 || 45.0;
  const adrPct = Math.round((todayRange / adr14) * 100);
  const remaining = +Math.max(0, adr14 - todayRange).toFixed(2);
  const exhausted = adrPct >= ADR_EXHAUSTION_PCT;
  const moveDir = (cur && adrCache.todayOpen)
    ? (cur >= adrCache.todayOpen ? 'UP' : 'DOWN')
    : 'FLAT';

  const label = exhausted
    ? `🔴 អស់សាំង (${adrPct}% • $${todayRange}/$${adr14})`
    : adrPct >= 75
      ? `🟠 ជិតអស់សាំង (${adrPct}% • $${todayRange}/$${adr14})`
      : `🟢 នៅមានកម្លាំង (${adrPct}% • $${todayRange}/$${adr14})`;

  return {
    ...adrCache,
    cur,
    todayRange,
    adrPct,
    remaining,
    exhausted,
    moveDir,
    label
  };
}

async function checkAdrExhaustionAlert() {
  const kh = getKhParts();
  if (!isGoldMarketOpen(kh)) return { sent: false, reason: 'closed' };
  if (sentAdrAlertDates.has(kh.dateKey)) return { sent: false, reason: 'already_sent' };

  const adr = await getGoldAdrData({ force: false });
  if (!adr.exhausted || !adr.todayHigh) return { sent: false, adrPct: adr.adrPct };

  const displayCur = adr.cur || (await fetchQuickGoldPrice()) || adr.todayClose || null;
  sentAdrAlertDates.add(kh.dateKey);
  if (sentAdrAlertDates.size > 14) sentAdrAlertDates.clear();
  scheduleCloudSave('adrAlertSent');

  const line = '━━━━━━━━━━━━━━━━━━';
  const dirTxt = adr.moveDir === 'UP' ? 'ឡើង' : 'ចុះ';
  await sendTelegram(
    `🔋 <b>ADR EXHAUSTION ALERT • មាសអស់សាំងប្រចាំថ្ងៃហើយ!</b>\n` +
    `${line}\n` +
    `🟡 <b>XAUUSD:</b> <code>$${displayCur ? displayCur.toFixed(2) : '--'}</code>\n` +
    `📊 <b>ប្រើ ADR អស់:</b> <b>${adr.adrPct}%</b> (រត់បាន <code>$${adr.todayRange}</code> / មធ្យម 14 ថ្ងៃ <code>$${adr.adr14}</code>)\n` +
    `📈 <b>High ថ្ងៃនេះ:</b> <code>$${adr.todayHigh}</code>  |  📉 <b>Low ថ្ងៃនេះ:</b> <code>$${adr.todayLow}</code>\n` +
    `${line}\n` +
    `⚠️ <b>ការព្រមានភ្លាមៗ៖</b> មាសរត់${dirTxt}អស់កម្លាំងប្រចាំថ្ងៃហើយ — <b>ហាមដេញ Breakout បន្ត</b> ងាយជាប់កំពូល/បាត! គួរការពារចំណេញ ឬចាំសញ្ញាបកក្បាល (Reversal)។\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, adrPct: adr.adrPct };
}

// មុខងារទី ៣: 🕵️ ម៉ាស៊ីនចាប់កុហកចលនាមាស (DXY / USD Lie Detector — ផ្ទៀង XAUUSD ជាមួយ EUR/USD ការពារ Fake Move)
async function checkUsdLieDetector({ force = false } = {}) {
  const now = Date.now();
  if (!force && lieDetectorCache.updatedAt && now - lieDetectorCache.updatedAt < LIE_DETECTOR_CACHE_MS) {
    return lieDetectorCache;
  }
  const tdKey = getTwelveDataKey();
  if (!tdKey) return lieDetectorCache;

  try {
    const [xauRes, eurRes] = await Promise.all([
      fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=1h&outputsize=5&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`, {}, 7000),
      fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=EUR/USD&interval=1h&outputsize=5&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`, {}, 7000)
    ]);

    if (Array.isArray(xauRes?.values) && xauRes.values.length >= 4 && Array.isArray(eurRes?.values) && eurRes.values.length >= 4) {
      trackTdCalls(2);
      const xNow = parseFloat(xauRes.values[0].close);
      const xOld = parseFloat(xauRes.values[3].close);
      const eNow = parseFloat(eurRes.values[0].close);
      const eOld = parseFloat(eurRes.values[3].close);

      const goldChgPct = +(((xNow - xOld) / xOld) * 100).toFixed(2);
      // EUR/USD ជាទម្ងន់ 57.6% នៃ DXY ដូច្នេះ EUR/USD ចុះ = USD ឡើងខ្លាំង
      const usdChgPct = +(-((eNow - eOld) / eOld) * 100).toFixed(2);

      let status = 'REAL_MOVE';
      let label = '✅ REAL MOVE (ចលនាស្របប្រាក់ដុល្លារ USD)';
      let detail = `មាស 3H: ${goldChgPct >= 0 ? '+' : ''}${goldChgPct}% | USD Index Est: ${usdChgPct >= 0 ? '+' : ''}${usdChgPct}%`;

      if (goldChgPct >= 0.25 && usdChgPct >= 0.10) {
        status = 'FAKE_PUMP';
        label = '🚨 FAKE PUMP / DIVERGENCE (មាសឡើង តែ USD ក៏ឡើងដែរ!)';
        detail = `ប្រយ័ត្នទៀនឡើងបញ្ឆោតបោស SL លើ (Gold +${goldChgPct}% ទល់ USD +${usdChgPct}%)`;
      } else if (goldChgPct <= -0.25 && usdChgPct <= -0.10) {
        status = 'FAKE_DUMP';
        label = '🚨 FAKE DUMP / STOP-HUNT (មាសចុះ តែ USD ក៏ចុះដែរ!)';
        detail = `ប្រយ័ត្នទៀនចុះបោស SL ក្រោមមុនបកឡើង (Gold ${goldChgPct}% ទល់ USD ${usdChgPct}%)`;
      } else if (Math.abs(goldChgPct) < 0.15) {
        status = 'QUIET';
        label = '⚪ ស្ងប់ស្ងាត់ (គ្មានចលនាកុហក)';
      }

      lieDetectorCache = { updatedAt: now, status, label, goldChgPct, usdChgPct, detail };
    }
  } catch (err) {
    console.error('USD Lie Detector Warning:', err.message);
  }
  return lieDetectorCache;
}

// មុខងារទី ២: 🗺️ ផែនទីបោស SL មុនបើកវគ្គ London & New York (Session Liquidity Map)
async function buildSessionLiquidityMap({ force = false } = {}) {
  const tdKey = getTwelveDataKey();
  const kh = getKhParts();
  const [adr, lie] = await Promise.all([
    getGoldAdrData({ force }),
    checkUsdLieDetector({ force })
  ]);

  let asianHigh = null, asianLow = null, londonHigh = null, londonLow = null, curPrice = adr.cur;

  if (tdKey) {
    try {
      const r1h = await fetchJsonWithTimeout(
        `https://api.twelvedata.com/time_series?symbol=XAU/USD&interval=1h&outputsize=36&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`,
        {},
        8000
      );
      if (Array.isArray(r1h?.values) && r1h.values.length) {
        trackTdCalls(1);
        curPrice = parseFloat(r1h.values[0].close);
        for (const bar of r1h.values) {
          const dtMs = new Date(String(bar.datetime).replace(' ', 'T') + 'Z').getTime();
          if (isNaN(dtMs)) continue;
          const bKh = getKhParts(new Date(dtMs));
          if (bKh.dateKey !== kh.dateKey) continue;
          const hi = parseFloat(bar.high);
          const lo = parseFloat(bar.low);
          if (bKh.hour >= 6 && bKh.hour <= 13) {
            asianHigh = asianHigh === null ? hi : Math.max(asianHigh, hi);
            asianLow = asianLow === null ? lo : Math.min(asianLow, lo);
          } else if (bKh.hour >= 14 && bKh.hour <= 18) {
            londonHigh = londonHigh === null ? hi : Math.max(londonHigh, hi);
            londonLow = londonLow === null ? lo : Math.min(londonLow, lo);
          }
        }
      }
    } catch (err) {
      console.error('Liquidity Map 1H Warning:', err.message);
    }
  }

  const fmt = (v) => (v !== null && v !== undefined && !isNaN(v)) ? `$${Number(v).toFixed(2)}` : 'N/A';
  const asianStatus = (curPrice && asianHigh && asianLow)
    ? (curPrice > asianHigh ? '🟢 បំបែក/បោស Asian High ហើយ' : curPrice < asianLow ? '🔴 បំបែក/បោស Asian Low ហើយ' : '🟡 កំពុងរត់ក្នុងប្រអប់ Asian (ប្រយ័ត្នបោសលើ-ក្រោម)')
    : 'រង់ចាំទិន្នន័យវគ្គ Asian';

  lastLiquidityMap = {
    updatedKh: kh.shortTime,
    curPrice,
    asianHigh,
    asianLow,
    londonHigh,
    londonLow,
    pdh: adr.pdh,
    pdl: adr.pdl,
    todayHigh: adr.todayHigh,
    todayLow: adr.todayLow,
    adr,
    lie,
    asianStatus,
    fmt
  };
  return lastLiquidityMap;
}

async function sendSessionLiquidityMap({ title = '🗺️ ផែនទីបោស SL មាស (SESSION LIQUIDITY MAP)', force = false, includeAiBrief = false } = {}) {
  const m = await buildSessionLiquidityMap({ force });
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';
  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  const nextNewsTxt = newsInfo.nextEvent
    ? `${newsInfo.nextEvent.title} (${newsInfo.nextEvent.khDate} ${newsInfo.nextEvent.khTime})`
    : 'គ្មាន News ប្រអប់ក្រហមបន្ទាន់';

  // បង្រួមផែនការ Anti-FOMO របស់ AI ចូលជាមួយផែនទីបោស SL មុនបើកវគ្គ London (13:40) & NY (18:40) ក្នុង ១ សារតែម្តង
  let aiPlanBlock = '';
  if (includeAiBrief) {
    const scan = await performFullMarketScan('XAU/USD', { force: false, runRadars: false });
    const biasObj = await refreshDailyNewsBias(false);
    const techNote = scan.ok
      ? `H1=${scan.h1CleanTrend}, ADX=${scan.adx}, RSI M15/H1=${scan.rsi}/${scan.rsiH1}, EMA20=$${scan.ema20M15}, BearFVG=$${scan.bearFvg}, BullFVG=$${scan.bullFvg}`
      : 'តាមតម្លៃបច្ចុប្បន្ន';
    const ai = await callGeminiAuto(
      `អ្នកជាអ្នកវិភាគមាស Anti-FOMO មុនបើកវគ្គធំ (${title})។ ទិន្នន័យ៖ តម្លៃ=${m.fmt(m.curPrice)}, Asian=${m.fmt(m.asianHigh)}/${m.fmt(m.asianLow)}, PDH/PDL=${m.fmt(m.pdh)}/${m.fmt(m.pdl)}, ADR=${m.adr.adrPct}%, USD=${m.lie.status}, NewsBias=${biasObj.bias}, ${techNote}។
ឆ្លើយខ្លី ៣ បន្ទាត់ជាភាសាខ្មែរសុទ្ធ (មិនបាច់បុព្វកថា):
🧭 **ផែនការវគ្គនេះ:** [🔴 ផ្តោតតែ SELL / 🟢 ផ្តោតតែ BUY / 🟡 រក្សាដៃស្អាត NO FOMO]
🔴 **តំបន់ចាំ SELL លើ:** [តម្លៃជាក់ស្តែង] | 🟢 **តំបន់ចាំ BUY ក្រោម:** [តម្លៃជាក់ស្តែង]
🧘 **ចំណាំ Anti-FOMO:** [ការព្រមានខ្លី ១ បន្ទាត់មុនវគ្គបើក]`
    );
    if (ai.ok) {
      aiPlanBlock = `${line}\n🧠 <b>ផែនការ ANTI-FOMO មុនបើកវគ្គ:</b>\n${formatTgHtml(ai.text)}\n`;
    }
  }

  const londonLine = m.londonHigh ? `🇬🇧 <b>London High / Low:</b> <code>${m.fmt(m.londonHigh)}</code> / <code>${m.fmt(m.londonLow)}</code>\n` : '';
  const msg =
    `<b>${escapeHtml(title)}</b>\n` +
    `${line}\n` +
    `💰 <b>តម្លៃមាសផ្ទាល់:</b> <code>${m.fmt(m.curPrice)}</code>\n` +
    `🌏 <b>Asian High (SL លើ):</b> <code>${m.fmt(m.asianHigh)}</code>\n` +
    `🌏 <b>Asian Low (SL ក្រោម):</b> <code>${m.fmt(m.asianLow)}</code>\n` +
    `└ <i>${m.asianStatus}</i>\n` +
    `${londonLine}` +
    `📆 <b>កំពូល–បាតម្សិលមិញ (PDH / PDL):</b> <code>${m.fmt(m.pdh)}</code> / <code>${m.fmt(m.pdl)}</code>\n` +
    `${line}\n` +
    `🔋 <b>ADR ប្រចាំថ្ងៃ:</b> ${m.adr.label}\n` +
    `🕵️ <b>USD Lie Detector:</b> ${m.lie.label}\n` +
    `└ <i>${escapeHtml(m.lie.detail || 'ធម្មតា')}</i>\n` +
    `📅 <b>News បន្ទាប់:</b> ${escapeHtml(nextNewsTxt)}\n` +
    `${aiPlanBlock}` +
    `${line}\n` +
    `💡 <i>ទៀនដើមវគ្គ London/NY ចូលចិត្តរត់ទៅបោស Asian High/Low មុនរត់ទិសពិត — រង់ចាំបោសចប់សិនចាំចូលដៃ!</i>\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
  return { ok: true, map: m };
}

async function checkScheduledSessionLiquidityMap() {
  const kh = getKhParts();
  if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return;

  // 1:40 PM - 1:59 PM KH (មុនបើកវគ្គ London — បង្រួម Liquidity Map + Anti-FOMO Plan ក្នុង ១ សារ)
  const londonKey = `${kh.dateKey}_LONDON`;
  if (kh.hour === 13 && kh.min >= 40 && !sentSessionMapKeys.has(londonKey)) {
    sentSessionMapKeys.add(londonKey);
    scheduleCloudSave('sessionMapLondon');
    await sendSessionLiquidityMap({ title: '🇬🇧 ផែនទីបោស SL + ANTI-FOMO មុនបើកវគ្គ LONDON (14:00 KH)', force: true, includeAiBrief: true });
  }

  // 6:40 PM - 6:59 PM KH (មុនបើកវគ្គ New York — បង្រួម Liquidity Map + Anti-FOMO Plan ក្នុង ១ សារ)
  const nyKey = `${kh.dateKey}_NY`;
  if (kh.hour === 18 && kh.min >= 40 && !sentSessionMapKeys.has(nyKey)) {
    sentSessionMapKeys.add(nyKey);
    scheduleCloudSave('sessionMapNy');
    await sendSessionLiquidityMap({ title: '🇺🇸 ផែនទីបោស SL + ANTI-FOMO មុនបើកវគ្គ NEW YORK (19:00 KH)', force: true, includeAiBrief: true });
  }

  if (sentSessionMapKeys.size > 20) sentSessionMapKeys.clear();
}

// មុខងារទី ៤: 🚦 ភ្លើងស្តុបឆែក ៥ វិនាទីមុនចុច Order (/check BUY 3775 3763)
async function handlePreTradeCheck(args) {
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();
  const dir = String(args[0] || '').toUpperCase();
  if (dir !== 'BUY' && dir !== 'SELL') {
    return sendTelegram(
      `🚦 <b>របៀបប្រើភ្លើងស្តុបឆែកមុនចុចដៃ (Pre-Trade Gatekeeper)៖</b>\n` +
      `• <code>/check BUY 3775 3763</code> (ទិសដៅ + Entry + SL)\n` +
      `• <code>/check SELL 3790</code> (ប្រើតម្លៃបច្ចុប្បន្នជា Entry + SL 3790)`
    );
  }

  await sendTelegram(`🚦 <i>កំពុងឆែកភ្លើងស្តុប ៥ ចំណុចសម្រាប់ <b>${dir} XAUUSD</b>...</i>`);

  const [scan, newsStatus, biasObj, adr, lie] = await Promise.all([
    performFullMarketScan('XAU/USD', { force: false }),
    checkUsdNewsWindow({ cacheOnly: false }),
    refreshDailyNewsBias(false),
    getGoldAdrData({ force: false }),
    checkUsdLieDetector({ force: false })
  ]);

  let entry = 0, sl = 0;
  if (args.length >= 3) {
    entry = cleanNum(args[1]);
    sl = cleanNum(args[2]);
  } else if (args.length === 2) {
    entry = scan.ok ? scan.cur : (await fetchQuickGoldPrice() || 0);
    sl = cleanNum(args[1]);
  } else {
    entry = scan.ok ? scan.cur : (await fetchQuickGoldPrice() || 0);
    const estDist = scan.ok ? Math.max(scan.atr * 1.7, 6) : 10;
    sl = dir === 'BUY' ? +(entry - estDist).toFixed(2) : +(entry + estDist).toFixed(2);
  }

  if (!Number.isFinite(entry) || !Number.isFinite(sl) || entry <= 0 || sl <= 0) {
    return sendTelegram(`⚠️ តួលេខ Entry ឬ SL មិនត្រឹមត្រូវទេ — សូមវាយ <code>/check BUY 3775 3763</code>`);
  }

  const slValidSide = dir === 'BUY' ? sl < entry : sl > entry;
  const slDist = +Math.abs(entry - sl).toFixed(2);
  const atr = scan.ok ? scan.atr : 6.0;
  const minSafeSl = +Math.max(atr * 1.15, 4.5).toFixed(2);

  let score = 0;
  let hardStop = false;
  let forceCaution = false;
  const cautionReasons = [];
  const checks = [];

  // ១. ពិនិត្យចម្ងាយ SL ធៀបនឹង ATR
  if (!slValidSide) {
    hardStop = true;
    checks.push(`🔴 <b>1. SL ខុសផ្នែក៖</b> ${dir} តែ SL ($${sl}) នៅបញ្ច្រាសពី Entry ($${entry})!`);
  } else if (slDist < minSafeSl) {
    checks.push(`🔴 <b>1. SL ខ្លីពេក ($${slDist}):</b> តិចជាង ATR (${minSafeSl}) ងាយត្រូវកន្ទុយបោស!`);
  } else if (slDist > 30) {
    checks.push(`🟡 <b>1. SL ធំ ($${slDist}):</b> ត្រូវកាត់ Lot តូចតាមហានិភ័យ`);
    score += 0.5;
  } else {
    checks.push(`🟢 <b>1. SL ល្អ ($${slDist}):</b> ធំជាង ATR ($${atr}) មានសុវត្ថិភាព`);
    score += 1;
  }

  // ២. ពិនិត្យ Trend 1H + ADX + News Bias
  const trendOk = scan.ok ? ((dir === 'BUY' && scan.h1Trend === 'UP') || (dir === 'SELL' && scan.h1Trend === 'DOWN')) : true;
  const biasConflict = (dir === 'BUY' && biasObj.bias === 'BEARISH') || (dir === 'SELL' && biasObj.bias === 'BULLISH');
  if (scan.ok && scan.isSideways && !newsStatus.postNewsEvent) {
    forceCaution = true;
    cautionReasons.push(`Sideways ADX ${scan.adx} < 20`);
    checks.push(`🔴 <b>2. ផ្សារ Sideways (ADX ${scan.adx} &lt; 20):</b> គ្មាន Trend ច្បាស់`);
  } else if (!trendOk || biasConflict) {
    checks.push(`🟡 <b>2. ប្រយ័ត្នបញ្ច្រាស៖</b> H1=${scan.ok ? scan.h1Trend : 'N/A'} | News Bias=${biasObj.bias}`);
    score += 0.5;
  } else {
    checks.push(`🟢 <b>2. ស្របទិស៖</b> H1=${scan.ok ? scan.h1Trend : 'N/A'} (ADX ${scan.ok ? scan.adx : '--'}) | News=${biasObj.bias}`);
    score += 1;
  }

  // ៣. ពិនិត្យ News Shield
  if (newsStatus.dangerEvent) {
    hardStop = true;
    checks.push(`🔴 <b>3. ជាប់ News ក្រហម៖</b> ${escapeHtml(newsStatus.dangerEvent.title)} — ហាមចូល!`);
  } else if (newsStatus.postNewsEvent) {
    checks.push(`🟡 <b>3. Post-News Mode:</b> ${escapeHtml(newsStatus.postNewsEvent.title)} (កាត់ Lot 50%)`);
    score += 0.5;
  } else if (newsStatus.prepEvent) {
    checks.push(`🟡 <b>3. ជិត News ក្រហម៖</b> ក្នុង ${newsStatus.prepEvent.diffMin} នាទី (${escapeHtml(newsStatus.prepEvent.title)})`);
    score += 0.5;
  } else {
    checks.push(`🟢 <b>3. News ស្អាត៖</b> គ្មាន News ប្រអប់ក្រហមក្នុង ១ ម៉ោង`);
    score += 1;
  }

  // ៤. ពិនិត្យ ADR អស់សាំង + USD Lie Detector
  const chasingExhausted = adr.exhausted && ((dir === 'BUY' && adr.moveDir === 'UP') || (dir === 'SELL' && adr.moveDir === 'DOWN'));
  const lieAgainst = (dir === 'BUY' && lie.status === 'FAKE_PUMP') || (dir === 'SELL' && lie.status === 'FAKE_DUMP');
  if (chasingExhausted || lieAgainst) {
    checks.push(`🔴 <b>4. ADR / USD ព្រមាន៖</b> ADR ${adr.adrPct}% | ${lie.status}`);
  } else if (adr.adrPct >= 80) {
    checks.push(`🟡 <b>4. ADR ជិតពេញ (${adr.adrPct}%):</b> ${lie.label}`);
    score += 0.5;
  } else {
    checks.push(`🟢 <b>4. កម្លាំងមាស &amp; USD ល្អ៖</b> ADR ${adr.adrPct}% | ${lie.status}`);
    score += 1;
  }

  // ៥. ពិនិត្យ Anti-Revenge Lock & Circuit Breaker
  const lockMin = getRevengeLockRemainingMin();
  const circuit = getDailyCircuit();
  if (lockMin > 0) {
    hardStop = true;
    checks.push(`🔴 <b>5. ជាប់បង្កកអារម្មណ៍៖</b> នៅសល់ ${lockMin} នាទី (${escapeHtml(revengeLock.reason)})`);
  } else if (circuit.tripped) {
    hardStop = true;
    checks.push(`🔴 <b>5. Circuit Breaker៖</b> ប៉ះ SL ${circuit.slCount}/${MAX_DAILY_SL_HITS} ថ្ងៃនេះ — គួរឈប់ត្រេត!`);
  } else {
    checks.push(`🟢 <b>5. ចិត្តសាស្ត្រ &amp; វិន័យ៖</b> ស្អាត (SL ថ្ងៃនេះ ${circuit.slCount}/${MAX_DAILY_SL_HITS})`);
    score += 1;
  }

  // ពិនិត្យម៉ោងយប់ជ្រៅ (Off-Hours 00:00 - 05:59 KH)
  const isOffHours = kh.hour >= 0 && kh.hour < 6;
  if (isOffHours) {
    forceCaution = true;
    cautionReasons.push('ម៉ោងយប់ជ្រៅ 00:00–06:00 KH');
    checks.push(`🟡 <b>ម៉ោងផ្សារ៖</b> យប់ជ្រៅ (${kh.shortTime} KH • Spread រីក / Volume តិច — គួររង់ចាំ)`);
  }

  let lightHeader = '';
  let isHalfLot = false;
  let finalVerdict = 'GO';
  if (hardStop || score <= 2) {
    lightHeader = `🔴 <b>STOP (ភ្លើងក្រហម — ហាមចូលដៃ!)</b> • ពិន្ទុ <b>${score}/5</b>`;
    isHalfLot = true;
    finalVerdict = 'STOP';
  } else if (score < 4 || forceCaution) {
    const capNote = (score >= 4 && cautionReasons.length) ? ` — ទម្លាក់ដោយសារ ${escapeHtml(cautionReasons.join(' + '))}` : '';
    lightHeader = `🟡 <b>CAUTION (ភ្លើងលឿង — រង់ចាំ ឬកាត់ Lot 50%)</b> • ពិន្ទុ <b>${score}/5</b>${capNote}`;
    isHalfLot = true;
    finalVerdict = 'CAUTION';
  } else {
    lightHeader = `🟢 <b>GO (ភ្លើងបៃតង — អាចចូលបានតាមវិន័យ!)</b> • ពិន្ទុ <b>${score}/5</b>`;
    finalVerdict = 'GO';
  }

  const lotInfo = slValidSide ? computeSafeLotInfo({ entry, sl, isHalfLot }) : null;
  const tp1 = slValidSide ? (dir === 'BUY' ? +(entry + slDist * 1.2).toFixed(2) : +(entry - slDist * 1.2).toFixed(2)) : 0;
  const tp2 = slValidSide ? (dir === 'BUY' ? +(entry + slDist * 2.2).toFixed(2) : +(entry - slDist * 2.2).toFixed(2)) : 0;

  const msg =
    `🚦 <b>PRE-TRADE GATEKEEPER • ឆែក ៥ វិនាទី</b>\n` +
    `${line}\n` +
    `${lightHeader}\n` +
    `🟡 <b>គម្រោង:</b> <b>${dir}</b> @ <code>$${entry.toFixed(2)}</code> | SL: <code>$${sl.toFixed(2)}</code> (ចម្ងាយ <code>$${slDist}</code>)` +
    `${slValidSide ? `\n🎯 <b>TP ណែនាំ:</b> TP1 <code>$${tp1}</code> (1.2R) | TP2 <code>$${tp2}</code> (2.2R)` : ''}` +
    `${formatSafeLotLine(lotInfo)}\n` +
    `${line}\n` +
    checks.join('\n') +
    `\n${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
  return { ok: true, score, hardStop, forceCaution, verdict: finalVerdict };
}

// ================= 5.6 CLOUD BACKUP (GITHUB GIST ONLY • ZERO RACE CONDITION) & PRO AUTO MODULES =================

function getCloudBackupProvider() {
  if (!ENABLE_CLOUD_BACKUP) return 'disabled';
  if (getGithubToken() && getGithubGistId()) return 'github-gist';
  return 'none';
}

function buildCloudSnapshot() {
  return {
    version: VERSION,
    savedAt: Date.now(),
    savedKh: getKhParts().timeStr,
    activeAutoTrades: activeAutoTrades.slice(0, 5),
    pendingPullbacks: pendingPullbacks.slice(0, 6),
    signalHistory: signalHistory.slice(0, MAX_SIGNAL_HISTORY),
    dailyCircuit: getDailyCircuit(),
    revengeLock,
    nightSniperEnabled: autoScanState.nightSniperEnabled,
    accountConfig,
    tdDailyCalls,
    mtfMemory,
    dailyNewsBias,
    dedupState: {
      sentBriefDates: Array.from(sentBriefDates).slice(-14),
      sentRecapDates: Array.from(sentRecapDates).slice(-14),
      sentAdrAlertDates: Array.from(sentAdrAlertDates).slice(-14),
      sentSessionMapKeys: Array.from(sentSessionMapKeys).slice(-20),
      sentSweepKeys: Array.from(sentSweepKeys).slice(-40),
      sentBreakoutKeys: Array.from(sentBreakoutKeys).slice(-30),
      sentFridayCloseDates: Array.from(sentFridayCloseDates).slice(-12),
      sentSundayRoadmapDates: Array.from(sentSundayRoadmapDates).slice(-12),
      sentWeeklyReportKeys: Array.from(sentWeeklyReportKeys).slice(-12),
      notifiedNewsIds: Array.from(notifiedNewsIds).slice(-100),
      sentPostNewsVerdictIds: Array.from(sentPostNewsVerdictIds).slice(-100)
    }
  };
}

async function saveCloudState(reason = 'auto', { force = false } = {}) {
  const provider = getCloudBackupProvider();
  cloudBackupState.provider = provider;
  if (provider !== 'github-gist') {
    return { ok: false, provider, reason: 'not_configured' };
  }
  if (!force && !cloudRestoreSucceeded) {
    return { ok: false, provider, reason: 'waiting_initial_restore' };
  }

  const snapshot = buildCloudSnapshot();
  const kh = getKhParts();
  try {
    await fetchJsonWithTimeout(
      `https://api.github.com/gists/${encodeURIComponent(getGithubGistId())}`,
      {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${getGithubToken()}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'THONG-PRO-BOT'
        },
        body: JSON.stringify({
          files: {
            'thong-bot-state.json': { content: JSON.stringify(snapshot, null, 2) }
          }
        })
      },
      9000
    );
    cloudBackupState.lastSyncKh = kh.shortTime;
    cloudBackupState.lastError = '';
    return { ok: true, provider, reason, savedKh: kh.shortTime };
  } catch (err) {
    cloudBackupState.lastError = err.message;
    console.error('Cloud Backup Save Warning (github-gist):', err.message);
    return { ok: false, provider, error: err.message };
  }
}

function scheduleCloudSave(reason = 'update') {
  if (getCloudBackupProvider() !== 'github-gist') return;
  if (!cloudRestoreSucceeded) return;
  if (cloudSaveTimer) clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => {
    cloudSaveTimer = null;
    saveCloudState(reason).catch(() => {});
  }, 5000);
}

function restoreSetFromArray(targetSet, arr, maxLen = 50) {
  if (!Array.isArray(arr)) return;
  targetSet.clear();
  for (const item of arr.slice(-maxLen)) {
    if (item !== null && item !== undefined) targetSet.add(String(item));
  }
}

async function restoreCloudState() {
  const provider = getCloudBackupProvider();
  cloudBackupState.provider = provider;
  if (provider !== 'github-gist') {
    cloudRestoreCompleted = true;
    cloudRestoreSucceeded = true;
    return { ok: false, provider, reason: 'not_configured' };
  }

  const kh = getKhParts();
  try {
    const gist = await fetchJsonWithTimeout(
      `https://api.github.com/gists/${encodeURIComponent(getGithubGistId())}`,
      {
        headers: {
          'Authorization': `Bearer ${getGithubToken()}`,
          'Accept': 'application/vnd.github+json',
          'User-Agent': 'THONG-PRO-BOT'
        }
      },
      9000
    );
    const fileObj = gist?.files?.['thong-bot-state.json'] || Object.values(gist?.files || {})[0];
    let data = null;
    if (fileObj && fileObj.content && fileObj.content.trim()) {
      try { data = JSON.parse(fileObj.content); } catch {}
    }

    let restored = 0;
    if (data && typeof data === 'object') {
      if (Array.isArray(data.activeAutoTrades)) {
        activeAutoTrades.length = 0;
        activeAutoTrades.push(...data.activeAutoTrades.slice(0, 5));
        restored += activeAutoTrades.length;
      }
      if (Array.isArray(data.signalHistory)) {
        signalHistory.length = 0;
        signalHistory.push(...data.signalHistory.slice(0, MAX_SIGNAL_HISTORY));
        restored += signalHistory.length;
      }
      if (Array.isArray(data.pendingPullbacks)) {
        const nowMs = Date.now();
        pendingPullbacks.length = 0;
        pendingPullbacks.push(...data.pendingPullbacks.filter((p) => p && p.expiresMs > nowMs).slice(0, 6));
        restored += pendingPullbacks.length;
      }
      if (data.dailyCircuit && data.dailyCircuit.dateKey === kh.dateKey) {
        dailyCircuit = { ...getDailyCircuit(), ...data.dailyCircuit };
      } else if (data.dailyCircuit && typeof data.dailyCircuit.manualPaused === 'boolean') {
        dailyCircuit.manualPaused = data.dailyCircuit.manualPaused;
      }
      if (data.revengeLock && data.revengeLock.untilMs > Date.now()) {
        revengeLock = data.revengeLock;
      }
      if (typeof data.nightSniperEnabled === 'boolean') {
        autoScanState.nightSniperEnabled = data.nightSniperEnabled;
      }
      if (data.accountConfig && Number(data.accountConfig.balance) > 0) {
        const restoredBal = +Number(data.accountConfig.balance).toFixed(2);
        const restoredRiskUsd = Number(data.accountConfig.riskUsd) > 0
          ? +Number(data.accountConfig.riskUsd).toFixed(2)
          : getDefaultRiskUsd();
        const restoredRiskMode = data.accountConfig.riskMode === 'PERCENT' ? 'PERCENT' : 'FIXED_USD';
        accountConfig = {
          balance: restoredBal,
          riskPct: Number(data.accountConfig.riskPct) > 0 && Number(data.accountConfig.riskPct) <= 20
            ? +Number(data.accountConfig.riskPct).toFixed(2)
            : getDefaultRiskPct(),
          riskUsd: restoredRiskUsd,
          riskMode: restoredRiskMode,
          updatedKh: data.accountConfig.updatedKh || kh.shortTime
        };
      }
      if (data.tdDailyCalls && data.tdDailyCalls.dateKey === kh.dateKey && Number.isFinite(Number(data.tdDailyCalls.count))) {
        tdDailyCalls = { dateKey: kh.dateKey, count: Math.max(tdDailyCalls.count, Number(data.tdDailyCalls.count)) };
      }
      if (data.mtfMemory && typeof data.mtfMemory === 'object') {
        Object.assign(mtfMemory, data.mtfMemory);
      }
      if (data.dailyNewsBias && data.dailyNewsBias.updatedAt && (Date.now() - data.dailyNewsBias.updatedAt) < NEWS_BIAS_REFRESH_MS) {
        dailyNewsBias = { ...dailyNewsBias, ...data.dailyNewsBias };
      }
      if (data.dedupState && typeof data.dedupState === 'object') {
        const d = data.dedupState;
        restoreSetFromArray(sentBriefDates, d.sentBriefDates, 14);
        restoreSetFromArray(sentRecapDates, d.sentRecapDates, 14);
        restoreSetFromArray(sentAdrAlertDates, d.sentAdrAlertDates, 14);
        restoreSetFromArray(sentSessionMapKeys, d.sentSessionMapKeys, 20);
        restoreSetFromArray(sentSweepKeys, d.sentSweepKeys, 40);
        restoreSetFromArray(sentBreakoutKeys, d.sentBreakoutKeys, 30);
        restoreSetFromArray(sentFridayCloseDates, d.sentFridayCloseDates, 12);
        restoreSetFromArray(sentSundayRoadmapDates, d.sentSundayRoadmapDates, 12);
        restoreSetFromArray(sentWeeklyReportKeys, d.sentWeeklyReportKeys, 12);
        restoreSetFromArray(notifiedNewsIds, d.notifiedNewsIds, 100);
        restoreSetFromArray(sentPostNewsVerdictIds, d.sentPostNewsVerdictIds, 100);
      }
    }

    cloudRestoreCompleted = true;
    cloudRestoreSucceeded = true;
    cloudBackupState.lastRestoreKh = kh.shortTime;
    cloudBackupState.restoredCount = restored;
    cloudBackupState.lastError = '';
    console.log(`Cloud Backup Restored (github-gist): ${activeAutoTrades.length} trades, ${pendingPullbacks.length} pullbacks, ${signalHistory.length} signals, TD=${tdDailyCalls.count}`);
    return { ok: true, provider, restored, trades: activeAutoTrades.length, pullbacks: pendingPullbacks.length };
  } catch (err) {
    cloudRestoreCompleted = true;
    cloudRestoreSucceeded = false;
    cloudBackupState.lastError = err.message;
    console.error('Cloud Backup Restore Warning (github-gist):', err.message);
    return { ok: false, provider, error: err.message };
  }
}

async function ensureCloudRestored() {
  if (!cloudReadyPromise) {
    cloudReadyPromise = restoreCloudState().catch((err) => {
      cloudRestoreCompleted = true;
      cloudRestoreSucceeded = false;
      return { ok: false, error: err.message };
    });
  }
  return cloudReadyPromise;
}

// មុខងារថ្មីទី ២: 🎯 Auto Liquidity Sweep Sniper (ដាស់តឿនអូតូពេលទៀន M15 បោស Asian High/Low ឬ PDH/PDL រួចបិទចូលប្រអប់វិញ)
async function checkAutoLiquiditySweep(scanResult) {
  if (!ENABLE_SWEEP_SNIPER || !scanResult || !scanResult.prevM15) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  const now = Date.now();
  if (!isGoldMarketOpen(kh)) return { sent: false, reason: 'closed' };
  if (kh.hour >= 4 && kh.hour < 6) return { sent: false, reason: 'rollover' };
  if (now - lastSweepAlertMs < SWEEP_COOLDOWN_MS) return { sent: false, reason: 'cooldown' };

  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  if (newsInfo.dangerEvent) return { sent: false, reason: 'red_news' };

  const c = scanResult.prevM15; // ប្រើទៀន M15 ដែលបិទរួច (100% Non-Repaint)
  const atr = Math.max(scanResult.atr || 5.0, 2.5);
  const upperWick = c.high - Math.max(c.open, c.close);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  const minWick = atr * 0.25;

  const highLevels = [];
  if (kh.hour >= 14 && scanResult.asianHigh) highLevels.push({ key: 'ASIAN_HIGH', name: 'Asian High', price: scanResult.asianHigh });
  if (adrCache.pdh) highLevels.push({ key: 'PDH', name: 'PDH (កំពូលម្សិលមិញ)', price: adrCache.pdh });

  const lowLevels = [];
  if (kh.hour >= 14 && scanResult.asianLow) lowLevels.push({ key: 'ASIAN_LOW', name: 'Asian Low', price: scanResult.asianLow });
  if (adrCache.pdl) lowLevels.push({ key: 'PDL', name: 'PDL (បាតម្សិលមិញ)', price: adrCache.pdl });

  let hitSweep = null;

  for (const lv of highLevels) {
    const uniqKey = `${kh.dateKey}_${lv.key}`;
    if (sentSweepKeys.has(uniqKey)) continue;
    if (c.high > lv.price + 0.5 && c.close < lv.price - 0.3 && upperWick >= minWick) {
      hitSweep = { ...lv, uniqKey, side: 'BEAR', peak: c.high, close: c.close };
      break;
    }
  }

  if (!hitSweep) {
    for (const lv of lowLevels) {
      const uniqKey = `${kh.dateKey}_${lv.key}`;
      if (sentSweepKeys.has(uniqKey)) continue;
      if (c.low < lv.price - 0.5 && c.close > lv.price + 0.3 && lowerWick >= minWick) {
        hitSweep = { ...lv, uniqKey, side: 'BULL', peak: c.low, close: c.close };
        break;
      }
    }
  }

  if (!hitSweep) return { sent: false, reason: 'no_sweep' };

  sentSweepKeys.add(hitSweep.uniqKey);
  if (sentSweepKeys.size > 40) sentSweepKeys.clear();
  lastSweepAlertMs = now;

  const isBear = hitSweep.side === 'BEAR';
  const line = '━━━━━━━━━━━━━━━━━━';
  const dirLabel = isBear ? '🔴 បោស SL លើ (BEARISH SWEEP / JUDAS SWING)' : '🟢 បោស SL ក្រោម (BULLISH SWEEP / STOP-HUNT)';
  const watchTxt = isBear
    ? `ទៀន M15 បាញ់ឡើងបោស <b>${escapeHtml(hitSweep.name)} ($${hitSweep.price.toFixed(2)})</b> ដល់ <code>$${hitSweep.peak.toFixed(2)}</code> រួចដកកន្ទុយបិទចុះមកវិញត្រង់ <code>$${hitSweep.close.toFixed(2)}</code> — <b>តាមដានឱកាសបកក្បាល SELL!</b>`
    : `ទៀន M15 ទម្លាក់ចុះបោស <b>${escapeHtml(hitSweep.name)} ($${hitSweep.price.toFixed(2)})</b> ដល់ <code>$${hitSweep.peak.toFixed(2)}</code> រួចដកកន្ទុយបិទឡើងមកវិញត្រង់ <code>$${hitSweep.close.toFixed(2)}</code> — <b>តាមដានឱកាសបកក្បាល BUY!</b>`;
  const slRef = isBear ? +(hitSweep.peak + 2.5).toFixed(2) : +(hitSweep.peak - 2.5).toFixed(2);
  const checkCmd = `/check ${isBear ? 'SELL' : 'BUY'} ${scanResult.cur.toFixed(0)} ${slRef.toFixed(0)}`;

  recordSignalHistory({
    source: '🎯 Sweep Sniper',
    symbol: 'XAUUSD',
    tf: 'M15',
    event: `🎯 ${isBear ? 'Bear' : 'Bull'} Sweep (${hitSweep.name})`,
    grade: 'A',
    prob: `Peak $${hitSweep.peak.toFixed(2)}`,
    price: scanResult.cur.toFixed(2),
    summary: `${hitSweep.name} $${hitSweep.price.toFixed(2)} ត្រូវបោសរួចបិទចូលប្រអប់វិញ`
  });

  await sendTelegram(
    `🎯 <b>AUTO LIQUIDITY SWEEP SNIPER • XAUUSD (M15)</b>\n` +
    `${line}\n` +
    `⚡ <b>${dirLabel}</b>\n` +
    `📌 ${watchTxt}\n` +
    `💰 <b>តម្លៃបច្ចុប្បន្ន:</b> <code>$${scanResult.cur.toFixed(2)}</code> | <b>RSI:</b> <code>${scanResult.rsi}</code> | <b>ADX:</b> <code>${scanResult.adx}</code>\n` +
    `🛡️ <b>SL យោងផុតកន្ទុយបោស:</b> <code>$${slRef.toFixed(2)}</code>\n` +
    `💡 <i>វាយ <code>${checkCmd}</code> ដើម្បីឆែកភ្លើងស្តុប ៥ ចំណុចមុនចុចដៃ!</i>\n` +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, sweep: hitSweep };
}

// មុខងារថ្មីទី ៣: ⚡ Flash Spike / Crash Radar (រ៉ាដាចាប់មាសលោតខ្លាំង >= $13 ក្នុង ១៥ នាទី ក្រៅប្រតិទិន News)
async function checkFlashSpikeRadar(scanResult) {
  if (!ENABLE_FLASH_RADAR || !scanResult || !scanResult.lastM15) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  const now = Date.now();
  if (!isGoldMarketOpen(kh)) return { sent: false, reason: 'closed' };
  if (kh.hour >= 4 && kh.hour < 6) return { sent: false, reason: 'rollover' };
  if (now - lastFlashAlertMs < FLASH_SPIKE_COOLDOWN_MS) return { sent: false, reason: 'cooldown' };

  // រំលងបើកំពុងនៅក្នុងម៉ោង Red News ប្រតិទិន (ព្រោះយើងដឹងមុនហើយ)
  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  if (newsInfo.dangerEvent || newsInfo.postNewsEvent) return { sent: false, reason: 'scheduled_news' };

  const curBar = scanResult.lastM15;
  const prevBar = scanResult.prevM15 || curBar;
  const curDelta = curBar.close - curBar.open;
  const prevDelta = prevBar.close - prevBar.open;

  let chosenDelta = 0;
  let chosenRange = 0;
  if (Math.abs(curDelta) >= FLASH_SPIKE_USD) {
    chosenDelta = curDelta;
    chosenRange = curBar.high - curBar.low;
  } else if (Math.abs(prevDelta) >= FLASH_SPIKE_USD) {
    chosenDelta = prevDelta;
    chosenRange = prevBar.high - prevBar.low;
  } else {
    return { sent: false, reason: 'normal_volatility' };
  }

  lastFlashAlertMs = now;
  const isUp = chosenDelta > 0;
  const adr = await getGoldAdrData({ force: false, liveCur: scanResult.cur });
  const line = '━━━━━━━━━━━━━━━━━━';

  recordSignalHistory({
    source: '⚡ Flash Radar',
    symbol: 'XAUUSD',
    tf: 'M15',
    event: `⚡ Flash ${isUp ? 'Spike' : 'Crash'} (${isUp ? '+' : '-'}$${Math.abs(chosenDelta).toFixed(1)})`,
    grade: 'NEWS',
    prob: `Range $${chosenRange.toFixed(1)}`,
    price: scanResult.cur.toFixed(2),
    summary: `មាសលោតខ្លាំងក្រៅប្រតិទិន ${isUp ? '+' : '-'}$${Math.abs(chosenDelta).toFixed(2)} ក្នុង ១៥ នាទី`
  });

  await sendTelegram(
    `⚡ <b>FLASH ${isUp ? 'SPIKE (ស្ទុះខ្លាំង)' : 'CRASH (ដាំក្បាលខ្លាំង)'} RADAR • ក្រៅប្រតិទិន!</b>\n` +
    `${line}\n` +
    `${isUp ? '🚀' : '📉'} <b>XAUUSD លោត ${isUp ? '+' : '-'}$${Math.abs(chosenDelta).toFixed(2)}</b> ក្នុង ១៥ នាទី (ប្រវែងទៀន <code>$${chosenRange.toFixed(2)}</code>)\n` +
    `💰 <b>តម្លៃផ្ទាល់:</b> <code>$${scanResult.cur.toFixed(2)}</code> | <b>ADR:</b> ${adr.label}\n` +
    `${line}\n` +
    `🛡️ <b>ការព្រមានបន្ទាន់៖</b> អាចមានព័ត៌មានភូមិសាស្ត្រនយោបាយ/ត្រីឆ្លាមបោស SL ភ្លាមៗ — <b>ហាមដេញទៀនតាមភ្លាម!</b> ពិនិត្យ SL អော်ឌ័រចាស់ ឬវាយ <code>/news</code> ឆែកមូលហេតុសិន។\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );

  await checkEarlyExitShield({
    triggerType: 'FLASH_MOVE',
    directionAgainst: isUp ? 'SELL' : 'BUY',
    detail: `មាសលោត ${isUp ? '+' : '-'}$${Math.abs(chosenDelta).toFixed(2)} ក្នុង ១៥ នាទី ផ្ទុយទិសដៃកំពុងបើក!`,
    curPrice: scanResult.cur
  });

  return { sent: true, delta: +chosenDelta.toFixed(2), range: +chosenRange.toFixed(2) };
}

// មុខងារថ្មីទី ៤: 📰 Auto Post-News Actual Verdict (រ៉ាដាតួលេខ News ពិតភ្លាមក្រោយប្រកាស ២–១៨ នាទី)
function parseEcoNumber(val) {
  if (val === null || val === undefined) return NaN;
  const s = String(val).trim().replace(/,/g, '');
  if (!s) return NaN;
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*([KMB%])?/i);
  if (!m) return NaN;
  let num = parseFloat(m[1]);
  const unit = (m[2] || '').toUpperCase();
  if (unit === 'K') num *= 1e3;
  else if (unit === 'M') num *= 1e6;
  else if (unit === 'B') num *= 1e9;
  return num;
}

function evaluateActualVsForecast(ev) {
  const act = parseEcoNumber(ev.actual);
  const fc = parseEcoNumber(ev.forecast || ev.previous);
  if (isNaN(act) || isNaN(fc)) return { known: false, dir: 'NEUTRAL', goldTag: '🟡 រង់ចាំតួលេខ' };
  const diff = act - fc;
  if (Math.abs(diff) < 1e-6) return { known: true, dir: 'NEUTRAL', goldTag: '🟡 ស្មើការរំពឹងទុក (ញ័រ ២ ផ្លូវ)' };

  // Normal (CPI, NFP, Fed Rate, GDP, Retail Sales): Actual > Forecast => USD ខ្លាំង => មាសចុះ (BEAR)
  // Inverse (Unemployment Rate, Jobless Claims): Actual > Forecast => USD ខ្សោយ => មាសឡើង (BULL)
  const usdStrong = ev.rule === 'inverse' ? diff < 0 : diff > 0;
  return usdStrong
    ? { known: true, dir: 'BEAR', goldTag: '🔴 គាបមាសចុះ (USD ខ្លាំង)' }
    : { known: true, dir: 'BULL', goldTag: '🟢 គាំទ្រមាសឡើង (USD ខ្សោយ)' };
}

async function checkPostNewsActualVerdict({ forceTest = false } = {}) {
  if (!ENABLE_POST_NEWS_VERDICT && !forceTest) return { sent: false, reason: 'disabled' };
  const now = Date.now();
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';

  let events = calendarCache.events;
  let targetGroup = null;

  if (forceTest) {
    events = await getUsdEconomicNews({ force: true });
    const highList = events.filter((e) => e.impact === 'High');
    const pastHigh = highList.filter((e) => e.timeMs <= now).slice(-1);
    const pick = pastHigh.length ? pastHigh : highList.slice(0, 1);
    if (!pick.length) return { sent: false, reason: 'no_high_events' };
    targetGroup = { timeMs: pick[0].timeMs, items: pick };
  } else {
    const due = events.filter((ev) => {
      if (ev.impact !== 'High' || sentPostNewsVerdictIds.has(ev.id)) return false;
      const elapsedMin = (now - ev.timeMs) / 60000;
      return elapsedMin >= 2 && elapsedMin <= POST_NEWS_VERDICT_MAX_MIN;
    });
    if (!due.length) return { sent: false, reason: 'none_due' };

    // Refresh ប្រតិទិន ១ ដងដើម្បីទាញតួលេខ Actual ថ្មីបំផុត
    const freshEvents = await getUsdEconomicNews({ force: true });
    const firstMs = due[0].timeMs;
    const grouped = freshEvents.filter((ev) =>
      ev.impact === 'High' &&
      !sentPostNewsVerdictIds.has(ev.id) &&
      Math.abs(ev.timeMs - firstMs) <= 5 * 60000
    );
    if (!grouped.length) return { sent: false, reason: 'none_after_refresh' };

    const elapsedMin = (now - firstMs) / 60000;
    const hasAnyActual = grouped.some((e) => String(e.actual || '').trim() !== '');
    // បើទើបនាទីទី 2-6 ហើយតួលេខ Actual មិនទាន់ចូលប្រតិទិនទេ រង់ចាំវដ្តបន្ទាប់សិន
    if (!hasAnyActual && elapsedMin < 7) {
      return { sent: false, reason: 'waiting_actual_publish', elapsedMin: Math.round(elapsedMin) };
    }
    targetGroup = { timeMs: firstMs, items: grouped };
  }

  if (!forceTest) {
    targetGroup.items.forEach((ev) => sentPostNewsVerdictIds.add(ev.id));
    if (sentPostNewsVerdictIds.size > 120) sentPostNewsVerdictIds.clear();
  }

  const [curPrice, headlines] = await Promise.all([
    fetchQuickGoldPrice(),
    getFinnhubHeadlines('XAUUSD')
  ]);

  let bullVotes = 0, bearVotes = 0;
  const rows = targetGroup.items.map((ev) => {
    const evalRes = evaluateActualVsForecast(ev);
    if (evalRes.dir === 'BULL') bullVotes += 1;
    if (evalRes.dir === 'BEAR') bearVotes += 1;
    const actTxt = ev.actual ? `<code>${escapeHtml(ev.actual)}</code>` : '<i>រង់ចាំ/សេចក្តីថ្លែងការណ៍</i>';
    return `• <b>${escapeHtml(ev.title)}</b>\n  └ Actual: ${actTxt} | Fc: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>\n  └ ${evalRes.goldTag}`;
  });

  let verdictLine = bullVotes > bearVotes
    ? '🟢 <b>សាលក្រមតួលេខពិត៖ គាំទ្រមាសឡើង (Bullish Gold)</b>'
    : bearVotes > bullVotes
      ? '🔴 <b>សាលក្រមតួលេខពិត៖ គាបមាសចុះ (Bearish Gold)</b>'
      : '🟡 <b>សាលក្រមតួលេខពិត៖ លាយឡំ / តាមការរំពឹងទុក (ប្រយ័ត្នបោស ២ ផ្លូវ)</b>';

  // បើគ្មានតួលេខ Actual ក្នុងប្រតិទិន (ដូច FOMC Statement / Press Conference) ឱ្យ Gemini ជួយវិភាគពី Finnhub ២ បន្ទាត់
  let aiExtra = '';
  if (bullVotes === 0 && bearVotes === 0) {
    const evNames = targetGroup.items.map((e) => e.title).join(', ');
    const ai = await callGeminiAuto(
      `ព្រឹត្តិការណ៍ USD ប្រអប់ក្រហម "${evNames}" ទើបចេញផ្សាយ។ តម្លៃមាសបច្ចុប្បន្ន $${curPrice || 'N/A'}។ ព័ត៌មាន Finnhub ចុងក្រោយ:\n${headlines.join('\n')}\nសរសេរ ២ បន្ទាត់ខ្លីជាភាសាខ្មែរសុទ្ធ៖ ១) ផលប៉ះពាល់លើមាស (ឡើង/ចុះ/ញ័រខ្លាំង) ២) ការណែនាំ Post-News Pullback។`
    );
    if (ai.ok) aiExtra = `\n${line}\n🤖 <b>AI Post-News Verdict:</b>\n${formatTgHtml(ai.text)}`;
  }

  recordSignalHistory({
    source: forceTest ? '🧪 Test Verdict' : '📰 Post-News Verdict',
    symbol: 'XAUUSD',
    tf: 'NEWS',
    event: `📰 Actual: ${targetGroup.items[0].title}`,
    grade: 'NEWS',
    prob: bullVotes > bearVotes ? 'BULLISH GOLD' : bearVotes > bullVotes ? 'BEARISH GOLD' : 'MIXED',
    price: curPrice ? curPrice.toFixed(2) : '--',
    summary: targetGroup.items.map((e) => `${e.title}: Act=${e.actual || 'N/A'} vs Fc=${e.forecast || '-'}`).join(' | ')
  });

  await sendTelegram(
    `${forceTest ? '🧪 ' : '📰 '}<b>POST-NEWS ACTUAL VERDICT • លទ្ធផល NEWS ពិត!</b>\n` +
    `${line}\n` +
    `${verdictLine}\n` +
    `💰 <b>តម្លៃមាសបច្ចុប្បន្ន:</b> <code>${curPrice ? '$' + curPrice.toFixed(2) : 'N/A'}</code>\n` +
    `${line}\n` +
    rows.join('\n') +
    `${aiExtra}\n` +
    `${line}\n` +
    `🔥 <i>POST-NEWS MODE បើកហើយ — ចាំទៀន M15 បិទស្ងប់ + Pullback ចូល FVG ហើយកាត់ Lot 50%!</i>\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, bullVotes, bearVotes, count: targetGroup.items.length };
}

// មុខងារថ្មីទី ៥: 📊 Weekly AI Coach Report (របាយការណ៍សរុបប្រចាំសប្តាហ៍រៀងរាល់ព្រឹកថ្ងៃសៅរ៍ 08:00-10:59 KH + /weekly)
async function sendWeeklyAiCoachReport({ force = false } = {}) {
  if (!ENABLE_WEEKLY_COACH && !force) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  if (!force) {
    if (kh.dayOfWeek !== 6 || kh.hour < 8 || kh.hour > 10 || sentWeeklyReportKeys.has(kh.dateKey)) {
      return { sent: false, reason: 'not_time' };
    }
    sentWeeklyReportKeys.add(kh.dateKey);
    if (sentWeeklyReportKeys.size > 12) sentWeeklyReportKeys.clear();
    scheduleCloudSave('weeklyCoachSent');
  }

  const weekAgoMs = Date.now() - 7 * 24 * 3600000;
  const weekSignals = signalHistory.filter((s) => (s.timeMs || 0) >= weekAgoMs);

  const botWins = weekSignals.filter((s) => s.grade === 'WIN').length;
  const botLosses = weekSignals.filter((s) => s.grade === 'EXIT').length;
  const tvSigs = weekSignals.filter((s) => /TradingView/i.test(s.source) && !/Update/i.test(s.source)).length;
  const autoSigs = weekSignals.filter((s) => /Render Auto-Scan/i.test(s.source)).length;
  const pbSigs = weekSignals.filter((s) => /Pullback Sniper/i.test(s.source)).length;
  const sweepSigs = weekSignals.filter((s) => /Sweep Sniper/i.test(s.source)).length;
  const botWr = (botWins + botLosses) > 0 ? Math.round((botWins / (botWins + botLosses)) * 100) : 0;
  const botEstPnlUsd = +weekSignals.reduce((acc, s) => acc + (Number.isFinite(Number(s.pnlUsd)) ? Number(s.pnlUsd) : 0), 0).toFixed(2);
  const botEstPnlR = +weekSignals.reduce((acc, s) => acc + (Number.isFinite(Number(s.pnlR)) ? Number(s.pnlR) : 0), 0).toFixed(2);

  let aiCoachTxt = 'ℹ️ មិនទាន់មានទិន្នន័យសញ្ញាគ្រប់គ្រាន់ក្នុងសប្តាហ៍នេះទេ — រង់ចាំសប្តាហ៍ក្រោយ Bot នឹងបូកសរុប និងវិភាគជូនអូតូ!';
  if (weekSignals.length > 0) {
    const sampleSigs = weekSignals.slice(0, 15)
      .map((s) => `- [${s.time}] ${s.event} (${s.grade}) @ $${s.price} | ${s.prob}`)
      .join('\n');
    const prompt = `អ្នកជាគ្រូបង្វឹកត្រេតមាសអាជីពប្រចាំសប្តាហ៍ (Weekly AI Trading Coach)។ វិភាគលទ្ធផល ៧ ថ្ងៃចុងក្រោយរបស់ប្រព័ន្ធ Bot៖
- សញ្ញា: TV=${tvSigs}, Auto-Scan=${autoSigs}, Pullback=${pbSigs}, Sweep=${sweepSigs}
- លទ្ធផល: TP=${botWins} | SL=${botLosses} (Win Rate ${botWr}%) | Auto Est. P&L=${formatPnlBadge(botEstPnlUsd, botEstPnlR)} (Balance $${accountConfig.balance}, Risk ${formatRiskConfigBadge()})
- កំណត់ត្រាចុងក្រោយ:
${sampleSigs}

សរសេរដំបូន្មានខ្លី ៣ ចំណុចស្អាតជាភាសាខ្មែរសុទ្ធ (មិនបាច់បុព្វកថា):
1️⃣ **ចំណុចខ្លាំងសប្តាហ៍នេះ:** [...]
2️⃣ **ចំណុចត្រូវប្រយ័ត្ន:** [...]
3️⃣ **ផែនការវិន័យសប្តាហ៍ក្រោយ:** [...]`;

    const ai = await callGeminiAuto(prompt, null, { maxOutputTokens: 3072 });
    if (ai.ok) aiCoachTxt = formatTgHtml(ai.text);
  }

  const line = '━━━━━━━━━━━━━━━━━━';
  await sendTelegram(
    `${force ? '🧪 ' : '📊 '}<b>WEEKLY AI COACH REPORT • សង្ខេបប្រចាំសប្តាហ៍ (${kh.dateKey})</b>\n` +
    `${line}\n` +
    `🤖 <b>ប្រព័ន្ធ Bot (៧ ថ្ងៃ):</b> TV: <b>${tvSigs}</b> | Auto: <b>${autoSigs}</b> | PB: <b>${pbSigs}</b> | Sweep: <b>${sweepSigs}</b>\n` +
    `📈 <b>លទ្ធផល:</b> TP: <b>${botWins}</b> | SL: <b>${botLosses}</b> (WR: <b>${botWr}%</b>)\n` +
    `💵 <b>Auto Est. P&amp;L ($${accountConfig.balance} | Risk ${formatRiskConfigBadge()}):</b> <code>${formatPnlBadge(botEstPnlUsd, botEstPnlR)}</code>\n` +
    `${line}\n` +
    `🎓 <b>ការវាយតម្លៃពីគ្រូបង្វឹក AI:</b>\n${aiCoachTxt}\n` +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, weekSignals: weekSignals.length };
}

// ================= 5.7 V4.9-PRO MODULES (DANGER SHIELD + FRIDAY CLOSE GUARD + SUNDAY WEEKLY ROADMAP) =================

function evaluateDangerShield({ dir, adr, lie, circuit, kh }) {
  if (!ENABLE_DANGER_SHIELD) {
    return { blocked: false, halfLot: false, requireGradeA: false, scoreBonus: 0, note: 'OFF' };
  }

  // 1. ប្លុកពេលមាសអស់សាំង ADR >= 95% ហើយសញ្ញាចង់ដេញតាមទិសអស់សាំង
  const chasingAdr = adr && adr.exhausted && ((dir === 'BUY' && adr.moveDir === 'UP') || (dir === 'SELL' && adr.moveDir === 'DOWN'));
  if (chasingAdr) {
    return {
      blocked: true,
      halfLot: true,
      requireGradeA: true,
      scoreBonus: 0,
      note: `🔴 ព្រមាន: ADR អស់សាំង (${adr.adrPct}%) • កុំដេញ ${dir}`,
      reason: `🛡️ Danger Shield: ប្លុកដេញ ${dir} ពេល ADR អស់សាំង (${adr.adrPct}%)`
    };
  }

  // 2. ប្លុក Fake Pump / Fake Dump គ្រប់ម៉ោងតាម USD Lie Detector
  const fakeMove = lie && ((dir === 'BUY' && lie.status === 'FAKE_PUMP') || (dir === 'SELL' && lie.status === 'FAKE_DUMP'));
  if (fakeMove) {
    return {
      blocked: true,
      halfLot: true,
      requireGradeA: true,
      scoreBonus: 0,
      note: `🔴 ព្រមាន: ${lie.status} (ផ្ទុយ USD)`,
      reason: `🛡️ Danger Shield: ប្លុក ${dir} (${lie.status})`
    };
  }

  // 3. ប្លុក Auto-Scan ថ្មីយប់ថ្ងៃសុក្រចាប់ពី 23:00 KH (ការពារ Weekend Gap)
  if (ENABLE_WEEKEND_GUARD && kh.dayOfWeek === 5 && kh.hour >= 23) {
    return {
      blocked: true,
      halfLot: true,
      requireGradeA: true,
      scoreBonus: 0,
      note: '🗓️ Friday Close Guard (ជិតបិទផ្សារ)',
      reason: '🗓️ Friday Close Guard: ផ្អាកសញ្ញាថ្មីមុនផ្សារបិទចុងសប្តាហ៍'
    };
  }

  // 4. របៀបការពារពេលថ្ងៃនេះប៉ះ SL ១ ដងហើយ ឬ ADR >= 80%
  const afterOneSl = circuit && circuit.slCount >= 1;
  const highAdr = adr && adr.adrPct >= 80;
  return {
    blocked: false,
    halfLot: !!(afterOneSl || highAdr),
    requireGradeA: !!afterOneSl,
    scoreBonus: afterOneSl ? 5 : 0,
    note: afterOneSl
      ? 'Defense (SL 1 → A/A+ & Lot 50%)'
      : highAdr
        ? `High ADR ${adr.adrPct}% (Lot 50%)`
        : '🟢 Normal'
  };
}

async function checkFridayCloseGuard() {
  if (!ENABLE_WEEKEND_GUARD) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  if (kh.dayOfWeek !== 5 || kh.hour < 23 || sentFridayCloseDates.has(kh.dateKey)) {
    return { sent: false, reason: 'not_time' };
  }

  sentFridayCloseDates.add(kh.dateKey);
  if (sentFridayCloseDates.size > 12) sentFridayCloseDates.clear();
  scheduleCloudSave('fridayCloseSent');

  const line = '━━━━━━━━━━━━━━━━━━';
  const openTxt = activeAutoTrades.length
    ? activeAutoTrades.map((t) => `• ${t.dir} @ <code>$${t.entry.toFixed(2)}</code> (SL: <code>$${t.sl.toFixed(2)}</code>)`).join('\n')
    : '• គ្មានអော်ឌ័រ Auto-Scan កំពុងបើកទេ';

  await sendTelegram(
    `🗓️ <b>FRIDAY CLOSE GUARD • ត្រៀមបិទវគ្គចុងសប្តាហ៍!</b>\n` +
    `${line}\n` +
    `⚠️ ម៉ោង <b>23:00+ KH យប់ថ្ងៃសុក្រ</b> — Bot <b>ផ្អាកសញ្ញាថ្មី</b> ដើម្បីជៀសវាង Gap ព្រឹកថ្ងៃចន្ទ។\n` +
    `📌 <b>ដៃកំពុងតាមដាន៖</b>\n${openTxt}\n` +
    `${line}\n` +
    `🛡️ <i>សូមពិនិត្យបិទយកចំណេញ ឬទាញ SL មកស្មើដើមលើ MT5 មុនសម្រាកចុងសប្តាហ៍!</i>\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, openTrades: activeAutoTrades.length };
}

async function sendSundayWeeklyRoadmap({ force = false } = {}) {
  if (!ENABLE_WEEKEND_GUARD && !force) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  if (!force && (kh.dayOfWeek !== 0 || kh.hour < 19 || kh.hour > 21 || sentSundayRoadmapDates.has(kh.dateKey))) {
    return { sent: false, reason: 'not_time' };
  }

  if (!force) {
    sentSundayRoadmapDates.add(kh.dateKey);
    if (sentSundayRoadmapDates.size > 12) sentSundayRoadmapDates.clear();
    scheduleCloudSave('sundayRoadmapSent');
  }

  const events = await getUsdEconomicNews({ force: true });
  const now = Date.now();
  const upcomingHigh = events.filter((e) => e.impact === 'High' && e.timeMs >= now - 6 * 3600000);
  const highWeek = (upcomingHigh.length ? upcomingHigh : events.filter((e) => e.impact === 'High')).slice(0, 8);
  const line = '━━━━━━━━━━━━━━━━━━';

  const evLines = highWeek.length
    ? highWeek.map((e) => `🔴 <code>${e.khDate} ${e.khTime} KH</code> — <b>${escapeHtml(e.title)}</b> (Fc: ${escapeHtml(e.forecast || '-')})`).join('\n')
    : '✅ សប្តាហ៍ថ្មីនេះមិនទាន់មាន News ប្រអប់ក្រហមធំៗចេញក្នុងប្រតិទិនទេ';

  let aiPlan = '';
  if (highWeek.length) {
    const ai = await callGeminiAuto(
      `នេះជាប្រតិទិន USD ប្រអប់ក្រហមប្រចាំសប្តាហ៍ថ្មីសម្រាប់អ្នកត្រេតមាស XAUUSD:\n${highWeek.map((e) => `- ${e.khDate} ${e.khTime}: ${e.title}`).join('\n')}\nសរសេរផែនការត្រេតខ្លី ២–៣ ចំណុចឱ្យចប់ប្រយោគស្អាតជាភាសាខ្មែរសុទ្ធ៖ ១) ថ្ងៃ/ម៉ោងណាគ្រោះថ្នាក់បំផុត ២) វិន័យ Cent Lot & Pullback ដែលគួរប្រកាន់ខ្ជាប់។`,
      null,
      { maxOutputTokens: 3072 }
    );
    if (ai.ok) aiPlan = `\n${line}\n🧠 <b>យុទ្ធសាស្ត្រ AI ប្រចាំសប្តាហ៍៖</b>\n${formatTgHtml(ai.text)}`;
  }

  await sendTelegram(
    `${force ? '🧪 ' : '🗺️ '}<b>SUNDAY WEEKLY ROADMAP • ផែនទីសប្តាហ៍ថ្មី (${kh.dateKey})</b>\n` +
    `${line}\n` +
    `📅 <b>News USD ប្រអប់ក្រហមសំខាន់ៗ៖</b>\n${evLines}${aiPlan}\n` +
    `${line}\n` +
    `💰 <b>Dynamic Lot (Cent):</b> <code>$${accountConfig.balance}</code> | Risk: <code>${formatRiskConfigBadge()}</code> (<code>/balance</code> ដើម្បីកែ)\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
  );
  return { sent: true, count: highWeek.length };
}


// ================= 5.8 V5.0/V5.1 PRO MODULES (AUTO PULLBACK SNIPER + AUTO EARLY-EXIT SHIELD + AUTO BREAKOUT RADAR) =================

function extractAiTradeLevels(aiText, dir, fallbackEntry, fallbackSl, fallbackTp1, fallbackTp2) {
  const txt = String(aiText || '');
  const isBuy = dir === 'BUY';
  let entry = Number(fallbackEntry) || 0;
  let sl = Number(fallbackSl) || 0;
  let tp1 = Number(fallbackTp1) || 0;
  let tp2 = Number(fallbackTp2) || 0;

  if (txt) {
    const slMatch = txt.match(/(?:Safe\s*SL|SL)[^\d$]{0,40}\$?(\d{3,5}(?:\.\d+)?)/i);
    const tp1Match = txt.match(/TP1[^\d$]{0,25}\$?(\d{3,5}(?:\.\d+)?)/i);
    const tp2Match = txt.match(/TP2[^\d$]{0,25}\$?(\d{3,5}(?:\.\d+)?)/i);
    const pSl = slMatch ? Number(slMatch[1]) : NaN;
    const pTp1 = tp1Match ? Number(tp1Match[1]) : NaN;
    const pTp2 = tp2Match ? Number(tp2Match[1]) : NaN;

    if (Number.isFinite(pSl) && ((isBuy && pSl < entry) || (!isBuy && pSl > entry))) {
      const d = Math.abs(entry - pSl);
      if (d >= 2.0 && d <= 60.0) sl = +pSl.toFixed(2);
    }
    if (Number.isFinite(pTp1) && ((isBuy && pTp1 > entry) || (!isBuy && pTp1 < entry))) {
      tp1 = +pTp1.toFixed(2);
    }
    if (Number.isFinite(pTp2) && ((isBuy && pTp2 > entry) || (!isBuy && pTp2 < entry))) {
      tp2 = +pTp2.toFixed(2);
    }
  }

  const slDist = Math.max(Math.abs(entry - sl), 4.0);
  if (!tp1 || (isBuy ? tp1 <= entry : tp1 >= entry)) {
    tp1 = isBuy ? +(entry + slDist * 1.2).toFixed(2) : +(entry - slDist * 1.2).toFixed(2);
  }
  if (!tp2 || (isBuy ? tp2 <= tp1 : tp2 >= tp1)) {
    tp2 = isBuy ? +(entry + slDist * 2.4).toFixed(2) : +(entry - slDist * 2.4).toFixed(2);
  }
  return { entry: +entry.toFixed(2), sl: +sl.toFixed(2), tp1, tp2 };
}

function parsePullbackZoneFromAi(aiText, dir, curPrice, fallbackSl = 0, fallbackTp1 = 0, fallbackTp2 = 0) {
  const txt = String(aiText || '');
  if (!txt || (dir !== 'BUY' && dir !== 'SELL')) return null;

  // ចាប់តំបន់ Pullback (ឧ. $3660.00 - $3663.00 ឬ $3663.11)
  const pbBlockMatch = txt.match(/(?:Pullback\s*(?:\/|\s)?\s*Entry|ចំណុចចូលដៃស្អាត|ចំណុចរង់ចាំ)[^\n]*\n?[^\n]{0,80}/i);
  const pbSearchText = pbBlockMatch ? pbBlockMatch[0] : txt;
  const rangeMatch = pbSearchText.match(/\$?(\d{3,5}(?:\.\d+)?)\s*[-–—~]\s*\$?(\d{3,5}(?:\.\d+)?)/);
  const singleMatch = pbSearchText.match(/\$?(\d{3,5}(?:\.\d+)?)/);

  let zoneLow = NaN, zoneHigh = NaN;
  if (rangeMatch) {
    const a = Number(rangeMatch[1]), b = Number(rangeMatch[2]);
    zoneLow = Math.min(a, b);
    zoneHigh = Math.max(a, b);
  } else if (singleMatch) {
    const p = Number(singleMatch[1]);
    zoneLow = +(p - 1.5).toFixed(2);
    zoneHigh = +(p + 1.5).toFixed(2);
  } else {
    return null;
  }

  if (!Number.isFinite(zoneLow) || !Number.isFinite(zoneHigh) || zoneLow < 1000 || zoneHigh > 20000) return null;
  const entry = +((zoneLow + zoneHigh) / 2).toFixed(2);

  // ទាញ SL, TP1, TP2 ពី AI ឬប្រើ Fallback
  const slMatch = txt.match(/(?:Safe\s*SL|SL)[^\d$]{0,40}\$?(\d{3,5}(?:\.\d+)?)/i);
  const tp1Match = txt.match(/TP1[^\d$]{0,25}\$?(\d{3,5}(?:\.\d+)?)/i);
  const tp2Match = txt.match(/TP2[^\d$]{0,25}\$?(\d{3,5}(?:\.\d+)?)/i);

  const sl = slMatch ? Number(slMatch[1]) : Number(fallbackSl);
  const tp1 = tp1Match ? Number(tp1Match[1]) : Number(fallbackTp1);
  const tp2 = tp2Match ? Number(tp2Match[1]) : Number(fallbackTp2);

  if (!Number.isFinite(sl) || sl <= 0) return null;
  const slValid = dir === 'BUY' ? sl < zoneLow : sl > zoneHigh;
  const slDist = Math.abs(entry - sl);
  if (!slValid || slDist < 2.0 || slDist > 60.0) return null;

  // តាមដានតែពេលតម្លៃបច្ចុប្បន្ននៅឆ្ងាយពីតំបន់ Pullback យ៉ាងតិច $2.0 (មិនទាន់ដល់តំបន់នៅឡើយ)
  if (curPrice > 0) {
    const needsPullback = dir === 'SELL' ? (zoneLow >= curPrice + 2.0) : (zoneHigh <= curPrice - 2.0);
    const tooFar = Math.abs(entry - curPrice) > 65.0;
    if (!needsPullback || tooFar) return null;
  }

  return {
    zoneLow: +zoneLow.toFixed(2),
    zoneHigh: +zoneHigh.toFixed(2),
    entry,
    sl: +sl.toFixed(2),
    tp1: Number.isFinite(tp1) && tp1 > 0 ? +tp1.toFixed(2) : 0,
    tp2: Number.isFinite(tp2) && tp2 > 0 ? +tp2.toFixed(2) : 0
  };
}

function registerPendingPullback({ dir, aiText, curPrice, sl = 0, tp1 = 0, tp2 = 0, source = 'Auto-Scan', isHalfLot = false, grade = 'B+', autoActivateTrade = false, atr = 5.0, riskAmtUsd = 0 }) {
  if (!ENABLE_PULLBACK_SNIPER) return null;
  const parsed = parsePullbackZoneFromAi(aiText, dir, curPrice, sl, tp1, tp2);
  if (!parsed) return null;

  const now = Date.now();
  const kh = getKhParts();
  for (let i = pendingPullbacks.length - 1; i >= 0; i--) {
    if (pendingPullbacks[i].dir === dir) pendingPullbacks.splice(i, 1);
  }

  const item = {
    id: `pb_${now}`,
    dir,
    ...parsed,
    source,
    grade,
    isHalfLot: !!isHalfLot,
    autoActivateTrade: !!autoActivateTrade,
    atr: Number(atr) || 5.0,
    riskAmtUsd: Number(riskAmtUsd) || 0,
    createdMs: now,
    createdKh: kh.shortTime,
    expiresMs: now + PULLBACK_WATCH_HOURS * 3600000
  };
  pendingPullbacks.push(item);
  if (pendingPullbacks.length > 4) pendingPullbacks.shift();
  scheduleCloudSave('addPendingPullback');
  return item;
}

async function checkPendingPullbacks(curPrice, highPrice = curPrice, lowPrice = curPrice, prevM15 = null, lastM15 = null) {
  if (!ENABLE_PULLBACK_SNIPER || !pendingPullbacks.length || !curPrice) return;
  const now = Date.now();
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';

  for (let i = pendingPullbacks.length - 1; i >= 0; i--) {
    const pb = pendingPullbacks[i];
    if (now > pb.expiresMs) {
      pendingPullbacks.splice(i, 1);
      scheduleCloudSave('pullbackExpired');
      continue;
    }

    const isBuy = pb.dir === 'BUY';
    const invalidated = isBuy ? (lowPrice <= pb.sl) : (highPrice >= pb.sl);
    if (invalidated) {
      pendingPullbacks.splice(i, 1);
      scheduleCloudSave('pullbackInvalidated');
      await sendTelegram(
        `❌ <b>PULLBACK INVALIDATED • បោះបង់តំបន់រង់ចាំ (${pb.dir})</b>\n` +
        `${line}\n` +
        `🟡 <code>XAUUSD (${pb.dir})</code> • តំបន់: <code>$${pb.zoneLow.toFixed(2)}–$${pb.zoneHigh.toFixed(2)}</code>\n` +
        `🛑 <b>មូលហេតុ:</b> មាសបុកធ្លុះ Safe SL (<code>$${pb.sl.toFixed(2)}</code>) មុនបកត្រឡប់ — <b>ហាមចូលដៃនេះ!</b>\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
      continue;
    }

    const touchedZone = lowPrice <= pb.zoneHigh + 0.5 && highPrice >= pb.zoneLow - 0.5;
    if (!touchedZone) continue;

    // ឆែក News ក្រហម & USD Lie Detector មុនបាញ់ Pullback (ការពារចូលចំពេលទៀនបុកធ្លុះ)
    const pbNews = await checkUsdNewsWindow({ cacheOnly: true });
    if (pbNews.dangerEvent) continue;
    const pbLieFake = (isBuy && lieDetectorCache.status === 'FAKE_PUMP') || (!isBuy && lieDetectorCache.status === 'FAKE_DUMP');
    if (pbLieFake) {
      pendingPullbacks.splice(i, 1);
      scheduleCloudSave('pullbackFakeMoveCancel');
      await sendTelegram(
        `❌ <b>PULLBACK CANCELLED • បោះបង់តំបន់រង់ចាំ (${pb.dir})</b>\n` +
        `${line}\n` +
        `🟡 <code>XAUUSD (${pb.dir})</code> • តំបន់: <code>$${pb.zoneLow.toFixed(2)}–$${pb.zoneHigh.toFixed(2)}</code>\n` +
        `🕵️ <b>មូលហេតុ:</b> USD Lie Detector ប្តូរទៅ <b>${escapeHtml(lieDetectorCache.status)}</b> — Skip ដើម្បីការពារ SL!\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
      continue;
    }

    // តម្រូវឱ្យមានទៀន M15 បញ្ជាក់ដកកន្ទុយ ឬបិទបកត្រឡប់ពិតប្រាកដ (មិនបាញ់ស្ទាក់កាំបិតកំពុងធ្លាក់/ស្ទុះ!)
    const bar = prevM15 || lastM15;
    if (!bar) continue;
    const body = Math.abs(bar.close - bar.open);
    const upperWick = bar.high - Math.max(bar.open, bar.close);
    const lowerWick = Math.min(bar.open, bar.close) - bar.low;
    const confirmedBear = !isBuy && bar.high >= pb.zoneLow - 0.5 && (bar.close < bar.open || upperWick >= Math.max(body * 0.6, 1.8)) && curPrice <= pb.zoneHigh + 1.0;
    const confirmedBull = isBuy && bar.low <= pb.zoneHigh + 0.5 && (bar.close > bar.open || lowerWick >= Math.max(body * 0.6, 1.8)) && curPrice >= pb.zoneLow - 1.0;

    if (STRICT_SNIPER_MODE && !confirmedBear && !confirmedBull) {
      continue;
    }

    const candleNote = confirmedBear
      ? '✅ <b>បញ្ជាក់ច្បាស់៖ ទៀន M15 ដកកន្ទុយលើ / បិទក្រហមចុះវិញ!</b>'
      : '✅ <b>បញ្ជាក់ច្បាស់៖ ទៀន M15 ដកកន្ទុយក្រោម / បិទបៃតងឡើងវិញ!</b>';

    pendingPullbacks.splice(i, 1);

    // បើជាសញ្ញាពី Auto-Scan → ចាប់ផ្តើមបើក Trade Tracker ត្រង់ចំណុច Pullback ពិតប្រាកដនេះតែម្តង!
    let trackerNote = '';
    if (pb.autoActivateTrade && ENABLE_AUTO_TRADE_TRACKER) {
      const realEntry = +Math.min(Math.max(curPrice, pb.zoneLow), pb.zoneHigh).toFixed(2);
      const slDist = Math.max(Math.abs(realEntry - pb.sl), 3.0);
      const tp1 = (pb.tp1 && (isBuy ? pb.tp1 > realEntry : pb.tp1 < realEntry))
        ? pb.tp1
        : (isBuy ? +(realEntry + slDist * 1.2).toFixed(2) : +(realEntry - slDist * 1.2).toFixed(2));
      const tp2 = (pb.tp2 && (isBuy ? pb.tp2 > tp1 : pb.tp2 < tp1))
        ? pb.tp2
        : (isBuy ? +(realEntry + slDist * 2.4).toFixed(2) : +(realEntry - slDist * 2.4).toFixed(2));
      const riskAmtUsd = pb.riskAmtUsd > 0
        ? pb.riskAmtUsd
        : getTradeRiskUsd(!!pb.isHalfLot);

      activeAutoTrades.push({
        id: `tr_${now}`,
        dir: pb.dir,
        entry: realEntry,
        initialSl: pb.sl,
        sl: pb.sl,
        slDist: +slDist.toFixed(2),
        atr: pb.atr || 5.0,
        tp1,
        tp2,
        tp1Hit: false,
        trailingStage: 0,
        peakPrice: realEntry,
        isHalfLot: pb.isHalfLot,
        riskAmtUsd,
        realizedUsd: 0,
        realizedR: 0,
        earlyExitWarned: [],
        openedMs: now
      });
      if (activeAutoTrades.length > 5) activeAutoTrades.shift();
      trackerNote = `\n📌 <i>Auto Trade Tracker (M15 High/Low • បិទ 100% នៅ TP1) ចាប់ផ្តើមតាមដានដៃនេះត្រង់ <code>$${realEntry.toFixed(2)}</code> ហើយ!</i>`;
    }

    scheduleCloudSave('pullbackTriggered');

    const lotInfo = computeSafeLotInfo({ entry: curPrice, sl: pb.sl, isHalfLot: pb.isHalfLot });
    const tpLine = (pb.tp1 || pb.tp2)
      ? `💰 <b>គោលដៅ:</b> ${pb.tp1 ? `TP1 <code>$${pb.tp1.toFixed(2)}</code>` : ''}${pb.tp1 && pb.tp2 ? ' | ' : ''}${pb.tp2 ? `TP2 <code>$${pb.tp2.toFixed(2)}</code>` : ''}\n`
      : '';
    const checkCmd = `/check ${pb.dir} ${curPrice.toFixed(0)} ${pb.sl.toFixed(0)}`;

    recordSignalHistory({
      source: '🎯 Pullback Sniper',
      symbol: 'XAUUSD',
      tf: 'M15',
      event: `🎯 Pullback Hit (${pb.dir})`,
      grade: pb.grade || 'A',
      prob: `Zone $${pb.zoneLow.toFixed(0)}–$${pb.zoneHigh.toFixed(0)}`,
      price: curPrice.toFixed(2),
      summary: `មាសដល់តំបន់ Pullback ${pb.dir} ($${pb.zoneLow.toFixed(2)}–$${pb.zoneHigh.toFixed(2)}) ពី ${pb.source}`
    });

    await sendTelegram(
      `🎯 <b>AUTO PULLBACK SNIPER • ដល់ចំណុចចូលដៃហើយ!</b>\n` +
      `${line}\n` +
      `${isBuy ? '🟢' : '🔴'} <b>${pb.dir} XAUUSD</b> (ពី <code>${escapeHtml(pb.source)}</code> • Grade <b>${escapeHtml(pb.grade)}</b>)\n` +
      `📍 <b>តំបន់ Pullback:</b> <code>$${pb.zoneLow.toFixed(2)} – $${pb.zoneHigh.toFixed(2)}</code>\n` +
      `💰 <b>តម្លៃបច្ចុប្បន្ន:</b> <code>$${curPrice.toFixed(2)}</code> | 🛡️ <b>Safe SL:</b> <code>$${pb.sl.toFixed(2)}</code>\n` +
      `${tpLine}` +
      `${formatSafeLotLine(lotInfo) ? formatSafeLotLine(lotInfo).trim() + '\n' : ''}` +
      `🕯️ ${candleNote}${trackerNote}\n` +
      `💡 <i>វាយ <code>${checkCmd}</code> ឆែកភ្លើងស្តុប ៥ វិនាទីមុនចុចលើ MT5!</i>\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
  }
}

async function checkEarlyExitShield({ triggerType, directionAgainst, detail, curPrice = null }) {
  if (!ENABLE_EARLY_EXIT_SHIELD || !activeAutoTrades.length) return { sent: false, reason: 'no_open_trades' };
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';
  let warnedCount = 0;

  for (const tr of activeAutoTrades) {
    if (tr.dir !== directionAgainst) continue;
    if (!Array.isArray(tr.earlyExitWarned)) tr.earlyExitWarned = [];
    if (tr.earlyExitWarned.includes(triggerType)) continue;

    tr.earlyExitWarned.push(triggerType);
    warnedCount += 1;

    const pNow = curPrice || autoScanState.lastPrice || tr.entry;
    const isBuy = tr.dir === 'BUY';
    const diffPts = +(isBuy ? (pNow - tr.entry) : (tr.entry - pNow)).toFixed(2);
    const floatStatus = diffPts >= 0 ? `🟢 កំពុងចំណេញ +$${diffPts}` : `🔴 កំពុងដក -$${Math.abs(diffPts)}`;

    const triggerLabelMap = {
      BREAKING_NEWS: '🚨 Breaking News បញ្ច្រាសទិស',
      FLASH_MOVE: '⚡ Flash Spike / Crash បញ្ច្រាសទិស',
      USD_LIE: '🕵️ USD Lie Detector (ចលនាបញ្ឆោត)'
    };
    const triggerTitle = triggerLabelMap[triggerType] || triggerType;

    recordSignalHistory({
      source: '🛡️ Early-Exit Shield',
      symbol: 'XAUUSD',
      tf: 'ALERT',
      event: `🛡️ Early-Exit (${tr.dir})`,
      grade: 'INFO',
      prob: triggerType,
      price: pNow.toFixed(2),
      summary: `${triggerTitle}: ${detail}`
    });

    await sendTelegram(
      `🛡️ <b>AUTO EARLY-EXIT SHIELD • ព្រមានរត់គេចមុនប៉ះ SL!</b>\n` +
      `${line}\n` +
      `⚠️ <b>ដៃកំពុងបើក:</b> <code>XAUUSD (${tr.dir})</code> @ <code>$${tr.entry.toFixed(2)}</code> (SL: <code>$${tr.sl.toFixed(2)}</code>)\n` +
      `📊 <b>ស្ថានភាពបច្ចុប្បន្ន:</b> <code>$${pNow.toFixed(2)}</code> (${floatStatus})\n` +
      `🚨 <b>សញ្ញាអាសន្ន:</b> <b>${triggerTitle}</b>\n` +
      `└ <i>${escapeHtml(detail)}</i>\n` +
      `${line}\n` +
      `💡 <b>សកម្មភាពណែនាំ៖</b> ${diffPts >= 0 ? 'គួរបិទយកចំណេញខ្លះ ឬទាញ SL មកស្មើដើមភ្លាម!' : 'គួរពិនិត្យកាត់ខាតតូចមុនពេលរត់ដល់ SL ពេញ (-1R)!'} \n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
  }

  if (warnedCount > 0) scheduleCloudSave('earlyExitWarned');
  return { sent: warnedCount > 0, count: warnedCount };
}

async function checkAutoBreakoutRadar(scanResult) {
  if (!ENABLE_BREAKOUT_RADAR || !scanResult || !scanResult.prevM15) return { sent: false, reason: 'disabled' };
  const kh = getKhParts();
  const now = Date.now();
  if (!isGoldMarketOpen(kh)) return { sent: false, reason: 'closed' };
  if (kh.hour >= 4 && kh.hour < 6) return { sent: false, reason: 'rollover' };
  if (kh.hour >= 0 && kh.hour < 4 && !autoScanState.nightSniperEnabled) return { sent: false, reason: 'night_off' };

  // តាមដានស្ថានភាព Sideways
  if (scanResult.adx < SIDEWAYS_ADX_MIN) {
    if (!marketRegimeState.wasSideways) {
      marketRegimeState.wasSideways = true;
      marketRegimeState.sidewaysSinceMs = now;
    }
    return { sent: false, reason: 'still_sideways' };
  }

  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  if (newsInfo.dangerEvent) return { sent: false, reason: 'red_news' };
  if (now - marketRegimeState.lastBreakoutAlertMs < BREAKOUT_COOLDOWN_MS) {
    marketRegimeState.wasSideways = false;
    return { sent: false, reason: 'cooldown' };
  }

  const prevBar = scanResult.prevM15;
  const barRange = prevBar.high - prevBar.low;
  const bodyRatio = barRange > 0 ? Math.abs(prevBar.close - prevBar.open) / barRange : 0;
  const line = '━━━━━━━━━━━━━━━━━━';

  // ករណីទី ១: មាសបំបែកប្រអប់ Asian High/Low ក្នុងវគ្គ Golden Hours (14:00-23:59 KH)
  if (kh.hour >= 14 && scanResult.asianHigh && scanResult.asianLow && scanResult.adx >= AUTO_SCAN_ADX_MIN) {
    const brokeUp = prevBar.close > scanResult.asianHigh + 1.0 && prevBar.close > prevBar.open;
    const brokeDn = prevBar.close < scanResult.asianLow - 1.0 && prevBar.close < prevBar.open;
    const upKey = `${kh.dateKey}_ASIAN_UP`;
    const dnKey = `${kh.dateKey}_ASIAN_DN`;

    if (brokeUp && !sentBreakoutKeys.has(upKey)) {
      sentBreakoutKeys.add(upKey);
      marketRegimeState.wasSideways = false;
      marketRegimeState.lastBreakoutAlertMs = now;
      if (sentBreakoutKeys.size > 30) sentBreakoutKeys.clear();
      recordSignalHistory({
        source: '🚀 Breakout Radar',
        symbol: 'XAUUSD',
        tf: 'M15',
        event: '🚀 Asian High Breakout (UP)',
        grade: 'INFO',
        prob: `ADX ${scanResult.adx}`,
        price: scanResult.cur.toFixed(2),
        summary: `ទៀន M15 បិទផុត Asian High $${scanResult.asianHigh.toFixed(2)}`
      });
      await sendTelegram(
        `🚀 <b>AUTO BREAKOUT RADAR • បំបែក ASIAN HIGH (ឡើង)!</b>\n` +
        `${line}\n` +
        `🟢 ទៀន M15 បិទផុត <b>Asian High ($${scanResult.asianHigh.toFixed(2)})</b> — តម្លៃផ្ទាល់ <code>$${scanResult.cur.toFixed(2)}</code>\n` +
        `📊 <b>ADX:</b> <code>${scanResult.adx}</code> | <b>H1 Trend:</b> <code>${scanResult.h1Trend}</code> | <b>EMA20:</b> <code>$${scanResult.ema20M15}</code>\n` +
        `💡 <i>ហាមដេញទៀនភ្លាម — រង់ចាំ Retest/Pullback ម្តុំ <code>$${scanResult.asianHigh.toFixed(2)}</code> ឬវាយ <code>/scan</code>!</i>\n` +
        `${line}\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
      return { sent: true, type: 'ASIAN_UP' };
    }

    if (brokeDn && !sentBreakoutKeys.has(dnKey)) {
      sentBreakoutKeys.add(dnKey);
      marketRegimeState.wasSideways = false;
      marketRegimeState.lastBreakoutAlertMs = now;
      if (sentBreakoutKeys.size > 30) sentBreakoutKeys.clear();
      recordSignalHistory({
        source: '🚀 Breakout Radar',
        symbol: 'XAUUSD',
        tf: 'M15',
        event: '🚀 Asian Low Breakout (DOWN)',
        grade: 'INFO',
        prob: `ADX ${scanResult.adx}`,
        price: scanResult.cur.toFixed(2),
        summary: `ទៀន M15 បិទធ្លុះ Asian Low $${scanResult.asianLow.toFixed(2)}`
      });
      await sendTelegram(
        `🚀 <b>AUTO BREAKOUT RADAR • បំបែក ASIAN LOW (ចុះ)!</b>\n` +
        `${line}\n` +
        `🔴 ទៀន M15 បិទធ្លុះ <b>Asian Low ($${scanResult.asianLow.toFixed(2)})</b> — តម្លៃផ្ទាល់ <code>$${scanResult.cur.toFixed(2)}</code>\n` +
        `📊 <b>ADX:</b> <code>${scanResult.adx}</code> | <b>H1 Trend:</b> <code>${scanResult.h1Trend}</code> | <b>EMA20:</b> <code>$${scanResult.ema20M15}</code>\n` +
        `💡 <i>ហាមដេញទៀនភ្លាម — រង់ចាំ Retest/Pullback ម្តុំ <code>$${scanResult.asianLow.toFixed(2)}</code> ឬវាយ <code>/scan</code>!</i>\n` +
        `${line}\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
      );
      return { sent: true, type: 'ASIAN_DN' };
    }
  }

  // ករណីទី ២: មាសដាច់ចេញពី Sideways (ADX ធ្លាប់ < 20 ឥឡូវងើប >= 22 ជាមួយទៀនមានកម្លាំង)
  if (marketRegimeState.wasSideways && scanResult.adx >= AUTO_SCAN_ADX_MIN && bodyRatio >= 0.35) {
    marketRegimeState.wasSideways = false;
    marketRegimeState.lastBreakoutAlertMs = now;
    const dir = prevBar.close >= prevBar.open ? 'BUY' : 'SELL';
    const pbRef = dir === 'BUY' ? scanResult.bullFvg : scanResult.bearFvg;

    recordSignalHistory({
      source: '🚀 Breakout Radar',
      symbol: 'XAUUSD',
      tf: 'M15',
      event: `🚀 Exit Sideways (${dir})`,
      grade: 'INFO',
      prob: `ADX ${scanResult.adx}`,
      price: scanResult.cur.toFixed(2),
      summary: `មាសដាច់ Sideways ទិស ${dir} (ADX ឡើងដល់ ${scanResult.adx})`
    });

    await sendTelegram(
      `🚀 <b>AUTO BREAKOUT RADAR • មាសដាច់ SIDEWAYS ហើយ!</b>\n` +
      `${line}\n` +
      `${dir === 'BUY' ? '🟢' : '🔴'} ផ្សារចាប់ផ្តើមមានកម្លាំង <b>Trend (${dir})</b> @ <code>$${scanResult.cur.toFixed(2)}</code>\n` +
      `📊 <b>ADX ងើបដល់:</b> <code>${scanResult.adx}</code> | <b>H1 Trend:</b> <code>${scanResult.h1Trend}</code> | <b>RSI:</b> <code>${scanResult.rsi}</code>\n` +
      `🎯 <b>តំបន់ Pullback យោង:</b> EMA20 <code>$${scanResult.ema20M15}</code> | FVG <code>$${pbRef}</code>\n` +
      `💡 <i>Bot នឹងចាប់ Signal ស្អាតទម្លាក់ចូលអូតូ ឬបងអាចវាយ <code>/scan</code> មើលភ្លាមៗបាន!</i>\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
    return { sent: true, type: 'EXIT_SIDEWAYS', dir };
  }

  return { sent: false, reason: 'no_breakout' };
}

// ================= 6. VISION CHART SNIPER & 2-WAY TELEGRAM BOT =================

// មុខងារទី ១: 📸 Screenshot Chart Sniper (ថតរូបក្រាហ្វ MT5 / TradingView បោះចូល Bot → Gemini Vision វិភាគភ្លាមៗ)
async function handleTelegramPhotoAnalysis(fileId, caption = '', fallbackMime = 'image/jpeg') {
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();

  await sendTelegram(`📸 <i>កំពុងស្កេនរូបក្រាហ្វដោយ Gemini Vision AI (អាន Trend, តំបន់បោស SL, FVG & R:R)...</i>`);

  const imgRes = await downloadTelegramFileBase64(fileId, fallbackMime);
  if (!imgRes.ok) {
    return sendTelegram(`❌ <b>ទាញរូបភាពមិនបាន:</b> <code>${escapeHtml(imgRes.error)}</code>`);
  }

  const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
  const nextNewsTxt = newsInfo.dangerEvent
    ? `⛔ កំពុងជាប់ News ប្រអប់ក្រហម: ${newsInfo.dangerEvent.title}`
    : newsInfo.prepEvent
      ? `🔴 មាន News ប្រអប់ក្រហម "${newsInfo.prepEvent.title}" ក្នុង ${newsInfo.prepEvent.diffMin} នាទីទៀត`
      : newsInfo.nextEvent
        ? `News បន្ទាប់: ${newsInfo.nextEvent.title} (${newsInfo.nextEvent.khDate} ${newsInfo.nextEvent.khTime} KH)`
        : 'គ្មាន News ប្រអប់ក្រហមបន្ទាន់';

  const userNote = caption ? `សំណួរ/កំណត់ចំណាំរបស់បង: "${caption}"` : 'បងចង់ឱ្យជួយផ្ទៀងក្រាហ្វមុនចុចចូលដៃលើ MT5';
  const prompt = `អ្នកជាអ្នកវិភាគក្រាហ្វកម្រិតអាជីពប្រព័ន្ធ THONG 12.5 PRO (SMC, Liquidity Sweep, FVG, VWAP, EMA 200 & Risk-to-Reward)។
សូមពិនិត្យរូបភាពក្រាហ្វ (MT5 ឬ TradingView) ដែលបងទើបផ្ញើមកនេះដោយលម្អិត៖
- ${userNote}
- ស្ថានភាព News USD បច្ចុប្បន្ន: ${nextNewsTxt}
- AI Daily Gold Bias: ${dailyNewsBias.label}

ច្បាប់តឹងរ៉ឹង៖ អានតួលេខតម្លៃ គូប្រាក់ Timeframe និងរូបរាងទៀនជាក់ស្តែងពីក្នុងរូបភាព។ បើក្រាហ្វកំពុងជាប់ Sideways ឬកំពុងដេញកំពូល/បាតងាយជាប់អន្ទាក់ សូមដាក់ Grade: SKIP ឬ រង់ចាំ ដោយត្រង់ៗ!
សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត តាមទម្រង់ខាងក្រោមនេះបេះបិទ (មិនបាច់បុព្វកថា)៖

🔎 **គូប្រាក់ & និន្នាការ:** [ឈ្មោះគូប្រាក់ + TF ក្នុងរូប | ទិសដៅ Uptrend / Downtrend / Sideways]
💧 **តំបន់បោស SL & FVG:** [ចង្អុលតំបន់ Liquidity Sweep / FVG / EMA សំខាន់ៗដែលមើលឃើញលើរូប]
⭐ **Grade:** [A+ / A / B+ / SKIP] | ណែនាំ: **[BUY / SELL / រង់ចាំ]**

🎯 **ចំណុចចូលដៃស្អាត (Pullback / Entry):**
↳ [តម្លៃជាក់ស្តែងពីរូបក្រាហ្វ]

🛡️ **ការពារហានិភ័យ (Safe SL) & ⚖️ R:R:**
↳ SL: [តម្លៃ] | R:R ប្រហែល: [ឧ. 1:2.0]

💰 **គោលដៅចំណេញ (Take Profit):**
✅ **TP1:** [តម្លៃងាយប៉ះ]
🚀 **TP2:** [តម្លៃបន្ទាប់]

💡 **ការព្រមានភ្លាមៗ (Second Opinion):** [ប្រាប់ត្រង់ៗ ១ បន្ទាត់ពីចំណុចហានិភ័យលើរូបនេះ]`;

  const aiRes = await callGeminiAuto(prompt, { mimeType: imgRes.mimeType, data: imgRes.data }, { maxOutputTokens: 3072 });
  if (!aiRes.ok) {
    return sendTelegram(
      `⚠️ <b>Gemini Vision AI រវល់បណ្តោះអាសន្ន</b>\n` +
      `🔎 <code>${escapeHtml(String(aiRes.error).slice(0, 180))}</code>\n` +
      `💡 សូមសាកផ្ញើរូបម្តងទៀតក្នុង ៣០ វិនាទី។`
    );
  }

  const grade = extractGradeFromAi(aiRes.text, 'B');
  recordSignalHistory({
    source: '📸 Chart Sniper',
    symbol: /BTC/i.test(aiRes.text) ? 'BTCUSD' : /ETH/i.test(aiRes.text) ? 'ETHUSD' : 'XAUUSD',
    tf: 'VISION',
    event: '📸 Vision Chart Sniper',
    grade,
    prob: caption ? smartTrimKhmer(caption, 40) : 'Chart Analysis',
    price: autoScanState.lastPrice ? String(autoScanState.lastPrice) : '--',
    summary: aiRes.text
  });

  const msg =
    `📸 <b>CHART SNIPER • វិភាគរូបក្រាហ្វ (GEMINI VISION)</b>\n` +
    `${line}\n` +
    (caption ? `💬 <b>សំណួរបង:</b> <i>${escapeHtml(caption)}</i>\n` : '') +
    `📅 <b>News:</b> ${escapeHtml(nextNewsTxt)}\n` +
    `🤖 <b>Model:</b> <code>${escapeHtml(aiRes.model)}</code>\n` +
    `${line}\n` +
    `${formatTgHtml(aiRes.text)}\n` +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
  return { ok: true, grade, model: aiRes.model };
}


// មុខងារទី ២: 🧠 វិភាគផ្សារទូទៅ Anti-FOMO (/market — បកស្រាយមូលហេតុឡើង/ចុះ + តំបន់ចាំ SELL/BUY + ការពារកុំឱ្យដេញតម្លៃ)
async function sendMarketOverviewAnalysis() {
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();
  const session = getSessionInfo(kh.hour);
  const circuit = getDailyCircuit();

  const [scan, newsStatus, biasObj, adr, lie, headlines] = await Promise.all([
    performFullMarketScan('XAU/USD', { force: false, runRadars: false }),
    checkUsdNewsWindow({ cacheOnly: false }),
    refreshDailyNewsBias(false),
    getGoldAdrData({ force: false }),
    checkUsdLieDetector({ force: false }),
    getFinnhubHeadlines('XAUUSD')
  ]);

  if (!scan.ok) {
    await sendTelegram(`⚠️ <b>វិភាគផ្សារមិនទាន់បាន:</b> <code>${escapeHtml(scan.error || 'TwelveData error')}</code>`);
    return { ok: false, error: scan.error };
  }

  const fomoWarnings = [];
  if (scan.isSideways) fomoWarnings.push(`ផ្សារ Sideways (ADX ${scan.adx} < 20)`);
  if (scan.rsi >= 68 || scan.rsiH1 >= 68) fomoWarnings.push(`Overbought ខ្លាំង (RSI M15=${scan.rsi} / H1=${scan.rsiH1}) — ហាមដេញ BUY!`);
  if (scan.rsi <= 32 || scan.rsiH1 <= 32) fomoWarnings.push(`Oversold ខ្លាំង (RSI M15=${scan.rsi} / H1=${scan.rsiH1}) — ហាមដេញ SELL!`);
  if (adr.adrPct >= 80) fomoWarnings.push(`ADR ប្រើអស់ ${adr.adrPct}% ($${adr.todayRange}/$${adr.adr14}) — មាសជិតអស់សាំង`);
  if (lie.status === 'FAKE_PUMP' || lie.status === 'FAKE_DUMP') fomoWarnings.push(`USD Lie Detector: ${lie.status} (ចលនាបញ្ឆោតផ្ទុយ USD!)`);
  if (newsStatus.dangerEvent) fomoWarnings.push(`ជាប់ News ប្រអប់ក្រហម: ${newsStatus.dangerEvent.title}`);
  if (circuit.slCount >= 1) fomoWarnings.push(`ថ្ងៃនេះប៉ះ SL ${circuit.slCount} ដងហើយ — Defense Mode (កាត់ Lot 50% ឬរង់ចាំ A/A+)`);
  if (!isGoldenTradingHour(kh.hour)) fomoWarnings.push(`ក្រៅវគ្គ Golden Hours (${session.name})`);

  const asianTxt = (scan.asianHigh && scan.asianLow)
    ? `Asian High: $${scan.asianHigh} | Asian Low: $${scan.asianLow}`
    : 'Asian High/Low: N/A';
  const pdTxt = (adr.pdh && adr.pdl)
    ? `PDH: $${adr.pdh} | PDL: $${adr.pdl}`
    : 'PDH/PDL: N/A';
  const nextNewsTxt = newsStatus.dangerEvent
    ? `⛔ កំពុងជាប់ News ក្រហម: ${newsStatus.dangerEvent.title}`
    : newsStatus.prepEvent
      ? `🔴 ជិត News ក្រហម: ${newsStatus.prepEvent.title} (ក្នុង ${newsStatus.prepEvent.diffMin} នាទី)`
      : newsStatus.nextEvent
        ? `${newsStatus.nextEvent.title} (${newsStatus.nextEvent.khDate} ${newsStatus.nextEvent.khTime} KH)`
        : 'គ្មាន News ក្រហមបន្ទាន់';

  const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD អាជីព និងជាអ្នកការពារចិត្តសាស្ត្រ Anti-FOMO ឱ្យអ្នកត្រេត (ដើមទុន $${accountConfig.balance}, Risk ${formatRiskConfigBadge()} — អ្នកត្រេតមិនចង់ FOMO ឬប៉ះ SL ឥតប្រយោជន៍ទេ)។
វិភាគស្ថានភាពទីផ្សារមាសផ្ទាល់ខាងក្រោម៖
- តម្លៃផ្ទាល់: $${scan.cur} | វគ្គ: ${session.name} (${session.note})
- និន្នាការ H1: ${scan.h1Trend} | M15: ${scan.trend} | ADX(14): ${scan.adx} | ATR(14): $${scan.atr}
- RSI M15: ${scan.rsi} | RSI H1: ${scan.rsiH1}
- ខ្សែសំខាន់ៗ: VWAP=$${scan.vwap} | M15 EMA20=$${scan.ema20M15} | H1 EMA50=$${scan.ema50H1} | H1 EMA200=$${scan.ema200}
- តំបន់ FVG: Bear FVG (លើ)=$${scan.bearFvg} | Bull FVG (ក្រោម)=$${scan.bullFvg} | Sweep: ${scan.sweep}
- តំបន់បោស SL: ${asianTxt} | ${pdTxt}
- ADR ប្រចាំថ្ងៃ: ${adr.label}
- USD Lie Detector: ${lie.label} (${lie.detail || 'ធម្មតា'})
- AI News Bias: ${biasObj.label} (${biasObj.summary})
- ប្រតិទិន USD: ${nextNewsTxt}
- ព័ត៌មាន Finnhub ចុងក្រោយ:
${headlines.length ? headlines.join('\n') : 'គ្មាន'}
- សញ្ញាព្រមាន Anti-FOMO ពីប្រព័ន្ធ: ${fomoWarnings.length ? fomoWarnings.join(' | ') : 'គ្មានសញ្ញាគ្រោះថ្នាក់ធំទេ'}

ច្បាប់តឹងរ៉ឹង៖
- ប្រាប់ឱ្យច្បាស់លាស់ ត្រង់ៗ ខ្លីងាយអាន ដើម្បីឱ្យបងស្ងប់ចិត្ត និងមិនលោតដេញទៀន។
- បើផ្សាររញ៉េរញ៉ៃ Sideways ឬជាប់ FAKE_PUMP/FAKE_DUMP ឬ ADR អស់សាំង សូមប្រាប់ត្រង់ៗឱ្យ «រក្សាដៃស្អាត (NO FOMO)»។
សូមឆ្លើយជាភាសាខ្មែរសុទ្ធ តាមទម្រង់ខាងក្រោមនេះបេះបិទ (មិនបាច់បុព្វកថា)៖

🧭 **ទិសដៅចម្បង & Anti-FOMO:** [🔴 ផ្តោតតែ SELL / 🟢 ផ្តោតតែ BUY / 🟡 ផ្សាររញ៉េរញ៉ៃ — រក្សាដៃស្អាត (NO FOMO)]
📌 **មូលហេតុមាសកំពុងរត់ឥឡូវ:** [ពន្យល់ខ្លី ១-២ ប្រយោគពីកម្លាំងបច្ចេកទេស + USD + News]
🚫 **ការព្រមានត្រង់តម្លៃឥឡូវ ($${scan.cur}):** [ប្រាប់ត្រង់ៗថាហាមដេញទៀនឥឡូវ ឬត្រូវចាំអ្វីសិន ដើម្បីកុំឱ្យជាប់ SL]

🔴 **តំបន់ចាំ SELL ខាងលើ (Resistance / FVG):**
↳ [តម្លៃជាក់ស្តែង + លក្ខខណ្ឌទៀនបញ្ជាក់មុនចូល]

🟢 **តំបន់ចាំ BUY ខាងក្រោម (Support / FVG):**
↳ [តម្លៃជាក់ស្តែង + លក្ខខណ្ឌទៀនបញ្ជាក់មុនចូល]

🧘 **វិន័យការពារចិត្ត & Lot:** [ណែនាំខ្លី ១ បន្ទាត់ពី Lot/ការរង់ចាំ ដើម្បីរក្សាអារម្មណ៍ស្ងប់]`;

  const aiRes = await callGeminiAuto(prompt, null, { maxOutputTokens: 3072 });
  if (!aiRes.ok) {
    await sendTelegram(`⚠️ <b>Gemini AI រវល់បណ្តោះអាសន្ន:</b> <code>${escapeHtml(String(aiRes.error).slice(0, 160))}</code>`);
    return { ok: false, error: aiRes.error };
  }

  const riskUsd = getTradeRiskUsd(false);
  const fomoBanner = fomoWarnings.length
    ? `⚠️ <b>រ៉ាដា Anti-FOMO:</b> <i>${escapeHtml(fomoWarnings.slice(0, 2).join(' • '))}</i>\n`
    : `✅ <b>រ៉ាដា Anti-FOMO:</b> <i>ទីផ្សារមានរចនាសម្ព័ន្ធច្បាស់ — រង់ចាំតែតំបន់ស្អាត!</i>\n`;

  const msg =
    `🧠 <b>វិភាគទីផ្សារមាស ANTI-FOMO • XAUUSD (M15/H1)</b>\n` +
    `${line}\n` +
    `💰 <b>តម្លៃផ្ទាល់:</b> <code>$${scan.cur}</code> | <b>ADX:</b> <code>${scan.adx}</code> | <b>RSI M15/H1:</b> <code>${scan.rsi}/${scan.rsiH1}</code>\n` +
    `🔋 <b>ADR:</b> ${adr.label}\n` +
    `🕵️ <b>USD:</b> ${lie.label}\n` +
    `${session.icon} <b>វគ្គ:</b> ${session.name} | 🤖 <code>${escapeHtml(aiRes.model)}</code>\n` +
    `${fomoBanner}` +
    `${line}\n` +
    `${formatTgHtml(aiRes.text)}\n` +
    `${line}\n` +
    `💡 <i>មុនចុចដៃពិតលើ MT5 កុំភ្លេចផ្ទៀង <code>/check</code> (Risk ពេញ <code>$${riskUsd}</code> | កាត់ 50%: <code>$${(riskUsd / 2).toFixed(2)}</code>)</i>\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
  return { ok: true, price: scan.cur, model: aiRes.model };
}

async function handleTelegramCommand(rawText) {
  const text = String(rawText || '').trim();
  const cleanCmd = text.split(/\s+/)[0].replace(/@.*$/, '').toLowerCase();
  const args = text.split(/\s+/).slice(1);
  const line = '━━━━━━━━━━━━━━━━━━';
  const kh = getKhParts();

  if (cleanCmd === '/start' || cleanCmd === '/help') {
    return sendTelegram(
      `🤖 <b>បញ្ជាផ្ទាល់ពី Telegram • THONG 12.5 PRO V${VERSION}</b>\n` +
      `${line}\n` +
      `🧠 <code>/market</code> — វិភាគផ្សារ Anti-FOMO (មូលហេតុឡើង/ចុះ + តំបន់ BUY/SELL)\n` +
      `🔍 <code>/scan</code> — ស្កេនមាស M15/H1 + Pullback + AI ភ្លាមៗ\n` +
      `🚦 <code>/check SELL 3660 3673</code> — ភ្លើងស្តុបឆែក ៥ វិនាទីមុនចុចដៃ\n` +
      `🗺️ <code>/map</code> — ផែនទីបោស SL (Asian/PDH) + 🔋 ADR + 🕵️ USD\n` +
      `📸 <b>ផ្ញើរូបក្រាហ្វ (MT5/TV)</b> — Vision Chart Sniper វិភាគភ្លាមៗ\n` +
      `🎯 <code>/pullbacks</code> | <code>/clearpullbacks</code> — តំបន់ Pullback តាមដានអូតូ\n` +
      `📊 <code>/status</code> | 📅 <code>/news</code> | 📋 <code>/logs</code>\n` +
      `💰 <code>/balance 120 5</code> | 💵 <code>/risk 5</code> | 🧮 <code>/lot 10</code> | 🧊 <code>/loss</code>\n` +
      `🗺️ <code>/roadmap</code> | 📊 <code>/weekly</code> | ☁️ <code>/backup</code>\n` +
      `🌙 <code>/nighton</code> | 😴 <code>/nightoff</code> | ⏸️ <code>/pause</code> | ▶️ <code>/resume</code>\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
  }

  if (cleanCmd === '/market' || cleanCmd === '/m') {
    await sendTelegram(`🧠 <i>កំពុងវិភាគរូបភាពធំទីផ្សារមាស XAUUSD + News + USD + Anti-FOMO...</i>`);
    return sendMarketOverviewAnalysis();
  }

  if (cleanCmd === '/check') {
    return handlePreTradeCheck(args);
  }

  if (cleanCmd === '/map' || cleanCmd === '/adr' || cleanCmd === '/lie') {
    await sendTelegram(`🗺️ <i>កំពុងគូរផែនទីបោស SL + វាស់ ADR + ផ្ទៀង USD Lie Detector...</i>`);
    return sendSessionLiquidityMap({ force: true });
  }

  if (cleanCmd === '/loss') {
    const parsedMin = args[0] ? cleanNum(args[0]) : REVENGE_LOCK_MINUTES;
    const mins = Number.isFinite(parsedMin) && parsedMin > 0 ? parsedMin : REVENGE_LOCK_MINUTES;
    const circuit = getDailyCircuit();
    circuit.slCount += 1;

    const lockRes = await triggerRevengeLock(mins, `បងកត់ត្រាចាញ់ដោយដៃ (/loss • SL ${circuit.slCount}/${MAX_DAILY_SL_HITS})`, false);
    let modeBanner = '';
    if (circuit.slCount >= MAX_DAILY_SL_HITS) {
      circuit.tripped = true;
      modeBanner = `🚨 <b>CIRCUIT BREAKER (SL ${circuit.slCount}/${MAX_DAILY_SL_HITS})៖</b> ប៉ះ SL គ្រប់កូតាប្រចាំថ្ងៃហើយ — Bot <b>ចាក់សោផ្អាក Auto-Scan ថ្ងៃនេះដោយស្វ័យប្រវត្តិ</b> ដើម្បីការពារដើមទុន! (វាយ <code>/resume</code> បើចង់បើកវិញ)`;
    } else {
      modeBanner = `🛡️ <b>Defense Mode (SL ${circuit.slCount}/${MAX_DAILY_SL_HITS})៖</b> ចាប់ពីពេលនេះដៃបន្ទាប់តម្រូវ Grade A/A+ + បន្ថយ Lot 50%!`;
    }

    recordSignalHistory({
      source: '🧊 Manual /loss',
      symbol: 'XAUUSD',
      tf: 'MANUAL',
      event: `🛑 Manual SL (${circuit.slCount}/${MAX_DAILY_SL_HITS})`,
      grade: 'EXIT',
      prob: circuit.tripped ? 'CIRCUIT BREAKER' : 'DEFENSE MODE',
      price: autoScanState.lastPrice ? String(autoScanState.lastPrice) : '--',
      summary: `បងវាយ /loss — រាប់ SL ថ្ងៃនេះ ${circuit.slCount}/${MAX_DAILY_SL_HITS} + បង្កកអារម្មណ៍ ${lockRes.minutes} នាទី`
    });
    scheduleCloudSave('manualLoss');

    return sendTelegram(
      `🧊 <b>កត់ត្រា SL &amp; បង្កកអារម្មណ៍ (ANTI-REVENGE LOCK • ${lockRes.minutes} នាទី)</b>\n` +
      `${line}\n` +
      `📉 <b>ចំនួន SL ថ្ងៃនេះ:</b> <b>${circuit.slCount}/${MAX_DAILY_SL_HITS}</b>\n` +
      `⏳ <b>ដោះសោ Cooldown វិញនៅម៉ោង:</b> <code>${lockRes.unlockKh} KH</code>\n` +
      `${modeBanner}\n` +
      `🛡️ <b>សកម្មភាព៖</b> សូមផឹកទឹក ងើបចេញពីក្រាហ្វ MT5 មួយភ្លែត កុំបង្កើន Lot សងសឹកផ្សារ!\n` +
      `${line}\n` +
      `<i>(បើអារម្មណ៍ស្ងប់ 100% ហើយ វាយ <code>/resume</code> ដើម្បីដោះសោវិញ)</i>`
    );
  }

  if (cleanCmd === '/scan') {
    await sendTelegram(`⏳ <i>កំពុងស្កេនក្រាហ្វ XAUUSD (M15/H1) + ផ្ទៀង News + វិភាគ AI...</i>`);
    const res = await runAutonomousGoldScanner({ force: true });
    if (res.status !== 'SIGNAL_SENT') {
      await sendTelegram(`⚠️ <b>ស្កេនមិនបានជោគជ័យ:</b> <code>${escapeHtml(res.error || res.status)}</code>`);
    }
    return;
  }

  if (cleanCmd === '/status') {
    const [curPrice, newsInfo, adr, lie] = await Promise.all([
      fetchQuickGoldPrice(),
      checkUsdNewsWindow({ cacheOnly: true }),
      getGoldAdrData({ force: false }),
      checkUsdLieDetector({ force: false })
    ]);
    const circuit = getDailyCircuit();
    const lockMin = getRevengeLockRemainingMin();
    const xauMtf = mtfMemory.XAUUSD || {};
    const mtfTxt = ['4H', '1H', '15M']
      .map((tf) => `${tf}: ${xauMtf[tf] ? (xauMtf[tf].signal === 'BUY' ? '🟢BUY' : '🔴SELL') : 'រង់ចាំ'}`)
      .join(' | ');
    const nextNewsTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} (${newsInfo.nextEvent.khDate} ${newsInfo.nextEvent.khTime})`
      : 'គ្មាន News ធំបន្ទាន់';
    const scanStatusTxt = circuit.manualPaused
      ? '⏸️ Paused (បិទដោយដៃ)'
      : circuit.tripped
        ? `🚨 Circuit Breaker (SL ${circuit.slCount}/${MAX_DAILY_SL_HITS})`
        : lockMin > 0
          ? `🧊 បង្កកអារម្មណ៍ (នៅសល់ ${lockMin} នាទី)`
          : '🟢 Active (រត់ Auto)';

    return sendTelegram(
      `📊 <b>ស្ថានភាពប្រព័ន្ធ • THONG 12.5 PRO V${VERSION}</b>\n` +
      `${line}\n` +
      `💰 <b>តម្លៃមាសផ្ទាល់:</b> <code>${curPrice ? '$' + curPrice.toFixed(2) : 'N/A'}</code>\n` +
      `🔋 <b>ADR ប្រចាំថ្ងៃ:</b> ${adr.label}\n` +
      `🕵️ <b>USD Lie Detector:</b> ${lie.label}\n` +
      `🤖 <b>Auto-Scanner (Golden 14:00–23:59):</b> ${scanStatusTxt} | 🌙 Night: <b>${autoScanState.nightSniperEnabled ? 'ON (A/A+)' : 'OFF'}</b>\n` +
      `└ <i>${escapeHtml(autoScanState.lastSummary)}</i>\n` +
      `💰 <b>Dynamic Lot (Cent):</b> <code>$${accountConfig.balance}</code> | Risk: <code>${formatRiskConfigBadge()}</code> | 🎯 <b>TP1:</b> <b>100% Close</b>\n` +
      `🧭 <b>News Bias:</b> ${escapeHtml(dailyNewsBias.label)}\n` +
      `📐 <b>MTF Bot:</b> <code>${mtfTxt}</code>\n` +
      `📅 <b>News បន្ទាប់:</b> ${escapeHtml(nextNewsTxt)}\n` +
      `📈 <b>ស្ថិតិថ្ងៃនេះ:</b> TP: <b>${circuit.tpCount}</b> | SL: <b>${circuit.slCount}</b> | កំពុងបើក: <b>${activeAutoTrades.length}</b> | 💵 Est. P&amp;L: <code>${formatPnlBadge(circuit.estPnlUsd, circuit.estPnlR)}</code>\n` +
      `🎯 <b>Pullbacks Auto:</b> <b>${pendingPullbacks.length}</b> | 📋 <b>Logs:</b> <b>${signalHistory.length}</b> | 📡 <b>TD:</b> <code>${getTdCallsCount()}/800</code>\n` +
      `🎯 <b>Mode:</b> <b>STRICT SNIPER (A/A+ Only • Skip មិនច្បាស់)</b>\n` +
      `☁️ <b>Cloud Backup:</b> <code>${escapeHtml(getCloudBackupProvider())}</code> (Sync: <code>${cloudBackupState.lastSyncKh}</code>) | 🚀 <b>V5.3 Suite:</b> <b>ON (XAUUSD Only)</b>\n` +
      `🧠 <b>AI Model:</b> <code>${escapeHtml(cachedModel || 'Auto-Detect')}</code>\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
  }

  if (cleanCmd === '/news') {
    const [events, items, biasObj] = await Promise.all([
      getUsdEconomicNews({ force: false }),
      getFinnhubNewsItems('XAUUSD', 4, false),
      refreshDailyNewsBias(false)
    ]);
    const now = Date.now();
    const upcoming = events.filter((e) => e.timeMs > now - 30 * 60000).slice(0, 5);
    const calLines = upcoming.length
      ? upcoming.map((e) => `${e.impact === 'High' ? '🔴' : '🟠'} <code>${e.khDate} ${e.khTime}</code> — <b>${escapeHtml(e.title)}</b> (Fc: ${escapeHtml(e.forecast || '-')})`).join('\n')
      : '✅ គ្មាន News ប្រអប់ក្រហម/ទឹកក្រូច USD នៅសល់ទេ';
    const newsLines = items.length
      ? items.map((n) => `• [${n.tag}] ${escapeHtml(n.headline.slice(0, 95))}`).join('\n')
      : '• គ្មានព័ត៌មានថ្មី';

    return sendTelegram(
      `📅 <b>ប្រតិទិន USD & ព័ត៌មានមាស (${kh.dateKey})</b>\n` +
      `${line}\n` +
      `🧭 <b>AI Bias:</b> ${escapeHtml(biasObj.label)}\n` +
      `💡 ${escapeHtml(biasObj.summary)}\n` +
      `${line}\n` +
      `<b>ព្រឹត្តិការណ៍ USD បន្ទាប់៖</b>\n${calLines}\n` +
      `${line}\n` +
      `<b>ព័ត៌មាន Finnhub៖</b>\n${newsLines}`
    );
  }

  if (cleanCmd === '/pullbacks' || cleanCmd === '/pb') {
    const nowMs = Date.now();
    for (let i = pendingPullbacks.length - 1; i >= 0; i--) {
      if (pendingPullbacks[i].expiresMs <= nowMs) pendingPullbacks.splice(i, 1);
    }
    if (!pendingPullbacks.length) {
      return sendTelegram(
        `🎯 <b>AUTO PULLBACK SNIPER</b>\n${line}\n` +
        `ℹ️ មិនទាន់មានតំបន់ Pullback កំពុងតាមដានទេ។\n` +
        `💡 <i>រាល់ពេល Bot បាញ់សញ្ញា (<code>Auto-Scan</code>, <code>/scan</code> ឬ <code>TV</code>) ដែលមានតំបន់ Pullback វានឹងកត់តាមដានឱ្យបងអូតូ!</i>`
      );
    }
    const listTxt = pendingPullbacks.map((pb, idx) => {
      const minsLeft = Math.max(1, Math.round((pb.expiresMs - nowMs) / 60000));
      return `${idx + 1}. ${pb.dir === 'BUY' ? '🟢 BUY' : '🔴 SELL'} <code>$${pb.zoneLow.toFixed(2)}–$${pb.zoneHigh.toFixed(2)}</code> | SL: <code>$${pb.sl.toFixed(2)}</code>\n` +
        `   └ ប្រភព: ${escapeHtml(pb.source)} (${escapeHtml(pb.grade)}) • នៅសល់ <code>${minsLeft} នាទី</code>`;
    }).join('\n');
    return sendTelegram(
      `🎯 <b>តំបន់ PULLBACK កំពុងតាមដានអូតូ (${pendingPullbacks.length})</b>\n${line}\n${listTxt}\n${line}\n` +
      `<i>វាយ <code>/clearpullbacks</code> ដើម្បីលុបទាំងអស់</i>`
    );
  }

  if (cleanCmd === '/clearpullbacks') {
    pendingPullbacks.length = 0;
    scheduleCloudSave('clearPullbacks');
    return sendTelegram(`🗑️ លុបតំបន់ Auto Pullback Sniper ទាំងអស់រួចរាល់ហើយ!`);
  }

  if (cleanCmd === '/logs') {
    if (!signalHistory.length) {
      return sendTelegram(`📋 <b>ប្រវត្តិសញ្ញា &amp; Update</b>\n${line}\nℹ️ មិនទាន់មានកំណត់ត្រាក្នុងប្រព័ន្ធនៅឡើយទេ។`);
    }
    const rows = signalHistory.slice(0, 10).map((s, idx) =>
      `${idx + 1}. <code>${escapeHtml(s.time || '--')}</code> • <b>${escapeHtml(s.event || s.source)}</b> [${escapeHtml(s.grade || '-')}]\n` +
      `   └ ${escapeHtml(s.source)} | <code>$${escapeHtml(s.price || '--')}</code> (${escapeHtml(s.prob || '-')})`
    ).join('\n');
    return sendTelegram(
      `📋 <b>ប្រវត្តិសញ្ញា &amp; UPDATE (${Math.min(10, signalHistory.length)}/${signalHistory.length} ចុងក្រោយ)</b>\n` +
      `${line}\n` +
      `${rows}\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`
    );
  }

  if (cleanCmd === '/risk') {
    const rawArg = String(args[0] || '').trim();
    const val = rawArg ? cleanNum(rawArg) : NaN;
    if (!Number.isFinite(val) || val <= 0) {
      return sendTelegram(
        `💵 <b>ការកំណត់ហានិភ័យ (CENT ACCOUNT XAUUSDc)</b>\n` +
        `${line}\n` +
        `• ដើមទុន: <code>$${accountConfig.balance}</code> | ហានិភ័យបច្ចុប្បន្ន: <code>${formatRiskConfigBadge()}</code>\n` +
        `💡 <b>កំណត់ជាដុល្លារថេរ៖</b> <code>/risk 5</code> (ខាត $5/ត្រេត • Cent Lot = $5 / SL)\n` +
        `💡 <b>កំណត់ជា %៖</b> <code>/risk 2%</code> (ខាត 2% នៃដើមទុន)`
      );
    }
    const isPct = rawArg.includes('%');
    if (isPct) {
      if (val > 20) return sendTelegram(`⚠️ ហានិភ័យ % ខ្ពស់ពេក (${val}%) — សូមកំណត់ <= 20%`);
      accountConfig = {
        ...accountConfig,
        riskMode: 'PERCENT',
        riskPct: +val.toFixed(2),
        riskUsd: +(accountConfig.balance * (val / 100)).toFixed(2),
        updatedKh: kh.shortTime
      };
    } else {
      accountConfig = {
        ...accountConfig,
        riskMode: 'FIXED_USD',
        riskUsd: +val.toFixed(2),
        riskPct: accountConfig.balance > 0 ? +((val / accountConfig.balance) * 100).toFixed(2) : accountConfig.riskPct,
        updatedKh: kh.shortTime
      };
    }
    scheduleCloudSave('accountRisk');
    return sendTelegram(
      `✅ <b>អាប់ដេតហានិភ័យជោគជ័យ (Auto-Sync Cloud)!</b>\n` +
      `${line}\n` +
      `💰 ដើមទុន: <code>$${accountConfig.balance}</code> | ហានិភ័យថ្មី: <code>${formatRiskConfigBadge()}</code>\n` +
      `🔵 <i>រូបមន្ត Cent (XAUUSDc): <code>Cent Lot = $${getTradeRiskUsd(false)} / SL_Distance</code></i>`
    );
  }

  if (cleanCmd === '/balance') {
    const newBal = args[0] !== undefined ? cleanNum(args[0]) : NaN;
    if (!Number.isFinite(newBal) || newBal <= 0) {
      return sendTelegram(
        `💰 <b>ការកំណត់ DYNAMIC LOT (គណនី CENT XAUUSDc)</b>\n` +
        `${line}\n` +
        `• ដើមទុន: <code>$${accountConfig.balance}</code> | ហានិភ័យ: <code>${formatRiskConfigBadge()}</code>\n` +
        `💡 <b>កែដើមទុន៖</b> <code>/balance 120</code> (រក្សា Risk <code>$${getTradeRiskUsd(false)}/ដៃ</code>)\n` +
        `💡 <b>កែដើមទុន + Risk ថេរ $៖</b> <code>/balance 120 5</code> (ដើមទុន $120 | ខាត $5/ដៃ)\n` +
        `💡 <b>កែដើមទុន + Risk %៖</b> <code>/balance 120 2%</code>\n` +
        `<i>(ប្រព័ន្ធនឹង Auto-Sync ឡើង GitHub Gist និងគណនា Cent Lot ជាប់គ្រប់ Signal ថ្មី!)</i>`
      );
    }

    let nextMode = accountConfig.riskMode || 'FIXED_USD';
    let nextRiskUsd = Number(accountConfig.riskUsd) > 0 ? accountConfig.riskUsd : getDefaultRiskUsd();
    let nextRiskPct = accountConfig.riskPct;

    if (args[1] !== undefined) {
      const rawR = String(args[1]).trim();
      const valR = cleanNum(rawR);
      if (Number.isFinite(valR) && valR > 0) {
        if (rawR.includes('%')) {
          if (valR > 20) return sendTelegram(`⚠️ ហានិភ័យ % ខ្ពស់ពេក (${valR}%) — សូមកំណត់ <= 20%`);
          nextMode = 'PERCENT';
          nextRiskPct = +valR.toFixed(2);
          nextRiskUsd = +(newBal * (nextRiskPct / 100)).toFixed(2);
        } else {
          nextMode = 'FIXED_USD';
          nextRiskUsd = +valR.toFixed(2);
          nextRiskPct = +((nextRiskUsd / newBal) * 100).toFixed(2);
        }
      }
    } else if (nextMode === 'FIXED_USD') {
      nextRiskPct = +((nextRiskUsd / newBal) * 100).toFixed(2);
    } else {
      nextRiskUsd = +(newBal * (nextRiskPct / 100)).toFixed(2);
    }

    accountConfig = {
      balance: +newBal.toFixed(2),
      riskPct: nextRiskPct,
      riskUsd: nextRiskUsd,
      riskMode: nextMode,
      updatedKh: kh.shortTime
    };
    scheduleCloudSave('accountConfig');
    return sendTelegram(
      `✅ <b>អាប់ដេត DYNAMIC LOT ជោគជ័យ (Auto-Sync Cloud)!</b>\n` +
      `${line}\n` +
      `💰 ដើមទុនថ្មី: <code>$${accountConfig.balance}</code> | ហានិភ័យ: <code>${formatRiskConfigBadge()}</code>\n` +
      `🔵 <i>គ្រប់ Signal ថ្មីនឹងគណនា Cent Lot (XAUUSDc) តាមរូបមន្ត <code>$${getTradeRiskUsd(false)} / SL</code> អូតូ!</i>`
    );
  }

  if (cleanCmd === '/roadmap') {
    await sendTelegram(`🗺️ <i>កំពុងទាញប្រតិទិន News សប្តាហ៍ថ្មី &amp; វិភាគយុទ្ធសាស្ត្រ AI...</i>`);
    return sendSundayWeeklyRoadmap({ force: true });
  }

  if (cleanCmd === '/lot') {
    let bal = accountConfig.balance;
    let slDist = 10;
    let riskAmt = getTradeRiskUsd(false);
    let riskDesc = formatRiskConfigBadge();

    if (args.length === 1) {
      slDist = cleanNum(args[0]);
    } else if (args.length >= 2) {
      bal = cleanNum(args[0]);
      slDist = cleanNum(args[1]);
      if (args[2] !== undefined) {
        const rawR = String(args[2]).trim();
        const valR = cleanNum(rawR);
        if (Number.isFinite(valR) && valR > 0) {
          if (rawR.includes('%')) {
            riskAmt = +(bal * (valR / 100)).toFixed(2);
            riskDesc = `${valR}% ($${riskAmt})`;
          } else {
            riskAmt = +valR.toFixed(2);
            riskDesc = `$${riskAmt}/ដៃ`;
          }
        }
      } else if (accountConfig.riskMode === 'PERCENT') {
        riskAmt = +(bal * (accountConfig.riskPct / 100)).toFixed(2);
        riskDesc = `${accountConfig.riskPct}% ($${riskAmt})`;
      }
    }

    if (!Number.isFinite(bal) || bal <= 0 || !Number.isFinite(slDist) || slDist <= 0 || !Number.isFinite(riskAmt) || riskAmt <= 0) {
      return sendTelegram(
        `⚠️ របៀបប្រើ៖\n` +
        `• <code>/lot 10</code> (SL $10 • ប្រើដើមទុន <code>$${accountConfig.balance}</code> &amp; Risk <code>$${getTradeRiskUsd(false)}</code>)\n` +
        `• <code>/lot 120 10 5</code> (ដើមទុន $120, SL $10, Risk $5)`
      );
    }

    const centLot = Math.max(0.01, Math.floor((riskAmt / slDist) * 100) / 100);
    const centHalf = Math.max(0.01, Math.floor((centLot * 0.5) * 100) / 100);
    const stdLot = Math.max(0.01, Math.floor((riskAmt / (slDist * 100)) * 100) / 100);
    const stdMinLossUsd = +(0.01 * slDist * 100).toFixed(2);
    const stdOverPct = bal > 0 ? +((stdMinLossUsd / bal) * 100).toFixed(1) : 0;
    const stdWarn = stdMinLossUsd > riskAmt + 0.01
      ? `\n⚠️ <i>ប្រយ័ត្នគណនី Standard: <code>0.01 Std</code> ខាត <code>$${stdMinLossUsd}</code> (${stdOverPct}% ដើមទុន) លើសហានិភ័យ <code>$${riskAmt}</code> → សូមប្រើគណនី <b>Cent (XAUUSDc) ${centLot.toFixed(2)} lot</b>!</i>`
      : '';

    return sendTelegram(
      `⚖️ <b>គណនា SAFE LOT • XAUUSDc (CENT FIRST)</b>\n` +
      `${line}\n` +
      `💰 ដើមទុន: <code>$${bal}</code> | ហានិភ័យ: <code>${riskDesc}</code> | SL: <code>$${slDist}</code>\n` +
      `🔵 <b>Cent (XAUUSDc):</b> <code>${centLot.toFixed(2)} lot</code> (Defense/Post-News 50%: <code>${centHalf.toFixed(2)} lot</code>)\n` +
      `🟢 <b>Standard (XAUUSD):</b> <code>${stdLot.toFixed(2)} lot</code>${stdWarn}`
    );
  }

  if (cleanCmd === '/pause') {
    const circuit = getDailyCircuit();
    circuit.manualPaused = true;
    autoScanState.lastSummary = '⏸️ ផ្អាកដោយដៃ (/pause)';
    scheduleCloudSave('pause');
    return sendTelegram(`⏸️ <b>ផ្អាក Auto-Scanner បណ្តោះអាសន្នហើយ!</b>\n<i>(TradingView Webhook និងរ៉ាដា News នៅតែដំណើរការធម្មតា — វាយ <code>/resume</code> ពេលចង់បើកវិញ)</i>`);
  }

  if (cleanCmd === '/resume') {
    const circuit = getDailyCircuit();
    circuit.manualPaused = false;
    circuit.tripped = false;
    revengeLock = { untilMs: 0, reason: '', notifiedUnlock: true };
    autoScanState.lastSummary = '🟢 បើកដំណើរការវិញ (/resume)';
    scheduleCloudSave('resume');
    return sendTelegram(`▶️ <b>បើក Auto-Scanner, ដោះសោ Circuit Breaker &amp; Anti-Revenge Lock ឡើងវិញហើយ!</b>`);
  }

  if (cleanCmd === '/nighton') {
    autoScanState.nightSniperEnabled = true;
    scheduleCloudSave('nighton');
    return sendTelegram(`🌙 <b>បើក Night Sniper (00:00–03:59 KH) ហើយ!</b>\n🛡️ <i>ស្កេនរៀងរាល់ 10 នាទី — បាញ់ចូល Telegram តែ Setup ច្បាស់កម្រិត <b>Grade A / A+</b> សុទ្ធ (កាត់ Lot 50%)។</i>`);
  }

  if (cleanCmd === '/nightoff') {
    autoScanState.nightSniperEnabled = false;
    scheduleCloudSave('nightoff');
    return sendTelegram(`😴 <b>បិទ Night Sniper (00:00–03:59 KH) ហើយ!</b>\n<i>Bot នឹងសម្រាកស្ងាត់ម៉ោងយប់ជ្រៅ ហើយចាប់ផ្តើមស្កេនវិញម៉ោង 06:00 AM (វាយ <code>/nighton</code> ដើម្បីបើកវិញ)។</i>`);
  }

  if (cleanCmd === '/weekly') {
    await sendTelegram(`📊 <i>កំពុងបូកសរុបស្ថិតិ ៧ ថ្ងៃចុងក្រោយ &amp; ឱ្យគ្រូបង្វឹក AI វិភាគ...</i>`);
    return sendWeeklyAiCoachReport({ force: true });
  }

  if (cleanCmd === '/backup') {
    const provider = getCloudBackupProvider();
    if (provider !== 'github-gist') {
      return sendTelegram(
        `☁️ <b>CLOUD BACKUP • មិនទាន់ភ្ជាប់ GitHub Gist លើ Render ទេ</b>\n` +
        `${line}\n` +
        `💡 បន្ថែម Env ២ ជួរលើ Render៖ <code>GITHUB_TOKEN</code> + <code>GITHUB_GIST_ID</code>`
      );
    }
    const res = await saveCloudState('manual_cmd', { force: true });
    return sendTelegram(
      res.ok
        ? `☁️ <b>CLOUD BACKUP • រក្សាទុកជោគជ័យ (github-gist)!</b>\n${line}\n✅ Trades: <b>${activeAutoTrades.length}</b> | Pullbacks: <b>${pendingPullbacks.length}</b> | Logs: <b>${signalHistory.length}</b> | TD: <code>${getTdCallsCount()}/800</code>\n⏰ ម៉ោង Sync: <code>${res.savedKh} KH</code>`
        : `⚠️ <b>CLOUD BACKUP ERROR:</b> <code>${escapeHtml(res.error || 'Unknown')}</code>`
    );
  }
}

// ================= BACKGROUND CRON CYCLE (WAIT CLOUD RESTORE + SEQUENTIAL AI + WATCHDOG) =================
async function runBackgroundCronCycle() {
  if (isCronCycleRunning) return;
  isCronCycleRunning = true;
  try {
    await ensureCloudRestored();
    if (getCloudBackupProvider() === 'github-gist' && !cloudRestoreSucceeded) {
      await restoreCloudState();
    }
    if (!tgWebhookReady && getTgToken()) {
      await registerTelegramWebhook();
    }
    await getUsdEconomicNews({ force: false });
    await checkPreNewsTelegramAlert();
    await sendDailyGoldNewsBriefing({ force: false });
    await checkBreakingNewsRadar({ forceTest: false });
    await refreshDailyNewsBias(false);
    await getGoldAdrData({ force: false });
    if (activeAutoTrades.length > 0 || pendingPullbacks.length > 0) {
      await fetchLatestGoldM15Monitor();
    }
    await checkRevengeLockExpiry();
    await checkAdrExhaustionAlert();
    await checkScheduledSessionLiquidityMap();
    await checkPostNewsActualVerdict({ forceTest: false });
    await checkFridayCloseGuard();
    await runAutonomousGoldScanner({ force: false });
    await sendEndOfDayRecap();
    await sendWeeklyAiCoachReport({ force: false });
    await sendSundayWeeklyRoadmap({ force: false });
    await checkSystemWatchdog();
  } catch (err) {
    console.error('Background Cron Error:', err.message);
  } finally {
    isCronCycleRunning = false;
  }
}

// ================= ROUTES (CLEAN & SECURED — TELEGRAM + TRADINGVIEW + CRON ONLY) =================

// ១. ទំព័រដើម (cron-job.org Ping រៀងរាល់ 10 នាទី)
app.get('/', async (req, res) => {
  try {
    setImmediate(() => runBackgroundCronCycle());

    const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
    const nextTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} [${newsInfo.nextEvent.impact}] (in ${newsInfo.nextEvent.diffMin}m)`
      : (newsInfo.calendarSource === 'rate-limited' ? 'Retrying in background' : 'None this week');

    res.send(
      `✅ THONG 12.5 PRO V${VERSION} Live! | Cloud: ${cloudRestoreSucceeded ? 'OK' : 'Restoring'} | ` +
      `Calendar: ${newsInfo.calendarSource} (${newsInfo.totalWeekHigh} Red / ${newsInfo.totalWeekMedium} Orange, Next: ${nextTxt}) | ` +
      `Auto-Scan XAUUSD: ${ENABLE_AUTO_SCANNER ? 'ON' : 'OFF'} (${autoScanState.lastSummary}) | ` +
      `News Bias: ${dailyNewsBias.bias} | Model: ${cachedModel || 'Auto'} | ` +
      `Trades: ${activeAutoTrades.length} | Pullbacks: ${pendingPullbacks.length} | Logs: ${signalHistory.length} | TD: ${getTdCallsCount()}/800`
    );
  } catch (err) {
    res.send(`✅ THONG 12.5 PRO V${VERSION} Live!`);
  }
});

// ២. ស្ថានភាពប្រព័ន្ធ JSON (មានការពារ ADMIN_KEY បើបានកំណត់លើ Render)
app.get('/api/status', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  try {
    await ensureCloudRestored();
    const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
    const kh = getKhParts();
    res.json({
      ok: true,
      version: VERSION,
      khTime: kh.timeStr,
      session: getSessionInfo(kh.hour),
      model: cachedModel || 'Auto-Detect',
      lastAiOkKh,
      lastAiError,
      tgWebhookReady,
      tdCalls: getTdCallsCount(),
      dailyNewsBias,
      autoScan: autoScanState,
      dailyCircuit: getDailyCircuit(),
      revengeLock: { active: getRevengeLockRemainingMin() > 0, remainingMin: getRevengeLockRemainingMin(), reason: revengeLock.reason },
      adrInfo: adrCache,
      lieDetector: lieDetectorCache,
      accountConfig,
      cloudBackup: { ...cloudBackupState, provider: getCloudBackupProvider(), restored: cloudRestoreSucceeded },
      activeAutoTrades,
      pendingPullbacks,
      mtfMemory,
      signalCount: signalHistory.length,
      news: {
        danger: newsInfo.dangerEvent,
        postNews: newsInfo.postNewsEvent,
        prep: newsInfo.prepEvent,
        next: newsInfo.nextEvent,
        source: newsInfo.calendarSource
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៣. ភ្ជាប់ Telegram 2-Way Webhook ដោយដៃបើចាំបាច់: /setup-tg
app.get('/setup-tg', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  const result = await registerTelegramWebhook();
  res.json(result);
});

// ៤. Telegram 2-Way Bot Webhook (ពាក្យបញ្ជា Telegram + រូបក្រាហ្វ Vision Chart Sniper)
app.post('/tg-webhook', async (req, res) => {
  try {
    const update = parseJsonBody(req.body);
    const msg = update?.message;
    const chatId = String(msg?.chat?.id || '');
    const allowedChatId = getTgChat();

    if (chatId && allowedChatId && chatId === allowedChatId) {
      const txt = String(msg?.text || '').trim();
      const photos = Array.isArray(msg?.photo) ? msg.photo : [];
      const doc = msg?.document;
      const isImgDoc = doc && /^image\//i.test(String(doc.mime_type || ''));

      if (photos.length > 0) {
        const bestPhoto = photos[photos.length - 1];
        const caption = String(msg?.caption || '').trim();
        setImmediate(async () => {
          try {
            await ensureCloudRestored();
            await handleTelegramPhotoAnalysis(bestPhoto.file_id, caption, 'image/jpeg');
          } catch (err) {
            console.error('TG Vision Error:', err.message);
          }
        });
      } else if (isImgDoc) {
        const caption = String(msg?.caption || '').trim();
        setImmediate(async () => {
          try {
            await ensureCloudRestored();
            await handleTelegramPhotoAnalysis(doc.file_id, caption, doc.mime_type || 'image/png');
          } catch (err) {
            console.error('TG Vision Doc Error:', err.message);
          }
        });
      } else if (txt.startsWith('/')) {
        setImmediate(async () => {
          try {
            await ensureCloudRestored();
            await handleTelegramCommand(txt);
          } catch (err) {
            console.error('TG Command Error:', err.message);
            sendTelegram(`⚠️ មានបញ្ហាបច្ចេកទេស៖ ${String(err.message || 'Unknown error').slice(0, 140)}`, '');
          }
        });
      }
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(200).json({ ok: true });
  }
});

// ៥. Webhook ផ្លូវការសម្រាប់ TradingView (XAUUSD Only + URL Query ?key=... + Fast-Ack ការពារ Timeout 3s)
app.post('/tv-webhook', (req, res) => {
  if (!checkTvWebhookAuth(req, res)) return;
  const rawBody = typeof req.body === 'string' ? req.body.trim() : '';
  console.log(`[TV-WEBHOOK] Received (${rawBody.length} chars): ${rawBody.slice(0, 180)}`);

  res.status(200).json({ ok: true, queued: true, version: VERSION });

  setImmediate(async () => {
    try {
      await ensureCloudRestored();
      const result = await processSignal(rawBody);
      console.log('[TV-WEBHOOK] Result:', JSON.stringify(result));
    } catch (err) {
      console.error('[TV-WEBHOOK] Process Error:', err);
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`THONG V12.8 PRO V${VERSION} (Cent-First $5 Risk + Fast-Ack TV Webhook + Fakeout Parse + ADR Fallback + M15 TP1-100% Tracker) Live on port ${PORT}`);

  // ចាប់ផ្តើម Restore GitHub Gist ភ្លាមៗពេល Server បើក (មុនពេលអនុញ្ញាតឱ្យ Cron ឬ Save រត់)
  ensureCloudRestored().then(async () => {
    await registerTelegramWebhook();
    await getUsdEconomicNews({ force: true });
    await runBackgroundCronCycle();
  }).catch((err) => console.error('Startup Init Error:', err.message));

  // ម៉ោងដាស់ខាងក្នុងរៀងរាល់ ១០ នាទី (ជំនួយបន្ថែមលើ cron-job.org ពេលម៉ាស៊ីនភ្ញាក់)
  setInterval(() => {
    runBackgroundCronCycle().catch((err) => console.error('Internal Heartbeat Error:', err.message));
  }, 10 * 60000);
});

