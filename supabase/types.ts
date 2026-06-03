/**
 * MediScribe AI - Supabase Database Types
 * Auto-generate with: npx supabase gen types typescript --local > types.ts
 */

export type UserRole = 'doctor' | 'patient';
export type ConsultationStatus = 'scheduled' | 'in_progress' | 'transcribing' | 'completed' | 'cancelled';
export type PairSessionStatus = 'pending' | 'paired' | 'expired' | 'disconnected';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  avatar_url?: string;
  license_number?: string; // Doctors only
  specialization?: string; // Doctors only
  date_of_birth?: string;  // Patients only
  medical_record_number?: string; // Patients only
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface PairSession {
  id: string;
  doctor_id: string;
  otp_code: string;
  otp_hash: string;
  socket_room_id?: string;
  status: PairSessionStatus;
  mobile_device_info: Record<string, unknown>;
  web_session_info: Record<string, unknown>;
  paired_at?: string;
  expires_at: string;
  created_at: string;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  speaker?: 'doctor' | 'patient' | 'unknown';
  confidence?: number;
}

export interface StructuredEHR {
  chief_complaint?: string;
  history_of_present_illness?: string;
  review_of_systems?: Record<string, string[]>;
  physical_examination?: Record<string, string>;
  assessment?: string[];
  plan?: string[];
  medications?: Array<{
    name: string;
    dosage: string;
    frequency: string;
    duration?: string;
  }>;
  allergies?: string[];
  vitals?: {
    blood_pressure?: string;
    heart_rate?: number;
    temperature?: number;
    respiratory_rate?: number;
    oxygen_saturation?: number;
    weight?: number;
    height?: number;
  };
  icd_codes?: Array<{
    code: string;
    description: string;
  }>;
  cpt_codes?: Array<{
    code: string;
    description: string;
  }>;
}

export interface Consultation {
  id: string;
  doctor_id: string;
  patient_id?: string;
  pair_session_id?: string;
  title?: string;
  status: ConsultationStatus;
  scheduled_at?: string;
  started_at?: string;
  ended_at?: string;
  duration_seconds?: number;
  raw_transcript?: string;
  transcript_segments: TranscriptSegment[];
  audio_url?: string;
  audio_duration_seconds?: number;
  audio_size_bytes?: number;
  structured_ehr_json: StructuredEHR;
  ai_model_version?: string;
  ai_processing_time_ms?: number;
  ai_confidence_score?: number;
  is_signed: boolean;
  signed_at?: string;
  signed_by?: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// Database schema type for Supabase client
export interface Database {
  public: {
    Tables: {
      users: {
        Row: User;
        Insert: Omit<User, 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<User, 'id' | 'created_at'>>;
      };
      pair_sessions: {
        Row: PairSession;
        Insert: Omit<PairSession, 'id' | 'created_at' | 'status'> & {
          id?: string;
          created_at?: string;
          status?: PairSessionStatus;
        };
        Update: Partial<Omit<PairSession, 'id' | 'created_at'>>;
      };
      consultations: {
        Row: Consultation;
        Insert: Omit<Consultation, 'id' | 'created_at' | 'updated_at' | 'is_signed'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
          is_signed?: boolean;
        };
        Update: Partial<Omit<Consultation, 'id' | 'created_at'>>;
      };
    };
    Enums: {
      user_role: UserRole;
      consultation_status: ConsultationStatus;
      pair_session_status: PairSessionStatus;
    };
  };
}
