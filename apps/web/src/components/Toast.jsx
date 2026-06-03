import { useState, useEffect, useCallback } from 'react';

/**
 * Toast notification system.
 *
 * Usage:
 *   const { toasts, showToast } = useToast();
 *   <ToastContainer toasts={toasts} />
 *   showToast('Saved!', 'success');
 *   showToast('Something went wrong', 'error');
 */

export function useToast() {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, showToast, dismissToast };
}

export function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div style={styles.container}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{
            ...styles.toast,
            ...(toast.type === 'success' ? styles.success : {}),
            ...(toast.type === 'error' ? styles.error : {}),
            ...(toast.type === 'info' ? styles.info : {}),
          }}
          onClick={() => onDismiss?.(toast.id)}
        >
          <span style={styles.icon}>
            {toast.type === 'success' ? '✓' : toast.type === 'error' ? '✕' : 'ℹ'}
          </span>
          <span style={styles.message}>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

const styles = {
  container: {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    zIndex: 9999,
    maxWidth: '360px',
  },
  toast: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 16px',
    borderRadius: '8px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    cursor: 'pointer',
    animation: 'fadeInUp 0.2s ease',
    fontSize: '14px',
    fontWeight: '500',
    backgroundColor: '#1f2937',
    color: '#f9fafb',
  },
  success: {
    backgroundColor: '#052e16',
    color: '#bbf7d0',
    border: '1px solid #166534',
  },
  error: {
    backgroundColor: '#450a0a',
    color: '#fecaca',
    border: '1px solid #991b1b',
  },
  info: {
    backgroundColor: '#0c1a2e',
    color: '#bfdbfe',
    border: '1px solid #1e40af',
  },
  icon: {
    fontWeight: '700',
    fontSize: '16px',
    flexShrink: 0,
  },
  message: {
    flex: 1,
    lineHeight: 1.4,
  },
};
