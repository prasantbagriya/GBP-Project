<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SmsService
{
    /**
     * Normalize Indian or international phone number to E.164 format.
     */
    public static function formatPhoneNumber(string $phone): string
    {
        $cleaned = preg_replace('/[^0-9]/', '', $phone);

        // If 10-digit Indian mobile number
        if (strlen($cleaned) === 10) {
            return '+91'.$cleaned;
        }

        // If 12-digit starting with 91
        if (strlen($cleaned) === 12 && str_starts_with($cleaned, '91')) {
            return '+'.$cleaned;
        }

        if (str_starts_with($phone, '+')) {
            return '+'.$cleaned;
        }

        return '+91'.$cleaned;
    }

    /**
     * Send Transactional OTP SMS.
     *
     * @return array{success: bool, provider: string, message: string}
     */
    public static function sendOtp(string $phone, string $otp, ?string $userName = null): array
    {
        $formattedPhone = self::formatPhoneNumber($phone);
        $smsContent = "Your Prince Edu Hub verification OTP is {$otp}. Valid for 15 minutes. Do not share this code with anyone.";

        $maskedPhone = strlen($formattedPhone) > 4
            ? str_repeat('*', strlen($formattedPhone) - 4).substr($formattedPhone, -4)
            : '****';
        Log::info("SMS OTP triggered for {$maskedPhone}");

        // 1. Try Brevo (Sendinblue) Transactional SMS API
        $brevoApiKey = (string) (config('services.brevo.api_key') ?: '');
        if ($brevoApiKey !== '') {
            try {
                $sender = substr(preg_replace('/[^a-zA-Z0-9]/', '', (string) config('services.brevo.sms_sender', 'PrinceEdu')), 0, 11);
                $res = Http::withHeaders([
                    'api-key' => $brevoApiKey,
                    'accept' => 'application/json',
                    'content-type' => 'application/json',
                ])->timeout(10)->post('https://api.brevo.com/v3/transactionalSMS/send', [
                    'type' => 'transactional',
                    'unicodeEnabled' => false,
                    'sender' => $sender ?: 'PrinceEdu',
                    'recipient' => $formattedPhone,
                    'content' => $smsContent,
                ]);

                if ($res->successful()) {
                    $json = $res->json() ?? [];
                    $remainingCredits = $json['remainingCredits'] ?? null;
                    if ($remainingCredits !== null && (float) $remainingCredits <= 0) {
                        Log::warning("Brevo SMS accepted but remaining SMS credits are 0 for {$maskedPhone}.");
                    } else {
                        Log::info("Brevo SMS dispatched to {$maskedPhone}");
                    }

                    return [
                        'success' => true,
                        'provider' => 'brevo',
                        'message' => 'SMS sent via Brevo.',
                        'remaining_credits' => $remainingCredits,
                    ];
                }

                Log::warning("Brevo SMS failed for {$maskedPhone}: HTTP {$res->status()}");
            } catch (\Throwable $e) {
                Log::warning("Brevo SMS exception for {$maskedPhone}: ".$e->getMessage());
            }
        }

        // 2. Try Fast2SMS (Indian Gateway) if configured
        $fast2smsKey = (string) (config('services.fast2sms.api_key') ?: '');
        if ($fast2smsKey !== '') {
            try {
                $digits = preg_replace('/[^0-9]/', '', $phone);
                if (strlen($digits) > 10) {
                    $digits = substr($digits, -10);
                }

                $res = Http::withHeaders([
                    'authorization' => $fast2smsKey,
                ])->timeout(10)->post('https://www.fast2sms.com/dev/bulkV2', [
                    'variables_values' => $otp,
                    'route' => 'otp',
                    'numbers' => $digits,
                ]);

                if ($res->successful()) {
                    Log::info("Fast2SMS dispatched successfully to {$maskedPhone}");

                    return [
                        'success' => true,
                        'provider' => 'fast2sms',
                        'message' => 'SMS sent successfully via Fast2SMS.',
                    ];
                }
            } catch (\Throwable $e) {
                Log::warning("Fast2SMS exception for {$maskedPhone}: ".$e->getMessage());
            }
        }

        // No SMS gateway configured or all providers failed
        return [
            'success' => false,
            'provider' => 'none',
            'message' => 'SMS gateway is unavailable; OTP could not be delivered via SMS.',
        ];
    }
}
