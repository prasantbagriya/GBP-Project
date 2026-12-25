export interface TargetConfigLike {
  weeklyTarget?: number;
  dailyTargets?: number[];
  verifiedReviews?: number[];
  isVerified?: boolean[];
  assignedMemberIds?: string[];
  hasCustomAssignment?: boolean;
  resolvedAssignedStaff?: string[];
  resolvedAssignedStaffPhone?: string;
  memberAssignments?: Record<number, Array<{ memberId: string; memberName: string; count: number }>>;
}

export interface LocationIdentifierLike {
  id?: string | null;
  name?: string | null;
  v4Name?: string | null;
}

export const TARGETS_UPDATED_EVENT = 'gbp_targets_updated';
export const TARGETS_SYNC_ERROR_EVENT = 'gbp_targets_sync_error';

/**
 * Normalize database user IDs consistently (`18` -> `u_18`) and drop temporary `rt_` IDs.
 */
export function normalizeTargetMemberId(id: string): string {
  const trimmed = String(id || '').trim();
  if (!trimmed || trimmed.startsWith('rt_') || trimmed === 'm1' || trimmed === 'm2' || trimmed === 'm3') {
    return '';
  }
  return /^\d+$/.test(trimmed) ? `u_${trimmed}` : trimmed;
}
const STORAGE_PREFIX = 'gbp_review_targets_map_';
const PENDING_TS_PREFIX = 'gbp_review_targets_pending_ts_';
const PENDING_WINDOW_MS = 6000;

const syncQueues = new Map<string, Promise<Record<string, any> | null>>();
const pendingCounts = new Map<string, number>();

/**
 * Strip `accounts/<id>/locations/` or `locations/` prefix to obtain bare location ID.
 */
export function stripLocationPrefix(key?: string | null): string {
  if (!key) return '';
  return String(key)
    .trim()
    .replace(/^accounts\/[^/]+\/locations\//, '')
    .replace(/^locations\//, '');
}

/**
 * Find the matching key in a targets map across id, name, v4Name, or normalized location ID.
 */
export function findTargetMapKey<T extends TargetConfigLike>(
  map: Record<string, T> | null | undefined,
  loc: LocationIdentifierLike | string
): string | null {
  if (!map || typeof map !== 'object') return null;

  const candidates =
    typeof loc === 'string'
      ? [loc]
      : [loc.id, loc.name, loc.v4Name].filter((v): v is string => Boolean(v && v.trim()));

  for (const c of candidates) {
    if (Object.prototype.hasOwnProperty.call(map, c) && map[c]) {
      return c;
    }
  }

  const cleanCandidates = Array.from(new Set(candidates.map(stripLocationPrefix).filter(Boolean)));
  if (cleanCandidates.length === 0) return null;

  for (const key of Object.keys(map)) {
    if (!map[key]) continue;
    const cleanKey = stripLocationPrefix(key);
    if (cleanKey && cleanCandidates.includes(cleanKey)) {
      return key;
    }
  }

  return null;
}

/**
 * Resolve a profile's target config from a map regardless of id vs v4Name key differences.
 */
export function resolveTargetConfig<T extends TargetConfigLike>(
  map: Record<string, T> | null | undefined,
  loc: LocationIdentifierLike | string
): T | undefined {
  const key = findTargetMapKey(map, loc);
  return key && map ? map[key] : undefined;
}

export function readLocalTargetsMap<T extends TargetConfigLike = TargetConfigLike>(
  weekStartStr: string
): Record<string, T> {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${weekStartStr}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {}
  return {};
}

export function writeLocalTargetsMap<T extends TargetConfigLike>(
  weekStartStr: string,
  map: Record<string, T>
): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${weekStartStr}`, JSON.stringify(map));
  } catch {}
}

function setPendingSyncTs(weekStartStr: string, ts: number | null): void {
  try {
    const key = `${PENDING_TS_PREFIX}${weekStartStr}`;
    if (ts === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(ts));
    }
  } catch {}
}

export function isTargetSyncPending(weekStartStr: string): boolean {
  if ((pendingCounts.get(weekStartStr) || 0) > 0) {
    return true;
  }
  try {
    const raw = localStorage.getItem(`${PENDING_TS_PREFIX}${weekStartStr}`);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < PENDING_WINDOW_MS;
  } catch {
    return false;
  }
}

/**
 * Merge server targets and cached local targets without letting stale localStorage overwrite fresh server state.
 */
export function mergeServerAndLocalTargets<T extends TargetConfigLike>(
  weekStartStr: string,
  serverTargets: Record<string, T> | null | undefined,
  localTargets: Record<string, T> | null | undefined
): Record<string, T> {
  const sMap = serverTargets && typeof serverTargets === 'object' ? serverTargets : {};
  const lMap = localTargets && typeof localTargets === 'object' ? localTargets : {};

  if (isTargetSyncPending(weekStartStr)) {
    return { ...sMap, ...lMap };
  }

  return { ...lMap, ...sMap };
}

export function emitTargetsUpdated(weekStartStr: string, targets: Record<string, any>): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(TARGETS_UPDATED_EVENT, {
        detail: { week: weekStartStr, targets },
      })
    );
  } catch {}
}

/**
 * Fetch fresh review targets for a week from the server (bypassing caches).
 */
export async function fetchTargetsFromServer(weekStartStr: string): Promise<{
  targets: Record<string, any>;
  weeklyDelivery: Record<string, number[]>;
} | null> {
  try {
    const res = await fetch(
      `/api/gbp/review-targets?week=${encodeURIComponent(weekStartStr)}&_t=${Date.now()}`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    return {
      targets: json.targets && typeof json.targets === 'object' ? json.targets : {},
      weeklyDelivery: json.weeklyDelivery && typeof json.weeklyDelivery === 'object' ? json.weeklyDelivery : {},
    };
  } catch {
    return null;
  }
}

export function emitTargetsSyncError(weekStartStr: string, message: string, status: number = 0): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(TARGETS_SYNC_ERROR_EVENT, {
        detail: { week: weekStartStr, message, status },
      })
    );
  } catch {}
}

/**
 * Strip server-computed display helper fields before saving targets back to backend/localStorage.
 */
function stripReadOnlyDisplayFields<T extends TargetConfigLike>(targetsMap: Record<string, T>): Record<string, T> {
  const cleaned: Record<string, T> = {};
  for (const [k, conf] of Object.entries(targetsMap || {})) {
    if (!conf || typeof conf !== 'object') continue;
    const copy = { ...conf };
    delete copy.resolvedAssignedStaff;
    delete copy.resolvedAssignedStaffPhone;
    cleaned[k] = copy;
  }
  return cleaned;
}

/**
 * Persist targets locally immediately, notify same-tab listeners, and queue an ordered POST to the server.
 */
export function syncTargetsToServer(
  weekStartStr: string,
  targetsMap: Record<string, any>
): Promise<Record<string, any> | null> {
  const cleanPayloadTargets = stripReadOnlyDisplayFields(targetsMap);
  writeLocalTargetsMap(weekStartStr, targetsMap);
  setPendingSyncTs(weekStartStr, Date.now());
  pendingCounts.set(weekStartStr, (pendingCounts.get(weekStartStr) || 0) + 1);
  emitTargetsUpdated(weekStartStr, targetsMap);

  const prevQueue = syncQueues.get(weekStartStr) || Promise.resolve(null);
  const nextTask = prevQueue
    .catch(() => null)
    .then(async () => {
      try {
        const payload = JSON.stringify({
          week: weekStartStr,
          targets: cleanPayloadTargets,
        });
        const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (csrfToken) {
          headers['X-CSRF-TOKEN'] = csrfToken;
        }

        const res = await fetch('/api/gbp/review-targets', {
          method: 'POST',
          headers,
          body: payload,
          keepalive: payload.length < 60000,
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          const msg = errJson?.error || errJson?.message || `Failed to save targets (HTTP ${res.status})`;
          console.error(`Failed to sync review targets (HTTP ${res.status}):`, msg);
          emitTargetsSyncError(weekStartStr, msg, res.status);
          return null;
        }

        const data = await res.json().catch(() => null);
        if (data?.success && data?.targets && typeof data.targets === 'object') {
          const isLastInQueue = (pendingCounts.get(weekStartStr) || 1) <= 1;
          if (isLastInQueue) {
            setPendingSyncTs(weekStartStr, null);
            writeLocalTargetsMap(weekStartStr, data.targets);
            emitTargetsUpdated(weekStartStr, data.targets);
          }
          return data.targets as Record<string, any>;
        }
        emitTargetsSyncError(weekStartStr, 'Unexpected response while saving targets.', res.status);
        return null;
      } catch (err: any) {
        console.error('Failed to sync review targets to server:', err);
        emitTargetsSyncError(weekStartStr, err?.message || 'Network error while saving targets.', 0);
        return null;
      } finally {
        const remaining = Math.max(0, (pendingCounts.get(weekStartStr) || 1) - 1);
        pendingCounts.set(weekStartStr, remaining);
        if (remaining === 0) {
          setPendingSyncTs(weekStartStr, null);
        }
      }
    });

  syncQueues.set(weekStartStr, nextTask);
  return nextTask;
}
