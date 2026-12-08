<?php
/**
 * API Backend PHP + PDO MySQL untuk Portal CBT Asesmen Sekolah
 * Kompatibel dengan Shared Hosting Hostinger & cPanel (PHP 7.4 / 8.x + MySQL/MariaDB)
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/db_config.php';

function sendJson($data, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function getJsonBody() {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getPdo() {
    static $pdo = null;
    if ($pdo !== null) return $pdo;

    $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];
    $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    return $pdo;
}

function cleanSchoolName($name) {
    $raw = $name ?: 'SMK MUHAMMADIYAH KALIBAWANG';
    $raw = str_ireplace('SMK MUHAMMADIYAH KALIBAWANG 1', 'SMK MUHAMMADIYAH KALIBAWANG', $raw);
    return $raw;
}

function decodeJsonField($val, $fallback) {
    if ($val === null || $val === '') return $fallback;
    $decoded = json_decode($val, true);
    return is_array($decoded) ? $decoded : $fallback;
}

function fetchClasses(PDO $pdo) {
    $stmt = $pdo->query("SELECT id, name, code FROM cbt_classes ORDER BY sort_order ASC, id ASC");
    return $stmt->fetchAll();
}

function fetchMajors(PDO $pdo) {
    $stmt = $pdo->query("SELECT id, code, name FROM cbt_majors ORDER BY sort_order ASC, id ASC");
    return $stmt->fetchAll();
}

function fetchExams(PDO $pdo) {
    $stmt = $pdo->query("SELECT * FROM cbt_exams ORDER BY exam_date ASC, subject ASC");
    $rows = $stmt->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => $row['id'],
            'classLevel' => $row['class_level'] ?: 'X',
            'majorId' => $row['major_id'] ?: '',
            'subject' => $row['subject'] ?: '',
            'durationMinutes' => (int)($row['duration_minutes'] ?: 90),
            'tokenRequired' => ((int)$row['token_required']) === 1,
            'tokenValue' => $row['token_value'] ?: '',
            'redirectUrl' => $row['redirect_url'] ?: '',
            'isActive' => ((int)$row['is_active']) === 1,
            'date' => $row['exam_date'] ?: '',
            'targetClasses' => decodeJsonField($row['target_classes'], []),
            'targetMajors' => decodeJsonField($row['target_majors'], []),
            'sessions' => array_map('intval', decodeJsonField($row['sessions'], [])),
        ];
    }
    return $result;
}

function fetchTemplates(PDO $pdo) {
    $stmt = $pdo->query("SELECT * FROM cbt_templates ORDER BY subject ASC");
    $rows = $stmt->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => $row['id'],
            'subject' => $row['subject'] ?: '',
            'durationMinutes' => (int)($row['duration_minutes'] ?: 90),
            'redirectUrl' => $row['redirect_url'] ?: '',
            'targetClasses' => decodeJsonField($row['target_classes'], []),
            'targetMajors' => decodeJsonField($row['target_majors'], []),
        ];
    }
    return $result;
}

function fetchSettings(PDO $pdo) {
    $stmt = $pdo->prepare("SELECT * FROM cbt_settings WHERE id = 'primary' LIMIT 1");
    $stmt->execute();
    $row = $stmt->fetch();
    if (!$row) return null;

    return [
        'schoolName' => cleanSchoolName($row['school_name']),
        'academicYear' => $row['academic_year'] ?: 'TP 2025/2026',
        'isSystemOnline' => ((int)$row['is_system_online']) === 1,
        'adminPassword' => $row['admin_password'] ?: 'admin',
        'examNameShort' => $row['exam_name_short'] ?: 'CBT ASAT',
        'examNameLong' => $row['exam_name_long'] ?: 'ASESMEN SUMATIF AKHIR TAHUN',
        'logoUrl' => $row['logo_url'] ?: '',
        'sessionTokens' => decodeJsonField($row['session_tokens'], new stdClass()),
        'sessionTokensRequired' => decodeJsonField($row['session_tokens_required'], new stdClass()),
        'customSessions' => decodeJsonField($row['custom_sessions'], null),
    ];
}

function fetchSessions(PDO $pdo) {
    $stmt = $pdo->query("SELECT id, name, time_range FROM cbt_sessions ORDER BY id ASC");
    $rows = $stmt->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => (int)$row['id'],
            'name' => $row['name'] ?: ('Sesi ' . $row['id']),
            'time' => $row['time_range'] ?: '',
        ];
    }
    return $result;
}

function fetchSchedules(PDO $pdo) {
    $stmt = $pdo->query("SELECT * FROM cbt_schedules ORDER BY sort_order ASC, no ASC, id ASC");
    $rows = $stmt->fetchAll();
    $result = [];
    foreach ($rows as $row) {
        $result[] = [
            'id' => $row['id'],
            'no' => (int)$row['no'],
            'day' => $row['day'],
            'date' => $row['date'],
            'dateDisplay' => $row['date_display'],
            'time' => $row['time'],
            'subjects' => decodeJsonField($row['subjects_json'], new stdClass()),
        ];
    }
    return $result;
}

function fetchChecklists(PDO $pdo) {
    $stmt = $pdo->prepare("SELECT payload_json FROM cbt_checklists WHERE id = 'primary' LIMIT 1");
    $stmt->execute();
    $row = $stmt->fetch();
    if (!$row) return new stdClass();
    $keys = decodeJsonField($row['payload_json'], []);
    $map = [];
    foreach ($keys as $k) {
        $map[$k] = true;
    }
    return empty($map) ? new stdClass() : $map;
}

function fetchSessionTokensConfig(PDO $pdo) {
    $stmt = $pdo->prepare("SELECT payload_json FROM cbt_checklists WHERE id = 'session_tokens_config' LIMIT 1");
    $stmt->execute();
    $row = $stmt->fetch();
    if (!$row) return null;
    $data = decodeJsonField($row['payload_json'], null);
    if (!$data) return null;
    return [
        'sessionTokens' => isset($data['sessionTokens']) ? $data['sessionTokens'] : new stdClass(),
        'sessionTokensRequired' => isset($data['sessionTokensRequired']) ? $data['sessionTokensRequired'] : new stdClass(),
        'sessionTokenModes' => isset($data['sessionTokenModes']) ? $data['sessionTokenModes'] : new stdClass(),
    ];
}

function getAutoTokenSecret() {
    return (defined('TOKEN_SECRET') ? TOKEN_SECRET : (DB_NAME . '|' . DB_PASS . '|CBT_AUTO_TOKEN_5M_V1'));
}

function computeAutoTokenForSlot($sessionId, $slot) {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 karakter jelas
    $len = strlen($alphabet);
    $hash = hash_hmac('sha256', $sessionId . ':' . $slot, getAutoTokenSecret(), true);
    $token = '';
    for ($i = 0; $i < 6; $i++) {
        $byte = ord($hash[$i]);
        $token .= $alphabet[$byte % $len];
    }
    return $token;
}

function getEffectiveSessionMode(PDO $pdo, $sessionId) {
    $config = fetchSessionTokensConfig($pdo);
    $modes = ($config && isset($config['sessionTokenModes']) && is_array($config['sessionTokenModes']))
        ? $config['sessionTokenModes']
        : [];
    $required = ($config && isset($config['sessionTokensRequired']) && is_array($config['sessionTokensRequired']))
        ? $config['sessionTokensRequired']
        : [];
    $tokens = ($config && isset($config['sessionTokens']) && is_array($config['sessionTokens']))
        ? $config['sessionTokens']
        : [];

    $key = (string)$sessionId;
    if (isset($modes[$key]) && in_array($modes[$key], ['manual', 'auto5m', 'none'], true)) {
        $mode = $modes[$key];
    } elseif (isset($required[$key]) && $required[$key] === false) {
        $mode = 'none';
    } else {
        $mode = 'manual';
    }

    $manualToken = isset($tokens[$key]) ? strtoupper(trim((string)$tokens[$key])) : '';
    return ['mode' => $mode, 'manualToken' => $manualToken];
}

function saveClassesData(PDO $pdo, array $classes) {
    $pdo->exec("DELETE FROM cbt_classes");
    $stmt = $pdo->prepare("INSERT INTO cbt_classes (id, name, code, sort_order) VALUES (?, ?, ?, ?)");
    foreach ($classes as $idx => $cls) {
        $stmt->execute([
            $cls['id'] ?? ('kelas-' . $idx),
            $cls['name'] ?? '',
            $cls['code'] ?? 'X',
            $idx
        ]);
    }
}

function saveMajorsData(PDO $pdo, array $majors) {
    $pdo->exec("DELETE FROM cbt_majors");
    $stmt = $pdo->prepare("INSERT INTO cbt_majors (id, code, name, sort_order) VALUES (?, ?, ?, ?)");
    foreach ($majors as $idx => $m) {
        $stmt->execute([
            $m['id'] ?? ('major-' . $idx),
            $m['code'] ?? '',
            $m['name'] ?? '',
            $idx
        ]);
    }
}

function saveExamsData(PDO $pdo, array $exams) {
    $pdo->exec("DELETE FROM cbt_exams");
    $stmt = $pdo->prepare("
        INSERT INTO cbt_exams (
            id, class_level, major_id, subject, duration_minutes,
            token_required, token_value, redirect_url, is_active,
            exam_date, target_classes, target_majors, sessions
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($exams as $e) {
        $stmt->execute([
            $e['id'] ?? uniqid('exam-'),
            $e['classLevel'] ?? 'X',
            $e['majorId'] ?? '',
            $e['subject'] ?? '',
            (int)($e['durationMinutes'] ?? 90),
            (!isset($e['tokenRequired']) || $e['tokenRequired']) ? 1 : 0,
            $e['tokenValue'] ?? '',
            $e['redirectUrl'] ?? '',
            (!isset($e['isActive']) || $e['isActive']) ? 1 : 0,
            $e['date'] ?? '',
            json_encode($e['targetClasses'] ?? []),
            json_encode($e['targetMajors'] ?? []),
            json_encode(array_values(array_map('intval', $e['sessions'] ?? []))),
        ]);
    }
}

function saveTemplatesData(PDO $pdo, array $templates) {
    $pdo->exec("DELETE FROM cbt_templates");
    $stmt = $pdo->prepare("
        INSERT INTO cbt_templates (
            id, subject, duration_minutes, redirect_url, target_classes, target_majors
        ) VALUES (?, ?, ?, ?, ?, ?)
    ");
    foreach ($templates as $t) {
        $stmt->execute([
            $t['id'] ?? uniqid('tpl-'),
            $t['subject'] ?? '',
            (int)($t['durationMinutes'] ?? 90),
            $t['redirectUrl'] ?? '',
            json_encode($t['targetClasses'] ?? []),
            json_encode($t['targetMajors'] ?? []),
        ]);
    }
}

function saveSessionsData(PDO $pdo, array $sessions) {
    $pdo->exec("DELETE FROM cbt_sessions");
    $stmt = $pdo->prepare("INSERT INTO cbt_sessions (id, name, time_range) VALUES (?, ?, ?)");
    foreach ($sessions as $s) {
        $stmt->execute([
            (int)($s['id'] ?? 1),
            $s['name'] ?? ('Sesi ' . ($s['id'] ?? 1)),
            $s['time'] ?? '',
        ]);
    }
}

function truncateField($value, $maxLen) {
    $str = trim((string)$value);
    if (function_exists('mb_substr')) {
        return mb_substr($str, 0, $maxLen, 'UTF-8');
    }
    return substr($str, 0, $maxLen);
}

function saveSettingsData(PDO $pdo, array $settings) {
    $isOnline = !array_key_exists('isSystemOnline', $settings)
        ? 1
        : (filter_var($settings['isSystemOnline'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0);

    $stmt = $pdo->prepare("
        INSERT INTO cbt_settings (
            id, school_name, academic_year, is_system_online, admin_password,
            exam_name_short, exam_name_long, logo_url,
            session_tokens, session_tokens_required, custom_sessions
        ) VALUES ('primary', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            school_name = VALUES(school_name),
            academic_year = VALUES(academic_year),
            is_system_online = VALUES(is_system_online),
            admin_password = VALUES(admin_password),
            exam_name_short = VALUES(exam_name_short),
            exam_name_long = VALUES(exam_name_long),
            logo_url = VALUES(logo_url),
            session_tokens = VALUES(session_tokens),
            session_tokens_required = VALUES(session_tokens_required),
            custom_sessions = VALUES(custom_sessions)
    ");
    $stmt->execute([
        truncateField(cleanSchoolName($settings['schoolName'] ?? 'SMK MUHAMMADIYAH KALIBAWANG'), 255),
        truncateField($settings['academicYear'] ?? 'TP 2025/2026', 64),
        $isOnline,
        truncateField($settings['adminPassword'] ?? 'admin', 255),
        truncateField($settings['examNameShort'] ?? 'CBT ASAT', 100),
        truncateField($settings['examNameLong'] ?? 'ASESMEN SUMATIF AKHIR TAHUN', 255),
        (string)($settings['logoUrl'] ?? ''),
        json_encode(!empty($settings['sessionTokens']) ? $settings['sessionTokens'] : new stdClass(), JSON_UNESCAPED_UNICODE),
        json_encode(!empty($settings['sessionTokensRequired']) ? $settings['sessionTokensRequired'] : new stdClass(), JSON_UNESCAPED_UNICODE),
        json_encode(isset($settings['customSessions']) && is_array($settings['customSessions']) ? $settings['customSessions'] : [], JSON_UNESCAPED_UNICODE),
    ]);

    if (isset($settings['customSessions']) && is_array($settings['customSessions'])) {
        saveSessionsData($pdo, $settings['customSessions']);
    }
}

function saveSchedulesData(PDO $pdo, array $schedules) {
    $pdo->exec("DELETE FROM cbt_schedules");
    $stmt = $pdo->prepare("
        INSERT INTO cbt_schedules (id, no, day, date, date_display, time, subjects_json, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ");
    foreach ($schedules as $idx => $s) {
        $stmt->execute([
            $s['id'] ?? uniqid('sch-'),
            (int)($s['no'] ?? ($idx + 1)),
            $s['day'] ?? '',
            $s['date'] ?? '',
            $s['dateDisplay'] ?? '',
            $s['time'] ?? '',
            json_encode($s['subjects'] ?? new stdClass(), JSON_UNESCAPED_UNICODE),
            $idx,
        ]);
    }
}

function saveChecklistsData(PDO $pdo, array $checkedSchedules) {
    $checkedKeys = [];
    foreach ($checkedSchedules as $key => $val) {
        if ($val) {
            $checkedKeys[] = (string)$key;
        }
    }
    $stmt = $pdo->prepare("
        INSERT INTO cbt_checklists (id, payload_json) VALUES ('primary', ?)
        ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)
    ");
    $stmt->execute([json_encode($checkedKeys)]);
}

function saveSessionTokensData(PDO $pdo, $sessionTokens, $sessionTokensRequired, $sessionTokenModes = null) {
    if ($sessionTokenModes === null) {
        $existing = fetchSessionTokensConfig($pdo);
        $sessionTokenModes = ($existing && isset($existing['sessionTokenModes'])) ? $existing['sessionTokenModes'] : [];
    }
    $payload = json_encode([
        'sessionTokens' => !empty($sessionTokens) ? $sessionTokens : new stdClass(),
        'sessionTokensRequired' => !empty($sessionTokensRequired) ? $sessionTokensRequired : new stdClass(),
        'sessionTokenModes' => !empty($sessionTokenModes) ? $sessionTokenModes : new stdClass(),
    ]);
    $stmt = $pdo->prepare("
        INSERT INTO cbt_checklists (id, payload_json) VALUES ('session_tokens_config', ?)
        ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)
    ");
    $stmt->execute([$payload]);
}

// ============================================================================
// ROUTER AKSI API
// ============================================================================
$action = $_GET['action'] ?? '';

try {
    $pdo = getPdo();

    switch ($action) {
        case 'ping':
            $requiredTables = ['cbt_classes', 'cbt_majors', 'cbt_exams', 'cbt_templates', 'cbt_settings', 'cbt_sessions', 'cbt_schedules', 'cbt_checklists'];
            $existing = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
            $missing = array_values(array_diff($requiredTables, $existing));

            if (count($missing) > 0) {
                sendJson([
                    'success' => false,
                    'connected' => true,
                    'tablesConfigured' => false,
                    'database' => DB_NAME,
                    'missingTables' => $missing,
                    'message' => 'MySQL terhubung, tetapi tabel belum di-import (' . implode(', ', $missing) . '). Silakan import mysql_schema.sql di phpMyAdmin.'
                ]);
            }

            sendJson([
                'success' => true,
                'connected' => true,
                'tablesConfigured' => true,
                'database' => DB_NAME,
                'message' => 'Koneksi ke database MySQL (' . DB_NAME . ') aktif & siap digunakan'
            ]);
            break;

        case 'load_all':
            sendJson([
                'success' => true,
                'classes' => fetchClasses($pdo),
                'majors' => fetchMajors($pdo),
                'exams' => fetchExams($pdo),
                'templates' => fetchTemplates($pdo),
                'settings' => fetchSettings($pdo),
                'sessions' => fetchSessions($pdo),
                'schedules' => fetchSchedules($pdo),
                'checklists' => fetchChecklists($pdo),
                'sessionTokens' => fetchSessionTokensConfig($pdo),
            ]);
            break;

        case 'save_classes':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveClassesData($pdo, $body['classes'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_majors':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveMajorsData($pdo, $body['majors'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_exams':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveExamsData($pdo, $body['exams'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_templates':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveTemplatesData($pdo, $body['templates'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_settings':
            $body = getJsonBody();
            if (empty($body['settings']) || !is_array($body['settings'])) {
                sendJson([
                    'success' => false,
                    'message' => 'Data pengaturan tidak diterima oleh server. Pastikan ukuran logo tidak terlalu besar dan koneksi stabil.'
                ], 200);
            }
            $pdo->beginTransaction();
            saveSettingsData($pdo, $body['settings']);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_sessions':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveSessionsData($pdo, $body['sessions'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'delete_session':
            $body = getJsonBody();
            $sessionId = (int)($body['sessionId'] ?? 0);
            $remainingSessions = $body['remainingSessions'] ?? [];
            $remainingTokens = $body['remainingTokens'] ?? [];
            $remainingRequired = $body['remainingRequired'] ?? [];
            $remainingModes = $body['remainingModes'] ?? null;
            $remainingExams = $body['remainingExams'] ?? null;

            $pdo->beginTransaction();
            $delStmt = $pdo->prepare("DELETE FROM cbt_sessions WHERE id = ?");
            $delStmt->execute([$sessionId]);
            saveSessionsData($pdo, $remainingSessions);

            $currentSettings = fetchSettings($pdo) ?: [];
            $currentSettings['customSessions'] = $remainingSessions;
            $currentSettings['sessionTokens'] = $remainingTokens;
            $currentSettings['sessionTokensRequired'] = $remainingRequired;
            if (is_array($remainingModes)) {
                $currentSettings['sessionTokenModes'] = $remainingModes;
            }
            saveSettingsData($pdo, $currentSettings);

            saveSessionTokensData($pdo, $remainingTokens, $remainingRequired, $remainingModes);

            if (is_array($remainingExams)) {
                saveExamsData($pdo, $remainingExams);
            }
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_session_tokens':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveSessionTokensData(
                $pdo,
                $body['sessionTokens'] ?? [],
                $body['sessionTokensRequired'] ?? [],
                $body['sessionTokenModes'] ?? null
            );
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'verify_token':
            $body = getJsonBody();
            $sessionId = (int)($body['sessionId'] ?? 1);
            $inputToken = strtoupper(trim((string)($body['token'] ?? '')));

            $info = getEffectiveSessionMode($pdo, $sessionId);
            $mode = $info['mode'];

            if ($mode === 'none') {
                sendJson(['success' => true, 'valid' => true, 'mode' => 'none']);
            } elseif ($mode === 'auto5m') {
                $now = time();
                $slot = (int)floor($now / 900);
                $expectedCurrent = computeAutoTokenForSlot($sessionId, $slot);
                $valid = ($inputToken !== '' && hash_equals($expectedCurrent, $inputToken));
                // Toleransi 15 detik di awal pergantian blok 15 menit
                if (!$valid && ($now % 900) < 15 && $slot > 0) {
                    $expectedPrev = computeAutoTokenForSlot($sessionId, $slot - 1);
                    $valid = ($inputToken !== '' && hash_equals($expectedPrev, $inputToken));
                }
                sendJson([
                    'success' => true,
                    'valid' => $valid,
                    'mode' => 'auto5m',
                    'remainingSeconds' => 900 - ($now % 900)
                ]);
            } else {
                $valid = ($inputToken !== '' && $info['manualToken'] !== '' && hash_equals($info['manualToken'], $inputToken));
                sendJson(['success' => true, 'valid' => $valid, 'mode' => 'manual']);
            }
            break;

        case 'get_auto_tokens':
            $body = getJsonBody();
            $adminPassword = (string)($body['adminPassword'] ?? '');
            $settings = fetchSettings($pdo);
            $expectedPassword = ($settings && isset($settings['adminPassword'])) ? (string)$settings['adminPassword'] : 'admin';

            if (!hash_equals($expectedPassword, $adminPassword)) {
                sendJson(['success' => false, 'message' => 'Akses ditolak: Password admin tidak cocok.'], 200);
            }

            $sessionIds = $body['sessionIds'] ?? [];
            if (!is_array($sessionIds) || empty($sessionIds)) {
                $sessions = fetchSessions($pdo);
                $sessionIds = array_map(function($s) { return (int)$s['id']; }, $sessions);
            }

            $now = time();
            $slot = (int)floor($now / 900);
            $remainingSeconds = 900 - ($now % 900);
            $tokens = [];
            foreach ($sessionIds as $sid) {
                $id = (int)$sid;
                if ($id > 0) {
                    $tokens[(string)$id] = computeAutoTokenForSlot($id, $slot);
                }
            }

            sendJson([
                'success' => true,
                'tokens' => !empty($tokens) ? $tokens : new stdClass(),
                'remainingSeconds' => $remainingSeconds,
                'serverTime' => $now,
                'slot' => $slot
            ]);
            break;

        case 'save_schedules':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveSchedulesData($pdo, $body['schedules'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'delete_schedule':
            $body = getJsonBody();
            $scheduleId = $body['scheduleId'] ?? '';
            $remainingSchedules = $body['remainingSchedules'] ?? [];
            $pdo->beginTransaction();
            $delStmt = $pdo->prepare("DELETE FROM cbt_schedules WHERE id = ?");
            $delStmt->execute([$scheduleId]);
            saveSchedulesData($pdo, $remainingSchedules);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'save_checklists':
            $body = getJsonBody();
            $pdo->beginTransaction();
            saveChecklistsData($pdo, $body['checkedSchedules'] ?? []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'push_all':
            $body = getJsonBody();
            $pdo->beginTransaction();
            if (isset($body['classes']) && is_array($body['classes'])) saveClassesData($pdo, $body['classes']);
            if (isset($body['majors']) && is_array($body['majors'])) saveMajorsData($pdo, $body['majors']);
            if (isset($body['exams']) && is_array($body['exams'])) saveExamsData($pdo, $body['exams']);
            if (isset($body['templates']) && is_array($body['templates'])) saveTemplatesData($pdo, $body['templates']);
            if (isset($body['settings']) && is_array($body['settings'])) saveSettingsData($pdo, $body['settings']);
            if (isset($body['sessions']) && is_array($body['sessions'])) saveSessionsData($pdo, $body['sessions']);
            if (isset($body['sessionTokens']) || isset($body['sessionTokensRequired']) || isset($body['sessionTokenModes'])) {
                saveSessionTokensData(
                    $pdo,
                    $body['sessionTokens'] ?? [],
                    $body['sessionTokensRequired'] ?? [],
                    $body['sessionTokenModes'] ?? null
                );
            }
            if (isset($body['checkedSchedules']) && is_array($body['checkedSchedules'])) {
                saveChecklistsData($pdo, $body['checkedSchedules']);
            }
            if (isset($body['schedules']) && is_array($body['schedules'])) saveSchedulesData($pdo, $body['schedules']);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        case 'clear_all':
            $pdo->beginTransaction();
            $pdo->exec("DELETE FROM cbt_classes");
            $pdo->exec("DELETE FROM cbt_majors");
            $pdo->exec("DELETE FROM cbt_exams");
            $pdo->exec("DELETE FROM cbt_templates");
            $pdo->exec("DELETE FROM cbt_schedules");
            $pdo->exec("DELETE FROM cbt_sessions");

            saveSettingsData($pdo, [
                'schoolName' => 'SMK MUHAMMADIYAH KALIBAWANG',
                'academicYear' => 'TP 2025/2026',
                'isSystemOnline' => true,
                'adminPassword' => 'admin',
                'examNameShort' => 'CBT ASAT',
                'examNameLong' => 'ASESMEN SUMATIF AKHIR TAHUN',
                'logoUrl' => '',
                'customSessions' => []
            ]);
            saveChecklistsData($pdo, []);
            saveSessionTokensData($pdo, [], [], []);
            $pdo->commit();
            sendJson(['success' => true]);
            break;

        default:
            sendJson(['success' => false, 'message' => 'Action API tidak valid.'], 400);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendJson([
        'success' => false,
        'connected' => false,
        'tablesConfigured' => false,
        'message' => 'Gagal terhubung ke MySQL: ' . $e->getMessage()
    ], 200);
}
