/**
 * MediScribe AI - Audio Pipeline Test
 *
 * Simulates the complete audio streaming flow:
 * 1. Web client creates room (gets OTP)
 * 2. Mobile client joins room
 * 3. Mobile streams audio chunks
 * 4. Node server processes and saves WAV
 * 5. Node server calls Python AI engine
 * 6. Transcription returned to both clients
 *
 * Run: node scripts/test_audio_pipeline.js
 *
 * Prerequisites:
 * - API server running on port 4000 (npm run dev)
 * - AI engine running on port 8000 (uvicorn app.main:app --reload)
 */

import { io } from 'socket.io-client';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const API_URL = process.env.API_URL || 'http://localhost:4000';
const TEMP_DIR = join(tmpdir(), 'mediscribe-audio');

// Test configuration
const NUM_CHUNKS = 3;
const CHUNK_INTERVAL_MS = 1000; // 1 second between chunks

// Generate fake audio data (WAV-like structure)
function generateFakeAudioChunk(index) {
  // Create a simple WAV header + random PCM data
  const sampleRate = 16000;
  const bitsPerSample = 16;
  const numChannels = 1;
  const duration = 1; // 1 second
  const numSamples = sampleRate * duration;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);

  const buffer = Buffer.alloc(44 + dataSize);

  // WAV header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Generate sine wave audio data
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const frequency = 440 + index * 100; // Different frequency per chunk
    const sample = Math.sin(2 * Math.PI * frequency * t) * 32767 * 0.5;
    buffer.writeInt16LE(Math.round(sample), 44 + i * 2);
  }

  return buffer.toString('base64');
}

// Helper to emit with acknowledgment
function emitWithAck(socket, event, data) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timeout')), 10000);
    socket.emit(event, data, (response) => {
      clearTimeout(timeout);
      if (response.success) {
        resolve(response);
      } else {
        reject(new Error(response.error || 'Unknown error'));
      }
    });
  });
}

// Sleep helper
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runTest() {
  console.log('='.repeat(60));
  console.log('MediScribe AI - Audio Pipeline Test');
  console.log('='.repeat(60));
  console.log();

  let webClient, mobileClient;
  let roomId, otp;
  let transcriptionReceived = false;
  let savedFilePath = null;

  try {
    // =============================================
    // Step 1: Connect Web Client and Create Room
    // =============================================
    console.log('1. Connecting web client...');
    webClient = io(API_URL, {
      transports: ['websocket'],
      forceNew: true,
    });

    await new Promise((resolve, reject) => {
      webClient.on('connect', resolve);
      webClient.on('connect_error', reject);
      setTimeout(() => reject(new Error('Web client connection timeout')), 5000);
    });
    console.log(`   ✓ Web client connected: ${webClient.id}`);

    console.log('\n2. Creating room...');
    const roomResponse = await emitWithAck(webClient, 'create_room', {
      doctorId: 'test-doctor-001',
    });
    roomId = roomResponse.roomId;
    otp = roomResponse.otp;
    console.log(`   ✓ Room created: ${roomId}`);
    console.log(`   ✓ OTP: ${otp}`);

    // Set up web client listeners
    webClient.on('device_connected', (data) => {
      console.log(`\n   [WEB] Device connected: ${data.mobileSocketId}`);
    });

    webClient.on('chunk_received', (data) => {
      console.log(`   [WEB] Chunk ${data.chunkIndex} received (total: ${data.totalChunks})`);
    });

    webClient.on('transcription_update', (data) => {
      console.log('\n   [WEB] Transcription received:');
      console.log(`         Text: "${data.transcript}"`);
      if (data.structured) {
        console.log(`         Structured: ${JSON.stringify(data.structured).slice(0, 100)}...`);
      }
      transcriptionReceived = true;
    });

    webClient.on('transcription_error', (data) => {
      console.log(`\n   [WEB] Transcription error: ${data.error}`);
    });

    // =============================================
    // Step 2: Connect Mobile Client and Join Room
    // =============================================
    console.log('\n3. Connecting mobile client...');
    mobileClient = io(API_URL, {
      transports: ['websocket'],
      forceNew: true,
    });

    await new Promise((resolve, reject) => {
      mobileClient.on('connect', resolve);
      mobileClient.on('connect_error', reject);
      setTimeout(() => reject(new Error('Mobile client connection timeout')), 5000);
    });
    console.log(`   ✓ Mobile client connected: ${mobileClient.id}`);

    console.log('\n4. Joining room with OTP...');
    const joinResponse = await emitWithAck(mobileClient, 'join_room', {
      otp,
      deviceInfo: {
        platform: 'test',
        model: 'Pipeline Test Device',
      },
    });
    console.log(`   ✓ Joined room: ${joinResponse.roomId}`);

    // Set up mobile client listeners
    mobileClient.on('recording_started', () => {
      console.log('   [MOBILE] Recording started');
    });

    mobileClient.on('transcription_update', (data) => {
      console.log(`   [MOBILE] Transcription: "${data.transcript}"`);
    });

    // =============================================
    // Step 3: Start Recording
    // =============================================
    console.log('\n5. Starting recording session...');
    await emitWithAck(mobileClient, 'start_recording', {});
    console.log('   ✓ Recording started');

    // =============================================
    // Step 4: Stream Audio Chunks
    // =============================================
    console.log(`\n6. Streaming ${NUM_CHUNKS} audio chunks...`);

    for (let i = 0; i < NUM_CHUNKS; i++) {
      const chunkData = generateFakeAudioChunk(i);

      await emitWithAck(mobileClient, 'audio_stream', {
        roomId,
        chunk: chunkData,
        chunkIndex: i,
        timestamp: Date.now(),
        duration: 1000, // 1 second
        isSilent: false,
        format: 'wav',
        sampleRate: 16000,
      });

      console.log(`   ✓ Chunk ${i} sent (${chunkData.length} bytes base64)`);
      await sleep(CHUNK_INTERVAL_MS);
    }

    // =============================================
    // Step 5: Trigger Transcription (Simulate Silence)
    // =============================================
    console.log('\n7. Triggering transcription (silence detected)...');
    mobileClient.emit('silence_detected', {
      roomId,
      timestamp: Date.now(),
    });

    // Wait for transcription
    console.log('   Waiting for AI engine response...');
    await sleep(3000);

    // =============================================
    // Step 6: Stop Recording
    // =============================================
    console.log('\n8. Stopping recording...');
    await emitWithAck(mobileClient, 'stop_recording', {});
    console.log('   ✓ Recording stopped');

    // =============================================
    // Step 7: Check Results
    // =============================================
    console.log('\n9. Verifying results...');

    // Check if temp directory has files
    if (existsSync(TEMP_DIR)) {
      console.log(`   ✓ Temp directory exists: ${TEMP_DIR}`);
    } else {
      console.log(`   ⚠ Temp directory not found (files may have been cleaned up)`);
    }

    if (transcriptionReceived) {
      console.log('   ✓ Transcription was received');
    } else {
      console.log('   ⚠ Transcription not received (check AI engine)');
    }

    // =============================================
    // Summary
    // =============================================
    console.log('\n' + '='.repeat(60));
    console.log('TEST SUMMARY');
    console.log('='.repeat(60));
    console.log(`Room ID:              ${roomId}`);
    console.log(`OTP:                  ${otp}`);
    console.log(`Chunks Sent:          ${NUM_CHUNKS}`);
    console.log(`Transcription:        ${transcriptionReceived ? 'RECEIVED' : 'NOT RECEIVED'}`);
    console.log('='.repeat(60));

    if (transcriptionReceived) {
      console.log('\n✅ TEST PASSED: Audio pipeline is working correctly!');
    } else {
      console.log('\n⚠️  TEST PARTIAL: Audio streamed but transcription not confirmed.');
      console.log('   Make sure the AI engine is running on port 8000.');
    }

  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.message);
    process.exit(1);
  } finally {
    // Cleanup
    console.log('\nCleaning up...');
    if (webClient?.connected) webClient.disconnect();
    if (mobileClient?.connected) mobileClient.disconnect();
    console.log('Done.');
    process.exit(0);
  }
}

// Run the test
runTest();
