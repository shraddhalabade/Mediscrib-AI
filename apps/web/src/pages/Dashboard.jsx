import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedConsultation, setSelectedConsultation] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const authData = localStorage.getItem('auth_user');
    if (!authData) {
      navigate('/login');
      return;
    }
    const parsedUser = JSON.parse(authData);
    setUser(parsedUser);
    fetchConsultations(parsedUser.id);
  }, [navigate]);

  const fetchConsultations = async (doctorId) => {
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
    try {
      const res = await fetch(`${API_URL}/api/v1/consultations?doctorId=${doctorId}`);
      const data = await res.json();
      if (data.success) {
        setConsultations(data.consultations);
      }
    } catch (err) {
      console.error('Failed to fetch consultations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('auth_user');
    navigate('/login');
  };

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit'
    });
  };

  if (isLoading || !user) {
    return <div style={{...styles.container, justifyContent: 'center', alignItems: 'center'}}><div style={styles.loader}>Loading Records...</div></div>;
  }

  return (
    <div style={styles.container}>
      {/* Top Navigation */}
      <nav style={styles.navbar}>
        <div style={styles.navBrand}>
          <h1 style={styles.logo}>MediScribe AI</h1>
        </div>
        <div style={styles.navProfile}>
          <span style={styles.greeting}>Welcome, {user.full_name}</span>
          <button onClick={logout} style={styles.logoutBtn}>Sign Out</button>
        </div>
      </nav>

      <main style={styles.main}>
        <div style={styles.headerRow}>
          <h2 style={styles.pageTitle}>Patient Consultations</h2>
          <div style={styles.statsCard}>
            <span style={styles.statsValue}>{consultations.length}</span>
            <span style={styles.statsLabel}>Total Records</span>
          </div>
        </div>

        {/* Modal for detailed view */}
        {selectedConsultation && (
          <div style={styles.modalOverlay} onClick={() => setSelectedConsultation(null)}>
            <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>{selectedConsultation.title || 'Consultation Details'}</h3>
                <button onClick={() => setSelectedConsultation(null)} style={styles.closeBtn}>✕</button>
              </div>
              <div style={styles.modalBody}>
                <div style={styles.detailRow}>
                  <strong>Patient:</strong> {selectedConsultation.patient_name || 'Walk-in Patient'}
                </div>
                <div style={styles.detailRow}>
                  <strong>Date:</strong> {formatDate(selectedConsultation.started_at)}
                </div>
                <hr style={styles.divider} />
                <h4 style={styles.sectionTitle}>Chief Complaint</h4>
                <p style={styles.textBlock}>{selectedConsultation.structured_ehr_json?.chief_complaint || 'N/A'}</p>
                
                <h4 style={styles.sectionTitle}>Assessment</h4>
                <ul style={styles.list}>
                  {(selectedConsultation.structured_ehr_json?.assessment || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>

                <h4 style={styles.sectionTitle}>Plan</h4>
                <ul style={styles.list}>
                  {(selectedConsultation.structured_ehr_json?.plan || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>

                <h4 style={styles.sectionTitle}>Raw Transcript Snippet</h4>
                <div style={styles.transcriptBox}>
                  {selectedConsultation.raw_transcript 
                    ? selectedConsultation.raw_transcript.substring(0, 300) + '...'
                    : 'Transcript pending...'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Database List */}
        <div style={styles.card}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.trHead}>
                <th style={styles.th}>Date & Time</th>
                <th style={styles.th}>Patient Name</th>
                <th style={styles.th}>Reason for Visit</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {consultations.map(c => (
                <tr key={c.id} style={styles.trBody}>
                  <td style={styles.td}>{formatDate(c.started_at)}</td>
                  <td style={styles.td}>
                    <div style={styles.patientName}>{c.patient_name || 'Unknown Patient'}</div>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.snippet}>
                      {c.title || c.structured_ehr_json?.chief_complaint || 'General Checkup'}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span style={{
                      ...styles.statusBadge,
                      backgroundColor: c.status === 'completed' ? '#dcfce7' : '#fef9c3',
                      color: c.status === 'completed' ? '#166534' : '#854d0e'
                    }}>
                      {c.status.toUpperCase()}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <button 
                      onClick={() => setSelectedConsultation(c)}
                      style={styles.viewBtn}
                    >
                      View Record
                    </button>
                  </td>
                </tr>
              ))}
              {consultations.length === 0 && (
                <tr>
                  <td colSpan="5" style={styles.emptyState}>No consultations recorded yet. Start a session to see data here!</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#f3f4f6',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  loader: {
    fontSize: '18px',
    color: '#6b7280',
    fontWeight: '500'
  },
  navbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 32px',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  logo: {
    margin: 0,
    fontSize: '22px',
    fontWeight: '800',
    background: 'linear-gradient(90deg, #4f46e5, #ec4899)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
  },
  navProfile: {
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
  },
  greeting: {
    fontSize: '14px',
    color: '#4b5563',
    fontWeight: '500',
  },
  logoutBtn: {
    padding: '8px 16px',
    backgroundColor: '#fef2f2',
    color: '#ef4444',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  main: {
    maxWidth: '1200px',
    margin: '0 auto',
    padding: '32px 20px',
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: '24px',
  },
  pageTitle: {
    margin: 0,
    fontSize: '28px',
    fontWeight: '700',
    color: '#111827',
  },
  statsCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  },
  statsValue: {
    fontSize: '32px',
    fontWeight: '800',
    color: '#4f46e5',
    lineHeight: 1,
  },
  statsLabel: {
    fontSize: '13px',
    color: '#6b7280',
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginTop: '4px',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)',
    overflow: 'hidden',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  trHead: {
    backgroundColor: '#f9fafb',
    borderBottom: '1px solid #e5e7eb',
  },
  th: {
    padding: '16px 24px',
    textAlign: 'left',
    fontSize: '12px',
    fontWeight: '600',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  trBody: {
    borderBottom: '1px solid #f3f4f6',
    transition: 'background-color 0.2s',
  },
  td: {
    padding: '20px 24px',
    verticalAlign: 'middle',
  },
  patientName: {
    fontSize: '15px',
    fontWeight: '600',
    color: '#111827',
  },
  snippet: {
    fontSize: '14px',
    color: '#4b5563',
    display: '-webkit-box',
    WebkitLineClamp: 1,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  statusBadge: {
    padding: '4px 10px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: '600',
    letterSpacing: '0.5px',
  },
  viewBtn: {
    padding: '8px 16px',
    backgroundColor: '#f3f4f6',
    color: '#4f46e5',
    border: '1px solid #e5e7eb',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  emptyState: {
    padding: '48px',
    textAlign: 'center',
    color: '#6b7280',
    fontSize: '15px',
  },
  modalOverlay: {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    padding: '20px',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    width: '100%',
    maxWidth: '600px',
    maxHeight: '90vh',
    overflowY: 'auto',
    boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '20px 24px',
    borderBottom: '1px solid #e5e7eb',
    position: 'sticky',
    top: 0,
    backgroundColor: 'white',
    zIndex: 10,
  },
  modalTitle: {
    margin: 0,
    fontSize: '18px',
    fontWeight: '700',
    color: '#111827',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    color: '#6b7280',
    cursor: 'pointer',
    padding: '4px',
  },
  modalBody: {
    padding: '24px',
  },
  detailRow: {
    fontSize: '15px',
    color: '#374151',
    marginBottom: '8px',
  },
  divider: {
    border: 0,
    borderTop: '1px solid #e5e7eb',
    margin: '20px 0',
  },
  sectionTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#9ca3af',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginTop: '20px',
    marginBottom: '8px',
  },
  textBlock: {
    fontSize: '15px',
    color: '#1f2937',
    lineHeight: 1.6,
    margin: 0,
  },
  list: {
    margin: '4px 0 0 0',
    paddingLeft: '20px',
    color: '#1f2937',
    fontSize: '15px',
    lineHeight: 1.6,
  },
  transcriptBox: {
    backgroundColor: '#f3f4f6',
    padding: '16px',
    borderRadius: '8px',
    fontSize: '14px',
    color: '#4b5563',
    fontFamily: 'monospace',
    whiteSpace: 'pre-wrap',
  }
};
