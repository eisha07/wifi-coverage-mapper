<?php
// Usage: php tests/run_tests.php
// Starts a PHP dev server on a temporary database, then exercises the JSON API with curl (separate cookie jars = separate users).
declare(strict_types=1);

$root = dirname(__DIR__);
$db = sys_get_temp_dir() . '/signalmap-test-' . getmypid() . '.sqlite';
$port = 8765;
putenv("SIGNALMAP_DB=$db");
$server = proc_open(['php', '-S', "127.0.0.1:$port", "$root/router.php"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes, $root);
register_shutdown_function(function () use ($server, $db) { proc_terminate($server); @unlink($db); });
for ($i = 0; $i < 50; $i++) { if (@fsockopen('127.0.0.1', $port)) break; usleep(100000); }

class Client
{
    public string $jar;
    public string $csrf = '';
    public function __construct(public int $port) { $this->jar = tempnam(sys_get_temp_dir(), 'jar'); }
    public function call(string $method, string $query = '', ?array $body = null, bool $csrf = true): array
    {
        $ch = curl_init("http://127.0.0.1:{$this->port}/api/reports.php" . ($query ? "?$query" : ''));
        $headers = ['Content-Type: application/json'];
        if ($csrf && $this->csrf) $headers[] = 'X-CSRF-Token: ' . $this->csrf;
        curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $headers,
            CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar, CURLOPT_POSTFIELDS => $body === null ? null : json_encode($body)]);
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        return [$status, json_decode((string)$raw, true) ?? [], (string)$raw];
    }
    public function boot(): array { [, $d] = $this->call('GET'); $this->csrf = $d['csrf']; return $d['reports']; }
}

function valid(array $o = []): array
{
    return $o + ['building' => 'library', 'floor' => 2, 'spot' => 'Reading room', 'type' => 'slow', 'bars' => 2, 'speed' => 3.5,
        'observedAt' => gmdate('c', time() - 600), 'device' => 'laptop', 'note' => 'Test note', 'reporter' => 'tester@seecs.edu.pk'];
}

$pass = 0; $fail = 0;
function check(string $name, bool $ok): void
{
    global $pass, $fail;
    echo ($ok ? '  PASS ' : '  FAIL ') . $name . PHP_EOL;
    $ok ? $pass++ : $fail++;
}

$alice = new Client($port);
$bob = new Client($port);
$reports = $alice->boot();
$bob->boot();

check('1. GET lists the 10 seeded reports (read)', count($reports) === 10);

[$s, $d] = $alice->call('POST', '', valid(['spot' => ' ', 'speed' => -5, 'building' => 'moon', 'reporter' => 'x@gmail.com']));
check('2. Invalid input is rejected with field errors (422)', $s === 422 && isset($d['fields']['spot'], $d['fields']['speed'], $d['fields']['building'], $d['fields']['reporter']));

[$s, $d] = $alice->call('POST', '', ['building' => 'library']);
check('3. Missing input is rejected (422)', $s === 422 && count($d['fields']) >= 5);

[$s] = $alice->call('POST', '', valid(), csrf: false);
check('4. Request without CSRF token is refused (403)', $s === 403);

[$s, $d] = $alice->call('POST', '', valid(['spot' => "Robert'); DROP TABLE reports;--"]));
$id = $d['id'] ?? 0;
check('5. Successful create (201), SQL-injection text stored harmlessly', $s === 201 && $id > 0);
check('5b. Table still exists after injection attempt', count($alice->boot()) === 11);

[$s, $d] = $alice->call('PUT', "id=$id", valid(['spot' => 'Reading room', 'speed' => 9.9, 'note' => '<script>alert(1)</script>']));
check('6. Successful update by owner (200)', $s === 200);
$row = array_values(array_filter($alice->boot(), fn($r) => $r['id'] === $id))[0];
check('6b. Update persisted, mine flag true', $row['speed'] === 9.9 && $row['spot'] === 'Reading room' && $row['mine'] === true);
[, , $raw] = $alice->call('GET');
check('6c. HTML in user text is escaped in the JSON response', !str_contains($raw, '<script>'));

[$s] = $bob->call('PUT', "id=$id", valid(['speed' => 1]));
check('7. Another user cannot update my report (403)', $s === 403);
[$s] = $bob->call('DELETE', "id=$id");
check('7b. Another user cannot delete my report (403)', $s === 403);
[$s] = $alice->call('DELETE', 'id=' . $reports[0]['id']);
check('7c. Nobody can delete seeded sample rows (403)', $s === 403);
check('7d. Other users never receive my email', !isset(array_values(array_filter($bob->boot(), fn($r) => $r['id'] === $id))[0]['reporter']));

[$s, $d] = $bob->call('POST', '', valid(['spot' => 'READING-room']));
check('8. Duplicate spot within 48 h is refused (409)', $s === 409 && ($d['duplicateId'] ?? 0) === $id);

[$s] = $bob->call('POST', "id=$id&action=confirm");
[$s2] = $bob->call('POST', "id=$id&action=confirm");
check('9. Confirm works once per user (200 then 409)', $s === 200 && $s2 === 409);

[$s] = $alice->call('PATCH', "id=$id", ['status' => 'resolved']);
[$s2] = $alice->call('PATCH', "id=$id", ['status' => 'banana']);
check('10. Owner can resolve; invalid status refused (200 / 422)', $s === 200 && $s2 === 422);

[$s] = $alice->call('DELETE', "id=$id");
[$s2] = $alice->call('DELETE', "id=$id");
check('11. Owner can delete; deleting again gives 404', $s === 200 && $s2 === 404);

echo PHP_EOL . "$pass passed, $fail failed" . PHP_EOL;
exit($fail ? 1 : 0);
