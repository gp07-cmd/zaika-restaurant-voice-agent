import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { initDb, isUsingPostgres, getMenu, toggleMenuAvailability, getOrders, updateOrderStatus } from './db.js';
import { handleChatTurn, resetSession, getSessionState } from './agent.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    database: isUsingPostgres() ? 'postgresql' : 'in-memory',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'),
  });
});

app.get('/api/menu', async (req, res) => {
  try {
    const includeUnavailable = req.query.all === 'true';
    const items = await getMenu(!includeUnavailable);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/menu/:id', async (req, res) => {
  try {
    const updated = await toggleMenuAvailability(req.params.id, req.body.available);
    if (!updated) return res.status(404).json({ error: 'Menu item not found' });
    res.json({ item: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders', async (req, res) => {
  try {
    const orders = await getOrders();
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const updated = await updateOrderStatus(req.params.id, req.body.status);
    if (!updated) return res.status(404).json({ error: 'Order not found' });
    res.json({ order: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/session/:sessionId', (req, res) => {
  res.json(getSessionState(req.params.sessionId));
});

app.post('/api/session/:sessionId/reset', (req, res) => {
  resetSession(req.params.sessionId);
  res.json({ ok: true });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId = 'default', message, language = 'hinglish' } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    const result = await handleChatTurn({ sessionId, message, language });
    res.json(result);
  } catch (err) {
    console.error('[Chat Error]', err);
    res.status(500).json({ error: err.message || 'Failed to process chat turn' });
  }
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text, language = 'hinglish' } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const elevenKey = process.env.ELEVENLABS_API_KEY;
    const elevenVoiceId = process.env.ELEVENLABS_VOICE_ID || 'ADwIQE9uvyqQvKfuWFE8';

    if (elevenKey && elevenKey !== 'your_elevenlabs_api_key_here') {
      try {
        const elRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${elevenVoiceId}`, {
          method: 'POST',
          headers: {
            'xi-api-key': elevenKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75,
            },
          }),
        });

        if (elRes.ok) {
          const arrayBuffer = await elRes.arrayBuffer();
          res.setHeader('Content-Type', 'audio/mpeg');
          return res.send(Buffer.from(arrayBuffer));
        }

        const errText = await elRes.text();
        console.warn(`[TTS] ElevenLabs failed (${elRes.status}), falling back to msedge-tts:`, errText);
      } catch (elErr) {
        console.warn('[TTS] ElevenLabs request error, falling back to msedge-tts:', elErr.message);
      }
    }

    // Fallback to msedge-tts if ELEVENLABS_API_KEY is not configured
    const voice = language === 'en' ? 'en-IN-NeerjaNeural' : 'hi-IN-SwaraNeural';
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    const { audioStream } = tts.toStream(text);
    const chunks = [];
    audioStream.on('data', (chunk) => chunks.push(chunk));
    audioStream.on('end', () => {
      const buffer = Buffer.concat(chunks);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.send(buffer);
    });
    audioStream.on('error', (err) => {
      console.error('[TTS Stream Error]', err);
      if (!res.headersSent) res.status(500).json({ error: 'TTS stream failed' });
    });
  } catch (err) {
    console.error('[TTS Error]', err);
    if (!res.headersSent) res.status(500).json({ error: err.message || 'TTS failed' });
  }
});

const clientDist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  });
});
