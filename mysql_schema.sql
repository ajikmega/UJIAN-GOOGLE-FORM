-- ============================================================================
-- SKEMA DATABASE MYSQL / MARIADB UNTUK SISTEM CBT ASESMEN SEKOLAH
-- Kompatibel dengan phpMyAdmin di Hostinger & cPanel
-- ============================================================================
-- Cara Import di phpMyAdmin:
-- 1. Buat database baru di hPanel Hostinger / cPanel (MySQL Databases)
-- 2. Buka phpMyAdmin -> Pilih database yang baru dibuat
-- 3. Klik tab "Import" -> Pilih file mysql_schema.sql ini -> Klik "Go / Kirim"
-- ============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+07:00";

-- 1. Tabel Tingkat Kelas
CREATE TABLE IF NOT EXISTS `cbt_classes` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `code` VARCHAR(32) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Kompetensi Keahlian / Jurusan
CREATE TABLE IF NOT EXISTS `cbt_majors` (
  `id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(32) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Jadwal / Mata Pelajaran Ujian Aktif
CREATE TABLE IF NOT EXISTS `cbt_exams` (
  `id` VARCHAR(64) NOT NULL,
  `class_level` VARCHAR(32) NOT NULL DEFAULT 'X',
  `major_id` VARCHAR(64) NOT NULL DEFAULT '',
  `subject` VARCHAR(255) NOT NULL,
  `duration_minutes` INT NOT NULL DEFAULT 90,
  `token_required` TINYINT(1) NOT NULL DEFAULT 1,
  `token_value` VARCHAR(64) NOT NULL DEFAULT '',
  `redirect_url` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `exam_date` VARCHAR(20) NOT NULL DEFAULT '',
  `target_classes` LONGTEXT NULL,
  `target_majors` LONGTEXT NULL,
  `sessions` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_exam_date` (`exam_date`),
  KEY `idx_exam_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Bank Soal (Template Link Google Form)
CREATE TABLE IF NOT EXISTS `cbt_templates` (
  `id` VARCHAR(64) NOT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `duration_minutes` INT NOT NULL DEFAULT 90,
  `redirect_url` TEXT NOT NULL,
  `target_classes` LONGTEXT NULL,
  `target_majors` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Pengaturan Utama Aplikasi
CREATE TABLE IF NOT EXISTS `cbt_settings` (
  `id` VARCHAR(64) NOT NULL,
  `school_name` VARCHAR(255) NOT NULL DEFAULT 'SMK MUHAMMADIYAH KALIBAWANG',
  `academic_year` VARCHAR(64) NOT NULL DEFAULT 'TP 2025/2026',
  `is_system_online` TINYINT(1) NOT NULL DEFAULT 1,
  `admin_password` VARCHAR(255) NOT NULL DEFAULT 'admin',
  `exam_name_short` VARCHAR(100) NOT NULL DEFAULT 'CBT ASAT',
  `exam_name_long` VARCHAR(255) NOT NULL DEFAULT 'ASESMEN SUMATIF AKHIR TAHUN',
  `logo_url` LONGTEXT NULL,
  `session_tokens` LONGTEXT NULL,
  `session_tokens_required` LONGTEXT NULL,
  `custom_sessions` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tabel Sesi Ujian
CREATE TABLE IF NOT EXISTS `cbt_sessions` (
  `id` INT NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `time_range` VARCHAR(100) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tabel Matriks Jadwal Resmi
CREATE TABLE IF NOT EXISTS `cbt_schedules` (
  `id` VARCHAR(64) NOT NULL,
  `no` INT NOT NULL DEFAULT 1,
  `day` VARCHAR(50) NOT NULL DEFAULT '',
  `date` VARCHAR(20) NOT NULL DEFAULT '',
  `date_display` VARCHAR(50) NOT NULL DEFAULT '',
  `time` VARCHAR(50) NOT NULL DEFAULT '',
  `subjects_json` LONGTEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Tabel Checklist Jadwal & Konfigurasi Token Sesi
CREATE TABLE IF NOT EXISTS `cbt_checklists` (
  `id` VARCHAR(64) NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DATA AWAL BAWAAN (Aman jika dijalankan ulang)
-- ============================================================================

INSERT IGNORE INTO `cbt_settings` (
  `id`, `school_name`, `academic_year`, `is_system_online`, `admin_password`,
  `exam_name_short`, `exam_name_long`, `logo_url`,
  `session_tokens`, `session_tokens_required`, `custom_sessions`
) VALUES (
  'primary',
  'SMK MUHAMMADIYAH KALIBAWANG',
  'TP 2025/2026',
  1,
  'admin',
  'CBT ASAT',
  'ASESMEN SUMATIF AKHIR TAHUN',
  '',
  '{"1":"SESI1SMK","2":"SESI2SMK","3":"SESI3SMK","4":"SESI4SMK"}',
  '{"1":true,"2":true,"3":true,"4":true}',
  '[{"id":1,"name":"Sesi 1","time":"07:30 - 09:30"},{"id":2,"name":"Sesi 2","time":"09:45 - 11:45"},{"id":3,"name":"Sesi 3","time":"12:30 - 14:30"}]'
);

INSERT IGNORE INTO `cbt_checklists` (`id`, `payload_json`) VALUES
('primary', '[]'),
('session_tokens_config', '{"sessionTokens":{"1":"SESI1SMK","2":"SESI2SMK","3":"SESI3SMK","4":"SESI4SMK"},"sessionTokensRequired":{"1":true,"2":true,"3":true,"4":true},"sessionTokenModes":{"1":"manual","2":"manual","3":"manual","4":"manual"}}');
