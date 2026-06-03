"""
MediScribe AI Engine - Transcription Service

Uses OpenAI Whisper API for audio transcription.
Set WHISPER_BACKEND=mock (dev only) to bypass real API calls.
"""

import os
import logging
from typing import Literal

from openai import OpenAI

logger = logging.getLogger(__name__)

# Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
WHISPER_BACKEND = os.getenv("WHISPER_BACKEND", "openai-api")  # openai-api | mock

# Module-level OpenAI client singleton (created lazily)
_openai_client: OpenAI | None = None


def _get_openai_client() -> OpenAI:
    global _openai_client
    if _openai_client is None:
        if not OPENAI_API_KEY:
            raise RuntimeError(
                "OPENAI_API_KEY environment variable is not set. "
                "Set it before starting the AI engine."
            )
        _openai_client = OpenAI(api_key=OPENAI_API_KEY)
    return _openai_client


class TranscriptionService:
    """
    Audio transcription service using OpenAI Whisper API.

    Backend is always openai-api unless WHISPER_BACKEND=mock (dev only).
    """

    def __init__(self):
        self.backend = WHISPER_BACKEND if WHISPER_BACKEND == "mock" else "openai-api"
        self.model_name = "openai-whisper-1"

        if self.backend == "openai-api" and not OPENAI_API_KEY:
            raise RuntimeError(
                "OPENAI_API_KEY is required but not set. "
                "Please set the environment variable and restart."
            )

        logger.info(f"Transcription service initialized with backend: {self.backend}")

    def is_model_loaded(self) -> bool:
        """Check if service is ready"""
        if self.backend == "mock":
            return True
        return bool(OPENAI_API_KEY)

    async def transcribe(
        self,
        audio_path: str,
        language: str = "en",
        task: Literal["transcribe", "translate"] = "transcribe",
    ) -> dict:
        """
        Transcribe audio file to text with timestamps.

        Args:
            audio_path: Path to audio file
            language: Language code (e.g., 'en', 'es')
            task: 'transcribe' or 'translate' (to English)

        Returns:
            dict with: text, segments, language, duration
        """
        if self.backend == "mock":
            return self._mock_transcription()
        return await self._transcribe_openai_api(audio_path, language)

    async def _transcribe_openai_api(self, audio_path: str, language: str) -> dict:
        """Transcribe using OpenAI Whisper API"""
        client = _get_openai_client()

        with open(audio_path, "rb") as audio_file:
            response = client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                language=language,
                response_format="verbose_json",
                timestamp_granularities=["segment", "word"],
            )

        segments = []
        if hasattr(response, "segments") and response.segments:
            for seg in response.segments:
                if isinstance(seg, dict):
                    segments.append({
                        "start": seg.get("start", 0.0),
                        "end": seg.get("end", 0.0),
                        "text": seg.get("text", "").strip(),
                        "confidence": None,
                    })
                else:
                    segments.append({
                        "start": getattr(seg, "start", 0.0),
                        "end": getattr(seg, "end", 0.0),
                        "text": getattr(seg, "text", "").strip(),
                        "confidence": None,
                    })

        logger.info(
            f"Transcription complete: {len(segments)} segments, "
            f"{len(response.text)} chars"
        )

        return {
            "text": response.text,
            "segments": segments,
            "language": getattr(response, "language", language),
            "duration": getattr(response, "duration", 0.0),
        }

    def _mock_transcription(self) -> dict:
        """Mock transcription for dev/testing (WHISPER_BACKEND=mock only)"""
        logger.warning("Using mock transcription (dev mode)")
        return {
            "text": (
                "Patient presents with persistent cough for three days. "
                "Started as dry cough, now productive with clear sputum. "
                "Low grade fever of 99.5 degrees. No shortness of breath. "
                "Physical exam shows bilateral rhonchi. "
                "Assessment is acute bronchitis, likely viral. "
                "Plan is supportive care, rest, fluids, and follow up if worsening."
            ),
            "segments": [
                {"start": 0.0, "end": 5.0, "text": "Patient presents with persistent cough for three days.", "confidence": 0.95},
                {"start": 5.0, "end": 10.0, "text": "Started as dry cough, now productive with clear sputum.", "confidence": 0.93},
                {"start": 10.0, "end": 15.0, "text": "Low grade fever of 99.5 degrees. No shortness of breath.", "confidence": 0.94},
                {"start": 15.0, "end": 20.0, "text": "Physical exam shows bilateral rhonchi.", "confidence": 0.92},
                {"start": 20.0, "end": 25.0, "text": "Assessment is acute bronchitis, likely viral.", "confidence": 0.96},
                {"start": 25.0, "end": 30.0, "text": "Plan is supportive care, rest, fluids, and follow up if worsening.", "confidence": 0.91},
            ],
            "language": "en",
            "duration": 30.0,
        }
