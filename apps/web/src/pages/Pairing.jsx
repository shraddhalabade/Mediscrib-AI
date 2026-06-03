import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { PairingOTP } from '../components/PairingOTP';
import { EHRForm } from '../components/EHRForm';
import { ToastContainer, useToast } from '../components/Toast';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function App() {
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [pairedDevice, setPairedDevice] = useState(null);
  const [transcript, setTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const lastSegmentRef = useRef('');
  const { toasts, showToast, dismissToast } = useToast();

  // Initialize socket connection
  useEffect(() => {
    socketRef.current = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    const socket = socketRef.current;

    socket.on('connect', () => {
      console.log('Connected to server');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setIsConnected(false);
    });

    // Listen for transcription updates — deduplicate consecutive segments
    socket.on('transcription_update', (data) => {
      console.log('Transcription update:', data);
      if (!data.transcript) return;

      const newText = data.transcript.trim();
      // Skip if the new segment is the same as the last one
      if (newText && newText !== lastSegmentRef.current) {
        lastSegmentRef.current = newText;
        setTranscript((prev) => (prev ? prev + '\n' + newText : newText));
      }
    });

    // Listen for transcription errors
    socket.on('transcription_error', (data) => {
      console.error('Transcription error:', data);
      showToast(data.error || 'Transcription failed', 'error');
    });

    // Listen for recording status
    socket.on('recording_started', () => {
      console.log('Recording started');
      setIsRecording(true);
    });

    socket.on('recording_stopped', () => {
      console.log('Recording stopped');
      setIsRecording(false);
    });

    // Listen for device disconnect
    socket.on('device_disconnected', () => {
      console.log('Device disconnected');
      setPairedDevice(null);
      setIsRecording(false);
      showToast('Mobile device disconnected', 'error');
    });

    return () => {
      socket.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePaired = useCallback((data) => {
    console.log('Device paired:', data);
    setPairedDevice(data);
    setTranscript('');
    lastSegmentRef.current = '';
    showToast('Device connected successfully', 'success');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNewSession = useCallback(() => {
    setPairedDevice(null);
    setTranscript('');
    setIsRecording(false);
    lastSegmentRef.current = '';
  }, []);

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <h1 style={styles.logo}>MediScribe AI</h1>
        <p style={styles.tagline}>Ambient Clinical Intelligence</p>
        <div style={styles.connectionStatus}>
          <span style={{
            ...styles.statusDot,
            backgroundColor: isConnected ? '#22c55e' : '#ef4444'
          }} />
          <span>{isConnected ? 'Connected' : 'Connecting...'}</span>
        </div>
      </header>

      <main style={styles.main}>
        <div style={pairedDevice ? styles.gridThree : styles.gridOne}>
          {/* Left Column - Pairing */}
          <div style={styles.leftColumn}>
            {!pairedDevice ? (
              <PairingOTP
                doctorId="demo-doctor"
                socket={socketRef.current}
                isConnected={isConnected}
                onPaired={handlePaired}
              />
            ) : (
              <div style={styles.pairedStatus}>
                <div style={styles.connectedBadge}>
                  <span style={styles.connectedDot} />
                  <span>Device Connected</span>
                </div>
                {pairedDevice.deviceInfo?.model && (
                  <span style={styles.deviceBadge}>
                    {pairedDevice.deviceInfo.model}
                  </span>
                )}
                {isRecording && (
                  <div style={styles.recordingBadge}>
                    <span style={styles.recordingDot} />
                    <span>Recording</span>
                  </div>
                )}
                <button onClick={handleNewSession} style={styles.newSessionButton}>
                  New Session
                </button>
              </div>
            )}

            {/* Transcript Section */}
            {pairedDevice && (
              <div style={styles.transcriptSection}>
                <h3 style={styles.sectionTitle}>Live Transcript</h3>
                <div style={styles.transcriptBox}>
                  {transcript ? (
                    <p style={styles.transcriptText}>{transcript}</p>
                  ) : (
                    <p style={styles.placeholder}>
                      {isRecording
                        ? 'Listening for speech...'
                        : 'Start recording on mobile to begin transcription'}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Column - EHR Form (only when paired) */}
          {pairedDevice && (
            <div style={styles.rightColumn}>
              <EHRForm
                socket={socketRef.current}
                isConnected={isConnected}
                onSave={(msg) => showToast(msg, 'success')}
                onError={(msg) => showToast(msg, 'error')}
              />
            </div>
          )}
        </div>
      </main>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

const styles = {
  app: {
    minHeight: '100vh',
    backgroundColor: '#f3f4f6',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  header: {
    backgroundColor: '#1f2937',
    color: 'white',
    padding: '16px 24px',
    display: 'flex',
    alignItems: 'center',
    gap: '20px',
  },
  logo: {
    margin: 0,
    fontSize: '24px',
    fontWeight: '700',
  },
  tagline: {
    margin: 0,
    opacity: 0.7,
    fontSize: '14px',
    flex: 1,
  },
  connectionStatus: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    opacity: 0.8,
  },
  statusDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
  },
  main: {
    padding: '24px',
    maxWidth: '1400px',
    margin: '0 auto',
  },
  gridOne: {
    display: 'grid',
    gridTemplateColumns: '1fr',
    gap: '24px',
  },
  gridThree: {
    display: 'grid',
    gridTemplateColumns: '340px 1fr',
    gap: '24px',
  },
  leftColumn: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  rightColumn: {
    minWidth: 0,
  },
  pairedStatus: {
    backgroundColor: '#f0fdf4',
    border: '1px solid #bbf7d0',
    borderRadius: '12px',
    padding: '16px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },
  connectedBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#166534',
    fontWeight: '500',
  },
  connectedDot: {
    width: '10px',
    height: '10px',
    backgroundColor: '#22c55e',
    borderRadius: '50%',
  },
  deviceBadge: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    padding: '2px 10px',
    borderRadius: '12px',
    fontSize: '12px',
    fontWeight: '500',
  },
  recordingBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#dc2626',
    fontWeight: '500',
    marginLeft: 'auto',
  },
  recordingDot: {
    width: '10px',
    height: '10px',
    backgroundColor: '#dc2626',
    borderRadius: '50%',
  },
  newSessionButton: {
    marginLeft: 'auto',
    padding: '6px 14px',
    backgroundColor: 'transparent',
    border: '1px solid #d1d5db',
    color: '#6b7280',
    borderRadius: '6px',
    fontSize: '13px',
    cursor: 'pointer',
  },
  transcriptSection: {
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    overflow: 'hidden',
  },
  sectionTitle: {
    margin: 0,
    padding: '16px 20px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#374151',
    borderBottom: '1px solid #e5e7eb',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  transcriptBox: {
    padding: '20px',
    minHeight: '200px',
    maxHeight: '400px',
    overflowY: 'auto',
  },
  transcriptText: {
    margin: 0,
    fontSize: '15px',
    lineHeight: 1.7,
    color: '#1f2937',
    whiteSpace: 'pre-wrap',
  },
  placeholder: {
    color: '#9ca3af',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: '60px',
  },
};

export default App;
