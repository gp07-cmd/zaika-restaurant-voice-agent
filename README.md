# Zaika AI — Bilingual Restaurant Voice Agent

A voice-first AI restaurant ordering assistant and kitchen admin dashboard supporting **Hindi**, **English**, and **Hinglish**.

## Tech Stack
- **Frontend**: React + Vite, Web Speech API (Speech-to-Text)
- **Backend**: Node.js + Express
- **AI / Reasoning**: Google Gemini (`gemini-3.5-flash-lite`) with function/tool calling
- **Voice (TTS)**: ElevenLabs (`eleven_multilingual_v2`) with automatic `msedge-tts` neural fallback
- **Database**: PostgreSQL (`pg` + `docker-compose.yml`), with an automatic in-memory fallback

## Features
- **Bilingual Voice & Chat Ordering**: Understands and responds in Hindi, English, and Hinglish.
- **Live Menu & Bill Calculation**: Displays menu items with food photos, veg/non-veg indicators, and calculates subtotal, 5% GST, and grand total in real time.
- **Order Confirmation & Auto-End**: Confirms orders into PostgreSQL/in-memory store, issues an Order ID, and ends the session cleanly.
- **Admin Dashboard**: Live kitchen order queue with status updates (`confirmed`, `preparing`, `ready`, `completed`, `cancelled`) and menu availability toggles.

## Quick Start

### 1. Configure Environment
Copy `server/.env.example` to `server/.env` and add your API keys:
```env
PORT=5000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/restaurant_ai
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
ELEVENLABS_VOICE_ID=21m00Tcm4TlvDq8ikWAM
```

### 2. Start PostgreSQL (Optional)
```powershell
docker compose up -d
```
*(If skipped, the backend automatically uses an in-memory store.)*

### 3. Start Backend
```powershell
cd server
npm install
npm run dev
```

### 4. Start Frontend
```powershell
cd client
npm install
npm run dev
```
Open `http://localhost:5173` in Chrome or Edge.
