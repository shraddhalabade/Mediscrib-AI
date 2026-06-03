import os
import pytest
from unittest.mock import patch, MagicMock

from app.transcription import TranscriptionService

@pytest.fixture
def transcription_service():
    # Force mock backend for basic tests
    with patch("app.transcription.WHISPER_BACKEND", "mock"):
        return TranscriptionService()

def test_transcribe_mock(transcription_service):
    """Test the mock transcription functionality."""
    result = transcription_service._mock_transcription()
    
    assert "text" in result
    assert "segments" in result
    assert len(result["segments"]) > 0
    
    # Check that segments have the required structure
    first_seg = result["segments"][0]
    assert "start" in first_seg
    assert "end" in first_seg
    assert "text" in first_seg

@pytest.mark.asyncio
@patch("app.transcription._get_openai_client")
async def test_transcribe_openai_api_dict_parsing(mock_get_client):
    """Test that the OpenAI API parser handles dictionary segments properly."""
    
    # Mock the OpenAI client and response
    mock_client = MagicMock()
    mock_response = MagicMock()
    mock_response.text = "This is a test transcription."
    mock_response.language = "en"
    mock_response.duration = 5.0
    
    # Represent the older/dictionary-style segments returned by verbose_json
    mock_response.segments = [
        {
            "id": 0,
            "seek": 0,
            "start": 0.0,
            "end": 2.5,
            "text": "This is a test",
            "tokens": [1, 2, 3],
            "temperature": 0.0,
            "avg_logprob": -0.1,
            "compression_ratio": 1.0,
            "no_speech_prob": 0.05
        },
        {
            "id": 1,
            "seek": 0,
            "start": 2.5,
            "end": 5.0,
            "text": " transcription.",
            "tokens": [4, 5],
            "temperature": 0.0,
            "avg_logprob": -0.1,
            "compression_ratio": 1.0,
            "no_speech_prob": 0.05
        }
    ]
    
    mock_client.audio.transcriptions.create.return_value = mock_response
    mock_get_client.return_value = mock_client
    
    # Initialize service with openai-api backend
    with patch("app.transcription.WHISPER_BACKEND", "openai-api"), \
         patch("app.transcription.OPENAI_API_KEY", "test-key"):
        service = TranscriptionService()
    
    # Create a dummy file to pass to the transcriber
    test_audio_path = "test_dummy.m4a"
    with open(test_audio_path, "wb") as f:
        f.write(b"dummy_data")
        
    try:
        # We call the internal method directly to avoid the mock backend override
        result = await service._transcribe_openai_api(test_audio_path, "en")
        
        # Verify the structure was parsed correctly
        assert result["text"] == "This is a test transcription."
        assert len(result["segments"]) == 2
        
        # Verify dictionary extraction worked
        assert result["segments"][0]["start"] == 0.0
        assert result["segments"][0]["end"] == 2.5
        assert result["segments"][0]["text"] == "This is a test"
        
        assert result["segments"][1]["start"] == 2.5
        assert result["segments"][1]["end"] == 5.0
        assert result["segments"][1]["text"] == "transcription."
        
    finally:
        # Cleanup dummy file
        if os.path.exists(test_audio_path):
            os.remove(test_audio_path)

@pytest.mark.asyncio
@patch("app.transcription._get_openai_client")
async def test_transcribe_openai_api_object_parsing(mock_get_client):
    """Test that the OpenAI API parser handles object segments properly."""
    
    class MockSegment:
        def __init__(self, start, end, text):
            self.start = start
            self.end = end
            self.text = text
            
    mock_client = MagicMock()
    mock_response = MagicMock()
    mock_response.text = "This is a test transcription."
    mock_response.language = "en"
    mock_response.duration = 5.0
    mock_response.segments = [
        MockSegment(0.0, 2.5, "This is a test"),
        MockSegment(2.5, 5.0, " transcription.")
    ]
    
    mock_client.audio.transcriptions.create.return_value = mock_response
    mock_get_client.return_value = mock_client
    
    with patch("app.transcription.WHISPER_BACKEND", "openai-api"), \
         patch("app.transcription.OPENAI_API_KEY", "test-key"):
        service = TranscriptionService()
    
    test_audio_path = "test_dummy2.m4a"
    with open(test_audio_path, "wb") as f:
        f.write(b"dummy_data")
        
    try:
        result = await service._transcribe_openai_api(test_audio_path, "en")
        
        assert result["text"] == "This is a test transcription."
        assert len(result["segments"]) == 2
        
        assert result["segments"][0]["start"] == 0.0
        assert result["segments"][0]["end"] == 2.5
        assert result["segments"][0]["text"] == "This is a test"
    finally:
        if os.path.exists(test_audio_path):
            os.remove(test_audio_path)
