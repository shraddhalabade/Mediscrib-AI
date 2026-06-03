# MediScribe-AI — Start Guide (Linux / Ubuntu)

Tested on **Ubuntu 24.04.4 LTS** with the exact versions shown below.

---

## Installed Versions (this machine)

| Tool | Version |
|------|---------|
| OS | Ubuntu 24.04.4 LTS |
| Docker | 29.2.1 |
| Docker Compose | v5.0.2 (plugin) |
| Node.js | v22.22.0 |
| Python | 3.12.3 |

---

## Install Prerequisites (if not already installed)

### Docker + Docker Compose plugin

```bash
# Remove old versions
sudo apt remove -y docker docker-engine docker.io containerd runc 2>/dev/null

# Install Docker using the official convenience script
curl -fsSL https://get.docker.com | sudo sh

# Add your user to the docker group so you don't need sudo
sudo usermod -aG docker $USER
newgrp docker          # or log out and back in

# Verify
docker --version
docker compose version
```

### Node.js 22 (via NodeSource)

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node --version    # v22.x.x
npm --version
```

### Python 3.12 + pip + venv

```bash
sudo apt install -y python3 python3-pip python3-venv
python3 --version   # 3.12.x
```

### Expo CLI (for mobile development)

```bash
npm install -g expo-cli
expo --version
```

---

## Project Layout

```
MediScribe-AI/
├── apps/web/           → React dashboard        (port 3000)
├── apps/mobile/        → Expo React Native app
├── services/api/       → Node.js Socket.io API  (port 4000)
├── services/ai-engine/ → Python FastAPI          (port 8000)
├── docker-compose.yml
├── .env.example
└── start.md            ← you are here
```

---

## One-Time Setup

### 1. Copy and fill in the environment file

```bash
cd ~/final-year-project/MediScribe-AI   # adjust path if different
cp .env.example .env
nano .env
```

Set **at minimum**:

```
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Everything else has working defaults for local development.

### 2. Inject the key into the AI engine service

The `docker-compose.yml` doesn't have `env_file` yet, so pass the key on the command line
(or see the Docker section below for a one-liner):

```bash
# Quick check your key is in .env
grep OPENAI_API_KEY .env
```

---

## Option A — Docker (recommended, starts all 3 services)

### Start (first time — builds images)

```bash
OPENAI_API_KEY=$(grep OPENAI_API_KEY .env | cut -d= -f2) \
  docker compose up --build
```

### Start (subsequent runs — no rebuild)

```bash
OPENAI_API_KEY=$(grep OPENAI_API_KEY .env | cut -d= -f2) \
  docker compose up
```

### Start in background (detached)

```bash
OPENAI_API_KEY=$(grep OPENAI_API_KEY .env | cut -d= -f2) \
  docker compose up -d --build
```

### Useful Docker commands

```bash
# View logs of all services
docker compose logs -f

# View logs of one service only
docker compose logs -f ai-engine
docker compose logs -f api
docker compose logs -f web

# Stop all services (keeps containers)
docker compose stop

# Stop and remove containers
docker compose down

# Stop, remove containers AND images (full clean)
docker compose down --rmi all --volumes

# Rebuild a single service after code changes
docker compose up --build ai-engine

# Open a shell inside a running container
docker exec -it mediscribe-ai-engine bash
docker exec -it mediscribe-api sh
```

### What's running after `docker compose up`

| Service | URL | Container name |
|---------|-----|---------------|
| Web dashboard | http://localhost:3000 | mediscribe-web |
| API server | http://localhost:4000 | mediscribe-api |
| AI engine | http://localhost:8000 | mediscribe-ai-engine |

---

## Option B — Manual (no Docker, three terminals)

### Terminal 1 — AI Engine

```bash
cd ~/final-year-project/MediScribe-AI/services/ai-engine

# Create and activate virtualenv (first time only)
python3 -m venv venv
source venv/bin/activate

# Install dependencies (first time only)
pip install -r requirements.txt

# Copy and edit env (first time only)
cp .env.example .env
nano .env   # set OPENAI_API_KEY

# Start
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Health check: http://localhost:8000/health

### Terminal 2 — API Server

```bash
cd ~/final-year-project/MediScribe-AI/services/api

# Install dependencies (first time only)
npm install

# Copy env (first time only)
cp .env.example .env

# Start
npm run dev
```

Health check: http://localhost:4000/health

### Terminal 3 — Web Dashboard

```bash
cd ~/final-year-project/MediScribe-AI/apps/web

# Install dependencies (first time only)
npm install

# Create env (first time only)
echo "VITE_API_URL=http://localhost:4000" > .env

# Start
npm run dev
```

Open: http://localhost:3000

---

## Option C — npm scripts from repo root (local, no Docker)

```bash
cd ~/final-year-project/MediScribe-AI

# Install all workspaces
npm install

# Start web dashboard only
npm run web

# Start API server only
npm run api

# Start both with Docker
npm run dev          # docker compose up
npm run dev:build    # docker compose up --build
npm run down         # docker compose down
```

---

## Mobile App (Expo)

### Emulator / Simulator

```bash
cd ~/final-year-project/MediScribe-AI/apps/mobile
npm install
npx expo start

# Press 'a' for Android emulator, 'i' for iOS simulator (Mac only)
```

The app auto-detects the API server at `http://10.0.2.2:4000` for Android emulator
or `http://localhost:4000` for iOS simulator.

### Physical Device (same Wi-Fi as this machine)

Your machine's LAN IP is **192.168.1.12** (detected automatically by Expo in most cases).

If the device can't connect, set the override:

```bash
# Create or edit apps/mobile/.env
echo "API_OVERRIDE_URL=http://192.168.1.12:4000" > apps/mobile/.env
```

Then restart Expo:

```bash
npx expo start --clear
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS) and the app
will connect to your local API server.

#### Firewall — open port 4000 if the device can't reach the server

```bash
sudo ufw allow 4000/tcp
sudo ufw allow 8081/tcp   # Expo Metro bundler
sudo ufw allow 19000/tcp  # Expo Go tunnel
sudo ufw status
```

---

## Verify Everything Works (end-to-end checklist)

```bash
# 1. AI engine health
curl http://localhost:8000/health

# 2. API server health
curl http://localhost:4000/health

# 3. Web dashboard — open in browser
xdg-open http://localhost:3000

# 4. AI engine status (shows transcription_ready: true when key is valid)
curl http://localhost:8000/api/v1/status | python3 -m json.tool
```

Expected output for step 4:
```json
{
  "transcription": { "backend": "openai-api", "ready": true },
  "extraction": { "ready": true }
}
```

---

## Pairing Flow (quick reference)

1. Open **http://localhost:3000** — a 6-digit code appears
2. Open **Expo Go** on your phone → scan QR → tap **Pairing** tab
3. Type the 6-digit code → tap last digit
4. Web shows **Device Connected** — mobile shows **Paired**
5. On mobile → tap **Recording** tab → **Start Recording**
6. Speak — transcript appears on the web dashboard after ~30 s
7. EHR form auto-fills from AI extraction
8. Click **Save Record** (saves to localStorage) or **Sign & Complete**

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `docker: permission denied` | Run `sudo usermod -aG docker $USER` then log out and back in |
| `port is already allocated` | `sudo lsof -i :4000` to find what's using it; `kill <PID>` or change port in `.env` |
| AI engine won't start | Check `OPENAI_API_KEY` is set; look at `docker compose logs ai-engine` |
| `OPENAI_API_KEY is required` | Set it in `.env` and re-run with `OPENAI_API_KEY=... docker compose up` |
| Web shows "Connecting..." forever | API server is not running or CORS blocked; check `docker compose logs api` |
| Mobile can't reach API on physical device | Set `API_OVERRIDE_URL=http://192.168.1.12:4000` in `apps/mobile/.env`; open port 4000 in UFW |
| Transcription never arrives on web | Silence detection triggers every 30 s by default; keep talking or wait |
| `ModuleNotFoundError` in AI engine | `source venv/bin/activate` then `pip install -r requirements.txt` again |
| Docker build fails on `npm install` | Check Node version in Dockerfile matches v22; or delete `node_modules` and retry |
| Expo QR code not working | Run `npx expo start --tunnel` for a public tunnel URL that works on any network |

---

## Environment Variable Quick Reference

| Variable | Where | Required | Default | Purpose |
|----------|-------|----------|---------|---------|
| `OPENAI_API_KEY` | `.env` / `ai-engine/.env` | **YES** | — | OpenAI Whisper + GPT-4 |
| `OPENAI_MODEL` | `ai-engine/.env` | no | `gpt-4-turbo-preview` | GPT model for EHR extraction |
| `WHISPER_BACKEND` | `ai-engine/.env` | no | `openai-api` | `mock` to skip real API (dev) |
| `PORT` | `api/.env` | no | `4000` | API server port |
| `AI_ENGINE_URL` | `api/.env` | no | `http://localhost:8000` | AI engine address |
| `TRANSCRIPTION_INTERVAL_MS` | `api/.env` | no | `30000` | Audio flush interval (ms) |
| `CORS_ORIGINS` | `api/.env` | no | localhost ports | Comma-separated allowed origins |
| `VITE_API_URL` | `web/.env` | no | `http://localhost:4000` | Web → API URL |
| `API_OVERRIDE_URL` | `mobile/.env` | no | auto-detect | Force API URL on physical device |

---

## Common One-Liners

```bash
# Start everything (Docker, with key from .env)
OPENAI_API_KEY=$(grep OPENAI_API_KEY .env | cut -d= -f2) docker compose up --build

# Tail all logs
docker compose logs -f

# Hard reset (remove everything and rebuild)
docker compose down --rmi all && \
  OPENAI_API_KEY=$(grep OPENAI_API_KEY .env | cut -d= -f2) docker compose up --build

# Get your LAN IP (for mobile physical device setup)
ip route get 1 | awk '{print $7; exit}'

# Check what's running on port 4000
sudo lsof -i :4000

# Kill process on port 4000
sudo fuser -k 4000/tcp
```
