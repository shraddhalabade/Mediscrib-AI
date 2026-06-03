/**
 * MediScribe AI - Audio Processor Service
 *
 * Handles audio chunks received from the client by immediately saving and transcribing them.
 */

import { writeFile, unlink, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { query } from './db.js';

// Configuration
const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';
const KEEP_AUDIO_FILES = process.env.KEEP_AUDIO_FILES === 'true';
const AI_ENGINE_TIMEOUT_MS = 60000;
const TEMP_DIR = join(tmpdir(), 'mediscribe-audio');

export class AudioProcessor {
  constructor(io) {
    this.io = io;
    this.sessions = new Map();
    this.initTempDir();
  }

  async initTempDir() {
    if (!existsSync(TEMP_DIR)) {
      await mkdir(TEMP_DIR, { recursive: true });
    }
  }

  startSession(roomId, doctorId = null) {
    if (this.sessions.has(roomId)) {
      this.stopSession(roomId);
    }

    const session = {
      roomId,
      doctorId,
      totalDuration: 0,
      startedAt: Date.now(),
      lastChunkAt: null,
      chunksProcessed: 0,
      consultationId: null, // Will hold the ongoing DB record ID
      fullTranscript: '',   // Keep track of accumulated transcript
      fullStructured: null, // Keep track of latest structured output
    };

    this.sessions.set(roomId, session);
    console.log(`Audio session started for room: ${roomId}`);
    return session;
  }

  async stopSession(roomId) {
    this.sessions.delete(roomId);
    console.log(`Audio session stopped for room: ${roomId}`);
  }

  addChunk(roomId, chunkData) {
    const session = this.sessions.get(roomId);
    if (!session) {
      this.startSession(roomId);
      return this.addChunk(roomId, chunkData);
    }

    const { chunk, chunkIndex, duration, isSilent } = chunkData;

    if (isSilent) {
      console.log(`Chunk ${chunkIndex} skipped (silent) for room ${roomId}`);
      return session.chunksProcessed;
    }

    session.totalDuration += duration || 0;
    session.lastChunkAt = Date.now();
    session.chunksProcessed++;

    console.log(`Chunk ${chunkIndex} received for room ${roomId}`);

    this.io.to(roomId).emit('chunk_received', {
      chunkIndex,
      totalChunks: session.chunksProcessed,
      totalDuration: session.totalDuration,
    });

    // Process immediately in background
    this.processSingleChunk(roomId, chunk, chunkIndex).catch(console.error);

    return session.chunksProcessed;
  }

  async onSilenceDetected(roomId) {
    console.log(`Silence detected in room ${roomId}`);
  }

  async processSingleChunk(roomId, base64Data, chunkIndex) {
    const buffer = Buffer.from(base64Data, 'base64');
    // Ensure file size is reasonable to avoid empty processing
    if (buffer.length < 500) return;

    // Use m4a extension as we're saving standard mobile recordings
    const tempFilePath = join(TEMP_DIR, `${roomId}-chunk${chunkIndex}-${Date.now()}.m4a`);
    
    try {
      await writeFile(tempFilePath, buffer);
      console.log(`Audio file saved: ${tempFilePath}`);

      const transcription = await this.sendToAIEngine(tempFilePath, roomId);

      if (transcription) {
        
        // Accumulate transcript on session
        const session = this.sessions.get(roomId);
        if (session) {
          if (transcription.text) {
             session.fullTranscript += (session.fullTranscript ? '\n' + transcription.text : transcription.text);
          }
          if (transcription.structured) {
             session.fullStructured = transcription.structured;
          }
          
          // UPSERT into Postgres if properly authenticated (doctorId exists)
          if (session.doctorId) {
            try {
               await this.upsertConsultation(session);
            } catch (err) {
               console.error('Postgres Upsert Error:', err.message);
            }
          }
        }

        this.io.to(roomId).emit('transcription_update', {
          transcript: transcription.text,
          segments: transcription.segments,
          structured: transcription.structured,
          timestamp: Date.now(),
        });

        if (transcription.structured) {
          this.io.to(roomId).emit('update_form', {
            roomId,
            transcript: transcription.text,
            formData: {
               chiefComplaint: transcription.structured.chief_complaint,
               historyOfPresentIllness: transcription.structured.history_of_present_illness,
               reviewOfSystems: transcription.structured.review_of_systems,
               physicalExamination: transcription.structured.physical_examination,
               assessment: transcription.structured.assessment,
               plan: transcription.structured.plan,
               medications: transcription.structured.medications,
               followUp: transcription.structured.follow_up,
               patientInstructions: transcription.structured.patient_instructions,
            },
            timestamp: Date.now(),
            processingTimeMs: transcription.processing_time_ms,
          });
        }
      }
    } catch (error) {
      console.error(`Transcription error for chunk ${chunkIndex}:`, error.message);
      this.io.to(roomId).emit('transcription_error', {
        error: 'Transcription failed for internal chunk.',
        timestamp: Date.now(),
      });
    } finally {
      if (!KEEP_AUDIO_FILES) {
        await unlink(tempFilePath).catch(() => {});
      }
    }
  }

  async upsertConsultation(session) {
    if (!session.consultationId) {
       // Create initial record returning ID
       const res = await query(
         `INSERT INTO consultations (doctor_id, title, status, started_at, duration_seconds, raw_transcript, structured_ehr_json) 
          VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
         [
           session.doctorId,
           'Live Ambient Session',
           'transcribing',
           new Date(session.startedAt).toISOString(),
           Math.round(session.totalDuration),
           session.fullTranscript,
           session.fullStructured || {}
         ]
       );
       session.consultationId = res.rows[0].id;
    } else {
       // Update ongoing record
       await query(
         `UPDATE consultations 
          SET duration_seconds = $1, raw_transcript = $2, structured_ehr_json = $3 
          WHERE id = $4`,
         [
           Math.round(session.totalDuration),
           session.fullTranscript,
           session.fullStructured || {},
           session.consultationId
         ]
       );
    }
  }

  async sendToAIEngine(filePath, roomId) {
    const fs = await import('fs');
    const { Blob } = await import('node:buffer');

    const fileBuffer = await fs.promises.readFile(filePath);
    // Use m4a type since we record in m4a on Expo
    const audioBlob = new Blob([fileBuffer], { type: 'audio/m4a' });

    const formData = new global.FormData();
    formData.append('file', audioBlob, 'audio.m4a');
    formData.append('room_id', roomId);
    formData.append('language', 'en');

    const url = `${AI_ENGINE_URL}/api/v1/transcribe`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_ENGINE_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`AI Engine returned ${response.status}: ${body.slice(0, 200)}`);
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') throw new Error('AI Engine request timed out');
      if (error.cause?.code === 'ECONNREFUSED') throw new Error('AI Engine is not reachable');
      throw error;
    }
  }

  getSessionStats(roomId) {
    const session = this.sessions.get(roomId);
    if (!session) return null;
    return {
      roomId,
      chunksCount: session.chunksProcessed,
      totalDuration: session.totalDuration,
      startedAt: session.startedAt,
      lastChunkAt: session.lastChunkAt,
    };
  }

  getActiveSessions() {
    return Array.from(this.sessions.keys());
  }
}

export default AudioProcessor;
