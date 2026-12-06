const express = require('express');
const app = express();

// អានបានទាំង JSON និងអក្សរធម្មតាពី TradingView Any alert()
app.use(express.text({ type: '*/*' }));

let cachedModel = '';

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

function getKhTimeString() {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const kh = new Date(utc + 7 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(kh.getHours())}:${pad(kh.getMinutes())}:${pad(kh.getSeconds())} (KH)`;
}

function getModelVersion(name) {
  const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  return parseFloat(`${m[1]}.${m[2] || 0}`);
}

async function getAvailableGeminiModels(apiKey) {
  if (cachedModel) return [cachedModel];
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    ).then((r) => r.json());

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

app.get('/', (req, res) => {
  res.send(`✅ THONG 12.4 Webhook Server is Live! (Model: ${cachedModel || 'Auto-Detect'})`);
});

app.post('/tv-webhook', async (req, res) => {
  try {
    const rawBody = typeof req.body === 'string' ? req.body.trim() : '';
    let jsonData = null;
    if (rawBody.startsWith('{')) {
      try {
        jsonData = JSON.parse(rawBody);
      } catch {}
    }

    const line = '━━━━━━━━━━━━━━━━━━';
    let headerHtml = '';
    let signalContext = '';

    if (jsonData) {
      const {
        symbol = 'XAUUSD',
        tf = '15',
        signal = 'BUY',
        price = 0,
        adx = 25,
        note = ''
      } = jsonData;

      if (Number(adx) < 20) {
        return res.json({ status: 'BLOCKED', reason: 'Sideways Market (ADX < 20)' });
      }

      const isSell = /SELL|SHORT/i.test(String(signal));
      const sigIcon = isSell ? '🔴' : '🟢';

      headerHtml =
        `🏆 <b>THONG 12.4 PRO • AI SIGNAL</b>\n` +
        `${line}\n` +
        `🟡 <b>គូប្រាក់:</b> <code>${escapeHtml(symbol)} (${escapeHtml(tf)}m)</code>\n` +
        `${sigIcon} <b>សញ្ញា:</b> <b>${escapeHtml(String(signal).toUpperCase())}</b> @ <code>$${escapeHtml(price)}</code>\n` +
        `📊 <b>ADX:</b> <code>${escapeHtml(adx)}</code>`;

      signalContext = `TradingView ${symbol} (${tf}m): ${signal} @ $${price}, ADX=${adx}, Note=${note}`;
    } else {
      const alertText = rawBody || 'XAUUSD THONG 12.4 Signal';
      const isSell = /\b(SELL|SHORT)\b/i.test(alertText);
      const isBuy = /\b(BUY|LONG)\b/i.test(alertText);
      const sigIcon = isSell && !isBuy ? '🔴' : isBuy ? '🟢' : '⚡';

      headerHtml =
        `🏆 <b>THONG 12.4 PRO • AI SIGNAL</b>\n` +
        `${line}\n` +
        `${sigIcon} <b>សញ្ញា TV:</b> ${escapeHtml(alertText)}`;

      signalContext = `សញ្ញាផ្ទាល់ពី Indicator THONG V12.4 FINAL លើ TradingView:\n${alertText}`;
    }

    const geminiKey = (process.env.GEMINI_API_KEY || process.env.Gemini || '').trim();
    const tgToken = (process.env.TG_BOT_TOKEN || '').trim();
    const tgChat = (process.env.TG_CHAT_ID || '').trim();

    let aiText = '⚠️ មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ';
    let usedModel = '';

    if (geminiKey) {
      const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD ប្រព័ន្ធ THONG 12.4។ វិភាគសញ្ញាខាងក្រោមនេះ៖
${signalContext}

សូមឆ្លើយជាភាសាខ្មែរខ្លី ស្អាត និងធ្វើតាមទម្រង់ Emoji ខាងក្រោមនេះបេះបិទ (មិនបាច់បន្ថែមបុព្វកថា ឬពាក្យណែនាំផ្សេងទេ)៖

⭐ **Grade:** [A+ / B+ / B / SKIP] | ទិសដៅ: **[BUY ឬ SELL]**
💡 [ហេតុផលខ្លី ១ បន្ទាត់ និងព្រមានបើផ្សារ Sideways]

🎯 **ចំណុចរង់ចាំ (Pullback / បោស SL):**
↳ [តម្លៃជាក់ស្តែង ឧ. $3785.00 – $3787.50]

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
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
          }
        ).then((r) => r.json());

        const txt = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) {
          aiText = txt.trim();
          usedModel = model;
          cachedModel = model;
          lastErr = '';
          break;
        } else {
          lastErr = `[${model}] ${gRes?.error?.message || JSON.stringify(gRes)}`;
          console.error('Gemini Error:', lastErr);
          if (model === cachedModel) cachedModel = '';
        }
      }

      if (lastErr) {
        aiText = `⚠️ Gemini Error: ${lastErr}`;
      }
    }

    if (tgToken && tgChat) {
      const modelTag = usedModel ? `  |  🤖 <code>${escapeHtml(usedModel)}</code>` : '';
      const msg =
        `${headerHtml}${modelTag}\n` +
        `${line}\n` +
        `${formatTgHtml(aiText)}\n` +
        `${line}\n` +
        `⏰ ម៉ោងកម្ពុជា: <code>${getKhTimeString()}</code>`;

      const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text: msg,
          parse_mode: 'HTML',
          disable_web_page_preview: true
        })
      }).then((r) => r.json());

      if (!tgRes.ok) console.error('Telegram Error:', tgRes);
    }

    res.json({ status: 'OK', model: usedModel, mode: jsonData ? 'JSON' : 'TEXT' });
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`THONG 12.4 Webhook Server Live on port ${PORT}`));
