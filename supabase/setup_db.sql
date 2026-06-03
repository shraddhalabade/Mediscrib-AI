-- ============================================
-- MediScribe AI - Supabase Database Schema
-- ============================================
-- Run this in Supabase SQL Editor or via CLI
-- Implements HIPAA-conscious RLS policies

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- ENUM TYPES
-- ============================================

-- User roles
CREATE TYPE user_role AS ENUM ('doctor', 'patient');

-- Consultation status
CREATE TYPE consultation_status AS ENUM (
  'scheduled',
  'in_progress',
  'transcribing',
  'completed',
  'cancelled'
);

-- Pair session status
CREATE TYPE pair_session_status AS ENUM (
  'pending',
  'paired',
  'expired',
  'disconnected'
);

-- ============================================
-- USERS TABLE
-- ============================================
-- Extends Supabase auth.users with app-specific data

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, -- Added for standard auth
  full_name TEXT NOT NULL,
  role user_role NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  license_number TEXT, -- For doctors
  specialization TEXT, -- For doctors
  date_of_birth DATE,  -- For patients
  medical_record_number TEXT UNIQUE, -- For patients (MRN)
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for role-based queries
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_email ON users(email);

-- ============================================
-- PAIR_SESSIONS TABLE
-- ============================================
-- Manages OTP-based mobile-to-web pairing

CREATE TABLE pair_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_code TEXT NOT NULL, -- 6-digit OTP
  otp_hash TEXT NOT NULL, -- Hashed OTP for verification
  socket_room_id TEXT UNIQUE, -- WebSocket room identifier
  status pair_session_status DEFAULT 'pending',
  mobile_device_info JSONB DEFAULT '{}',
  web_session_info JSONB DEFAULT '{}',
  paired_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for OTP lookups (use hash for verification)
CREATE INDEX idx_pair_sessions_otp_hash ON pair_sessions(otp_hash);
CREATE INDEX idx_pair_sessions_doctor ON pair_sessions(doctor_id);
CREATE INDEX idx_pair_sessions_status ON pair_sessions(status);
CREATE INDEX idx_pair_sessions_expires ON pair_sessions(expires_at);

-- ============================================
-- CONSULTATIONS TABLE
-- ============================================
-- Core table for doctor-patient consultations

CREATE TABLE consultations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  patient_id UUID REFERENCES users(id) ON DELETE SET NULL,
  pair_session_id UUID REFERENCES pair_sessions(id) ON DELETE SET NULL,

  -- Session metadata
  title TEXT,
  status consultation_status DEFAULT 'scheduled',
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,

  -- Transcription data
  raw_transcript TEXT,
  transcript_segments JSONB DEFAULT '[]', -- [{start, end, text, speaker}]

  -- Audio storage
  audio_url TEXT, -- Supabase Storage URL
  audio_duration_seconds NUMERIC(10,2),
  audio_size_bytes BIGINT,

  -- Structured EHR output from AI
  structured_ehr_json JSONB DEFAULT '{}',
  /*
    structured_ehr_json schema:
    {
      "chief_complaint": "",
      "history_of_present_illness": "",
      "review_of_systems": {},
      "physical_examination": {},
      "assessment": [],
      "plan": [],
      "medications": [],
      "allergies": [],
      "vitals": {},
      "icd_codes": [],
      "cpt_codes": []
    }
  */

  -- AI processing metadata
  ai_model_version TEXT,
  ai_processing_time_ms INTEGER,
  ai_confidence_score NUMERIC(3,2),

  -- Audit fields
  is_signed BOOLEAN DEFAULT FALSE,
  signed_at TIMESTAMPTZ,
  signed_by UUID REFERENCES users(id),

  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX idx_consultations_doctor ON consultations(doctor_id);
CREATE INDEX idx_consultations_patient ON consultations(patient_id);
CREATE INDEX idx_consultations_status ON consultations(status);
CREATE INDEX idx_consultations_created ON consultations(created_at DESC);
CREATE INDEX idx_consultations_scheduled ON consultations(scheduled_at);

-- Full-text search on transcripts
CREATE INDEX idx_consultations_transcript_search
  ON consultations USING GIN (to_tsvector('english', COALESCE(raw_transcript, '')));

-- ============================================
-- END SCHEMA (Supabase RLS & Storage policies removed for raw Postgres)
-- ============================================
