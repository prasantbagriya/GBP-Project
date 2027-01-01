/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Official GBP Review Team Configuration & Dynamic Wing Assignment Helpers
 */

import { resolveCanonicalSlug } from './profileIsolation';

export interface ReviewTeamMember {
  id: string;
  name: string;
  displayName: string;
  wingName: string;
  wingKeywords: string[];
  phone: string;
  cleanPhone: string;
  role: string;
}

/**
 * Keep static export empty so unauthenticated client bundles never ship staff names, phones, or branch lists.
 * Populated at runtime strictly after authentication via setRuntimeTeamMembers / registerProfileStaffMetadata.
 */
export const OFFICIAL_REVIEW_TEAM: ReviewTeamMember[] = [];

let runtimeTeamMembers: ReviewTeamMember[] = [];
let runtimeTeamMembersLoaded = false;
const runtimeProfileStaffMap = new Map<string, ReviewTeamMember[]>();
const runtimeProfilePhoneMap = new Map<string, string>();

export function isRuntimeTeamMembersLoaded(): boolean {
  return runtimeTeamMembersLoaded;
}

export function resolveLocationSlug(text: string): string | null {
  return resolveCanonicalSlug(text);
}

function splitAssignedWings(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(',').map((w) => w.trim()).filter(Boolean);
  const hasLocationSuffix = parts.some((p) => {
    const lower = p.toLowerCase();
    return (
      lower === 'sikar' ||
      lower === 'jaipur' ||
      lower === 'rajasthan' ||
      lower === 'india' ||
      lower.startsWith('sikar ') ||
      lower.startsWith('sikar-') ||
      lower.startsWith('jaipur ')
    );
  });
  return hasLocationSuffix ? [trimmed] : parts;
}

export function setRuntimeTeamMembers(apiMembers: any[]): void {
  if (!Array.isArray(apiMembers)) return;
  runtimeTeamMembersLoaded = true;
  runtimeTeamMembers = apiMembers
    .filter((m) => m && m.status !== 'inactive' && m.role !== 'admin' && m.name)
    .map((m) => {
      const cleanName = String(m.name).trim();
      const displayName = cleanName.replace(/\s*\([^)]*\)\s*$/, '').trim() || cleanName;
      const rawWings: string[] = Array.isArray(m.assigned_wings) && m.assigned_wings.length > 0
        ? m.assigned_wings.map((w: any) => String(w).trim()).filter(Boolean)
        : splitAssignedWings(String(m.assigned_wing || m.wingName || ''));
      const wing = rawWings.filter((w) => w !== '*' && w.toLowerCase() !== 'all').join(' | ');
      const keywords = wing
        ? wing
            .toLowerCase()
            .split(/[\s,\-\(\)\/|]+/)
            .filter((k) => k.length >= 3)
        : [];
      const phone = String(m.phone || '').trim();
      return {
        id: String(m.id ?? cleanName),
        name: displayName,
        displayName,
        wingName: wing,
        wingKeywords: keywords,
        phone,
        cleanPhone: phone.replace(/[^0-9]/g, ''),
        role: 'Team Member',
      };
    });
}

export function registerProfileStaffMetadata(locations: any[]): void {
  if (!Array.isArray(locations)) return;
  for (const loc of locations) {
    const titleKey = String(loc?.title || '').toLowerCase().trim();
    const idKey = String(loc?.id || loc?.name || '').toLowerCase().trim();
    const v4Key = String(loc?.v4Name || '').toLowerCase().trim();
    const staffNames: string[] = Array.isArray(loc?.assignedStaff) ? loc.assignedStaff : [];
    const rawPhoneStr = String(loc?.assignedStaffPhone || '').trim();
    const staffPhones = rawPhoneStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (staffNames.length > 0) {
      const alignedPhones = staffPhones.length === staffNames.length;
      const entries: ReviewTeamMember[] = staffNames.map((name, idx) => {
        const phone = alignedPhones ? (staffPhones[idx] || '') : '';
        return {
          id: `rt_${titleKey}_${idx}`,
          name,
          displayName: name,
          wingName: String(loc?.title || ''),
          wingKeywords: [],
          phone,
          cleanPhone: phone.replace(/[^0-9]/g, ''),
          role: 'Team Member',
        };
      });
      if (titleKey) {
        runtimeProfileStaffMap.set(titleKey, entries);
        if (rawPhoneStr) runtimeProfilePhoneMap.set(titleKey, rawPhoneStr);
        else runtimeProfilePhoneMap.delete(titleKey);
      }
      if (idKey) {
        runtimeProfileStaffMap.set(idKey, entries);
        if (rawPhoneStr) runtimeProfilePhoneMap.set(idKey, rawPhoneStr);
        else runtimeProfilePhoneMap.delete(idKey);
      }
      if (v4Key) {
        runtimeProfileStaffMap.set(v4Key, entries);
        if (rawPhoneStr) runtimeProfilePhoneMap.set(v4Key, rawPhoneStr);
        else runtimeProfilePhoneMap.delete(v4Key);
      }
    } else {
      if (titleKey) {
        runtimeProfileStaffMap.delete(titleKey);
        runtimeProfilePhoneMap.delete(titleKey);
      }
      if (idKey) {
        runtimeProfileStaffMap.delete(idKey);
        runtimeProfilePhoneMap.delete(idKey);
      }
      if (v4Key) {
        runtimeProfileStaffMap.delete(v4Key);
        runtimeProfilePhoneMap.delete(v4Key);
      }
    }
  }
}

/**
 * Get assigned members for a given profile title or identifier from runtime authenticated data.
 */
export function getAssignedStaffMembersForProfile(titleOrId: string = ''): ReviewTeamMember[] {
  const s = (titleOrId || '').toLowerCase().trim();
  if (!s) return [];

  // Prefer live Team Management assignments when loaded; never resurrect stale metadata if empty
  if (runtimeTeamMembersLoaded) {
    const sSlug = resolveLocationSlug(s);
    return runtimeTeamMembers.filter((m) => {
      if (!m.wingName) return false;
      const wings = m.wingName
        .toLowerCase()
        .split('|')
        .map((w) => w.trim())
        .filter(Boolean);
      for (const w of wings) {
        const wSlug = resolveLocationSlug(w);
        if (sSlug && wSlug) {
          if (sSlug === wSlug) return true;
          continue;
        }
        if (s === w || s.includes(w) || w.includes(s)) return true;
        const wTokens = w.split(/[\s,\-\(\)\/]+/).filter((k) => k.length >= 3);
        if (wTokens.length > 0 && wTokens.every((kw) => s.includes(kw))) return true;
      }
      return false;
    });
  }

  const exact = runtimeProfileStaffMap.get(s);
  if (exact && exact.length > 0) {
    return exact;
  }

  const sSlug = resolveLocationSlug(s);
  for (const [k, members] of runtimeProfileStaffMap.entries()) {
    if (!k) continue;
    const kSlug = resolveLocationSlug(k);
    if (sSlug && kSlug) {
      if (sSlug === kSlug) return members;
      continue;
    }
    if (s === k) {
      return members;
    }
  }

  return [];
}

/**
 * Returns bracketed string e.g. "(Member Name)"
 */
export function getAssignedStaffBracket(titleOrId: string = ''): string {
  const members = getAssignedStaffMembersForProfile(titleOrId);
  if (members.length === 0) return '';
  const names = members.map((m) => m.name).join(', ');
  return `(${names})`;
}

/**
 * Ensures phone number strictly has +91 prefix and clean standard spacing
 */
export function formatPhoneWithPlus91(phone?: string): string {
  if (!phone) return '';
  const digitsOnly = phone.replace(/[^0-9]/g, '');
  if (!digitsOnly) return '';

  let tenDigit = digitsOnly;
  if (tenDigit.length === 12 && tenDigit.startsWith('91')) {
    tenDigit = tenDigit.substring(2);
  } else if (tenDigit.length === 11 && tenDigit.startsWith('0')) {
    tenDigit = tenDigit.substring(1);
  }

  if (tenDigit.length === 10) {
    return `+91 ${tenDigit.substring(0, 5)} ${tenDigit.substring(5)}`;
  }

  return phone.startsWith('+91') ? phone : `+91 ${phone.replace(/^\+/, '')}`;
}

/**
 * Returns formatted unique phone numbers with +91 prefix for the assigned staff.
 */
export function getAssignedStaffPhone(titleOrId: string = ''): string {
  const s = (titleOrId || '').toLowerCase().trim();
  if (!s) return '';

  if (!runtimeTeamMembersLoaded) {
    const exactPhone = runtimeProfilePhoneMap.get(s);
    if (exactPhone) return exactPhone;

    const sSlug = resolveLocationSlug(s);
    for (const [k, phoneVal] of runtimeProfilePhoneMap.entries()) {
      if (!k || !phoneVal) continue;
      const kSlug = resolveLocationSlug(k);
      if (sSlug && kSlug) {
        if (sSlug === kSlug) return phoneVal;
        continue;
      }
      if (s === k) return phoneVal;
    }
  }

  const members = getAssignedStaffMembersForProfile(titleOrId);
  if (members.length === 0) return '';
  return Array.from(
    new Set(members.map((m) => formatPhoneWithPlus91(m.phone)).filter(Boolean))
  ).join(', ');
}

/**
 * Returns array of formatted unique phone numbers with +91 prefix
 */
export function getAssignedStaffPhones(titleOrId: string = ''): string[] {
  const raw = getAssignedStaffPhone(titleOrId);
  if (!raw) return [];
  return raw.split(',').map((p) => p.trim()).filter(Boolean);
}

/**
 * Formats a wing title with its bracketed assigned staff name
 */
export function formatWingWithStaff(title: string, boldTitle: boolean = false): string {
  const bracket = getAssignedStaffBracket(title);
  const formattedTitle = boldTitle ? `*${title}*` : title;
  return bracket ? `${formattedTitle} ${bracket}` : formattedTitle;
}
