const express = require('express');
const app = express();
app.use(express.json());

let cachedModel = '';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
    const {
      symbol = 'XAUUSD',
      tf = '15',
      signal = 'BUY',
      price = 0,
      adx = 25,
      note = ''
    } = req.body || {};

    if (Number(adx) < 20) {
      return res.json({ status: 'BLOCKED', reason: 'Sideways Market (ADX < 20)' });
    }

    const geminiKey = (process.env.GEMINI_API_KEY || process.env.Gemini || '').trim();
    const tgToken = (process.env.TG_BOT_TOKEN || '').trim();
    const tgChat = (process.env.TG_CHAT_ID || '').trim();

    let aiText = '⚠️ មិនទាន់មាន GEMINI_API_KEY លើ Render ទេ';
    let usedModel = '';

    if (geminiKey) {
      const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD ប្រព័ន្ធ THONG 12.4។ វិភាគសញ្ញា TradingView ${symbol} (${tf}m): ${signal} @ $${price}, ADX=${adx}, Note=${note}។ សរសេរជាភាសាខ្មែរខ្លីច្បាស់ ៤ បន្ទាត់:
1. Grade (A+ / B / SKIP) និងទិសដៅ
2. ចំណុចរង់ចាំ Pullback / បោស SL
3. Safe SL
4. TP1 (ងាយប៉ះ) និង TP2។`;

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
      const msg =
        `🚨 <b>THONG 12.4 TV ALERT</b>\n` +
        `📌 ${escapeHtml(symbol)} (${escapeHtml(tf)}m) • <b>${escapeHtml(signal)}</b> @ $${escapeHtml(price)}\n` +
        `📊 ADX: ${escapeHtml(adx)}${usedModel ? ` • 🤖 ${escapeHtml(usedModel)}` : ''}\n\n` +
        `${escapeHtml(aiText)}`;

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

    res.json({ status: 'OK', model: usedModel, signal, price });
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`THONG 12.4 Webhook Server Live on port ${PORT}`));
