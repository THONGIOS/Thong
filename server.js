const express = require('express');
const app = express();
app.use(express.json());

// ឆែកថា Server កំពុងដើរ (ពេលបើក Link Render លើ Browser)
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

    let aiText = 'Signal Received';
    if (process.env.GEMINI_API_KEY) {
      const prompt = `វិភាគសញ្ញា TradingView ${symbol} (${tf}m): ${signal} @ $${price}, ADX=${adx}, Note=${note}. សរសេរជាភាសាខ្មែរខ្លី: Grade (A+/B/SKIP), ចំណុច Pullback, Safe SL, និង TP1។`;
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        }
      ).then((r) => r.json());
      aiText = gRes?.candidates?.[0]?.content?.parts?.[0]?.text || aiText;
    }

    if (process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID) {
      const msg = `🚨 <b>THONG 12.4 TV ALERT</b>\n📌 ${symbol} (${tf}m) • <b>${signal}</b> @ $${price}\n📊 ADX: ${adx}\n\n${aiText}`;
      await fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: process.env.TG_CHAT_ID,
          text: msg,
          parse_mode: 'HTML'
        })
      });
    }

    res.json({ status: 'OK', signal, price });
  } catch (err) {
    console.error('Webhook Error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`THONG 12.4 Webhook Server Live on port ${PORT}`));
