<?php

namespace App\Services;

use App\Models\FcmDeviceToken;
use Google\Client as GoogleClient;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class FirebaseNotificationService
{
    /**
     * Load Firebase service account JSON as an associative array.
     *
     * @return array<string, mixed>|null
     */
    protected function loadCredentials(): ?array
    {
        $configured = trim((string) config('services.firebase.credentials', ''));
        if ($configured === '') {
            return null;
        }

        if (str_starts_with($configured, '{')) {
            $decoded = json_decode($configured, true);

            return is_array($decoded) ? $decoded : null;
        }

        if (is_file($configured)) {
            $decoded = json_decode((string) file_get_contents($configured), true);

            return is_array($decoded) ? $decoded : null;
        }

        return null;
    }

    /**
     * Resolve the Firebase Project ID from config or credentials JSON.
     */
    public function getProjectId(): ?string
    {
        $projectId = trim((string) config('services.firebase.project_id', ''));
        if ($projectId !== '') {
            return $projectId;
        }

        $creds = $this->loadCredentials();

        return ! empty($creds['project_id']) ? (string) $creds['project_id'] : null;
    }

    /**
     * Determine whether Firebase Cloud Messaging is configured on this server.
     */
    public function isConfigured(): bool
    {
        return $this->getProjectId() !== null && $this->loadCredentials() !== null;
    }

    /**
     * Obtain an OAuth2 access token for the FCM HTTP v1 API.
     */
    protected function getAccessToken(): ?string
    {
        $creds = $this->loadCredentials();
        if (! $creds) {
            return null;
        }

        $client = new GoogleClient;
        $client->setAuthConfig($creds);
        $client->addScope('https://www.googleapis.com/auth/firebase.messaging');

        $tokenData = $client->fetchAccessTokenWithAssertion();

        return $tokenData['access_token'] ?? null;
    }

    /**
     * Send an FCM HTTP v1 notification to all active registered mobile devices (and optional topic).
     *
     * @param  array<string, string>  $data
     * @return array{configured: bool, sent: int, failed: int, deactivated: int, topic_sent: bool, errors: array<int, string>}
     */
    public function sendToAllActiveDevices(string $title, string $body, array $data = []): array
    {
        $summary = [
            'configured' => $this->isConfigured(),
            'sent' => 0,
            'failed' => 0,
            'deactivated' => 0,
            'topic_sent' => false,
            'errors' => [],
        ];

        $projectId = $this->getProjectId();
        $accessToken = $this->getAccessToken();

        if (! $projectId || ! $accessToken) {
            $summary['errors'][] = 'Firebase credentials or project_id are not configured.';

            return $summary;
        }

        $endpoint = "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send";
        $stringData = [];
        foreach ($data as $k => $v) {
            $stringData[(string) $k] = is_string($v) ? $v : (string) json_encode($v, JSON_UNESCAPED_UNICODE);
        }

        $tokens = FcmDeviceToken::query()
            ->where('is_active', true)
            ->get();

        foreach ($tokens as $device) {
            $message = [
                'token' => $device->token,
                'notification' => [
                    'title' => $title,
                    'body' => $body,
                ],
                'data' => $stringData,
            ];

            if ($device->platform === 'web') {
                $webpush = [
                    'headers' => [
                        'Urgency' => 'high',
                        'TTL' => '86400',
                    ],
                    'notification' => [
                        'title' => $title,
                        'body' => $body,
                        'icon' => '/icons/icon-192.png',
                        'badge' => '/icons/icon-192.png',
                        'tag' => 'gbp-daily-report',
                        'renotify' => true,
                        'requireInteraction' => true,
                    ],
                ];
                $appUrl = rtrim((string) config('app.url', ''), '/');
                if (str_starts_with($appUrl, 'https://')) {
                    $webpush['fcm_options'] = ['link' => $appUrl.'/?tab=whatsapp-report'];
                }
                $message['webpush'] = $webpush;
            } else {
                $message['android'] = [
                    'priority' => 'HIGH',
                    'notification' => [
                        'channel_id' => 'daily_gbp_report',
                        'sound' => 'default',
                    ],
                ];
                $message['apns'] = [
                    'payload' => [
                        'aps' => [
                            'sound' => 'default',
                        ],
                    ],
                ];
            }

            $payload = ['message' => $message];

            try {
                $response = Http::timeout(15)
                    ->withToken($accessToken)
                    ->post($endpoint, $payload);

                if ($response->successful()) {
                    $summary['sent']++;
                    $device->update(['last_used_at' => now()]);
                } else {
                    $summary['failed']++;
                    $errBody = $response->json();
                    $errCode = (string) ($errBody['error']['details'][0]['errorCode'] ?? $errBody['error']['status'] ?? '');
                    if (in_array($errCode, ['UNREGISTERED', 'NOT_FOUND'], true) || $response->status() === 404) {
                        $device->update(['is_active' => false]);
                        $summary['deactivated']++;
                    }
                    $summary['errors'][] = "Token #{$device->id}: ".($errBody['error']['message'] ?? $response->body());
                }
            } catch (\Throwable $e) {
                $summary['failed']++;
                $summary['errors'][] = "Token #{$device->id}: ".$e->getMessage();
                Log::warning('FCM push failed for device '.$device->id.': '.$e->getMessage());
            }
        }

        // Also broadcast to topic if configured so native mobile apps subscribed to the topic always receive it
        $topic = trim((string) config('services.firebase.topic', ''));
        if ($topic !== '') {
            try {
                $response = Http::timeout(15)
                    ->withToken($accessToken)
                    ->post($endpoint, [
                        'message' => [
                            'topic' => $topic,
                            'notification' => [
                                'title' => $title,
                                'body' => $body,
                            ],
                            'data' => $stringData,
                            'android' => [
                                'priority' => 'HIGH',
                                'notification' => [
                                    'channel_id' => 'daily_gbp_report',
                                    'sound' => 'default',
                                ],
                            ],
                        ],
                    ]);
                if ($response->successful()) {
                    $summary['topic_sent'] = true;
                } else {
                    $summary['errors'][] = 'Topic send failed: '.$response->body();
                }
            } catch (\Throwable $e) {
                $summary['errors'][] = 'Topic send exception: '.$e->getMessage();
            }
        }

        return $summary;
    }
}
