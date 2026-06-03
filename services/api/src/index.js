import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { PairingService } from './services/pairing.js';
import { AudioProcessor } from './services/audio-processor.js';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 4000;

// Configure allowed origins from env or use sensible defaults
const CORS_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
  : [
      'http://localhost:3000',   // Web dashboard (Vite dev)
      'http://localhost:8081',   // Expo web
      'http://localhost:19000',  // Expo Go
      'http://localhost:19006',  // Expo web (older)
    ];

// Socket.io setup with CORS
const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 10 * 1024 * 1024, // 10MB for audio chunks
});

// Initialize services
const pairingService = new PairingService();
const audioProcessor = new AudioProcessor(io);

app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'api' });
});

app.get('/api/v1/status', (req, res) => {
  res.json({
    message: 'MediScribe API is running',
    version: '1.0.0',
    activePairingSessions: pairingService.getActiveSessionCount(),
    activeAudioSessions: audioProcessor.getActiveSessions().length,
  });
});

// ========================================
// Question suggestions proxy endpoint
// (Proxies to AI engine, keeping AI engine off public internet)
// ========================================
app.post('/api/v1/suggest-questions', async (req, res) => {
  const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

  try {
    const FormData = (await import('form-data')).default;
    const formData = new FormData();
    formData.append('transcript', req.body.transcript || '');
    formData.append('already_asked', req.body.already_asked || '');

    const response = await fetch(`${AI_ENGINE_URL}/api/v1/suggest-questions`, {
      method: 'POST',
      body: formData,
      headers: formData.getHeaders(),
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    console.error('Suggest-questions proxy error:', err.message);
    res.status(503).json({ error: 'AI engine unavailable' });
  }
});

// ========================================
// Authentication Endpoint for Dashboard
// ========================================
app.post('/api/v1/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const { query } = await import('./services/db.js');
    const result = await query(
      'SELECT id, email, full_name, role FROM users WHERE email = $1 AND password_hash = $2', 
      [email, password]
    );
    if (result.rows.length > 0) {
      res.json({ success: true, user: result.rows[0] });
    } else {
      res.status(401).json({ success: false, error: 'Invalid email or password' });
    }
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// ========================================
// Fetch Consultations for Dashboard
// ========================================
app.get('/api/v1/consultations', async (req, res) => {
  const { doctorId } = req.query;
  if (!doctorId) {
    return res.status(400).json({ success: false, error: 'Missing doctorId' });
  }
  try {
    const { query } = await import('./services/db.js');
    const result = await query(
      `SELECT c.id, c.title, c.status, c.started_at, c.duration_seconds, c.structured_ehr_json, u.full_name as patient_name 
       FROM consultations c 
       LEFT JOIN users u ON c.patient_id = u.id 
       WHERE c.doctor_id = $1 
       ORDER BY c.started_at DESC`,
      [doctorId]
    );
    res.json({ success: true, consultations: result.rows });
  } catch (err) {
    console.error('Fetch consultations error:', err.message);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // ========================================
  // CREATE_ROOM - Web dashboard creates room
  // ========================================
  socket.on('create_room', (data, callback) => {
    try {
      const { doctorId } = data || {};

      // Generate 6-digit OTP and create room
      const session = pairingService.createRoom(socket.id, doctorId);

      // Join the socket to this room
      socket.join(session.roomId);

      console.log(`Room created: ${session.roomId}, OTP: ${session.otp}`);

      // Send success response
      callback({
        success: true,
        otp: session.otp,
        roomId: session.roomId,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      console.error('Create room error:', error.message);
      callback({ success: false, error: 'Failed to create room' });
    }
  });

  // ========================================
  // JOIN_ROOM - Mobile app joins with OTP
  // ========================================
  socket.on('join_room', (data, callback) => {
    try {
      const { otp, deviceInfo } = data;

      // Validate OTP format (must be exactly 6 numeric digits)
      if (!otp || !/^\d{6}$/.test(otp)) {
        return callback({ success: false, error: 'Invalid OTP format (must be 6 digits)' });
      }

      // Validate OTP and get room
      const session = pairingService.joinRoom(otp, socket.id, deviceInfo);

      if (!session) {
        return callback({ success: false, error: 'Invalid or expired OTP' });
      }

      // Join the socket to this room
      socket.join(session.roomId);

      console.log(`Mobile joined room: ${session.roomId}`);

      // Notify web dashboard that device connected
      socket.to(session.roomId).emit('device_connected', {
        mobileSocketId: socket.id,
        deviceInfo: deviceInfo || {},
        connectedAt: new Date().toISOString(),
      });

      // Send success to mobile
      callback({
        success: true,
        roomId: session.roomId,
        message: 'Connected to dashboard',
      });
    } catch (error) {
      console.error('Join room error:', error.message);
      callback({ success: false, error: 'Failed to join room' });
    }
  });

  // ========================================
  // DISCONNECT - Cleanup on disconnect
  // ========================================
  socket.on('disconnect', (reason) => {
    console.log(`Client disconnected: ${socket.id}, reason: ${reason}`);

    // Check if this socket was part of a pairing session
    const session = pairingService.getSessionBySocket(socket.id);

    if (session) {
      // Notify the other party
      socket.to(session.roomId).emit('device_disconnected', {
        socketId: socket.id,
        reason,
        disconnectedAt: new Date().toISOString(),
      });

      // If web dashboard disconnected, cleanup the session
      if (session.webSocketId === socket.id) {
        pairingService.removeSession(session.roomId);
      }
    }
  });

  // ========================================
  // AUDIO_STREAM - Receive audio chunks from mobile
  // ========================================
  socket.on('audio_stream', (data, callback) => {
    const session = pairingService.getSessionBySocket(socket.id);

    if (!session || session.status !== 'paired') {
      return callback?.({ success: false, error: 'Not in a paired session' });
    }

    try {
      // Add chunk to audio processor
      const chunkCount = audioProcessor.addChunk(session.roomId, {
        chunk: data.chunk,
        chunkIndex: data.chunkIndex,
        timestamp: data.timestamp,
        duration: data.duration,
        isSilent: data.isSilent,
      });

      // Also forward to web dashboard for visualization
      socket.to(session.roomId).emit('audio_chunk', {
        chunkIndex: data.chunkIndex,
        timestamp: data.timestamp,
        duration: data.duration,
        isSilent: data.isSilent,
      });

      callback?.({ success: true, chunkCount });
    } catch (error) {
      console.error('Audio stream error:', error.message);
      callback?.({ success: false, error: 'Failed to process audio chunk' });
    }
  });

  // ========================================
  // SILENCE_DETECTED - Trigger transcription
  // ========================================
  socket.on('silence_detected', async (data) => {
    const session = pairingService.getSessionBySocket(socket.id);

    if (session && session.status === 'paired') {
      await audioProcessor.onSilenceDetected(session.roomId);
    }
  });

  // ========================================
  // START_RECORDING - Initialize audio session
  // ========================================
  socket.on('start_recording', (data, callback) => {
    const session = pairingService.getSessionBySocket(socket.id);

    if (!session || session.status !== 'paired') {
      return callback?.({ success: false, error: 'Not in a paired session' });
    }

    try {
      audioProcessor.startSession(session.roomId, session.doctorId);

      // Notify room
      io.to(session.roomId).emit('recording_started', {
        roomId: session.roomId,
        startedAt: Date.now(),
      });

      callback?.({ success: true });
    } catch (error) {
      callback?.({ success: false, error: 'Failed to start recording' });
    }
  });

  // ========================================
  // STOP_RECORDING - Finalize audio session
  // ========================================
  socket.on('stop_recording', async (data, callback) => {
    const session = pairingService.getSessionBySocket(socket.id);

    if (!session) {
      return callback?.({ success: false, error: 'No active session' });
    }

    try {
      await audioProcessor.stopSession(session.roomId);

      // Notify room
      io.to(session.roomId).emit('recording_stopped', {
        roomId: session.roomId,
        stoppedAt: Date.now(),
      });

      callback?.({ success: true });
    } catch (error) {
      callback?.({ success: false, error: 'Failed to stop recording' });
    }
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`API server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
  console.log(`CORS allowed origins: ${CORS_ORIGINS.join(', ')}`);
});
