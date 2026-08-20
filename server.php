<?php
declare(strict_types=1);

// Helper for Mock JWT
function base64url_encode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function generate_jwt(array $payload): string {
    $header = json_encode(['typ' => 'JWT', 'alg' => 'HS256']);
    $payload['exp'] = time() + (60 * 60 * 24); // 1 day
    $payloadJson = json_encode($payload);
    
    $base64UrlHeader = base64url_encode($header);
    $base64UrlPayload = base64url_encode($payloadJson);
    $secret = getenv('JWT_SECRET') ?: 'mock_secret_key';
    
    $signature = hash_hmac('sha256', $base64UrlHeader . "." . $base64UrlPayload, $secret, true);
    $base64UrlSignature = base64url_encode($signature);
    
    return $base64UrlHeader . "." . $base64UrlPayload . "." . $base64UrlSignature;
}

function storage_path(string $collection): string
{
    return __DIR__ . '/data/' . preg_replace('/[^a-z0-9_-]/i', '', $collection) . '.json';
}

function mongo_collection(string $collection)
{
    if (!class_exists('MongoDB\Client')) {
        return null;
    }

    try {
        $uri = getenv('MONGODB_URI') ?: 'mongodb://127.0.0.1:27017';
        $database = getenv('MONGODB_DATABASE') ?: 'career_ladder';
        $client = new MongoDB\Client($uri);
        return $client->selectDatabase($database)->selectCollection($collection);
    } catch (Exception $e) {
        return null;
    }
}

function save_record(string $collection, array $payload): array
{
    $record = $payload + [
        'id' => bin2hex(random_bytes(8)),
        'created_at' => gmdate('c'),
    ];

    $mongo = mongo_collection($collection);
    if ($mongo) {
        $mongo->insertOne($record);
        return ['ok' => true, 'storage' => 'mongodb', 'record' => $record];
    }

    // Fallback to JSON file if MongoDB is not available
    $path = storage_path($collection);
    if (!is_dir(dirname($path))) {
        mkdir(dirname($path), 0777, true);
    }
    
    $items = file_exists($path) ? json_decode(file_get_contents($path), true) : [];
    if (!is_array($items)) $items = [];
    $items[] = $record;
    file_put_contents($path, json_encode($items, JSON_PRETTY_PRINT));
    return ['ok' => true, 'storage' => 'json', 'record' => $record];
}

function search_jobs(string $query): array
{
    $dataset_path = __DIR__ . '/data/sample_dataset.json';
    if (file_exists($dataset_path)) {
        $data = json_decode(file_get_contents($dataset_path), true);
        $jobs = $data['jobs'] ?? [];
    } else {
        $jobs = [];
    }

    $needle = strtolower(trim($query));
    if ($needle === '') {
        return $jobs;
    }

    return array_values(array_filter($jobs, function (array $job) use ($needle): bool {
        return str_contains(strtolower(implode(' ', $job)), $needle);
    }));
}

function get_courses(string $targetRole): array
{
    $dataset_path = __DIR__ . '/data/sample_dataset.json';
    if (file_exists($dataset_path)) {
        $data = json_decode(file_get_contents($dataset_path), true);
        $courses = $data['courses'] ?? [];
    } else {
        return [];
    }

    $needle = strtolower(trim($targetRole));
    if ($needle === '') return $courses;

    return array_values(array_filter($courses, function (array $course) use ($needle): bool {
        return str_contains(strtolower($course['target'] ?? ''), $needle) || str_contains(strtolower($course['name']), $needle);
    }));
}

function run_python_analysis(array $payload): array
{
    // Try via API first if in docker
    $apiUrl = getenv('PYTHON_API_URL');
    if ($apiUrl) {
        $ch = curl_init($apiUrl . '/analyze');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        $result = curl_exec($ch);
        curl_close($ch);
        
        if ($result) {
            $decoded = json_decode($result, true);
            if (is_array($decoded)) return $decoded;
        }
    }

    // Fallback to command line script
    $script = __DIR__ . '/backend/python/analyze.py';
    $command = 'python3 ' . escapeshellarg($script);
    $descriptor = [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ];
    $process = proc_open($command, $descriptor, $pipes);
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start Python analyzer');
    }

    fwrite($pipes[0], json_encode($payload));
    fclose($pipes[0]);
    $output = stream_get_contents($pipes[1]);
    $error = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $exit = proc_close($process);

    if ($exit !== 0) {
        throw new RuntimeException($error ?: 'Python analyzer failed');
    }

    return json_decode($output, true) ?: ['ok' => false, 'error' => 'Invalid analyzer output'];
}
