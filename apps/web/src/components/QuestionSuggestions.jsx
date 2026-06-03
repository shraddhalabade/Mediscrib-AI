import { useState, useEffect, useCallback } from 'react';

// Route through API server to avoid browser CORS issues and hide AI engine
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

/**
 * QuestionSuggestions Component
 *
 * Displays AI-suggested follow-up questions based on detected symptoms.
 * Fetches from the API server (which proxies to AI engine) to avoid CORS issues.
 */
export function QuestionSuggestions({ transcript, onQuestionSelect }) {
  const [suggestions, setSuggestions] = useState([]);
  const [symptoms, setSymptoms] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [askedQuestions, setAskedQuestions] = useState([]);
  const [aiOffline, setAiOffline] = useState(false);

  const fetchSuggestions = useCallback(async () => {
    if (!transcript || transcript.length < 20) return;

    setIsLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/v1/suggest-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          already_asked: askedQuestions.join(','),
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error ${response.status}`);
      }

      const data = await response.json();
      setSuggestions(data.suggestions || []);
      setSymptoms(data.symptoms_detected || []);
      setAiOffline(false);
    } catch (err) {
      console.error('Suggestion error:', err);
      setAiOffline(true);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  }, [transcript, askedQuestions]);

  // Debounced fetch on transcript change
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSuggestions();
    }, 1200);
    return () => clearTimeout(timer);
  }, [transcript, fetchSuggestions]);

  const handleSelect = (question) => {
    setAskedQuestions((prev) => [...prev, question.question]);
    setSuggestions((prev) => prev.filter((q) => q.question !== question.question));
    onQuestionSelect?.(question.question);
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return '#dc2626';
      case 'medium': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  const getCategoryIcon = (category) => {
    switch (category) {
      case 'symptom': return '🩺';
      case 'history': return '📋';
      case 'safety': return '⚠️';
      default: return '❓';
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h3 style={styles.title}>Suggested Questions</h3>
        <div style={styles.headerRight}>
          {isLoading && <span style={styles.loading}>Updating...</span>}
          {aiOffline && <span style={styles.offlineBadge}>AI Offline</span>}
        </div>
      </div>

      {/* Detected Symptoms */}
      {symptoms.length > 0 && (
        <div style={styles.symptomsBar}>
          <span style={styles.symptomsLabel}>Detected:</span>
          {symptoms.map((symptom, index) => (
            <span key={index} style={styles.symptomTag}>{symptom}</span>
          ))}
        </div>
      )}

      {/* Suggestions List */}
      <div style={styles.suggestionsList}>
        {suggestions.length > 0 ? (
          suggestions.map((suggestion, index) => (
            <button
              key={index}
              style={styles.suggestionItem}
              onClick={() => handleSelect(suggestion)}
            >
              <span style={styles.categoryIcon}>{getCategoryIcon(suggestion.category)}</span>
              <span style={styles.questionText}>{suggestion.question}</span>
              <span style={{
                ...styles.priorityDot,
                backgroundColor: getPriorityColor(suggestion.priority),
              }} />
            </button>
          ))
        ) : (
          <p style={styles.emptyMessage}>
            {aiOffline
              ? 'AI suggestion service is offline'
              : transcript
                ? 'No additional questions suggested'
                : 'Questions will appear as the conversation progresses'}
          </p>
        )}
      </div>

      {/* Asked Questions */}
      {askedQuestions.length > 0 && (
        <div style={styles.askedSection}>
          <h4 style={styles.askedTitle}>Covered ({askedQuestions.length})</h4>
          <div style={styles.askedList}>
            {askedQuestions.slice(-3).map((q, index) => (
              <span key={index} style={styles.askedItem}>
                ✓ {q.length > 40 ? q.substring(0, 40) + '...' : q}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    overflow: 'hidden',
  },
  header: {
    padding: '14px 18px',
    borderBottom: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    margin: 0,
    fontSize: '13px',
    fontWeight: '600',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  loading: {
    fontSize: '12px',
    color: '#6b7280',
    fontStyle: 'italic',
  },
  offlineBadge: {
    fontSize: '11px',
    backgroundColor: '#fef2f2',
    color: '#dc2626',
    border: '1px solid #fecaca',
    padding: '2px 8px',
    borderRadius: '12px',
    fontWeight: '600',
  },
  symptomsBar: {
    padding: '10px 18px',
    backgroundColor: '#fef3c7',
    borderBottom: '1px solid #fcd34d',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  },
  symptomsLabel: {
    fontSize: '12px',
    color: '#92400e',
    fontWeight: '500',
  },
  symptomTag: {
    fontSize: '12px',
    backgroundColor: '#fbbf24',
    color: '#78350f',
    padding: '2px 8px',
    borderRadius: '12px',
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  suggestionsList: {
    padding: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  suggestionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 14px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    cursor: 'pointer',
    textAlign: 'left',
    width: '100%',
  },
  categoryIcon: {
    fontSize: '16px',
    flexShrink: 0,
  },
  questionText: {
    flex: 1,
    fontSize: '14px',
    color: '#1f2937',
    lineHeight: 1.4,
  },
  priorityDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  emptyMessage: {
    color: '#9ca3af',
    fontSize: '13px',
    textAlign: 'center',
    padding: '20px',
    margin: 0,
  },
  askedSection: {
    padding: '12px 18px',
    borderTop: '1px solid #e5e7eb',
    backgroundColor: '#f9fafb',
  },
  askedTitle: {
    margin: '0 0 8px 0',
    fontSize: '11px',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  askedList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  askedItem: {
    fontSize: '12px',
    color: '#059669',
  },
};

export default QuestionSuggestions;
