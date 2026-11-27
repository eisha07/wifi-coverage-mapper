<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP);
    exit;
}

function present(array $r, string $uid): array
{
    $mine = $r['owner'] !== null && hash_equals($r['owner'], $uid);
    $out = [
        'id' => (int)$r['id'], 'building' => $r['building'], 'floor' => (int)$r['floor'], 'spot' => $r['spot'],
        'type' => $r['type'], 'bars' => (int)$r['bars'], 'speed' => (float)$r['speed'], 'observedAt' => $r['observed_at'],
        'device' => $r['device'], 'note' => $r['note'], 'status' => $r['status'], 'confirms' => (int)$r['confirms'],
        'mine' => $mine,
    ];
    if ($mine) $out['reporter'] = $r['reporter'];   // other people's emails are never sent to the browser
    return $out;
}

function find_report(PDO $pdo, mixed $id): array
{
    if (!is_string($id) || !ctype_digit($id)) throw new ApiError(400, 'A numeric report id is required.');
    $stmt = $pdo->prepare('SELECT * FROM reports WHERE id = ?');
    $stmt->execute([(int)$id]);
    $row = $stmt->fetch();
    if (!$row) throw new ApiError(404, 'Report not found.');
    return $row;
}

function require_owner(array $row, string $uid): void
{
    if ($row['owner'] === null || !hash_equals($row['owner'], $uid)) {
        throw new ApiError(403, 'You can only change reports that you created in this session.');
    }
}

function check_duplicate(PDO $pdo, array $clean, int $ignoreId = 0): void
{
    $stmt = $pdo->prepare(
        "SELECT id, spot FROM reports WHERE status = 'open' AND building = ? AND floor = ? AND observed_at >= ? AND id != ?"
    );
    $stmt->execute([$clean['building'], $clean['floor'], gmdate('Y-m-d\TH:i:s\Z', time() - DUPLICATE_HOURS * 3600), $ignoreId]);
    foreach ($stmt as $row) {
        if (normalise_spot($row['spot']) === normalise_spot($clean['spot'])) {
            throw new ApiError(409, 'This spot already has an open report. Confirm it instead.', ['duplicateId' => (int)$row['id']]);
        }
    }
}

try {
    start_session();
    $pdo = db();
    $uid = $_SESSION['uid'];
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $_GET['action'] ?? '';

    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM reports ORDER BY observed_at DESC')->fetchAll();
        respond(200, ['csrf' => $_SESSION['csrf'], 'reports' => array_map(fn($r) => present($r, $uid), $rows)]);
    }

    // Every state-changing request needs the CSRF token from the session.
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals($_SESSION['csrf'], $token)) throw new ApiError(403, 'Invalid or missing CSRF token. Reload the page and try again.');

    $input = json_decode(file_get_contents('php://input') ?: '{}', true);
    if (!is_array($input)) throw new ApiError(400, 'Request body must be valid JSON.');

    if ($method === 'POST' && $action === 'confirm') {
        $row = find_report($pdo, $_GET['id'] ?? null);
        if ($row['status'] !== 'open') throw new ApiError(409, 'Resolved reports cannot be confirmed.');
        $seen = $_SESSION['confirmed'] ?? [];
        if (($row['owner'] !== null && hash_equals($row['owner'], $uid)) || in_array((int)$row['id'], $seen, true)) {
            throw new ApiError(409, 'You have already counted yourself on this report.');
        }
        $pdo->prepare('UPDATE reports SET confirms = confirms + 1 WHERE id = ?')->execute([(int)$row['id']]);
        $_SESSION['confirmed'][] = (int)$row['id'];
        respond(200, ['ok' => true]);
    }

    if ($method === 'POST') {
        [$clean, $errors] = validate_report($input);
        if ($errors) throw new ApiError(422, 'Please fix the highlighted fields.', ['fields' => $errors]);
        check_duplicate($pdo, $clean);
        $stmt = $pdo->prepare(
            'INSERT INTO reports (building, floor, spot, type, bars, speed, observed_at, device, note, reporter, owner)
             VALUES (:building, :floor, :spot, :type, :bars, :speed, :observed_at, :device, :note, :reporter, :owner)'
        );
        $stmt->execute($clean + ['owner' => $uid]);
        respond(201, ['id' => (int)$pdo->lastInsertId()]);
    }

    if ($method === 'PUT') {
        $row = find_report($pdo, $_GET['id'] ?? null);
        require_owner($row, $uid);
        [$clean, $errors] = validate_report($input);
        if ($errors) throw new ApiError(422, 'Please fix the highlighted fields.', ['fields' => $errors]);
        check_duplicate($pdo, $clean, (int)$row['id']);
        $stmt = $pdo->prepare(
            'UPDATE reports SET building = :building, floor = :floor, spot = :spot, type = :type, bars = :bars, speed = :speed,
             observed_at = :observed_at, device = :device, note = :note, reporter = :reporter WHERE id = :id'
        );
        $stmt->execute($clean + ['id' => (int)$row['id']]);
        respond(200, ['ok' => true]);
    }

    if ($method === 'PATCH') {
        $row = find_report($pdo, $_GET['id'] ?? null);
        require_owner($row, $uid);
        $status = $input['status'] ?? null;
        if (!in_array($status, ['open', 'resolved'], true)) {
            throw new ApiError(422, 'Status must be "open" or "resolved".', ['fields' => ['status' => 'Invalid status.']]);
        }
        $pdo->prepare('UPDATE reports SET status = ? WHERE id = ?')->execute([$status, (int)$row['id']]);
        respond(200, ['ok' => true]);
    }

    if ($method === 'DELETE') {
        $row = find_report($pdo, $_GET['id'] ?? null);
        require_owner($row, $uid);
        $pdo->prepare('DELETE FROM reports WHERE id = ?')->execute([(int)$row['id']]);
        respond(200, ['ok' => true]);
    }

    throw new ApiError(405, 'Method not allowed.');
} catch (ApiError $e) {
    respond($e->status, ['error' => $e->getMessage()] + $e->extra);
} catch (Throwable $e) {
    error_log($e->getMessage());
    respond(500, ['error' => 'Something went wrong on the server. Please try again.']);
}
