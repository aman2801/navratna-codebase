// Seed script — Run once: npx tsx src/seed.ts
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { execute, query, pool } from './db';

async function seed() {
  const adminHash   = await bcrypt.hash('admin123', 10);
  const repHash     = await bcrypt.hash('password', 10);
  const managerHash = await bcrypt.hash('manager123', 10);

  const adminId   = uuidv4();
  const managerId = uuidv4();
  const repId     = uuidv4();
  const rep2Id    = uuidv4();

  // Admin user
  await execute(
    `INSERT IGNORE INTO users (id, employee_id, name, initials, password_hash, role, phone, mobile_number, email, daily_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [adminId, 'ADMIN001', 'System Admin', 'SA', adminHash, 'admin',
     '+91 99999 00000', '9999900000', 'admin@navratna.com', 0]
  );

  // Manager user (MGR001)
  await execute(
    `INSERT IGNORE INTO users (id, employee_id, name, initials, password_hash, role, phone, mobile_number, email, territory, daily_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [managerId, 'MGR001', 'Sunil Sharma', 'SS', managerHash, 'manager',
     '+91 99998 00001', '9999800001', 'sunil.sharma@navratna.com', 'Delhi NCR', 0]
  );

  // Test sales rep #1 — assigned to MGR001 (matches frontend mock: Rajesh Kumar)
  // OTP login number: 7983793737
  await execute(
    `INSERT IGNORE INTO users (id, employee_id, name, initials, password_hash, role, phone, mobile_number, email, territory, manager_name, manager_id, join_date, daily_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [repId, 'EMP001', 'Rajesh Kumar', 'RK', repHash, 'sales_rep',
     '+91 98765 43210', '7983793737', 'rajesh.kumar@navratna.com', 'Delhi NCR - Zone A',
     'Sunil Sharma', 'MGR001', '2023-03-15', 5]
  );

  // Test sales rep #2 — also assigned to MGR001
  await execute(
    `INSERT IGNORE INTO users (id, employee_id, name, initials, password_hash, role, phone, mobile_number, email, territory, manager_name, manager_id, join_date, daily_target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [rep2Id, 'EMP002', 'Anita Mehta', 'AM', repHash, 'sales_rep',
     '+91 98765 54321', '9876554321', 'anita.mehta@navratna.com', 'Delhi NCR - Zone B',
     'Sunil Sharma', 'MGR001', '2023-06-01', 5]
  );

  // Get resolved IDs (handles re-run)
  const [adminRow]   = await query<any>('SELECT id FROM users WHERE employee_id = ?', ['ADMIN001']);
  const [managerRow] = await query<any>('SELECT id FROM users WHERE employee_id = ?', ['MGR001']);
  const [repRow]     = await query<any>('SELECT id FROM users WHERE employee_id = ?', ['EMP001']);
  const [rep2Row]    = await query<any>('SELECT id FROM users WHERE employee_id = ?', ['EMP002']);

  const createdBy      = adminRow?.id   || adminId;
  const resolvedRepId  = repRow?.id     || repId;
  const resolvedRep2Id = rep2Row?.id    || rep2Id;

  // Test salons (matching frontend mock data)
  const salonData = [
    [uuidv4(), 'Galaxy Beauty Parlour', 'Priya Sharma', '+91 98765 11111', 'MG Road, Sector 12, Noida',      '201301', 'Beauty Parlour', '28.6139,77.2090'],
    [uuidv4(), 'Kiran Herbal Salon',    'Kiran Devi',   '+91 98765 22222', 'Main Market, Sector 18, Noida',  '201301', 'Hair Salon',     '28.5700,77.3210'],
    [uuidv4(), 'Neha Beauty Zone',      'Neha Singh',   '+91 98765 33333', 'Block B, Sector 15, Noida',      '201301', 'Unisex Salon',   '28.5856,77.3100'],
    [uuidv4(), 'Radiance Spa & Salon',  'Anita Gupta',  '+91 98765 44444', 'DLF Mall, Sector 25, Noida',     '201301', 'Spa & Salon',    '28.5735,77.3300'],
  ];

  for (const s of salonData) {
    await execute(
      `INSERT IGNORE INTO salons (id, name, owner_name, phone, address, pin_code, salon_type, gps_coords, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...s, createdBy]
    );
  }

  // Create visit assignments for today (so daily-plan returns data)
  const salons = await query<any>('SELECT id FROM salons ORDER BY name LIMIT 3');

  if (resolvedRepId && salons.length > 0) {
    const today = new Date().toISOString().split('T')[0];
    for (const salon of salons) {
      await execute(
        `INSERT IGNORE INTO visit_assignments (id, user_id, salon_id, assigned_date, assigned_by)
         VALUES (?, ?, ?, ?, ?)`,
        [uuidv4(), resolvedRepId, salon.id, today, createdBy]
      );
    }
    // Also assign one salon to rep2 for today
    if (resolvedRep2Id && salons[0]) {
      await execute(
        `INSERT IGNORE INTO visit_assignments (id, user_id, salon_id, assigned_date, assigned_by)
         VALUES (?, ?, ?, ?, ?)`,
        [uuidv4(), resolvedRep2Id, salons[0].id, today, createdBy]
      );
    }
    console.log(`Assigned ${salons.length} salons to EMP001 and 1 salon to EMP002 for today (${today})`);

    // Add a sample incomplete visit for EMP001 (stale in_progress auto-flagged)
    const incompleteSalon = salons[salons.length - 1];
    if (incompleteSalon) {
      const yesterday = new Date(Date.now() - 86400_000).toISOString().split('T')[0];
      await execute(
        `INSERT IGNORE INTO visits
           (id, salon_id, user_id, status, visit_date, start_time, notes, validation_flags, fraud_score)
         VALUES (?, ?, ?, 'incomplete', ?, DATE_SUB(NOW(), INTERVAL 6 HOUR), ?, ?, 0)`,
        [
          uuidv4(),
          incompleteSalon.id,
          resolvedRepId,
          yesterday,
          'Visit started but not completed — auto-marked incomplete after timeout',
          JSON.stringify(['incomplete_timeout']),
        ]
      );
      console.log('Added sample incomplete visit for EMP001');
    }
  }

  // Sample notifications
  if (resolvedRepId) {
    const notifications = [
      { type: 'visit',    title: 'New Visit Assigned',    body: 'Galaxy Beauty Parlour has been assigned to you for today.' },
      { type: 'order',    title: 'Order Confirmed',        body: 'Order #ORD-2024-001 for Kiran Herbal Salon has been confirmed.' },
      { type: 'sync',     title: 'Sync Complete',          body: 'All pending data has been synced successfully.' },
      { type: 'reminder', title: 'Daily Check-in Reminder', body: 'Please check in to start your day.' },
    ];
    for (const n of notifications) {
      await execute(
        'INSERT INTO notifications (id, user_id, type, title, body) VALUES (?, ?, ?, ?, ?)',
        [uuidv4(), resolvedRepId, n.type, n.title, n.body]
      );
    }
    console.log('Added sample notifications');
  }

  // All 15 app_config keys — INSERT IGNORE so re-runs are safe
  const configKeys: [string, string, string][] = [
    // Fraud / GPS validation (Phase 2A)
    ['gps_accuracy_threshold_m',       '30',                                                                       'Max GPS accuracy meters to pass validation'],
    ['gps_mismatch_threshold_m',       '100',                                                                      'Max distance between visit GPS and photo GPS'],
    ['duplicate_hash_threshold',       '10',                                                                       'Max Hamming distance for duplicate photo detection'],
    ['max_travel_speed_kmh',           '40',                                                                       'Max plausible speed km/h between consecutive visits'],
    ['required_photo_count',           '3',                                                                        'Minimum photos required to complete a visit'],
    ['otp_expiry_minutes',             '5',                                                                        'OTP expiry in minutes'],
    ['otp_max_attempts',               '3',                                                                        'Max OTP verification attempts before invalidation'],
    // Server-driven mobile config (Phase 1)
    ['required_photo_types',           '["storefront","inside_salon","activity"]',                                 'Mandatory photo types for visit completion'],
    ['optional_photo_types',           '["additional"]',                                                           'Optional photo types allowed'],
    ['salon_types',                    '["Hair Salon","Beauty Parlour","Unisex Salon","Spa & Salon","Barber Shop"]', 'Valid salon type options for dropdown'],
    ['product_categories',             '["oil","display","marketing"]',                                            'Valid product category options'],
    ['late_threshold_time',            '09:30',                                                                    'Attendance late cutoff time in IST (HH:MM)'],
    ['max_offline_queue_size',         '50',                                                                       'Max offline queue items before force-sync warning'],
    ['incomplete_visit_timeout_hours', '4',                                                                        'Hours before in_progress visit is auto-marked incomplete'],
    ['allow_gallery_uploads',         'false',                                                                     'Allow photos uploaded from gallery (bypasses EXIF camera check)'],
  ];
  for (const [key, value, desc] of configKeys) {
    await execute(
      'INSERT IGNORE INTO app_config (config_key, config_value, description) VALUES (?, ?, ?)',
      [key, value, desc]
    );
  }
  console.log('Inserted all 15 app_config keys');

  console.log('\nSeed data inserted successfully.');
  console.log('Admin login:     ADMIN001 / admin123');
  console.log('Manager login:   MGR001   / manager123');
  console.log('Sales rep login: EMP001   / password');
  console.log('Sales rep login: EMP002   / password');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
