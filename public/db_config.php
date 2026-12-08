<?php
/**
 * Konfigurasi Koneksi Database MySQL untuk Hostinger / cPanel
 * -----------------------------------------------------------
 * Ubah nilai di bawah ini sesuai dengan Database MySQL yang Anda buat
 * di hPanel Hostinger atau cPanel -> MySQL Databases.
 */

if (basename($_SERVER['PHP_SELF'] ?? '') === 'db_config.php') {
    http_response_code(403);
    exit('Akses langsung ditolak.');
}

define('DB_HOST', 'localhost');          // Umumnya 'localhost' di Hostinger & cPanel
define('DB_PORT', '3306');               // Port standar MySQL
define('DB_NAME', 'u123456789_cbt');     // GANTI dengan Nama Database MySQL Anda
define('DB_USER', 'u123456789_admin');   // GANTI dengan Username Database MySQL Anda
define('DB_PASS', 'password_database');  // GANTI dengan Password Database MySQL Anda
define('DB_CHARSET', 'utf8mb4');
