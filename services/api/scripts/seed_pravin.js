/**
 * MediScribe AI - Pravin Data Seeder (Native Postgres)
 */

import pg from 'pg';
const { Client } = pg;

// Use host exposed port 5433
const client = new Client({
  connectionString: 'postgresql://postgres:postgres@localhost:5433/mediscribe'
});

const DOCTOR_DATA = {
  email: 'doc_pravin@hospital.com',
  password_hash: '1234DOC', // Just storing plain here for demo
  full_name: 'Dr. Pravin',
  role: 'doctor',
  phone: '+1-555-5555',
  license_number: 'MD-PRAVIN-001',
  specialization: 'General Practice',
};

const SAMPLE_EHR = {
  chief_complaint: 'Persistent migraine for 4 days',
  history_of_present_illness: 'Patient reports severe throbbing pain on the left side of the head, accompanied by photophobia.',
  review_of_systems: {
    neurological: ['migraine', 'photophobia'],
    constitutional: ['fatigue'],
  },
  physical_examination: {
    general: 'Alert, mild distress due to light',
    vitals: 'BP 118/75, HR 72',
  },
  assessment: ['Migraine without aura'],
  plan: ['Prescribe Sumatriptan', 'Rest in dark room'],
  medications: [
    { name: 'Sumatriptan', dosage: '50mg', frequency: 'At onset', duration: 'As needed' }
  ],
};

async function createUser(userData) {
  // Check existence
  const res = await client.query('SELECT id FROM users WHERE email = $1', [userData.email]);
  if (res.rows.length > 0) {
    console.log(`User ${userData.email} already exists. Reusing ID.`);
    return res.rows[0];
  }

  // Insert profile
  const insertRes = await client.query(
    `INSERT INTO users (email, password_hash, full_name, role, phone, license_number, specialization) 
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      userData.email,
      userData.password_hash || 'password',
      userData.full_name,
      userData.role,
      userData.phone || null,
      userData.license_number || null,
      userData.specialization || null
    ]
  );
  
  return insertRes.rows[0];
}

async function createConsultation(doctorId, patientId, title, daysAgo) {
  const now = new Date();
  const startedAt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000); 

  await client.query(
    `INSERT INTO consultations (doctor_id, patient_id, title, status, scheduled_at, started_at, ended_at, duration_seconds, raw_transcript, structured_ehr_json) 
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      doctorId,
      patientId,
      title,
      'completed',
      startedAt.toISOString(),
      startedAt.toISOString(),
      new Date(startedAt.getTime() + 15 * 60 * 1000).toISOString(),
      900,
      'Dummy transcript for ' + title,
      SAMPLE_EHR
    ]
  );
}

async function seed() {
  console.log('Connecting to database...');
  await client.connect();

  console.log('Seeding Doc Pravin data...');
  try {
    const doctor = await createUser(DOCTOR_DATA);
    console.log(`✓ Doctor created: doc_pravin@hospital.com`);

    // Create a dummy patient
    const patient = await createUser({
      email: 'patient_dummy@hospital.com',
      full_name: 'John Doe',
      role: 'patient',
    });
    console.log(`✓ Patient created`);

    // Create dummy consultations
    await createConsultation(doctor.id, patient.id, 'Migraine Follow-up', 0);
    await createConsultation(doctor.id, patient.id, 'Annual Physical', 5);
    await createConsultation(doctor.id, patient.id, 'General Checkup', 10);
    
    console.log('✓ Dummy consultations inserted');
    console.log('Success!');
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await client.end();
  }
}

seed();
