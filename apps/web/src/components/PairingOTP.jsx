import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';

/**
 * PairingOTP Component
 *
 * Displays 6-digit OTP for mobile app pairing.
 * Includes clipboard copy, auto-refresh on expiry, device badge, and pulsing dot.
 */
export function PairingOTP({ doctorId, onPaired, socket, isConnected }) {
  // emit/on wrappers over the shared socket passed from App
  const emit = useCallback((event, data) => {
    return new Promise((resolve, reject) => {
      if (!socket?.connected) {
        reject(new Error('Socket not connected'));
        return;
      }
      socket.emit(event, data, (response) => {
        if (response.success) {
          resolve(response);
        } else {
          reject(new Error(response.error || 'Unknown error'));
        }
      });
    });
  }, [socket]);

  const on = useCallback((event, handler) => {
    socket?.on(event, handler);
    return () => socket?.off(event, handler);
  }, [socket]);

  const [otp, setOtp] = useState(null);
  const [roomId, setRoomId] = useState(null);
  const [expiresAt, setExpiresAt] = useState(null);
  const [isPaired, setIsPaired] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [copied, setCopied] = useState(false);

  // Create pairing room
  const createRoom = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setIsPaired(false);
    setDeviceInfo(null);
    setCopied(false);

    try {
      const response = await emit('create_room', { doctorId });
      setOtp(response.otp);
      setRoomId(response.roomId);
      setExpiresAt(response.expiresAt);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [emit, doctorId]);

  // Create room when socket connects
  useEffect(() => {
    if (isConnected && !otp && !isLoading) {
      createRoom();
    }
  }, [isConnected, otp, isLoading, createRoom]);

  // Listen for device connected event
  useEffect(() => {
    if (!isConnected) return;

    const unsubscribe = on('device_connected', (data) => {
      console.log('Device connected:', data);
      setIsPaired(true);
      setDeviceInfo(data.deviceInfo);
      onPaired?.(data);
    });

    return unsubscribe;
  }, [isConnected, on, onPaired]);

  // Listen for device disconnected event
  useEffect(() => {
    if (!isConnected) return;

    const unsubscribe = on('device_disconnected', () => {
      setIsPaired(false);
      setDeviceInfo(null);
    });

    return unsubscribe;
  }, [isConnected, on]);

  // Countdown timer — auto-refresh when it hits 0
  useEffect(() => {
    if (!expiresAt) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setTimeLeft(remaining);

      if (remaining === 0 && !isPaired) {
        // Auto-refresh OTP
        createRoom();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, isPaired, createRoom]);

  // Copy OTP to clipboard
  const handleCopy = useCallback(async () => {
    if (!otp) return;
    try {
      await navigator.clipboard.writeText(otp);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API not available — silent fail
    }
  }, [otp]);

  // Format time as MM:SS
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const renderOTPDigits = () => {
    if (!otp) return null;
    return otp.split('').map((digit, index) => (
      <span key={index} style={styles.otpDigit}>
        {digit}
      </span>
    ));
  };

  const deviceLabel = deviceInfo?.model || deviceInfo?.brand || deviceInfo?.platform || 'Mobile Device';

  return (
    <div style={styles.container}>
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.3); }
        }
      `}</style>

      <h2 style={styles.title}>Pair Mobile Device</h2>

      {/* Connection Status */}
      <div style={styles.statusBar}>
        <span style={{
          ...styles.statusDot,
          backgroundColor: isConnected ? '#22c55e' : '#ef4444',
        }} />
        <span style={styles.statusText}>
          {isConnected ? 'Server Connected' : 'Connecting...'}
        </span>
      </div>

      {/* Error Display */}
      {error && (
        <div style={styles.errorBox}>
          {error}
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div style={styles.loadingBox}>Generating code...</div>
      )}

      {/* Paired State */}
      {isPaired && (
        <div style={styles.pairedContainer}>
          <div style={styles.connectedIndicator}>
            <span style={{
              ...styles.connectedDot,
              animation: 'pulse 1.5s ease-in-out infinite',
            }} />
            <span style={styles.connectedText}>Connected</span>
          </div>
          {deviceInfo && (
            <span style={styles.deviceBadge}>
              {deviceLabel}
            </span>
          )}
          <p style={styles.readyText}>Ready to receive audio</p>
        </div>
      )}

      {/* OTP Display (when not paired) */}
      {otp && !isPaired && !isLoading && (
        <div style={styles.otpContainer}>
          <p style={styles.instructions}>
            Enter this code in your mobile app:
          </p>
          <div style={styles.otpBox}>
            {renderOTPDigits()}
          </div>

          {/* Copy button */}
          <button onClick={handleCopy} style={styles.copyButton}>
            {copied ? '✓ Copied!' : 'Copy Code'}
          </button>

          <p style={styles.timer}>
            Refreshes in: {formatTime(timeLeft)}
          </p>
          <button onClick={createRoom} style={styles.refreshButton}>
            Generate New Code
          </button>

          <div style={{ marginTop: '32px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
            <Link to="/login" style={{ textDecoration: 'none', color: '#4f46e5', fontSize: '15px', fontWeight: '500' }}>
              Admin Dashboard →
            </Link>
          </div>
        </div>
      )}

      {/* No OTP and not loading - show retry */}
      {!otp && !isLoading && !isPaired && isConnected && (
        <button onClick={createRoom} style={styles.retryButton}>
          Generate Pairing Code
        </button>
      )}
    </div>
  );
}

const styles = {
  container: {
    padding: '24px',
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  title: {
    fontSize: '20px',
    fontWeight: '600',
    marginBottom: '16px',
    marginTop: 0,
    textAlign: 'center',
    color: '#1f2937',
  },
  statusBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    marginBottom: '16px',
  },
  statusDot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    display: 'inline-block',
  },
  statusText: {
    fontSize: '14px',
    color: '#6b7280',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#dc2626',
    padding: '12px',
    borderRadius: '8px',
    marginBottom: '16px',
    textAlign: 'center',
    fontSize: '14px',
  },
  loadingBox: {
    backgroundColor: '#f3f4f6',
    padding: '32px',
    borderRadius: '12px',
    textAlign: 'center',
    color: '#6b7280',
    fontSize: '14px',
  },
  pairedContainer: {
    backgroundColor: '#f0fdf4',
    border: '2px solid #22c55e',
    borderRadius: '12px',
    padding: '28px',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
  },
  connectedIndicator: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px',
  },
  connectedDot: {
    width: '16px',
    height: '16px',
    backgroundColor: '#22c55e',
    borderRadius: '50%',
    boxShadow: '0 0 12px #22c55e',
    display: 'inline-block',
  },
  connectedText: {
    fontSize: '22px',
    fontWeight: '700',
    color: '#16a34a',
  },
  deviceBadge: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    padding: '4px 14px',
    borderRadius: '20px',
    fontSize: '13px',
    fontWeight: '500',
  },
  readyText: {
    color: '#15803d',
    fontSize: '15px',
    fontWeight: '500',
    margin: 0,
  },
  otpContainer: {
    textAlign: 'center',
  },
  instructions: {
    color: '#6b7280',
    marginBottom: '16px',
    fontSize: '14px',
  },
  otpBox: {
    display: 'flex',
    justifyContent: 'center',
    gap: '8px',
    marginBottom: '16px',
  },
  otpDigit: {
    width: '52px',
    height: '64px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '32px',
    fontWeight: '700',
    fontFamily: 'monospace',
    backgroundColor: '#f3f4f6',
    borderRadius: '10px',
    color: '#1f2937',
    border: '2px solid #e5e7eb',
  },
  copyButton: {
    display: 'block',
    margin: '0 auto 12px',
    padding: '8px 20px',
    backgroundColor: '#3b82f6',
    border: 'none',
    color: 'white',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
  },
  timer: {
    color: '#9ca3af',
    fontSize: '13px',
    marginBottom: '12px',
  },
  refreshButton: {
    backgroundColor: 'transparent',
    border: '1px solid #d1d5db',
    color: '#6b7280',
    padding: '8px 16px',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '13px',
  },
  retryButton: {
    backgroundColor: '#3b82f6',
    border: 'none',
    color: 'white',
    padding: '12px 24px',
    borderRadius: '8px',
    cursor: 'pointer',
    fontSize: '16px',
    width: '100%',
  },
};

export default PairingOTP;
