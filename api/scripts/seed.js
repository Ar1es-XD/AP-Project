import 'dotenv/config';
import { pool, query, withTransaction } from '../src/lib/db.js';
import { hashPassword } from '../src/services/auth.service.js';

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Password123!';

async function seed() {
  console.log('🌱 Starting Hospital Management System Database Seed...');
  const passwordHash = await hashPassword(SEED_PASSWORD);

  await withTransaction(async (client) => {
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
      `INSERT INTO hospital (city_id, name, address, hospital_type)
       VALUES ($1, 'Metro Memorial Hospital', '100 Medical Center Blvd', 'TERTIARY_CARE')
       RETURNING hospital_id, name`,
      [cityId]
    );
    const hosp1Id = hosp1Res.rows[0].hospital_id;

    const hosp2Res = await client.query(
      `INSERT INTO hospital (city_id, name, address, hospital_type)
       VALUES ($1, 'St. Jude Regional Healthcare', '450 Northside Ave', 'SECONDARY_CARE')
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
      { email: 'frontdesk@metro.org', name: 'Frank Desk', role: 'FRONT_DESK', hosp: hosp1Id, dept: deptMap.Emergency },
      { email: 'nurse@metro.org', name: 'Nancy Nurse', role: 'NURSE', hosp: hosp1Id, dept: deptMap['General Medicine'] },
      { email: 'doctor@metro.org', name: 'Dr. Gregory House', role: 'DOCTOR', hosp: hosp1Id, dept: deptMap['General Medicine'] },
      { email: 'bedmanager@metro.org', name: 'Bob Manager', role: 'BED_MANAGER', hosp: hosp1Id, dept: null },
      { email: 'admin@metro.org', name: 'Alice Administrator', role: 'HOSPITAL_ADMIN', hosp: hosp1Id, dept: null },
      { email: 'cityviewer@metro.gov', name: 'Claire CityViewer', role: 'CITY_VIEWER', hosp: hosp1Id, dept: null },
    ];

    for (const u of users) {
      const uRes = await client.query(
        `INSERT INTO app_user (email, full_name, password_hash, is_active)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, password_hash = EXCLUDED.password_hash
         RETURNING user_id`,
        [u.email, u.name, passwordHash]
      );
      const userId = uRes.rows[0].user_id;

      await client.query(
        `INSERT INTO user_hospital_role (user_id, hospital_id, department_id, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, hospital_id, role) DO NOTHING`,
        [userId, u.hosp, u.dept, u.role]
      );
    }
    console.log(`✅ Seeded 6 Staff Users with default password: ${SEED_PASSWORD}`);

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
    ];

    for (const p of patients) {
      await client.query(
        `INSERT INTO patient (hospital_id, uhid, full_name, date_of_birth, sex, phone_e164)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (hospital_id, uhid) DO NOTHING`,
        [hosp1Id, p.uhid, p.name, p.dob, p.sex, p.phone]
      );
    }
    console.log(`✅ Seeded Sample Patients`);
  });

  console.log('🎉 Database seeding completed successfully.');
}

seed()
  .catch((err) => {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  })
  .finally(() => pool.end());
