-- Navratna Backend — MySQL Schema (Consolidated)
-- Engine: InnoDB, Charset: utf8mb4
-- All IDs: VARCHAR(36) UUID for offline-first compatibility
-- Last consolidated: 2026-03-24 (Phases 1-7 merged)

CREATE DATABASE IF NOT EXISTS navratna CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE navratna;

-- ─────────────────────────────────────────────────────────────────────────────
-- USERS — employees: sales reps, managers, admins
-- Auth: OTP for mobile users (mobile_number), password for admin panel
-- Device binding: first login locks to current_device_id; admin can reset
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id                    VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    employee_id           VARCHAR(20)  NOT NULL,
    name                  VARCHAR(100) NOT NULL,
    initials              VARCHAR(5)   NOT NULL,
    password_hash         VARCHAR(255) NOT NULL,
    role                  ENUM('sales_rep','admin','manager') NOT NULL DEFAULT 'sales_rep',
    phone                 VARCHAR(15)  NULL,
    mobile_number         VARCHAR(15)  NULL,                           -- OTP login target
    current_device_id     VARCHAR(200) NULL,                           -- Device binding
    device_registered_at  DATETIME     NULL,                           -- When device was first bound
    push_token            VARCHAR(300) NULL,                           -- Expo push notification token
    email                 VARCHAR(100) NULL,
    territory             VARCHAR(100) NULL,
    manager_name          VARCHAR(100) NULL,
    manager_id            VARCHAR(20)  NULL,                           -- FK to employee_id of manager
    join_date             DATE         NULL,
    avatar_path           VARCHAR(500) NULL,
    daily_target          INT          NOT NULL DEFAULT 5,
    is_active             TINYINT(1)   NOT NULL DEFAULT 1,
    created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_employee_id (employee_id),
    UNIQUE KEY uq_mobile (mobile_number)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- REFRESH TOKENS — JWT rotation (30-day expiry, single-use)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id         VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    user_id    VARCHAR(36)  NOT NULL,
    token      VARCHAR(512) NOT NULL,
    expires_at DATETIME     NOT NULL,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_token (token),
    KEY idx_user_id (user_id),
    CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- OTP TOKENS — SMS OTP for mobile login (bcrypt hashed, max 3 attempts)
-- ─────────────────────────────────────────────────────────────────────────────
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

-- ─────────────────────────────────────────────────────────────────────────────
-- SALONS — salon/parlor locations visited by promoters
-- assigned_promoter_id: default promoter responsible for this salon
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS salons (
    id                    VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    name                  VARCHAR(150) NOT NULL,
    owner_name            VARCHAR(100) NULL,
    phone                 VARCHAR(15)  NULL,
    email                 VARCHAR(100) NULL,
    address               TEXT         NOT NULL,
    city                  VARCHAR(100) NULL,
    pin_code              CHAR(6)      NULL,
    salon_type            VARCHAR(100) NULL,                           -- Validated against app_config salon_types
    gps_coords            VARCHAR(50)  NULL,
    assigned_promoter_id  VARCHAR(36)  NULL,                           -- Default promoter for this salon
    created_by            VARCHAR(36)  NOT NULL,
    is_active             TINYINT(1)   NOT NULL DEFAULT 1,
    created_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_created_by (created_by),
    CONSTRAINT fk_salon_user FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_salons_assigned_promoter FOREIGN KEY (assigned_promoter_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- PRODUCTS — product catalog with stock tracking
-- category validated against app_config product_categories
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
    id         VARCHAR(36)   NOT NULL DEFAULT (UUID()),
    name       VARCHAR(150)  NOT NULL,
    sku        VARCHAR(50)   NOT NULL,
    brand      VARCHAR(100)  NOT NULL,
    unit       VARCHAR(30)   NOT NULL,
    category   VARCHAR(100)  NOT NULL,
    price      DECIMAL(10,2) NOT NULL,
    stock      INT           NOT NULL DEFAULT 0,
    is_free    TINYINT(1)    NOT NULL DEFAULT 0,
    icon       VARCHAR(10)   NULL,
    is_active  TINYINT(1)    NOT NULL DEFAULT 1,
    created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_sku (sku),
    KEY idx_category (category)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- VISITS — GPS-verified salon visit records
-- validation_flags: JSON array of fraud/quality flag strings
-- fraud_score: cumulative score from fraudDetection.ts checks
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS visits (
    id               VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    salon_id         VARCHAR(36)  NOT NULL,
    user_id          VARCHAR(36)  NOT NULL,
    status           ENUM('assigned','in_progress','completed','synced','pending','failed','incomplete')
                                  NOT NULL DEFAULT 'assigned',
    visit_date       DATE         NOT NULL,
    start_time       DATETIME     NULL,
    end_time         DATETIME     NULL,
    duration_min     INT          NULL,
    gps_coords       VARCHAR(50)  NULL,
    gps_accuracy     DECIMAL(8,2) NULL,
    notes            TEXT         NULL,
    order_id         VARCHAR(36)  NULL,
    synced_at        DATETIME     NULL,                                -- Set on completion; triggers immutability
    validation_flags JSON         NULL,                                -- ["LOW_GPS_ACCURACY","DUPLICATE_PHOTO",...]
    fraud_score      INT          NOT NULL DEFAULT 0,                  -- Sum of triggered check scores
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_user_date (user_id, visit_date),
    KEY idx_salon (salon_id),
    KEY idx_status (status),
    CONSTRAINT fk_visit_salon FOREIGN KEY (salon_id) REFERENCES salons(id),
    CONSTRAINT fk_visit_user  FOREIGN KEY (user_id)  REFERENCES users(id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- VISIT PHOTOS — photo evidence with EXIF, perceptual hash, fraud flags
-- phash: 16-bit perceptual hash for duplicate detection
-- validation_flags: ["no_camera_exif","low_resolution","DUPLICATE_PHOTO",...]
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS visit_photos (
    id               VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    visit_id         VARCHAR(36)  NOT NULL,
    user_id          VARCHAR(36)  NULL,
    file_path        VARCHAR(500) NOT NULL,
    uri              VARCHAR(500) NOT NULL,
    photo_type       ENUM('storefront','inside_salon','activity','additional') NOT NULL,
    gps_coords       VARCHAR(50)  NULL,
    geo_tagged       TINYINT(1)   NOT NULL DEFAULT 0,
    taken_at         DATETIME     NOT NULL,
    device_id        VARCHAR(100) NULL,                                -- Device UUID that captured the photo
    gps_accuracy     DECIMAL(8,2) NULL,                                -- GPS accuracy in meters at capture time
    phash            VARCHAR(64)  NULL,                                -- Perceptual hash for duplicate detection
    is_duplicate     TINYINT(1)   NOT NULL DEFAULT 0,
    duplicate_of     VARCHAR(36)  NULL,                                -- ID of the original photo if duplicate
    validation_flags JSON         NULL,                                -- Quality/fraud flags per photo
    camera_make      VARCHAR(100) NULL,                                -- EXIF camera manufacturer
    camera_model     VARCHAR(100) NULL,                                -- EXIF camera model
    exif_datetime    VARCHAR(50)  NULL,                                -- EXIF DateTimeOriginal
    created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_visit (visit_id),
    CONSTRAINT fk_photo_visit FOREIGN KEY (visit_id) REFERENCES visits(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- ORDERS — transactional product orders with row-level stock locking
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
    id         VARCHAR(36)   NOT NULL DEFAULT (UUID()),
    salon_id   VARCHAR(36)   NOT NULL,
    user_id    VARCHAR(36)   NOT NULL,
    total      DECIMAL(10,2) NOT NULL DEFAULT 0,
    status     ENUM('placed','confirmed','fulfilled','cancelled') NOT NULL DEFAULT 'placed',
    synced_at  DATETIME      NULL,
    created_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_user (user_id),
    KEY idx_salon (salon_id),
    CONSTRAINT fk_order_salon FOREIGN KEY (salon_id) REFERENCES salons(id),
    CONSTRAINT fk_order_user  FOREIGN KEY (user_id)  REFERENCES users(id)
) ENGINE=InnoDB;

-- ORDER ITEMS
CREATE TABLE IF NOT EXISTS order_items (
    id           VARCHAR(36)   NOT NULL DEFAULT (UUID()),
    order_id     VARCHAR(36)   NOT NULL,
    product_id   VARCHAR(36)   NOT NULL,
    product_name VARCHAR(150)  NOT NULL,
    sku          VARCHAR(50)   NOT NULL,
    price        DECIMAL(10,2) NOT NULL,
    quantity     INT           NOT NULL,
    PRIMARY KEY (id),
    KEY idx_order (order_id),
    CONSTRAINT fk_oi_order   FOREIGN KEY (order_id)   REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- ATTENDANCE — daily check-in/out with GPS and status
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS attendance (
    id           VARCHAR(36) NOT NULL DEFAULT (UUID()),
    user_id      VARCHAR(36) NOT NULL,
    attend_date  DATE        NOT NULL,
    status       ENUM('present','absent','late','holiday') NOT NULL DEFAULT 'absent',
    check_in_at  DATETIME    NULL,
    check_out_at DATETIME    NULL,
    check_in_gps VARCHAR(50) NULL,
    created_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_user_date (user_id, attend_date),
    KEY idx_user_month (user_id, attend_date),
    CONSTRAINT fk_attend_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- NOTIFICATIONS — in-app push notifications
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
    id         VARCHAR(36)  NOT NULL DEFAULT (UUID()),
    user_id    VARCHAR(36)  NOT NULL,
    type       ENUM('visit','order','sync','reminder') NOT NULL,
    title      VARCHAR(200) NOT NULL,
    body       TEXT         NOT NULL,
    is_read    TINYINT(1)   NOT NULL DEFAULT 0,
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_user_read (user_id, is_read),
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- VISIT ASSIGNMENTS — admin assigns salons to promoters per day
-- visit_id: linked when promoter starts the visit
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS visit_assignments (
    id            VARCHAR(36) NOT NULL DEFAULT (UUID()),
    user_id       VARCHAR(36) NOT NULL,
    salon_id      VARCHAR(36) NOT NULL,
    assigned_date DATE        NOT NULL,
    visit_id      VARCHAR(36) NULL,
    assigned_by   VARCHAR(36) NOT NULL,
    created_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_assign (user_id, salon_id, assigned_date),
    KEY idx_user_date (user_id, assigned_date),
    CONSTRAINT fk_va_user  FOREIGN KEY (user_id)    REFERENCES users(id),
    CONSTRAINT fk_va_salon FOREIGN KEY (salon_id)    REFERENCES salons(id),
    CONSTRAINT fk_va_by    FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- USER SETTINGS — per-user preferences (sync frequency, language, etc.)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_settings (
    user_id       VARCHAR(36)  NOT NULL,
    setting_key   VARCHAR(50)  NOT NULL,
    setting_value VARCHAR(200) NOT NULL,
    PRIMARY KEY (user_id, setting_key),
    CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ─────────────────────────────────────────────────────────────────────────────
-- AUDIT LOGS — security audit trail for sensitive actions
-- ─────────────────────────────────────────────────────────────────────────────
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

-- ─────────────────────────────────────────────────────────────────────────────
-- APP CONFIG — server-driven configuration (15 keys)
-- Mobile app fetches via GET /config/mobile; admin manages via Settings page
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS app_config (
    config_key   VARCHAR(100)  NOT NULL,
    config_value VARCHAR(500)  NOT NULL,
    description  VARCHAR(300)  NULL,
    updated_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (config_key)
) ENGINE=InnoDB;

-- All 15 app_config keys — safe to re-run (INSERT IGNORE)
INSERT IGNORE INTO app_config (config_key, config_value, description) VALUES
('gps_accuracy_threshold_m',       '30',                                                                      'Max GPS accuracy meters to pass validation'),
('gps_mismatch_threshold_m',       '100',                                                                     'Max distance between visit GPS and photo GPS'),
('duplicate_hash_threshold',       '10',                                                                      'Max Hamming distance for duplicate photo detection'),
('max_travel_speed_kmh',           '40',                                                                      'Max plausible speed km/h between consecutive visits'),
('required_photo_count',           '3',                                                                       'Minimum photos required to complete a visit'),
('otp_expiry_minutes',             '5',                                                                       'OTP expiry in minutes'),
('otp_max_attempts',               '3',                                                                       'Max OTP verification attempts before invalidation'),
('required_photo_types',           '["storefront","inside_salon","activity"]',                                 'Mandatory photo types for visit completion'),
('optional_photo_types',           '["additional"]',                                                           'Optional photo types allowed'),
('salon_types',                    '["Hair Salon","Beauty Parlour","Unisex Salon","Spa & Salon","Barber Shop"]', 'Valid salon type options for dropdown'),
('product_categories',             '["oil","display","marketing"]',                                            'Valid product category options'),
('late_threshold_time',            '09:30',                                                                    'Attendance late cutoff time in IST (HH:MM)'),
('max_offline_queue_size',         '50',                                                                       'Max offline queue items before force-sync warning'),
('incomplete_visit_timeout_hours', '4',                                                                        'Hours before in_progress visit is auto-marked incomplete'),
('allow_gallery_uploads',          'false',                                                                    'Allow photos uploaded from gallery (bypasses EXIF camera check)');

-- ─────────────────────────────────────────────────────────────────────────────
-- SEED: Products (Navratna product catalog)
-- Uses INSERT IGNORE to be safe for re-runs
-- ─────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO products (id, name, sku, brand, unit, category, price, stock, icon) VALUES
(UUID(), 'Hair Oil - Coconut',      'NAV-OIL-001', 'Navratna Gold',  '200ml', 'oil',       250.00, 500, NULL),
(UUID(), 'Hair Oil - Almond',       'NAV-OIL-002', 'Navratna Gold',  '200ml', 'oil',       280.00, 300, NULL),
(UUID(), 'Cool Talc Powder',        'NAV-TAL-001', 'Navratna',       '300g',  'marketing', 150.00, 400, NULL),
(UUID(), 'Hair Gel - Strong Hold',  'NAV-GEL-001', 'Navratna Style', '150g',  'display',   180.00, 200, NULL),
(UUID(), 'Shampoo - Anti-Dandruff', 'NAV-SHP-001', 'Navratna Care',  '400ml', 'display',   320.00, 150, NULL),
(UUID(), 'Conditioner - Silk',      'NAV-CON-001', 'Navratna Care',  '300ml', 'display',   350.00, 120, NULL),
(UUID(), 'Hair Serum',              'NAV-SER-001', 'Navratna Gold',  '100ml', 'oil',       450.00,  80, NULL),
(UUID(), 'Body Lotion',             'NAV-LOT-001', 'Navratna Care',  '250ml', 'marketing', 220.00, 250, NULL);

-- ─────────────────────────────────────────────────────────────────────────────
-- LEGACY MIGRATIONS (safe to re-run — all use IF NOT EXISTS / IF EXISTS)
-- Kept for existing databases that need column additions.
-- Fresh installs: all columns are already in CREATE TABLE above.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile_number VARCHAR(15) UNIQUE AFTER phone;
ALTER TABLE users ADD COLUMN IF NOT EXISTS current_device_id VARCHAR(200) NULL AFTER mobile_number;
ALTER TABLE users ADD COLUMN IF NOT EXISTS device_registered_at DATETIME NULL AFTER current_device_id;
ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token VARCHAR(300) NULL AFTER device_registered_at;

ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS device_id VARCHAR(100) AFTER taken_at;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS gps_accuracy DECIMAL(8,2) AFTER device_id;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS phash VARCHAR(64) NULL AFTER gps_accuracy;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS is_duplicate TINYINT(1) NOT NULL DEFAULT 0 AFTER phash;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS duplicate_of VARCHAR(36) NULL AFTER is_duplicate;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS validation_flags JSON NULL AFTER duplicate_of;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS camera_make VARCHAR(100) NULL AFTER validation_flags;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS camera_model VARCHAR(100) NULL AFTER camera_make;
ALTER TABLE visit_photos ADD COLUMN IF NOT EXISTS exif_datetime VARCHAR(50) NULL AFTER camera_model;

ALTER TABLE visits ADD COLUMN IF NOT EXISTS validation_flags JSON NULL AFTER synced_at;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS fraud_score INT NOT NULL DEFAULT 0 AFTER validation_flags;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS status ENUM('placed','confirmed','fulfilled','cancelled') NOT NULL DEFAULT 'placed' AFTER total;

ALTER TABLE salons ADD COLUMN IF NOT EXISTS assigned_promoter_id VARCHAR(36) NULL AFTER gps_coords;
ALTER TABLE salons ADD COLUMN IF NOT EXISTS email VARCHAR(100) NULL AFTER phone;
ALTER TABLE salons ADD COLUMN IF NOT EXISTS city VARCHAR(100) NULL AFTER address;
