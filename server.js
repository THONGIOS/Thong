const express = require('express');
const app = express();
app.use(express.json());

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

app.get('/', (req, res) => {
  res.send('✅ THONG 12.4 Webhook Server is Live!');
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

    if (geminiKey) {
      const prompt = `អ្នកជាអ្នកវិភាគមាស XAUUSD ប្រព័ន្ធ THONG 12.4។ វិភាគសញ្ញា TradingView ${symbol} (${tf}m): ${signal} @ $${price}, ADX=${adx}, Note=${note}។ សរសេរជាភាសាខ្មែរខ្លីច្បាស់ ៤ បន្ទាត់:
1. Grade (A+ / B / SKIP) និងទិសដៅ
2. ចំណុចរង់ចាំ Pullback / បោស SL
3. Safe SL
4. TP1 (ងាយប៉ះ) និង TP2។`;

      const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      let lastErr = '';

      for (const model of models) {
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
          }
        ).then((r) => r.json());

        const txt = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) {
          aiText = txt.trim();
          lastErr = '';
          break;
        } else {
          lastErr = gRes?.error?.message || JSON.stringify(gRes);
          console.error(`Gemini (${model}) Error:`, lastErr);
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
        `📊 ADX: ${escapeHtml(adx)}\n\n` +
        `${escapeHtml(aiText)}`;

      const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChat,
          text: msg,
          parse_mode: 'HTML'
        })
      }).then((r) => r.json());

      if (!tgRes.ok) console.error('Telegram Error:', tgRes);
    }

    res.json({ status: 'OK', signal, price, aiPreview: aiText.slice(0, 120) });
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`THONG 12.4 Webhook Server Live on port ${PORT}`));
