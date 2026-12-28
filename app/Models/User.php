<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'phone', 'assigned_wing', 'password', 'role', 'status', 'last_login_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function isAdmin(): bool
    {
        return ($this->role ?? 'member') === 'admin';
    }

    public function isActive(): bool
    {
        return ($this->status ?? 'active') === 'active';
    }

    /**
     * Get all assigned wings / branch keywords for this user.
     * Admins return ['*'] indicating unrestricted full access.
     *
     * @return array<string>
     */
    public function getAssignedWings(): array
    {
        if ($this->isAdmin()) {
            return ['*'];
        }

        if (! empty($this->assigned_wing)) {
            $rawWing = trim($this->assigned_wing);
            $parts = array_values(array_filter(array_map('trim', explode(',', $rawWing))));
            $hasLocationSuffix = false;
            foreach ($parts as $part) {
                $pLower = strtolower($part);
                if (
                    in_array($pLower, ['sikar', 'jaipur', 'rajasthan', 'india'], true)
                    || str_starts_with($pLower, 'sikar ')
                    || str_starts_with($pLower, 'sikar-')
                    || str_starts_with($pLower, 'jaipur ')
                ) {
                    $hasLocationSuffix = true;
                    break;
                }
            }

            return $hasLocationSuffix ? [$rawWing] : $parts;
        }

        return [];
    }

    /**
     * Resolve a canonical location slug for Prince Edu Hub network branches.
     * Ensures every distinct campus (including Lotus Valley, RBSE, and PCP branches)
     * maps to its own unique slug to prevent cross-branch access leaks.
     */
    public static function resolveLocationSlug(string $text, string $id = ''): ?string
    {
        $t = strtolower(trim($text.' '.$id));

        if (str_contains($t, 'sainik')) {
            return 'sainik';
        }
        if (str_contains($t, 'floreto')) {
            return 'floreto';
        }
        if (str_contains($t, 'guest')) {
            return 'guest_house';
        }
        if (str_contains($t, 'hospital')) {
            return 'hospital';
        }
        if (str_contains($t, 'medical') || str_contains($t, 'minauti')) {
            return 'medical';
        }
        if (str_contains($t, 'nda') && ! str_contains($t, 'defence')) {
            return 'nda';
        }
        if (str_contains($t, 'defence') || str_contains($t, 'pda')) {
            return 'defence';
        }
        if (str_contains($t, 'lotus')) {
            if (str_contains($t, 'piprali')) {
                return 'lotus_piprali';
            }
            if (str_contains($t, 'palwas')) {
                return 'lotus_palwas';
            }

            return 'lotus_academy';
        }
        if (str_contains($t, 'rbse') || str_contains($t, 'residential')) {
            if (str_contains($t, 'piprali')) {
                return 'rbse_piprali';
            }
            if (str_contains($t, 'residential')) {
                return 'rbse_residential';
            }

            return 'rbse_palwas';
        }
        if (str_contains($t, 'jaipur')) {
            return 'jaipur';
        }
        if (str_contains($t, 'prime') || str_contains($t, 'rahul')) {
            return 'prime';
        }
        if (str_contains($t, 'brainy')) {
            return 'brainy';
        }
        if (str_contains($t, 'piprali')) {
            return 'pcp_piprali';
        }
        if (str_contains($t, 'college') && ! str_contains($t, 'medical')) {
            return 'college';
        }
        if (str_contains($t, 'academy') && ! str_contains($t, 'nda') && ! str_contains($t, 'defence') && ! str_contains($t, 'lotus')) {
            return 'academy';
        }

        return null;
    }

    /**
     * Check if user is authorized to view or manage a specific location profile.
     */
    public function canAccessLocation(string $locationTitle, ?string $locationId = null): bool
    {
        if ($this->isAdmin()) {
            return true;
        }

        $allowed = $this->getAssignedWings();
        if (empty($allowed)) {
            return false;
        }

        // Full wildcard check
        foreach ($allowed as $item) {
            $checkWildcard = strtolower(trim($item));
            if ($checkWildcard === '*' || $checkWildcard === 'all') {
                return true;
            }
        }

        $titleLower = strtolower(trim($locationTitle));
        $idLower = $locationId ? strtolower(trim($locationId)) : '';
        $cleanId = $idLower ? trim(preg_replace('/^(accounts\/[^\/]+\/locations\/|locations\/)/', '', $idLower)) : '';

        // Resolve canonical slug of the requested location
        $locationSlug = self::resolveLocationSlug($titleLower, $cleanId);

        foreach ($allowed as $keyword) {
            $kwLower = strtolower(trim($keyword));
            if (empty($kwLower)) {
                continue;
            }

            $cleanKw = trim(preg_replace('/^(accounts\/[^\/]+\/locations\/|locations\/)/', '', $kwLower));

            // 1. Direct exact match on title or ID
            if ($titleLower !== '' && $titleLower === $kwLower) {
                return true;
            }
            if ($idLower !== '' && ($idLower === $kwLower || $cleanId === $cleanKw)) {
                return true;
            }

            // 2. Canonical branch slug match
            $assignedSlug = self::resolveLocationSlug($kwLower, $cleanKw);
            if ($locationSlug !== null && $assignedSlug !== null) {
                if ($locationSlug === $assignedSlug) {
                    return true;
                }

                // If both have recognized different canonical slugs, strictly disallow cross-access!
                continue;
            }

            // 3. Fallback: tight title containment ONLY if slug was not distinguished
            if ($titleLower !== '' && (str_contains($titleLower, $kwLower) || str_contains($kwLower, $titleLower))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Get chat conversations assigned to this user.
     *
     * @return HasMany<ChatConversation, $this>
     */
    public function assignedChatConversations(): HasMany
    {
        return $this->hasMany(ChatConversation::class, 'assigned_to_user_id');
    }
}
