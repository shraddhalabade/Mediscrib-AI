/**
 * MediScribe AI - Pairing Service Tests
 *
 * Tests the OTP-based pairing flow between web and mobile clients.
 * Run: npm test
 */

import { createServer } from 'http';
import { Server } from 'socket.io';
import { io as Client } from 'socket.io-client';
import { PairingService } from '../services/pairing.js';

describe('Pairing Service', () => {
  let httpServer;
  let io;
  let pairingService;
  let webClient;
  let mobileClient;
  const PORT = 4001; // Use different port for tests

  beforeAll((done) => {
    // Create HTTP server
    httpServer = createServer();

    // Create Socket.io server
    io = new Server(httpServer, {
      cors: { origin: '*' },
    });

    // Initialize pairing service
    pairingService = new PairingService();

    // Set up socket event handlers (same as main server)
    io.on('connection', (socket) => {
      // CREATE_ROOM
      socket.on('create_room', (data, callback) => {
        try {
          const { doctorId } = data || {};
          const session = pairingService.createRoom(socket.id, doctorId);
          socket.join(session.roomId);

          callback({
            success: true,
            otp: session.otp,
            roomId: session.roomId,
            expiresAt: session.expiresAt,
          });
        } catch (error) {
          callback({ success: false, error: error.message });
        }
      });

      // JOIN_ROOM
      socket.on('join_room', (data, callback) => {
        try {
          const { otp, deviceInfo } = data;

          if (!otp || otp.length !== 6) {
            return callback({ success: false, error: 'Invalid OTP format' });
          }

          const session = pairingService.joinRoom(otp, socket.id, deviceInfo);

          if (!session) {
            return callback({ success: false, error: 'Invalid or expired OTP' });
          }

          socket.join(session.roomId);

          // Notify web client
          socket.to(session.roomId).emit('device_connected', {
            mobileSocketId: socket.id,
            deviceInfo: deviceInfo || {},
            connectedAt: new Date().toISOString(),
          });

          callback({
            success: true,
            roomId: session.roomId,
            message: 'Connected to dashboard',
          });
        } catch (error) {
          callback({ success: false, error: error.message });
        }
      });

      // DISCONNECT
      socket.on('disconnect', () => {
        const session = pairingService.getSessionBySocket(socket.id);
        if (session) {
          socket.to(session.roomId).emit('device_disconnected', {
            socketId: socket.id,
            disconnectedAt: new Date().toISOString(),
          });

          if (session.webSocketId === socket.id) {
            pairingService.removeSession(session.roomId);
          }
        }
      });
    });

    // Start server
    httpServer.listen(PORT, done);
  });

  afterAll((done) => {
    // Cleanup
    pairingService.destroy();
    io.close();
    httpServer.close(done);
  });

  beforeEach((done) => {
    // Create fresh clients for each test
    const socketUrl = `http://localhost:${PORT}`;
    const options = {
      transports: ['websocket'],
      forceNew: true,
    };

    webClient = Client(socketUrl, options);
    mobileClient = Client(socketUrl, options);

    // Wait for both clients to connect
    let connected = 0;
    const checkDone = () => {
      connected++;
      if (connected === 2) done();
    };

    webClient.on('connect', checkDone);
    mobileClient.on('connect', checkDone);
  });

  afterEach(() => {
    // Disconnect clients after each test
    if (webClient?.connected) webClient.disconnect();
    if (mobileClient?.connected) mobileClient.disconnect();
  });

  // Helper to emit with promise
  const emitWithAck = (socket, event, data) => {
    return new Promise((resolve) => {
      socket.emit(event, data, resolve);
    });
  };

  describe('Room Creation', () => {
    test('web client can create a room and receive a 6-digit OTP', async () => {
      const response = await emitWithAck(webClient, 'create_room', {
        doctorId: 'doctor-123',
      });

      expect(response.success).toBe(true);
      expect(response.otp).toBeDefined();
      expect(response.otp).toHaveLength(6);
      expect(response.otp).toMatch(/^\d{6}$/);
      expect(response.roomId).toBeDefined();
      expect(response.expiresAt).toBeDefined();
    });

    test('OTP should be numeric only', async () => {
      const response = await emitWithAck(webClient, 'create_room', {});

      expect(response.success).toBe(true);
      expect(response.otp).toMatch(/^[0-9]+$/);
    });

    test('each room should have a unique OTP', async () => {
      const response1 = await emitWithAck(webClient, 'create_room', {});
      const response2 = await emitWithAck(mobileClient, 'create_room', {});

      expect(response1.otp).not.toBe(response2.otp);
      expect(response1.roomId).not.toBe(response2.roomId);
    });
  });

  describe('Successful Pairing', () => {
    test('mobile client can join room with correct OTP', async () => {
      // Web client creates room
      const createResponse = await emitWithAck(webClient, 'create_room', {
        doctorId: 'doctor-123',
      });

      expect(createResponse.success).toBe(true);
      const { otp, roomId } = createResponse;

      // Mobile client joins with correct OTP
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp,
        deviceInfo: { platform: 'ios', model: 'iPhone 14' },
      });

      expect(joinResponse.success).toBe(true);
      expect(joinResponse.roomId).toBe(roomId);
      expect(joinResponse.message).toBe('Connected to dashboard');
    });

    test('web client receives device_connected event when mobile joins', async () => {
      // Create room
      const createResponse = await emitWithAck(webClient, 'create_room', {});
      const { otp } = createResponse;

      // Set up listener for device_connected
      const deviceConnectedPromise = new Promise((resolve) => {
        webClient.on('device_connected', resolve);
      });

      // Mobile joins
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp,
        deviceInfo: { platform: 'android', model: 'Pixel 8' },
      });

      expect(joinResponse.success).toBe(true);

      // Verify web client received the event
      const deviceConnectedData = await deviceConnectedPromise;

      expect(deviceConnectedData.mobileSocketId).toBe(mobileClient.id);
      expect(deviceConnectedData.deviceInfo.platform).toBe('android');
      expect(deviceConnectedData.deviceInfo.model).toBe('Pixel 8');
      expect(deviceConnectedData.connectedAt).toBeDefined();
    });

    test('OTP can only be used once', async () => {
      // Create room
      const createResponse = await emitWithAck(webClient, 'create_room', {});
      const { otp } = createResponse;

      // First join should succeed
      const firstJoin = await emitWithAck(mobileClient, 'join_room', { otp });
      expect(firstJoin.success).toBe(true);

      // Create a third client for second attempt
      const thirdClient = Client(`http://localhost:${PORT}`, {
        transports: ['websocket'],
        forceNew: true,
      });

      await new Promise((resolve) => thirdClient.on('connect', resolve));

      // Second join with same OTP should fail
      const secondJoin = await emitWithAck(thirdClient, 'join_room', { otp });
      expect(secondJoin.success).toBe(false);
      expect(secondJoin.error).toBe('Invalid or expired OTP');

      thirdClient.disconnect();
    });
  });

  describe('Failed Pairing', () => {
    test('mobile client fails to join with incorrect OTP', async () => {
      // Web client creates room
      const createResponse = await emitWithAck(webClient, 'create_room', {});
      expect(createResponse.success).toBe(true);

      // Mobile client tries to join with wrong OTP
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: '000000', // Wrong OTP
        deviceInfo: { platform: 'ios' },
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid or expired OTP');
    });

    test('fails with OTP that does not exist', async () => {
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: '999999',
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid or expired OTP');
    });

    test('fails with invalid OTP format - too short', async () => {
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: '123',
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid OTP format');
    });

    test('fails with invalid OTP format - too long', async () => {
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: '12345678',
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid OTP format');
    });

    test('fails with empty OTP', async () => {
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: '',
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid OTP format');
    });

    test('fails with null OTP', async () => {
      const joinResponse = await emitWithAck(mobileClient, 'join_room', {
        otp: null,
      });

      expect(joinResponse.success).toBe(false);
      expect(joinResponse.error).toBe('Invalid OTP format');
    });
  });

  describe('Disconnect Handling', () => {
    test('web client receives device_disconnected when mobile disconnects', async () => {
      // Create and join room
      const createResponse = await emitWithAck(webClient, 'create_room', {});
      await emitWithAck(mobileClient, 'join_room', { otp: createResponse.otp });

      // Set up listener
      const disconnectPromise = new Promise((resolve) => {
        webClient.on('device_disconnected', resolve);
      });

      // Mobile disconnects
      mobileClient.disconnect();

      // Verify event received
      const disconnectData = await disconnectPromise;
      expect(disconnectData.socketId).toBeDefined();
      expect(disconnectData.disconnectedAt).toBeDefined();
    });
  });
});

describe('PairingService Unit Tests', () => {
  let service;

  beforeEach(() => {
    service = new PairingService();
  });

  afterEach(() => {
    service.destroy();
  });

  test('generateOTP returns 6-digit string', () => {
    const otp = service.generateOTP();
    expect(otp).toHaveLength(6);
    expect(otp).toMatch(/^\d{6}$/);
  });

  test('createRoom stores session correctly', () => {
    const session = service.createRoom('socket-123', 'doctor-456');

    expect(session.roomId).toBeDefined();
    expect(session.otp).toHaveLength(6);
    expect(session.webSocketId).toBe('socket-123');
    expect(session.doctorId).toBe('doctor-456');
    expect(session.status).toBe('pending');
    expect(session.mobileSocketId).toBeNull();
  });

  test('joinRoom updates session status to paired', () => {
    const created = service.createRoom('web-socket', 'doctor-1');
    const joined = service.joinRoom(created.otp, 'mobile-socket', { platform: 'ios' });

    expect(joined.status).toBe('paired');
    expect(joined.mobileSocketId).toBe('mobile-socket');
    expect(joined.deviceInfo.platform).toBe('ios');
    expect(joined.pairedAt).toBeDefined();
  });

  test('joinRoom returns null for invalid OTP', () => {
    service.createRoom('web-socket', 'doctor-1');
    const result = service.joinRoom('000000', 'mobile-socket');

    expect(result).toBeNull();
  });

  test('getSessionBySocket returns correct session', () => {
    const created = service.createRoom('web-socket', 'doctor-1');
    const session = service.getSessionBySocket('web-socket');

    expect(session.roomId).toBe(created.roomId);
  });

  test('removeSession cleans up all indexes', () => {
    const created = service.createRoom('web-socket', 'doctor-1');
    service.removeSession(created.roomId);

    expect(service.getSession(created.roomId)).toBeUndefined();
    expect(service.getSessionBySocket('web-socket')).toBeNull();
  });

  test('getActiveSessionCount returns correct count', () => {
    expect(service.getActiveSessionCount()).toBe(0);

    service.createRoom('socket-1');
    expect(service.getActiveSessionCount()).toBe(1);

    service.createRoom('socket-2');
    expect(service.getActiveSessionCount()).toBe(2);
  });
});
