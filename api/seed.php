<?php
// Usage: php api/seed.php          (seed only if the table is empty)
//        php api/seed.php --reset  (wipe all reports and re-seed)
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';

$pdo = db();   // creates schema; seeds automatically for a brand-new database file
if (in_array('--reset', $argv, true)) {
    $pdo->exec('DELETE FROM reports');
    $pdo->exec("DELETE FROM sqlite_sequence WHERE name = 'reports'");
    seed($pdo);
} elseif ((int)$pdo->query('SELECT COUNT(*) FROM reports')->fetchColumn() === 0) {
    seed($pdo);
}
echo 'Reports in database: ' . $pdo->query('SELECT COUNT(*) FROM reports')->fetchColumn() . PHP_EOL;
