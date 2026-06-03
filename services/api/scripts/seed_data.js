/**
 * MediScribe AI - Database Seed Script
 *
 * Seeds the Supabase database with test doctor, patient, and consultation.
 * Run: node scripts/seed_data.js
 *
 * Requires: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env
 */

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import 'dotenv/config';

// Validate environment variables
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Error: Missing environment variables');
  console.error('Required: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  console.error('\nCreate a .env file with:');
  console.error('  SUPABASE_URL=https://your-project.supabase.co');
  console.error('  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key');
  process.exit(1);
}

// Initialize Supabase client with service role (bypasses RLS)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Test data
const DOCTOR_DATA = {
  email: `doctor.test.${Date.now()}@mediscribe.local`,
  password: 'TestPassword123!',
  full_name: 'Dr. Sarah Johnson',
  role: 'doctor',
  phone: '+1-555-0101',
  license_number: 'MD-2024-001',
  specialization: 'Internal Medicine',
};

const PATIENT_DATA = {
  email: `patient.test.${Date.now()}@mediscribe.local`,
  password: 'TestPassword123!',
  full_name: 'Michael Chen',
  role: 'patient',
  phone: '+1-555-0102',
  date_of_birth: '1985-03-15',
  medical_record_number: `MRN-${Date.now()}`,
};

const SAMPLE_EHR = {
  chief_complaint: 'Persistent cough and mild fever for 3 days',
  history_of_present_illness:
    'Patient reports dry cough starting 3 days ago, progressing to productive cough. Low-grade fever (99.5°F) noted. No shortness of breath or chest pain.',
  review_of_systems: {
    respiratory: ['cough', 'mild congestion'],
    constitutional: ['low-grade fever', 'mild fatigue'],
    negative: ['no chest pain', 'no shortness of breath', 'no hemoptysis'],
  },
  physical_examination: {
    general: 'Alert, oriented, mild distress due to coughing',
    vitals: 'BP 120/80, HR 78, Temp 99.5°F, RR 16, SpO2 98%',
    lungs: 'Bilateral rhonchi, no wheezes or crackles',
    throat: 'Mild pharyngeal erythema',
  },
  assessment: ['Acute bronchitis', 'Viral upper respiratory infection'],
  plan: [
    'Supportive care with rest and hydration',
    'OTC cough suppressant as needed',
    'Return if symptoms worsen or fever exceeds 101°F',
    'Follow up in 1 week if not improved',
  ],
  medications: [
    {
      name: 'Dextromethorphan',
      dosage: '20mg',
      frequency: 'Every 4-6 hours as needed',
      duration: '7 days',
    },
    {
      name: 'Acetaminophen',
      dosage: '500mg',
      frequency: 'Every 6 hours as needed for fever',
      duration: 'As needed',
    },
  ],
  allergies: ['Penicillin'],
  vitals: {
    blood_pressure: '120/80',
    heart_rate: 78,
    temperature: 99.5,
    respiratory_rate: 16,
    oxygen_saturation: 98,
  },
  icd_codes: [
    { code: 'J20.9', description: 'Acute bronchitis, unspecified' },
    { code: 'J06.9', description: 'Acute upper respiratory infection, unspecified' },
  ],
  cpt_codes: [{ code: '99213', description: 'Office visit, established patient, low complexity' }],
};

const SAMPLE_TRANSCRIPT = `
Doctor: Good morning, Michael. What brings you in today?

Patient: Hi Doctor. I've had this cough for about three days now. Started off dry but now I'm coughing up some phlegm. I've also had a slight fever.

Doctor: I see. Have you measured your temperature?

Patient: Yes, it's been around 99 to 100 degrees.

Doctor: Any shortness of breath or chest pain?

Patient: No, nothing like that. Just the cough and feeling a bit tired.

Doctor: Let me take a listen to your lungs. Take a deep breath for me... and again... I can hear some congestion in there but your oxygen levels look good at 98%.

Patient: Is it serious?

Doctor: It looks like acute bronchitis, likely from a viral infection. I'm going to recommend rest, plenty of fluids, and over-the-counter cough medicine. If your fever goes above 101 or you start having trouble breathing, come back right away.

Patient: Okay, thank you Doctor.

Doctor: You're welcome. Feel better soon.
`.trim();

/**
 * Create a user via Supabase Auth and insert profile
 */
async function createUser(userData) {
  const { email, password, full_name, role, phone, ...extraFields } = userData;

  // Create auth user
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // Auto-confirm for seeding
  });

  if (authError) {
    throw new Error(`Auth error for ${email}: ${authError.message}`);
  }

  const userId = authData.user.id;

  // Insert user profile
  const { data: profileData, error: profileError } = await supabase
    .from('users')
    .insert({
      id: userId,
      email,
      full_name,
      role,
      phone,
      ...extraFields,
      metadata: { seeded: true, seeded_at: new Date().toISOString() },
    })
    .select()
    .single();

  if (profileError) {
    // Cleanup auth user if profile fails
    await supabase.auth.admin.deleteUser(userId);
    throw new Error(`Profile error for ${email}: ${profileError.message}`);
  }

  return profileData;
}

/**
 * Create a consultation record
 */
async function createConsultation(doctorId, patientId) {
  const now = new Date();
  const startedAt = new Date(now.getTime() - 15 * 60 * 1000); // 15 mins ago

  const { data, error } = await supabase
    .from('consultations')
    .insert({
      doctor_id: doctorId,
      patient_id: patientId,
      title: 'Follow-up: Respiratory symptoms',
      status: 'completed',
      scheduled_at: startedAt.toISOString(),
      started_at: startedAt.toISOString(),
      ended_at: now.toISOString(),
      duration_seconds: 900, // 15 minutes
      raw_transcript: SAMPLE_TRANSCRIPT,
      transcript_segments: [
        { start: 0, end: 5, text: 'Good morning, Michael. What brings you in today?', speaker: 'doctor' },
        {
          start: 5,
          end: 20,
          text: "Hi Doctor. I've had this cough for about three days now.",
          speaker: 'patient',
        },
        { start: 20, end: 25, text: 'I see. Have you measured your temperature?', speaker: 'doctor' },
        { start: 25, end: 30, text: "Yes, it's been around 99 to 100 degrees.", speaker: 'patient' },
      ],
      structured_ehr_json: SAMPLE_EHR,
      ai_model_version: 'whisper-v3-turbo + gpt-4',
      ai_processing_time_ms: 4500,
      ai_confidence_score: 0.92,
      metadata: {
        seeded: true,
        seeded_at: new Date().toISOString(),
      },
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Consultation error: ${error.message}`);
  }

  return data;
}

/**
 * Main seed function
 */
async function seed() {
  console.log('🌱 MediScribe AI - Database Seeder');
  console.log('==================================\n');

  try {
    // Step 1: Create Doctor
    console.log('1. Creating doctor account...');
    const doctor = await createUser(DOCTOR_DATA);
    console.log(`   ✓ Doctor created: ${doctor.full_name} (${doctor.email})`);

    // Step 2: Create Patient
    console.log('\n2. Creating patient account...');
    const patient = await createUser(PATIENT_DATA);
    console.log(`   ✓ Patient created: ${patient.full_name} (${patient.email})`);

    // Step 3: Create Consultation
    console.log('\n3. Creating consultation record...');
    const consultation = await createConsultation(doctor.id, patient.id);
    console.log(`   ✓ Consultation created: ${consultation.id}`);
    console.log(`   ✓ Status: ${consultation.status}`);
    console.log(`   ✓ EHR fields populated: ${Object.keys(consultation.structured_ehr_json).length} sections`);

    // Verify data persisted
    console.log('\n4. Verifying data persistence...');

    const { data: verifyDoctor } = await supabase.from('users').select('id').eq('id', doctor.id).single();

    const { data: verifyPatient } = await supabase.from('users').select('id').eq('id', patient.id).single();

    const { data: verifyConsult } = await supabase
      .from('consultations')
      .select('id')
      .eq('id', consultation.id)
      .single();

    if (verifyDoctor && verifyPatient && verifyConsult) {
      console.log('   ✓ All records verified in database');
      console.log('\n==================================');
      console.log('Success');
      console.log('==================================\n');

      console.log('Test Credentials:');
      console.log(`  Doctor:  ${DOCTOR_DATA.email} / ${DOCTOR_DATA.password}`);
      console.log(`  Patient: ${PATIENT_DATA.email} / ${PATIENT_DATA.password}`);
    } else {
      throw new Error('Verification failed - records not found');
    }
  } catch (error) {
    console.error('\n❌ Seeding failed:', error.message);
    process.exit(1);
  }
}

// Run seeder
seed();
