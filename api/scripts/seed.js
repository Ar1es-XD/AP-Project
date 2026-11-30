import 'dotenv/config';
import { pool, withTransaction } from '../src/lib/db.js';
import { hashPassword } from '../src/services/auth.service.js';

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Password123!';

async function seed() {
  console.log('🌱 Starting Hospital Management System Database Seed...');
  const passwordHash = await hashPassword(SEED_PASSWORD);

  await withTransaction(async (client) => {
    const db = await client.query('SELECT current_database() AS name');
    const dbName = db.rows[0].name;
    const allowSeed =
      dbName === process.env.SEED_DEMO_DATABASE &&
      (dbName.endsWith('_demo') || process.env.ALLOW_DEMO_SEED === 'true');
    if (!allowSeed) {
      throw new Error(
        'Set SEED_DEMO_DATABASE to the connected database name (must end in _demo, or set ALLOW_DEMO_SEED=true)'
      );
    }
    // 1. Seed City
    const cityRes = await client.query(
      `INSERT INTO city (name)
       VALUES ('Metro Metropolis')
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING city_id, name`
    );
    const cityId = cityRes.rows[0].city_id;
    console.log(`✅ Seeded City: ${cityRes.rows[0].name} (${cityId})`);

    // 2. Seed 2 Hospitals
    const hosp1Res = await client.query(
      `INSERT INTO hospital (hospital_id, city_id, name, address, hospital_type)
       VALUES ('6d0782ff-ce96-47a9-815f-80f9a6da03f3', $1, 'Metro Memorial Hospital', '100 Medical Center Blvd', 'TERTIARY_CARE')
       ON CONFLICT (hospital_id) DO UPDATE SET hospital_id = EXCLUDED.hospital_id
       WHERE hospital.city_id = EXCLUDED.city_id AND hospital.name = EXCLUDED.name
       RETURNING hospital_id, name`,
      [cityId]
    );
    const hosp1Id = hosp1Res.rows[0].hospital_id;

    const hosp2Res = await client.query(
      `INSERT INTO hospital (hospital_id, city_id, name, address, hospital_type)
       VALUES ('929b9371-2a88-4132-931a-fbf71e980963', $1, 'St. Jude Regional Healthcare', '450 Northside Ave', 'SECONDARY_CARE')
       ON CONFLICT (hospital_id) DO UPDATE SET hospital_id = EXCLUDED.hospital_id
       WHERE hospital.city_id = EXCLUDED.city_id AND hospital.name = EXCLUDED.name
       RETURNING hospital_id, name`,
      [cityId]
    );
    const hosp2Id = hosp2Res.rows[0].hospital_id;
    console.log(`✅ Seeded Hospitals: ${hosp1Res.rows[0].name}, ${hosp2Res.rows[0].name}`);

    // 3. Seed Departments for Hosp 1
    const depts = ['Emergency', 'General Medicine', 'Pediatrics', 'Cardiology'];
    const deptMap = {};
    for (const d of depts) {
      const dRes = await client.query(
        `INSERT INTO department (hospital_id, name)
         VALUES ($1, $2)
         ON CONFLICT (hospital_id, name) DO UPDATE SET name = EXCLUDED.name
         RETURNING department_id, name`,
        [hosp1Id, d]
      );
      deptMap[d] = dRes.rows[0].department_id;
    }
    console.log(`✅ Seeded Departments for ${hosp1Res.rows[0].name}`);

    // 4. Seed Staff Users & Roles
    const users = [
      { id: '0473c68d-0a84-43e4-a6aa-ac9c2ba7be79', email: 'frontdesk@metro.org', name: 'Frank Desk', role: 'FRONT_DESK', hosp: hosp1Id, dept: deptMap.Emergency },
      { id: '8a1b53fe-cbb6-4705-8a08-bf8c687a3963', email: 'nurse@metro.org', name: 'Nancy Nurse', role: 'NURSE', hosp: hosp1Id, dept: deptMap['General Medicine'] },
      { id: '654ff07f-5ebc-4a69-ae24-21d3d5fe1a76', email: 'doctor@metro.org', name: 'Dr. Gregory House', role: 'DOCTOR', hosp: hosp1Id, dept: deptMap['General Medicine'] },
      { id: 'b1946177-aee9-49cf-a614-a76d196a5327', email: 'bedmanager@metro.org', name: 'Bob Manager', role: 'BED_MANAGER', hosp: hosp1Id, dept: null },
      { id: 'a110ea71-acfd-4cf2-822b-03b4881f6768', email: 'admin@metro.org', name: 'Alice Administrator', role: 'HOSPITAL_ADMIN', hosp: hosp1Id, dept: null },
      { id: '3138f514-63d3-4ae1-b539-61dbd851b0be', email: 'cityviewer@metro.gov', name: 'Claire CityViewer', role: 'CITY_VIEWER', hosp: hosp1Id, dept: null },
    ];

    for (const u of users) {
      const uRes = await client.query(
        `INSERT INTO app_user (user_id, email, full_name, password_hash, is_active)
         VALUES ($4, $1, $2, $3, true)
         ON CONFLICT (email) DO NOTHING
         RETURNING user_id`,
        [u.email, u.name, passwordHash, u.id]
      );
      if (!uRes.rowCount) {
        const owned = await client.query('SELECT 1 FROM app_user WHERE email=$1 AND user_id=$2', [u.email, u.id]);
        if (!owned.rowCount) throw new Error('Demo email belongs to an existing account');
        continue; // Preserve all current role assignments.
      }
      const userId = uRes.rows[0].user_id;

      await client.query(
        `INSERT INTO user_hospital_role (user_id, hospital_id, department_id, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, hospital_id, role) DO NOTHING`,
        [userId, u.hosp, u.dept, u.role]
      );
    }
    console.log(`✅ Seeded ${users.length} staff accounts`);

    // 5. Seed Wards and Beds for Hosp 1
    const ward1 = await client.query(
      `INSERT INTO ward (hospital_id, name, floor, ward_type)
       VALUES ($1, 'ICU Unit A', '2nd Floor', 'ICU')
       ON CONFLICT (hospital_id, name) DO UPDATE SET ward_type = EXCLUDED.ward_type
       RETURNING ward_id`,
      [hosp1Id]
    );
    const ward1Id = ward1.rows[0].ward_id;

    const ward2 = await client.query(
      `INSERT INTO ward (hospital_id, name, floor, ward_type)
       VALUES ($1, 'General Ward West', '3rd Floor', 'General')
       ON CONFLICT (hospital_id, name) DO UPDATE SET ward_type = EXCLUDED.ward_type
       RETURNING ward_id`,
      [hosp1Id]
    );
    const ward2Id = ward2.rows[0].ward_id;

    // Beds
    for (let i = 1; i <= 4; i++) {
      await client.query(
        `INSERT INTO bed (ward_id, hospital_id, bed_number, status)
         VALUES ($1, $2, $3, 'AVAILABLE')
         ON CONFLICT (ward_id, bed_number) DO NOTHING`,
        [ward1Id, hosp1Id, `ICU-B0${i}`]
      );
    }

    for (let i = 1; i <= 8; i++) {
      await client.query(
        `INSERT INTO bed (ward_id, hospital_id, bed_number, status)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (ward_id, bed_number) DO NOTHING`,
        [ward2Id, hosp1Id, `GEN-B${100 + i}`, i % 3 === 0 ? 'OCCUPIED' : 'AVAILABLE']
      );
    }
    console.log(`✅ Seeded Wards & Beds`);

    // 6. Seed Sample Patients
    const patients = [
      { name: 'John Doe', dob: '1985-04-12', sex: 'MALE', phone: '+12025550143', uhid: 'UHID-20261024-0001' },
      { name: 'Jane Smith', dob: '1992-09-21', sex: 'FEMALE', phone: '+12025550187', uhid: 'UHID-20261024-0002' },
      { name: 'Robert Johnson', dob: '1968-11-03', sex: 'MALE', phone: '+12025550199', uhid: 'UHID-20261024-0003' },
      { name: 'Elena Patel', dob: '1979-07-15', sex: 'FEMALE', phone: '+12025550155', uhid: 'UHID-20261024-0004' },
      { name: 'Marcus Vance', dob: '1962-01-28', sex: 'MALE', phone: '+12025550166', uhid: 'UHID-20261024-0005' },
    ];

    const patientIds = {};
    for (const p of patients) {
      const pRes = await client.query(
        `INSERT INTO patient (hospital_id, uhid, full_name, date_of_birth, sex, phone_e164)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (hospital_id, uhid) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING patient_id`,
        [hosp1Id, p.uhid, p.name, p.dob, p.sex, p.phone]
      );
      patientIds[p.uhid] = pRes.rows[0].patient_id;
    }
    console.log(`✅ Seeded Sample Patients`);

    // 7. Ensure seeded OCCUPIED beds have backing ACTIVE admissions & bed_assignments
    const frontDeskId = '0473c68d-0a84-43e4-a6aa-ac9c2ba7be79';
    const initialOccupants = [
      { bedNumber: 'GEN-B103', uhid: 'UHID-20261024-0004', notes: 'Post-surgical recovery monitoring' },
      { bedNumber: 'GEN-B106', uhid: 'UHID-20261024-0005', notes: 'Inpatient observation and IV antibiotics' },
    ];

    for (const occ of initialOccupants) {
      const bedRow = await client.query(
        `SELECT b.bed_id, b.status
         FROM bed b
         WHERE b.hospital_id = $1 AND b.bed_number = $2
           AND NOT EXISTS (
             SELECT 1 FROM bed_assignment ba WHERE ba.bed_id = b.bed_id AND ba.released_at IS NULL
           )`,
        [hosp1Id, occ.bedNumber]
      );
      const patientId = patientIds[occ.uhid];
      if (bedRow.rowCount > 0 && bedRow.rows[0].status === 'OCCUPIED' && patientId) {
        const activeAdm = await client.query(
          `SELECT 1 FROM admission WHERE patient_id = $1 AND status = 'ACTIVE'`,
          [patientId]
        );
        if (activeAdm.rowCount === 0) {
          const adm = await client.query(
            `INSERT INTO admission (hospital_id, patient_id, admitted_by, notes)
             VALUES ($1, $2, $3, $4)
             RETURNING admission_id`,
            [hosp1Id, patientId, frontDeskId, occ.notes]
          );
          await client.query(
            `INSERT INTO bed_assignment (bed_id, admission_id, hospital_id, assigned_by)
             VALUES ($1, $2, $3, $4)`,
            [bedRow.rows[0].bed_id, adm.rows[0].admission_id, hosp1Id, frontDeskId]
          );
        }
      }
    }
    console.log(`✅ Synced active admissions for occupied beds`);
  });

  console.log('🎉 Database seeding completed successfully.');
}

seed()
  .catch((err) => {
    console.error('❌ Seeding failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
