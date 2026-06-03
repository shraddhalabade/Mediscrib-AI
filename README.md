# MediScribe AI

Ambient clinical intelligence — real-time audio transcription and EHR auto-fill for medical consultations.

A mobile app records the doctor-patient conversation and streams it to a web dashboard. AI (OpenAI Whisper + GPT-4) transcribes the audio and extracts structured data that automatically fills an Electronic Health Record form.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Mobile App (Expo / React Native)                       │
│  - Records audio in 5-second chunks                     │
│  - Pairs with web dashboard via OTP                     │
│  - Streams audio via Socket.io WebSocket                │
└─────────────────────────┬───────────────────────────────┘
                          │ WebSocket (audio_stream)
                          ▼
┌─────────────────────────────────────────────────────────┐
│  API Server (Node.js / Socket.io)          port 4000    │
│  - Manages OTP-based pairing sessions                   │
│  - Buffers and combines audio chunks                    │
│  - Forwards WAV files to AI engine                      │
│  - Broadcasts transcription back to web                 │
└─────────────────────────┬───────────────────────────────┘
                          │ HTTP POST /api/v1/transcribe
                          ▼
┌─────────────────────────────────────────────────────────┐
│  AI Engine (Python / FastAPI)              port 8000    │
│  - Transcription: OpenAI Whisper API                    │
│  - EHR extraction: OpenAI GPT-4                         │
│  - Question suggestions: OpenAI GPT-4                   │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│  Web Dashboard (React / Vite)              port 3000    │
│  - Shows OTP for pairing                                │
│  - Displays live transcript                             │
│  - EHR form auto-filled by AI                           │
│  - AI-suggested follow-up questions                     │
└─────────────────────────────────────────────────────────┘
```

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 18+ | API server + web dashboard |
| Python | 3.10+ | AI engine |
| Expo CLI | latest | `npm install -g expo-cli` |
| OpenAI API key | — | **Required.** Get at [platform.openai.com](https://platform.openai.com/api-keys) |
| Docker + Compose | optional | For containerised setup |

---

## Quick Start

### 1. Clone and set up environment

```bash
git clone <repo-url>
cd MediScribe-AI

# Copy root env file and fill in your OpenAI key
cp .env.example .env
# Edit .env and set OPENAI_API_KEY=sk-...
```

### 2. Start with Docker (recommended)

```bash
# Pass your key at runtime
OPENAI_API_KEY=sk-your-key docker compose up --build
```

Services start at:
- Web dashboard: http://localhost:3000
- API server: http://localhost:4000
- AI engine: http://localhost:8000

### 3. Start manually (development)

**AI Engine:**
```bash
cd services/ai-engine
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env — set OPENAI_API_KEY
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**API Server:**
```bash
cd services/api
npm install
cp .env.example .env
npm run dev
```

**Web Dashboard:**
```bash
cd apps/web
npm install
cp ../../.env.example .env        # or create apps/web/.env
# VITE_API_URL=http://localhost:4000
npm run dev
```

**Mobile App:**
```bash
cd apps/mobile
npm install
npx expo start
# Scan QR code with Expo Go app
```

---

## Environment Variables

### Root `.env` / `services/ai-engine/.env`

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | **YES** | — | OpenAI API key (sk-...) |
| `OPENAI_MODEL` | no | `gpt-4-turbo-preview` | GPT model for EHR extraction |
| `WHISPER_BACKEND` | no | `openai-api` | `openai-api` or `mock` (dev only) |
| `PRELOAD_MODELS` | no | `false` | Pre-initialise on startup |
| `MAX_UPLOAD_SIZE_MB` | no | `50` | Max audio upload size |
| `ALLOWED_ORIGINS` | no | localhost ports | Comma-separated CORS origins for AI engine |

### `services/api/.env`

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | no | `4000` | API server port |
| `AI_ENGINE_URL` | no | `http://localhost:8000` | AI engine address |
| `TRANSCRIPTION_INTERVAL_MS` | no | `30000` | How often audio is sent to AI (ms) |
| `KEEP_AUDIO_FILES` | no | `false` | Keep WAV files on disk (debug) |
| `CORS_ORIGINS` | no | localhost ports | Comma-separated allowed origins |

### `apps/web/.env`

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | no | `http://localhost:4000` | API server URL |

### Mobile (physical device only)

| Variable | Description |
|----------|-------------|
| `API_OVERRIDE_URL` | Set to `http://<your-LAN-IP>:4000` to force a specific API server address |

---

## Physical Device Setup

By default the mobile app auto-detects the API server via Expo's `hostUri`. This works when:
- The device and dev machine are on the **same Wi-Fi network**
- Expo Go is used (not a production build)

If auto-detection fails:

1. Find your machine's local IP: `ip addr` / `ifconfig` / System Preferences → Network
2. Set `API_OVERRIDE_URL=http://192.168.1.X:4000` in `apps/mobile/.env`
3. Restart Expo (`npx expo start`)

---

## OTP Pairing Flow

```
Web Dashboard                    Mobile App
─────────────                    ──────────
1. connect to API server         1. connect to API server
2. emit create_room
3. ← receive OTP (6 digits)
4. Display OTP on screen
                                 2. User reads OTP from screen
                                 3. User types OTP in app
                                 4. emit join_room {otp}
5. ← device_connected event
6. Show "Device Connected"       5. ← success — navigate to Recording
```

OTPs expire after **5 minutes**. The web dashboard auto-generates a new one when the timer reaches zero.

---

## Audio Streaming & Transcription Flow

```
Mobile App
  │  Records 5-second WAV chunks
  │  Skips silent chunks (< -40 dB)
  └──► emit audio_stream {chunk (base64), chunkIndex, isSilent}

API Server
  │  Buffers chunks per room
  │  Every 30 seconds (or on silence):
  │    Combines chunks → creates single WAV
  │    POST /api/v1/transcribe to AI engine
  └──► emit transcription_update {transcript, structured}
       emit update_form {formData}  (if EHR extracted)

Web Dashboard
  │  Receives transcription_update → appends to transcript panel
  └──► Receives update_form → auto-fills EHR form
       (user-edited fields are NOT overwritten)
```

---

## API Reference

### WebSocket Events (Socket.io)

**Client → Server:**

| Event | Payload | Description |
|-------|---------|-------------|
| `create_room` | `{doctorId?}` | Web: create new pairing room |
| `join_room` | `{otp, deviceInfo}` | Mobile: pair with OTP |
| `audio_stream` | `{chunk, chunkIndex, duration, isSilent, ...}` | Mobile: send audio chunk |
| `silence_detected` | `{roomId, timestamp}` | Mobile: trigger immediate transcription |
| `start_recording` | `{}` | Mobile: start session |
| `stop_recording` | `{}` | Mobile: stop and flush |

**Server → Client:**

| Event | Payload | Description |
|-------|---------|-------------|
| `device_connected` | `{deviceInfo, connectedAt}` | Web: mobile paired |
| `device_disconnected` | `{reason}` | Both: other party left |
| `chunk_received` | `{chunkIndex, totalChunks}` | Mobile: ack |
| `transcription_update` | `{transcript, segments, structured}` | Both: new text |
| `update_form` | `{formData, transcript, timestamp}` | Web: EHR auto-fill |
| `transcription_error` | `{error}` | Both: processing failed |
| `recording_started` | `{roomId}` | Both: recording active |
| `recording_stopped` | `{roomId}` | Both: recording ended |

### REST Endpoints

**API Server (port 4000):**

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/api/v1/status` | Active session counts |
| POST | `/api/v1/suggest-questions` | Proxy to AI engine question suggestions |

**AI Engine (port 8000):**

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health + readiness |
| GET | `/api/v1/status` | Detailed service status |
| POST | `/api/v1/transcribe` | Transcribe audio + extract EHR |
| POST | `/api/v1/extract-medical` | EHR extraction from text |
| POST | `/api/v1/suggest-questions` | Suggest follow-up questions |

---

## Troubleshooting

### "OPENAI_API_KEY is required but not set"
Set `OPENAI_API_KEY` in your `.env` file. The AI engine will not start without it.

### Mobile can't connect to API server on physical device
1. Ensure device and computer are on the same Wi-Fi.
2. Check the server URL shown at the bottom of the Pairing screen.
3. Set `API_OVERRIDE_URL=http://<your-LAN-IP>:4000` in `apps/mobile/.env`.
4. Make sure your firewall allows port 4000.

### OTP expired / "Invalid or expired OTP"
The web dashboard auto-refreshes the OTP when it expires. Get the new code and try again.

### Transcription not appearing on web
1. Check API server logs — `Transcription error for room` messages indicate AI engine issues.
2. Check AI engine logs for OpenAI API errors (rate limit, invalid key, etc.).
3. Ensure audio chunks are not all silent (the mobile app skips silent chunks).

### EHR form not auto-filling
The EHR form only fills after a full transcription cycle (every 30 seconds by default, or on silence detection). Wait for a `update_form` event — check browser DevTools Network/WebSocket tab.

### Docker: API can't reach AI engine
Ensure `AI_ENGINE_URL=http://ai-engine:8000` in the API service environment (uses the Docker network name, not localhost).

---

## Project Structure

```
MediScribe-AI/
├── apps/
│   ├── mobile/                 # Expo React Native app
│   │   └── src/
│   │       ├── components/     # OTPInput
│   │       ├── config/         # api.ts (server URL config)
│   │       ├── context/        # SocketContext
│   │       ├── hooks/          # useSocket, useAudioRecorder
│   │       └── screens/        # PairingScreen, RecordingScreen, PatientHistoryScreen
│   └── web/                    # React + Vite web dashboard
│       └── src/
│           ├── components/     # PairingOTP, EHRForm, QuestionSuggestions, Toast
│           └── hooks/          # useSocket
├── services/
│   ├── ai-engine/              # Python FastAPI service
│   │   └── app/
│   │       ├── main.py         # FastAPI app, endpoints, startup validation
│   │       ├── transcription.py    # OpenAI Whisper integration
│   │       ├── medical_extractor.py # GPT-4 EHR extraction
│   │       └── question_suggester.py # GPT-4 question generation
│   └── api/                    # Node.js Socket.io server
│       └── src/
│           ├── index.js        # WebSocket event handlers, REST proxy
│           └── services/
│               ├── pairing.js  # OTP session management
│               └── audio-processor.js # Audio buffering + AI engine calls
├── docker-compose.yml
├── .env.example                # Root env template (all services)
└── README.md
```
