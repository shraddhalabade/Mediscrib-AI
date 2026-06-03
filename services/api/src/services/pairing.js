/**
 * MediScribe AI - Pairing Service
 *
 * Manages OTP-based pairing between mobile app and web dashboard.
 * Handles room creation, OTP validation, and session lifecycle.
 */

import { randomInt } from 'crypto';

// Session expiry time in milliseconds (5 minutes)
const SESSION_EXPIRY_MS = 5 * 60 * 1000;

// Cleanup interval (1 minute)
const CLEANUP_INTERVAL_MS = 60 * 1000;

export class PairingService {
  constructor() {
    // Map of roomId -> session data
    this.sessions = new Map();

    // Map of OTP -> roomId (for quick lookup)
    this.otpIndex = new Map();

    // Map of socketId -> roomId (for disconnect handling)
    this.socketIndex = new Map();

    // Start cleanup interval
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpiredSessions();
    }, CLEANUP_INTERVAL_MS);
  }

  /**
   * Generate a cryptographically secure 6-digit OTP
   */
  generateOTP() {
    return randomInt(100000, 1000000).toString();
  }

  /**
   * Generate a unique room ID
   */
  generateRoomId() {
    return `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Create a new pairing room
   */
  createRoom(webSocketId, doctorId = null) {
    // Generate unique OTP (ensure no collision)
    let otp;
    do {
      otp = this.generateOTP();
    } while (this.otpIndex.has(otp));

    const roomId = this.generateRoomId();
    const now = Date.now();

    const session = {
      roomId,
      otp,
      doctorId,
      webSocketId,
      mobileSocketId: null,
      status: 'pending', // pending, paired, expired, disconnected
      deviceInfo: null,
      createdAt: now,
      expiresAt: now + SESSION_EXPIRY_MS,
      pairedAt: null,
    };

    // Store session and indexes
    this.sessions.set(roomId, session);
    this.otpIndex.set(otp, roomId);
    this.socketIndex.set(webSocketId, roomId);

    return session;
  }

  /**
   * Join a room using OTP
   */
  joinRoom(otp, mobileSocketId, deviceInfo = {}) {
    // Look up room by OTP
    const roomId = this.otpIndex.get(otp);

    if (!roomId) {
      return null;
    }

    const session = this.sessions.get(roomId);

    if (!session) {
      return null;
    }

    // Check if expired
    if (Date.now() > session.expiresAt) {
      this.removeSession(roomId);
      return null;
    }

    // Check if already paired
    if (session.status === 'paired') {
      return null;
    }

    // Update session with mobile info
    session.mobileSocketId = mobileSocketId;
    session.deviceInfo = deviceInfo;
    session.status = 'paired';
    session.pairedAt = Date.now();

    // Update socket index
    this.socketIndex.set(mobileSocketId, roomId);

    // Remove OTP from index (one-time use)
    this.otpIndex.delete(otp);

    return session;
  }

  /**
   * Get session by room ID
   */
  getSession(roomId) {
    return this.sessions.get(roomId);
  }

  /**
   * Get session by socket ID
   */
  getSessionBySocket(socketId) {
    const roomId = this.socketIndex.get(socketId);
    return roomId ? this.sessions.get(roomId) : null;
  }

  /**
   * Remove a session
   */
  removeSession(roomId) {
    const session = this.sessions.get(roomId);

    if (session) {
      // Clean up indexes
      this.otpIndex.delete(session.otp);
      this.socketIndex.delete(session.webSocketId);

      if (session.mobileSocketId) {
        this.socketIndex.delete(session.mobileSocketId);
      }

      this.sessions.delete(roomId);
    }
  }

  /**
   * Update session status
   */
  updateSessionStatus(roomId, status) {
    const session = this.sessions.get(roomId);

    if (session) {
      session.status = status;
    }
  }

  /**
   * Cleanup expired sessions
   */
  cleanupExpiredSessions() {
    const now = Date.now();
    let cleaned = 0;

    for (const [roomId, session] of this.sessions) {
      if (session.status === 'pending' && now > session.expiresAt) {
        this.removeSession(roomId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`Cleaned up ${cleaned} expired pairing sessions`);
    }
  }

  /**
   * Get count of active sessions
   */
  getActiveSessionCount() {
    return this.sessions.size;
  }

  /**
   * Destroy service (cleanup)
   */
  destroy() {
    clearInterval(this.cleanupInterval);
    this.sessions.clear();
    this.otpIndex.clear();
    this.socketIndex.clear();
  }
}
