// server.js — Deploy on Render (Node.js + Express)
// Env Vars: GEMINI_API_KEY, TG_BOT_TOKEN, TG_CHAT_ID, WEBHOOK_SECRET
import express from 'express';
const app = express();
app.use(express.json());

app.post('/tv-webhook', async (req, res) => {
  try {
    const { symbol = 'XAUUSD', tf = '15', signal, price, adx = 25, note = '' } = req.body;
    if (Number(adx) < 20) {
      return res.json({ status: 'BLOCKED', reason: 'Sideways Market (ADX < 20)' });
    }
    const prompt = `វិភាគសញ្ញា TradingView ${symbol} (${tf}m): ${signal} @ $${price}, ADX=${adx}, Note=${note}. សរសេរជាភាសាខ្មែរខ្លី: Grade (A+/B/SKIP), ចំណុច Pullback, Safe SL, និង TP1។`;
    const gRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }) }
    ).then(r => r.json());
    const aiText = gRes?.candidates?.[0]?.content?.parts?.[0]?.text || 'Signal Received';
    const msg = `🚨 <b>THONG 12.4 TV ALERT</b>\n📌 ${symbol} (${tf}m) • <b>${signal}</b> @ $${price}\n📊 ADX: ${adx}\n\n${aiText}`;
    await fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.TG_CHAT_ID, text: msg, parse_mode: 'HTML' })
    });
    res.json({ status: 'SENT_TO_TELEGRAM' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 3000, () => console.log('THONG 12.4 Webhook Server Live'));
