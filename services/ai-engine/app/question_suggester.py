"""
MediScribe AI Engine - Question Suggester

Suggests relevant follow-up questions based on the clinical transcript using OpenAI.
Requires OPENAI_API_KEY to be set; raises RuntimeError on startup if missing.
"""

import os
import json
import logging

from openai import OpenAI

logger = logging.getLogger(__name__)

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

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


# LLM prompt for generating contextual questions
QUESTION_GENERATION_PROMPT = """You are a medical assistant helping a doctor during a patient consultation.
Based on the current transcript of the conversation, suggest 3-5 relevant follow-up questions the doctor should ask.

Consider:
1. What symptoms have been mentioned but not fully explored
2. Important differential diagnosis questions
3. Red flag symptoms that should be ruled out
4. Medication and allergy history if not covered

Current transcript:
{transcript}

Detected symptoms: {symptoms}

Return a JSON array of question objects:
[
  {{"question": "The question text", "priority": "high|medium|low", "category": "symptom|history|safety"}}
]

Only return the JSON array, no other text."""

# Symptom keyword mapping for detection
SYMPTOM_KEYWORDS = {
    "cough": ["cough", "coughing"],
    "fever": ["fever", "temperature", "febrile", "chills"],
    "headache": ["headache", "head pain", "migraine"],
    "chest pain": ["chest pain", "chest discomfort", "chest tightness"],
    "abdominal pain": ["stomach pain", "abdominal pain", "belly pain", "stomach ache"],
    "shortness of breath": ["shortness of breath", "difficulty breathing", "can't breathe", "breathless", "dyspnea"],
    "fatigue": ["tired", "fatigue", "exhausted", "no energy", "weakness"],
    "sore throat": ["sore throat", "throat pain", "painful swallowing"],
    "nausea": ["nausea", "nauseous", "queasy", "sick to stomach", "vomiting"],
    "dizziness": ["dizzy", "dizziness", "lightheaded", "vertigo", "room spinning"],
}


class QuestionSuggester:
    """
    Suggests relevant clinical questions based on symptoms and transcript.
    Always uses OpenAI — raises RuntimeError if API key not set.
    """

    def __init__(self):
        if not OPENAI_API_KEY:
            raise RuntimeError(
                "OPENAI_API_KEY is required but not set. "
                "Please set the environment variable and restart."
            )
        logger.info("Question suggester initialized (using OpenAI)")

    def detect_symptoms(self, text: str) -> list[str]:
        """Detect symptoms mentioned in the text."""
        text_lower = text.lower()
        detected = []

        for symptom, keywords in SYMPTOM_KEYWORDS.items():
            for keyword in keywords:
                if keyword in text_lower:
                    if symptom not in detected:
                        detected.append(symptom)
                    break

        return detected

    async def suggest_questions(
        self,
        transcript: str,
        already_asked: list[str] = None,
        max_questions: int = 5,
    ) -> list[dict]:
        """
        Suggest relevant follow-up questions using OpenAI.

        Args:
            transcript: Current conversation transcript
            already_asked: Questions already covered
            max_questions: Maximum questions to return

        Returns:
            List of question objects with question, priority, category
        """
        already_asked = already_asked or []
        detected_symptoms = self.detect_symptoms(transcript)

        return await self._suggest_with_llm(
            transcript, detected_symptoms, already_asked, max_questions
        )

    async def _suggest_with_llm(
        self,
        transcript: str,
        symptoms: list[str],
        already_asked: list[str],
        max_questions: int,
    ) -> list[dict]:
        """Generate questions using OpenAI."""
        client = _get_openai_client()

        prompt = QUESTION_GENERATION_PROMPT.format(
            transcript=transcript[:2000],
            symptoms=", ".join(symptoms) if symptoms else "None detected yet",
        )

        response = client.chat.completions.create(
            model="gpt-4-turbo-preview",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            max_tokens=500,
            timeout=20,
        )

        content = response.choices[0].message.content.strip()

        questions = json.loads(content)
        filtered = [
            q for q in questions
            if not any(asked.lower() in q["question"].lower() for asked in already_asked)
        ]
        return filtered[:max_questions]


# Singleton instance
_suggester: QuestionSuggester | None = None


def get_question_suggester() -> QuestionSuggester:
    global _suggester
    if _suggester is None:
        _suggester = QuestionSuggester()
    return _suggester
