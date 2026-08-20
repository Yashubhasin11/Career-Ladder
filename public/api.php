<?php
declare(strict_types=1);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once __DIR__ . '/../server.php';

$raw = file_get_contents('php://input');
$body = json_decode($raw ?: '{}', true);
$action = $body['action'] ?? $_GET['action'] ?? '';
$payload = $body['payload'] ?? [];

try {
    switch ($action) {
        case 'signup':
        case 'login':
            $result = save_record('users', $payload);
            $token = generate_jwt(['user_id' => $result['record']['id'], 'phone' => $payload['phone'] ?? '']);
            $result['token'] = $token;
            break;
            
        case 'profile':
            $result = save_record('profiles', $payload);
            break;
            
        case 'report':
            $result = save_record('reports', $payload);
            break;
            
        case 'payment':
            // Mocking a successful integration with Stripe/Razorpay
            $result = save_record('payments', $payload + ['status' => 'captured', 'transaction_id' => 'mock_txn_' . bin2hex(random_bytes(4))]);
            break;
            
        case 'jobs':
            $result = ['ok' => true, 'jobs' => search_jobs((string)($payload['query'] ?? ''))];
            break;
            
        case 'courses':
            $result = ['ok' => true, 'courses' => get_courses((string)($payload['query'] ?? ''))];
            break;
            
        case 'analyze':
            $result = run_python_analysis($payload);
            break;
            
        default:
            http_response_code(400);
            $result = ['ok' => false, 'error' => 'Unknown action'];
    }
} catch (Throwable $error) {
    http_response_code(500);
    $result = ['ok' => false, 'error' => $error->getMessage()];
}

echo json_encode($result, JSON_PRETTY_PRINT);
