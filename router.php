<?php
// Dev router for `php -S localhost:8000 router.php`: serves static files and the API, but never the database or schema.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/(data|tests)/|^/schema\.sql|^/\.git|^/api/(bootstrap|seed)\.php#', $path)) {
    http_response_code(404);
    exit('Not found');
}
return false;
