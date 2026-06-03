# MediScribe-AI - Project Context Document

> **Purpose:** This document provides a comprehensive overview of the MediScribe-AI project for team members creating presentations, documentation, and reports.

---

## 1. PROJECT OVERVIEW

### 1.1 What is MediScribe-AI?

MediScribe-AI is an **AI-powered clinical documentation system** that automates the process of converting doctor-patient conversations into structured Electronic Health Records (EHR). It eliminates the need for manual note-taking during consultations, allowing healthcare professionals to focus entirely on patient care.

### 1.2 Problem Statement

- Doctors spend **significant time** on documentation during/after consultations
- Manual note-taking **distracts** from patient interaction
- Documentation errors lead to **incomplete or inaccurate** medical records
- Existing solutions are **expensive** or require specialized hardware

### 1.3 Our Solution

A real-time, AI-powered ambient documentation system that:
- **Captures** audio from patient consultations via mobile app
- **Transcribes** speech to text using advanced AI (OpenAI Whisper)
- **Extracts** structured medical information using GPT-4
- **Auto-fills** EHR forms on the doctor's dashboard in real-time

---

## 2. KEY FEATURES

### 2.1 OTP-Based Doctor-Patient Pairing
- Doctor generates a **6-digit OTP** on web dashboard
- Patient/assistant enters OTP on mobile app to pair devices
- Secure, **one-time use** pairing with 5-minute expiry
- No account creation required for quick consultations

### 2.2 Real-Time Audio Streaming
- Mobile app captures audio in **optimized chunks**
- Streams to server via **WebSocket** connection
- Automatic **silence detection** triggers processing

### 2.3 AI-Powered Transcription
- Uses **OpenAI Whisper API** for accurate speech-to-text
- Supports **multiple languages** (English, Spanish, French, German, Chinese, Japanese, Korean)
- **Real-time** transcript display on dashboard
- Handles medical terminology effectively

### 2.4 Medical Data Extraction
- **GPT-4** powered extraction of structured clinical data
- Extracts key medical fields:
  - Chief Complaint
  - History of Present Illness
  - Review of Systems
  - Physical Examination findings
  - Assessment & Diagnosis
  - Treatment Plan
  - Medications (with dosage, frequency, duration)
  - Follow-up Instructions

### 2.5 Live EHR Form Auto-Fill
- Structured data **automatically populates** EHR form
- Real-time updates as conversation progresses
- **Manual editing** capability for corrections
- Timestamp tracking for audit purposes

### 2.6 AI Question Suggestions
- Context-aware **follow-up question** suggestions
- Helps ensure comprehensive patient history
- Assists with clinical completeness

---

## 3. SYSTEM ARCHITECTURE

### 3.1 High-Level Architecture

```
┌─────────────────┐     WebSocket      ┌─────────────────┐      HTTP       ┌─────────────────┐
│   Mobile App    │◄──────────────────►│    API Server   │◄───────────────►│   AI Engine     │
│  (Patient Side) │     Audio Chunks   │   (Node.js)     │   Audio Files   │   (FastAPI)     │
└─────────────────┘                    └─────────────────┘                 └─────────────────┘
                                              ▲
                                              │ WebSocket
                                              │ Real-time Updates
                                              ▼
                                       ┌─────────────────┐
                                       │  Web Dashboard  │
                                       │  (Doctor Side)  │
                                       └─────────────────┘
```

### 3.2 Component Overview

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Web Dashboard** | React + Vite | Doctor's interface for OTP, transcript view, EHR form |
| **Mobile App** | React Native + Expo | Patient-side audio recording and streaming |
| **API Server** | Node.js + Express + Socket.io | Real-time communication, audio aggregation, routing |
| **AI Engine** | Python + FastAPI | Transcription (Whisper) + Medical extraction (GPT-4) |
| **Database** | Supabase (PostgreSQL) | User data, consultation history, transcripts (optional) |

### 3.3 Data Flow

1. **Doctor** opens web dashboard and generates OTP
2. **Patient/Assistant** enters OTP on mobile app to pair
3. **Recording** starts - audio captured in chunks
4. **Chunks** streamed to API server via WebSocket
5. **API** aggregates chunks and creates WAV file
6. **AI Engine** transcribes audio and extracts medical data
7. **Results** sent back to web dashboard in real-time
8. **EHR form** auto-populated with extracted data

---

## 4. TECHNOLOGY STACK

### 4.1 Frontend Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| React | 18.2.0 | Web dashboard UI framework |
| Vite | 5.0.0 | Build tool and dev server |
| React Native | 0.77.0 | Mobile app framework |
| Expo | 54.0.0 | Mobile development platform |
| Socket.io-client | 4.7.2 | Real-time WebSocket communication |
| TypeScript | - | Type-safe mobile development |

### 4.2 Backend Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| Node.js | 18+ | API server runtime |
| Express.js | 4.18.2 | Web framework |
| Socket.io | 4.7.2 | Real-time bidirectional communication |
| FastAPI | 0.109.0 | Python AI service framework |
| Uvicorn | 0.27.0 | ASGI server for FastAPI |
| Pydantic | 2.12+ | Data validation |

### 4.3 AI/ML Technologies

| Technology | Purpose |
|------------|---------|
| OpenAI Whisper API | Speech-to-text transcription |
| OpenAI GPT-4 | Medical data extraction & structuring |
| Faster-Whisper (optional) | Local transcription alternative |
| Llama (optional) | Local LLM alternative |

### 4.4 Database & Infrastructure

| Technology | Purpose |
|------------|---------|
| Supabase | PostgreSQL database + Authentication |
| Docker | Containerization |
| Docker Compose | Service orchestration |

---

## 5. PROJECT STRUCTURE

```
MediScribe-AI/
├── apps/
│   ├── web/                      # Doctor Dashboard (React + Vite)
│   │   ├── src/
│   │   │   ├── components/       # UI Components
│   │   │   │   ├── PairingOTP.jsx
│   │   │   │   ├── EHRForm.jsx
│   │   │   │   └── QuestionSuggestions.jsx
│   │   │   ├── hooks/            # Custom React hooks
│   │   │   └── App.jsx           # Main application
│   │   └── package.json
│   │
│   └── mobile/                   # Patient Mobile App (Expo + React Native)
│       ├── src/
│       │   ├── screens/          # App screens
│       │   │   ├── PairingScreen.tsx
│       │   │   ├── RecordingScreen.tsx
│       │   │   └── PatientHistoryScreen.tsx
│       │   └── hooks/            # Custom hooks
│       └── package.json
│
├── services/
│   ├── api/                      # Backend API (Node.js + Express)
│   │   ├── src/
│   │   │   ├── index.js          # Server entry point
│   │   │   └── services/
│   │   │       ├── pairing.js    # OTP pairing logic
│   │   │       └── audio-processor.js
│   │   └── package.json
│   │
│   └── ai-engine/                # AI Service (FastAPI + Python)
│       ├── app/
│       │   ├── main.py           # FastAPI application
│       │   ├── transcription.py  # Whisper integration
│       │   ├── medical_extractor.py  # GPT-4 extraction
│       │   └── question_suggester.py
│       └── requirements.txt
│
├── supabase/                     # Database setup
│   ├── setup_db.sql
│   └── migrations/
│
├── docker-compose.yml            # Docker orchestration
├── package.json                  # Root workspace config
├── start.md                      # Setup guide
└── PROJECT_CONTEXT.md            # This file
```

---

## 6. API ENDPOINTS

### 6.1 WebSocket Events

#### Client to Server
| Event | Description |
|-------|-------------|
| `create_room` | Doctor creates OTP room |
| `join_room` | Patient joins with OTP |
| `audio_stream` | Send audio chunk |
| `silence_detected` | Trigger immediate transcription |
| `start_recording` | Begin recording session |
| `stop_recording` | End recording session |

#### Server to Client
| Event | Description |
|-------|-------------|
| `device_connected` | Mobile device paired successfully |
| `device_disconnected` | Mobile device disconnected |
| `transcription_update` | New transcript available |
| `update_form` | Structured EHR data for form |
| `transcription_error` | Error notification |

### 6.2 REST API (AI Engine)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Service health check |
| GET | `/api/v1/status` | Detailed service status |
| POST | `/api/v1/transcribe` | Transcribe audio + extract medical data |
| POST | `/api/v1/extract-medical` | Extract EHR from text |

---

## 7. EHR DATA STRUCTURE

The system extracts and structures the following medical information:

```json
{
  "chief_complaint": "Patient's main reason for visit",
  "history_of_present_illness": "Detailed illness history",
  "review_of_systems": {
    "general": "...",
    "cardiovascular": "...",
    "respiratory": "...",
    "gastrointestinal": "...",
    "neurological": "..."
  },
  "physical_examination": {
    "vital_signs": "...",
    "general_appearance": "...",
    "specific_findings": "..."
  },
  "assessment": [
    "Primary diagnosis",
    "Secondary diagnosis"
  ],
  "treatment_plan": [
    "Treatment step 1",
    "Treatment step 2"
  ],
  "medications": [
    {
      "name": "Medication name",
      "dosage": "Dosage amount",
      "frequency": "How often",
      "duration": "How long"
    }
  ],
  "follow_up": "Follow-up instructions",
  "patient_instructions": "Instructions for patient"
}
```

---

## 8. SECURITY & COMPLIANCE

### 8.1 Security Features
- **OTP-based pairing** with automatic expiry (5 minutes)
- **One-time use** OTP tokens
- **Session isolation** via Socket.io rooms
- **CORS protection** for API endpoints
- **Row Level Security (RLS)** in database

### 8.2 HIPAA Considerations
- Audio files can be **automatically deleted** after processing
- Database uses **RLS policies** for data access control
- No patient data stored without explicit configuration
- Minimal data retention by default

---

## 9. DEPLOYMENT

### 9.1 Development Setup
```bash
# Clone and install
git clone <repository>
cd MediScribe-AI
npm install

# Configure environment
cp .env.example .env
# Add OpenAI API key and other configs

# Start with Docker
npm run dev

# Or start individually
npm run web    # Web dashboard on :3000
npm run api    # API server on :4000
cd services/ai-engine && uvicorn app.main:app --reload  # AI on :8000
```

### 9.2 Port Configuration
| Service | Port |
|---------|------|
| Web Dashboard | 3000 |
| API Server | 4000 |
| AI Engine | 8000 |

---

## 10. UNIQUE SELLING POINTS (USPs)

1. **Real-Time Processing** - Instant transcription and EHR updates
2. **No Specialized Hardware** - Works with any smartphone
3. **Seamless Pairing** - Simple OTP-based device connection
4. **AI-Powered Accuracy** - GPT-4 understands medical context
5. **Multi-Language Support** - 7+ languages supported
6. **Privacy-First** - Minimal data storage, secure sessions
7. **Cost-Effective** - Uses API-based AI (no GPU infrastructure needed)
8. **Easy Integration** - Modular architecture for customization

---

## 11. FUTURE ENHANCEMENTS

- **Voice Commands** for hands-free operation
- **Multi-Provider Support** (Azure, Google Cloud Speech)
- **Template-Based Forms** for different specialties
- **EMR/EHR Integration** (Epic, Cerner, etc.)
- **Offline Mode** with sync capabilities
- **Analytics Dashboard** for consultation insights
- **Voice Biometrics** for speaker identification

---

## 12. TEAM CONTRIBUTIONS

| Role | Responsibilities |
|------|------------------|
| **Frontend Developer** | Web dashboard, Mobile app UI/UX |
| **Backend Developer** | API server, WebSocket implementation, Audio processing |
| **AI/ML Engineer** | Transcription service, Medical extraction, Prompt engineering |
| **DevOps** | Docker setup, Deployment, CI/CD |

---

## 13. REFERENCES

- [OpenAI Whisper API](https://platform.openai.com/docs/guides/speech-to-text)
- [OpenAI GPT-4 API](https://platform.openai.com/docs/guides/text-generation)
- [Socket.io Documentation](https://socket.io/docs/v4/)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Expo Documentation](https://docs.expo.dev/)
- [Supabase Documentation](https://supabase.com/docs)

---

## 14. GLOSSARY

| Term | Definition |
|------|------------|
| **EHR** | Electronic Health Record |
| **OTP** | One-Time Password |
| **Whisper** | OpenAI's speech recognition model |
| **GPT-4** | OpenAI's large language model |
| **WebSocket** | Protocol for real-time bidirectional communication |
| **HIPAA** | Health Insurance Portability and Accountability Act |
| **RLS** | Row Level Security (database access control) |
| **Ambient Documentation** | Passive recording of clinical conversations |

---

*Last Updated: January 2026*
*Document Version: 1.0*
