const express = require('express');
const app = express();

// អានបានទាំង JSON និងអក្សរធម្មតាពី TradingView Any alert()
app.use(express.text({ type: '*/*' }));

// ================= CONFIGURATION =================
const NEWS_BLOCK_MINUTES = 15;       // ប្លុកសញ្ញាមុន និងក្រោយ News ប្រអប់ក្រហម ១៥ នាទី
const NEWS_PRE_WARN_MINUTES = 22;    // ផ្ញើសារដាស់តឿនមុន News ១៥–២២ នាទី
const SIDEWAYS_ADX_MIN = 20;         // ប្លុកសញ្ញាបើ ADX < 20 (Sideways)
const NOTIFY_ON_NEWS_BLOCK = true;   // ផ្ញើសារខ្លីប្រាប់ពេលប្លុកដោយ News
const NOTIFY_ON_SIDEWAYS = false;    // បិទសាររំខានពេលប្លុក Sideways

let cachedModel = '';
let calendarCache = { updatedAt: 0, events: [] };
let finnhubCache = { updatedAt: 0, items: [] };
const notifiedNewsIds = new Set();

// ================= HELPERS =================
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

function getKhTimeString(dateObj = new Date()) {
  const utc = dateObj.getTime() + dateObj.getTimezoneOffset() * 60000;
  const kh = new Date(utc + 7 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(kh.getHours())}:${pad(kh.getMinutes())}:${pad(kh.getSeconds())} (KH)`;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function sendTelegram(text) {
  const tgToken = (process.env.TG_BOT_TOKEN || '').trim();
  const tgChat = (process.env.TG_CHAT_ID || '').trim();
  if (!tgToken || !tgChat) return false;
  try {
    const tgRes = await fetchJsonWithTimeout(
      `https://api.telegram.org/bot${tgToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true
        })
      },
      7000
    );
    if (!tgRes.ok) console.error('Telegram Error:', tgRes);
    return !!tgRes.ok;
  } catch (err) {
    console.error('Telegram Send Failed:', err.message);
    return false;
  }
}

// ================= 1. AUTO USD ECONOMIC NEWS SHIELD =================
async function getUsdHighImpactNews() {
  const now = Date.now();
  if (calendarCache.events.length && now - calendarCache.updatedAt < 60 * 60 * 1000) {
    return calendarCache.events;
  }
  try {
    const data = await fetchJsonWithTimeout(
      'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
      { headers: { 'User-Agent': 'Mozilla/5.0 THONG124-Bot/2.0' } },
      6500
    );
    if (Array.isArray(data)) {
      const highUsd = data
        .filter((ev) => ev.country === 'USD' && /high/i.test(ev.impact || ''))
        .map((ev) => ({
          id: `${ev.title}_${ev.date}`,
          title: ev.title,
          timeMs: new Date(ev.date).getTime(),
          forecast: ev.forecast || '-',
          previous: ev.previous || '-'
        }))
        .filter((ev) => !isNaN(ev.timeMs))
        .sort((a, b) => a.timeMs - b.timeMs);

      calendarCache = { updatedAt: now, events: highUsd };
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
  let prepEvent = null;
  let nextEvent = null;

  for (const ev of events) {
    const diffMin = Math.round((ev.timeMs - now) / 60000);
    if (diffMin >= -NEWS_BLOCK_MINUTES && diffMin <= NEWS_BLOCK_MINUTES) {
      dangerEvent = { ...ev, diffMin };
      break;
    }
    if (!prepEvent && diffMin > NEWS_BLOCK_MINUTES && diffMin <= 60) {
      prepEvent = { ...ev, diffMin };
    }
    if (!nextEvent && diffMin > 0) {
      nextEvent = { ...ev, diffMin };
    }
  }

  return { dangerEvent, prepEvent, nextEvent, totalWeekHigh: events.length };
}

// ផ្ញើសារដាស់តឿនមុន News ១៥–២២ នាទី (ដំណើរការពេល cron-job.org Ping មក)
async function checkPreNewsTelegramAlert() {
  const events = await getUsdHighImpactNews();
  const now = Date.now();
  for (const ev of events) {
    const diffMin = Math.round((ev.timeMs - now) / 60000);
    if (diffMin >= 10 && diffMin <= NEWS_PRE_WARN_MINUTES && !notifiedNewsIds.has(ev.id)) {
      notifiedNewsIds.add(ev.id);
      const line = '━━━━━━━━━━━━━━━━━━';
      const msg =
        `⏰ <b>ព្រមានមុន News ប្រអប់ក្រហម (USD)</b>\n` +
        `${line}\n` +
        `📰 <b>ព្រឹត្តិការណ៍:</b> ${escapeHtml(ev.title)}\n` +
        `⏳ <b>នៅសល់:</b> ប្រហែល <b>${diffMin} នាទី</b> (${getKhTimeString(new Date(ev.timeMs))})\n` +
        `📊 Forecast: <code>${escapeHtml(ev.forecast)}</code> | Prev: <code>${escapeHtml(ev.previous)}</code>\n` +
        `${line}\n` +
        `🛡️ ប្រព័ន្ធនឹង <b>ប្លុកសញ្ញា Auto</b> មុន-ក្រោយ News ១៥ នាទី ដើម្បីការពារការបោស SL!`;
      await sendTelegram(msg);
    }
  }
}

// ================= 2. AUTO FINNHUB BREAKING NEWS =================
async function getFinnhubHeadlines(symbol) {
  const fhKey = (process.env.FINNHUB_API_KEY || process.env.Finnhub || '').trim();
  if (!fhKey) return [];

  const now = Date.now();
  if (!finnhubCache.items.length || now - finnhubCache.updatedAt > 10 * 60 * 1000) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://finnhub.io/api/v1/news?category=general&token=${encodeURIComponent(fhKey)}`,
        {},
        5500
      );
      if (Array.isArray(data)) {
        finnhubCache = { updatedAt: now, items: data.slice(0, 40) };
      }
    } catch (err) {
      console.error('Finnhub Fetch Warning:', err.message);
    }
  }

  const isCrypto = /BTC|ETH|SOL|ONDO|XRP|BNB|DOGE/i.test(symbol);
  const kw = isCrypto
    ? /bitcoin|btc|crypto|ethereum|eth|solana|fed|rate|cpi|sec|etf|usd|inflation/i
    : /gold|xau|usd|dollar|fed|fomc|powell|cpi|inflation|rate|treasury|yield|war|tariff|geopolit/i;

  return finnhubCache.items
    .filter((n) => kw.test(`${n.headline || ''} ${n.summary || ''}`))
    .slice(0, 3)
    .map((n) => `- ${n.headline}`);
}

// ================= 3. AUTO MULTI-SYMBOL, MULTI-TF & TWELVEDATA ADX =================
function parseSignalInput(rawBody) {
  let jsonData = null;
  if (rawBody.startsWith('{')) {
    try {
      jsonData = JSON.parse(rawBody);
    } catch {}
  }

  if (jsonData) {
    return {
      mode: 'JSON',
      symbol: String(jsonData.symbol || 'XAUUSD').toUpperCase().replace(/[^A-Z0-9]/g, ''),
      tf: String(jsonData.tf || '15'),
      signal: String(jsonData.signal || 'BUY').toUpperCase(),
      price: jsonData.price !== undefined ? String(jsonData.price) : '',
      adx: jsonData.adx !== undefined && jsonData.adx !== '' ? Number(jsonData.adx) : null,
      note: String(jsonData.note || ''),
      rawText: rawBody
    };
  }

  const txt = rawBody || 'XAUUSD THONG 12.4 Signal';
  const symMatch = txt.match(/\b(XAUUSD|XAUUSDc|GOLD|BTCUSD|BTCUSDT|ETHUSD|ETHUSDT|SOLUSD|SOLUSDT|ONDOUSD|ONDOUSDT|EURUSD|GBPUSD|USDJPY|US30|NAS100|US100|SPX500)\b/i);
  const tfMatch = txt.match(/\b(1m|3m|5m|15m|30m|45m|1h|2h|4h|1d|M1|M5|M15|M30|H1|H4|D1)\b/i);
  const priceMatch = txt.match(/(?:@|price|entry|at)\s*[:=]?\s*\$?(\d+(?:,\d{3})*(?:\.\d+)?)/i);
  const adxMatch = txt.match(/adx\s*[:=]?\s*(\d+(?:\.\d+)?)/i);

  const isSell = /\b(SELL|SHORT|BEARISH)\b/i.test(txt);
  const isBuy = /\b(BUY|LONG|BULLISH)\b/i.test(txt);
  const signal = isSell && !isBuy ? 'SELL' : isBuy ? 'BUY' : 'ALERT';

  return {
    mode: 'TEXT',
    symbol: (symMatch ? symMatch[1] : 'XAUUSD').toUpperCase().replace(/USDT$/, 'USD'),
    tf: tfMatch ? tfMatch[1].toUpperCase() : '15M',
    signal,
    price: priceMatch ? priceMatch[1].replace(/,/g, '') : '',
    adx: adxMatch ? Number(adxMatch[1]) : null,
    note: txt,
    rawText: txt
  };
}

function mapToTwelveDataSymbol(symbol) {
  const s = symbol.toUpperCase().replace(/C$/, '');
  const map = {
    XAUUSD: 'XAU/USD',
    GOLD: 'XAU/USD',
    BTCUSD: 'BTC/USD',
    ETHUSD: 'ETH/USD',
    SOLUSD: 'SOL/USD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY'
  };
  return map[s] || null;
}

function mapToTwelveDataInterval(tf) {
  const t = String(tf).toLowerCase().replace(/[^a-z0-9]/g, '');
  const map = {
    '1': '1min', '1m': '1min', m1: '1min',
    '5': '5min', '5m': '5min', m5: '5min',
    '15': '15min', '15m': '15min', m15: '15min',
    '30': '30min', '30m': '30min', m30: '30min',
    '60': '1h', '1h': '1h', h1: '1h',
    '240': '4h', '4h': '4h', h4: '4h',
    '1d': '1day', d1: '1day'
  };
  return map[t] || '15min';
}

async function fetchLiveAdx(symbol, tf) {
  const tdKey = (process.env.TWELVEDATA_API_KEY || process.env.TwelveData || '').trim();
  const tdSym = mapToTwelveDataSymbol(symbol);
  if (!tdKey || !tdSym) return null;

  try {
    const interval = mapToTwelveDataInterval(tf);
    const data = await fetchJsonWithTimeout(
      `https://api.twelvedata.com/adx?symbol=${encodeURIComponent(tdSym)}&interval=${interval}&outputsize=1&apikey=${encodeURIComponent(tdKey)}`,
      {},
      5000
    );
    const val = data?.values?.[0]?.adx;
    return val ? Number(parseFloat(val).toFixed(1)) : null;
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

// ================= 4. GEMINI AUTO-DETECT LATEST FLASH =================
function getModelVersion(name) {
  const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
  return m ? parseFloat(`${m[1]}.${m[2] || 0}`) : 0;
}

async function getAvailableGeminiModels(apiKey) {
  if (cachedModel) return [cachedModel];
  try {
    const res = await fetchJsonWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      {},
      6000
    );
    if (!Array.isArray(res.models)) return [];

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
    return valid.slice(0, 4);
  } catch (err) {
    console.error('ListModels Error:', err.message);
    return [];
  }
}

// ================= ROUTES =================
// ទំព័រដើម + ដាស់ Server + ឆែកព្រមានមុន News ១៥ នាទី (ពេល cron-job.org Ping មក)
app.get('/', async (req, res) => {
  try {
    await checkPreNewsTelegramAlert();
    const newsInfo = await checkUsdNewsWindow();
    const hasFh = !!(process.env.FINNHUB_API_KEY || process.env.Finnhub);
    const hasTd = !!(process.env.TWELVEDATA_API_KEY || process.env.TwelveData);
    const nextTxt = newsInfo.nextEvent
      ? `${newsInfo.nextEvent.title} (in ${newsInfo.nextEvent.diffMin}m)`
      : 'None this week';

    res.send(
      `✅ THONG 12.4 PRO Auto Server Live! | Model: ${cachedModel || 'Auto'} | ` +
      `USD High News Shield: ${newsInfo.totalWeekHigh} events (Next: ${nextTxt}) | ` +
      `Finnhub: ${hasFh ? 'ON' : 'OFF'} | TwelveData ADX: ${hasTd ? 'ON' : 'OFF'}`
    );
  } catch (err) {
    res.send('✅ THONG 12.4 PRO Auto Server Live!');
  }
});

app.post('/tv-webhook', async (req, res) => {
  try {
    const rawBody = typeof req.body === 'string' ? req.body.trim() : '';
    const parsed = parseSignalInput(rawBody);
    const line = '━━━━━━━━━━━━━━━━━━';

    // ១. ឆែក USD News Shield + Finnhub News + TwelveData ADX ព្រមគ្នា
    const [newsStatus, headlines, liveAdx] = await Promise.all([
      checkUsdNewsWindow(),
      getFinnhubHeadlines(parsed.symbol),
      parsed.adx === null ? fetchLiveAdx(parsed.symbol, parsed.tf) : Promise.resolve(parsed.adx)
    ]);

    const finalAdx = parsed.adx !== null ? parsed.adx : liveAdx;

    // ២. ប្លុកសញ្ញាអូតូ បើចំម៉ោង News ប្រអប់ក្រហម (±15 នាទី)
    if (newsStatus.dangerEvent) {
      const ev = newsStatus.dangerEvent;
      const timingTxt = ev.diffMin >= 0 ? `នៅសល់ ${ev.diffMin} នាទី` : `ទើបចេញបាន ${Math.abs(ev.diffMin)} នាទី`;
      if (NOTIFY_ON_NEWS_BLOCK) {
        await sendTelegram(
          `⛔ <b>ប្លុកសញ្ញា Auto (USD NEWS DANGER ZONE)</b>\n` +
          `${line}\n` +
          `📌 ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) • <b>${escapeHtml(parsed.signal)}</b>\n` +
          `📰 News: <b>${escapeHtml(ev.title)}</b> (${timingTxt})\n` +
          `🛡️ <i>ហាមចូលដៃពេល News ប្រអប់ក្រហម! រង់ចាំបោស SL ចប់សិន។</i>`
        );
      }
      return res.json({ status: 'BLOCKED_NEWS', news: ev.title, diffMin: ev.diffMin });
    }

    // ៣. ប្លុកសញ្ញាអូតូ បើផ្សារ Sideways (ADX < 20)
    if (finalAdx !== null && !isNaN(finalAdx) && finalAdx < SIDEWAYS_ADX_MIN) {
      if (NOTIFY_ON_SIDEWAYS) {
        await sendTelegram(
          `⛔ <b>ប្លុកសញ្ញា Sideways</b>: ${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)}) — ADX = ${finalAdx} (&lt; ${SIDEWAYS_ADX_MIN})`
        );
      }
      return res.json({ status: 'BLOCKED_SIDEWAYS', symbol: parsed.symbol, adx: finalAdx });
    }

    // ៤. ផ្ញើទៅ Gemini AI វិភាគរួមជាមួយព័ត៌មាន Finnhub & ប្រតិទិន News
    const geminiKey = (process.env.GEMINI_API_KEY || process.env.Gemini || '').trim();
    let aiText = '⚠️ មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ';
    let usedModel = '';

    const newsNote = newsStatus.prepEvent
      ? `ប្រយ័ត្ន! មាន News ប្រអប់ក្រហម ${newsStatus.prepEvent.title} ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត`
      : 'គ្មាន News ប្រអប់ក្រហមក្នុង ១ ម៉ោងខាងមុខទេ';

    const headlinesTxt = headlines.length ? headlines.join('\n') : 'គ្មានព័ត៌មានបន្ទាន់ថ្មី';

    if (geminiKey) {
      const prompt = `អ្នកជាអ្នកវិភាគទីផ្សារអាជីពប្រព័ន្ធ THONG 12.4 (SMC, Liquidity Sweep, FVG, Pullback)។
វិភាគសញ្ញា TradingView ខាងក្រោម៖
- គូប្រាក់: ${parsed.symbol} | Timeframe: ${parsed.tf} | សញ្ញា: ${parsed.signal}${parsed.price ? ` @ $${parsed.price}` : ''}
- ADX: ${finalAdx !== null ? finalAdx : 'N/A'}
- សារដើមពី Indicator: ${parsed.note}
- ស្ថានភាព USD News: ${newsNote}
- ព័ត៌មានបន្ទាន់ Finnhub:
${headlinesTxt}

សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត និងធ្វើតាមទម្រង់ Emoji ខាងក្រោមនេះបេះបិទ (មិនបាច់បន្ថែមបុព្វកថាទេ)៖

⭐ **Grade:** [A+ / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
💡 [ហេតុផលខ្លី ១ បន្ទាត់ បញ្ជាក់ឥទ្ធិពល News ឬ Trend]

🎯 **ចំណុចរង់ចាំ (Pullback / បោស SL):**
↳ [តម្លៃជាក់ស្តែង]

🛡️ **ការពារហានិភ័យ (Safe SL):**
↳ [តម្លៃជាក់ស្តែង និងចំណាំខ្លី]

💰 **គោលដៅចំណេញ (Take Profit):**
✅ **TP1:** [តម្លៃងាយប៉ះ]
🚀 **TP2:** [តម្លៃបន្ទាប់]`;

      let models = await getAvailableGeminiModels(geminiKey);
      if (!models.length) {
        cachedModel = '';
        models = ['gemini-2.5-flash'];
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
            15000
          );
          const txt = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (txt) {
            aiText = txt.trim();
            usedModel = model;
            cachedModel = model;
            lastErr = '';
            break;
          } else {
            lastErr = `[${model}] ${gRes?.error?.message || 'Empty response'}`;
            if (model === cachedModel) cachedModel = '';
          }
        } catch (err) {
          lastErr = `[${model}] ${err.message}`;
          if (model === cachedModel) cachedModel = '';
        }
      }
      if (lastErr) aiText = `⚠️ Gemini Error: ${lastErr}`;
    }

    // ៥. រៀបចំសារ VIP Telegram ស្អាត
    const symIcon = getSymbolEmoji(parsed.symbol);
    const sigIcon = /SELL|SHORT/i.test(parsed.signal) ? '🔴' : /BUY|LONG/i.test(parsed.signal) ? '🟢' : '⚡';
    const pricePart = parsed.price ? ` @ <code>$${escapeHtml(parsed.price)}</code>` : '';
    const adxPart = finalAdx !== null ? `📊 <b>ADX:</b> <code>${finalAdx}</code>` : '📊 <b>ADX:</b> <code>Auto</code>';
    const modelPart = usedModel ? `  |  🤖 <code>${escapeHtml(usedModel)}</code>` : '';
    const prepWarnHtml = newsStatus.prepEvent
      ? `\n⚠️ <b>ប្រយ័ត្ន News:</b> ${escapeHtml(newsStatus.prepEvent.title)} (ក្នុង ${newsStatus.prepEvent.diffMin} នាទីទៀត)`
      : '';
    const rawLine = parsed.mode === 'TEXT' ? `\n📩 <i>${escapeHtml(parsed.rawText.slice(0, 120))}</i>` : '';

    const msg =
      `🏆 <b>THONG 12.4 PRO • AI SIGNAL</b>\n` +
      `${line}\n` +
      `${symIcon} <b>គូប្រាក់:</b> <code>${escapeHtml(parsed.symbol)} (${escapeHtml(parsed.tf)})</code>\n` +
      `${sigIcon} <b>សញ្ញា:</b> <b>${escapeHtml(parsed.signal)}</b>${pricePart}\n` +
      `${adxPart}${modelPart}${prepWarnHtml}${rawLine}\n` +
      `${line}\n` +
      `${formatTgHtml(aiText)}\n` +
      `${line}\n` +
      `⏰ ម៉ោងកម្ពុជា: <code>${getKhTimeString()}</code>`;

    await sendTelegram(msg);

    res.json({
      status: 'OK',
      symbol: parsed.symbol,
      tf: parsed.tf,
      adx: finalAdx,
      model: usedModel,
      newsPrep: newsStatus.prepEvent ? newsStatus.prepEvent.title : null
    });
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`THONG 12.4 PRO Auto Server Live on port ${PORT}`));
