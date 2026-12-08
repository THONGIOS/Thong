const express = require('express');
const app = express();

// ================= CORS & BODY PARSER =================
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.text({ type: '*/*', limit: '1mb' }));

// ================= CONFIGURATION (V4.0 NEWS RADAR + AUTO AI SCANNER) =================
const VERSION = '4.0-AUTO';
const NEWS_BLOCK_BEFORE_MIN = 10;       // ប្លុកមុន News ប្រអប់ក្រហម ១០ នាទី
const NEWS_BLOCK_AFTER_MIN = 3;         // ប្លុកក្រោយ News ប្រអប់ក្រហម ៣ នាទី
const POST_NEWS_WINDOW_MIN = 30;        // នាទីទី ៤–៣០ ក្រោយ News បើក 🔥 POST-NEWS MODE
const NEWS_PRE_WARN_MINUTES = 22;       // ដាស់តឿនមុន News ១១–២២ នាទី (ទាំងក្រហម និងទឹកក្រូច)
const SIDEWAYS_ADX_MIN = 20;            // ប្លុកសញ្ញា TradingView បើ ADX < 20
const AUTO_SCAN_ADX_MIN = 22;           // Auto-Scanner តម្រូវ ADX >= 22 ដើម្បីច្រោះយកតែសញ្ញាខ្លាំង
const AUTO_SCAN_MIN_SCORE = 75;         // Auto-Scanner ពិន្ទុអប្បបរមា 75/100
const AUTO_SCAN_COOLDOWN_MS = 45 * 60000; // គម្លាត ៤៥ នាទីរវាងសញ្ញា Auto-Scan ទិសដៅដូចគ្នា
const BREAKING_COOLDOWN_MS = 20 * 60000;  // គម្លាតអប្បបរមា ២០ នាទីរវាងសារ Breaking News
const NEWS_BIAS_REFRESH_MS = 90 * 60000;  // អាប់ដេត AI Daily News Bias រៀងរាល់ ៩០ នាទី
const DEDUP_COOLDOWN_MS = 120000;       // ការពារសារស្ទួន TradingView ២ នាទី
const ADX_CACHE_MS = 180000;            // Cache ADX ៣ នាទី
const PRICE_CACHE_MS = 15000;           // Cache តម្លៃផ្ទាល់ ១៥ វិនាទី
const SCAN_CACHE_MS = 60000;            // Cache ស្កេនក្រាហ្វ ៦០ វិនាទី
const GEMINI_TIMEOUT_MS = 35000;        // ពេលរង់ចាំ Gemini AI ៣៥ វិនាទី
const NOTIFY_ON_NEWS_BLOCK = true;
const NOTIFY_ON_ORANGE_PRE_WARN = true; // ដាស់តឿនមុន News ប្រអប់ទឹកក្រូច USD
const NOTIFY_ON_SIDEWAYS = false;
const ENABLE_AUTO_SCANNER = true;       // បើកម៉ាស៊ីន Render Auto-Scan XAUUSD
const ENABLE_BREAKING_RADAR = true;     // បើករ៉ាដាចាប់ព័ត៌មានបន្ទាន់ Finnhub

// ================= IN-MEMORY STATE =================
let cachedModel = '';
let cachedModelsList = [];
let calendarCache = { updatedAt: 0, events: [] };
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

const mtfMemory = {}; // { XAUUSD: { '4H': {...}, '1H': {...}, '15M': {...} } }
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
    shortTime: `${pad(hour)}:${pad(min)}`
  };
}

function isGoldMarketOpen(kh = getKhParts()) {
  // ផ្សារមាសបិទ៖ សៅរ៍ 05:00 KH ដល់ ចន្ទ 06:00 KH
  if (kh.dayOfWeek === 6 && kh.hour >= 5) return false;
  if (kh.dayOfWeek === 0) return false;
  if (kh.dayOfWeek === 1 && kh.hour < 6) return false;
  return true;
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

// ================= 1. USD CALENDAR (BOTH RED HIGH + ORANGE MEDIUM) =================
async function getUsdEconomicNews() {
  const now = Date.now();
  if (calendarCache.events.length && now - calendarCache.updatedAt < 45 * 60 * 1000) {
    return calendarCache.events;
  }
  try {
    const data = await fetchJsonWithTimeout(
      'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
      { headers: { 'User-Agent': 'Mozilla/5.0 THONG124-Bot/4.0' } },
      7500
    );
    if (Array.isArray(data)) {
      const usdEvents = data
        .filter((ev) => ev.country === 'USD' && /high|medium/i.test(ev.impact || ''))
        .map((ev) => {
          const timeMs = new Date(ev.date).getTime();
          const kh = !isNaN(timeMs) ? getKhParts(new Date(timeMs)) : null;
          const isHigh = /high/i.test(ev.impact || '');
          const isInverse = /unemployment|jobless|claims/i.test(ev.title || '');
          return {
            id: `ff_${ev.title}_${ev.date}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
            title: ev.title,
            impact: isHigh ? 'High' : 'Medium',
            dateIso: ev.date,
            timeMs,
            khTime: kh ? kh.shortTime : '20:30',
            khDate: kh ? kh.shortDate : '',
            khDateKey: kh ? kh.dateKey : '',
            rule: isInverse ? 'inverse' : 'normal',
            forecast: ev.forecast || '',
            previous: ev.previous || '',
            actual: ev.actual || ''
          };
        })
        .filter((ev) => !isNaN(ev.timeMs))
        .sort((a, b) => a.timeMs - b.timeMs);

      calendarCache = { updatedAt: now, events: usdEvents };
      if (notifiedNewsIds.size > 150) notifiedNewsIds.clear();
      return usdEvents;
    }
  } catch (err) {
    console.error('Calendar Fetch Warning:', err.message);
  }
  return calendarCache.events;
}

async function checkUsdNewsWindow() {
  const allEvents = await getUsdEconomicNews();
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
    totalWeekMedium: medEvents.length
  };
}

// ================= 2. FINNHUB BREAKING NEWS RADAR + AI DAILY BIAS =================
const TIER1_GOLD_URGENT_RE = /\b(fed|fomc|powell|interest rate|rate cut|rate hike|cpi|ppi|nfp|nonfarm|payroll|inflation|recession|tariff|sanction|war|missile|airstrike|invasion|ceasefire|central bank|treasury yield)\b|gold\s+(surges|plunges|jumps|drops|tumbles|hits|record|rallies|falls|slides)|dollar\s+(surges|plunges|dives|rallies|jumps|drops)|iran|israel|ukraine|russia/i;
const MACRO_GOLD_RE = /gold|xau|usd|dollar|fed|fomc|powell|cpi|ppi|inflation|rate|treasury|yield|war|missile|tariff|geopolit|recession|gdp|jobless|unemployment|pmi|retail sales|central bank|oil/i;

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

    // Deduplicate by normalized headline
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
    const goldBull = /cut|dovish|war|missile|airstrike|attack|tariff|gold surge|gold jump|record high|recession|weak|cool|drop.*yield|dollar.*drop|safe.?haven/i.test(textAll);
    const usdBull = /hike|hawkish|strong.*job|hot inflation|surge.*yield|dollar rall|dollar surg|gold drop|gold plunge|gold fall|ceasefire/i.test(textAll);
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

// វិភាគ & អាប់ដេត AI Daily News Bias ប្រចាំថ្ងៃ
async function refreshDailyNewsBias(force = false) {
  const now = Date.now();
  if (!force && dailyNewsBias.updatedAt && now - dailyNewsBias.updatedAt < NEWS_BIAS_REFRESH_MS) {
    return dailyNewsBias;
  }

  const [events, newsItems] = await Promise.all([
    getUsdEconomicNews(),
    getFinnhubNewsItems('XAUUSD', 8, force)
  ]);

  const kh = getKhParts();
  const todayEvents = events.filter((e) => e.khDateKey === kh.dateKey);
  const calTxt = todayEvents.length
    ? todayEvents.map((e) => `- [${e.impact}] ${e.khTime} KH: ${e.title} (Fc: ${e.forecast || '-'}, Prev: ${e.previous || '-'})`).join('\n')
    : 'ថ្ងៃនេះគ្មាន News ប្រអប់ក្រហម/ទឹកក្រូច USD ក្នុងប្រតិទិនទេ';
  const newsTxt = newsItems.length
    ? newsItems.slice(0, 6).map((n) => `- [${n.hm}] ${n.headline}`).join('\n')
    : 'គ្មានចំណងជើងព័ត៌មានថ្មី';

  const prompt = `អ្នកជាអ្នកវិភាគម៉ាក្រូសេដ្ឋកិច្ចមាស XAUUSD។ សង្ខេបឥទ្ធិពល News ប្រចាំថ្ងៃលើតម្លៃមាស៖
1. ប្រតិទិន USD ថ្ងៃនេះ (${kh.dateKey}):
${calTxt}
2. ព័ត៌មានបន្ទាន់ Finnhub:
${newsTxt}

ឆ្លើយតាមទម្រង់ ២ បន្ទាត់នេះបេះបិទ (មិនបាច់បុព្វកថា):
BIAS: [ជ្រើសតែ ១: BULLISH / BEARISH / VOLATILE / NEUTRAL]
SUMMARY: [សង្ខេបជាភាសាខ្មែរខ្លី ១-២ ប្រយោគ ប្រាប់ថា News ថ្ងៃនេះជំរុញមាសឡើង ឬចុះ និងគួរប្រយ័ត្នម៉ោងណាដែល Indicator អាចដើរខុស]`;

  const ai = await callGeminiAuto(prompt);
  if (ai.ok) {
    const bMatch = ai.text.match(/BIAS\s*:\s*(BULLISH|BEARISH|VOLATILE|NEUTRAL)/i);
    const sMatch = ai.text.match(/SUMMARY\s*:\s*([\s\S]+)/i);
    const bias = bMatch ? bMatch[1].toUpperCase() : 'NEUTRAL';
    const summary = (sMatch ? sMatch[1] : ai.text).replace(/\n+/g, ' ').trim().slice(0, 260);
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

// ផ្ញើសារផែនការ News + AI Daily Gold Bias រៀងរាល់ព្រឹក (7:00-7:59 AM KH ឬតេស្តដោយដៃ)
async function sendDailyGoldNewsBriefing({ force = false } = {}) {
  const kh = getKhParts();
  if (!force) {
    if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return { sent: false, reason: 'weekend' };
    if (kh.hour !== 7 || sentBriefDates.has(kh.dateKey)) return { sent: false, reason: 'not_time' };
  }

  const [events, newsItems, biasObj] = await Promise.all([
    getUsdEconomicNews(),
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
    `🤖 <i>Render V4.0 កំពុងបើករ៉ាដាចាប់ Breaking News & Auto-Scan មាស ២៤ ម៉ោង!</i>`;

  await sendTelegram(msg);
  return { sent: true, bias: biasObj.bias, todayEvents: todayEvents.length };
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

// រ៉ាដាចាប់ព័ត៌មានបន្ទាន់ក្រៅប្រតិទិន (សង្គ្រាម, ពន្ធគយ, Fed, ប្រាក់ដុល្លារ) រួចឱ្យ AI វាយតម្លៃភ្លាម
async function checkBreakingNewsRadar() {
  if (!ENABLE_BREAKING_RADAR || !getFinnhubKey()) return;
  const items = await getFinnhubNewsItems('XAUUSD', 15, true);
  if (!items.length) return;

  // លើកដំបូងក្រោយ Server ចាប់ផ្តើម៖ កត់ទុក ID ចាស់ៗកុំឱ្យ Spam សារចាស់
  if (!breakingSeeded) {
    items.forEach((n) => seenBreakingIds.add(n.id));
    breakingSeeded = true;
    return;
  }

  const now = Date.now();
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

  if (!freshUrgent.length) return;
  if (now - lastBreakingAlertMs < BREAKING_COOLDOWN_MS) return;

  lastBreakingAlertMs = now;
  const topList = freshUrgent.slice(0, 3);
  const headlinesBlock = topList.map((n) => `- [${n.hm}] ${n.headline} (${n.source})`).join('\n');

  const prompt = `អ្នកជាអ្នកវិភាគព័ត៌មានបន្ទាន់សម្រាប់អ្នកត្រេតមាស XAUUSD។ មានព័ត៌មានបន្ទាន់ទើបចេញ៖
${headlinesBlock}

ឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត ៣ បន្ទាត់បេះបិទ៖
📊 **ផលប៉ះពាល់លើមាស:** [🟢 ជំរុញមាសឡើង / 🔴 គាបមាសចុះ / ⚠️ អង្រួនខ្លាំង Indicator អាចដើរខុស]
💡 **មូលហេតុ:** [ពន្យល់ខ្លី ១ បន្ទាត់]
🛡️ **ការណែនាំភ្លាមៗ:** [ប្រាប់អ្នកត្រេតថាគួរប្រយ័ត្នអ្វី ឬរង់ចាំបោស SL]`;

  const aiRes = await callGeminiAuto(prompt);
  const kh = getKhParts();
  const line = '━━━━━━━━━━━━━━━━━━';

  // អាប់ដេត Daily News Bias ភ្លាមពេលមានព័ត៌មានបន្ទាន់
  if (aiRes.ok) {
    const txt = aiRes.text;
    const isBull = /ជំរុញមាសឡើង|bullish/i.test(txt);
    const isBear = /គាបមាសចុះ|bearish/i.test(txt);
    const isVol = /អង្រួនខ្លាំង|volatile|ដើរខុស/i.test(txt);
    dailyNewsBias = {
      bias: isVol ? 'VOLATILE' : (isBull && !isBear ? 'BULLISH' : isBear && !isBull ? 'BEARISH' : 'VOLATILE'),
      label: isVol ? '⚠️ Breaking News ញ័រខ្លាំង' : (isBull ? '🟢 Breaking News ជំរុញមាសឡើង' : isBear ? '🔴 Breaking News គាបមាសចុះ' : '⚠️ Breaking News ថ្មី'),
      summary: topList[0].headline.slice(0, 180),
      updatedAt: now,
      updatedKh: kh.shortTime,
      model: aiRes.model
    };
  }

  const msg =
    `🚨 <b>BREAKING NEWS RADAR • ប៉ះពាល់មាស (XAUUSD)</b>\n` +
    `${line}\n` +
    topList.map((n) => `📰 <code>[${n.hm}]</code> ${escapeHtml(n.headline)}`).join('\n') +
    `\n${line}\n` +
    `${formatTgHtml(aiRes.ok ? aiRes.text : '⚠️ មានព័ត៌មានបន្ទាន់ថ្មី! សូមប្រយ័ត្នទីផ្សារអង្រួនខ្លាំង និងមើល SL ឱ្យច្បាស់។')}\n` +
    `${line}\n` +
    `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;

  await sendTelegram(msg);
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
  const prevM15 = m15[m15.length - 2] || lastM15; // ទៀន M15 បិទដាច់ចុងក្រោយ (Non-Repaint)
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

  // គណនាពិន្ទុគុណភាពសញ្ញា (0-100)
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
    if (kh.hour >= 0 && kh.hour < 6) return { status: 'OFF_HOURS_SKIP' }; // ឈប់ស្កេន 12AM-6AM សន្សំកូតា & ការពារ Spread ធំ

    const session = getSessionInfo(kh.hour);
    const intervalMs = session.active ? 15 * 60000 : 30 * 60000; // 15m វគ្គ London/NY | 30m វគ្គ Asian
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

  // Cooldown 45 នាទី សម្រាប់ទិសដៅដូចគ្នា
  if (!force && autoScanState.lastSignalDir === scan.bestDir && (now - autoScanState.lastSignalMs) < AUTO_SCAN_COOLDOWN_MS) {
    autoScanState.lastSummary = `⏳ Cooldown (${scan.bestDir} ${scan.bestScore}%)`;
    return { status: 'SKIP_COOLDOWN', dir: scan.bestDir, score: scan.bestScore };
  }

  // ឆែកភាពស៊ីគ្នារវាង Technical Signal និង Daily News Bias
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

  const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD កម្រិតអាជីពប្រព័ន្ធ THONG 12.4 (SMC + Macro News Filter)។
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

  const isSkip = /Grade\s*[:*]*\s*SKIP/i.test(aiRes.text);
  if (isSkip && !force) {
    autoScanState.lastSummary = `🛡️ AI ជម្រុះចោល SKIP (${scan.bestDir} ${scan.bestScore}% ដោយសារ News/R:R)`;
    return { status: 'AI_REJECTED_SKIP', dir: scan.bestDir, score: scan.bestScore };
  }

  // បើជាប់តម្រងទាំងបច្ចេកទេស + News + Gemini AI → បាញ់ចូល Telegram!
  if (!force) {
    autoScanState.lastSignalMs = now;
    autoScanState.lastSignalDir = scan.bestDir;
  }
  autoScanState.lastSummary = `✅ បាញ់សញ្ញា ${scan.bestDir} (${scan.bestScore}%) @ $${scan.cur}`;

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
      symbol: String(jsonData.symbol || 'XAUUSD').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/USDT$/, 'USD'),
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
  const symMatch = txt.match(/\b(XAUUSD|XAUUSDc|GOLD|BTCUSD|BTCUSDT|ETHUSD|ETHUSDT|SOLUSD|SOLUSDT|ONDOUSD|ONDOUSDT|EURUSD|GBPUSD|USDJPY|US30|NAS100|US100|SPX500)\b/i);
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
    symbol: (symMatch ? symMatch[1] : 'XAUUSD').toUpperCase().replace(/USDT$/, 'USD'),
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
  const key = `${symbol}_${tf}_${signal}`;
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
  const now = Date.now();
  if (!mtfMemory[symbol]) mtfMemory[symbol] = {};

  if (signal === 'BUY' || signal === 'SELL') {
    mtfMemory[symbol][tf] = { signal, price, timeMs: now, timeKh: getKhParts().shortTime };
  }

  const maxAgeMs = { '4H': 24 * 3600000, '1H': 12 * 3600000, '15M': 4 * 3600000 };
  const tfs = ['4H', '1H', '15M'];
  const active = {};
  const parts = [];

  for (const k of tfs) {
    const rec = mtfMemory[symbol][k];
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
  const s = String(symbol || 'XAUUSD').toUpperCase().replace(/[^A-Z]/g, '').replace(/C$/, '');
  const map = {
    XAUUSD: 'XAU/USD', GOLD: 'XAU/USD',
    BTCUSD: 'BTC/USD', ETHUSD: 'ETH/USD', SOLUSD: 'SOL/USD',
    EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD', USDJPY: 'USD/JPY'
  };
  return map[s] || (symbol.includes('/') ? symbol : null);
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

// ================= 5. GEMINI AUTO-DETECT LATEST FLASH + AUTO FALLBACK =================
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

    valid.sort((a, b) => {
      const aFlash = /flash/i.test(a) ? 1 : 0;
      const bFlash = /flash/i.test(b) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      const vDiff = getModelVersion(b) - getModelVersion(a);
      if (vDiff !== 0) return vDiff;
      const aLite = /lite|preview|exp/i.test(a) ? 1 : 0;
      const bLite = /lite|preview|exp/i.test(b) ? 1 : 0;
      return aLite - bLite;
    });

    cachedModelsList = valid.slice(0, 4);
    if (cachedModelsList.length && !cachedModel) cachedModel = cachedModelsList[0];
    return [...cachedModelsList];
  } catch (err) {
    console.error('ListModels Error:', err.message);
    return [...cachedModelsList];
  }
}

async function callGeminiAuto(prompt) {
  const geminiKey = getGeminiKey();
  if (!geminiKey) return { ok: false, error: 'មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ', model: '' };

  let models = await getAvailableGeminiModels(geminiKey);
  if (!models.length) {
    cachedModel = '';
    models = ['gemini-2.5-flash'];
  } else if (!models.includes('gemini-2.5-flash')) {
    models.push('gemini-2.5-flash');
  }

  let lastErr = '';
  for (const model of models) {
    try {
      const gRes = await fetchJsonWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        },
        GEMINI_TIMEOUT_MS
      );
      const txt = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (txt) {
        cachedModel = model;
        return { ok: true, text: txt.trim(), model };
      } else {
        lastErr = `[${model}] ${gRes?.error?.message || 'Empty response'}`;
        if (model === cachedModel) cachedModel = '';
      }
    } catch (err) {
      lastErr = `[${model}] ${err.message}`;
      console.error(`Gemini fallback after error (${model}):`, err.message);
      if (model === cachedModel) cachedModel = '';
    }
  }
  return { ok: false, error: lastErr || 'Gemini request failed', model: '' };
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

  // ៥. MTF Confluence (4H / 1H / 15M)
  const mtf = updateAndGetMtfSummary(parsed.symbol, parsed.tf, parsed.signal, parsed.price);

  // ៦. Gemini AI (បញ្ចូល Daily News Bias + ប្រតិទិនក្រហម/ទឹកក្រូច ដើម្បីចាប់ពេល Indicator ផ្ទុយ News!)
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

  const newsConflict = (/XAU|GOLD/i.test(parsed.symbol) && ((parsed.signal === 'BUY' && biasObj.bias === 'BEARISH') || (parsed.signal === 'SELL' && biasObj.bias === 'BULLISH')));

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

  const symIcon = getSymbolEmoji(parsed.symbol);
  const sigIcon = /SELL|SHORT/i.test(parsed.signal) ? '🔴' : /BUY|LONG/i.test(parsed.signal) ? '🟢' : '⚡';
  const pricePart = parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : '';
  const adxPart = finalAdx !== null ? `📊 <b>ADX:</b> <code>${finalAdx}</code>` : '📊 <b>ADX:</b> <code>Auto</code>';
  const modelPart = usedModel ? `  |  🤖 <code>${escapeHtml(usedModel)}</code>` : '';

  const titleLine = isTest
    ? `🧪 <b>TEST SIGNAL • THONG 12.5 PRO V4.0</b>`
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS MODE • THONG 12.5 PRO</b>`
      : `🏆 <b>THONG 12.5 PRO • AI SIGNAL</b>`;

  let extraLines = `\n${session.icon} <b>វគ្គ:</b> ${session.name}`;
  if (/XAU|GOLD/i.test(parsed.symbol)) {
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
    newsBias: biasObj.bias,
    model: usedModel
  };
}

// ================= BACKGROUND CRON CYCLE (NON-BLOCKING FOR CRON-JOB.ORG) =================
async function runBackgroundCronCycle() {
  if (isCronCycleRunning) return;
  isCronCycleRunning = true;
  try {
    await Promise.allSettled([
      sendDailyGoldNewsBriefing({ force: false }),
      checkPreNewsTelegramAlert(),
      checkBreakingNewsRadar(),
      refreshDailyNewsBias(false)
    ]);
    await runAutonomousGoldScanner({ force: false });
  } catch (err) {
    console.error('Background Cron Error:', err.message);
  } finally {
    isCronCycleRunning = false;
  }
}

// ================= ROUTES =================

// ១. ទំព័រដើម (cron-job.org Ping រៀងរាល់ 10 នាទី — ឆ្លើយលឿន < 1s ហើយរត់រ៉ាដា & Auto-Scan នៅផ្ទៃខាងក្រោយ)
app.get('/', async (req, res) => {
  try {
    // ដំណើរការផ្ទៃខាងក្រោយដោយមិនឱ្យ cron-job.org Timeout
    setImmediate(() => runBackgroundCronCycle());

    const newsInfo = await checkUsdNewsWindow();
    const nextTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} [${newsInfo.nextEvent.impact}] (in ${newsInfo.nextEvent.diffMin}m)`
      : 'None this week';

    res.send(
      `✅ THONG 12.5 PRO V${VERSION} Live! | News Radar (Red+Orange+Finnhub): ON | ` +
      `AI Auto-Scan XAUUSD: ${ENABLE_AUTO_SCANNER ? 'ON' : 'OFF'} (${autoScanState.lastSummary}) | ` +
      `Daily News Bias: ${dailyNewsBias.bias} | Model: ${cachedModel || 'Auto'} | ` +
      `USD News: ${newsInfo.totalWeekHigh} Red / ${newsInfo.totalWeekMedium} Orange (Next: ${nextTxt}) | ` +
      `TD Calls: ${getTdCallsCount()}/800`
    );
  } catch (err) {
    res.send(`✅ THONG 12.5 PRO V${VERSION} Live!`);
  }
});

// ២. Website Bridge — Status, Daily News Bias, Auto-Scan State & MTF
app.get('/api/status', async (req, res) => {
  try {
    const geminiKey = getGeminiKey();
    if (!cachedModel && geminiKey) {
      await getAvailableGeminiModels(geminiKey);
    }
    const newsInfo = await checkUsdNewsWindow();
    const kh = getKhParts();
    res.json({
      ok: true,
      version: VERSION,
      khTime: kh.timeStr,
      session: getSessionInfo(kh.hour),
      model: cachedModel || 'Auto-Detect',
      hasGemini: !!geminiKey,
      hasFinnhub: !!getFinnhubKey(),
      hasTwelveData: !!getTwelveDataKey(),
      hasTelegram: !!(getTgToken() && getTgChat()),
      tdCalls: getTdCallsCount(),
      dailyNewsBias,
      autoScan: autoScanState,
      smartNewsFilter: { beforeMin: NEWS_BLOCK_BEFORE_MIN, afterMin: NEWS_BLOCK_AFTER_MIN, postWindowMin: POST_NEWS_WINDOW_MIN },
      mtfMemory,
      news: {
        danger: newsInfo.dangerEvent,
        postNews: newsInfo.postNewsEvent,
        prep: newsInfo.prepEvent,
        mediumSoon: newsInfo.mediumSoonEvent,
        next: newsInfo.nextEvent,
        totalWeekHigh: newsInfo.totalWeekHigh,
        totalWeekMedium: newsInfo.totalWeekMedium
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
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

// ៥. Website Bridge — Real Weekly USD Calendar (Red High + Orange Medium)
app.get('/api/calendar', async (req, res) => {
  try {
    const events = await getUsdEconomicNews();
    const newsInfo = await checkUsdNewsWindow();
    res.json({ ok: true, events, status: newsInfo });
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

// ១០. តេស្ត ១ ចុច — Render AI Auto-Scan XAUUSD ភ្លាមៗ: /test-scan?run=1
app.get('/test-scan', async (req, res) => {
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

// ១១. តេស្ត ១ ចុច — Webhook ដូចមុន: /test?run=1
app.get('/test', async (req, res) => {
  if (req.query.run !== '1') {
    return res.send('ℹ️ ដើម្បីតេស្តបាញ់ចូល Telegram សូមបើក Link: /test?run=1');
  }
  try {
    const sample = JSON.stringify({
      symbol: req.query.symbol || 'XAUUSD',
      tf: req.query.tf || '15m',
      signal: req.query.signal || 'BUY',
      price: Number(req.query.price) || 3794.5,
      adx: Number(req.query.adx) || 28,
      note: 'THONG V12.5 PRO Live Test'
    });
    const result = await processSignal(sample, { bypassDedup: true, isTest: true });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ១២. Webhook ផ្លូវការសម្រាប់ TradingView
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
  console.log(`THONG 12.5 PRO V${VERSION} (News Radar + AI Auto-Scanner) Live on port ${PORT}`);
  // រៀបចំ Cache ដំបូងក្រោយបើក Server ៣ វិនាទី (កុំឱ្យ Spam ព័ត៌មានចាស់)
  setTimeout(() => {
    Promise.allSettled([getUsdEconomicNews(), checkBreakingNewsRadar(), refreshDailyNewsBias(false)]);
  }, 3000);
});
