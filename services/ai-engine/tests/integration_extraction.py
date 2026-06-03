"""
MediScribe AI Engine - Medical Extraction Test

Tests that the AI engine correctly extracts structured EHR data
from a sample doctor-patient conversation.

Run: python -m pytest tests/test_extraction.py -v
Or:  python tests/test_extraction.py
"""

import asyncio
import httpx
import sys

# Sample doctor-patient conversation
SAMPLE_CONVERSATION = """
Doctor: Good morning, Mrs. Johnson. What brings you in today?

Patient: Hi Doctor. I've been having this terrible headache for the past three days. It started suddenly on Monday morning and hasn't gone away.

Doctor: I'm sorry to hear that. Can you describe the headache for me? Where exactly is the pain located?

Patient: It's mostly on the right side of my head, behind my eye. It's a throbbing pain that gets worse when I move around or when I'm in bright light.

Doctor: On a scale of one to ten, how would you rate the pain?

Patient: I'd say it's about a seven or eight. It's really affecting my ability to work.

Doctor: Have you experienced any other symptoms along with the headache? Nausea, vomiting, visual changes?

Patient: Yes, I've been feeling nauseous, especially in the morning. I haven't vomited, but I've come close. And bright lights really bother me.

Doctor: Do you have any history of migraines or severe headaches?

Patient: My mother used to get migraines, but I've never had one this bad before. I get occasional tension headaches, but this feels very different.

Doctor: Have you taken anything for the pain?

Patient: I've been taking ibuprofen 400mg every six hours, but it only helps a little bit.

Doctor: Let me examine you. Your blood pressure is 128 over 82, heart rate is 76, and temperature is normal at 98.6. I'm going to check your neurological responses now. Follow my finger with your eyes... good. Now squeeze my hands... excellent. Everything looks normal neurologically.

Patient: That's a relief.

Doctor: Based on your symptoms - the unilateral throbbing headache, photophobia, nausea, and family history - this appears to be a classic migraine headache. The good news is there are no concerning neurological findings.

Patient: What can we do about it?

Doctor: I'm going to prescribe Sumatriptan 50mg. Take one tablet at the onset of a migraine. If the headache doesn't improve after two hours, you can take a second tablet. Don't take more than 200mg in 24 hours. I'm also prescribing Ondansetron 4mg for the nausea - take it as needed.

Patient: Are there any side effects I should watch for?

Doctor: Sumatriptan can cause tingling sensations, dizziness, or chest tightness. If you experience severe chest pain, stop taking it and seek immediate medical attention. For prevention, try to identify your triggers - stress, certain foods, lack of sleep. Keep a headache diary.

Patient: Should I come back for a follow-up?

Doctor: Yes, please schedule a follow-up in two weeks. If the migraines become more frequent or severe, or if this medication isn't helping, we may need to discuss preventive therapy. Also, come back immediately if you develop fever, stiff neck, or the worst headache of your life.

Patient: Thank you, Doctor.

Doctor: You're welcome. Rest in a dark, quiet room when you feel a migraine coming on. Stay hydrated and try to maintain regular sleep patterns. Take care, Mrs. Johnson.
"""

AI_ENGINE_URL = "http://localhost:8000"


async def test_medical_extraction():
    """Test that medical extraction returns required fields."""
    print("=" * 60)
    print("MediScribe AI Engine - Medical Extraction Test")
    print("=" * 60)
    print()

    print("Sample Conversation:")
    print("-" * 40)
    print(SAMPLE_CONVERSATION[:500] + "...")
    print("-" * 40)
    print()

    async with httpx.AsyncClient(timeout=60.0) as client:
        # Test the extract-medical endpoint
        print("1. Sending text to /api/v1/extract-medical...")

        try:
            response = await client.post(
                f"{AI_ENGINE_URL}/api/v1/extract-medical",
                data={"text": SAMPLE_CONVERSATION},
            )

            print(f"   Status: {response.status_code}")

            if response.status_code != 200:
                print(f"   Error: {response.text}")
                return False

            result = response.json()
            print("   Response received successfully")
            print()

            # Print extracted data
            print("2. Extracted Data:")
            print("-" * 40)

            print(f"\n   Chief Complaint:")
            print(f"   {result.get('chief_complaint', 'N/A')}")

            print(f"\n   History of Present Illness:")
            hpi = result.get('history_of_present_illness', 'N/A')
            print(f"   {hpi[:200] + '...' if hpi and len(hpi) > 200 else hpi}")

            print(f"\n   Assessment/Diagnosis:")
            assessment = result.get('assessment', [])
            for i, dx in enumerate(assessment, 1):
                print(f"   {i}. {dx}")

            print(f"\n   Plan:")
            plan = result.get('plan', [])
            for i, item in enumerate(plan, 1):
                print(f"   {i}. {item}")

            print(f"\n   Medications:")
            medications = result.get('medications', [])
            for med in medications:
                if isinstance(med, dict):
                    name = med.get('name', 'Unknown')
                    dosage = med.get('dosage', '')
                    freq = med.get('frequency', '')
                    print(f"   - {name} {dosage} {freq}".strip())
                else:
                    print(f"   - {med}")

            print(f"\n   Follow-up:")
            print(f"   {result.get('follow_up', 'N/A')}")

            print()
            print("-" * 40)

            # Assertions
            print("\n3. Running Assertions:")
            errors = []

            # Check chief_complaint
            chief_complaint = result.get('chief_complaint')
            if chief_complaint and len(str(chief_complaint).strip()) > 0:
                print("   ✓ chief_complaint: Present and not empty")
            else:
                errors.append("chief_complaint is missing or empty")
                print("   ✗ chief_complaint: Missing or empty")

            # Check assessment (diagnosis)
            assessment = result.get('assessment', [])
            if assessment and len(assessment) > 0:
                print(f"   ✓ assessment (diagnosis): Present with {len(assessment)} item(s)")
            else:
                errors.append("assessment (diagnosis) is missing or empty")
                print("   ✗ assessment (diagnosis): Missing or empty")

            # Check medications
            medications = result.get('medications', [])
            if medications and len(medications) > 0:
                print(f"   ✓ medications: Present with {len(medications)} item(s)")
            else:
                errors.append("medications is missing or empty")
                print("   ✗ medications: Missing or empty")

            # Additional checks
            plan = result.get('plan', [])
            if plan and len(plan) > 0:
                print(f"   ✓ plan: Present with {len(plan)} item(s)")
            else:
                print("   ⚠ plan: Missing or empty (optional)")

            follow_up = result.get('follow_up')
            if follow_up and len(str(follow_up).strip()) > 0:
                print("   ✓ follow_up: Present")
            else:
                print("   ⚠ follow_up: Missing (optional)")

            print()
            print("=" * 60)

            if errors:
                print("TEST FAILED")
                print("Errors:")
                for error in errors:
                    print(f"  - {error}")
                return False
            else:
                print("TEST PASSED")
                print("All required fields (chief_complaint, assessment, medications) are present and not empty.")
                return True

        except httpx.ConnectError:
            print("   ✗ Connection failed - is the AI engine running on port 8000?")
            print()
            print("Start the AI engine with:")
            print("  cd services/ai-engine")
            print("  uvicorn app.main:app --reload --port 8000")
            return False

        except Exception as e:
            print(f"   ✗ Error: {str(e)}")
            return False


def main():
    """Run the test."""
    success = asyncio.run(test_medical_extraction())
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
