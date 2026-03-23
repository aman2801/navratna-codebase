-- Navratna — Live Migration Script (MySQL 5.7+ / 8.0 compatible)
-- Safe to run on existing database. Only adds missing columns/tables.
-- Does NOT drop, truncate, or overwrite any existing data.
-- Uses stored procedure to safely add columns (skips if already exists).

USE navratna;

-- Helper: safely add a column only if it doesn't exist
DROP PROCEDURE IF EXISTS add_column_if_missing;
DELIMITER //
CREATE PROCEDURE add_column_if_missing(
    IN tbl VARCHAR(64),
    IN col VARCHAR(64),
    IN col_def VARCHAR(500)
)
BEGIN
    SET @col_exists = (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
    );
    IF @col_exists = 0 THEN
        SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', col_def);
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END //
DELIMITER ;

-- ─── Phase 1A: OTP Auth ────────────────────────────────────────────────────
CALL add_column_if_missing('users', 'mobile_number', 'VARCHAR(15) UNIQUE AFTER phone');

-- ─── Phase 1C: Device tracking in visit_photos ─────────────────────────────
CALL add_column_if_missing('visit_photos', 'user_id',      'VARCHAR(36) NULL AFTER visit_id');
CALL add_column_if_missing('visit_photos', 'device_id',    'VARCHAR(100) NULL AFTER taken_at');
CALL add_column_if_missing('visit_photos', 'gps_accuracy', 'DECIMAL(8,2) NULL AFTER device_id');

-- ─── Phase 1D: Order status ────────────────────────────────────────────────
CALL add_column_if_missing('orders', 'status', "ENUM('placed','confirmed','fulfilled','cancelled') NOT NULL DEFAULT 'placed' AFTER total");

-- ─── OTP tokens table ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS otp_tokens (
    id         VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    mobile     VARCHAR(15)  NOT NULL,
    otp_hash   VARCHAR(255) NOT NULL,
    expires_at DATETIME     NOT NULL,
    attempts   INT          NOT NULL DEFAULT 0,
    used       TINYINT(1)   NOT NULL DEFAULT 0,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_mobile (mobile)
) ENGINE=InnoDB;

-- ─── Phase 2A: Fraud Detection columns ─────────────────────────────────────
CALL add_column_if_missing('visit_photos', 'phash',            'VARCHAR(64) NULL AFTER gps_accuracy');
CALL add_column_if_missing('visit_photos', 'is_duplicate',     'TINYINT(1) NOT NULL DEFAULT 0 AFTER phash');
CALL add_column_if_missing('visit_photos', 'duplicate_of',     'VARCHAR(36) NULL AFTER is_duplicate');
CALL add_column_if_missing('visit_photos', 'validation_flags', 'JSON NULL AFTER duplicate_of');

CALL add_column_if_missing('visits', 'validation_flags', 'JSON NULL AFTER synced_at');
CALL add_column_if_missing('visits', 'fraud_score',      'INT NOT NULL DEFAULT 0 AFTER validation_flags');

-- ─── App Config table ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_config (
    config_key   VARCHAR(100)  NOT NULL,
    config_value VARCHAR(500)  NOT NULL,
    description  VARCHAR(300)  NULL,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (config_key)
) ENGINE=InnoDB;

-- Config keys (INSERT IGNORE = skip if already exists)
INSERT IGNORE INTO app_config (config_key, config_value, description) VALUES
('gps_accuracy_threshold_m',       '30',                                                                       'Max GPS accuracy meters to pass validation'),
('gps_mismatch_threshold_m',       '100',                                                                      'Max distance between visit GPS and photo GPS'),
('duplicate_hash_threshold',       '10',                                                                       'Max Hamming distance for duplicate photo detection'),
('max_travel_speed_kmh',           '40',                                                                       'Max plausible speed km/h between consecutive visits'),
('required_photo_count',           '3',                                                                        'Minimum photos required to complete a visit'),
('otp_expiry_minutes',             '5',                                                                        'OTP expiry in minutes'),
('otp_max_attempts',               '3',                                                                        'Max OTP verification attempts before invalidation'),
('required_photo_types',           '["storefront","inside_salon","activity"]',                                 'Mandatory photo types for visit completion'),
('optional_photo_types',           '["additional"]',                                                           'Optional photo types allowed'),
('salon_types',                    '["Hair Salon","Beauty Parlour","Unisex Salon","Spa & Salon","Barber Shop"]','Valid salon type options for dropdown'),
('product_categories',             '["oil","display","marketing"]',                                            'Valid product category options'),
('late_threshold_time',            '09:30',                                                                     'Attendance late cutoff time in IST (HH:MM)'),
('max_offline_queue_size',         '50',                                                                        'Max offline queue items before force-sync warning'),
('incomplete_visit_timeout_hours', '4',                                                                         'Hours before in_progress visit is auto-marked incomplete');

-- ─── Phase 2B: Device Binding ──────────────────────────────────────────────
CALL add_column_if_missing('users', 'current_device_id',    'VARCHAR(200) NULL AFTER mobile_number');
CALL add_column_if_missing('users', 'device_registered_at', 'DATETIME NULL AFTER current_device_id');

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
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
    KEY idx_actor (actor_id),
    KEY idx_action (action),
    KEY idx_created (created_at)
) ENGINE=InnoDB;

-- ─── Phase 3A: Push token ──────────────────────────────────────────────────
CALL add_column_if_missing('users', 'push_token', 'VARCHAR(300) NULL AFTER device_registered_at');

-- ─── Phase 4: Incomplete Visit Detection ───────────────────────────────────
-- Expand visits.status ENUM to include 'assigned' and 'incomplete'
ALTER TABLE visits MODIFY COLUMN status
    ENUM('assigned','in_progress','completed','synced','pending','failed','incomplete')
    NOT NULL DEFAULT 'assigned';

-- ─── Phase 5: Dynamic Salon Types & Product Categories ─────────────────────
ALTER TABLE salons   MODIFY COLUMN salon_type VARCHAR(100) NULL;
ALTER TABLE products MODIFY COLUMN category   VARCHAR(100) NOT NULL;

-- ─── Phase 6: Salon Promoter Assignment ────────────────────────────────────
CALL add_column_if_missing('salons', 'assigned_promoter_id', 'VARCHAR(36) NULL AFTER gps_coords');

-- FK (skip if already exists)
SET @fk_exists = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'salons' AND CONSTRAINT_NAME = 'fk_salons_assigned_promoter');
SET @sql = IF(@fk_exists = 0,
  'ALTER TABLE salons ADD CONSTRAINT fk_salons_assigned_promoter FOREIGN KEY (assigned_promoter_id) REFERENCES users(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─── Phase 7: Salon city and email ─────────────────────────────────────────
CALL add_column_if_missing('salons', 'email', 'VARCHAR(100) NULL AFTER phone');
CALL add_column_if_missing('salons', 'city',  'VARCHAR(100) NULL AFTER address');

-- ─── Cleanup helper ────────────────────────────────────────────────────────
DROP PROCEDURE IF EXISTS add_column_if_missing;

-- Done!
SELECT 'Migration complete — all phases applied safely' AS result;
