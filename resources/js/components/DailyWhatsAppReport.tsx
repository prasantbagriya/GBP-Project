import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Share2, 
  Copy, 
  Check, 
  ExternalLink, 
  RefreshCw, 
  TrendingUp, 
  TrendingDown, 
  Star, 
  MessageSquare, 
  Building2, 
  Clock, 
  Sparkles, 
  CheckSquare, 
  Square, 
  Download, 
  Filter, 
  Settings2, 
  Send,
  AlertCircle,
  Plus,
  Phone,
  X,
  Minus,
  ArrowUpDown,
  Target,
  BarChart3,
  Calendar,
  Trash2
} from 'lucide-react';
import { ProfileReportItem, MultiProfileReportData, PanelUser } from '../types';
import { DailyReviewTargetModal } from './DailyReviewTargetModal';
import { getBusinessDateStr, getBusinessIstCalendarInfo, getBusinessShiftedDate, BUSINESS_TIMEZONE, formatLocalDate } from '../utils/dateUtils';
import { isItemAllowedForMember } from '../utils/profileIsolation';
import {
  TARGETS_UPDATED_EVENT,
  fetchTargetsFromServer,
  findTargetMapKey,
  mergeServerAndLocalTargets,
  normalizeTargetMemberId,
  readLocalTargetsMap,
  resolveTargetConfig,
  writeLocalTargetsMap,
} from '../utils/reviewTargetsSync';
import { 
  getAssignedStaffBracket, 
  getAssignedStaffPhone, 
  formatPhoneWithPlus91, 
  registerProfileStaffMetadata,
  setRuntimeTeamMembers 
} from '../utils/reviewTeam';

const STORAGE_KEY_DESELECTED_PROFILES = 'gbp_whatsapp_deselected_profiles';

const getPersistedDeselectedList = (): string[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DESELECTED_PROFILES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

const savePersistedDeselectedList = (list: string[]) => {
  try {
    localStorage.setItem(STORAGE_KEY_DESELECTED_PROFILES, JSON.stringify(list));
  } catch {}
};

const isLocationDeselected = (loc: ProfileReportItem, deselectedList: string[]): boolean => {
  if (!loc || !Array.isArray(deselectedList) || deselectedList.length === 0) return false;
  return deselectedList.includes(loc.id) || 
         Boolean(loc.name && deselectedList.includes(loc.name)) || 
         Boolean(loc.title && deselectedList.includes(loc.title));
};

interface DailyWhatsAppReportProps {
  userEmail?: string | null;
  currentUser?: PanelUser | null;
  onSelectLocation?: (locationName: string) => void;
  onNavigateTab?: (tab: string) => void;
}

type ReportPresetMode = 'growth' | 'morning' | 'evening' | 'shortfall' | 'achieved_vs_target';

interface ReportFormatOptions {
  includeComparison: boolean;
  includeRatings: boolean;
  includePending: boolean;
  includeReviewLinks: boolean;
  includeSummaryFooter: boolean;
  showNetDifference: boolean;
  includePhone: boolean;
  includeDeleted: boolean;
  boldProfileNames: boolean;
  includeDailyTargets: boolean;
  includeRatingChanges: boolean;
}

const STORAGE_KEY_MODE_OPTIONS = 'gbp_whatsapp_mode_options_v1';

const DEFAULT_REPORT_FORMAT_OPTIONS: ReportFormatOptions = {
  includeComparison: true,
  includeRatings: true,
  includePending: false,
  includeReviewLinks: false,
  includeSummaryFooter: true,
  showNetDifference: false,
  includePhone: true,
  includeDeleted: true,
  boldProfileNames: true,
  includeDailyTargets: false,
  includeRatingChanges: true,
};

const REPORT_MODE_LABELS: Record<ReportPresetMode, string> = {
  growth: 'Growth Report',
  morning: 'Subah Kickoff',
  evening: 'Shaam Sync',
  shortfall: 'Pending / Shortfall',
  achieved_vs_target: 'Achieved vs Target',
};

const createInitialModeOptionsMap = (): Record<ReportPresetMode, ReportFormatOptions> => {
  const base: Record<ReportPresetMode, ReportFormatOptions> = {
    growth: { ...DEFAULT_REPORT_FORMAT_OPTIONS },
    morning: { ...DEFAULT_REPORT_FORMAT_OPTIONS },
    evening: { ...DEFAULT_REPORT_FORMAT_OPTIONS },
    shortfall: { ...DEFAULT_REPORT_FORMAT_OPTIONS },
    achieved_vs_target: { ...DEFAULT_REPORT_FORMAT_OPTIONS },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MODE_OPTIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        (Object.keys(base) as ReportPresetMode[]).forEach((mode) => {
          if (parsed[mode] && typeof parsed[mode] === 'object') {
            base[mode] = { ...DEFAULT_REPORT_FORMAT_OPTIONS, ...parsed[mode] };
          }
        });
      }
    }
  } catch {}
  return base;
};

const fmtStar = (val?: number | null): string =>
  val !== null && val !== undefined && Number.isFinite(Number(val)) ? Number(val).toFixed(1) : '0.0';

const fmtDelta = (val?: number | null): string => {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n) || Math.abs(n) < 0.05) return '0.0';
  const rounded = n.toFixed(1);
  return n > 0 ? `+${rounded}` : rounded;
};

export const DailyWhatsAppReport: React.FC<DailyWhatsAppReportProps> = ({
  userEmail,
  currentUser,
  onSelectLocation,
  onNavigateTab
}) => {
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState<MultiProfileReportData | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [targetPhone, setTargetPhone] = useState('');
  const [savedPhoneNumbers, setSavedPhoneNumbers] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('gbp_whatsapp_saved_phones');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return Array.from(new Set(parsed.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)));
        }
      }
    } catch {}
    return [];
  });
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [showAddPhone, setShowAddPhone] = useState(false);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const todayBusinessStr = useMemo(() => formatLocalDate(getBusinessShiftedDate()), []);
  const [selectedDateMode, setSelectedDateMode] = useState<'today' | 'yesterday' | 'date' | 'range'>('today');
  const [customSingleDate, setCustomSingleDate] = useState<string>(() => getBusinessIstCalendarInfo(-1).dateStr);
  const [customFromDate, setCustomFromDate] = useState<string>(() => getBusinessIstCalendarInfo(-6).dateStr);
  const [customToDate, setCustomToDate] = useState<string>(() => getBusinessIstCalendarInfo(0).dateStr);
  const reportReqIdRef = useRef(0);

  // Custom formatting options (stored separately per report mode/template)
  const [reportPresetMode, setReportPresetMode] = useState<ReportPresetMode>('growth');
  const [modeOptionsMap, setModeOptionsMap] = useState<Record<ReportPresetMode, ReportFormatOptions>>(createInitialModeOptionsMap);
  const activeFormatOptions = modeOptionsMap[reportPresetMode];
  const {
    includeComparison,
    includeRatings,
    includePending,
    includeReviewLinks,
    includeSummaryFooter,
    showNetDifference,
    includePhone,
    includeDeleted,
    boldProfileNames,
    includeDailyTargets,
    includeRatingChanges,
  } = activeFormatOptions;

  const updateModeOption = <K extends keyof ReportFormatOptions>(key: K, value: ReportFormatOptions[K]) => {
    setModeOptionsMap((prev) => {
      const next: Record<ReportPresetMode, ReportFormatOptions> = {
        ...prev,
        [reportPresetMode]: {
          ...prev[reportPresetMode],
          [key]: value,
        },
      };
      try {
        localStorage.setItem(STORAGE_KEY_MODE_OPTIONS, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const [sortBy, setSortBy] = useState<'rating_asc' | 'rating_desc' | 'growth_desc' | 'reviews_desc'>('rating_asc');

  // Baseline edit state
  const [editingBaselineId, setEditingBaselineId] = useState<string | null>(null);
  const [baselineInput, setBaselineInput] = useState<number>(0);
  const [savingBaseline, setSavingBaseline] = useState(false);

  // Synced team members & per-profile target assignments
  const [teamMembers, setTeamMembers] = useState<Array<{ id: string; name: string; phone?: string }>>([]);
  const [teamApiLoaded, setTeamApiLoaded] = useState(false);
  const [istTick, setIstTick] = useState(0);
  const [targetsMap, setTargetsMap] = useState<Record<string, {
    weeklyTarget?: number;
    dailyTargets?: number[];
    verifiedReviews?: number[];
    isVerified?: boolean[];
    assignedMemberIds?: string[];
    hasCustomAssignment?: boolean;
    resolvedAssignedStaff?: string[];
    resolvedAssignedStaffPhone?: string;
  }>>({});

  const effectiveCal = useMemo(() => {
    if (selectedDateMode === 'yesterday' || selectedDateMode === 'date' || selectedDateMode === 'range' || reportData?.isHistorical) {
      return reportData?.reportDate
        ? getBusinessIstCalendarInfo(0, reportData.reportDate)
        : getBusinessIstCalendarInfo(selectedDateMode === 'yesterday' ? -1 : 0);
    }
    return getBusinessIstCalendarInfo(0);
  }, [selectedDateMode, reportData?.isHistorical, reportData?.reportDate, istTick]);

  const todayDayIdx = effectiveCal.dayIdx;
  const currentWeekStartStr = effectiveCal.weekStartStr;

  useEffect(() => {
    const loadAssignments = async () => {
      const localInit = readLocalTargetsMap(currentWeekStartStr);
      if (Object.keys(localInit).length > 0) {
        setTargetsMap(localInit);
      }

      if (currentUser?.role === 'admin') {
        try {
          const res = await fetch(`/api/team/members?_t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.members)) {
              setRuntimeTeamMembers(data.members);
              setTeamApiLoaded(true);
              const activeMembers = data.members
                .filter((m: any) => m && m.status !== 'inactive' && m.name)
                .map((m: any) => ({
                  id: 'u_' + m.id,
                  name: String(m.name).trim(),
                  phone: m.phone ? String(m.phone).trim() : undefined,
                  role: m.role === 'admin' ? 'Admin' : 'Team Member',
                }));
              setTeamMembers(activeMembers.map(({ id, name, phone }: any) => ({ id, name, phone })));
              try {
                localStorage.setItem('gbp_global_target_members', JSON.stringify(activeMembers));
              } catch {}
            }
          }
        } catch {}
      }

      const serverRes = await fetchTargetsFromServer(currentWeekStartStr);
      if (serverRes) {
        const latestLocal = readLocalTargetsMap(currentWeekStartStr);
        const merged = mergeServerAndLocalTargets(currentWeekStartStr, serverRes.targets, latestLocal);
        writeLocalTargetsMap(currentWeekStartStr, merged);
        setTargetsMap(merged);
      }
    };

    const handleTargetsEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ week?: string; targets?: Record<string, any> }>;
      if (customEv.detail?.week === currentWeekStartStr && customEv.detail.targets) {
        setTargetsMap(customEv.detail.targets);
      }
    };

    const handleTeamChanged = () => {
      loadAssignments();
      fetchReportData(false, selectedDateMode);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setIstTick(t => t + 1);
        loadAssignments();
      }
    };

    loadAssignments();
    window.addEventListener(TARGETS_UPDATED_EVENT, handleTargetsEvent);
    window.addEventListener('gbp_team_updated', handleTeamChanged);
    window.addEventListener('storage', loadAssignments);
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(TARGETS_UPDATED_EVENT, handleTargetsEvent);
      window.removeEventListener('gbp_team_updated', handleTeamChanged);
      window.removeEventListener('storage', loadAssignments);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentWeekStartStr, selectedDateMode, currentUser?.role]);

  const getReportStaffBracket = (loc: ProfileReportItem): string => {
    const conf = resolveTargetConfig(targetsMap, loc);
    if (conf?.hasCustomAssignment) {
      const normalizedIds = (conf.assignedMemberIds || [])
        .map(id => normalizeTargetMemberId(id))
        .filter(Boolean);
      if (normalizedIds.length === 0) {
        return '';
      }
      if (teamApiLoaded) {
        const assigned = teamMembers.filter(m => normalizedIds.includes(m.id));
        return assigned.length > 0
          ? `(${assigned.map(m => m.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || m.name).join(', ')})`
          : '';
      }
      if (Array.isArray(conf.resolvedAssignedStaff) && conf.resolvedAssignedStaff.length > 0) {
        return `(${conf.resolvedAssignedStaff.join(', ')})`;
      }
      return '';
    }
    return getAssignedStaffBracket(loc.title);
  };

  const getReportStaffPhone = (loc: ProfileReportItem): string => {
    const conf = resolveTargetConfig(targetsMap, loc);
    if (conf?.hasCustomAssignment) {
      const normalizedIds = (conf.assignedMemberIds || [])
        .map(id => normalizeTargetMemberId(id))
        .filter(Boolean);
      if (normalizedIds.length === 0) {
        return '';
      }
      if (teamApiLoaded) {
        const assigned = teamMembers.filter(m => normalizedIds.includes(m.id));
        return Array.from(new Set(assigned.map(m => formatPhoneWithPlus91(m.phone)).filter(Boolean))).join(', ');
      }
      if (typeof conf.resolvedAssignedStaffPhone === 'string' && conf.resolvedAssignedStaffPhone.trim() !== '') {
        return conf.resolvedAssignedStaffPhone;
      }
      return '';
    }
    return getAssignedStaffPhone(loc.title);
  };

  useEffect(() => {
    fetchReportData(true);
  }, []);

  // Sort profiles helper function
  const sortProfiles = (list: ProfileReportItem[]): ProfileReportItem[] => {
    return [...list].sort((a, b) => {
      if (sortBy === 'rating_asc') {
        const ratingA = Number(a.averageRating) || 0;
        const ratingB = Number(b.averageRating) || 0;
        if (ratingA !== ratingB) {
          return ratingA - ratingB; // Ascending: lowest rating first
        }
        return (Number(a.totalReviews) || 0) - (Number(b.totalReviews) || 0);
      }
      if (sortBy === 'rating_desc') {
        const ratingA = Number(a.averageRating) || 0;
        const ratingB = Number(b.averageRating) || 0;
        if (ratingA !== ratingB) {
          return ratingB - ratingA; // Descending: highest rating first
        }
        return (Number(b.totalReviews) || 0) - (Number(a.totalReviews) || 0);
      }
      if (sortBy === 'growth_desc') {
        const growthA = Number(a.difference || a.todayNewReviews) || 0;
        const growthB = Number(b.difference || b.todayNewReviews) || 0;
        if (growthA !== growthB) {
          return growthB - growthA;
        }
        return (Number(a.averageRating) || 0) - (Number(b.averageRating) || 0);
      }
      if (sortBy === 'reviews_desc') {
        return (Number(b.totalReviews) || 0) - (Number(a.totalReviews) || 0);
      }
      return 0;
    });
  };

  const formatShortDisplayDate = (dateStr?: string): string => {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
    return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const getDeletedCount = (p: ProfileReportItem): number => {
    if (typeof p.deletedReviews === 'number' && Number.isFinite(p.deletedReviews)) {
      return Math.max(0, p.deletedReviews);
    }
    const before = Number(p.beforeTodayReviews || 0);
    const total = Number(p.totalReviews || 0);
    const newCount = Math.max(0, Number(p.todayNewReviews || 0));
    const diff = total - before;
    if (before > 0) {
      if (diff < 0) return Math.abs(diff) + newCount;
      if (newCount > diff) return newCount - diff;
    }
    return 0;
  };

  const getProfileTargetStats = (p: ProfileReportItem): { target: number; delivered: number; shortfall: number } => {
    const conf = resolveTargetConfig(targetsMap, p);
    const isRange = selectedDateMode === 'range' || Boolean(reportData?.isCustomRange);
    if (isRange) {
      const rangeTarget = Number(p.rangeTarget ?? ((conf?.dailyTargets?.[todayDayIdx] ?? 5) * Math.max(1, Number(reportData?.rangeDays || 1))));
      const rangeDelivered = Number(p.rangeDelivered ?? Math.max(0, Number(p.todayNewReviews || 0)));
      return {
        target: rangeTarget,
        delivered: rangeDelivered,
        shortfall: Math.max(0, rangeTarget - rangeDelivered),
      };
    }
    const effectiveNew = Math.max(p.todayNewReviews || 0, Math.max(0, p.difference || 0));
    const target = conf?.dailyTargets?.[todayDayIdx] ?? 5;
    const delivered = Math.max(conf?.verifiedReviews?.[todayDayIdx] ?? 0, effectiveNew);
    return {
      target,
      delivered,
      shortfall: Math.max(0, target - delivered),
    };
  };

  const fetchReportData = async (
    forceRefresh: boolean = false,
    dateMode: 'today' | 'yesterday' | 'date' | 'range' = selectedDateMode,
    singleDate: string = customSingleDate,
    fromDate: string = customFromDate,
    toDate: string = customToDate
  ) => {
    const reqId = ++reportReqIdRef.current;
    setLoading(true);
    setErrorMessage(null);
    try {
      const queryParams = new URLSearchParams();
      if (dateMode === 'yesterday') {
        queryParams.set('date', 'yesterday');
      } else if (dateMode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(singleDate)) {
        queryParams.set('date', singleDate);
      } else if (dateMode === 'range' && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        const orderedFrom = fromDate <= toDate ? fromDate : toDate;
        const orderedTo = fromDate <= toDate ? toDate : fromDate;
        queryParams.set('from', orderedFrom);
        queryParams.set('to', orderedTo);
      } else if (forceRefresh) {
        queryParams.set('refresh', 'true');
      }
      const qs = queryParams.toString();
      const res = await fetch(`/api/gbp/multi-profile-report${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
      if (reqId !== reportReqIdRef.current) return;
      if (res.ok) {
        const data: MultiProfileReportData = await res.json();
        if (reqId !== reportReqIdRef.current) return;
        if (data.locations) {
          registerProfileStaffMetadata(data.locations);
          // Strict Profile Isolation: Non-admin members ONLY see their assigned profile
          if (currentUser && currentUser.role !== 'admin') {
            data.locations = data.locations.filter(l => isItemAllowedForMember(l.title || '', l.id || l.name || '', currentUser));
          }

          // Sort locations initially with lowest rating first (ascending)
          data.locations.sort((a, b) => {
            const ratingA = Number(a.averageRating) || 0;
            const ratingB = Number(b.averageRating) || 0;
            if (ratingA !== ratingB) {
              return ratingA - ratingB;
            }
            return (Number(a.totalReviews) || 0) - (Number(b.totalReviews) || 0);
          });
          // Retain only profiles that the user has NOT explicitly deselected
          const deselectedList = getPersistedDeselectedList();
          const retainedSelected = data.locations
            .filter(l => !isLocationDeselected(l, deselectedList))
            .map(l => l.id);
          setSelectedIds(retainedSelected);
        }
        setReportData(data);
      } else {
        const errData = await res.json().catch(() => null);
        const msg = errData?.message || errData?.error || `Failed to fetch report (HTTP ${res.status})`;
        setErrorMessage(msg);
      }
    } catch (e: any) {
      if (reqId !== reportReqIdRef.current) return;
      console.error('Failed to fetch multi-profile report:', e);
      setErrorMessage(e?.message || 'Network error while fetching Google Business profiles');
    } finally {
      if (reqId === reportReqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const applyRangePreset = (preset: '7d' | '14d' | 'this_month' | 'last_month') => {
    const endCal = getBusinessIstCalendarInfo(0);
    const [ey, em, ed] = endCal.dateStr.split('-').map(Number);
    let fromStr = endCal.dateStr;
    let toStr = endCal.dateStr;

    if (preset === '7d') {
      fromStr = getBusinessIstCalendarInfo(-6).dateStr;
    } else if (preset === '14d') {
      fromStr = getBusinessIstCalendarInfo(-13).dateStr;
    } else if (preset === 'this_month') {
      fromStr = `${ey}-${String(em).padStart(2, '0')}-01`;
    } else if (preset === 'last_month') {
      const prevEnd = new Date(ey, em - 1, 0);
      const prevStart = new Date(ey, em - 2, 1);
      fromStr = formatLocalDate(prevStart);
      toStr = formatLocalDate(prevEnd);
    }

    setCustomFromDate(fromStr);
    setCustomToDate(toStr);
    setSelectedDateMode('range');
    fetchReportData(false, 'range', customSingleDate, fromStr, toStr);
  };

  // Sorted locations for UI list display
  const sortedLocations = useMemo(() => {
    if (!reportData?.locations) return [];
    return sortProfiles(reportData.locations);
  }, [reportData?.locations, sortBy]);

  const handleSelectAll = () => {
    if (!sortedLocations || sortedLocations.length === 0) return;
    if (selectedIds.length === sortedLocations.length) {
      // User is deselecting all:
      setSelectedIds([]);
      const allIdentifiers = sortedLocations.flatMap(l => [l.id, l.name, l.title].filter(Boolean)) as string[];
      savePersistedDeselectedList(Array.from(new Set(allIdentifiers)));
    } else {
      // User is selecting all:
      setSelectedIds(sortedLocations.map(l => l.id));
      savePersistedDeselectedList([]);
    }
  };

  const toggleSelectProfile = (id: string) => {
    const loc = reportData?.locations?.find(l => l.id === id);
    setSelectedIds(prev => {
      const isCurrentlySelected = prev.includes(id);
      const nextSelected = isCurrentlySelected 
        ? prev.filter(item => item !== id)
        : [...prev, id];

      const currentDeselected = getPersistedDeselectedList();
      const locIdentifiers = [id, loc?.name, loc?.title].filter(Boolean) as string[];

      let updatedDeselected: string[];
      if (isCurrentlySelected) {
        // Was selected, now deselected -> add to deselected list so it NEVER returns automatically
        updatedDeselected = Array.from(new Set([...currentDeselected, ...locIdentifiers]));
      } else {
        // Was deselected, now selected -> remove from deselected list
        updatedDeselected = currentDeselected.filter(k => !locIdentifiers.includes(k));
      }
      savePersistedDeselectedList(updatedDeselected);

      return nextSelected;
    });
  };

  // Filtered locations included in the report, sorted by current order (lowest rating first)
  const activeProfiles = useMemo(() => {
    if (!reportData?.locations) return [];
    const filtered = reportData.locations.filter(l => selectedIds.includes(l.id));
    return sortProfiles(filtered);
  }, [reportData, selectedIds, sortBy]);

  // Aggregate stats for selected profiles
  const selectedStats = useMemo(() => {
    const isRange = selectedDateMode === 'range' || Boolean(reportData?.isCustomRange);
    const totalReviews = activeProfiles.reduce((acc, p) => acc + (p.totalReviews || 0), 0);
    const todayNew = activeProfiles.reduce(
      (acc, p) => acc + (isRange ? Math.max(0, p.todayNewReviews || 0) : Math.max(p.todayNewReviews || 0, Math.max(0, p.difference || 0))),
      0
    );
    const totalDeleted = activeProfiles.reduce((acc, p) => acc + getDeletedCount(p), 0);
    const totalPending = activeProfiles.reduce((acc, p) => acc + (p.pendingCount || 0), 0);
    const totalDiff = activeProfiles.reduce((acc, p) => acc + (p.difference || 0), 0);
    const avgRating = activeProfiles.length > 0 
      ? (activeProfiles.reduce((acc, p) => acc + (p.averageRating || 0), 0) / activeProfiles.length).toFixed(1)
      : '0.0';

    return {
      profilesCount: activeProfiles.length,
      totalReviews,
      todayNew,
      totalDeleted,
      totalPending,
      totalDiff,
      avgRating
    };
  }, [activeProfiles, selectedDateMode, reportData?.isCustomRange]);

  // Generate WhatsApp formatted message text
  const generatedMessage = useMemo(() => {
    const now = new Date();
    const isRangeMode = selectedDateMode === 'range' || Boolean(reportData?.isCustomRange);
    const isHistoricalSingle = !isRangeMode && (selectedDateMode === 'yesterday' || selectedDateMode === 'date' || Boolean(reportData?.isHistorical));
    // 5:00 AM daily cutoff: shift current time by 5 hours so report date rolls over at 5:00 AM IST
    const businessDate = getBusinessShiftedDate(now);
    const singleDateValue = reportData?.reportDate || (selectedDateMode === 'date' ? customSingleDate : '');
    const rangeFromStr = reportData?.fromDate || customFromDate;
    const rangeToStr = reportData?.toDate || customToDate;
    const rangeDaysCount = Number(reportData?.rangeDays || 0);

    const dateFormatted = isRangeMode
      ? `${formatShortDisplayDate(rangeFromStr)} – ${formatShortDisplayDate(rangeToStr)}${rangeDaysCount > 0 ? ` (${rangeDaysCount} Days)` : ''}`
      : isHistoricalSingle && singleDateValue
        ? new Date(singleDateValue + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })
        : businessDate.toLocaleDateString('en-US', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: BUSINESS_TIMEZONE
          });
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: BUSINESS_TIMEZONE });
    const periodLabel = isRangeMode ? 'Period' : 'Date';
    const newReviewsLabel = isRangeMode ? 'New Reviews (Period)' : 'New Reviews Today';
    const beforeLabel = isRangeMode ? 'Start' : isHistoricalSingle ? 'Opening' : 'Yesterday';
    const afterLabel = isRangeMode ? 'End' : isHistoricalSingle ? 'Closing' : 'Today';

    let lines: string[] = [];

    if (reportPresetMode === 'morning') {
      const totalTarget = activeProfiles.reduce((sum, p) => sum + getProfileTargetStats(p).target, 0);
      lines.push(isRangeMode ? '*Google Business Profile Report — Custom Range Targets*' : '*Daily Google Business Profile Report — Morning Targets*');
      lines.push(`${periodLabel}: ${dateFormatted} | Time: ${timeFormatted}`);
      lines.push(`🎯 Total Target: ${totalTarget} Reviews`);
      lines.push('------------------------------------');
      lines.push('');

      if (activeProfiles.length === 0) {
        lines.push('_(No profiles selected)_');
      }

      activeProfiles.forEach((p, idx) => {
        const staffBracket = getReportStaffBracket(p);
        const profileTitle = boldProfileNames ? `*${p.title}*` : p.title;
        const { target: targetForDay } = getProfileTargetStats(p);
        const deletedCount = getDeletedCount(p);

        lines.push(`📍 ${idx + 1}. ${profileTitle}${staffBracket ? ` ${staffBracket}` : ''}`);
        if (includePhone) {
          const staffPhone = getReportStaffPhone(p);
          if (staffPhone) {
            lines.push(`📞 Phone: ${staffPhone}`);
          }
        }
        lines.push(`🎯 Target: ${targetForDay} Reviews`);
        if (includeDeleted) {
          lines.push(`🗑️ Deleted Reviews: ${deletedCount}`);
        }
        if (includeRatings) {
          const rDiff = Number(p.ratingDifference ?? 0);
          if (includeRatingChanges && Math.abs(rDiff) >= 0.05 && p.beforeTodayRating) {
            const arrow = rDiff < 0 ? '▼' : '▲';
            lines.push(`Average Rating: ${fmtStar(p.averageRating)} (${fmtStar(p.beforeTodayRating)} ➔ ${fmtStar(p.averageRating)}, ${arrow} ${fmtDelta(rDiff)}★)`);
          } else {
            lines.push(`Average Rating: ${fmtStar(p.averageRating)}`);
          }
        }
        lines.push(`Current Total: ${p.totalReviews} Reviews`);
        lines.push('');
      });

      if (includeSummaryFooter && activeProfiles.length > 0) {
        lines.push('------------------------------------');
        lines.push('*Overall Summary:*');
        lines.push(`Total Profiles: ${selectedStats.profilesCount}`);
        lines.push(`Total Target: ${totalTarget} Reviews`);
        if (includeDeleted) {
          lines.push(`Total Deleted Reviews: ${selectedStats.totalDeleted}`);
        }
        lines.push('');
      }
    } else if (reportPresetMode === 'shortfall') {
      const pendingItems = activeProfiles
        .map((p) => {
          const { target: targetForDay, delivered, shortfall } = getProfileTargetStats(p);
          return { p, targetForDay, delivered, shortfall, deletedCount: getDeletedCount(p) };
        })
        .filter((item) => item.shortfall > 0);

      lines.push(isRangeMode ? '*GBP Custom Range Review Shortfall / Pending Report*' : '*Daily GBP Review Shortfall / Pending Report*');
      lines.push(`${periodLabel}: ${dateFormatted} | Time: ${timeFormatted}`);
      lines.push('------------------------------------');
      lines.push('');

      if (activeProfiles.length === 0) {
        lines.push('_(No profiles selected)_');
      } else if (pendingItems.length === 0) {
        lines.push(`🎉 All ${activeProfiles.length} profiles have completed ${isRangeMode ? 'the selected period' : "today's"} review target!`);
      } else {
        let totalTarget = 0;
        let totalDelivered = 0;
        let totalShortfall = 0;
        let totalPendingDeleted = 0;

        pendingItems.forEach((item, idx) => {
          totalTarget += item.targetForDay;
          totalDelivered += item.delivered;
          totalShortfall += item.shortfall;
          totalPendingDeleted += item.deletedCount;

          const staffBracket = getReportStaffBracket(item.p);
          const profileTitle = boldProfileNames ? `*${item.p.title}*` : item.p.title;

          lines.push(`📍 ${idx + 1}. ${profileTitle}${staffBracket ? ` ${staffBracket}` : ''}`);
          if (includePhone) {
            const staffPhone = getReportStaffPhone(item.p);
            if (staffPhone) {
              lines.push(`📞 Phone: ${staffPhone}`);
            }
          }
          lines.push(`🎯 ${isRangeMode ? 'Range Target' : 'Daily Target'}: ${item.targetForDay} Reviews`);
          lines.push(`✅ Delivered: ${item.delivered} Reviews`);
          lines.push(`⚠️ Pending / Shortfall: ${item.shortfall} Reviews`);
          if (includeDeleted) {
            lines.push(`🗑️ Deleted Reviews: ${item.deletedCount}`);
          }
          lines.push('');
        });

        if (includeSummaryFooter) {
          lines.push('------------------------------------');
          lines.push('*Pending Summary:*');
          lines.push(`Pending Profiles: ${pendingItems.length} / ${activeProfiles.length}`);
          lines.push(`Total Target: ${totalTarget} Reviews | Delivered: ${totalDelivered} Reviews`);
          lines.push(`Total Remaining / Shortfall: ${totalShortfall} Reviews`);
          if (includeDeleted) {
            lines.push(`Total Deleted Reviews: ${totalPendingDeleted}`);
          }
          lines.push('');
        }
      }
    } else if (reportPresetMode === 'achieved_vs_target') {
      lines.push(isRangeMode ? '*GBP Achieved vs Target Report (Custom Range)*' : '*Daily GBP Achieved vs Target Report*');
      lines.push(`${periodLabel}: ${dateFormatted} | Time: ${timeFormatted}`);
      lines.push('------------------------------------');
      lines.push('');

      if (activeProfiles.length === 0) {
        lines.push('_(No profiles selected)_');
      } else {
        let totalTarget = 0;
        let totalDelivered = 0;
        let totalShortfall = 0;
        let metCount = 0;

        activeProfiles.forEach((p, idx) => {
          const staffBracket = getReportStaffBracket(p);
          const profileTitle = boldProfileNames ? `*${p.title}*` : p.title;
          const { target, delivered, shortfall } = getProfileTargetStats(p);
          const deletedCount = getDeletedCount(p);
          const pct = target > 0 ? Math.round((delivered / target) * 100) : (delivered > 0 ? 100 : 0);

          totalTarget += target;
          totalDelivered += delivered;
          totalShortfall += shortfall;
          if (delivered >= target) {
            metCount++;
          }

          lines.push(`📍 ${idx + 1}. ${profileTitle}${staffBracket ? ` ${staffBracket}` : ''}`);
          if (includePhone) {
            const staffPhone = getReportStaffPhone(p);
            if (staffPhone) {
              lines.push(`📞 Phone: ${staffPhone}`);
            }
          }
          lines.push(`🎯 Target: ${target} Reviews Vs ✅ Achieved: ${delivered} Reviews (${pct}%)`);
          if (delivered > target) {
            lines.push(`🏆 Status: Target Met (+${delivered - target} Extra)`);
          } else if (delivered === target) {
            lines.push('✅ Status: Target Met');
          } else {
            lines.push(`⚠️ Shortfall / Pending: ${shortfall} Reviews`);
          }

          if (includeDeleted) {
            lines.push(`🗑️ Deleted Reviews: ${deletedCount}`);
          }

          if (includeRatings) {
            const rDiff = Number(p.ratingDifference ?? 0);
            if (includeRatingChanges && Math.abs(rDiff) >= 0.05 && p.beforeTodayRating) {
              const arrow = rDiff < 0 ? '▼' : '▲';
              lines.push(`Average Rating: ${fmtStar(p.averageRating)} (${fmtStar(p.beforeTodayRating)} ➔ ${fmtStar(p.averageRating)}, ${arrow} ${fmtDelta(rDiff)}★)`);
            } else {
              lines.push(`Average Rating: ${fmtStar(p.averageRating)}`);
            }
          }

          if (includeComparison) {
            const diffText = showNetDifference && p.difference !== 0
              ? ` (${p.difference > 0 ? `+${p.difference}` : p.difference})`
              : '';
            lines.push(`${beforeLabel}: ${p.beforeTodayReviews} ➔  ${afterLabel}: ${p.totalReviews}${diffText}`);
          }

          if (includePending && p.pendingCount !== undefined && p.pendingCount > 0) {
            lines.push(`Pending Replies: ${p.pendingCount}`);
          }

          if (includeReviewLinks && p.reviewLink) {
            lines.push(`Review Link: ${p.reviewLink}`);
          }

          lines.push('');
        });

        if (includeSummaryFooter) {
          const overallPct = totalTarget > 0 ? Math.round((totalDelivered / totalTarget) * 100) : (totalDelivered > 0 ? 100 : 0);
          const shortfallProfiles = activeProfiles.length - metCount;
          lines.push('------------------------------------');
          lines.push('*Achieved vs Target Summary:*');
          lines.push(`Total Profiles: ${selectedStats.profilesCount}`);
          lines.push(`Target Met: ${metCount} / ${selectedStats.profilesCount} | Shortfall Profiles: ${shortfallProfiles}`);
          lines.push(`🎯 Total Target: ${totalTarget} Reviews Vs ✅ Achieved: ${totalDelivered} Reviews (${overallPct}%)`);
          if (totalShortfall > 0) {
            lines.push(`⚠️ Total Shortfall / Pending: ${totalShortfall} Reviews`);
          } else {
            lines.push(`🏆 Overall Status: All Targets Met${totalDelivered > totalTarget ? ` (+${totalDelivered - totalTarget} Extra)` : ''}`);
          }
          if (includeDeleted) {
            lines.push(`Total Deleted Reviews: ${selectedStats.totalDeleted}`);
          }
          lines.push(`Combined Total Reviews: ${selectedStats.totalReviews}`);
          lines.push(`Average Rating: ${selectedStats.avgRating}`);
          if (includePending && selectedStats.totalPending > 0) {
            lines.push(`Total Pending Replies: ${selectedStats.totalPending}`);
          }
          lines.push('');
        }

        if (includeRatingChanges) {
          const dropEventsToday = (reportData?.recentChanges || []).filter(
            (ev) => ev.changeType === 'rating_drop' && activeProfiles.some((p) => p.title === ev.title || p.name === ev.locationName)
          );
          if (dropEventsToday.length > 0) {
            lines.push(isRangeMode ? '*Rating Drop Log (Selected Range):*' : '*Rating Drop Log (Recent):*');
            dropEventsToday.slice(0, 8).forEach((ev, idx) => {
              lines.push(`${idx + 1}. ${ev.changedAtDisplay || ev.date} — ${ev.title}: ${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★ (${fmtDelta(ev.ratingDelta)}★)`);
            });
            lines.push('');
          }
        }
      }
    } else {
      // 'growth' (default) or 'evening'
      lines.push(isRangeMode ? '*Google Business Profile Custom Range Report*' : '*Daily Google Business Profile Report*');
      lines.push(`${periodLabel}: ${dateFormatted} | Time: ${timeFormatted}`);
      lines.push('------------------------------------');
      lines.push('');

      if (activeProfiles.length === 0) {
        lines.push('_(No profiles selected)_');
      }

      let combinedTarget = 0;
      let combinedDelivered = 0;

      activeProfiles.forEach((p, idx) => {
        const staffBracket = getReportStaffBracket(p);
        const profileTitle = boldProfileNames ? `*${p.title}*` : p.title;
        const effectiveNew = isRangeMode
          ? Math.max(0, p.todayNewReviews || 0)
          : Math.max(p.todayNewReviews || 0, Math.max(0, p.difference || 0));
        const deletedCount = getDeletedCount(p);
        const { target: targetForDay, delivered, shortfall } = getProfileTargetStats(p);
        combinedTarget += targetForDay;
        combinedDelivered += delivered;

        lines.push(`📍 ${idx + 1}. ${profileTitle}${staffBracket ? ` ${staffBracket}` : ''}`);
        if (includePhone) {
          const staffPhone = getReportStaffPhone(p);
          if (staffPhone) {
            lines.push(`📞 Phone: ${staffPhone}`);
          }
        }

        if (reportPresetMode === 'evening' || includeDailyTargets) {
          const statusText = shortfall > 0 ? `⚠️ Shortfall: ${shortfall}` : '✅ Target Met';
          lines.push(`🎯 Target: ${targetForDay} | Delivered: ${delivered} | ${statusText}`);
        }

        lines.push(`${newReviewsLabel}: ${effectiveNew}`);

        if (includeDeleted) {
          lines.push(`🗑️ Deleted Reviews: ${deletedCount}`);
        }

        if (includeRatings) {
          const rDiff = Number(p.ratingDifference ?? 0);
          if (includeRatingChanges && Math.abs(rDiff) >= 0.05 && p.beforeTodayRating) {
            const arrow = rDiff < 0 ? '▼' : '▲';
            lines.push(`Average Rating: ${fmtStar(p.averageRating)} (${fmtStar(p.beforeTodayRating)} ➔ ${fmtStar(p.averageRating)}, ${arrow} ${fmtDelta(rDiff)}★)`);
          } else {
            lines.push(`Average Rating: ${fmtStar(p.averageRating)}`);
          }
        }

        if (includeComparison) {
          const diffText = showNetDifference && p.difference !== 0
            ? ` (${p.difference > 0 ? `+${p.difference}` : p.difference})`
            : '';
          lines.push(`${beforeLabel}: ${p.beforeTodayReviews} ➔  ${afterLabel}: ${p.totalReviews}${diffText}`);
        }

        if (includePending && p.pendingCount !== undefined && p.pendingCount > 0) {
          lines.push(`Pending Replies: ${p.pendingCount}`);
        }

        if (includeReviewLinks && p.reviewLink) {
          lines.push(`Review Link: ${p.reviewLink}`);
        }

        lines.push('');
      });

      if (includeSummaryFooter && activeProfiles.length > 0) {
        lines.push('------------------------------------');
        lines.push('*Overall Summary:*');
        lines.push(`Total Profiles: ${selectedStats.profilesCount}`);
        if (reportPresetMode === 'evening' || includeDailyTargets) {
          const pct = combinedTarget > 0 ? Math.round((combinedDelivered / combinedTarget) * 100) : 0;
          lines.push(`🎯 Target Reviews: ${combinedTarget} | Delivered: ${combinedDelivered} (${pct}% Target Met)`);
        }
        lines.push(`${newReviewsLabel}: +${selectedStats.todayNew}`);
        if (includeDeleted) {
          lines.push(`Total Deleted Reviews: ${selectedStats.totalDeleted}`);
        }
        lines.push(`Combined Total Reviews: ${selectedStats.totalReviews}`);
        lines.push(`Average Rating: ${selectedStats.avgRating}`);
        if (includePending && selectedStats.totalPending > 0) {
          lines.push(`Total Pending Replies: ${selectedStats.totalPending}`);
        }
        lines.push('');
      }

      if (includeRatingChanges) {
        const dropEventsToday = (reportData?.recentChanges || []).filter(
          (ev) => ev.changeType === 'rating_drop' && activeProfiles.some((p) => p.title === ev.title || p.name === ev.locationName)
        );
        if (dropEventsToday.length > 0) {
          lines.push(isRangeMode ? '*Rating Drop Log (Selected Range):*' : '*Rating Drop Log (Recent):*');
          dropEventsToday.slice(0, 8).forEach((ev, idx) => {
            lines.push(`${idx + 1}. ${ev.changedAtDisplay || ev.date} — ${ev.title}: ${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★ (${fmtDelta(ev.ratingDelta)}★)`);
          });
          lines.push('');
        }
      }
    }

    if (customNote.trim()) {
      lines.push(`*Note:* ${customNote.trim()}`);
      lines.push('');
    }

    return lines.join('\n');
  }, [
    reportData,
    activeProfiles,
    includeComparison,
    includeRatings,
    includePending,
    includeReviewLinks,
    includeSummaryFooter,
    showNetDifference,
    includePhone,
    includeDeleted,
    boldProfileNames,
    reportPresetMode,
    includeDailyTargets,
    includeRatingChanges,
    todayDayIdx,
    selectedStats,
    customNote,
    selectedDateMode,
    customSingleDate,
    customFromDate,
    customToDate,
    targetsMap,
    teamMembers
  ]);

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleAddPhoneNumber = (phoneCandidate?: string) => {
    const phone = (phoneCandidate || newPhoneInput).trim();
    if (!phone) return;
    
    const digitsOnly = phone.replace(/[^0-9]/g, '');
    if (digitsOnly.length < 8) {
      alert('Please enter a valid phone number with country code (e.g. +91 9610447938)');
      return;
    }

    if (!savedPhoneNumbers.includes(phone)) {
      const updated = [...savedPhoneNumbers, phone];
      setSavedPhoneNumbers(updated);
      try {
        localStorage.setItem('gbp_whatsapp_saved_phones', JSON.stringify(updated));
      } catch {}
    }
    setTargetPhone(phone);
    setNewPhoneInput('');
    setShowAddPhone(false);
  };

  const handleRemovePhoneNumber = (phoneToRemove: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const updated = savedPhoneNumbers.filter(p => p !== phoneToRemove);
    setSavedPhoneNumbers(updated);
    try {
      localStorage.setItem('gbp_whatsapp_saved_phones', JSON.stringify(updated));
    } catch {}
    if (targetPhone === phoneToRemove) {
      setTargetPhone(updated[0] || '');
    }
  };

  const handleOpenWhatsApp = (phoneOverride?: string | React.MouseEvent) => {
    const phoneToUse = (typeof phoneOverride === 'string' ? phoneOverride : targetPhone).trim();
    const encoded = encodeURIComponent(generatedMessage);
    let url = `https://wa.me/?text=${encoded}`;
    if (phoneToUse) {
      const cleanPhone = phoneToUse.replace(/[^0-9]/g, '');
      if (cleanPhone) {
        url = `https://wa.me/${cleanPhone}?text=${encoded}`;
      }
    }
    window.open(url, '_blank');
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([generatedMessage], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    if (selectedDateMode === 'range') {
      link.download = `GBP_Range_Report_${reportData?.fromDate || customFromDate}_to_${reportData?.toDate || customToDate}.txt`;
    } else if (selectedDateMode === 'date' || selectedDateMode === 'yesterday') {
      link.download = `GBP_Report_${reportData?.reportDate || customSingleDate}.txt`;
    } else {
      link.download = `GBP_Daily_Report_${formatLocalDate(new Date())}.txt`;
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveBaseline = async (locName: string) => {
    if (selectedDateMode === 'range') return;
    setSavingBaseline(true);
    try {
      const res = await fetch('/api/gbp/multi-profile-snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: locName,
          beforeTodayReviews: baselineInput,
          date: selectedDateMode === 'date' ? customSingleDate : selectedDateMode
        })
      });
      if (res.ok) {
        setEditingBaselineId(null);
        await fetchReportData(false, selectedDateMode, customSingleDate, customFromDate, customToDate);
      }
    } catch (e) {
      alert('Failed to save baseline');
    } finally {
      setSavingBaseline(false);
    }
  };

  // Helper to render WhatsApp bold formatting (*text*) as bold text in the preview
  const renderFormattedWhatsApp = (content: string) => {
    if (!content) return null;
    const lines = content.split('\n');
    return lines.map((line, lIdx) => {
      // Split by *bold text* pattern
      const parts = line.split(/(\*[^*\n]+\*)/g);
      return (
        <React.Fragment key={lIdx}>
          {parts.map((part, pIdx) => {
            if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
              return (
                <strong key={pIdx} className="font-bold text-slate-900">
                  {part.slice(1, -1)}
                </strong>
              );
            }
            return part;
          })}
          {lIdx < lines.length - 1 && '\n'}
        </React.Fragment>
      );
    });
  };

  return (
    <div className="space-y-3.5 sm:space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 w-full">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-800">
              Daily WhatsApp Growth Report
            </h2>
            <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 whitespace-nowrap">
              <Share2 className="w-3 h-3 text-emerald-600 shrink-0" /> WhatsApp Ready
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          {/* Date Selector: Today | Yesterday | Single Date | Custom Range */}
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setSelectedDateMode('today');
                fetchReportData(false, 'today');
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                selectedDateMode === 'today'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDateMode('yesterday');
                fetchReportData(false, 'yesterday');
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                selectedDateMode === 'yesterday'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="View and export yesterday's (last day's) saved report"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDateMode('date');
                fetchReportData(false, 'date', customSingleDate);
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                selectedDateMode === 'date'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Pick any previous date to generate the same WhatsApp report"
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>By Date</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDateMode('range');
                fetchReportData(false, 'range', customSingleDate, customFromDate, customToDate);
              }}
              className={`px-2.5 sm:px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
                selectedDateMode === 'range'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Select any From–To custom date range for the same WhatsApp report format"
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>Custom Range</span>
            </button>
          </div>

          {reportData?.generatedAt && (
            <span className="text-[11px] bg-slate-100 text-slate-600 px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 border border-slate-200 shrink-0 whitespace-nowrap" title="Report timestamp">
              <Clock className="w-3 h-3 text-indigo-600 shrink-0" />
              <span className="whitespace-nowrap">
                {getBusinessDateStr(new Date(reportData.generatedAt)) === getBusinessDateStr(new Date())
                  ? `Today at ${new Date(reportData.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}`
                  : `Updated ${new Date(reportData.generatedAt).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' })}`}
              </span>
            </span>
          )}

          {onNavigateTab ? (
            <button
              onClick={() => onNavigateTab('reviewTargets')}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Open Daily Review Targets & Goals Page"
            >
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Target planner</span>
            </button>
          ) : (
            <button
              onClick={() => setShowTargetModal(true)}
              className="px-3 py-1.5 bg-white border border-neutral-300 hover:bg-neutral-50 text-neutral-700 rounded-lg text-xs font-normal flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Open Quick Target Planner Popup"
            >
              <Target className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              <span className="whitespace-nowrap">Target planner</span>
            </button>
          )}

          <button
            onClick={() => fetchReportData(true)}
            disabled={loading}
            className="px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            title="Fetch fresh data from Google API and update server cache"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-indigo-600' : 'text-indigo-600'}`} />
            <span className="whitespace-nowrap">{loading ? 'Checking Google...' : 'Live Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Yesterday / Single Date / Custom Range Controls Banner */}
      {(selectedDateMode === 'yesterday' || selectedDateMode === 'date' || selectedDateMode === 'range') && (
        <div className="p-3.5 bg-amber-50/90 border border-amber-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <Calendar className="w-4 h-4 text-amber-700 shrink-0" />
            {selectedDateMode === 'yesterday' && (
              <span>
                <strong>Yesterday&apos;s Saved Report:</strong> Showing closing records for {formatShortDisplayDate(reportData?.reportDate) || 'yesterday'}.
              </span>
            )}
            {selectedDateMode === 'date' && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-amber-950">Pick Previous Date:</span>
                <input
                  type="date"
                  value={customSingleDate}
                  max={todayBusinessStr}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomSingleDate(val);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                      fetchReportData(false, 'date', val);
                    }
                  }}
                  className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => fetchReportData(false, 'date', customSingleDate)}
                  disabled={loading}
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                >
                  Load Date
                </button>
              </div>
            )}
            {selectedDateMode === 'range' && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-amber-950">Custom Range:</span>
                <label className="inline-flex items-center gap-1 text-[11px] font-semibold">
                  <span>From</span>
                  <input
                    type="date"
                    value={customFromDate}
                    max={todayBusinessStr}
                    onChange={(e) => setCustomFromDate(e.target.value)}
                    className="px-2 py-1 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] font-semibold">
                  <span>To</span>
                  <input
                    type="date"
                    value={customToDate}
                    max={todayBusinessStr}
                    onChange={(e) => setCustomToDate(e.target.value)}
                    className="px-2 py-1 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => fetchReportData(false, 'range', customSingleDate, customFromDate, customToDate)}
                  disabled={loading}
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                >
                  {loading ? 'Loading...' : 'Generate Report'}
                </button>
                <div className="flex items-center gap-1 flex-wrap">
                  {[
                    { key: '7d' as const, label: '7D' },
                    { key: '14d' as const, label: '14D' },
                    { key: 'this_month' as const, label: 'This Month' },
                    { key: 'last_month' as const, label: 'Last Month' },
                  ].map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => applyRangePreset(preset.key)}
                      className="px-2 py-1 bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 rounded-md text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                {reportData?.isCustomRange && reportData.fromDate && reportData.toDate && (
                  <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                    {formatShortDisplayDate(reportData.fromDate)} – {formatShortDisplayDate(reportData.toDate)} ({reportData.rangeDays || 1}d)
                  </span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedDateMode('today');
              fetchReportData(false, 'today');
            }}
            className="px-3.5 py-1.5 bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-800 text-xs font-semibold rounded-lg shrink-0 cursor-pointer transition-colors self-start lg:self-auto"
          >
            Switch to Today
          </button>
        </div>
      )}

      {/* Aggregate Stats Cards (5 default, or 6 when Deleted / Dropped Reviews is enabled) */}
      <div className={`grid grid-cols-2 sm:grid-cols-3 ${includeDeleted ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-2.5 sm:gap-4 w-full`}>
        <div className="card p-4">
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">
            Selected Profiles
          </div>
          <div className="text-2xl font-bold text-slate-800">
            {selectedStats.profilesCount} / {reportData?.locations?.length || 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {selectedStats.profilesCount === (reportData?.locations?.length || 0) ? 'All Profiles' : 'Custom Selection'}
          </div>
        </div>

        <div className="card p-4">
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">
            Combined Rating
          </div>
          <div className="text-2xl font-bold text-slate-800 flex items-center gap-1.5">
            {selectedStats.avgRating}
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Across selected</div>
        </div>

        <div className="card p-4">
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">
            Total Reviews
          </div>
          <div className="text-2xl font-bold text-slate-800">
            {selectedStats.totalReviews.toLocaleString()}
          </div>
          <div className="text-[11px] text-indigo-600 mt-1 font-semibold">
            Across {selectedStats.profilesCount} profiles
          </div>
        </div>

        <div className="card p-4">
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">
            {selectedDateMode === 'range' ? 'Period New Reviews' : selectedDateMode === 'today' ? "Today's New Reviews" : 'New Reviews'}
          </div>
          <div className="text-2xl font-bold text-emerald-600 flex items-center gap-1">
            +{selectedStats.todayNew}
            <Sparkles className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-[11px] text-emerald-700 mt-1 font-medium">
            {selectedStats.totalDiff >= 0 ? `+${selectedStats.totalDiff} net change` : `${selectedStats.totalDiff} net change`}
          </div>
        </div>

        {includeDeleted && (
          <div className="card p-4 border-rose-200/80 bg-rose-50/30">
            <div className="text-[10px] text-rose-700 uppercase font-bold tracking-wider mb-1">
              Deleted / Dropped
            </div>
            <div className="text-2xl font-bold text-rose-600 flex items-center gap-1">
              {selectedStats.totalDeleted}
              <Trash2 className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-[11px] text-rose-700/80 mt-1 font-medium">
              {selectedDateMode === 'range' ? 'Summed across range' : 'Removed / dropped'}
            </div>
          </div>
        )}

        <div className={`card p-4 ${includeDeleted ? '' : 'col-span-2 sm:col-span-1'}`}>
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">
            Pending Replies
          </div>
          <div className="text-2xl font-bold text-rose-600">
            {selectedStats.totalPending}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Awaiting owner reply</div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Profile Selector & Controls (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Quick Target Planner Banner */}
          <div className="p-3.5 bg-indigo-50/50 border border-indigo-200/80 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Daily review target & member planner
                </h4>
                <p className="text-[11px] text-slate-600 font-medium">
                  Assign daily goals to team members, auto-adjust remaining days, and download weekly PDF reports.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onNavigateTab) {
                  onNavigateTab('reviewTargets');
                } else {
                  setShowTargetModal(true);
                }
              }}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5" />
              <span>Open target planner</span>
            </button>
          </div>

          {/* Profile List Card */}
          <div className="card overflow-hidden">
            <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
              <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                <button
                  onClick={handleSelectAll}
                  className="flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  {selectedIds.length === (sortedLocations?.length || 0) && (sortedLocations?.length || 0) > 0 ? (
                    <CheckSquare className="w-4 h-4 text-indigo-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>Select All</span>
                </button>
                <span className="text-xs font-semibold text-slate-600">
                  ({selectedIds.length} of {sortedLocations?.length || 0} included)
                </span>
                {selectedIds.length < (sortedLocations?.length || 0) && (
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    {(sortedLocations?.length || 0) - selectedIds.length} profile(s) deselected & excluded
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                  <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                  Sort:
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="text-xs font-bold bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 outline-none focus:border-indigo-600 cursor-pointer shadow-2xs"
                  title="Profile order in report"
                >
                  <option value="rating_asc">Lowest Rating First (Default)</option>
                  <option value="rating_desc">Highest Rating First</option>
                  <option value="growth_desc">Today's Growth (Highest First)</option>
                  <option value="reviews_desc">Total Reviews (Highest First)</option>
                </select>
              </div>
            </div>

            {loading && (!reportData?.locations || reportData.locations.length === 0) ? (
              <div className="p-12 text-center text-slate-400">
                <RefreshCw className="w-7 h-7 animate-spin mx-auto text-indigo-600 mb-2" />
                <p className="text-xs font-medium">Checking all Google Business profiles from scratch...</p>
              </div>
            ) : (!reportData?.locations || reportData.locations.length === 0) ? (
              selectedDateMode !== 'today' ? (
                <div className="p-8 text-center text-slate-500 space-y-3">
                  <Calendar className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-800">
                    {reportData?.message || 'No saved reports found for the selected date/range.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDateMode('today');
                      fetchReportData(false, 'today');
                    }}
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Back to Today&apos;s Report
                  </button>
                </div>
              ) : reportData?.hasReport === false || !reportData?.generatedAt ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-12 h-12 bg-indigo-50 text-indigo-700 rounded-full flex items-center justify-center mx-auto border border-indigo-200">
                    <Sparkles className="w-6 h-6 text-indigo-600" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Daily report not generated yet
                  </h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto font-medium">
                    Data is fetched from Google API only when requested and stored securely on the server. Click below to generate the daily report:
                  </p>
                  <button
                    onClick={() => fetchReportData(true)}
                    disabled={loading}
                    className="mt-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Generate multi-profile report</span>
                  </button>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">No Google Business Profiles found</p>
                  <p className="text-[11px] text-slate-500">Please connect your Google Account to load locations.</p>
                </div>
              )
            ) : (
              <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                {sortedLocations.map((loc, idx) => {
                  const isChecked = selectedIds.includes(loc.id);
                  const isEditing = editingBaselineId === loc.id;

                  return (
                    <div 
                      key={loc.id} 
                      className={`p-3.5 sm:p-4 transition-colors ${
                        isChecked ? 'bg-white hover:bg-slate-50/60' : 'bg-slate-50/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 sm:gap-3 w-full">
                        <div className="flex items-start gap-2 sm:gap-3 flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectProfile(loc.id)}
                            className="mt-1 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                              <h4 className="font-bold text-slate-800 text-xs sm:text-sm break-words flex items-center gap-1.5 flex-wrap">
                                <span>{idx + 1}. {loc.title}</span>
                                {getReportStaffBracket(loc) && (
                                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    {getReportStaffBracket(loc)}
                                  </span>
                                )}
                                {getReportStaffPhone(loc) && (
                                  <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 flex items-center gap-1">
                                    <Phone className="w-2.5 h-2.5" />
                                    {getReportStaffPhone(loc)}
                                  </span>
                                )}
                              </h4>
                              {loc.storeCode && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                  {loc.storeCode}
                                </span>
                              )}
                              <span className="text-xs text-amber-600 font-bold flex items-center gap-0.5 shrink-0">
                                {loc.averageRating} <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              </span>
                              {isChecked ? (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1 shrink-0">
                                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                                  In Report
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 shrink-0" title="This profile is deselected and will NOT appear in the report until checked">
                                  Deselected (Hidden from report)
                                </span>
                              )}
                            </div>

                            {loc.address && (
                              <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5 break-words">
                                {loc.address}
                              </p>
                            )}

                            {/* Before vs After Comparison Pill */}
                            <div className="mt-2 flex items-center gap-1.5 sm:gap-2 flex-wrap text-xs">
                              <div className="p-1.5 px-2 bg-slate-100 rounded-lg text-slate-700 font-medium flex items-center gap-1.5 flex-wrap">
                                <span className="text-slate-400 text-[10px] uppercase font-bold">
                                  {selectedDateMode === 'range' ? 'Start:' : selectedDateMode === 'today' ? 'Before:' : 'Opening:'}
                                </span>
                                
                                {isEditing && selectedDateMode !== 'range' ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      value={baselineInput}
                                      onChange={(e) => setBaselineInput(parseInt(e.target.value) || 0)}
                                      className="w-14 px-1 py-0.5 text-xs bg-white border border-indigo-400 rounded outline-none font-bold"
                                    />
                                    <button
                                      onClick={() => handleSaveBaseline(loc.name)}
                                      disabled={savingBaseline}
                                      className="px-1.5 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                    >
                                      ✓
                                    </button>
                                    <button
                                      onClick={() => setEditingBaselineId(null)}
                                      className="text-slate-400 text-[10px]"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <span 
                                    onClick={() => {
                                      if (selectedDateMode === 'range') return;
                                      setEditingBaselineId(loc.id);
                                      setBaselineInput(loc.beforeTodayReviews);
                                    }}
                                    className={`font-bold text-slate-700 ${selectedDateMode !== 'range' ? 'cursor-pointer hover:underline' : ''}`}
                                    title={selectedDateMode === 'range' ? 'Opening reviews on first day of selected range' : 'Click to edit opening baseline'}
                                  >
                                    {loc.beforeTodayReviews}
                                  </span>
                                )}

                                <span className="text-slate-300">➔</span>
                                <span className="text-slate-400 text-[10px] uppercase font-bold">
                                  {selectedDateMode === 'range' ? 'End:' : selectedDateMode === 'today' ? 'Today:' : 'Closing:'}
                                </span>
                                <strong className="text-indigo-700 font-bold">{loc.totalReviews}</strong>
                              </div>

                              {/* Growth Tag */}
                              {loc.difference > 0 ? (
                                <span className="p-1 px-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg font-bold flex items-center gap-1 text-[11px] shrink-0">
                                  <TrendingUp className="w-3 h-3" /> +{loc.difference} Growth
                                </span>
                              ) : loc.difference < 0 ? (
                                <span className="p-1 px-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold flex items-center gap-1 text-[11px] shrink-0">
                                  <TrendingDown className="w-3 h-3" /> {loc.difference} Drop
                                </span>
                              ) : (
                                <span className="p-1 px-2 bg-slate-50 text-slate-600 border border-slate-200 rounded-lg text-[11px] font-medium flex items-center gap-1 shrink-0">
                                  <Minus className="w-3 h-3 text-slate-400" />
                                  <span>No change</span>
                                </span>
                              )}

                              {(selectedDateMode === 'range'
                                ? Math.max(0, loc.todayNewReviews || 0)
                                : Math.max(loc.todayNewReviews || 0, Math.max(0, loc.difference || 0))) > 0 && (
                                <span className="p-1 px-2 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0">
                                  <MessageSquare className="w-3 h-3 text-indigo-600" />
                                  <span>
                                    +{selectedDateMode === 'range'
                                      ? Math.max(0, loc.todayNewReviews || 0)
                                      : Math.max(loc.todayNewReviews || 0, Math.max(0, loc.difference || 0))} {selectedDateMode === 'range' ? 'in range' : 'today'}
                                  </span>
                                </span>
                              )}

                              {(() => {
                                const delCnt = getDeletedCount(loc);
                                if (!includeDeleted && delCnt <= 0) return null;
                                return (
                                  <span
                                    className={`p-1 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 border ${
                                      delCnt > 0
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-slate-50 text-slate-500 border-slate-200'
                                    }`}
                                    title="Reviews deleted or dropped in this period"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>{delCnt > 0 ? `-${delCnt} deleted` : '0 deleted'}</span>
                                  </span>
                                );
                              })()}

                              {Number(loc.ratingDifference ?? 0) <= -0.05 && (
                                <span
                                  className="p-1 px-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0"
                                  title={loc.ratingChangedAt ? `Rating dropped at ${new Date(loc.ratingChangedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` : 'Rating dropped compared to previous closing'}
                                >
                                  <TrendingDown className="w-3 h-3" />
                                  <span>
                                    Rating {fmtStar(loc.beforeTodayRating)}★ ➔ {fmtStar(loc.averageRating)}★ ({fmtDelta(loc.ratingDifference)})
                                    {loc.ratingChangedAt ? ` · ${new Date(loc.ratingChangedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : ''}
                                  </span>
                                </span>
                              )}

                              {Number(loc.ratingDifference ?? 0) >= 0.05 && (
                                <span
                                  className="p-1 px-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0"
                                  title={loc.ratingChangedAt ? `Rating increased at ${new Date(loc.ratingChangedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` : 'Rating increased'}
                                >
                                  <TrendingUp className="w-3 h-3" />
                                  <span>Rating {fmtStar(loc.beforeTodayRating)}★ ➔ {fmtStar(loc.averageRating)}★ ({fmtDelta(loc.ratingDifference)})</span>
                                </span>
                              )}

                              {loc.lastRatingDrop && Number(loc.ratingDifference ?? 0) > -0.05 && (
                                <span
                                  className="p-1 px-2 bg-amber-50/70 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0"
                                  title={`Last rating drop logged: ${loc.lastRatingDrop.changedAtDisplay || loc.lastRatingDrop.date}`}
                                >
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>
                                    Last drop: {loc.lastRatingDrop.date} ({fmtStar(loc.lastRatingDrop.previousRating)}★ ➔ {fmtStar(loc.lastRatingDrop.newRating)}★)
                                  </span>
                                </span>
                              )}

                              {loc.pendingCount > 0 && (
                                <span className="p-1 px-2 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  <span>{loc.pendingCount} pending</span>
                                </span>
                              )}

                              {(() => {
                                const { target: dayTarget, shortfall } = getProfileTargetStats(loc);
                                return (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateTab ? onNavigateTab('reviewTargets') : setShowTargetModal(true)}
                                    className="inline-flex items-center gap-1.5 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-lg px-2 py-0.5 text-[11px] cursor-pointer transition-colors"
                                    title="Target is locked to All Profiles Review Targets & Delivery. Click to edit there."
                                  >
                                    <span className="text-slate-500 font-semibold">{selectedDateMode === 'range' ? 'Range Target:' : 'Target:'}</span>
                                    <span className="font-bold text-indigo-700">{dayTarget}</span>
                                    <span className={`font-bold ${shortfall > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                      {shortfall > 0 ? `· ${shortfall} Short` : '· Met ✓'}
                                    </span>
                                  </button>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        {onSelectLocation && (
                          <button
                            onClick={() => {
                              onSelectLocation(loc.v4Name || loc.name || loc.id);
                              onNavigateTab?.('reviews');
                            }}
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 shrink-0 cursor-pointer"
                            title={`Open ${loc.title} reviews`}
                          >
                            Open ↗
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Formatting & Controls Card */}
          <div className="card p-5 space-y-4">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-indigo-600" />
              Report Customization Options
            </h3>

            {/* Report Mode Switcher (Growth vs Subah Kickoff vs Shaam Sync vs Pending/Shortfall vs Achieved vs Target) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">
                Report Mode / Template:
              </label>
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setReportPresetMode('growth')}
                  className={`flex-1 min-w-[115px] whitespace-nowrap px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    reportPresetMode === 'growth'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Growth Report
                </button>
                <button
                  type="button"
                  onClick={() => setReportPresetMode('morning')}
                  className={`flex-1 min-w-[115px] whitespace-nowrap px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    reportPresetMode === 'morning'
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Subah Kickoff
                </button>
                <button
                  type="button"
                  onClick={() => setReportPresetMode('evening')}
                  className={`flex-1 min-w-[115px] whitespace-nowrap px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    reportPresetMode === 'evening'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Shaam Sync
                </button>
                <button
                  type="button"
                  onClick={() => setReportPresetMode('shortfall')}
                  className={`flex-1 min-w-[125px] whitespace-nowrap px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    reportPresetMode === 'shortfall'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pending / Shortfall
                </button>
                <button
                  type="button"
                  onClick={() => setReportPresetMode('achieved_vs_target')}
                  className={`flex-1 min-w-[130px] whitespace-nowrap px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    reportPresetMode === 'achieved_vs_target'
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Achieved vs Target
                </button>
              </div>
            </div>

            {/* Checkbox Toggles Grid (Independent per Report Mode) */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Options for:{' '}
                  <strong className={reportPresetMode === 'achieved_vs_target' ? 'text-teal-700' : 'text-indigo-700'}>
                    {REPORT_MODE_LABELS[reportPresetMode]}
                  </strong>
                </span>
                <span className="text-[10px] font-medium bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                  Saved separately per mode
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDailyTargets}
                  onChange={(e) => updateModeOption('includeDailyTargets', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-medium">Include Daily Target &amp; Shortfall</span>
              </label>
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boldProfileNames}
                  onChange={(e) => updateModeOption('boldProfileNames', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-medium">Bold Profile Names (*Title*)</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeComparison}
                  onChange={(e) => updateModeOption('includeComparison', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Before vs Today comparison</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRatings}
                  onChange={(e) => updateModeOption('includeRatings', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Average Star Rating</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRatingChanges}
                  onChange={(e) => updateModeOption('includeRatingChanges', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Rating Drops / Change Log</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePending}
                  onChange={(e) => updateModeOption('includePending', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Pending Owner Replies</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeReviewLinks}
                  onChange={(e) => updateModeOption('includeReviewLinks', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include 5-Star Review Links</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNetDifference}
                  onChange={(e) => updateModeOption('showNetDifference', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Show (+net change) in Today line</span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePhone}
                  onChange={(e) => updateModeOption('includePhone', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="font-semibold text-emerald-800 flex items-center gap-1">
                  <Phone className="w-3 h-3 text-emerald-600" />
                  Include Staff Phone (+91)
                </span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDeleted}
                  onChange={(e) => updateModeOption('includeDeleted', e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500"
                />
                <span className="font-semibold text-rose-700 flex items-center gap-1">
                  <Trash2 className="w-3 h-3 text-rose-600" />
                  Include Deleted / Dropped Reviews
                </span>
              </label>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={includeSummaryFooter}
                  onChange={(e) => updateModeOption('includeSummaryFooter', e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include Overall Summary footer</span>
              </label>
              </div>
            </div>

            {/* Profile Order Selector in Message with SVG Icons */}
            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                Profile Ordering in Report Message:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {[
                  {
                    value: 'rating_asc',
                    label: 'Lowest Rating First (Default)',
                    icon: <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                  },
                  {
                    value: 'rating_desc',
                    label: 'Highest Rating First',
                    icon: <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  },
                  {
                    value: 'growth_desc',
                    label: "Today's Growth (Highest)",
                    icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  },
                  {
                    value: 'reviews_desc',
                    label: 'Total Reviews (Highest)',
                    icon: <BarChart3 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  }
                ].map((opt) => {
                  const isSelected = sortBy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSortBy(opt.value as any)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors text-left cursor-pointer border ${
                        isSelected
                          ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-bold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      {opt.icon}
                      <span className="truncate flex-1">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-auto" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Note Input */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Custom Note for Team (Optional):
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="e.g. Branch heads please ensure 100% review replies today."
                className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:border-indigo-600"
              />
            </div>

            {/* Target WhatsApp Phone & Presets */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  Send Directly to Phone Number (Optional):
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddPhone(prev => !prev)}
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {showAddPhone ? 'Cancel' : 'Add Number'}
                </button>
              </div>

              {/* Saved phone presets pills */}
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {savedPhoneNumbers.map((phone) => {
                  const isSelected = targetPhone.trim() === phone.trim();
                  const isDefaultPreset = phone === '+91 9610447938' || phone === '+91 9024031003';
                  return (
                    <div
                      key={phone}
                      className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs font-bold'
                          : 'bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border-slate-200 hover:border-emerald-300'
                      }`}
                      onClick={() => setTargetPhone(phone)}
                      title={`Select ${phone}`}
                    >
                      <Phone className={`w-3 h-3 ${isSelected ? 'text-white' : 'text-emerald-600'}`} />
                      <span>{phone}</span>
                      {isSelected && <Check className="w-3 h-3 text-white" />}
                      {!isDefaultPreset && (
                        <button
                          type="button"
                          onClick={(e) => handleRemovePhoneNumber(phone, e)}
                          title="Remove this number"
                          className={`ml-0.5 p-0.5 rounded hover:bg-red-500 hover:text-white transition-colors cursor-pointer ${
                            isSelected ? 'text-emerald-200 hover:text-white' : 'text-slate-400'
                          }`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {/* Clear / Open WhatsApp Contact Selector Option */}
                <button
                  type="button"
                  onClick={() => setTargetPhone('')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer border ${
                    !targetPhone.trim()
                      ? 'bg-slate-700 text-white border-slate-700 font-bold'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                  title="Share without pre-selecting a number (opens WhatsApp contact/group list)"
                >
                  Choose in WhatsApp
                </button>
              </div>

              {/* Add New Phone Form (toggleable) */}
              {showAddPhone && (
                <div className="p-2.5 mb-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newPhoneInput}
                      onChange={(e) => setNewPhoneInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddPhoneNumber();
                        }
                      }}
                      placeholder="+91 9876543210"
                      className="flex-1 text-xs p-2 bg-white border border-emerald-300 rounded-md outline-none focus:ring-1 focus:ring-emerald-500 font-normal text-slate-800"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleAddPhoneNumber()}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold cursor-pointer transition-all flex items-center gap-1 shadow-2xs whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Enter number with country code, e.g. <span className="text-emerald-800 font-bold">+91 9610447938</span>
                  </p>
                </div>
              )}

              {/* Active Selected Phone Input */}
              <div className="relative">
                <input
                  type="text"
                  value={targetPhone}
                  onChange={(e) => setTargetPhone(e.target.value)}
                  placeholder="e.g. +91 9610447938 or leave empty to choose contact in WhatsApp"
                  className="w-full text-xs p-2 pl-7 bg-slate-50 border border-slate-200 rounded-md outline-none focus:border-emerald-500 text-slate-800 font-normal"
                />
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live WhatsApp Phone Chat Mockup Preview (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              WhatsApp Live Preview
            </h3>
            <span className="text-[11px] text-slate-400">
              {activeProfiles.length} profiles
            </span>
          </div>

          {/* WhatsApp Chat Device Frame Mockup */}
          <div className="rounded-2xl border border-slate-300 shadow-md overflow-hidden bg-[#efeae2] flex flex-col max-h-[640px] w-full max-w-full">
            {/* WhatsApp Top Bar */}
            <div className="bg-[#008069] text-white p-3 px-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-emerald-800 text-white font-bold flex items-center justify-center text-xs shrink-0">
                  G
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-xs leading-tight truncate">
                    {selectedDateMode === 'range' ? 'GBP Custom Range Report' : 'GBP Daily Growth Report'}
                  </h4>
                  <p className="text-[10px] text-emerald-100 truncate max-w-[170px] sm:max-w-none">
                    {selectedDateMode === 'range' && (reportData?.fromDate || customFromDate)
                      ? `${formatShortDisplayDate(reportData?.fromDate || customFromDate)} – ${formatShortDisplayDate(reportData?.toDate || customToDate)}`
                      : selectedDateMode === 'date'
                        ? formatShortDisplayDate(reportData?.reportDate || customSingleDate)
                        : selectedDateMode === 'yesterday'
                          ? `Yesterday · ${formatShortDisplayDate(reportData?.reportDate)}`
                          : 'Google Business Profile'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] text-emerald-100 shrink-0">
                {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {/* Chat Body Bubble */}
            <div className="p-2.5 sm:p-4 overflow-y-auto overflow-x-hidden flex-1 space-y-2 w-full max-w-full">
              <div className="w-full max-w-full bg-white rounded-xl rounded-tl-none p-3 sm:p-3.5 shadow-xs text-xs text-slate-800 font-sans leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] select-all">
                {renderFormattedWhatsApp(generatedMessage)}
                <div className="flex justify-end items-center gap-1 mt-1 text-[9px] text-slate-400">
                  <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="text-blue-500 font-bold">✓✓</span>
                </div>
              </div>
            </div>

            {/* WhatsApp Bottom Quick Action Toolbar */}
            <div className="p-2.5 sm:p-3 bg-[#f0f2f5] border-t border-slate-200 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 shrink-0 w-full">
              <button
                onClick={handleCopy}
                className="flex-1 min-w-[100px] py-2 px-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-md text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="whitespace-nowrap">{copied ? 'Copied!' : 'Copy Text'}</span>
              </button>

              <button
                onClick={() => handleOpenWhatsApp()}
                className="flex-1 min-w-[110px] py-2 px-2.5 bg-[#25d366] hover:bg-[#20bd5a] text-white rounded-md text-xs font-medium flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-all whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">
                  {targetPhone.trim() ? `Send to ${targetPhone}` : 'Share WhatsApp'}
                </span>
              </button>

              <button
                onClick={handleDownloadTxt}
                title="Download .txt"
                className="p-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-md text-slate-600 text-xs shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Daily Review Target & Planner Modal */}
      <DailyReviewTargetModal
        isOpen={showTargetModal}
        onClose={() => setShowTargetModal(false)}
        locations={reportData?.locations?.map(l => ({ 
          name: l.name, 
          v4Name: l.v4Name || l.name, 
          title: l.title, 
          address: l.address, 
          storeCode: l.storeCode,
          metadata: { placeId: l.reviewLink?.split('placeid=')[1] }
        } as any)) || []}
        userEmail={userEmail}
      />
    </div>
  );
};
