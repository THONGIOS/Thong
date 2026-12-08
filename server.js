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

// ================= CONFIGURATION (V4.2 NEWS RADAR AI RELIABILITY + AUTO SCANNER) =================
const VERSION = '4.2-AUTO';
const NEWS_BLOCK_BEFORE_MIN = 10;         // ប្លុកមុន News ប្រអប់ក្រហម ១០ នាទី
const NEWS_BLOCK_AFTER_MIN = 3;           // ប្លុកក្រោយ News ប្រអប់ក្រហម ៣ នាទី
const POST_NEWS_WINDOW_MIN = 30;          // នាទីទី ៤–៣០ ក្រោយ News បើក 🔥 POST-NEWS MODE
const NEWS_PRE_WARN_MINUTES = 22;         // ដាស់តឿនមុន News ១១–២២ នាទី (ទាំងក្រហម និងទឹកក្រូច)
const SIDEWAYS_ADX_MIN = 20;              // ប្លុកសញ្ញា TradingView បើ ADX < 20
const AUTO_SCAN_ADX_MIN = 22;             // Auto-Scanner តម្រូវ ADX >= 22 ដើម្បីច្រោះយកតែសញ្ញាខ្លាំង
const AUTO_SCAN_MIN_SCORE = 75;           // Auto-Scanner ពិន្ទុអប្បបរមា 75/100
const AUTO_SCAN_COOLDOWN_MS = 45 * 60000; // គម្លាត ៤៥ នាទីរវាងសញ្ញា Auto-Scan ទិសដៅដូចគ្នា
const BREAKING_COOLDOWN_MS = 20 * 60000;  // គម្លាតអប្បបរមា ២០ នាទីរវាងសារ Breaking News
const NEWS_BIAS_REFRESH_MS = 90 * 60000;  // អាប់ដេត AI Daily News Bias រៀងរាល់ ៩០ នាទី
const CALENDAR_TTL_MS = 60 * 60000;       // Cache ប្រតិទិនជោគជ័យ ៦០ នាទី (ការពារ 429)
const CALENDAR_FAIL_BACKOFF_MS = 12 * 60000; // បើប្រតិទិនជាប់ 429/Error សម្រាក ១២ នាទីមុនសាកថ្មី
const DEDUP_COOLDOWN_MS = 120000;         // ការពារសារស្ទួន TradingView ២ នាទី
const ADX_CACHE_MS = 180000;              // Cache ADX ៣ នាទី
const PRICE_CACHE_MS = 15000;             // Cache តម្លៃផ្ទាល់ ១៥ វិនាទី
const SCAN_CACHE_MS = 60000;              // Cache ស្កេនក្រាហ្វ ៦០ វិនាទី
const GEMINI_TIMEOUT_MS = 35000;          // ពេលរង់ចាំ Gemini AI ៣៥ វិនាទី
const MAX_SIGNAL_HISTORY = 40;            // រក្សាប្រវត្តិសញ្ញា Auto/TradingView ៤០ ចុងក្រោយ
const NOTIFY_ON_NEWS_BLOCK = true;
const NOTIFY_ON_ORANGE_PRE_WARN = true;   // ដាស់តឿនមុន News ប្រអប់ទឹកក្រូច USD
const NOTIFY_ON_SIDEWAYS = false;
const ENABLE_AUTO_SCANNER = true;         // បើកម៉ាស៊ីន Render Auto-Scan XAUUSD
const ENABLE_BREAKING_RADAR = true;       // បើករ៉ាដាចាប់ព័ត៌មានបន្ទាន់ Finnhub

// ================= IN-MEMORY STATE =================
let cachedModel = '';
let cachedModelsList = [];
let lastAiError = '';
let lastAiOkKh = '';
let aiQueueTail = Promise.resolve();      // តម្រង់ជួរ AI កុំឱ្យបាញ់បុកគ្នាជាប់ 429 RPM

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
const recentSignalMap = new Map();
const seenBreakingIds = new Set();
let breakingSeeded = false;
let lastBreakingAlertMs = 0;
let isCronCycleRunning = false;

const mtfMemory = {};     // { XAUUSD: { '4H': {...}, '1H': {...}, '15M': {...} } }
const signalHistory = []; // ប្រវត្តិសញ្ញាសម្រាប់ Sync ទៅ Signal Log លើ Website អូតូ
let tdDailyCalls = { dateKey: '', count: 0 };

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
  lastPrice: null
};

// ================= ENV & HELPERS =================
function getGeminiKey() { return (process.env.GEMINI_API_KEY || process.env.Gemini || '').trim(); }
function getFinnhubKey() { return (process.env.FINNHUB_API_KEY || process.env.Finnhub || '').trim(); }
function getTwelveDataKey() { return (process.env.TWELVEDATA_API_KEY || process.env.TwelveData || '').trim(); }
function getTgToken() { return (process.env.TG_BOT_TOKEN || '').trim(); }
function getTgChat() { return (process.env.TG_CHAT_ID || '').trim(); }
function getAdminKey() { return (process.env.ADMIN_KEY || '').trim(); }

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function checkAdminAuth(req, res) {
  const secret = getAdminKey();
  if (!secret) return true;
  const provided = String(req.query.key || req.headers['x-admin-key'] || '').trim();
  if (provided === secret) return true;
  res.status(403).json({ ok: false, error: 'Forbidden: Invalid ADMIN_KEY' });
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

function isGoldMarketOpen(kh = getKhParts()) {
  if (kh.dayOfWeek === 6 && kh.hour >= 5) return false;
  if (kh.dayOfWeek === 0) return false;
  if (kh.dayOfWeek === 1 && kh.hour < 6) return false;
  return true;
}

function canonicalSymbol(raw) {
  const cleaned = String(raw || 'XAUUSD')
    .toUpperCase()
    .replace(/^.*:/, '')
    .replace(/[^A-Z0-9]/g, '')
    .replace(/(MICRO|PRO|RAW|ECN|STD|MINI|M|C)$/i, (m, g1, off, str) => {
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

function recordSignalHistory(entry) {
  const kh = getKhParts();
  const item = {
    id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timeMs: Date.now(),
    time: kh.logTime,
    source: entry.source || 'Render',
    symbol: canonicalSymbol(entry.symbol || 'XAUUSD'),
    tf: entry.tf || '15M',
    event: entry.event || 'XAUUSD Signal',
    grade: entry.grade || 'B',
    prob: entry.prob || entry.signal || '--',
    price: entry.price ? String(entry.price) : '--',
    summary: smartTrimKhmer(entry.summary || '', 220)
  };
  signalHistory.unshift(item);
  if (signalHistory.length > MAX_SIGNAL_HISTORY) signalHistory.pop();
  return item;
}

function extractGradeFromAi(aiText, fallback = 'B') {
  const m = String(aiText || '').match(/Grade\s*[:*]*\s*(A\+|A|B\+|B|SKIP)/i);
  return m ? m[1].toUpperCase() : fallback;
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
  if (khHour >= 19 && khHour <= 22) return { name: 'London–NY Overlap', icon: '🔥', note: 'វគ្គមាសដើរខ្លាំងបំផុត', active: true };
  if (khHour >= 13 && khHour <= 18) return { name: 'London Session', icon: '🇬🇧', note: 'វគ្គមាសដើរល្អ', active: true };
  if (khHour >= 6 && khHour <= 12) return { name: 'Asian Session', icon: '🌏', note: 'Volume តិច ប្រយ័ត្ន Sideways', active: false };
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
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/^\s*\*\s+/gm, '• ');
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

async function sendTelegram(text, parseMode = 'HTML') {
  const tgToken = getTgToken();
  const tgChat = getTgChat();
  if (!tgToken || !tgChat) return { ok: false, error: 'Missing TG_BOT_TOKEN or TG_CHAT_ID on Render' };
  try {
    const payload = { chat_id: tgChat, text, disable_web_page_preview: true };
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
    return { ok: false, error: err.message };
  }
}

// ================= 1. USD CALENDAR (MULTI-SOURCE FALLBACK + 429 BACKOFF) =================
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
const TIER1_GOLD_URGENT_RE = /\b(fed|fomc|powell|interest rate|rate cut|rate hike|cpi|ppi|nfp|nonfarm|payroll|inflation|recession|tariff|sanction|shutdown|war|missile|airstrike|invasion|ceasefire|central bank|treasury yield)\b|gold\s+(surges|plunges|jumps|drops|tumbles|hits|record|rallies|falls|slides)|dollar\s+(surges|plunges|dives|rallies|jumps|drops)|iran|israel|ukraine|russia/i;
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
    const goldBull = /cut|dovish|escalat|missile|airstrike|attack|tariff|shutdown|gold surge|gold jump|record high|recession|weak|cool|drop.*yield|dollar.*drop|safe.?haven/i.test(textAll) && !/temper|ceasefire|truce|peace|cool.*war|ease/i.test(textAll);
    const usdBull = /hike|hawkish|strong.*job|hot inflation|surge.*yield|dollar rall|dollar surg|gold drop|gold plunge|gold fall|ceasefire|truce|temper.*war|ease.*tension/i.test(textAll);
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

// វិភាគបម្រុងដោយក្បួន Macro Keyword ភ្លាមៗ (ករណី Gemini API ជាប់ Quota/429 មិនឱ្យចេញសារទទេ!)
function buildSmartHeadlineFallback(topList) {
  const joined = topList.map((n) => n.headline).join(' | ');
  const isDeescalate = /temper.*war|ceasefire|truce|peace|de-?escalat|ease.*tension|talks|diploma/i.test(joined);
  const isEscalate = /missile|airstrike|attack|invad|strike|escalat|sanction|tariff|shutdown|recession/i.test(joined) && !isDeescalate;
  const isDovish = /rate cut|dovish|cool.*inflation|weak.*job|unemployment.*rise|yield.*drop|dollar.*drop/i.test(joined);
  const isHawkish = /rate hike|hawkish|hot.*inflation|strong.*job|payroll.*beat|yield.*surg|dollar.*surg/i.test(joined);

  if (isDeescalate || isHawkish) {
    const reason = isDeescalate
      ? 'សញ្ញាបន្ធូរបន្ថយភាពតានតឹងសង្គ្រាម/ភូមិសាស្ត្រនយោបាយ កាត់បន្ថយតម្រូវការទិញមាសការពារហានិភ័យ។'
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

// វិភាគ & អាប់ដេត AI Daily News Bias ប្រចាំថ្ងៃ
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
    const summary = smartTrimKhmer(sMatch ? sMatch[1] : ai.text, 580);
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
  }
  return dailyNewsBias;
}

// ផ្ញើសារផែនការ News + AI Daily Gold Bias រៀងរាល់ព្រឹក (7:00-7:59 AM KH)
async function sendDailyGoldNewsBriefing({ force = false } = {}) {
  const kh = getKhParts();
  if (!force) {
    if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return { sent: false, reason: 'weekend' };
    if (kh.hour !== 7 || sentBriefDates.has(kh.dateKey)) return { sent: false, reason: 'not_time' };
  }

  const [events, newsItems, biasObj] = await Promise.all([
    getUsdEconomicNews({ force }),
    getFinnhubNewsItems('XAUUSD', 5, force),
    refreshDailyNewsBias(true)
  ]);

  if (!force) {
    sentBriefDates.add(kh.dateKey);
    if (sentBriefDates.size > 14) sentBriefDates.clear();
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

// ដាស់តឿនមុន News ១១–២២ នាទី (ទាំង 🔴 High និង 🟠 Medium)
async function checkPreNewsTelegramAlert() {
  const events = await getUsdEconomicNews();
  const now = Date.now();
  const line = '━━━━━━━━━━━━━━━━━━';

  for (const ev of events) {
    if (ev.impact === 'Medium' && !NOTIFY_ON_ORANGE_PRE_WARN) continue;
    const diffMin = Math.round((ev.timeMs - now) / 60000);
    if (diffMin >= 11 && diffMin <= NEWS_PRE_WARN_MINUTES && !notifiedNewsIds.has(ev.id)) {
      notifiedNewsIds.add(ev.id);
      const evTime = getKhParts(new Date(ev.timeMs)).timeStr;
      const isHigh = ev.impact === 'High';
      const header = isHigh
        ? `⏰ <b>ត្រៀមត្រេតម៉ោង News ប្រអប់ក្រហម (USD HIGH)</b>`
        : `🟠 <b>ប្រយ័ត្ន News ប្រអប់ទឹកក្រូច (USD MEDIUM)</b>`;
      const footer = isHigh
        ? `🛡️ <b>Smart News Filter:</b> ប្លុក Auto <b>មុន ${NEWS_BLOCK_BEFORE_MIN} នាទី – ក្រោយ ${NEWS_BLOCK_AFTER_MIN} នាទី</b> រួចបើក <b>🔥 POST-NEWS MODE</b> នាទីទី ៤!`
        : `⚠️ <i>មាសអាចញ័រ ៥–១០ ដុល្លារ ធ្វើឱ្យ Indicator លានកន្ទុយ — ប្រយ័ត្នដាក់ SL ជិតពេក!</i>`;

      const msg =
        `${header}\n` +
        `${line}\n` +
        `📰 <b>ព្រឹត្តិការណ៍:</b> ${escapeHtml(ev.title)}\n` +
        `⏳ <b>នៅសល់:</b> ប្រហែល <b>${diffMin} នាទី</b> (${evTime})\n` +
        `📊 Forecast: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>\n` +
        `${line}\n` +
        `${footer}`;
      await sendTelegram(msg);
    }
  }
}

// រ៉ាដាចាប់ព័ត៌មានបន្ទាន់ក្រៅប្រតិទិន (មាន Gemini AI + Smart Keyword Fallback ១០០%)
async function checkBreakingNewsRadar({ forceTest = false } = {}) {
  if (!ENABLE_BREAKING_RADAR && !forceTest) return { sent: false, reason: 'disabled' };
  if (!getFinnhubKey()) return { sent: false, reason: 'missing_finnhub_key' };

  const items = await getFinnhubNewsItems('XAUUSD', 15, true);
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
    // ប្រើ Smart Macro Keyword Fallback ភ្លាមបើ Gemini API ជាប់ 429/Timeout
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
  return {
    sent: true,
    engine: usedEngine,
    aiOk: aiRes.ok,
    aiError: aiRes.ok ? '' : aiRes.error,
    bias: dailyNewsBias.bias,
    headlines: topList.map((n) => n.headline)
  };
}

// ================= 3. TECHNICAL ENGINE & AUTONOMOUS AI SIGNAL SCANNER =================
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

async function performFullMarketScan(symbol = 'XAU/USD', { force = false } = {}) {
  const tdKey = getTwelveDataKey();
  if (!tdKey) return { ok: false, error: 'មិនទាន់មាន TwelveData Key លើ Render' };

  const sym = mapToTwelveDataSymbol(symbol) || 'XAU/USD';
  const now = Date.now();
  const cached = scanCacheMap.get(sym);
  if (!force && cached && now - cached.timeMs < SCAN_CACHE_MS) {
    return { ok: true, ...cached.result, tdCalls: getTdCallsCount(), cached: true };
  }

  const [r15, r1h] = await Promise.all([
    fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=15min&outputsize=210&apikey=${encodeURIComponent(tdKey)}`, {}, 9500),
    fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=1h&outputsize=210&apikey=${encodeURIComponent(tdKey)}`, {}, 9500)
  ]);

  if (!r15?.values || !r1h?.values) {
    return { ok: false, error: r15?.message || r1h?.message || 'TwelveData ទាញទៀនមិនបាន' };
  }

  const calls = trackTdCalls(2);
  const mapC = (arr) => arr.slice().reverse().map((x) => ({
    open: +x.open, high: +x.high, low: +x.low, close: +x.close, volume: +(x.volume || 0)
  }));
  const m15 = mapC(r15.values);
  const h1 = mapC(r1h.values);

  const lastM15 = m15[m15.length - 1];
  const prevM15 = m15[m15.length - 2] || lastM15;
  const cur = lastM15.close;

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
  const h1Trend = (cur > ema50H1 && ema50H1 > ema200) ? 'UP' : (cur < ema50H1 && ema50H1 < ema200) ? 'DOWN' : (cur > ema200 ? 'UP' : 'DOWN');
  const trend = isSideways ? 'SIDEWAYS' : h1Trend;

  const kh = getKhParts();
  const session = getSessionInfo(kh.hour);
  const cRange = prevM15.high - prevM15.low;
  const bodyRatio = cRange > 0 ? Math.abs(prevM15.close - prevM15.open) / cRange : 0;
  const strongBullCandle = prevM15.close > prevM15.open && bodyRatio >= 0.4;
  const strongBearCandle = prevM15.close < prevM15.open && bodyRatio >= 0.4;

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
    buyScore,
    sellScore,
    bestDir,
    bestScore,
    estSl,
    estTp1,
    estTp2,
    live: true
  };

  scanCacheMap.set(sym, { result, timeMs: now });
  priceCacheMap.set(sym, { price: result.cur, timeMs: now });
  return { ok: true, ...result, tdCalls: calls, cached: false };
}

// ម៉ាស៊ីនស្កេនសញ្ញាល្អៗដោយស្វ័យប្រវត្តិ (Render + AI + News Alignment)
async function runAutonomousGoldScanner({ force = false } = {}) {
  if (!ENABLE_AUTO_SCANNER && !force) return { status: 'DISABLED' };
  const kh = getKhParts();
  const now = Date.now();

  if (!force) {
    if (!isGoldMarketOpen(kh)) return { status: 'MARKET_CLOSED' };
    if (kh.hour >= 0 && kh.hour < 6) return { status: 'OFF_HOURS_SKIP' };

    const session = getSessionInfo(kh.hour);
    const intervalMs = session.active ? 15 * 60000 : 30 * 60000;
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

  const scan = await performFullMarketScan('XAU/USD', { force });
  autoScanState.lastRunMs = now;
  autoScanState.lastRunKh = kh.shortTime;

  if (!scan.ok) {
    autoScanState.lastSummary = `⚠️ ស្កេនមិនបាន: ${scan.error}`;
    return { status: 'SCAN_ERROR', error: scan.error };
  }

  autoScanState.lastPrice = scan.cur;
  autoScanState.lastAdx = scan.adx;
  autoScanState.lastScore = scan.bestScore;
  autoScanState.lastDir = scan.bestDir;

  const minAdxRequired = newsStatus.postNewsEvent ? 18 : AUTO_SCAN_ADX_MIN;

  if (!force && scan.adx < minAdxRequired) {
    autoScanState.lastSummary = `⚪ Sideways (ADX ${scan.adx} < ${minAdxRequired}) • មិនផ្ញើសញ្ញា`;
    return { status: 'SKIP_SIDEWAYS', adx: scan.adx, score: scan.bestScore };
  }

  if (!force && scan.bestScore < AUTO_SCAN_MIN_SCORE) {
    autoScanState.lastSummary = `🟡 កំពុងរង់ចាំ (${scan.bestDir} ${scan.bestScore}% < ${AUTO_SCAN_MIN_SCORE}%)`;
    return { status: 'SKIP_LOW_SCORE', dir: scan.bestDir, score: scan.bestScore };
  }

  if (!force && autoScanState.lastSignalDir === scan.bestDir && (now - autoScanState.lastSignalMs) < AUTO_SCAN_COOLDOWN_MS) {
    autoScanState.lastSummary = `⏳ Cooldown (${scan.bestDir} ${scan.bestScore}%)`;
    return { status: 'SKIP_COOLDOWN', dir: scan.bestDir, score: scan.bestScore };
  }

  let newsConflictTxt = '✅ ស្រប/មិនផ្ទុយ News ប្រចាំថ្ងៃ';
  if ((scan.bestDir === 'BUY' && biasObj.bias === 'BEARISH') || (scan.bestDir === 'SELL' && biasObj.bias === 'BULLISH')) {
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

ច្បាប់តឹងរ៉ឹង៖ បើព័ត៌មាន News ផ្ទុយខ្លាំង ឬទីផ្សារកំពុងដេញកំពូល/បាតងាយជាប់អន្ទាក់ សូមដាក់ Grade: SKIP ដោយត្រង់ៗ!
សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត តាមទម្រង់ខាងក្រោមនេះបេះបិទ៖

⭐ **Grade:** [A+ / A / B+ / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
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
    autoScanState.lastSummary = `⚠️ AI Error ពេល Auto-Scan`;
    return { status: 'AI_ERROR', error: aiRes.error };
  }

  const grade = extractGradeFromAi(aiRes.text, 'B+');
  const isSkip = grade === 'SKIP';
  if (isSkip && !force) {
    autoScanState.lastSummary = `🛡️ AI ជម្រុះចោល SKIP (${scan.bestDir} ${scan.bestScore}% ដោយសារ News/R:R)`;
    return { status: 'AI_REJECTED_SKIP', dir: scan.bestDir, score: scan.bestScore };
  }

  if (!force) {
    autoScanState.lastSignalMs = now;
    autoScanState.lastSignalDir = scan.bestDir;
  }
  autoScanState.lastSummary = `✅ បាញ់សញ្ញា ${scan.bestDir} (${scan.bestScore}%) @ $${scan.cur}`;

  recordSignalHistory({
    source: force ? '🧪 Test Auto-Scan' : '🤖 Render Auto-Scan',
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
    ? `🧪 <b>TEST AI AUTO-SCAN • XAUUSD (M15/H1)</b>`
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS AI AUTO-SCAN • XAUUSD</b>`
      : `🤖 <b>AI AUTO-SCAN SIGNAL • XAUUSD</b>`;

  const msg =
    `${titleLine}\n` +
    `${line}\n` +
    `🟡 <b>គូប្រាក់:</b> <code>XAUUSD (M15 + H1)</code>\n` +
    `${sigIcon} <b>សញ្ញា:</b> <b>${scan.bestDir}</b> @ <code>$${scan.cur}</code> (ពិន្ទុ <b>${scan.bestScore}%</b>)\n` +
    `📊 <b>ADX:</b> <code>${scan.adx}</code>  |  <b>RSI:</b> <code>${scan.rsi}</code>  |  🤖 <code>${escapeHtml(aiRes.model)}</code>\n` +
    `${session.icon} <b>វគ្គ:</b> ${session.name}\n` +
    `🧭 <b>News Bias:</b> ${escapeHtml(biasObj.label)}\n` +
    `📅 <b>News:</b> ${escapeHtml(calWarning)}\n` +
    `${line}\n` +
    `${formatTgHtml(aiRes.text)}\n` +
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
    aiSkipped: isSkip,
    model: aiRes.model
  };
}

// ================= 4. SMART PARSER, DEDUP, MTF CONFLUENCE & TWELVEDATA =================
function normalizeTf(tf) {
  const t = String(tf || '15M').toUpperCase().replace(/\s+/g, '');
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
      tf: normalizeTf(jsonData.tf || '15M'),
      signal: String(jsonData.signal || 'BUY').toUpperCase(),
      price: jsonData.price !== undefined ? String(jsonData.price) : '',
      adx: jsonData.adx !== undefined && jsonData.adx !== '' ? Number(jsonData.adx) : null,
      indSl: jsonData.sl ? String(jsonData.sl) : '',
      indTp1: jsonData.tp1 ? String(jsonData.tp1) : '',
      indTp2: jsonData.tp2 ? String(jsonData.tp2) : '',
      note: String(jsonData.note || ''),
      rawText: rawBody
    };
  }

  const txt = rawBody || 'XAUUSD THONG 12.5 Signal';
  const symMatch = txt.match(/\b(?:[A-Z0-9_]+:)?(XAUUSD[a-zA-Z0-9.]*|GOLD[a-zA-Z0-9.]*|BTCUSD[T]?|ETHUSD[T]?|SOLUSD[T]?|ONDOUSD[T]?|EURUSD|GBPUSD|USDJPY|US30|NAS100|US100|SPX500)\b/i);
  const tfMatch = txt.match(/\b(1m|3m|5m|15m|30m|45m|1h|2h|4h|1d|M1|M5|M15|M30|H1|H4|D1)\b/i);
  const priceMatch = txt.match(/(?:entry|@|price|at)\s*[:=]?\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const adxMatch = txt.match(/adx\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const slMatch = txt.match(/\bsl\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const tp1Match = txt.match(/\btp\s*1\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const tp2Match = txt.match(/\btp\s*2\s*[:=]\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);

  const isSell = /\b(SELL|SHORT|BEARISH)\b/i.test(txt);
  const isBuy = /\b(BUY|LONG|BULLISH)\b/i.test(txt);
  const signal = isSell && !isBuy ? 'SELL' : isBuy ? 'BUY' : 'ALERT';

  const hasEntryField = /\bentry\s*[:=]/i.test(txt);
  const looksLikeResult = /\b(TP\s*1?\s*HIT|TP\s*2\s*HIT|HIT\s*TP|REACHED|BREAKEVEN|SL\s*[-–>→]+\s*BE|SL\s*HIT|STOP\s*LOSS\s*HIT|CLOSED|PROFIT\s*TAKEN|EARLY\s*EXIT)\b|ប៉ះ\s*(TP|SL)|កាត់ខាត|យកចំណេញ/i.test(txt);
  const isStatusUpdate = looksLikeResult && !hasEntryField;

  return {
    mode: 'TEXT',
    isStatusUpdate,
    symbol: canonicalSymbol(symMatch ? symMatch[1] : 'XAUUSD'),
    tf: normalizeTf(tfMatch ? tfMatch[1] : '15M'),
    signal,
    price: priceMatch ? priceMatch[1].replace(/,/g, '') : '',
    adx: adxMatch ? Number(adxMatch[1]) : null,
    indSl: slMatch ? slMatch[1].replace(/,/g, '') : '',
    indTp1: tp1Match ? tp1Match[1].replace(/,/g, '') : '',
    indTp2: tp2Match ? tp2Match[1].replace(/,/g, '') : '',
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
  return map[t] || '15min';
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

// ================= 5. GEMINI AUTO-DETECT STABLE + LATEST FLASH + QUEUED RETRY =================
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
      .filter((name) => /^gemini-/i.test(name) && !badPattern.test(name));

    // ផ្តល់អាទិភាព Flash ដែលមានស្ថិរភាព (GA) មុន Preview/Exp ដើម្បីកុំឱ្យងាយជាប់ 429 RPM
    valid.sort((a, b) => {
      const aFlash = /flash/i.test(a) ? 1 : 0;
      const bFlash = /flash/i.test(b) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      const aExp = /lite|preview|exp/i.test(a) ? 1 : 0;
      const bExp = /lite|preview|exp/i.test(b) ? 1 : 0;
      if (aExp !== bExp) return aExp - bExp;
      return getModelVersion(b) - getModelVersion(a);
    });

    cachedModelsList = valid.slice(0, 5);
    if (cachedModelsList.length && !cachedModel) cachedModel = cachedModelsList[0];
    return [...cachedModelsList];
  } catch (err) {
    console.error('ListModels Error:', err.message);
    return [...cachedModelsList];
  }
}

async function executeGeminiRequest(prompt) {
  const geminiKey = getGeminiKey();
  if (!geminiKey) return { ok: false, error: 'មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ', model: '' };

  let models = await getAvailableGeminiModels(geminiKey);
  for (const fallbackM of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
    if (!models.includes(fallbackM)) models.push(fallbackM);
  }

  const safetySettings = [
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
  ];

  let lastErr = '';
  for (let idx = 0; idx < models.length; idx++) {
    const model = models[idx];
    try {
      const gRes = await fetchJsonWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            safetySettings
          })
        },
        GEMINI_TIMEOUT_MS
      );
      const cand = gRes?.candidates?.[0];
      const txt = cand?.content?.parts?.[0]?.text;
      if (txt) {
        cachedModel = model;
        lastAiError = '';
        lastAiOkKh = getKhParts().shortTime;
        return { ok: true, text: txt.trim(), model };
      } else {
        const reason = cand?.finishReason || gRes?.promptFeedback?.blockReason || gRes?.error?.message || 'Empty response';
        lastErr = `[${model}] ${reason}`;
        if (model === cachedModel) cachedModel = '';
      }
    } catch (err) {
      lastErr = `[${model}] ${err.message}`;
      console.error(`Gemini fallback after error (${model}):`, err.message);
      if (model === cachedModel) cachedModel = '';
      // បើជាប់ 429 ឬ 503 សម្រាក 1.8s មុនសាកម៉ូដែលបន្ទាប់
      if (/429|503|quota|rate|overload|timeout/i.test(err.message) && idx < models.length - 1) {
        await sleep(1800);
      }
    }
  }
  lastAiError = lastErr || 'Gemini request failed';
  return { ok: false, error: lastAiError, model: '' };
}

// តម្រង់ជួរសំណើ AI ឱ្យឆ្លងម្តង ១ (រក្សាគម្លាត 900ms) ដើម្បីការពារ 429 RPM ពេល Cron ដើរព្រមគ្នា
function callGeminiAuto(prompt) {
  const run = async () => {
    const res = await executeGeminiRequest(prompt);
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
      `${headerIcon} <b>THONG 12.5 • TRADE UPDATE</b>\n` +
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

  // ២. ឆែក Smart News + Daily News Bias + Finnhub + TwelveData ADX ព្រមគ្នា
  const [newsStatus, headlines, liveAdx, biasObj] = await Promise.all([
    checkUsdNewsWindow(),
    getFinnhubHeadlines(parsed.symbol),
    parsed.adx === null ? fetchLiveAdx(parsed.symbol, parsed.tf) : Promise.resolve(parsed.adx),
    refreshDailyNewsBias(false)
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

  // ៤. ប្លុក Sideways (ADX < 20)
  if (!isTest && !newsStatus.postNewsEvent && finalAdx !== null && !isNaN(finalAdx) && finalAdx < SIDEWAYS_ADX_MIN) {
    if (NOTIFY_ON_SIDEWAYS) {
      await sendTelegram(`⛔ <b>ប្លុកសញ្ញា Sideways</b>: ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) — ADX = ${finalAdx}`);
    }
    return { status: 'BLOCKED_SIDEWAYS', symbol: parsed.symbol, adx: finalAdx };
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
    parsed.indTp2 ? `TP2=${parsed.indTp2}` : ''
  ].filter(Boolean).join(', ');

  const headlinesTxt = headlines.length ? headlines.join('\n') : 'គ្មានព័ត៌មានបន្ទាន់ថ្មី';
  const prompt = `អ្នកជាអ្នកវិភាគទីផ្សារអាជីពប្រព័ន្ធ THONG 12.5 (SMC, Liquidity Sweep, FVG, Pullback + Macro News Shield)។
វិភាគសញ្ញា TradingView ខាងក្រោម៖
- គូប្រាក់: ${parsed.symbol} | Timeframe: ${parsed.tf} | សញ្ញា: ${parsed.signal}${parsed.price ? ` @ $${parsed.price}` : ''}
- វគ្គទីផ្សារ: ${session.name} (${session.note})
- ADX: ${finalAdx !== null ? finalAdx : 'N/A'}
- MTF Confluence: ${mtf.lineText || 'ទើបទទួល 1 TF'} ${mtf.verdict ? `(${mtf.verdict})` : ''}
- កម្រិតពី Indicator: ${indLevels || 'គ្មាន'}
- សារដើមពី Indicator: ${parsed.note}
- ស្ថានភាពប្រតិទិន USD: ${newsNote}
- AI Daily News Bias: ${biasObj.label} (${biasObj.summary})
- ការផ្ទៀង News vs Indicator: ${newsConflict ? '⚠️ ប្រយ័ត្នខ្លាំង! សញ្ញា Indicator ផ្ទុយនឹង News ប្រចាំថ្ងៃ — បើហានិភ័យខ្ពស់ សូមព្រមានឱ្យបន្ថយ Lot ឬ SKIP' : 'ស្រប ឬមិនផ្ទុយ News'}
- ព័ត៌មានបន្ទាន់ Finnhub:
${headlinesTxt}${extraRule}

សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត និងធ្វើតាមទម្រង់ Emoji ខាងក្រោមនេះបេះបិទ (មិនបាច់បន្ថែមបុព្វកថាទេ)៖

⭐ **Grade:** [A+ / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
💡 [ហេតុផលខ្លី ១ បន្ទាត់ បញ្ជាក់ Trend/MTF/News និង Lot — ព្រមានច្បាស់បើ Indicator ផ្ទុយ News!]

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

  const grade = extractGradeFromAi(aiText, 'B');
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
    ? `🧪 <b>TEST SIGNAL • THONG 12.5 PRO V${VERSION}</b>`
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS MODE • THONG 12.5 PRO</b>`
      : `🏆 <b>THONG 12.5 PRO • AI SIGNAL</b>`;

  let extraLines = `\n${session.icon} <b>វគ្គ:</b> ${session.name}`;
  if (parsed.symbol === 'XAUUSD') {
    extraLines += `\n🧭 <b>News Bias:</b> ${escapeHtml(biasObj.label)}`;
    if (newsConflict) extraLines += `\n⚠️ <b>ប្រយ័ត្ន:</b> Indicator ផ្ទុយទិស News ប្រចាំថ្ងៃ!`;
  }
  if (mtf.lineText) extraLines += `\n🧭 <b>MTF:</b> ${mtf.lineText}`;
  if (mtf.verdict) extraLines += `\n${mtf.verdict}`;

  if (newsStatus.postNewsEvent) {
    extraLines += `\n🔥 <b>Post-News:</b> ${escapeHtml(newsStatus.postNewsEvent.title)} (ចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី • បន្ថយ Lot 50%)`;
  } else if (newsStatus.prepEvent) {
    extraLines += `\n🔴 <b>ប្រយ័ត្ន News:</b> ${escapeHtml(newsStatus.prepEvent.title)} (ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត)`;
  } else if (newsStatus.mediumSoonEvent) {
    extraLines += `\n🟠 <b>News ទឹកក្រូច:</b> ${escapeHtml(newsStatus.mediumSoonEvent.title)}`;
  }

  if (parsed.mode === 'TEXT') {
    extraLines += `\n📩 <i>${escapeHtml(parsed.rawText.slice(0, 140))}</i>`;
  }

  const msg =
    `${titleLine}\n` +
    `${line}\n` +
    `${symIcon} <b>គូប្រាក់:</b> <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>\n` +
    `${sigIcon} <b>សញ្ញា:</b> <b>${escapeHtml(parsed.signal)}</b>${pricePart}\n` +
    `${adxPart}${modelPart}${extraLines}\n` +
    `${line}\n` +
    `${formatTgHtml(aiText)}\n` +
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
    newsBias: biasObj.bias,
    model: usedModel
  };
}

// ================= BACKGROUND CRON CYCLE (SEQUENTIAL AI TO PREVENT 429 BURSTS) =================
async function runBackgroundCronCycle() {
  if (isCronCycleRunning) return;
  isCronCycleRunning = true;
  try {
    await getUsdEconomicNews({ force: false });
    await checkPreNewsTelegramAlert();
    await sendDailyGoldNewsBriefing({ force: false });
    await checkBreakingNewsRadar({ forceTest: false });
    await refreshDailyNewsBias(false);
    await runAutonomousGoldScanner({ force: false });
  } catch (err) {
    console.error('Background Cron Error:', err.message);
  } finally {
    isCronCycleRunning = false;
  }
}

// ================= ROUTES =================

// ១. ទំព័រដើម (cron-job.org Ping រៀងរាល់ 10 នាទី)
app.get('/', async (req, res) => {
  try {
    setImmediate(() => runBackgroundCronCycle());

    const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
    const nextTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} [${newsInfo.nextEvent.impact}] (in ${newsInfo.nextEvent.diffMin}m)`
      : (newsInfo.calendarSource === 'rate-limited' ? 'Retrying in background' : 'None this week');

    res.send(
      `✅ THONG 12.5 PRO V${VERSION} Live! | Calendar: ${newsInfo.calendarSource} (${newsInfo.totalWeekHigh} Red / ${newsInfo.totalWeekMedium} Orange, Next: ${nextTxt}) | ` +
      `AI Auto-Scan XAUUSD: ${ENABLE_AUTO_SCANNER ? 'ON' : 'OFF'} (${autoScanState.lastSummary}) | ` +
      `Daily News Bias: ${dailyNewsBias.bias} | Model: ${cachedModel || 'Auto'} | ` +
      `Cloud Signals: ${signalHistory.length} | TD Calls: ${getTdCallsCount()}/800`
    );
  } catch (err) {
    res.send(`✅ THONG 12.5 PRO V${VERSION} Live!`);
  }
});

// ២. Website Bridge — Status, Daily News Bias, Auto-Scan State, MTF & Cloud Signal History
app.get('/api/status', async (req, res) => {
  try {
    const geminiKey = getGeminiKey();
    if (!cachedModel && geminiKey) {
      await getAvailableGeminiModels(geminiKey);
    }
    const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
    if (!calendarCache.events.length) {
      setImmediate(() => getUsdEconomicNews({ force: false }));
    }
    const kh = getKhParts();
    res.json({
      ok: true,
      version: VERSION,
      khTime: kh.timeStr,
      session: getSessionInfo(kh.hour),
      model: cachedModel || 'Auto-Detect',
      lastAiOkKh,
      lastAiError,
      hasGemini: !!geminiKey,
      hasFinnhub: !!getFinnhubKey(),
      hasTwelveData: !!getTwelveDataKey(),
      hasTelegram: !!(getTgToken() && getTgChat()),
      hasAdminKey: !!getAdminKey(),
      tdCalls: getTdCallsCount(),
      dailyNewsBias,
      autoScan: autoScanState,
      smartNewsFilter: { beforeMin: NEWS_BLOCK_BEFORE_MIN, afterMin: NEWS_BLOCK_AFTER_MIN, postWindowMin: POST_NEWS_WINDOW_MIN },
      mtfMemory,
      signalHistory: signalHistory.slice(0, 25),
      news: {
        danger: newsInfo.dangerEvent,
        postNews: newsInfo.postNewsEvent,
        prep: newsInfo.prepEvent,
        mediumSoon: newsInfo.mediumSoonEvent,
        next: newsInfo.nextEvent,
        totalWeekHigh: newsInfo.totalWeekHigh,
        totalWeekMedium: newsInfo.totalWeekMedium,
        source: newsInfo.calendarSource,
        error: newsInfo.calendarError
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ២.៥ Website Bridge — Cloud Signal History endpoint
app.get('/api/signals', (req, res) => {
  res.json({ ok: true, count: signalHistory.length, signals: signalHistory });
});

// ៣. Website Bridge — Live Price (Cached 15s)
app.get('/api/price', async (req, res) => {
  try {
    const tdKey = getTwelveDataKey();
    if (!tdKey) return res.status(400).json({ ok: false, error: 'មិនទាន់មាន TwelveData Key លើ Render' });

    const sym = mapToTwelveDataSymbol(req.query.symbol || 'XAU/USD') || 'XAU/USD';
    const now = Date.now();
    const cached = priceCacheMap.get(sym);
    if (cached && now - cached.timeMs < PRICE_CACHE_MS) {
      return res.json({ ok: true, symbol: sym, price: cached.price, tdCalls: getTdCallsCount(), cached: true });
    }

    const data = await fetchJsonWithTimeout(
      `https://api.twelvedata.com/price?symbol=${encodeURIComponent(sym)}&apikey=${encodeURIComponent(tdKey)}`,
      {},
      6500
    );
    if (data && data.price) {
      const price = parseFloat(data.price);
      priceCacheMap.set(sym, { price, timeMs: now });
      const calls = trackTdCalls(1);
      return res.json({ ok: true, symbol: sym, price, tdCalls: calls, cached: false });
    }
    res.status(502).json({ ok: false, error: data?.message || 'TwelveData មិនឆ្លើយតប' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៤. Website Bridge — Auto Indicator Scan M15/H1 (Cached 60s)
app.get('/api/scan', async (req, res) => {
  try {
    const result = await performFullMarketScan(req.query.symbol || 'XAU/USD', { force: req.query.force === '1' });
    if (result.ok) return res.json(result);
    res.status(502).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៥. Website Bridge — Real Weekly USD Calendar
app.get('/api/calendar', async (req, res) => {
  try {
    const events = await getUsdEconomicNews({ force: req.query.force === '1' });
    const newsInfo = await checkUsdNewsWindow({ cacheOnly: true });
    res.json({
      ok: true,
      events,
      source: calendarCache.source,
      error: calendarCache.lastError,
      status: newsInfo
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៦. Website Bridge — Live Finnhub News + AI Daily News Bias
app.get('/api/news', async (req, res) => {
  try {
    const fhKey = getFinnhubKey();
    if (!fhKey) return res.status(400).json({ ok: false, error: 'មិនទាន់មាន Finnhub Key លើ Render' });
    const [items, biasObj] = await Promise.all([
      getFinnhubNewsItems(req.query.symbol || 'XAUUSD', 10, req.query.force === '1'),
      refreshDailyNewsBias(req.query.force === '1')
    ]);
    res.json({ ok: true, items, dailyNewsBias: biasObj });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៧. Website Bridge — Gemini AI Analysis
app.post('/api/analyze', async (req, res) => {
  try {
    const body = parseJsonBody(req.body);
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ ok: false, error: 'Missing prompt' });

    const aiRes = await callGeminiAuto(prompt);
    if (aiRes.ok) return res.json({ ok: true, text: aiRes.text, model: aiRes.model });
    res.status(502).json({ ok: false, error: aiRes.error });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៨. Website Bridge — Send Telegram via Render
app.post('/api/telegram', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  try {
    const body = parseJsonBody(req.body);
    const text = String(body.text || '').trim();
    if (!text) return res.status(400).json({ ok: false, error: 'Missing text' });

    const parseMode = body.parse_mode === 'HTML' ? 'HTML' : '';
    const tgRes = await sendTelegram(text, parseMode);
    if (tgRes.ok) return res.json({ ok: true });
    res.status(502).json({ ok: false, error: tgRes.description || tgRes.error || 'Telegram send failed' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៩. តេស្ត ១ ចុច — របាយការណ៍ News ប្រចាំថ្ងៃ + AI Gold Bias: /test-news?run=1
app.get('/test-news', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  if (req.query.run !== '1') {
    return res.send('ℹ️ ដើម្បីតេស្តផ្ញើរបាយការណ៍ News ប្រចាំថ្ងៃ + AI Gold Bias ចូល Telegram សូមបើក: /test-news?run=1');
  }
  try {
    const result = await sendDailyGoldNewsBriefing({ force: true });
    res.json({ ok: true, ...result, dailyNewsBias });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ១០. តេស្ត ១ ចុច — Breaking News Radar + AI ភ្លាមៗ: /test-radar?run=1
app.get('/test-radar', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  if (req.query.run !== '1') {
    return res.send('ℹ️ ដើម្បីតេស្ត Breaking News Radar + Gemini AI បាញ់ចូល Telegram ភ្លាមៗ សូមបើក: /test-radar?run=1');
  }
  try {
    const result = await checkBreakingNewsRadar({ forceTest: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ១១. តេស្ត ១ ចុច — Render AI Auto-Scan XAUUSD ភ្លាមៗ: /test-scan?run=1
app.get('/test-scan', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  if (req.query.run !== '1') {
    return res.send('ℹ️ ដើម្បីតេស្តឱ្យ Render ស្កេនមាស XAUUSD + វិភាគ AI បាញ់ចូល Telegram ភ្លាមៗ សូមបើក: /test-scan?run=1');
  }
  try {
    const result = await runAutonomousGoldScanner({ force: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ១២. តេស្ត ១ ចុច — Webhook ដូចមុន: /test?run=1
app.get('/test', async (req, res) => {
  if (!checkAdminAuth(req, res)) return;
  if (req.query.run !== '1') {
    return res.send('ℹ️ ដើម្បីតេស្តបាញ់ចូល Telegram សូមបើក Link: /test?run=1');
  }
  try {
    const sample = JSON.stringify({
      symbol: req.query.symbol || 'XAUUSD',
      tf: req.query.tf || '1H',
      signal: req.query.signal || 'BUY',
      price: Number(req.query.price) || 3762.5,
      adx: Number(req.query.adx) || 28,
      note: 'THONG V12.5 PRO Live Test'
    });
    const result = await processSignal(sample, { bypassDedup: true, isTest: true });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ១៣. Webhook ផ្លូវការសម្រាប់ TradingView
app.post('/tv-webhook', async (req, res) => {
  try {
    const rawBody = typeof req.body === 'string' ? req.body.trim() : '';
    const result = await processSignal(rawBody);
    res.json(result);
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`THONG 12.5 PRO V${VERSION} (Queued AI + Breaking Radar Fallback + Multi-Source Calendar) Live on port ${PORT}`);
  setTimeout(async () => {
    await getUsdEconomicNews({ force: true });
    await checkBreakingNewsRadar({ forceTest: false });
    await refreshDailyNewsBias(false);
  }, 3000);
});
