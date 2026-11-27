<?php
declare(strict_types=1);

const BUILDINGS = ['gate', 'seecs', 'nbs', 'library', 'smme', 'sada', 'cafe', 'hostels', 'sports'];
const TYPES = ['no-signal', 'drops', 'slow', 'login'];
const DEVICES = ['laptop', 'phone', 'tablet', 'other'];
const MAX_AGE_DAYS = 30;
const DUPLICATE_HOURS = 48;

class ApiError extends Exception
{
    public function __construct(public int $status, string $message, public array $extra = [])
    {
        parent::__construct($message);
    }
}

/** PDO connection. Creates the schema (and sample data on a brand-new file) on first use. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;

    $path = getenv('SIGNALMAP_DB') ?: __DIR__ . '/../data/signalmap.sqlite';
    if (!is_dir(dirname($path))) mkdir(dirname($path), 0755, true);
    $isNew = !file_exists($path);

    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec(file_get_contents(__DIR__ . '/../schema.sql'));
    if ($isNew) seed($pdo);
    return $pdo;
}

/** Inserts the 10 sample records from Assignment 1 (no owner, so nobody can edit them). */
function seed(PDO $pdo): void
{
    $rows = [
        ['seecs', 2, 'Lab 3', 'drops', 1, 2.4, 3, 'laptop', 'Drops every 5–10 minutes during lab sessions when the room is full.', 'ayesha.k@seecs.edu.pk', 'open', 4],
        ['seecs', 0, 'Main foyer', 'slow', 3, 4.1, 20, 'phone', 'Full-ish bars but pages crawl around lunch time.', 'hamza.r@seecs.edu.pk', 'open', 1],
        ['library', 1, 'Quiet study hall', 'no-signal', 0, 0, 6, 'laptop', 'Back corner near the windows has no network at all.', 'sana.m@nust.edu.pk', 'open', 6],
        ['hostels', 3, 'Room 312 corridor', 'drops', 1, 1.2, 30, 'phone', 'Disconnects every night after 11 pm, reconnects in the morning.', 'bilal.a@seecs.edu.pk', 'open', 3],
        ['cafe', 0, 'Outdoor seating', 'slow', 2, 3.5, 50, 'phone', 'Video calls freeze. Indoor tables are fine.', 'zainab.h@nbs.nust.edu.pk', 'open', 0],
        ['nbs', 1, 'Seminar hall', 'login', 4, 0.5, 12, 'laptop', "Captive portal page never loads, so I can't sign in.", 'usman.t@nbs.nust.edu.pk', 'open', 2],
        ['smme', 2, 'Workshop B', 'no-signal', 0, 0, 72, 'tablet', 'Access point was unplugged. IT fixed it the next day.', 'maryam.f@smme.nust.edu.pk', 'resolved', 1],
        ['sports', 0, 'Gym entrance', 'slow', 1, 6.8, 9, 'phone', '', 'ali.n@seecs.edu.pk', 'open', 0],
        ['seecs', 3, 'Faculty block', 'login', 3, 12, 100, 'laptop', 'Portal rejected valid passwords for a day. Resolved after reset.', 'dr.imran@seecs.edu.pk', 'resolved', 2],
        ['sada', 1, 'Studio 2', 'drops', 2, 8.5, 15, 'tablet', 'Uploads of large design files fail halfway.', 'hira.s@sada.nust.edu.pk', 'open', 1],
    ];
    $stmt = $pdo->prepare(
        'INSERT INTO reports (building, floor, spot, type, bars, speed, observed_at, device, note, reporter, status, confirms, owner)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)'
    );
    foreach ($rows as [$b, $f, $s, $t, $bars, $speed, $hoursAgo, $dev, $note, $rep, $status, $confirms]) {
        $when = gmdate('Y-m-d\TH:i:s\Z', time() - $hoursAgo * 3600);
        $stmt->execute([$b, $f, $s, $t, $bars, $speed, $when, $dev, $note, $rep, $status, $confirms]);
    }
}

function start_session(): void
{
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
    session_start();
    if (empty($_SESSION['uid'])) $_SESSION['uid'] = bin2hex(random_bytes(16));
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

function normalise_spot(string $s): string
{
    return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower($s)));
}

/** Server-side validation. Returns [clean values, field errors]. Never trust the browser. */
function validate_report(array $in): array
{
    $e = [];
    $out = [];

    $out['building'] = $in['building'] ?? null;
    if (!is_string($out['building']) || !in_array($out['building'], BUILDINGS, true)) $e['building'] = 'Choose a valid building.';

    $floor = $in['floor'] ?? null;
    if (is_string($floor) && preg_match('/^-?\d+$/', $floor)) $floor = (int)$floor;
    if (!is_int($floor) || $floor < -1 || $floor > 6) $e['floor'] = 'Floor must be a whole number from -1 to 6.';
    $out['floor'] = $floor;

    $spot = is_string($in['spot'] ?? null) ? trim(preg_replace('/\s+/u', ' ', $in['spot'])) : '';
    if (mb_strlen($spot) < 2 || mb_strlen($spot) > 40) $e['spot'] = 'Room or spot must be 2 to 40 characters.';
    $out['spot'] = $spot;

    $out['type'] = $in['type'] ?? null;
    if (!is_string($out['type']) || !in_array($out['type'], TYPES, true)) $e['type'] = 'Choose a valid issue type.';

    $bars = $in['bars'] ?? null;
    if (!is_int($bars) || $bars < 0 || $bars > 4) $e['bars'] = 'Signal bars must be a whole number from 0 to 4.';
    $out['bars'] = $bars;

    $speed = $in['speed'] ?? null;
    if ((!is_int($speed) && !is_float($speed)) || $speed < 0 || $speed > 1000) {
        $e['speed'] = 'Speed must be a number from 0 to 1000 Mbps.';
        $speed = 0;
    }
    $out['speed'] = round((float)$speed, 1);
    if (($out['type'] ?? '') === 'no-signal' && $out['speed'] > 0) $e['speed'] = '"No signal" means 0 Mbps.';

    $ts = is_string($in['observedAt'] ?? null) ? strtotime($in['observedAt']) : false;
    if ($ts === false) {
        $e['observedAt'] = 'Enter a valid date and time.';
        $ts = time();
    } elseif ($ts > time() + 300) {
        $e['observedAt'] = "The time can't be in the future.";
    } elseif ($ts < time() - MAX_AGE_DAYS * 86400) {
        $e['observedAt'] = 'Only report problems from the last ' . MAX_AGE_DAYS . ' days.';
    }
    $out['observed_at'] = gmdate('Y-m-d\TH:i:s\Z', $ts);

    $out['device'] = $in['device'] ?? null;
    if (!is_string($out['device']) || !in_array($out['device'], DEVICES, true)) $e['device'] = 'Choose a valid device.';

    $note = is_string($in['note'] ?? '') ? trim($in['note'] ?? '') : '';
    if (mb_strlen($note) > 280) $e['note'] = 'Note must be 280 characters or fewer.';
    $out['note'] = $note;

    $rep = is_string($in['reporter'] ?? null) ? strtolower(trim($in['reporter'])) : '';
    if (!filter_var($rep, FILTER_VALIDATE_EMAIL) || !preg_match('/@([\w\-]+\.)*(nust|seecs)\.edu\.pk$/', $rep)) {
        $e['reporter'] = 'Use your NUST email, e.g. name@seecs.edu.pk.';
    }
    $out['reporter'] = $rep;

    return [$out, $e];
}
