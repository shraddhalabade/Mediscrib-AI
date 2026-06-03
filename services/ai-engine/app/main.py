"""
MediScribe AI Engine - FastAPI Application

Provides audio transcription using OpenAI Whisper and
structured EHR extraction using OpenAI GPT-4.

Requires OPENAI_API_KEY environment variable to be set.
"""

import os
import sys
import tempfile
import logging
from typing import Optional
from datetime import datetime

from fastapi import FastAPI, File, UploadFile, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .transcription import TranscriptionService
from .medical_extractor import MedicalExtractor

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://localhost:8081,http://localhost:19006,http://localhost:19000"
).split(",")
MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "50"))
MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024

app = FastAPI(
    title="MediScribe AI Engine",
    description="AI-powered medical transcription and EHR extraction service",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# Initialize services (lazy loading for faster startup)
transcription_service: Optional[TranscriptionService] = None
medical_extractor: Optional[MedicalExtractor] = None


def get_transcription_service() -> TranscriptionService:
    global transcription_service
    if transcription_service is None:
        transcription_service = TranscriptionService()
    return transcription_service


def get_medical_extractor() -> MedicalExtractor:
    global medical_extractor
    if medical_extractor is None:
        medical_extractor = MedicalExtractor()
    return medical_extractor


# ============================================
# Response Models
# ============================================

class TranscriptionSegment(BaseModel):
    start: float
    end: float
    text: str
    speaker: Optional[str] = None
    confidence: Optional[float] = None


class StructuredEHR(BaseModel):
    chief_complaint: Optional[str] = None
    history_of_present_illness: Optional[str] = None
    review_of_systems: Optional[dict] = None
    physical_examination: Optional[dict] = None
    assessment: list = []
    plan: list = []
    medications: list = []
    follow_up: Optional[str] = None
    patient_instructions: list = []


class TranscriptionResponse(BaseModel):
    text: str
    segments: list[TranscriptionSegment] = []
    structured: Optional[StructuredEHR] = None
    language: str = "en"
    duration: float = 0.0
    processing_time_ms: int = 0


class HealthResponse(BaseModel):
    status: str
    service: str
    transcription_backend: str
    transcription_model: str
    transcription_ready: bool
    llm_ready: bool
    timestamp: str


# ============================================
# Endpoints
# ============================================

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check with service status"""
    ts = get_transcription_service()
    me = get_medical_extractor()

    return HealthResponse(
        status="healthy",
        service="ai-engine",
        transcription_backend=ts.backend,
        transcription_model=ts.model_name,
        transcription_ready=ts.is_model_loaded(),
        llm_ready=me.is_initialized(),
        timestamp=datetime.utcnow().isoformat()
    )


@app.get("/api/v1/status")
async def status():
    """Detailed service status"""
    ts = get_transcription_service()
    me = get_medical_extractor()

    return {
        "message": "MediScribe AI Engine is running",
        "version": "1.0.0",
        "transcription": {
            "backend": ts.backend,
            "model": ts.model_name,
            "ready": ts.is_model_loaded(),
        },
        "extraction": {
            "ready": me.is_initialized(),
        },
        "supported_languages": ["en", "es", "fr", "de", "zh", "ja", "ko"],
    }


@app.post("/api/v1/transcribe", response_model=TranscriptionResponse)
async def transcribe(
    file: UploadFile = File(...),
    room_id: Optional[str] = Form(None),
    language: str = Form("en"),
    extract_medical: bool = Form(True),
):
    """
    Transcribe audio and extract structured medical data.

    This is the main endpoint called by the Node server.
    Returns both transcript and structured EHR data for form auto-fill.

    - **file**: Audio file (WAV, MP3, M4A, etc.)
    - **room_id**: Room identifier for tracking
    - **language**: Language code (default: en)
    - **extract_medical**: Whether to extract structured EHR data
    """
    import time
    start_time = time.time()

    # Validate file
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    allowed_extensions = {".wav", ".mp3", ".m4a", ".ogg", ".flac", ".webm"}
    file_ext = os.path.splitext(file.filename)[1].lower()

    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format. Allowed: {', '.join(allowed_extensions)}"
        )

    temp_file_path = None

    try:
        # Read and validate file size
        content = await file.read()

        if len(content) > MAX_UPLOAD_SIZE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File too large. Maximum size is {MAX_UPLOAD_SIZE_MB}MB"
            )

        # Save uploaded file
        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
            temp_file.write(content)
            temp_file_path = temp_file.name

        logger.info(f"Processing: {file.filename} ({len(content)} bytes) for room {room_id}")

        # Get services
        ts = get_transcription_service()
        me = get_medical_extractor()

        # Transcribe audio
        transcription_result = await ts.transcribe(
            audio_path=temp_file_path,
            language=language
        )

        # Extract structured medical data
        structured_data = None
        if extract_medical and transcription_result.get("text"):
            raw_structured = await me.extract(transcription_result["text"])
            structured_data = StructuredEHR(**raw_structured)

        processing_time_ms = int((time.time() - start_time) * 1000)

        logger.info(
            f"Complete: {len(transcription_result.get('text', ''))} chars, "
            f"{processing_time_ms}ms, room {room_id}"
        )

        return TranscriptionResponse(
            text=transcription_result.get("text", ""),
            segments=[
                TranscriptionSegment(**seg)
                for seg in transcription_result.get("segments", [])
            ],
            structured=structured_data,
            language=transcription_result.get("language", language),
            duration=transcription_result.get("duration", 0.0),
            processing_time_ms=processing_time_ms
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Transcription error for room {room_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Audio processing failed")

    finally:
        if temp_file_path and os.path.exists(temp_file_path):
            os.unlink(temp_file_path)


@app.post("/api/v1/extract-medical", response_model=StructuredEHR)
async def extract_medical_entities(text: str = Form(...)):
    """
    Extract structured EHR data from transcript text.

    Use this endpoint if you already have transcript text
    and just need the structured extraction.
    """
    if not text or len(text.strip()) < 20:
        raise HTTPException(status_code=400, detail="Text too short")

    try:
        me = get_medical_extractor()
        result = await me.extract(text)
        return StructuredEHR(**result)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Extraction error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Medical extraction failed")


# ============================================
# Question Suggestions Endpoint
# ============================================

class QuestionSuggestion(BaseModel):
    question: str
    priority: str = "medium"
    category: str = "general"
    symptom: Optional[str] = None


class SuggestionsResponse(BaseModel):
    symptoms_detected: list[str]
    suggestions: list[QuestionSuggestion]


@app.post("/api/v1/suggest-questions", response_model=SuggestionsResponse)
async def suggest_questions(
    transcript: str = Form(...),
    already_asked: str = Form(""),  # Comma-separated list
):
    """
    Suggest follow-up questions based on the conversation transcript.

    - **transcript**: Current conversation text
    - **already_asked**: Comma-separated list of questions already covered
    """
    from .question_suggester import get_question_suggester

    suggester = get_question_suggester()

    # Parse already asked questions
    asked_list = [q.strip() for q in already_asked.split(",") if q.strip()]

    # Detect symptoms
    symptoms = suggester.detect_symptoms(transcript)

    try:
        # Get suggestions
        suggestions = await suggester.suggest_questions(
            transcript=transcript,
            already_asked=asked_list,
            max_questions=5,
        )
    except Exception as e:
        logger.error(f"Question suggestion error: {e}", exc_info=True)
        raise HTTPException(status_code=503, detail="AI suggestion service unavailable")

    return SuggestionsResponse(
        symptoms_detected=symptoms,
        suggestions=[QuestionSuggestion(**s) for s in suggestions],
    )


# ============================================
# Startup Event
# ============================================

@app.on_event("startup")
async def startup_event():
    """Validate configuration and optionally pre-load services on startup"""
    # Validate OpenAI API key
    if not OPENAI_API_KEY:
        logger.error(
            "=" * 60 + "\n"
            "FATAL: OPENAI_API_KEY environment variable is not set.\n"
            "The AI engine cannot start without a valid OpenAI API key.\n"
            "Set OPENAI_API_KEY in your .env file and restart.\n"
            "=" * 60
        )
        sys.exit(1)

    logger.info("OPENAI_API_KEY is configured")
    logger.info(f"CORS allowed origins: {ALLOWED_ORIGINS}")
    logger.info(f"Max upload size: {MAX_UPLOAD_SIZE_MB}MB")

    preload = os.getenv("PRELOAD_MODELS", "false").lower() == "true"
    if preload:
        logger.info("Pre-loading services...")
        get_transcription_service()
        get_medical_extractor()
        logger.info("Services ready")
    else:
        logger.info("Services will be initialized on first request (set PRELOAD_MODELS=true to preload)")
