import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Target, 
  Users, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  Share2, 
  Download, 
  Printer, 
  Plus, 
  Trash2, 
  X, 
  RefreshCw, 
  Check, 
  Copy, 
  Send, 
  Phone, 
  FileText, 
  Flame, 
  TrendingUp, 
  TrendingDown, 
  Clock, 
  ArrowRight, 
  ShieldCheck, 
  Dices, 
  Edit2, 
  Building2, 
  Star, 
  FileSpreadsheet, 
  Layers, 
  ArrowUpDown, 
  Sun, 
  Moon, 
  Zap, 
  Shuffle, 
  ExternalLink, 
  Lock,
  Info,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Location, ProfileReportItem, MultiProfileReportData, PanelUser } from '../types';
import { getBusinessIstCalendarInfo } from '../utils/dateUtils';
import { isItemAllowedForMember } from '../utils/profileIsolation';
import { escapeHtml } from '../utils/htmlUtils';
import {
  TARGETS_SYNC_ERROR_EVENT,
  TARGETS_UPDATED_EVENT,
  fetchTargetsFromServer,
  findTargetMapKey,
  mergeServerAndLocalTargets,
  normalizeTargetMemberId,
  readLocalTargetsMap,
  resolveTargetConfig,
  stripLocationPrefix,
  syncTargetsToServer,
  writeLocalTargetsMap,
} from '../utils/reviewTargetsSync';
import { 
  OFFICIAL_REVIEW_TEAM, 
  getAssignedStaffBracket, 
  getAssignedStaffMembersForProfile,
  getAssignedStaffPhone,
  formatPhoneWithPlus91,
  setRuntimeTeamMembers,
  registerProfileStaffMetadata
} from '../utils/reviewTeam';

export interface TargetMember {
  id: string;
  name: string;
  phone?: string;
  role?: string;
}

export interface ProfileTargetConfig {
  weeklyTarget: number;
  dailyTargets: number[]; // 7 elements (Mon-Sun)
  verifiedReviews: number[]; // 7 elements
  isVerified: boolean[]; // 7 elements
  assignedMemberIds?: string[];
  hasCustomAssignment?: boolean;
  memberAssignments?: {
    [dayIndex: number]: {
      memberId: string;
      memberName: string;
      count: number;
    }[];
  };
}

interface DailyReviewTargetPageProps {
  userEmail?: string | null;
  currentUser?: PanelUser | null;
  onSelectLocation?: (locationName: string) => void;
}

const DAY_NAMES = [
  { en: 'Monday', hi: 'सोमवार' },
  { en: 'Tuesday', hi: 'मंगलवार' },
  { en: 'Wednesday', hi: 'बुधवार' },
  { en: 'Thursday', hi: 'गुरुवार' },
  { en: 'Friday', hi: 'शुक्रवार' },
  { en: 'Saturday', hi: 'शनिवार' },
  { en: 'Sunday', hi: 'रविवार' },
];

export const DailyReviewTargetPage: React.FC<DailyReviewTargetPageProps> = ({
  userEmail,
  currentUser,
  onSelectLocation
}) => {
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState<MultiProfileReportData | null>(null);
  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const [istTick, setIstTick] = useState(0);
  const [teamApiLoaded, setTeamApiLoaded] = useState(false);
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>({});
  const [focusedProfileId, setFocusedProfileId] = useState<string>('all');
  const [serverDeliveryMap, setServerDeliveryMap] = useState<Record<string, number[]>>({});
  const [copiedProfileWa, setCopiedProfileWa] = useState(false);
  const locationsRef = useRef<ProfileReportItem[]>([]);
  const loadReqIdRef = useRef(0);
  const membersRef = useRef<TargetMember[]>([]);
  const teamApiLoadedRef = useRef(false);
  const activeWeekStartRef = useRef('');

  const todayIstCal = useMemo(() => getBusinessIstCalendarInfo(0), [istTick]);

  // Week Selector (Monday to Sunday, IST 5:00 AM cutoff)
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const weekInfo = useMemo(() => {
    const weekCal = getBusinessIstCalendarInfo(weekOffset * 7, todayIstCal.weekStartStr);
    const [y, m, d] = weekCal.weekStartStr.split('-').map(Number);
    const monday = new Date(y, m - 1, d, 0, 0, 0, 0);
    const sunday = new Date(y, m - 1, d + 6, 23, 59, 59, 999);

    const endDateStr = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`;

    return {
      monday,
      sunday,
      startDateStr: weekCal.weekStartStr,
      endDateStr,
      formattedRange: `${monday.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} – ${sunday.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`
    };
  }, [weekOffset, todayIstCal.weekStartStr]);

  activeWeekStartRef.current = weekInfo.startDateStr;

  const getDayDate = (dayIdx: number): Date => {
    const d = new Date(weekInfo.monday);
    d.setDate(d.getDate() + dayIdx);
    return d;
  };

  const getDayDateStr = (dayIdx: number): string => {
    const d = getDayDate(dayIdx);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const currentDayIndex = todayIstCal.dayIdx;

  const [activeViewDayIdx, setActiveViewDayIdx] = useState<number>(currentDayIndex);

  const jumpToDateStr = (targetDateStr: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)) return;
    const targetCal = getBusinessIstCalendarInfo(0, targetDateStr);
    const [ty, tm, td] = targetCal.weekStartStr.split('-').map(Number);
    const [cy, cm, cd] = todayIstCal.weekStartStr.split('-').map(Number);
    const targetMondayMs = Date.UTC(ty, tm - 1, td);
    const currentMondayMs = Date.UTC(cy, cm - 1, cd);
    const diffWeeks = Math.round((targetMondayMs - currentMondayMs) / (7 * 86400000));
    setWeekOffset(diffWeeks);
    setActiveViewDayIdx(targetCal.dayIdx);
  };

  // Group Members (Synced strictly from active SQL team records)
  const [members, setMembers] = useState<TargetMember[]>([]);

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');

  // Target Configurations per Profile ID: { [profileId]: ProfileTargetConfig }
  const [targetsMap, setTargetsMap] = useState<{ [profileId: string]: ProfileTargetConfig }>({});
  
  // Notice Banner Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Helper: check if a day is completed or past (LOCKED)
  // "monday vale me complete hone ke bad me refresh karte monday me change nahi hoga, week complete hone ke bad me hi us per kam hoga"
  const isDayCompletedOrPast = (dayIdx: number, conf?: ProfileTargetConfig): boolean => {
    if (!conf) return false;
    // If explicitly verified/completed, it is permanently locked
    if (conf.isVerified[dayIdx]) return true;
    // If in the current week (weekOffset === 0), any day strictly before today has passed and is locked
    if (weekOffset === 0 && dayIdx < currentDayIndex) return true;
    // If in a past week (weekOffset < 0), all 7 days are locked
    if (weekOffset < 0) return true;
    return false;
  };

  // Load Report Data
  useEffect(() => {
    fetchData();
  }, []);

  // Load and sync team members strictly from SQL database (admin-only endpoint to avoid 403 noise for members)
  useEffect(() => {
    if (currentUser?.role !== 'admin') {
      return;
    }

    const loadTeamFromApi = async () => {
      try {
        const res = await fetch(`/api/team/members?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
        });
        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.members)) {
          setRuntimeTeamMembers(data.members);
          teamApiLoadedRef.current = true;
          setTeamApiLoaded(true);
          const freshDbMembers: TargetMember[] = data.members
            .filter((dbM: any) => dbM && dbM.status !== 'inactive' && dbM.name)
            .map((dbM: any) => ({
              id: 'u_' + dbM.id,
              name: String(dbM.name).trim(),
              phone: dbM.phone ? String(dbM.phone).trim() : undefined,
              role: dbM.role === 'admin' ? 'Admin' : 'Team Member',
            }));
          membersRef.current = freshDbMembers;
          setMembers(freshDbMembers);
          try {
            localStorage.setItem('gbp_global_target_members', JSON.stringify(freshDbMembers));
          } catch {}
        }
      } catch (err) {
        console.error('Failed to load team from API', err);
      }
    };

    loadTeamFromApi();

    const handleTeamUpdate = () => {
      loadTeamFromApi();
    };

    window.addEventListener('gbp_team_updated', handleTeamUpdate);
    window.addEventListener('storage', handleTeamUpdate);
    return () => {
      window.removeEventListener('gbp_team_updated', handleTeamUpdate);
      window.removeEventListener('storage', handleTeamUpdate);
    };
  }, [currentUser?.role]);

  const fetchData = async (forceRefresh: boolean = false) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/gbp/multi-profile-report${forceRefresh ? '?refresh=true' : ''}`);
      if (res.ok) {
        const data: MultiProfileReportData = await res.json();
        if (data.locations) {
          registerProfileStaffMetadata(data.locations);
          // Strict Profile Isolation: Non-admin members ONLY see their assigned profile
          if (currentUser && currentUser.role !== 'admin') {
            data.locations = data.locations.filter(l => isItemAllowedForMember(l.title || '', l.id || l.name || '', currentUser));
          }

          // Sort strictly lowest rating first (Ascending order)
          data.locations.sort((a, b) => {
            const ratingA = Number(a.averageRating) || 0;
            const ratingB = Number(b.averageRating) || 0;
            if (ratingA !== ratingB) return ratingA - ratingB;
            return (Number(a.totalReviews) || 0) - (Number(b.totalReviews) || 0);
          });
          // Retain only profiles that are NOT deselected
          let deselectedList: string[] = [];
          try {
            const raw = localStorage.getItem('gbp_whatsapp_deselected_profiles');
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) deselectedList = parsed;
            }
          } catch {}
          const isDeselected = (l: ProfileReportItem) => {
            return deselectedList.includes(l.id) || 
                   Boolean(l.name && deselectedList.includes(l.name)) || 
                   Boolean(l.title && deselectedList.includes(l.title));
          };
          setSelectedProfileIds(data.locations.filter(l => !isDeselected(l)).map(l => l.id));
        }
        setReportData(data);
        loadTargetConfigs(data.locations || []);

        if (forceRefresh) {
          showNotice('Live review counts refreshed from Google Business Profile.');
        }
      } else {
        const errData = await res.json().catch(() => null);
        const msg = errData?.message || errData?.error || `Failed to fetch profiles (HTTP ${res.status})`;
        setErrorMessage(msg);
      }
    } catch (e: any) {
      console.error('Failed to load multi-profile report:', e);
      setErrorMessage(e?.message || 'Network error while loading profiles');
    } finally {
      setLoading(false);
    }
  };

  // Helper to load or generate default targets map for loaded locations
  const loadTargetConfigs = async (locs: ProfileReportItem[], weekStartOverride?: string) => {
    const requestedWeek = weekStartOverride || activeWeekStartRef.current;
    const reqId = ++loadReqIdRef.current;
    const savedMap: { [id: string]: ProfileTargetConfig } = readLocalTargetsMap<ProfileTargetConfig>(requestedWeek);

    // Fetch server targets and server delivery data (bypass browser cache)
    const serverRes = await fetchTargetsFromServer(requestedWeek);
    // Drop stale/out-of-order responses when the user switches weeks or jumps dates rapidly
    if (reqId !== loadReqIdRef.current || requestedWeek !== activeWeekStartRef.current) {
      return;
    }

    const latestMembers = membersRef.current;
    const isTeamLoaded = teamApiLoadedRef.current;
    const serverTargets: { [id: string]: ProfileTargetConfig } = serverRes?.targets || {};
    const serverWeeklyDelivery: { [id: string]: number[] } = serverRes?.weeklyDelivery || {};

    const newMap: { [id: string]: ProfileTargetConfig } = mergeServerAndLocalTargets(
      requestedWeek,
      serverTargets,
      savedMap
    );

    const stripBranchSuffix = (s: string) =>
      s.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const staffNamesMatchExact = (a: string, b: string) => {
      const al = a.toLowerCase().trim();
      const bl = b.toLowerCase().trim();
      if (!al || !bl) return false;
      if (al === bl) return true;
      const ab = stripBranchSuffix(a);
      const bb = stripBranchSuffix(b);
      return Boolean(ab && bb && ab === bb);
    };

    const resolvePermanentIds = (titleOrId: string): string[] => {
      const permanentMembers = getAssignedStaffMembersForProfile(titleOrId);
      return Array.from(
        new Set(
          permanentMembers
            .map(pm => {
              const pmNorm = normalizeTargetMemberId(pm.id);
              if (pmNorm && latestMembers.some(m => m.id === pmNorm)) {
                return pmNorm;
              }
              const matched = latestMembers.find(m => staffNamesMatchExact(m.name, pm.name));
              return matched ? matched.id : '';
            })
            .filter(Boolean)
        )
      );
    };

    const resolveServerDeliv = (loc: ProfileReportItem): number[] => {
      const candidates = [loc.id, loc.name, loc.v4Name].filter((v): v is string => Boolean(v && v.trim()));
      for (const c of candidates) {
        if (Array.isArray(serverWeeklyDelivery[c])) {
          return serverWeeklyDelivery[c];
        }
      }
      const cleanCandidates = candidates.map(stripLocationPrefix).filter(Boolean);
      for (const [k, arr] of Object.entries(serverWeeklyDelivery)) {
        const cleanK = stripLocationPrefix(k);
        if (cleanK && cleanCandidates.includes(cleanK) && Array.isArray(arr)) {
          return arr;
        }
      }
      return [0, 0, 0, 0, 0, 0, 0];
    };

    setServerDeliveryMap(serverWeeklyDelivery);

    locs.forEach((loc) => {
      const permanentIds = resolvePermanentIds(loc.title || loc.name || loc.id);
      const serverDeliv = resolveServerDeliv(loc);
      const existingKey = findTargetMapKey(newMap, loc);

      if (!existingKey || !newMap[existingKey]) {
        const weekly = 35;
        const daily = [5, 5, 5, 5, 5, 5, 5];
        newMap[loc.id] = {
          weeklyTarget: weekly,
          dailyTargets: daily,
          verifiedReviews: [...serverDeliv],
          isVerified: [false, false, false, false, false, false, false],
          assignedMemberIds: permanentIds.length > 0 ? permanentIds : [],
          hasCustomAssignment: false,
          memberAssignments: {}
        };
      } else {
        const resolvedKey = existingKey;
        if (resolvedKey !== loc.id && !newMap[loc.id]) {
          newMap[loc.id] = newMap[resolvedKey];
          delete newMap[resolvedKey];
        }
        const existing = newMap[loc.id];
        if (Array.isArray(existing.assignedMemberIds)) {
          const normIds = Array.from(
            new Set(existing.assignedMemberIds.map(id => normalizeTargetMemberId(id)).filter(Boolean))
          ).filter(id => !isTeamLoaded || latestMembers.some(m => m.id === id));
          if (normIds.length !== existing.assignedMemberIds.length) {
            existing.assignedMemberIds = normIds;
            if (normIds.length === 0 && existing.hasCustomAssignment) {
              existing.hasCustomAssignment = false;
            }
          }
        }
        if (!existing.hasCustomAssignment && isTeamLoaded) {
          existing.assignedMemberIds = permanentIds;
        }

        // Always keep verifiedReviews synced with real system delivery when system count is higher
        // (prevents mid-day partial counts from freezing permanently at 0, 1, or 4)
        if (!existing.verifiedReviews || !Array.isArray(existing.verifiedReviews) || existing.verifiedReviews.length !== 7) {
          existing.verifiedReviews = [...serverDeliv];
        } else {
          const updatedVerified = [...existing.verifiedReviews];
          for (let d = 0; d < 7; d++) {
            const sVal = Number(serverDeliv[d] || 0);
            const curVal = Number(updatedVerified[d] || 0);
            if (sVal > curVal || (!existing.isVerified?.[d] && sVal > 0 && curVal === 0)) {
              updatedVerified[d] = sVal;
            }
          }
          existing.verifiedReviews = updatedVerified;
        }
      }
    });

    writeLocalTargetsMap(requestedWeek, newMap);
    setTargetsMap(newMap);
  };

  useEffect(() => {
    membersRef.current = members;
  }, [members]);

  useEffect(() => {
    teamApiLoadedRef.current = teamApiLoaded;
  }, [teamApiLoaded]);

  useEffect(() => {
    locationsRef.current = reportData?.locations || [];
  }, [reportData?.locations]);

  // Re-load targets whenever the selected week changes or another tab/window updates them
  useEffect(() => {
    if (locationsRef.current.length > 0) {
      loadTargetConfigs(locationsRef.current, weekInfo.startDateStr);
    }

    const handleTargetsEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ week?: string; targets?: Record<string, ProfileTargetConfig> }>;
      if (customEv.detail?.week === weekInfo.startDateStr && customEv.detail.targets) {
        setTargetsMap(customEv.detail.targets);
      }
    };

    const handleSyncError = (ev: Event) => {
      const customEv = ev as CustomEvent<{ week?: string; message?: string }>;
      if (customEv.detail?.week === weekInfo.startDateStr && customEv.detail.message) {
        showNotice(`Save failed: ${customEv.detail.message}`);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const freshToday = getBusinessIstCalendarInfo(0);
        const freshWeekStart = getBusinessIstCalendarInfo(weekOffset * 7, freshToday.weekStartStr).weekStartStr;
        setIstTick(t => t + 1);
        if (freshWeekStart === weekInfo.startDateStr && locationsRef.current.length > 0) {
          loadTargetConfigs(locationsRef.current, freshWeekStart);
        }
      }
    };

    window.addEventListener(TARGETS_UPDATED_EVENT, handleTargetsEvent);
    window.addEventListener(TARGETS_SYNC_ERROR_EVENT, handleSyncError);
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(TARGETS_UPDATED_EVENT, handleTargetsEvent);
      window.removeEventListener(TARGETS_SYNC_ERROR_EVENT, handleSyncError);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [weekOffset, weekInfo.startDateStr]);

  const saveTargetConfigs = async (updatedMap: { [id: string]: ProfileTargetConfig }) => {
    setTargetsMap(updatedMap);
    try {
      // Persist to historical daily snapshots for weekly & customized reports
      const historyKey = 'gbp_daily_locked_history';
      let historyMap: Record<string, { [id: string]: ProfileTargetConfig }> = {};
      try {
        const existing = localStorage.getItem(historyKey);
        if (existing) historyMap = JSON.parse(existing);
      } catch {}
      historyMap[weekInfo.startDateStr] = updatedMap;
      localStorage.setItem(historyKey, JSON.stringify(historyMap));

      await syncTargetsToServer(weekInfo.startDateStr, updatedMap);
    } catch (e) {
      console.error('Failed to save targets map:', e);
    }
  };

  // ================= 1 TO 10 RANDOM DAILY TARGET GENERATOR =================
  const generateRandom1to10Targets = (weeklyTarget: number): number[] => {
    if (weeklyTarget <= 0) return [0, 0, 0, 0, 0, 0, 0];
    
    const maxCap = weeklyTarget > 70 ? Math.ceil(weeklyTarget / 5) : 10;
    const minCap = weeklyTarget >= 7 ? 1 : 0;

    let counts: number[] = Array.from({ length: 7 }, () => minCap);
    let remaining = weeklyTarget - (minCap * 7);

    if (remaining < 0) {
      counts = [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < weeklyTarget; i++) counts[i] = 1;
      return counts;
    }

    let iterations = 0;
    while (remaining > 0 && iterations < 500) {
      iterations++;
      const eligibleIndices = counts
        .map((val, idx) => (val < maxCap ? idx : -1))
        .filter(idx => idx !== -1);
      
      if (eligibleIndices.length === 0) {
        counts[Math.floor(Math.random() * 7)] += 1;
        remaining--;
      } else {
        const chosen = eligibleIndices[Math.floor(Math.random() * eligibleIndices.length)];
        counts[chosen] += 1;
        remaining--;
      }
    }

    for (let i = counts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [counts[i], counts[j]] = [counts[j], counts[i]];
    }

    return counts;
  };

  // ================= SMART REBALANCE UNLOCKED DAYS =================
  // Keeps completed / past days (Monday, etc.) permanently frozen and unchanged!
  // Only re-distributes remaining target to active and future unlocked days.
  const rebalanceUnlockedDays = (
    weeklyTarget: number,
    currentDaily: number[],
    lockedIndices: number[]
  ): number[] => {
    const result = [...currentDaily];
    const unlockedIndices = [0, 1, 2, 3, 4, 5, 6].filter(i => !lockedIndices.includes(i));
    
    if (unlockedIndices.length === 0) {
      return result;
    }

    let lockedSum = 0;
    lockedIndices.forEach(idx => {
      lockedSum += (result[idx] || 0);
    });

    const remainingTarget = Math.max(0, weeklyTarget - lockedSum);
    const numUnlocked = unlockedIndices.length;

    const maxCap = remainingTarget > (numUnlocked * 10) 
      ? Math.ceil(remainingTarget / Math.max(1, numUnlocked - 1)) 
      : 10;
    const minCap = remainingTarget >= numUnlocked ? 1 : 0;

    let counts: number[] = Array.from({ length: numUnlocked }, () => minCap);
    let remaining = remainingTarget - (minCap * numUnlocked);

    if (remaining < 0) {
      counts = Array.from({ length: numUnlocked }, () => 0);
      for (let i = 0; i < remainingTarget; i++) counts[i] = 1;
    } else {
      let iter = 0;
      while (remaining > 0 && iter < 500) {
        iter++;
        const eligible = counts
          .map((v, i) => (v < maxCap ? i : -1))
          .filter(i => i !== -1);
        if (eligible.length === 0) {
          counts[Math.floor(Math.random() * numUnlocked)] += 1;
          remaining--;
        } else {
          const chosen = eligible[Math.floor(Math.random() * eligible.length)];
          counts[chosen] += 1;
          remaining--;
        }
      }

      for (let i = counts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [counts[i], counts[j]] = [counts[j], counts[i]];
      }
    }

    unlockedIndices.forEach((dayIdx, i) => {
      result[dayIdx] = counts[i];
    });

    return result;
  };

  const resolveProfileTargetKey = (profileId: string): string => {
    const loc = activeProfiles.find(p => p.id === profileId) || reportData?.locations?.find(l => l.id === profileId);
    return findTargetMapKey(targetsMap, loc || profileId) || profileId;
  };

  // Re-shuffle a single profile's targets (Preserves completed/past days like Monday)
  const handleRandomizeProfile = (profileId: string) => {
    const targetKey = resolveProfileTargetKey(profileId);
    const current = targetsMap[targetKey] || {
      weeklyTarget: 35,
      dailyTargets: [5, 5, 5, 5, 5, 5, 5],
      verifiedReviews: [0, 0, 0, 0, 0, 0, 0],
      isVerified: [false, false, false, false, false, false, false],
      assignedMemberIds: [],
      memberAssignments: {}
    };

    const lockedIndices: number[] = [];
    for (let i = 0; i < 7; i++) {
      if (isDayCompletedOrPast(i, current)) {
        lockedIndices.push(i);
      }
    }

    if (lockedIndices.length === 7) {
      showNotice('All days of this week are completed and locked. Cannot re-shuffle past completed week.');
      return;
    }

    const newDaily = rebalanceUnlockedDays(current.weeklyTarget, current.dailyTargets, lockedIndices);

    const updated = {
      ...targetsMap,
      [targetKey]: {
        ...current,
        dailyTargets: newDaily
      }
    };
    saveTargetConfigs(updated);

    const lockedDayNames = lockedIndices.map(i => DAY_NAMES[i].en).join(', ');
    const msg = lockedIndices.length > 0
      ? `Re-shuffled remaining days (${lockedDayNames} kept locked & unchanged).`
      : 'Re-shuffled random 1–10 daily targets for profile.';
    showNotice(msg);
  };

  // Re-shuffle ALL profiles at once (Requires explicit user confirmation so targets never change accidentally)
  const handleRandomizeAllProfiles = () => {
    if (!window.confirm('Overwrite remaining unlocked daily targets for all profiles with random 1–10 values? Existing custom targets for unlocked days will be replaced.')) {
      return;
    }

    const updated = { ...targetsMap };
    let totalLockedCount = 0;

    activeProfiles.forEach(p => {
      const targetKey = resolveProfileTargetKey(p.id);
      const current = updated[targetKey] || {
        weeklyTarget: 35,
        dailyTargets: [5, 5, 5, 5, 5, 5, 5],
        verifiedReviews: [0, 0, 0, 0, 0, 0, 0],
        isVerified: [false, false, false, false, false, false, false],
        assignedMemberIds: [],
        memberAssignments: {}
      };

      const lockedIndices: number[] = [];
      for (let i = 0; i < 7; i++) {
        if (isDayCompletedOrPast(i, current)) {
          lockedIndices.push(i);
        }
      }

      if (lockedIndices.length < 7) {
        const newDaily = rebalanceUnlockedDays(current.weeklyTarget, current.dailyTargets, lockedIndices);
        updated[targetKey] = {
          ...current,
          dailyTargets: newDaily
        };
        totalLockedCount += lockedIndices.length;
      }
    });

    saveTargetConfigs(updated);
    showNotice(
      totalLockedCount > 0
        ? `Re-shuffled remaining days for all profiles! (Past/completed days like Monday remain locked).`
        : `Re-shuffled random 1–10 daily targets for all ${activeProfiles.length} profiles!`
    );
  };

  // Update weekly target for a profile
  const handleUpdateWeeklyTarget = (profileId: string, val: number) => {
    const safeVal = Math.max(0, val);
    const targetKey = resolveProfileTargetKey(profileId);
    const current = targetsMap[targetKey] || {
      weeklyTarget: safeVal,
      dailyTargets: [5, 5, 5, 5, 5, 5, 5],
      verifiedReviews: [0, 0, 0, 0, 0, 0, 0],
      isVerified: [false, false, false, false, false, false, false],
      assignedMemberIds: [],
      memberAssignments: {}
    };

    const lockedIndices: number[] = [];
    for (let i = 0; i < 7; i++) {
      if (isDayCompletedOrPast(i, current)) {
        lockedIndices.push(i);
      }
    }

    const newDaily = rebalanceUnlockedDays(safeVal, current.dailyTargets, lockedIndices);
    const updated = {
      ...targetsMap,
      [targetKey]: {
        ...current,
        weeklyTarget: safeVal,
        dailyTargets: newDaily
      }
    };
    saveTargetConfigs(updated);
  };

  // Sync non-custom assigned members strictly with live active DB members (and strip deleted/inactive users everywhere)
  useEffect(() => {
    if (!teamApiLoaded || !reportData?.locations) return;
    const stripSuffix = (s: string) =>
      s.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

    setTargetsMap(prev => {
      let changed = false;
      const next = { ...prev };
      for (const loc of reportData.locations || []) {
        const key = findTargetMapKey(next, loc);
        if (!key || !next[key]) continue;
        const conf = next[key];

        if (conf.hasCustomAssignment) {
          const currentIds = (conf.assignedMemberIds || [])
            .map(id => normalizeTargetMemberId(id))
            .filter(id => id && members.some(m => m.id === id));
          if (JSON.stringify(currentIds) !== JSON.stringify(conf.assignedMemberIds || [])) {
            next[key] = {
              ...conf,
              assignedMemberIds: currentIds,
              hasCustomAssignment: currentIds.length > 0 ? true : false,
            };
            changed = true;
          }
          continue;
        }

        const perm = getAssignedStaffMembersForProfile(loc.title || loc.name || loc.id);
        const resolved = Array.from(
          new Set(
            perm
              .map(pm => {
                const pmNorm = normalizeTargetMemberId(pm.id);
                if (pmNorm && members.some(m => m.id === pmNorm)) {
                  return pmNorm;
                }
                const pmBase = stripSuffix(pm.name);
                const pmLower = pm.name.toLowerCase().trim();
                return members.find(m => {
                  const mBase = stripSuffix(m.name);
                  const mLower = m.name.toLowerCase().trim();
                  return mLower === pmLower || Boolean(mBase && pmBase && mBase === pmBase);
                })?.id;
              })
              .filter((id): id is string => Boolean(id))
          )
        );
        if (JSON.stringify(resolved) !== JSON.stringify(conf.assignedMemberIds || [])) {
          next[key] = { ...conf, assignedMemberIds: resolved };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [members, teamApiLoaded, reportData]);

  // Assign staff member to a profile
  const handleAssignMemberToProfile = (profileId: string, memberId: string) => {
    const targetKey = resolveProfileTargetKey(profileId);
    const current = targetsMap[targetKey] || {
      weeklyTarget: 35,
      dailyTargets: [5, 5, 5, 5, 5, 5, 5],
      verifiedReviews: [0, 0, 0, 0, 0, 0, 0],
      isVerified: [false, false, false, false, false, false, false],
      assignedMemberIds: [],
      memberAssignments: {}
    };

    const loc = activeProfiles.find(p => p.id === profileId) || reportData?.locations?.find(l => l.id === profileId);
    const branchIds = memberId
      ? [memberId]
      : getAssignedStaffMembersForProfile(loc?.title || loc?.name || profileId)
          .map(pm => normalizeTargetMemberId(pm.id))
          .filter(id => Boolean(id) && members.some(m => m.id === id));

    const updated = {
      ...targetsMap,
      [targetKey]: {
        ...current,
        assignedMemberIds: branchIds,
        hasCustomAssignment: Boolean(memberId)
      }
    };
    saveTargetConfigs(updated);
    const memberName = members.find(m => m.id === memberId)?.name || 'All Branch Staff';
    showNotice(`Assigned "${memberName}" to profile.`);
  };

  // Save delivered count and verification state without automatically altering daily targets
  const handleVerifyDayForProfile = (
    profileId: string,
    dayIdx: number,
    deliveredCount: number,
    isVerifiedChecked: boolean
  ) => {
    const targetKey = resolveProfileTargetKey(profileId);
    const loc = activeProfiles.find(p => p.id === profileId) || reportData?.locations?.find(l => l.id === profileId);
    const current = targetsMap[targetKey] || {
      weeklyTarget: 35,
      dailyTargets: [5, 5, 5, 5, 5, 5, 5],
      verifiedReviews: getServerDeliveryArr(loc || { id: profileId }),
      isVerified: [false, false, false, false, false, false, false],
      assignedMemberIds: [],
      memberAssignments: {}
    };

    const updatedVerified = [...(current.verifiedReviews || [0, 0, 0, 0, 0, 0, 0])];
    const updatedIsVerified = [...(current.isVerified || [false, false, false, false, false, false, false])];

    updatedVerified[dayIdx] = Math.max(0, deliveredCount);
    updatedIsVerified[dayIdx] = isVerifiedChecked;

    showNotice(
      `Updated ${DAY_NAMES[dayIdx].en}: ${Math.max(0, deliveredCount)} reviews recorded${isVerifiedChecked ? ' (verified)' : ''}. Daily targets unchanged.`
    );

    const updated = {
      ...targetsMap,
      [targetKey]: {
        ...current,
        verifiedReviews: updatedVerified,
        isVerified: updatedIsVerified
      }
    };
    saveTargetConfigs(updated);
  };

  // Update daily target for a specific profile & day.
  // When editing today's target, keep it standing across remaining unverified days of the week
  // so tomorrow does not automatically jump to a different number until changed manually.
  const handleUpdateDailyTarget = (profileId: string, dayIdx: number, val: number) => {
    const safeVal = Math.max(0, Math.min(200, val));
    const targetKey = resolveProfileTargetKey(profileId);
    const current = targetsMap[targetKey] || {
      weeklyTarget: 35,
      dailyTargets: [5, 5, 5, 5, 5, 5, 5],
      verifiedReviews: [0, 0, 0, 0, 0, 0, 0],
      isVerified: [false, false, false, false, false, false, false],
      assignedMemberIds: [],
      memberAssignments: {}
    };

    const updatedDaily = [...current.dailyTargets];
    updatedDaily[dayIdx] = safeVal;
    const isEditingToday = weekOffset === 0 && dayIdx === currentDayIndex;
    if (isEditingToday) {
      for (let d = dayIdx + 1; d < 7; d++) {
        if (!current.isVerified?.[d]) {
          updatedDaily[d] = safeVal;
        }
      }
    }
    const sumWeekly = updatedDaily.reduce((a, b) => a + b, 0);

    const updated = {
      ...targetsMap,
      [targetKey]: {
        ...current,
        dailyTargets: updatedDaily,
        weeklyTarget: sumWeekly,
      }
    };
    saveTargetConfigs(updated);
  };

  // Member management
  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    let cleanPhone = newMemberPhone.trim();
    if (cleanPhone && !cleanPhone.startsWith('+') && !cleanPhone.startsWith('91')) {
      const digits = cleanPhone.replace(/\D/g, '');
      if (digits.length === 10) cleanPhone = '+91 ' + digits;
    }

    const newM: TargetMember = {
      id: 'm_' + Date.now(),
      name: newMemberName.trim(),
      phone: cleanPhone || undefined,
      role: newMemberRole.trim() || 'Team Member'
    };
    const updated = [...members, newM];
    setMembers(updated);
    try {
      localStorage.setItem('gbp_global_target_members', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('gbp_team_updated', { detail: updated }));
    } catch {}

    // Persist to SQL database
    fetch('/api/team/members', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({
        name: newM.name,
        phone: newM.phone,
        role: 'member',
        status: 'active'
      })
    }).then(async res => {
      const data = await res.json();
      if (res.ok && data.success && data.member?.id) {
        setMembers(prev => prev.map(m => m.id === newM.id ? { ...m, id: 'u_' + data.member.id } : m));
      }
    }).catch(err => console.error('Failed to sync new member to SQL DB', err));

    setNewMemberName('');
    setNewMemberPhone('');
    setNewMemberRole('');
    showNotice(`Added team member "${newM.name}".`);
  };

  // Delete team member (persists to SQL DB for u_* members)
  const handleDeleteMember = async (memberId: string, memberName: string) => {
    if (!window.confirm(`Are you sure you want to delete member "${memberName}"?`)) return;

    const numericIdMatch = memberId.match(/^(?:u_)?(\d+)$/);
    if (numericIdMatch) {
      try {
        const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content;
        const headers: Record<string, string> = {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        };
        if (csrfToken) {
          headers['X-CSRF-TOKEN'] = csrfToken;
        }
        const res = await fetch(`/api/team/members/${numericIdMatch[1]}`, {
          method: 'DELETE',
          headers,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          showNotice(data?.error || data?.message || `Failed to delete member "${memberName}".`);
          return;
        }
      } catch (err) {
        console.error('Failed to delete member from SQL DB', err);
        showNotice(`Network error deleting member "${memberName}".`);
        return;
      }
    }

    const updated = members.filter(m => m.id !== memberId);
    setMembers(updated);
    try {
      localStorage.setItem('gbp_global_target_members', JSON.stringify(updated));
    } catch {}

    // Unassign from any profile target configs
    const updatedTargets = { ...targetsMap };
    let hasTargetChanges = false;
    Object.keys(updatedTargets).forEach(pId => {
      const conf = updatedTargets[pId];
      if (conf?.assignedMemberIds?.includes(memberId)) {
        const remaining = conf.assignedMemberIds.filter(id => id !== memberId);
        updatedTargets[pId] = {
          ...conf,
          assignedMemberIds: remaining,
          hasCustomAssignment: remaining.length > 0 ? conf.hasCustomAssignment : false,
        };
        hasTargetChanges = true;
      }
    });

    if (hasTargetChanges) {
      await saveTargetConfigs(updatedTargets);
    }

    try {
      window.dispatchEvent(new CustomEvent('gbp_team_updated', { detail: updated }));
    } catch {}

    showNotice(`Member "${memberName}" deleted successfully.`);
  };

  // 5:00 AM Morning Lock Scheduler: Locks daily target and delivered reviews automatically at 5:00 AM morning
  useEffect(() => {
    const checkAndScheduleMorningLock = () => {
      const now = new Date();
      const next5AM = new Date(now);
      if (now.getHours() >= 5) {
        next5AM.setDate(next5AM.getDate() + 1);
      }
      next5AM.setHours(5, 0, 0, 0); // 5:00 AM morning
      const msUntil5AM = Math.max(1000, next5AM.getTime() - now.getTime());

      const timerId = setTimeout(() => {
        // At 5:00 AM morning, refresh IST week window and reload targets for the day
        const freshToday = getBusinessIstCalendarInfo(0);
        const freshWeekStart = getBusinessIstCalendarInfo(weekOffset * 7, freshToday.weekStartStr).weekStartStr;
        setIstTick(t => t + 1);
        if (freshWeekStart === activeWeekStartRef.current && locationsRef.current.length > 0) {
          loadTargetConfigs(locationsRef.current, freshWeekStart);
          showNotice('5:00 AM Morning reached: Target and review performance for the day locked and archived.');
        }
      }, msUntil5AM);

      return timerId;
    };

    const timer = checkAndScheduleMorningLock();
    return () => clearTimeout(timer);
  }, [reportData, currentDayIndex, weekOffset]);

  const showNotice = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Filtered & Sorted active profiles (Lowest Rating First)
  const activeProfiles = useMemo(() => {
    if (!reportData?.locations) return [];
    return reportData.locations.filter(l => selectedProfileIds.includes(l.id));
  }, [reportData, selectedProfileIds]);

  const focusedProfile = useMemo(() => {
    if (focusedProfileId === 'all') return null;
    return activeProfiles.find(p => p.id === focusedProfileId) || null;
  }, [activeProfiles, focusedProfileId]);

  const visibleTableProfiles = useMemo(() => {
    if (!focusedProfile) return activeProfiles;
    return [focusedProfile];
  }, [activeProfiles, focusedProfile]);

  const getServerDeliveryArr = (p?: Partial<ProfileReportItem>): number[] => {
    if (!p) return [0, 0, 0, 0, 0, 0, 0];
    const candidates = [p.id, p.name, p.v4Name].filter((v): v is string => Boolean(v && v.trim()));
    for (const c of candidates) {
      if (Array.isArray(serverDeliveryMap[c])) return serverDeliveryMap[c];
    }
    const cleanCandidates = candidates.map(stripLocationPrefix).filter(Boolean);
    for (const [k, arr] of Object.entries(serverDeliveryMap)) {
      const cleanK = stripLocationPrefix(k);
      if (cleanK && cleanCandidates.includes(cleanK) && Array.isArray(arr)) return arr;
    }
    return [0, 0, 0, 0, 0, 0, 0];
  };

  const getDeliveredCountForDay = (
    p: ProfileReportItem,
    dayIdx: number,
    conf?: ProfileTargetConfig
  ): number => {
    const isToday = dayIdx === currentDayIndex && weekOffset === 0;
    const isFuture = weekOffset > 0 || (weekOffset === 0 && dayIdx > currentDayIndex);
    if (isFuture && !conf?.isVerified?.[dayIdx]) {
      return Number(conf?.verifiedReviews?.[dayIdx] || 0);
    }
    const savedVal = Number(conf?.verifiedReviews?.[dayIdx] ?? 0);
    const serverDeliv = Number(getServerDeliveryArr(p)[dayIdx] ?? 0);
    const effectiveToday = isToday ? Math.max(p.todayNewReviews || 0, Math.max(0, p.difference || 0)) : 0;
    return Math.max(savedVal, serverDeliv, effectiveToday);
  };

  // Aggregate stats across visible profiles for activeViewDayIdx
  const todayAggregateStats = useMemo(() => {
    let combinedTarget = 0;
    let combinedDelivered = 0;
    let profilesMet = 0;

    visibleTableProfiles.forEach(p => {
      const conf = resolveTargetConfig(targetsMap, p);
      const targetForDay = conf?.dailyTargets[activeViewDayIdx] ?? 5;
      const deliveredToday = getDeliveredCountForDay(p, activeViewDayIdx, conf);

      combinedTarget += targetForDay;
      combinedDelivered += deliveredToday;
      if (deliveredToday >= targetForDay) {
        profilesMet++;
      }
    });

    const successPct = combinedTarget > 0 ? Math.round((combinedDelivered / combinedTarget) * 100) : 0;
    return {
      totalProfiles: visibleTableProfiles.length,
      combinedTarget,
      combinedDelivered,
      profilesMet,
      successPct
    };
  }, [visibleTableProfiles, targetsMap, serverDeliveryMap, activeViewDayIdx, currentDayIndex, weekOffset]);

  const cleanStaffDisplayName = (name: string): string =>
    name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;

  // Helper to format bracketed staff names e.g. "(Member Name)" respecting custom assignments & active DB team
  const getStaffBracketForProfile = (profileId: string, profileTitle: string): string => {
    const loc = activeProfiles.find(p => p.id === profileId) || reportData?.locations?.find(l => l.id === profileId);
    const conf = resolveTargetConfig(targetsMap, loc || profileId);
    if (conf?.hasCustomAssignment) {
      const normalizedIds = (conf.assignedMemberIds || [])
        .map(id => normalizeTargetMemberId(id))
        .filter(Boolean);
      if (normalizedIds.length === 0) {
        return '';
      }
      if (teamApiLoaded) {
        const assigned = members.filter(m => normalizedIds.includes(m.id));
        return assigned.length > 0
          ? `(${assigned.map(m => cleanStaffDisplayName(m.name)).join(', ')})`
          : '';
      }
      if (Array.isArray((conf as any).resolvedAssignedStaff) && (conf as any).resolvedAssignedStaff.length > 0) {
        return `(${(conf as any).resolvedAssignedStaff.join(', ')})`;
      }
      return '';
    }
    return getAssignedStaffBracket(profileTitle);
  };

  // Helper to format staff phone numbers with +91 for a profile
  const getStaffPhoneForProfile = (profileId: string, profileTitle: string): string => {
    const loc = activeProfiles.find(p => p.id === profileId) || reportData?.locations?.find(l => l.id === profileId);
    const conf = resolveTargetConfig(targetsMap, loc || profileId);
    if (conf?.hasCustomAssignment) {
      const normalizedIds = (conf.assignedMemberIds || [])
        .map(id => normalizeTargetMemberId(id))
        .filter(Boolean);
      if (normalizedIds.length === 0) {
        return '';
      }
      if (teamApiLoaded) {
        const assigned = members.filter(m => normalizedIds.includes(m.id));
        return Array.from(new Set(assigned.map(m => formatPhoneWithPlus91(m.phone)).filter(Boolean))).join(', ');
      }
      if (typeof (conf as any).resolvedAssignedStaffPhone === 'string') {
        return (conf as any).resolvedAssignedStaffPhone;
      }
      return '';
    }
    return getAssignedStaffPhone(profileTitle);
  };

  // ================= EXPORT WEEKLY PDF REPORT =================
  const handleExportWeeklyPdf = () => {
    const printWindow = window.open('', '_blank', 'width=950,height=750');
    if (!printWindow) {
      alert('Please allow popups to open the PDF print report.');
      return;
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>GBP Consolidated Weekly Review Target & Delivery Report - ${escapeHtml(weekInfo.formattedRange)}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 15px; font-size: 11px; }
          .header { border-bottom: 2px solid #2563eb; padding-bottom: 10px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: flex-start; }
          .title { font-size: 18px; font-weight: 800; color: #0f172a; margin: 0; }
          .sub { color: #64748b; font-size: 11px; margin-top: 2px; }
          .kpi-row { display: flex; gap: 10px; margin-bottom: 15px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; background: #f8fafc; flex: 1; }
          .kpi-label { font-size: 9px; text-transform: uppercase; font-weight: 700; color: #64748b; }
          .kpi-num { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th { background: #f1f5f9; color: #334155; font-weight: 700; text-align: left; padding: 6px 8px; border-bottom: 2px solid #cbd5e1; font-size: 10px; }
          td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; font-size: 10px; }
          .badge { padding: 2px 6px; border-radius: 4px; font-weight: bold; font-size: 9px; }
          .badge-hit { background: #dcfce7; color: #166534; }
          .badge-short { background: #fee2e2; color: #991b1b; }
          @media print { .no-print { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom: 15px; background: #ecfdf5; border: 1px solid #6ee7b7; padding: 10px 14px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center;">
          <span style="font-weight: bold; color: #065f46;">All-Profile Weekly Review Target & Achievement PDF</span>
          <button onclick="window.print()" style="background: #059669; color: white; border: none; padding: 6px 14px; font-weight: bold; border-radius: 6px; cursor: pointer;">Print / Save as PDF</button>
        </div>

        <div class="header">
          <div>
            <h1 class="title">Google Business Profiles — Daily Review Target & Delivery Report</h1>
            <div class="sub">Day: ${escapeHtml(DAY_NAMES[activeViewDayIdx].en)} (${escapeHtml(getDayDate(activeViewDayIdx).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }))}) | Week: ${escapeHtml(weekInfo.formattedRange)} | Total Profiles: ${activeProfiles.length}</div>
          </div>
          <div style="text-align: right; font-weight: bold; color: #2563eb;">
            DAILY TARGET &amp; DELIVERY REPORT
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi">
            <div class="kpi-label">Total Profiles</div>
            <div class="kpi-num">${activeProfiles.length}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Today's Combined Target</div>
            <div class="kpi-num">${todayAggregateStats.combinedTarget}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Delivered Today</div>
            <div class="kpi-num">${todayAggregateStats.combinedDelivered}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Target Completion</div>
            <div class="kpi-num">${todayAggregateStats.successPct}%</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Branch / Profile &amp; Assigned Staff</th>
              <th>Rating</th>
              <th>Daily Target (${escapeHtml(DAY_NAMES[activeViewDayIdx].en.slice(0, 3))})</th>
              <th>Delivered (${escapeHtml(DAY_NAMES[activeViewDayIdx].en.slice(0, 3))})</th>
              <th>Mon</th>
              <th>Tue</th>
              <th>Wed</th>
              <th>Thu</th>
              <th>Fri</th>
              <th>Sat</th>
              <th>Sun</th>
              <th style="text-align: right;">Week Delivered</th>
              <th style="text-align: right;">Daily Status</th>
            </tr>
          </thead>
          <tbody>
            ${activeProfiles.map((p, idx) => {
              const conf = resolveTargetConfig(targetsMap, p);
              const dailyT = conf?.dailyTargets || [5,5,5,5,5,5,5];
              const verified = conf?.verifiedReviews || [0,0,0,0,0,0,0];
              const isVer = conf?.isVerified || [false,false,false,false,false,false,false];
              const isToday = activeViewDayIdx === currentDayIndex && weekOffset === 0;
              const effectiveToday = Math.max(p.todayNewReviews || 0, Math.max(0, p.difference || 0));
              const dayTarget = dailyT[activeViewDayIdx] ?? 5;
              const dayDelivered = isVer[activeViewDayIdx]
                ? (verified[activeViewDayIdx] ?? 0)
                : (isToday ? (verified[activeViewDayIdx] || effectiveToday) : (verified[activeViewDayIdx] ?? 0));
              const dayDiff = dayDelivered - dayTarget;
              const totalDeliv = verified.reduce((a, b) => a + b, 0);
              const staffBracket = getStaffBracketForProfile(p.id, p.title);
              const staffPhone = getStaffPhoneForProfile(p.id, p.title);

              return `
                <tr>
                  <td>${idx + 1}</td>
                  <td>
                    <div><strong>${escapeHtml(p.title)}</strong> ${escapeHtml(staffBracket)}</div>
                    ${staffPhone ? `<div style="color:#4338ca;font-size:9px;margin-top:2px;">📞 ${escapeHtml(staffPhone)}</div>` : ''}
                  </td>
                  <td>${p.averageRating} ★</td>
                  <td><strong>${dayTarget}</strong></td>
                  <td><strong>${dayDelivered}</strong></td>
                  ${dailyT.map((t, dIdx) => {
                    const isFutureD = weekOffset > 0 || (weekOffset === 0 && dIdx > currentDayIndex);
                    const v = isFutureD ? '—' : getDeliveredCountForDay(p, dIdx, conf);
                    return `<td><span style="color:#64748b;">${t}</span> ➔ <strong>${v}</strong></td>`;
                  }).join('')}
                  <td style="text-align: right; font-weight: bold;">${DAY_NAMES.reduce((sum, _d, dIdx) => {
                    const isFutureD = weekOffset > 0 || (weekOffset === 0 && dIdx > currentDayIndex);
                    return sum + (isFutureD ? 0 : getDeliveredCountForDay(p, dIdx, conf));
                  }, 0)}</td>
                  <td style="text-align: right;">
                    <span class="badge ${dayDiff >= 0 ? 'badge-hit' : 'badge-short'}">
                      ${dayDiff >= 0 ? (dayDiff > 0 ? `+${dayDiff} Exceeded` : 'Target Met') : `${Math.abs(dayDiff)} Short`}
                    </span>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top: 25px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b;">
          <div>Generated on: ${new Date().toLocaleString()}</div>
          <div>Reputation & Review Growth Manager Signature: _______________________</div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  // ================= PARTICULAR PROFILE WEEKLY TARGET WHATSAPP + PDF REPORT =================
  const buildProfileWeeklyWhatsAppText = (p: ProfileReportItem): string => {
    const conf = resolveTargetConfig(targetsMap, p);
    const dailyT = conf?.dailyTargets || [5, 5, 5, 5, 5, 5, 5];
    const staffBracket = getStaffBracketForProfile(p.id, p.title);
    const staffPhone = getStaffPhoneForProfile(p.id, p.title);

    let weekTargetSum = 0;
    let weekDelivSum = 0;
    let daysMetCount = 0;

    const dayLines = DAY_NAMES.map((d, i) => {
      const t = dailyT[i] ?? 5;
      const isFuture = weekOffset > 0 || (weekOffset === 0 && i > currentDayIndex);
      const del = isFuture ? 0 : getDeliveredCountForDay(p, i, conf);
      const dateStr = getDayDate(i).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      weekTargetSum += t;
      if (!isFuture) {
        weekDelivSum += del;
        if (del >= t) daysMetCount++;
      }
      const status = isFuture
        ? '⏳ Pending'
        : del >= t
          ? (del > t ? `🔥 +${del - t} Exceeded` : '✅ Met')
          : `⚠️ ${t - del} Short`;
      return `• ${d.en.slice(0, 3)} (${dateStr}): 🎯 ${t} | ✅ ${isFuture ? '-' : del} (${status})`;
    });

    const pct = weekTargetSum > 0 ? Math.round((weekDelivSum / weekTargetSum) * 100) : 0;
    const weekShortfall = Math.max(0, weekTargetSum - weekDelivSum);

    const lines: string[] = [
      '*Weekly Review Target & Delivery Report*',
      `📍 *${p.title}*${staffBracket ? ` ${staffBracket}` : ''}`,
      ...(staffPhone ? [`📞 Phone: ${staffPhone}`] : []),
      `📅 Week: ${weekInfo.formattedRange}`,
      `⭐ Rating: ${p.averageRating}★ | Total Reviews: ${p.totalReviews}`,
      '------------------------------------',
      ...dayLines,
      '------------------------------------',
      `🎯 Weekly Target: ${weekTargetSum} Reviews`,
      `✅ Weekly Delivered: ${weekDelivSum} Reviews (${pct}%)`,
      weekShortfall > 0
        ? `⚠️ Remaining Shortfall: ${weekShortfall} Reviews`
        : `🏆 Weekly Target Completed (+${weekDelivSum - weekTargetSum} extra)`,
      `📆 Days Met: ${daysMetCount} / 7`,
    ];

    return lines.join('\n');
  };

  const handleCopyProfileWeeklyWhatsApp = (p: ProfileReportItem) => {
    const msg = buildProfileWeeklyWhatsAppText(p);
    navigator.clipboard.writeText(msg);
    setCopiedProfileWa(true);
    setTimeout(() => setCopiedProfileWa(false), 2500);
    showNotice(`Copied ${p.title} weekly target report!`);
  };

  const handleSendProfileWeeklyWhatsApp = (p: ProfileReportItem) => {
    const msg = buildProfileWeeklyWhatsAppText(p);
    const phone = getStaffPhoneForProfile(p.id, p.title).split(',')[0] || '';
    const digits = phone.replace(/[^0-9]/g, '');
    const url = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleExportProfileWeeklyPdf = (p: ProfileReportItem) => {
    const win = window.open('', '_blank', 'width=920,height=780');
    if (!win) {
      alert('Please allow popups to print/save the profile weekly PDF report.');
      return;
    }

    const conf = resolveTargetConfig(targetsMap, p);
    const dailyT = conf?.dailyTargets || [5, 5, 5, 5, 5, 5, 5];
    const staffBracket = getStaffBracketForProfile(p.id, p.title);
    const staffPhone = getStaffPhoneForProfile(p.id, p.title);

    let weekTargetSum = 0;
    let weekDelivSum = 0;
    let daysMetCount = 0;

    const rowsHtml = DAY_NAMES.map((d, i) => {
      const t = dailyT[i] ?? 5;
      const isFuture = weekOffset > 0 || (weekOffset === 0 && i > currentDayIndex);
      const del = isFuture ? 0 : getDeliveredCountForDay(p, i, conf);
      const dateStr = getDayDate(i).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      const diff = del - t;
      weekTargetSum += t;
      if (!isFuture) {
        weekDelivSum += del;
        if (del >= t) daysMetCount++;
      }
      const badgeClass = isFuture ? 'badge-pend' : diff >= 0 ? 'badge-hit' : 'badge-short';
      const statusText = isFuture
        ? 'Upcoming'
        : diff >= 0
          ? (diff > 0 ? `+${diff} Exceeded` : 'Target Met')
          : `${Math.abs(diff)} Short`;

      return `
        <tr>
          <td><strong>${escapeHtml(d.en)}</strong></td>
          <td>${escapeHtml(dateStr)}</td>
          <td><strong>${t}</strong></td>
          <td><strong>${isFuture ? '—' : del}</strong></td>
          <td><span class="badge ${badgeClass}">${escapeHtml(statusText)}</span></td>
        </tr>
      `;
    }).join('');

    const pct = weekTargetSum > 0 ? Math.round((weekDelivSum / weekTargetSum) * 100) : 0;
    const shortfall = Math.max(0, weekTargetSum - weekDelivSum);

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Weekly Target Report - ${escapeHtml(p.title)} (${escapeHtml(weekInfo.formattedRange)})</title>
        <style>
          @page { size: A4 portrait; margin: 14mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; font-size: 12px; }
          .head { border-bottom: 2px solid #4f46e5; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
          h1 { font-size: 18px; margin: 0; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
          .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; }
          .kpi-l { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; }
          .kpi-v { font-size: 18px; font-weight: 800; margin-top: 3px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
          th { background: #f1f5f9; padding: 8px 10px; text-align: left; border-bottom: 2px solid #cbd5e1; font-size: 10px; text-transform: uppercase; }
          td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
          .badge { padding: 3px 8px; border-radius: 4px; font-weight: 700; font-size: 10px; }
          .badge-hit { background: #dcfce7; color: #166534; }
          .badge-short { background: #fee2e2; color: #991b1b; }
          .badge-pend { background: #f1f5f9; color: #475569; }
          @media print { .no-print { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom: 14px; background: #eef2ff; border: 1px solid #c7d2fe; padding: 10px 14px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center;">
          <strong>${escapeHtml(p.title)} — Weekly Review Target PDF</strong>
          <button onclick="window.print()" style="background: #4f46e5; color: #fff; border: none; padding: 7px 14px; border-radius: 6px; font-weight: bold; cursor: pointer;">Print / Save PDF</button>
        </div>
        <div class="head">
          <div>
            <h1>${escapeHtml(p.title)} ${escapeHtml(staffBracket)}</h1>
            <div style="color:#475569;margin-top:4px;">Week Period: <strong>${escapeHtml(weekInfo.formattedRange)}</strong> | Current Rating: <strong>${p.averageRating} ★</strong> | Total Reviews: <strong>${p.totalReviews}</strong></div>
            ${staffPhone ? `<div style="color:#4338ca;margin-top:3px;font-weight:600;">📞 Assigned Contact: ${escapeHtml(staffPhone)}</div>` : ''}
          </div>
          <div style="font-weight:800;color:#4f46e5;text-align:right;">PROFILE WEEKLY<br>TARGET REPORT</div>
        </div>
        <div class="kpis">
          <div class="kpi"><div class="kpi-l">Weekly Target</div><div class="kpi-v">${weekTargetSum}</div></div>
          <div class="kpi"><div class="kpi-l">Weekly Delivered</div><div class="kpi-v" style="color:#047857;">+${weekDelivSum}</div></div>
          <div class="kpi"><div class="kpi-l">Completion</div><div class="kpi-v" style="color:#4f46e5;">${pct}%</div></div>
          <div class="kpi"><div class="kpi-l">${shortfall > 0 ? 'Shortfall' : 'Days Met'}</div><div class="kpi-v" style="color:${shortfall > 0 ? '#be123c' : '#047857'};">${shortfall > 0 ? `${shortfall} Short` : `${daysMetCount} / 7`}</div></div>
        </div>
        <table>
          <thead>
            <tr><th>Day</th><th>Date</th><th>Daily Target</th><th>Delivered</th><th>Status</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="font-size:10px;color:#64748b;display:flex;justify-content:space-between;margin-top:20px;">
          <span>Generated: ${new Date().toLocaleString()}</span>
          <span>Days Target Met: ${daysMetCount} / 7</span>
        </div>
      </body>
      </html>
    `;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="space-y-3.5 sm:space-y-6 w-full max-w-full overflow-x-hidden animate-in fade-in duration-150">
      
      {/* ================= 1. PAGE HEADER ================= */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-white p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Daily review targets
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                Set weekly goals, auto-distribute targets, track morning assignments and evening closures.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
          <button
            onClick={() => fetchData(true)}
            disabled={loading}
            className="px-2 sm:px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-2xs"
            title="Refresh live reviews from Google API"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-indigo-600' : 'text-indigo-600'}`} />
            <span className="truncate">Live sync</span>
          </button>

          <button
            onClick={() => (focusedProfile ? handleExportProfileWeeklyPdf(focusedProfile) : handleExportWeeklyPdf())}
            className="px-2 sm:px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-2xs"
            title={focusedProfile ? `Export ${focusedProfile.title} Weekly Target PDF` : 'Print or export weekly PDF performance report'}
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="truncate">{focusedProfile ? 'Profile PDF' : 'PDF report'}</span>
          </button>

          <button
            onClick={() => setShowAddMemberModal(true)}
            className="px-2 sm:px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-2xs"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Team ({members.length})</span>
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold px-4 py-2.5 rounded-md flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span><strong>Error:</strong> {errorMessage}</span>
          </div>
          <button
            onClick={() => fetchData(true)}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-bold cursor-pointer transition-colors"
          >
            Retry Live Fetch
          </button>
        </div>
      )}

      {/* Notice Toast */}
      {toastMessage && (
        <div className="bg-emerald-600 text-white text-xs font-semibold px-4 py-2.5 rounded-md flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="text-white hover:opacity-80 cursor-pointer">✕</button>
        </div>
      )}

      {/* ================= 2. WEEK SELECTOR & TODAY'S EVENING KPI ROW ================= */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        
        {/* Week & Day Selector (4 Cols) - Simple Compact Card */}
        <div className="md:col-span-4 bg-white border border-slate-200 rounded-md p-3 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between gap-1 text-xs flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              Week &amp; Day Jump
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const yCal = getBusinessIstCalendarInfo(-1);
                  jumpToDateStr(yCal.dateStr);
                }}
                className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-bold cursor-pointer"
                title="Jump to yesterday's saved targets and deliveries"
              >
                Yesterday
              </button>
              {(weekOffset !== 0 || activeViewDayIdx !== currentDayIndex) && (
                <button
                  type="button"
                  onClick={() => {
                    setWeekOffset(0);
                    setActiveViewDayIdx(currentDayIndex);
                  }}
                  className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[10px] font-bold cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-md p-1">
            <button
              onClick={() => setWeekOffset(prev => prev - 1)}
              className="p-1 hover:bg-white text-slate-600 hover:text-slate-900 border border-transparent hover:border-slate-200 rounded text-xs font-semibold cursor-pointer transition-colors"
              title="Previous Week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-800 text-center tracking-tight">
              {weekInfo.formattedRange}
            </span>
            <button
              onClick={() => setWeekOffset(prev => prev + 1)}
              className="p-1 hover:bg-white text-slate-600 hover:text-slate-900 border border-transparent hover:border-slate-200 rounded text-xs font-semibold cursor-pointer transition-colors"
              title="Next Week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Direct Date Picker (Jump to any previous date cleanly) */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="text-slate-500 font-semibold shrink-0">Pick Any Date:</label>
            <input
              type="date"
              value={getDayDateStr(activeViewDayIdx)}
              max={todayIstCal.dateStr}
              onChange={(e) => jumpToDateStr(e.target.value)}
              className="flex-1 min-w-0 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
              title="Select any previous date to inspect its day plan and review delivery"
            />
          </div>

          {/* Day Selector (Mon - Sun) */}
          <div>
            <div className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center justify-between">
              <span>Select Day:</span>
              <span className="text-[10px] text-indigo-700 font-bold">
                {DAY_NAMES[activeViewDayIdx].en} ({getDayDate(activeViewDayIdx).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })})
                {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? ' — Today' : ''}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAY_NAMES.map((d, i) => {
                const isSelected = activeViewDayIdx === i;
                const isToday = i === currentDayIndex && weekOffset === 0;
                const isLockedDay = (weekOffset === 0 && i < currentDayIndex) || weekOffset < 0;
                const dayDate = getDayDate(i);

                return (
                  <button
                    key={d.en}
                    onClick={() => setActiveViewDayIdx(i)}
                    className={`py-1.5 rounded-lg text-xs font-semibold text-center cursor-pointer transition-colors border flex flex-col items-center justify-center gap-0.5 ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : isToday
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 font-bold'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                    title={`${d.en} (${dayDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })})${isToday ? ' — Today' : ''}${isLockedDay ? ' — Completed & Locked' : ''}`}
                  >
                    <span className="leading-tight">{d.en.slice(0, 3)}</span>
                    <span className={`text-[10px] tabular-nums leading-none ${isSelected ? 'text-indigo-100 font-bold' : isToday ? 'text-indigo-700 font-bold' : 'text-slate-500 font-semibold'}`}>
                      {dayDate.getDate()}
                    </span>
                    {isLockedDay && <Lock className={`w-2.5 h-2.5 mt-0.5 ${isSelected ? 'text-white' : 'text-slate-400'} shrink-0`} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4 Aggregate KPIs (8 Cols) - Compact Small Cards */}
        <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Card 1: Total Branches */}
          <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col justify-between shadow-2xs hover:border-slate-300 transition-colors">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 truncate">
                <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                Total Branches
              </span>
            </div>
            <div className="my-1">
              <span className="text-xl font-bold text-slate-800">{todayAggregateStats.totalProfiles}</span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Profiles synced
            </div>
          </div>

          {/* Card 2: Target Today */}
          <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col justify-between shadow-2xs hover:border-slate-300 transition-colors">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 truncate">
                <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? 'Target Today' : `${DAY_NAMES[activeViewDayIdx].en}'s Target`}
              </span>
            </div>
            <div className="my-1">
              <span className="text-xl font-bold text-indigo-600">{todayAggregateStats.combinedTarget}</span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Planned for {DAY_NAMES[activeViewDayIdx].en}
            </div>
          </div>

          {/* Card 3: Delivered Today */}
          <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col justify-between shadow-2xs hover:border-slate-300 transition-colors">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 truncate">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? 'Delivered Today' : `Delivered (${DAY_NAMES[activeViewDayIdx].en})`}
              </span>
            </div>
            <div className="my-1">
              <span className="text-xl font-bold text-emerald-600">+{todayAggregateStats.combinedDelivered}</span>
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold truncate">
              {todayAggregateStats.successPct}% target hit
            </div>
          </div>

          {/* Card 4: Target Met Status */}
          <div className="bg-white border border-slate-200 rounded-md p-3 flex flex-col justify-between shadow-2xs hover:border-slate-300 transition-colors">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                Target Met Status
              </span>
            </div>
            <div className="my-1">
              <span className="text-xl font-bold text-amber-600">
                {todayAggregateStats.profilesMet} / {todayAggregateStats.totalProfiles}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Branches achieved
            </div>
          </div>
        </div>

      </div>

      {/* ================= 3. PARTICULAR PROFILE WEEKLY TARGET PLANNER & REPORT (WHEN SELECTED) ================= */}
      {focusedProfile && (() => {
        const fpConf = resolveTargetConfig(targetsMap, focusedProfile) || {
          weeklyTarget: 35,
          dailyTargets: [5, 5, 5, 5, 5, 5, 5],
          verifiedReviews: getServerDeliveryArr(focusedProfile),
          isVerified: [false, false, false, false, false, false, false],
          assignedMemberIds: [],
          memberAssignments: {}
        };
        const fpDailyT = fpConf.dailyTargets || [5, 5, 5, 5, 5, 5, 5];
        const weekTargetSum = fpDailyT.reduce((a, b) => a + Number(b || 0), 0);
        let weekDeliveredSum = 0;
        let daysMetCount = 0;
        DAY_NAMES.forEach((_d, i) => {
          const isFutureD = weekOffset > 0 || (weekOffset === 0 && i > currentDayIndex);
          if (!isFutureD) {
            const delivD = getDeliveredCountForDay(focusedProfile, i, fpConf);
            weekDeliveredSum += delivD;
            if (delivD >= (fpDailyT[i] ?? 5)) daysMetCount++;
          }
        });
        const weekPct = weekTargetSum > 0 ? Math.round((weekDeliveredSum / weekTargetSum) * 100) : 0;
        const weekShortfall = Math.max(0, weekTargetSum - weekDeliveredSum);
        const staffBracket = getStaffBracketForProfile(focusedProfile.id, focusedProfile.title);
        const staffPhone = getStaffPhoneForProfile(focusedProfile.id, focusedProfile.title);

        return (
          <div className="card overflow-hidden border-indigo-200 shadow-sm">
            <div className="p-4 border-b border-indigo-100 bg-indigo-50/60 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    {focusedProfile.title}
                  </h3>
                  {staffBracket && (
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      {staffBracket}
                    </span>
                  )}
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    {focusedProfile.averageRating} ★ · {focusedProfile.totalReviews} Total
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Weekly Target &amp; Daily Delivery Plan for <strong>{weekInfo.formattedRange}</strong>
                  {staffPhone && <span className="ml-2 text-indigo-700 font-semibold">· 📞 {staffPhone}</span>}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleCopyProfileWeeklyWhatsApp(focusedProfile)}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedProfileWa ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedProfileWa ? 'Copied!' : 'Copy Weekly WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSendProfileWeeklyWhatsApp(focusedProfile)}
                  className="px-3 py-1.5 bg-[#25d366] hover:bg-[#20bd5a] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send WhatsApp Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportProfileWeeklyPdf(focusedProfile)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Weekly Target PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFocusedProfileId('all')}
                  className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Show All Profiles
                </button>
              </div>
            </div>

            <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border-b border-slate-100 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">Weekly Target</div>
                <div className="text-xl font-extrabold text-indigo-700 mt-0.5 tabular-nums">{weekTargetSum}</div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase text-emerald-700">Weekly Delivered</div>
                <div className="text-xl font-extrabold text-emerald-700 mt-0.5 tabular-nums">+{weekDeliveredSum}</div>
              </div>
              <div className="p-3 rounded-lg bg-indigo-50/60 border border-indigo-200">
                <div className="text-[10px] font-bold uppercase text-indigo-700">Completion Rate</div>
                <div className="text-xl font-extrabold text-indigo-700 mt-0.5 tabular-nums">{weekPct}%</div>
              </div>
              <div className={`p-3 rounded-lg border ${weekShortfall > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <div className={`text-[10px] font-bold uppercase ${weekShortfall > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {weekShortfall > 0 ? 'Weekly Shortfall' : 'Days Met'}
                </div>
                <div className={`text-xl font-extrabold mt-0.5 tabular-nums ${weekShortfall > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {weekShortfall > 0 ? `${weekShortfall} Short` : `${daysMetCount} / 7 Met`}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-100/80 text-slate-600 uppercase font-bold text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5">Day</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-center">Daily Target</th>
                    <th className="px-4 py-2.5 text-center">Delivered</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-right">Select Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DAY_NAMES.map((d, dIdx) => {
                    const isFutureD = weekOffset > 0 || (weekOffset === 0 && dIdx > currentDayIndex);
                    const isTodayD = weekOffset === 0 && dIdx === currentDayIndex;
                    const dLocked = isDayCompletedOrPast(dIdx, fpConf);
                    const dTarget = fpDailyT[dIdx] ?? 5;
                    const dDeliv = getDeliveredCountForDay(focusedProfile, dIdx, fpConf);
                    const dDiff = dDeliv - dTarget;
                    const dDate = getDayDate(dIdx).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                    const draftKey = `fp_${focusedProfile.id}_${dIdx}`;
                    const inputVal = draftTargets[draftKey] !== undefined ? draftTargets[draftKey] : String(dTarget);

                    return (
                      <tr key={d.en} className={`${dIdx === activeViewDayIdx ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'}`}>
                        <td className="px-4 py-2.5 font-bold text-slate-800">
                          {d.en} {isTodayD && <span className="ml-1 text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-bold">Today</span>}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 tabular-nums">{dDate}</td>
                        <td className="px-4 py-2.5 text-center">
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              disabled={dLocked}
                              value={inputVal}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setDraftTargets(prev => ({ ...prev, [draftKey]: raw }));
                                if (/^\d+$/.test(raw.trim())) {
                                  handleUpdateDailyTarget(focusedProfile.id, dIdx, parseInt(raw.trim(), 10));
                                }
                              }}
                              onBlur={() => {
                                const raw = draftTargets[draftKey];
                                if (raw !== undefined) {
                                  if (/^\d+$/.test(raw.trim())) {
                                    handleUpdateDailyTarget(focusedProfile.id, dIdx, parseInt(raw.trim(), 10));
                                  }
                                  setDraftTargets(prev => {
                                    const next = { ...prev };
                                    delete next[draftKey];
                                    return next;
                                  });
                                }
                              }}
                              className={`w-14 px-1.5 py-0.5 text-xs text-center rounded border font-bold outline-none ${
                                dLocked
                                  ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                                  : 'bg-indigo-50/60 border-indigo-200 text-indigo-700 focus:border-indigo-600'
                              }`}
                            />
                            {dLocked && <Lock className="w-3 h-3 text-slate-400" />}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-center font-bold tabular-nums">
                          <span className={dDeliv > 0 ? 'text-emerald-700' : 'text-slate-400'}>
                            {isFutureD ? '—' : dDeliv}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {isFutureD ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">Upcoming</span>
                          ) : dDiff >= 0 ? (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${dDiff > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {dDiff > 0 ? `+${dDiff} Exceeded` : 'Target Met'}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              {Math.abs(dDiff)} Short
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveViewDayIdx(dIdx)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer border ${
                              dIdx === activeViewDayIdx
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                            }`}
                          >
                            {dIdx === activeViewDayIdx ? 'Viewing' : 'Inspect Day'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ================= 4. ALL PROFILES TARGET & PERFORMANCE TABLE ================= */}
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>
                {focusedProfile
                  ? `${focusedProfile.title} — ${DAY_NAMES[activeViewDayIdx].en} (${getDayDateStr(activeViewDayIdx)})`
                  : `All Profiles Review Targets & Delivery — ${DAY_NAMES[activeViewDayIdx].en} (${getDayDateStr(activeViewDayIdx)})`}
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Profiles strictly ordered lowest rating first. Completed past days remain locked and unchanged.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={focusedProfileId}
              onChange={(e) => setFocusedProfileId(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 outline-none focus:border-indigo-500 max-w-[230px] truncate cursor-pointer"
              title="Filter Day Planner to a single profile & view its Weekly Target Report"
            >
              <option value="all">All Profiles ({activeProfiles.length})</option>
              {activeProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleRandomizeAllProfiles}
              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all whitespace-nowrap shrink-0"
              title="Auto-generate fresh random 1–10 targets for remaining unlocked days"
            >
              <Dices className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="whitespace-nowrap">Re-shuffle Remaining (1–10/Day)</span>
            </button>

            <div className="flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md font-semibold whitespace-nowrap shrink-0">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
              <span className="whitespace-nowrap">Lowest Rating on Top</span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-600 mb-2" />
            <p className="text-xs font-medium">Syncing live review data from Google Business Profile...</p>
          </div>
        ) : activeProfiles.length === 0 ? (
          <div className="p-10 text-center text-slate-400 space-y-2">
            <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No Profiles Connected</p>
            <p className="text-xs">Please connect your Google Account to track review targets.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100/70 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 pl-4 whitespace-nowrap"># Rank</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Branch / Location Profile</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Average Rating</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? "Daily Target (Today)" : `${DAY_NAMES[activeViewDayIdx].en}'s Target`}
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? "Delivered Today" : `Delivered (${DAY_NAMES[activeViewDayIdx].en})`}
                  </th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">Target Met?</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    {activeViewDayIdx === currentDayIndex && weekOffset === 0 ? "Progress (Before ➔ Total)" : "Delivery Progress"}
                  </th>
                  <th className="px-3 py-2.5 text-right pr-4 whitespace-nowrap">Direct Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleTableProfiles.map((p, idx) => {
                  const conf = resolveTargetConfig(targetsMap, p) || {
                    weeklyTarget: 35,
                    dailyTargets: [5, 5, 5, 5, 5, 5, 5],
                    verifiedReviews: getServerDeliveryArr(p),
                    isVerified: [false, false, false, false, false, false, false],
                    assignedMemberIds: [],
                    memberAssignments: {}
                  };

                  const todayTarget = conf.dailyTargets[activeViewDayIdx] ?? 5;
                  const isVerified = conf.isVerified[activeViewDayIdx];
                  const isToday = activeViewDayIdx === currentDayIndex && weekOffset === 0;
                  const deliveredCount = getDeliveredCountForDay(p, activeViewDayIdx, conf);
                  const diff = deliveredCount - todayTarget;
                  const isMet = deliveredCount >= todayTarget;
                  const ratingNum = Number(p.averageRating) || 0;
                  const isDayLocked = isDayCompletedOrPast(activeViewDayIdx, conf);

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-3 py-2.5 pl-4 font-bold text-slate-400 whitespace-nowrap">
                        #{idx + 1}
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                          <span className="whitespace-nowrap">{p.title}</span>
                          {getStaffBracketForProfile(p.id, p.title) && (
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 whitespace-nowrap shrink-0">
                              {getStaffBracketForProfile(p.id, p.title)}
                            </span>
                          )}
                        </div>
                        {p.address && (
                          <div className="text-[11px] text-slate-400 truncate max-w-xs whitespace-nowrap">{p.address}</div>
                        )}
                        {/* Assigned Staff Member Display / Selector */}
                        <div className="flex items-center gap-1.5 mt-1 flex-nowrap whitespace-nowrap">
                          <Users className="w-3 h-3 text-slate-400 shrink-0" />
                          {conf.assignedMemberIds && conf.assignedMemberIds.length > 1 && (
                            <span className="text-[10px] bg-emerald-100/70 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded font-bold whitespace-nowrap shrink-0">
                              {members.filter(m => conf.assignedMemberIds!.includes(m.id)).map(m => m.name).join(' & ') || getStaffBracketForProfile(p.id, p.title).replace(/^\(|\)$/g, '')}
                            </span>
                          )}
                          <select
                            value={conf.assignedMemberIds?.length === 1 && members.some(m => m.id === conf.assignedMemberIds![0]) ? conf.assignedMemberIds[0] : ''}
                            onChange={(e) => handleAssignMemberToProfile(p.id, e.target.value)}
                            className="text-[10px] bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-slate-700 font-semibold cursor-pointer outline-none max-w-[160px] truncate shrink-0"
                            title="Assign or change staff member for this branch"
                          >
                            <option value="">All Branch Staff</option>
                            {members.map(m => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.role || 'Staff'})
                              </option>
                            ))}
                          </select>
                          {getStaffPhoneForProfile(p.id, p.title) && (
                            <span className="text-[10px] text-indigo-700 font-semibold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 flex items-center gap-1 whitespace-nowrap shrink-0">
                              <Phone className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                              {getStaffPhoneForProfile(p.id, p.title)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-md whitespace-nowrap">
                            {p.averageRating} <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                          </span>
                          {ratingNum < 4.5 && (
                            <span className="text-[9px] text-rose-600 font-bold mt-0.5 whitespace-nowrap">Priority Uplift</span>
                          )}
                        </div>
                      </td>

                      {/* Editable Daily Target */}
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                          {(() => {
                            const draftKey = `${p.id}_${activeViewDayIdx}`;
                            const inputVal = draftTargets[draftKey] !== undefined ? draftTargets[draftKey] : String(todayTarget);
                            return (
                              <input
                                type="number"
                                min="0"
                                disabled={isDayLocked}
                                value={inputVal}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setDraftTargets(prev => ({ ...prev, [draftKey]: raw }));
                                  if (/^\d+$/.test(raw.trim())) {
                                    handleUpdateDailyTarget(p.id, activeViewDayIdx, parseInt(raw.trim(), 10));
                                  }
                                }}
                                onBlur={() => {
                                  const raw = draftTargets[draftKey];
                                  if (raw !== undefined) {
                                    if (/^\d+$/.test(raw.trim())) {
                                      handleUpdateDailyTarget(p.id, activeViewDayIdx, parseInt(raw.trim(), 10));
                                    }
                                    setDraftTargets(prev => {
                                      const next = { ...prev };
                                      delete next[draftKey];
                                      return next;
                                    });
                                  }
                                }}
                                className={`w-14 px-1.5 py-0.5 text-xs text-center rounded border font-bold outline-none shrink-0 ${
                                  isDayLocked
                                    ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                                    : 'bg-indigo-50/60 border-indigo-200 text-indigo-700 focus:border-indigo-600'
                                }`}
                                title={isDayLocked ? 'Past / verified day target is locked' : 'Edit daily target for this profile'}
                              />
                            );
                          })()}
                          {isDayLocked && (
                            <span title="Day is completed / locked" className="shrink-0">
                              <Lock className="w-3 h-3 text-slate-400" />
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Reviews Input / Sync */}
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <input
                            type="number"
                            min="0"
                            value={deliveredCount}
                            onChange={(e) => handleVerifyDayForProfile(p.id, activeViewDayIdx, parseInt(e.target.value) || 0, isVerified)}
                            className={`w-13 px-1.5 py-0.5 text-xs text-center font-bold rounded border outline-none shrink-0 ${
                              isVerified ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-slate-300'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleVerifyDayForProfile(p.id, activeViewDayIdx, deliveredCount, !isVerified)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                              isVerified 
                                ? 'bg-emerald-600 text-white' 
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                            }`}
                            title="Mark verified / locks this day"
                          >
                            {isVerified ? '✓ Verified' : 'Verify'}
                          </button>
                        </div>
                      </td>

                      {/* Target Met Status with SVG Icons */}
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 font-bold text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap ${
                          isMet 
                            ? diff > 0 
                              ? 'bg-amber-100 text-amber-800' 
                              : 'bg-emerald-100 text-emerald-800' 
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {isMet ? (
                            diff > 0 ? (
                              <>
                                <Flame className="w-3.5 h-3.5 text-amber-600 fill-amber-500 shrink-0" />
                                <span>+{diff} Exceeded</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Target Met</span>
                              </>
                            )
                          ) : (
                            <>
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>{Math.abs(diff)} Short</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Before ➔ Total Comparison / Progress */}
                      <td className="px-3 py-2.5 text-center text-xs whitespace-nowrap">
                        {isToday ? (
                          <div className="inline-flex items-center gap-1 whitespace-nowrap">
                            <span className="text-slate-500">{p.beforeTodayReviews}</span>
                            <span className="text-slate-300">➔</span>
                            <strong className="text-indigo-700 font-bold">{p.totalReviews}</strong>
                            {deliveredCount > 0 && (
                              <span className="text-[10px] text-emerald-600 font-bold">
                                (+{deliveredCount} new)
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span className="font-semibold text-slate-700">
                              {deliveredCount > 0 ? (
                                <span className="text-emerald-700 font-bold">+{deliveredCount} delivered</span>
                              ) : (
                                <span className="text-slate-400">0 delivered</span>
                              )}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-[10px] text-slate-500">Total: {p.totalReviews}</span>
                          </div>
                        )}
                      </td>

                      {/* Direct Link & Profile Weekly Report */}
                      <td className="px-3 py-2.5 text-right pr-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setFocusedProfileId(focusedProfileId === p.id ? 'all' : p.id)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer transition-colors ${
                              focusedProfileId === p.id
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                            }`}
                            title="View 7-day weekly plan & generate Weekly Target Report for this profile"
                          >
                            {focusedProfileId === p.id ? 'All Profiles' : 'Weekly Report'}
                          </button>
                          {p.reviewLink ? (
                            <a
                              href={p.reviewLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-600 hover:underline font-semibold text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-slate-300 text-xs">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ================= MODAL: MANAGE & ADD TEAM MEMBERS ================= */}
      {showAddMemberModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex min-h-screen items-start sm:items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-5 sm:p-6 shadow-xl relative text-slate-800 my-auto">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Team Group Members</h3>
                  <p className="text-[11px] text-slate-400">Manage, add or delete members assigned to daily review targets</p>
                </div>
              </div>
              <button 
                onClick={() => setShowAddMemberModal(false)} 
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Section A: Existing Members List with Delete Button */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700">
                  Current Team Members ({members.length})
                </label>
                <span className="text-[10px] text-slate-400">Click red trash icon to delete</span>
              </div>
              {members.length === 0 ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-center text-xs text-slate-500">
                  No members added yet. Add a team member using the form below.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 border border-slate-100 rounded-md p-1.5 bg-slate-50/50">
                  {members.map(m => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between p-2 bg-white border border-slate-200 rounded-md text-xs shadow-2xs"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="font-bold text-slate-800 truncate">{m.name}</div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 flex-wrap">
                          {m.role && <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-medium">{m.role}</span>}
                          {m.phone && <span className="text-slate-500 flex items-center gap-1"><Phone className="w-2.5 h-2.5 text-emerald-600" />{m.phone}</span>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMember(m.id, m.name)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer shrink-0"
                        title={`Delete ${m.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section B: Add New Member Form */}
            <div className="pt-3 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-700 mb-2.5 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-indigo-600" />
                <span>Add New Member</span>
              </h4>
              <form onSubmit={handleAddMember} className="space-y-2.5 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Full Name:</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md outline-none focus:border-indigo-600 focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Role / Department:</label>
                    <input
                      type="text"
                      placeholder="e.g. Front Desk / Sikar Branch"
                      value={newMemberRole}
                      onChange={(e) => setNewMemberRole(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md outline-none focus:border-indigo-600 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">WhatsApp Phone (Optional):</label>
                    <input
                      type="text"
                      placeholder="+91 9876543210"
                      value={newMemberPhone}
                      onChange={(e) => setNewMemberPhone(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-md outline-none focus:border-indigo-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddMemberModal(false)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-md font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save member</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
