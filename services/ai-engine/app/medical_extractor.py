"""
MediScribe AI Engine - Medical Entity Extractor

Extracts structured EHR data from clinical transcripts using OpenAI GPT-4.
Requires OPENAI_API_KEY to be set; raises RuntimeError on startup if missing.
"""

import os
import json
import logging
from typing import Optional

from openai import OpenAI

logger = logging.getLogger(__name__)

# Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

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


# System prompt for medical extraction
MEDICAL_EXTRACTION_PROMPT = """You are an expert medical scribe AI assistant. Your task is to extract structured clinical information from doctor-patient conversation transcripts.

Analyze the transcript and extract the following fields. Only include information that is explicitly stated or clearly implied. Use null for fields with no relevant information.

Required output format (JSON):
{
  "chief_complaint": "Brief statement of why the patient is seeking care (1-2 sentences)",
  "history_of_present_illness": "Detailed narrative of the current illness including onset, duration, severity, and associated symptoms",
  "review_of_systems": {
    "constitutional": ["symptoms like fever, fatigue, weight changes"],
    "respiratory": ["cough, shortness of breath, etc."],
    "cardiovascular": ["chest pain, palpitations, etc."],
    "gastrointestinal": ["nausea, vomiting, abdominal pain, etc."],
    "other": ["any other system findings"]
  },
  "physical_examination": {
    "general": "General appearance",
    "vitals": "Blood pressure, heart rate, temperature, etc.",
    "findings": ["List of examination findings"]
  },
  "assessment": [
    "Primary diagnosis or differential diagnosis",
    "Secondary diagnoses if applicable"
  ],
  "plan": [
    "Treatment plan item 1",
    "Treatment plan item 2",
    "Follow-up instructions"
  ],
  "medications": [
    {
      "name": "Medication name",
      "dosage": "Dose amount",
      "frequency": "How often",
      "duration": "For how long",
      "instructions": "Special instructions"
    }
  ],
  "follow_up": "Follow-up instructions and timeline",
  "patient_instructions": ["Instructions given to patient"]
}

Guidelines:
1. Be concise but complete
2. Use medical terminology appropriately
3. Preserve the clinical meaning accurately
4. Do not invent or assume information not present in the transcript
5. For medications, include all prescribing details mentioned
6. Structure the assessment as a list of diagnoses with the primary diagnosis first

Return ONLY valid JSON, no additional text or markdown."""


class MedicalExtractor:
    """
    Extracts structured medical data from clinical transcripts using OpenAI GPT-4.

    Raises RuntimeError on init if OPENAI_API_KEY is not set.
    """

    def __init__(self):
        if not OPENAI_API_KEY:
            raise RuntimeError(
                "OPENAI_API_KEY is required but not set. "
                "Please set the environment variable and restart."
            )
        logger.info(f"Medical extractor initialized with model: {OPENAI_MODEL}")

    def is_initialized(self) -> bool:
        """Check if extractor is ready"""
        return bool(OPENAI_API_KEY)

    async def extract(self, transcript: str) -> dict:
        """
        Extract structured medical data from transcript.

        Args:
            transcript: Clinical conversation transcript

        Returns:
            dict with structured EHR fields

        Raises:
            Exception: If extraction fails (no silent fallback)
        """
        if not transcript or len(transcript.strip()) < 20:
            logger.warning("Transcript too short for extraction")
            return self._empty_result()

        return await self._extract_openai(transcript)

    async def _extract_openai(self, transcript: str) -> dict:
        """Extract using OpenAI GPT-4"""
        client = _get_openai_client()

        logger.info(f"Calling OpenAI {OPENAI_MODEL} for extraction...")

        response = client.chat.completions.create(
            model=OPENAI_MODEL,
            messages=[
                {"role": "system", "content": MEDICAL_EXTRACTION_PROMPT},
                {"role": "user", "content": f"Extract medical information from this clinical transcript:\n\n{transcript}"}
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=2000,
            timeout=30,
        )

        content = response.choices[0].message.content
        result = json.loads(content)

        logger.info("OpenAI extraction complete")
        return self._normalize_result(result)

    def _normalize_result(self, result: dict) -> dict:
        """Normalize and validate extraction result"""
        normalized = {
            "chief_complaint": result.get("chief_complaint"),
            "history_of_present_illness": result.get("history_of_present_illness"),
            "review_of_systems": result.get("review_of_systems"),
            "physical_examination": result.get("physical_examination"),
            "assessment": result.get("assessment", []),
            "plan": result.get("plan", []),
            "medications": result.get("medications", []),
            "follow_up": result.get("follow_up"),
            "patient_instructions": result.get("patient_instructions", []),
        }

        # Ensure lists are lists
        for key in ["assessment", "plan", "medications", "patient_instructions"]:
            if normalized[key] is None:
                normalized[key] = []
            elif not isinstance(normalized[key], list):
                normalized[key] = [normalized[key]]

        return normalized

    def _empty_result(self) -> dict:
        """Return empty result"""
        return {
            "chief_complaint": None,
            "history_of_present_illness": None,
            "review_of_systems": None,
            "physical_examination": None,
            "assessment": [],
            "plan": [],
            "medications": [],
            "follow_up": None,
            "patient_instructions": [],
        }
