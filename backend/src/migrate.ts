// Run once: npx tsx src/migrate.ts
import { execute, pool } from './db';

async function migrate() {
  const stmts: string[] = [
    // Phase 2A — Fraud Detection columns
    `ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS phash         VARCHAR(64)  NULL AFTER gps_accuracy`,
    `ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS is_duplicate  TINYINT(1)   NOT NULL DEFAULT 0 AFTER phash`,
    `ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS duplicate_of  VARCHAR(36)  NULL AFTER is_duplicate`,
    `ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS validation_flags JSON       NULL AFTER duplicate_of`,
    `ALTER TABLE visits ADD COLUMN IF NOT EXISTS validation_flags JSON NULL AFTER synced_at`,
    `ALTER TABLE visits ADD COLUMN IF NOT EXISTS fraud_score      INT  NOT NULL DEFAULT 0 AFTER validation_flags`,

    // Phase 2A — App config table
    `CREATE TABLE IF NOT EXISTS app_config (
      config_key   VARCHAR(100)  NOT NULL,
      config_value VARCHAR(500)  NOT NULL,
      description  VARCHAR(300)  NULL,
      updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (config_key)
    ) ENGINE=InnoDB`,

    // Phase 2A — Default config values
    `INSERT INTO app_config (config_key, config_value, description) VALUES
      ('gps_accuracy_threshold_m', '30',  'Max GPS accuracy meters to pass validation'),
      ('gps_mismatch_threshold_m', '100', 'Max distance between visit GPS and photo GPS'),
      ('duplicate_hash_threshold', '10',  'Max Hamming distance for duplicate photo detection'),
      ('max_travel_speed_kmh',     '40',  'Max plausible speed km/h between consecutive visits'),
      ('required_photo_count',     '3',   'Minimum photos required to complete a visit'),
      ('otp_expiry_minutes',       '5',   'OTP expiry in minutes'),
      ('otp_max_attempts',         '3',   'Max OTP verification attempts before invalidation')
    ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,

    // Phase 2B — Device binding columns
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS current_device_id     VARCHAR(200) NULL AFTER mobile_number`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS device_registered_at  DATETIME     NULL AFTER current_device_id`,

    // Phase 2B — Audit log table
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id          VARCHAR(36)  NOT NULL DEFAULT (UUID()),
      actor_id    VARCHAR(36)  NOT NULL,
      actor_role  VARCHAR(20)  NOT NULL,
      action      VARCHAR(100) NOT NULL,
      target_type VARCHAR(50)  NULL,
      target_id   VARCHAR(36)  NULL,
      details     JSON         NULL,
      ip_address  VARCHAR(45)  NULL,
      created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_actor  (actor_id),
      KEY idx_action (action),
      KEY idx_created (created_at)
    ) ENGINE=InnoDB`,

    // Phase 3A — Push notification token
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token VARCHAR(300) NULL AFTER device_registered_at`,

    // Phase 5 — Dynamic Salon Columns
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS pin_code   CHAR(6)      NULL AFTER address`,
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS salon_type VARCHAR(100) NULL AFTER pin_code`,
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS gps_coords VARCHAR(50)  NULL AFTER salon_type`,
    `INSERT INTO app_config (config_key, config_value, description) VALUES
      ('salon_types', '["Hair Salon","Beauty Parlour","Unisex Salon","Spa & Salon","Barber Shop"]', 'Valid salon type options for dropdown'),
      ('product_categories', '["oil","display","marketing"]', 'Valid product category options')
    ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,

    // Phase 6 — Salon Promoter Assignment
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS assigned_promoter_id VARCHAR(36) NULL AFTER gps_coords`,

    // Phase 7 — Salon city and email
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS email VARCHAR(100) NULL AFTER phone`,
    `ALTER TABLE salons ADD COLUMN IF NOT EXISTS city  VARCHAR(100) NULL AFTER address`,
  ];

  for (const sql of stmts) {
    const label = sql.slice(0, 70).replace(/\s+/g, ' ').trim();
    try {
      await execute(sql, []);
      console.log(`  OK  ${label}`);
    } catch (err: any) {
      console.error(`  ERR ${label}\n      ${err.message}`);
    }
  }

  console.log('\nMigration complete.');
  await pool.end();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
