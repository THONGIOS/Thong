const express = require('express');
const app = express();

// ================= CORS & BODY PARSER =================
// អនុញ្ញាត CORS ឱ្យ Website Netlify ភ្ជាប់មក Render បាន 100% និងអានទាំង JSON / Plain Text
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.text({ type: '*/*', limit: '1mb' }));

// ================= CONFIGURATION (V3.2 FINAL + NETLIFY BRIDGE) =================
const NEWS_BLOCK_BEFORE_MIN = 10;    // ប្លុកមុន News ១០ នាទី (ការពារ Spread រីក)
const NEWS_BLOCK_AFTER_MIN = 3;      // ប្លុកក្រោយ News ៣ នាទី (ទុកឱ្យបោស SL ចប់សិន)
const POST_NEWS_WINDOW_MIN = 30;     // នាទីទី ៤–៣០ ក្រោយ News បើករបៀប 🔥 POST-NEWS MODE
const NEWS_PRE_WARN_MINUTES = 22;    // ដាស់តឿនមុន News ១១–២២ នាទី
const SIDEWAYS_ADX_MIN = 20;         // ប្លុកសញ្ញាបើ ADX < 20 (Sideways)
const DEDUP_COOLDOWN_MS = 120000;    // ការពារសារស្ទួនក្នុង ២ នាទី
const ADX_CACHE_MS = 180000;         // Cache ADX ៣ នាទី
const PRICE_CACHE_MS = 15000;        // Cache តម្លៃផ្ទាល់ ១៥ វិនាទី (សន្សំកូតា TwelveData)
const SCAN_CACHE_MS = 60000;         // Cache លទ្ធផលស្កេនក្រាហ្វ ៦០ វិនាទី
const GEMINI_TIMEOUT_MS = 35000;     // ពេលរង់ចាំ Gemini AI ៣៥ វិនាទី (ការពារ Abort)
const NOTIFY_ON_NEWS_BLOCK = true;   // ផ្ញើសារខ្លីប្រាប់ពេលប្លុកដោយ News
const NOTIFY_ON_SIDEWAYS = false;    // បិទសាររំខានពេលប្លុក Sideways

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
const mtfMemory = {}; // { XAUUSD: { '4H': { signal, price, timeMs }, '1H': ..., '15M': ... } }
let tdDailyCalls = { dateKey: '', count: 0 };

// ================= ENV & HELPER FUNCTIONS =================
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

function trackTdCalls(n = 1) {
  const today = getKhParts().dateKey;
  if (tdDailyCalls.dateKey !== today) {
    tdDailyCalls = { dateKey: today, count: 0 };
  }
  tdDailyCalls.count += n;
  return tdDailyCalls.count;
}

function getTdCallsCount() {
  const today = getKhParts().dateKey;
  if (tdDailyCalls.dateKey !== today) {
    tdDailyCalls = { dateKey: today, count: 0 };
  }
  return tdDailyCalls.count;
}

function getSessionInfo(khHour) {
  if (khHour >= 19 && khHour <= 22) return { name: 'London–NY Overlap', icon: '🔥', note: 'វគ្គមាសដើរខ្លាំងបំផុត' };
  if (khHour >= 13 && khHour <= 18) return { name: 'London Session', icon: '🇬🇧', note: 'វគ្គមាសដើរល្អ' };
  if (khHour >= 6 && khHour <= 12) return { name: 'Asian Session', icon: '🌏', note: 'Volume តិច ប្រយ័ត្ន Sideways' };
  return { name: 'Late NY / Off-Hours', icon: '🌙', note: 'Volume ថយចុះ' };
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

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 7000) {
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
    const payload = {
      chat_id: tgChat,
      text,
      disable_web_page_preview: true
    };
    if (parseMode) payload.parse_mode = parseMode;
    const tgRes = await fetchJsonWithTimeout(
      `https://api.telegram.org/bot${tgToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      },
      7500
    );
    if (!tgRes || !tgRes.ok) console.error('Telegram Error:', tgRes);
    return tgRes || { ok: false, error: 'Empty Telegram response' };
  } catch (err) {
    console.error('Telegram Send Failed:', err.message);
    return { ok: false, error: err.message };
  }
}

// ================= 1. USD NEWS CALENDAR, MORNING BRIEF & SMART FILTER =================
async function getUsdHighImpactNews() {
  const now = Date.now();
  if (calendarCache.events.length && now - calendarCache.updatedAt < 60 * 60 * 1000) {
    return calendarCache.events;
  }
  try {
    const data = await fetchJsonWithTimeout(
      'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
      { headers: { 'User-Agent': 'Mozilla/5.0 THONG124-Bot/3.2' } },
      7000
    );
    if (Array.isArray(data)) {
      const highUsd = data
        .filter((ev) => ev.country === 'USD' && /high/i.test(ev.impact || ''))
        .map((ev) => {
          const timeMs = new Date(ev.date).getTime();
          const kh = !isNaN(timeMs) ? getKhParts(new Date(timeMs)) : null;
          const isInverse = /unemployment|jobless|claims/i.test(ev.title || '');
          return {
            id: `ff_${ev.title}_${ev.date}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60),
            title: ev.title,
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

      calendarCache = { updatedAt: now, events: highUsd };
      if (notifiedNewsIds.size > 100) notifiedNewsIds.clear();
      return highUsd;
    }
  } catch (err) {
    console.error('Calendar Fetch Warning:', err.message);
  }
  return calendarCache.events;
}

async function checkUsdNewsWindow() {
  const events = await getUsdHighImpactNews();
  const now = Date.now();
  let dangerEvent = null;
  let postNewsEvent = null;
  let prepEvent = null;
  let nextEvent = null;

  for (const ev of events) {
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

  return { dangerEvent, postNewsEvent, prepEvent, nextEvent, totalWeekHigh: events.length };
}

async function checkDailyMorningBriefing() {
  const kh = getKhParts();
  if (kh.dayOfWeek === 0 || kh.dayOfWeek === 6) return;
  if (kh.hour !== 7 || sentBriefDates.has(kh.dateKey)) return;

  const events = await getUsdHighImpactNews();
  sentBriefDates.add(kh.dateKey);
  if (sentBriefDates.size > 14) sentBriefDates.clear();

  const todayEvents = events.filter((ev) => ev.khDateKey === kh.dateKey);
  const line = '━━━━━━━━━━━━━━━━━━';

  let body = '';
  if (todayEvents.length) {
    body = todayEvents
      .map((ev) =>
        `🔴 <code>${ev.khTime} KH</code> — <b>${escapeHtml(ev.title)}</b>\n` +
        `    └ Forecast: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>`
      )
      .join('\n');
  } else {
    body = `✅ <b>ថ្ងៃនេះគ្មាន News ប្រអប់ក្រហម USD ទេ!</b>\n💡 ទីផ្សារដើរតាមបច្ចេកទេសស្អាត (ផ្តោតលើវគ្គ London & NY 2PM–10PM)។`;
  }

  const msg =
    `☀️ <b>ផែនការ News ប្រចាំថ្ងៃ (${kh.dateKey})</b>\n` +
    `${line}\n` +
    `${body}\n` +
    `${line}\n` +
    `🛡️ <i>Smart News Filter (-${NEWS_BLOCK_BEFORE_MIN}m/+${NEWS_BLOCK_AFTER_MIN}m) កំពុងសកម្ម ២៤ ម៉ោង!</i>`;

  await sendTelegram(msg);
}

async function checkPreNewsTelegramAlert() {
  const events = await getUsdHighImpactNews();
  const now = Date.now();
  for (const ev of events) {
    const diffMin = Math.round((ev.timeMs - now) / 60000);
    if (diffMin >= 11 && diffMin <= NEWS_PRE_WARN_MINUTES && !notifiedNewsIds.has(ev.id)) {
      notifiedNewsIds.add(ev.id);
      const line = '━━━━━━━━━━━━━━━━━━';
      const evTime = getKhParts(new Date(ev.timeMs)).timeStr;
      const msg =
        `⏰ <b>ត្រៀមត្រេតម៉ោង News ប្រអប់ក្រហម (USD)</b>\n` +
        `${line}\n` +
        `📰 <b>ព្រឹត្តិការណ៍:</b> ${escapeHtml(ev.title)}\n` +
        `⏳ <b>នៅសល់:</b> ប្រហែល <b>${diffMin} នាទី</b> (${evTime})\n` +
        `📊 Forecast: <code>${escapeHtml(ev.forecast || '-')}</code> | Prev: <code>${escapeHtml(ev.previous || '-')}</code>\n` +
        `${line}\n` +
        `🛡️ <b>Smart News Filter:</b> ប្លុក Auto <b>មុន ${NEWS_BLOCK_BEFORE_MIN} នាទី – ក្រោយ ${NEWS_BLOCK_AFTER_MIN} នាទី</b> រួចបើកទទួលសញ្ញា <b>Pullback</b> វិញភ្លាមនៅនាទីទី ៤!`;
      await sendTelegram(msg);
    }
  }
}

// ================= 2. FINNHUB BREAKING NEWS =================
async function getFinnhubNewsItems(symbol = 'XAUUSD', limit = 8) {
  const fhKey = getFinnhubKey();
  if (!fhKey) return [];

  const now = Date.now();
  if (!finnhubCache.items.length || now - finnhubCache.updatedAt > 10 * 60 * 1000) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(fhKey)}`,
        {},
        6000
      );
      if (Array.isArray(data)) {
        finnhubCache = { updatedAt: now, items: data.slice(0, 45) };
      }
    } catch (err) {
      console.error('Finnhub Fetch Warning:', err.message);
    }
  }

  const isCrypto = /BTC|ETH|SOL|ONDO|XRP|BNB|DOGE/i.test(symbol);
  const kw = isCrypto
    ? /bitcoin|btc|crypto|ethereum|eth|solana|fed|rate|cpi|sec|etf|usd|inflation/i
    : /gold|xau|usd|dollar|fed|fomc|powell|cpi|inflation|rate|treasury|yield|war|missile|tariff|geopolit|recession/i;

  const filtered = finnhubCache.items.filter((n) => kw.test(`${n.headline || ''} ${n.summary || ''}`));
  const list = (filtered.length ? filtered : finnhubCache.items).slice(0, limit);

  return list.map((n) => {
    const h = n.headline || '';
    const goldBull = /cut|dovish|war|missile|attack|tariff|gold surge|recession|weak|cool|drop/i.test(h);
    const usdBull = /hike|hawkish|strong|hot inflation|surge yield|dollar rally/i.test(h);
    const tag = goldBull && !usdBull ? '🔴 មាសឡើង' : (usdBull && !goldBull ? '🟢 USD ខ្លាំង' : '🟡 អព្យាក្រឹត');
    const kh = getKhParts(new Date((n.datetime || Date.now() / 1000) * 1000));
    return {
      hm: kh.shortTime,
      headline: h,
      source: n.source || 'Finnhub',
      tag,
      url: n.url || '#'
    };
  });
}

async function getFinnhubHeadlines(symbol) {
  const items = await getFinnhubNewsItems(symbol, 3);
  return items.map((n) => `- [${n.tag}] ${n.headline}`);
}

// ================= 3. TECHNICAL CALCULATORS (FOR WEBSITE AUTO SCAN) =================
function calcEMA(values, period) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  const initLen = Math.min(period, values.length);
  let ema = values.slice(0, initLen).reduce((a, b) => a + b, 0) / initLen;
  for (let i = period; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return ema;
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

  const txt = rawBody || 'XAUUSD THONG 12.4 Signal';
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
  const looksLikeResult = /\b(TP\s*1?\s*HIT|TP\s*2\s*HIT|HIT\s*TP|REACHED|BREAKEVEN|SL\s*[-–>→]+\s*BE|SL\s*HIT|STOP\s*LOSS\s*HIT|CLOSED|PROFIT\s*TAKEN)\b|ប៉ះ\s*(TP|SL)/i.test(txt);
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
        GEMINI_TIMEOUT_MS // បង្កើនពី 16s ទៅ 35s កុំឱ្យកាត់ផ្តាច់មុន AI ឆ្លើយចប់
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

  // ០. បើជាសារ Update លទ្ធផល (TP Hit / SL→BE)
  if (parsed.isStatusUpdate) {
    const isWin = /TP|PROFIT|WIN|BE/i.test(parsed.rawText);
    const msg =
      `${isWin ? '🎯' : '📌'} <b>THONG 12.4 • TRADE UPDATE</b>\n` +
      `${line}\n` +
      `${getSymbolEmoji(parsed.symbol)} <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>\n` +
      `📩 ${escapeHtml(parsed.rawText)}\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${kh.timeStr}</code>`;
    await sendTelegram(msg);
    return { status: 'OK_UPDATE', symbol: parsed.symbol, tf: parsed.tf };
  }

  // ១. ការពារសារស្ទួន (Anti-Duplicate ២ នាទី)
  if (!bypassDedup && isDuplicateSignal(parsed.symbol, parsed.tf, parsed.signal)) {
    return { status: 'SKIPPED_DUPLICATE', symbol: parsed.symbol, tf: parsed.tf, signal: parsed.signal };
  }

  // ២. ឆែក Smart News Filter + Finnhub + TwelveData ADX ព្រមគ្នា
  const [newsStatus, headlines, liveAdx] = await Promise.all([
    checkUsdNewsWindow(),
    getFinnhubHeadlines(parsed.symbol),
    parsed.adx === null ? fetchLiveAdx(parsed.symbol, parsed.tf) : Promise.resolve(parsed.adx)
  ]);

  const finalAdx = parsed.adx !== null ? parsed.adx : liveAdx;

  // ៣. ប្លុកមុន News ១០ នាទី ដល់ ក្រោយ News ៣ នាទី
  if (!isTest && newsStatus.dangerEvent) {
    const ev = newsStatus.dangerEvent;
    const timingTxt = ev.diffMin >= 0
      ? `នៅសល់ ${ev.diffMin} នាទី`
      : `ទើបចេញបាន ${Math.abs(ev.diffMin)} នាទី`;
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

  // ៤. ប្លុកសញ្ញា Sideways (ADX < 20)
  if (!isTest && !newsStatus.postNewsEvent && finalAdx !== null && !isNaN(finalAdx) && finalAdx < SIDEWAYS_ADX_MIN) {
    if (NOTIFY_ON_SIDEWAYS) {
      await sendTelegram(
        `⛔ <b>ប្លុកសញ្ញា Sideways</b>: ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) — ADX = ${finalAdx} (&lt; ${SIDEWAYS_ADX_MIN})`
      );
    }
    return { status: 'BLOCKED_SIDEWAYS', symbol: parsed.symbol, adx: finalAdx };
  }

  // ៥. Multi-Timeframe Confluence (4H / 1H / 15M)
  const mtf = updateAndGetMtfSummary(parsed.symbol, parsed.tf, parsed.signal, parsed.price);

  // ៦. Gemini AI
  let newsNote = 'គ្មាន News ប្រអប់ក្រហមក្នុង ១ ម៉ោងខាងមុខទេ';
  let extraRule = '';
  if (newsStatus.postNewsEvent) {
    newsNote = `🔥 POST-NEWS MODE: News "${newsStatus.postNewsEvent.title}" ទើបចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី`;
    extraRule = '\n⚠️ ជាម៉ោង Post-News: ផ្តោតលើ Pullback ចូល FVG ក្រោយបោស SL ចប់ ណែនាំបន្ថយ Lot 50% និងយក TP1 ងាយប៉ះ។';
  } else if (newsStatus.prepEvent) {
    newsNote = `ប្រយ័ត្ន! មាន News ប្រអប់ក្រហម "${newsStatus.prepEvent.title}" ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត`;
  }

  const indLevels = [
    parsed.indSl ? `SL=${parsed.indSl}` : '',
    parsed.indTp1 ? `TP1=${parsed.indTp1}` : '',
    parsed.indTp2 ? `TP2=${parsed.indTp2}` : ''
  ].filter(Boolean).join(', ');

  const headlinesTxt = headlines.length ? headlines.join('\n') : 'គ្មានព័ត៌មានបន្ទាន់ថ្មី';
  const prompt = `អ្នកជាអ្នកវិភាគទីផ្សារអាជីពប្រព័ន្ធ THONG 12.4 (SMC, Liquidity Sweep, FVG, Pullback)។
វិភាគសញ្ញា TradingView ខាងក្រោម៖
- គូប្រាក់: ${parsed.symbol} | Timeframe: ${parsed.tf} | សញ្ញា: ${parsed.signal}${parsed.price ? ` @ $${parsed.price}` : ''}
- វគ្គទីផ្សារ: ${session.name} (${session.note})
- ADX: ${finalAdx !== null ? finalAdx : 'N/A'}
- MTF Confluence: ${mtf.lineText || 'ទើបទទួល 1 TF'} ${mtf.verdict ? `(${mtf.verdict})` : ''}
- កម្រិតពី Indicator: ${indLevels || 'គ្មាន'}
- សារដើមពី Indicator: ${parsed.note}
- ស្ថានភាព USD News: ${newsNote}
- ព័ត៌មានបន្ទាន់ Finnhub:
${headlinesTxt}${extraRule}

សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត និងធ្វើតាមទម្រង់ Emoji ខាងក្រោមនេះបេះបិទ (មិនបាច់បន្ថែមបុព្វកថាទេ)៖

⭐ **Grade:** [A+ / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
💡 [ហេតុផលខ្លី ១ បន្ទាត់ បញ្ជាក់ Trend/MTF/News និង Lot]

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

  // ៧. រៀបចំសារ VIP Telegram
  const symIcon = getSymbolEmoji(parsed.symbol);
  const sigIcon = /SELL|SHORT/i.test(parsed.signal) ? '🔴' : /BUY|LONG/i.test(parsed.signal) ? '🟢' : '⚡';
  const pricePart = parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : '';
  const adxPart = finalAdx !== null ? `📊 <b>ADX:</b> <code>${finalAdx}</code>` : '📊 <b>ADX:</b> <code>Auto</code>';
  const modelPart = usedModel ? `  |  🤖 <code>${escapeHtml(usedModel)}</code>` : '';

  const titleLine = isTest
    ? `🧪 <b>TEST SIGNAL • THONG 12.4 PRO V3.2</b>`
    : newsStatus.postNewsEvent
      ? `🔥 <b>POST-NEWS MODE • THONG 12.4 PRO</b>`
      : `🏆 <b>THONG 12.4 PRO • AI SIGNAL</b>`;

  let extraLines = `\n${session.icon} <b>វគ្គ:</b> ${session.name}`;
  if (mtf.lineText) extraLines += `\n🧭 <b>MTF:</b> ${mtf.lineText}`;
  if (mtf.verdict) extraLines += `\n${mtf.verdict}`;

  if (newsStatus.postNewsEvent) {
    extraLines += `\n🔥 <b>Post-News:</b> ${escapeHtml(newsStatus.postNewsEvent.title)} (ចេញបាន ${newsStatus.postNewsEvent.elapsedMin} នាទី • បន្ថយ Lot 50%)`;
  } else if (newsStatus.prepEvent) {
    extraLines += `\n⚠️ <b>ប្រយ័ត្ន News:</b> ${escapeHtml(newsStatus.prepEvent.title)} (ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត)`;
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
    version: '3.2-FINAL',
    mode: newsStatus.postNewsEvent ? 'POST_NEWS' : 'NORMAL',
    symbol: parsed.symbol,
    tf: parsed.tf,
    adx: finalAdx,
    model: usedModel
  };
}

// ================= ROUTES: BOT + WEBSITE BRIDGE =================

// ១. ទំព័រដើម + ដាស់ Server (cron-job.org) + Morning Briefing + Pre-News Alert
app.get('/', async (req, res) => {
  try {
    await Promise.all([checkDailyMorningBriefing(), checkPreNewsTelegramAlert()]);
    const newsInfo = await checkUsdNewsWindow();
    const nextTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} (in ${newsInfo.nextEvent.diffMin}m)`
      : 'None this week';

    res.send(
      `✅ THONG 12.4 PRO V3.2 FINAL + Website Bridge Live! | Smart News (-${NEWS_BLOCK_BEFORE_MIN}m/+${NEWS_BLOCK_AFTER_MIN}m) | ` +
      `Morning Brief: ON | MTF Confluence: ON | Model: ${cachedModel || 'Auto'} (Timeout 35s + Auto-Fallback) | ` +
      `USD High News: ${newsInfo.totalWeekHigh} (Next: ${nextTxt}) | ` +
      `Finnhub: ${getFinnhubKey() ? 'ON' : 'OFF'} | TwelveData: ${getTwelveDataKey() ? 'ON' : 'OFF'} | ` +
      `Gemini: ${getGeminiKey() ? 'ON' : 'OFF'} | Telegram: ${getTgToken() && getTgChat() ? 'ON' : 'OFF'}`
    );
  } catch (err) {
    res.send('✅ THONG 12.4 PRO V3.2 FINAL Live!');
  }
});

// ២. Website Bridge — Status, Auto-detected Model & MTF Confluence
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
      version: '3.2-FINAL',
      khTime: kh.timeStr,
      session: getSessionInfo(kh.hour),
      model: cachedModel || 'Auto-Detect',
      hasGemini: !!geminiKey,
      hasFinnhub: !!getFinnhubKey(),
      hasTwelveData: !!getTwelveDataKey(),
      hasTelegram: !!(getTgToken() && getTgChat()),
      tdCalls: getTdCallsCount(),
      smartNewsFilter: { beforeMin: NEWS_BLOCK_BEFORE_MIN, afterMin: NEWS_BLOCK_AFTER_MIN, postWindowMin: POST_NEWS_WINDOW_MIN },
      mtfMemory,
      news: {
        danger: newsInfo.dangerEvent,
        postNews: newsInfo.postNewsEvent,
        prep: newsInfo.prepEvent,
        next: newsInfo.nextEvent,
        totalWeekHigh: newsInfo.totalWeekHigh
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៣. Website Bridge — Live Gold/Asset Price (Cached 15s)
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
    const tdKey = getTwelveDataKey();
    if (!tdKey) return res.status(400).json({ ok: false, error: 'មិនទាន់មាន TwelveData Key លើ Render' });

    const sym = mapToTwelveDataSymbol(req.query.symbol || 'XAU/USD') || 'XAU/USD';
    const now = Date.now();
    const cached = scanCacheMap.get(sym);
    if (cached && now - cached.timeMs < SCAN_CACHE_MS && req.query.force !== '1') {
      return res.json({ ok: true, ...cached.result, tdCalls: getTdCallsCount(), cached: true });
    }

    const [r15, r1h] = await Promise.all([
      fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=15min&outputsize=210&apikey=${encodeURIComponent(tdKey)}`, {}, 9000),
      fetchJsonWithTimeout(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=1h&outputsize=210&apikey=${encodeURIComponent(tdKey)}`, {}, 9000)
    ]);

    if (!r15?.values || !r1h?.values) {
      return res.status(502).json({ ok: false, error: r15?.message || r1h?.message || 'TwelveData ទាញទៀនមិនបាន' });
    }

    const calls = trackTdCalls(2);
    const mapC = (arr) => arr.slice().reverse().map((x) => ({
      open: +x.open, high: +x.high, low: +x.low, close: +x.close, volume: +(x.volume || 0)
    }));
    const m15 = mapC(r15.values);
    const h1 = mapC(r1h.values);

    const cur = m15[m15.length - 1].close;
    const ema200 = calcEMA(h1.map((c) => c.close), 200);
    const vwap = calcSessionVWAP(m15);
    const rsi = calcRSI(m15.map((c) => c.close), 14);
    const adx = calcADX(m15, 14);
    const fvgs = detectFVGs(m15, cur);
    const sweep = detectSweep(m15);
    const isSideways = adx < SIDEWAYS_ADX_MIN;
    const trend = isSideways ? 'SIDEWAYS' : (cur > ema200 ? 'UP' : 'DOWN');

    const result = { symbol: sym, cur, ema200, vwap, rsi, adx, ...fvgs, sweep, isSideways, trend, live: true };
    scanCacheMap.set(sym, { result, timeMs: now });
    priceCacheMap.set(sym, { price: cur, timeMs: now });
    res.json({ ok: true, ...result, tdCalls: calls, cached: false });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៥. Website Bridge — Real Weekly USD High-Impact Calendar
app.get('/api/calendar', async (req, res) => {
  try {
    const events = await getUsdHighImpactNews();
    const newsInfo = await checkUsdNewsWindow();
    res.json({ ok: true, events, status: newsInfo });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៦. Website Bridge — Live Finnhub News
app.get('/api/news', async (req, res) => {
  try {
    const fhKey = getFinnhubKey();
    if (!fhKey) return res.status(400).json({ ok: false, error: 'មិនទាន់មាន Finnhub Key លើ Render' });
    const items = await getFinnhubNewsItems(req.query.symbol || 'XAUUSD', 8);
    res.json({ ok: true, items });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៧. Website Bridge — Gemini AI Analysis (Auto-Detect Latest Model)
app.post('/api/analyze', async (req, res) => {
  try {
    const body = parseJsonBody(req.body);
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return res.status(400).json({ ok: false, error: 'Missing prompt' });

    const aiRes = await callGeminiAuto(prompt);
    if (aiRes.ok) {
      return res.json({ ok: true, text: aiRes.text, model: aiRes.model });
    }
    res.status(502).json({ ok: false, error: aiRes.error });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ៨. Website Bridge — Send Signal to Telegram via Render Bot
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

// ៩. តេស្ត ១ ចុចលើ Safari: https://thong-1.onrender.com/test?run=1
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
      note: 'THONG V12.4 FINAL Live Test'
    });
    const result = await processSignal(sample, { bypassDedup: true, isTest: true });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ១០. Webhook ផ្លូវការសម្រាប់ TradingView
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
app.listen(PORT, () => console.log(`THONG 12.4 PRO V3.2 FINAL + Website Bridge Live on port ${PORT}`));
