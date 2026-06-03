import { useState, useEffect, useRef } from 'react';

const EMPTY_FORM = {
  chiefComplaint: '',
  historyOfPresentIllness: '',
  reviewOfSystems: null,
  physicalExamination: null,
  assessment: [],
  plan: [],
  medications: [],
  followUp: '',
  patientInstructions: [],
};

/**
 * EHRForm Component
 *
 * Displays structured EHR data with AI auto-fill from transcription.
 * Tracks user-edited fields so AI updates don't overwrite manual edits.
 * Save persists to localStorage; Sign locks the form.
 */
export function EHRForm({ socket, isConnected, onSave, onError }) {
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [isAiUpdating, setIsAiUpdating] = useState(false);
  const [isSigned, setIsSigned] = useState(false);
  const [showSignModal, setShowSignModal] = useState(false);
  const [aiFlashFields, setAiFlashFields] = useState(new Set());
  const userEditedFields = useRef(new Set());

  // Listen for update_form events
  useEffect(() => {
    if (!socket || !isConnected) return;

    const handleUpdateForm = (data) => {
      console.log('Form update received:', data);
      if (isSigned) return; // Don't update signed forms

      setIsAiUpdating(true);
      const newFlash = new Set();

      setFormData((prev) => {
        const next = { ...prev };
        for (const [key, value] of Object.entries(data.formData || {})) {
          // Don't overwrite fields the user has manually edited
          if (userEditedFields.current.has(key)) continue;
          if (value !== null && value !== undefined && value !== '') {
            next[key] = value;
            newFlash.add(key);
          }
        }
        return next;
      });

      setAiFlashFields(newFlash);
      setLastUpdate({
        timestamp: data.timestamp,
        processingTimeMs: data.processingTimeMs,
      });

      setTimeout(() => {
        setIsAiUpdating(false);
        setAiFlashFields(new Set());
      }, 1200);
    };

    socket.on('update_form', handleUpdateForm);
    return () => socket.off('update_form', handleUpdateForm);
  }, [socket, isConnected, isSigned]);

  // Handle manual field edits — mark as user-edited
  const handleChange = (field, value) => {
    if (isSigned) return;
    userEditedFields.current.add(field);
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleArrayChange = (field, index, value) => {
    if (isSigned) return;
    userEditedFields.current.add(field);
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].map((item, i) => (i === index ? value : item)),
    }));
  };

  const addArrayItem = (field, defaultValue = '') => {
    if (isSigned) return;
    setFormData((prev) => ({
      ...prev,
      [field]: [...(prev[field] || []), defaultValue],
    }));
  };

  const removeArrayItem = (field, index) => {
    if (isSigned) return;
    setFormData((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index),
    }));
  };

  // Save record to localStorage
  const handleSave = () => {
    try {
      const record = {
        ...formData,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem('mediscribe_ehr_record', JSON.stringify(record));
      onSave?.('Record saved successfully');
    } catch {
      onError?.('Failed to save record');
    }
  };

  // Clear form (reset to empty)
  const handleClear = () => {
    if (isSigned) return;
    setFormData(EMPTY_FORM);
    userEditedFields.current = new Set();
    setLastUpdate(null);
  };

  // Sign the form
  const handleSign = () => {
    setShowSignModal(true);
  };

  const confirmSign = () => {
    setIsSigned(true);
    setShowSignModal(false);
    handleSave(); // Auto-save on sign
    onSave?.('Record signed and completed');
  };

  // Compute input border style with AI flash
  const inputStyle = (field) => ({
    ...styles.input,
    borderColor: aiFlashFields.has(field) ? '#f59e0b' : '#d1d5db',
    transition: 'border-color 0.3s',
    backgroundColor: isSigned ? '#f9fafb' : 'white',
  });

  const textareaStyle = (field) => ({
    ...styles.textarea,
    borderColor: aiFlashFields.has(field) ? '#f59e0b' : '#d1d5db',
    transition: 'border-color 0.3s',
    backgroundColor: isSigned ? '#f9fafb' : 'white',
  });

  return (
    <div style={styles.container}>
      {/* Sign Modal */}
      {showSignModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>Sign & Complete Record</h3>
            <p style={styles.modalBody}>
              Once signed, the record will be locked and cannot be edited. Are you sure?
            </p>
            <div style={styles.modalActions}>
              <button onClick={() => setShowSignModal(false)} style={styles.cancelButton}>
                Cancel
              </button>
              <button onClick={confirmSign} style={styles.confirmButton}>
                Sign & Complete
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={styles.header}>
        <h2 style={styles.title}>Electronic Health Record</h2>
        <div style={styles.headerRight}>
          {isAiUpdating && (
            <span style={styles.aiBadge}>AI Auto-filling...</span>
          )}
          {isSigned && (
            <span style={styles.signedBadge}>✓ Signed</span>
          )}
          {lastUpdate && !isAiUpdating && (
            <span style={styles.lastUpdate}>
              Updated {new Date(lastUpdate.timestamp).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      <form style={styles.form}>
        {/* Chief Complaint */}
        <div style={styles.section}>
          <label style={styles.label}>Chief Complaint</label>
          <input
            type="text"
            value={formData.chiefComplaint || ''}
            onChange={(e) => handleChange('chiefComplaint', e.target.value)}
            placeholder="Patient's main reason for visit..."
            style={inputStyle('chiefComplaint')}
            readOnly={isSigned}
          />
        </div>

        {/* History of Present Illness */}
        <div style={styles.section}>
          <label style={styles.label}>History of Present Illness (HPI)</label>
          <textarea
            value={formData.historyOfPresentIllness || ''}
            onChange={(e) => handleChange('historyOfPresentIllness', e.target.value)}
            placeholder="Detailed narrative of current illness..."
            style={textareaStyle('historyOfPresentIllness')}
            rows={4}
            readOnly={isSigned}
          />
        </div>

        {/* Review of Systems */}
        <div style={styles.section}>
          <label style={styles.label}>Review of Systems</label>
          <div style={{
            ...styles.rosGrid,
            borderColor: aiFlashFields.has('reviewOfSystems') ? '#f59e0b' : 'transparent',
            borderWidth: '2px',
            borderStyle: 'solid',
            transition: 'border-color 0.3s',
          }}>
            {formData.reviewOfSystems && Object.entries(formData.reviewOfSystems).map(([system, findings]) => (
              <div key={system} style={styles.rosItem}>
                <strong style={styles.rosSystem}>{system}:</strong>
                <span style={styles.rosFindings}>
                  {Array.isArray(findings) ? findings.join(', ') : findings}
                </span>
              </div>
            ))}
            {!formData.reviewOfSystems && (
              <span style={styles.placeholder}>No systems reviewed yet</span>
            )}
          </div>
        </div>

        {/* Physical Examination */}
        <div style={styles.section}>
          <label style={styles.label}>Physical Examination</label>
          <div style={styles.examBox}>
            {formData.physicalExamination ? (
              <>
                {formData.physicalExamination.vitals && (
                  <p style={styles.examLine}><strong>Vitals:</strong> {formData.physicalExamination.vitals}</p>
                )}
                {formData.physicalExamination.general && (
                  <p style={styles.examLine}><strong>General:</strong> {formData.physicalExamination.general}</p>
                )}
                {formData.physicalExamination.findings && (
                  <p style={styles.examLine}><strong>Findings:</strong> {
                    Array.isArray(formData.physicalExamination.findings)
                      ? formData.physicalExamination.findings.join(', ')
                      : formData.physicalExamination.findings
                  }</p>
                )}
              </>
            ) : (
              <span style={styles.placeholder}>No examination findings yet</span>
            )}
          </div>
        </div>

        {/* Assessment */}
        <div style={styles.section}>
          <label style={styles.label}>Assessment / Diagnosis</label>
          <div style={styles.listContainer}>
            {(formData.assessment || []).map((item, index) => (
              <div key={index} style={styles.listItem}>
                <span style={styles.listNumber}>{index + 1}.</span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => handleArrayChange('assessment', index, e.target.value)}
                  style={styles.listInput}
                  readOnly={isSigned}
                />
                {!isSigned && (
                  <button type="button" onClick={() => removeArrayItem('assessment', index)} style={styles.removeButton}>×</button>
                )}
              </div>
            ))}
            {!isSigned && (
              <button type="button" onClick={() => addArrayItem('assessment')} style={styles.addButton}>+ Add Diagnosis</button>
            )}
          </div>
        </div>

        {/* Plan */}
        <div style={styles.section}>
          <label style={styles.label}>Plan</label>
          <div style={styles.listContainer}>
            {(formData.plan || []).map((item, index) => (
              <div key={index} style={styles.listItem}>
                <span style={styles.listNumber}>{index + 1}.</span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => handleArrayChange('plan', index, e.target.value)}
                  style={styles.listInput}
                  readOnly={isSigned}
                />
                {!isSigned && (
                  <button type="button" onClick={() => removeArrayItem('plan', index)} style={styles.removeButton}>×</button>
                )}
              </div>
            ))}
            {!isSigned && (
              <button type="button" onClick={() => addArrayItem('plan')} style={styles.addButton}>+ Add Plan Item</button>
            )}
          </div>
        </div>

        {/* Medications */}
        <div style={styles.section}>
          <label style={styles.label}>Medications</label>
          <div style={styles.medsContainer}>
            {(formData.medications || []).map((med, index) => (
              <div key={index} style={styles.medItem}>
                <span style={styles.medName}>{med.name}</span>
                {med.dosage && <span style={styles.medDetail}>{med.dosage}</span>}
                {med.frequency && <span style={styles.medDetail}>{med.frequency}</span>}
                {!isSigned && (
                  <button type="button" onClick={() => removeArrayItem('medications', index)} style={styles.removeButton}>×</button>
                )}
              </div>
            ))}
            {(!formData.medications || formData.medications.length === 0) && (
              <span style={styles.placeholder}>No medications prescribed</span>
            )}
          </div>
        </div>

        {/* Follow-up */}
        <div style={styles.section}>
          <label style={styles.label}>Follow-up Instructions</label>
          <input
            type="text"
            value={formData.followUp || ''}
            onChange={(e) => handleChange('followUp', e.target.value)}
            placeholder="Follow-up timeline and instructions..."
            style={inputStyle('followUp')}
            readOnly={isSigned}
          />
        </div>

        {/* Patient Instructions */}
        <div style={styles.section}>
          <label style={styles.label}>Patient Instructions</label>
          <div style={styles.listContainer}>
            {(formData.patientInstructions || []).map((item, index) => (
              <div key={index} style={styles.listItem}>
                <span style={styles.listNumber}>•</span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => handleArrayChange('patientInstructions', index, e.target.value)}
                  style={styles.listInput}
                  readOnly={isSigned}
                />
                {!isSigned && (
                  <button type="button" onClick={() => removeArrayItem('patientInstructions', index)} style={styles.removeButton}>×</button>
                )}
              </div>
            ))}
            {!isSigned && (
              <button type="button" onClick={() => addArrayItem('patientInstructions')} style={styles.addButton}>+ Add Instruction</button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div style={styles.actions}>
          {!isSigned && (
            <button type="button" onClick={handleClear} style={styles.clearButton}>
              Clear Form
            </button>
          )}
          <button type="button" onClick={handleSave} style={styles.saveButton}>
            Save Record
          </button>
          {!isSigned && (
            <button type="button" onClick={handleSign} style={styles.signButton}>
              Sign & Complete
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

const styles = {
  container: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    overflow: 'hidden',
    position: 'relative',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    backgroundColor: 'white',
    borderRadius: '12px',
    padding: '28px',
    maxWidth: '420px',
    width: '90%',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  modalTitle: {
    margin: '0 0 12px 0',
    fontSize: '18px',
    fontWeight: '600',
    color: '#1f2937',
  },
  modalBody: {
    margin: '0 0 20px 0',
    fontSize: '14px',
    color: '#6b7280',
    lineHeight: 1.6,
  },
  modalActions: {
    display: 'flex',
    gap: '12px',
    justifyContent: 'flex-end',
  },
  cancelButton: {
    padding: '10px 20px',
    backgroundColor: 'transparent',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    color: '#6b7280',
    fontSize: '14px',
    cursor: 'pointer',
  },
  confirmButton: {
    padding: '10px 20px',
    backgroundColor: '#2563eb',
    border: 'none',
    borderRadius: '6px',
    color: 'white',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  header: {
    padding: '16px 20px',
    borderBottom: '1px solid #e5e7eb',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    margin: 0,
    fontSize: '18px',
    fontWeight: '600',
    color: '#1f2937',
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  aiBadge: {
    fontSize: '11px',
    backgroundColor: '#fef3c7',
    color: '#92400e',
    padding: '3px 10px',
    borderRadius: '12px',
    fontWeight: '600',
  },
  signedBadge: {
    fontSize: '11px',
    backgroundColor: '#dcfce7',
    color: '#166534',
    padding: '3px 10px',
    borderRadius: '12px',
    fontWeight: '600',
  },
  lastUpdate: {
    fontSize: '12px',
    color: '#9ca3af',
  },
  form: {
    padding: '20px',
  },
  section: {
    marginBottom: '20px',
  },
  label: {
    display: 'block',
    fontSize: '12px',
    fontWeight: '600',
    color: '#374151',
    marginBottom: '6px',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    outline: 'none',
    boxSizing: 'border-box',
  },
  textarea: {
    width: '100%',
    padding: '10px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  },
  rosGrid: {
    backgroundColor: '#f9fafb',
    padding: '12px',
    borderRadius: '6px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  rosItem: {
    fontSize: '14px',
  },
  rosSystem: {
    textTransform: 'capitalize',
    marginRight: '8px',
  },
  rosFindings: {
    color: '#4b5563',
  },
  examBox: {
    backgroundColor: '#f9fafb',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '14px',
  },
  examLine: {
    margin: '4px 0',
  },
  placeholder: {
    color: '#9ca3af',
    fontStyle: 'italic',
    fontSize: '14px',
  },
  listContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  listItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  listNumber: {
    color: '#6b7280',
    fontSize: '14px',
    width: '20px',
    flexShrink: 0,
  },
  listInput: {
    flex: 1,
    padding: '8px 10px',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    outline: 'none',
  },
  removeButton: {
    width: '24px',
    height: '24px',
    border: 'none',
    backgroundColor: '#fee2e2',
    color: '#dc2626',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  addButton: {
    alignSelf: 'flex-start',
    padding: '6px 12px',
    backgroundColor: 'transparent',
    border: '1px dashed #d1d5db',
    borderRadius: '6px',
    color: '#6b7280',
    cursor: 'pointer',
    fontSize: '13px',
  },
  medsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  medItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    backgroundColor: '#f0fdf4',
    padding: '8px 12px',
    borderRadius: '6px',
  },
  medName: {
    fontWeight: '500',
    color: '#166534',
    flex: 1,
  },
  medDetail: {
    color: '#4b5563',
    fontSize: '13px',
  },
  actions: {
    display: 'flex',
    gap: '10px',
    marginTop: '24px',
    paddingTop: '20px',
    borderTop: '1px solid #e5e7eb',
  },
  clearButton: {
    padding: '10px 16px',
    backgroundColor: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
    color: '#6b7280',
    fontSize: '14px',
    cursor: 'pointer',
  },
  saveButton: {
    flex: 1,
    padding: '10px',
    backgroundColor: '#f3f4f6',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    color: '#374151',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  signButton: {
    flex: 1,
    padding: '10px',
    backgroundColor: '#2563eb',
    border: 'none',
    borderRadius: '8px',
    color: 'white',
    fontSize: '14px',
    fontWeight: '500',
    cursor: 'pointer',
  },
};

export default EHRForm;
