import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  MapPin,
  Plus,
  Play,
  Trash2,
  RefreshCw,
  Target,
  TrendingUp,
  Award,
  Grid,
  Compass,
  Star,
  AlertCircle,
  CheckCircle2,
  X,
  Clock,
  ExternalLink,
  Copy,
  Check,
  Navigation,
  Map as MapIcon,
  LayoutGrid,
  Users,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Building2,
  BarChart3,
  Lightbulb,
  Download,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { Location, MapRankCampaign, MapRankScan, MapRankGridPoint } from '../types';

interface MapRankDashboardProps {
  activeLocation?: Location | null;
  locations: Location[];
}

const CITY_PRESETS = [
  { label: 'Jaipur, RJ', lat: 26.9124, lng: 75.7873 },
  { label: 'New Delhi', lat: 28.6139, lng: 77.2090 },
  { label: 'Mumbai', lat: 19.0760, lng: 72.8777 },
];

const PROFILE_COORDINATE_PRESETS: Array<{ match: string; lat: number; lng: number }> = [];

function getPresetCoordsForBusiness(businessName?: string): { lat: number; lng: number } | null {
  if (!businessName) return null;
  const lower = businessName.toLowerCase();
  const found = PROFILE_COORDINATE_PRESETS.find(p => lower.includes(p.match));
  return found ? { lat: found.lat, lng: found.lng } : null;
}

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.045 },
  },
};

const staggerItem = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: 'easeOut' as const },
  },
};

const TILE_SIZE = 256;

function lngToPixelX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * Math.pow(2, zoom);
}

function latToPixelY(lat: number, zoom: number): number {
  const sin = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.min(Math.max(sin, -0.9999), 0.9999);
  const y = 0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI);
  return y * TILE_SIZE * Math.pow(2, zoom);
}

function computeAutoZoom(points: MapRankGridPoint[], centerLat: number, radiusKm: number): number {
  if (points.length >= 2) {
    const lats = points.map(p => p.lat);
    const lngs = points.map(p => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    for (let z = 16; z >= 9; z--) {
      const dx = Math.abs(lngToPixelX(maxLng, z) - lngToPixelX(minLng, z));
      const dy = Math.abs(latToPixelY(minLat, z) - latToPixelY(maxLat, z));
      if (dx <= 380 && dy <= 320) {
        return z;
      }
    }
    return 10;
  }

  const metersAcross = Math.max(radiusKm, 1) * 2000;
  const latRad = (centerLat * Math.PI) / 180;
  for (let z = 16; z >= 9; z--) {
    const metersPerPx = (156543.03392 * Math.cos(latRad)) / Math.pow(2, z);
    if (metersAcross / metersPerPx <= 340) {
      return z;
    }
  }
  return 12;
}

interface MarketLeaderRow {
  key: string;
  title: string;
  appearances: number;
  top3Count: number;
  avgRank: number;
  bestRank: number;
  rating?: number | null;
  reviews?: number | null;
  isOwn: boolean;
}

interface ProfileGroup {
  profileKey: string;
  business_name: string;
  location_name: string | null;
  place_id: string | null;
  storeCode?: string;
  address?: string;
  category?: string;
  totalReviews?: number;
  todayNewReviews?: number;
  averageRating?: number;
  campaigns: MapRankCampaign[];
}

interface ProfileAnalysisResponse {
  success: boolean;
  profile: { business_name: string; location_name: string | null };
  gbp_performance: {
    connected: boolean;
    source: string;
    period?: string;
    period_label?: string;
    keywords: Array<{ keyword: string; impressions: number; is_threshold?: boolean }>;
    metrics: {
      desktop_maps_impressions: number;
      mobile_maps_impressions: number;
      desktop_search_impressions: number;
      mobile_search_impressions: number;
      mobile_search_pct?: number;
      mobile_maps_pct?: number;
      desktop_search_pct?: number;
      desktop_maps_pct?: number;
      maps_impressions: number;
      search_impressions: number;
      total_impressions: number;
      prev_total_impressions?: number | null;
      yoy_growth_pct?: number | null;
      prev_period_label?: string | null;
      maps_pct?: number;
      search_pct?: number;
      desktop_pct?: number;
      mobile_pct?: number;
      website_clicks: number;
      call_clicks: number;
      direction_requests: number;
      conversations?: number;
      bookings?: number;
      total_actions: number;
      action_rate_pct: number;
    };
    note?: string | null;
  };
  reviews_insights?: {
    total_reviews: number;
    analyzed_reviews: number;
    today_new_reviews?: number;
    average_rating: number | null;
    star_distribution: Array<{ star: number; count: number; pct: number }>;
    top_mentions: Array<{
      topic: string;
      mentions: number;
      positive_pct: number;
      negative_pct: number;
      neutral_pct: number;
    }>;
  };
  top_recommendations?: Array<{
    status: 'action' | 'tip' | 'good';
    title: string;
    detail: string;
  }>;
  audit: {
    summary: {
      total_keywords: number;
      scanned_keywords: number;
      avg_rank: number | null;
      top3_pct: number | null;
      solv_score: number | null;
      health_score: number;
      own_reviews: number | null;
      own_rating: number | null;
    };
    keyword_performance: Array<{
      uuid: string;
      keyword: string;
      grid_size: number;
      radius_km: number;
      avg_rank: number | null;
      top3_pct: number | null;
      solv_score: number | null;
      status: 'dominant' | 'growth' | 'critical' | 'unscanned';
    }>;
    zone_analysis: Array<{ direction: string; avg_rank: number | null; pins: number }>;
    competitor_benchmark: {
      top_leader: { title: string; top3_hits: number; reviews?: number | null; rating?: number | null } | null;
      review_gap: number | null;
    };
    improvement_plan: Array<{ priority: string; title: string; detail: string; impact: string }>;
  };
}

export const MapRankDashboard: React.FC<MapRankDashboardProps> = ({ activeLocation, locations }) => {
  const [campaigns, setCampaigns] = useState<MapRankCampaign[]>([]);
  const [selectedProfileKey, setSelectedProfileKey] = useState<string | null>(null);
  const [selectedCampaignUuid, setSelectedCampaignUuid] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<MapRankScan | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<MapRankGridPoint | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingScan, setLoadingScan] = useState(false);
  const [scanningUuid, setScanningUuid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Simple View State
  const [viewMode, setViewMode] = useState<'geogrid' | 'analysis'>('geogrid');
  const [auditSubTab, setAuditSubTab] = useState<'single' | 'all'>('single');
  const [allProfilesSummary, setAllProfilesSummary] = useState<Array<{
    profile_key: string;
    business_name: string;
    location_name: string | null;
    tracked_keywords: number;
    scanned_keywords: number;
    avg_rank: number | null;
    avg_top3_pct: number | null;
    avg_solv: number | null;
    total_reviews: number | null;
    average_rating: number | null;
    urgency_score: number;
    priority_label: string;
    top_issue: string;
  }>>([]);
  const [loadingAllSummary, setLoadingAllSummary] = useState(false);
  const [perfPeriod, setPerfPeriod] = useState<'30d' | '90d' | '6m' | 'custom'>('6m');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [analysisData, setAnalysisData] = useState<ProfileAnalysisResponse | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [aiPlan, setAiPlan] = useState<{
    executive_summary: string;
    focus_areas: Array<{
      priority: string;
      area: string;
      current_metric: string;
      why_it_matters: string;
      action_steps: string[];
    }>;
    quick_wins_this_week: string[];
  } | null>(null);
  const [aiPromptText, setAiPromptText] = useState<string | null>(null);
  const [aiModelUsed, setAiModelUsed] = useState<string | null>(null);
  const [aiLang, setAiLang] = useState<'hinglish' | 'english'>('hinglish');
  const [loadingAiPlan, setLoadingAiPlan] = useState(false);
  const [showAiPrompt, setShowAiPrompt] = useState(false);
  const [selectedBoostKeywordUuid, setSelectedBoostKeywordUuid] = useState<string | null>(null);
  const [toolkitTab, setToolkitTab] = useState<'post' | 'replies' | 'services' | 'link'>('post');
  const [toolkitNotice, setToolkitNotice] = useState<string | null>(null);

  // Tab 1: Keyword Post Draft -> Human Edit -> Publish
  const [postDraftText, setPostDraftText] = useState('');
  const [generatingPost, setGeneratingPost] = useState(false);
  const [publishingPost, setPublishingPost] = useState(false);

  // Tab 2: Human-Controlled Review Replies
  const [replyIncludeKeyword, setReplyIncludeKeyword] = useState(true);
  const [replyLimit, setReplyLimit] = useState(5);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [publishingReplies, setPublishingReplies] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Array<{
    reviewName: string;
    reviewId: string;
    reviewer: string;
    starRating: string;
    comment: string;
    draftReply: string;
    approved: boolean;
    published?: boolean;
  }>>([]);

  // Tab 3: GBP Services & Description
  const [addingService, setAddingService] = useState(false);
  const [gbpDescText, setGbpDescText] = useState('');
  const [loadingDesc, setLoadingDesc] = useState(false);
  const [savingDesc, setSavingDesc] = useState(false);

  // Tab 4: Official Review Link
  const [officialReviewUrl, setOfficialReviewUrl] = useState<string | null>(null);
  const [copiedToolkitKey, setCopiedToolkitKey] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'street' | 'matrix'>('street');
  const [mapZoomOffset, setMapZoomOffset] = useState(0);
  const [mapPanOffset, setMapPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanningMap, setIsPanningMap] = useState(false);
  const [panDragStart, setPanDragStart] = useState<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'pin' | 'leaders'>('pin');
  const [confirmDeleteUuid, setConfirmDeleteUuid] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Edit Keyword Position & Grid Modal State
  const [editingCampaign, setEditingCampaign] = useState<MapRankCampaign | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editMapsUrlInput, setEditMapsUrlInput] = useState('');
  const [editForm, setEditForm] = useState({
    keyword: '',
    center_lat: '',
    center_lng: '',
    grid_size: 3,
    radius_km: 5,
  });

  // Add Keywords Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [geocodingGps, setGeocodingGps] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [mapsUrlInput, setMapsUrlInput] = useState('');
  const [form, setForm] = useState({
    location_name: '',
    business_name: '',
    place_id: '',
    keywordsText: '',
    center_lat: '27.6094',
    center_lng: '75.1398',
    grid_size: 3,
    radius_km: 5,
  });

  // Group GBP locations + campaigns into Profiles
  const profiles = useMemo<ProfileGroup[]>(() => {
    const map = new Map<string, ProfileGroup>();

    for (const loc of locations) {
      const locName = loc.v4Name || loc.name || null;
      const key = locName || `biz:${loc.title.trim().toLowerCase()}`;
      map.set(key, {
        profileKey: key,
        business_name: loc.title,
        location_name: locName,
        place_id: loc.metadata?.placeId || null,
        storeCode: loc.storeCode,
        address: loc.address,
        category: loc.primaryCategory,
        totalReviews: (loc as any).totalReviews,
        todayNewReviews: (loc as any).todayNewReviews,
        averageRating: (loc as any).averageRating,
        campaigns: [],
      });
    }

    const extractLocId = (val?: string | null): string => {
      if (!val) return '';
      const m = val.match(/locations\/(\d+)/);
      return m ? m[1] : val.trim();
    };

    for (const c of campaigns) {
      let matchedKey: string | null = null;
      const cLocId = extractLocId(c.location_name);
      if (c.location_name && map.has(c.location_name)) {
        matchedKey = c.location_name;
      } else if (cLocId) {
        for (const [k, grp] of map.entries()) {
          if (extractLocId(grp.location_name) === cLocId) {
            matchedKey = k;
            break;
          }
        }
      }
      if (!matchedKey) {
        const lowerBiz = c.business_name.trim().toLowerCase();
        for (const [k, grp] of map.entries()) {
          if (grp.business_name.trim().toLowerCase() === lowerBiz) {
            matchedKey = k;
            break;
          }
        }
      }

      if (matchedKey) {
        map.get(matchedKey)!.campaigns.push(c);
      } else {
        const customKey = c.location_name || `biz:${c.business_name.trim().toLowerCase()}`;
        if (!map.has(customKey)) {
          map.set(customKey, {
            profileKey: customKey,
            business_name: c.business_name,
            location_name: c.location_name || null,
            place_id: c.place_id || null,
            campaigns: [],
          });
        }
        map.get(customKey)!.campaigns.push(c);
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.campaigns.length !== a.campaigns.length) {
        return b.campaigns.length - a.campaigns.length;
      }
      return a.business_name.localeCompare(b.business_name);
    });
  }, [locations, campaigns]);

  const selectedProfile = useMemo(
    () => profiles.find(p => p.profileKey === selectedProfileKey) || profiles[0] || null,
    [profiles, selectedProfileKey]
  );

  const profileCampaigns = useMemo(
    () => selectedProfile?.campaigns || [],
    [selectedProfile]
  );

  const selectedCampaign = useMemo(
    () => profileCampaigns.find(c => c.uuid === selectedCampaignUuid) || profileCampaigns[0] || null,
    [profileCampaigns, selectedCampaignUuid]
  );

  const fetchCampaigns = async (preserveSelection = true) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/map-rank/campaigns', {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        const list: MapRankCampaign[] = data.campaigns || [];
        setCampaigns(list);

        if (!preserveSelection || !selectedCampaignUuid) {
          const first = list[0];
          if (first) {
            setSelectedCampaignUuid(first.uuid);
            if (first.scans && first.scans.length > 0) {
              const preferred = first.scans.find(s => s.status === 'completed') || first.scans[0];
              await loadScanDetails(preferred.uuid);
            }
          }
        } else {
          const current = list.find(c => c.uuid === selectedCampaignUuid);
          if (current?.scans && current.scans.length > 0) {
            const preferred = current.scans.find(s => s.status === 'completed') || current.scans[0];
            await loadScanDetails(preferred.uuid);
          }
        }
      }
    } catch {
      setErrorMsg('Failed to load MapRank Pro campaigns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns(false);
  }, []);

  useEffect(() => {
    if (profiles.length === 0) return;
    if (selectedProfileKey && profiles.some(p => p.profileKey === selectedProfileKey)) return;

    const activeKey = activeLocation ? activeLocation.v4Name || activeLocation.name : null;
    const activeMatch = activeKey ? profiles.find(p => p.profileKey === activeKey && p.campaigns.length > 0) : null;
    const firstWithCampaigns = profiles.find(p => p.campaigns.length > 0);
    const chosen = activeMatch || firstWithCampaigns || profiles[0];
    if (chosen) {
      setSelectedProfileKey(chosen.profileKey);
    }
  }, [profiles, activeLocation, selectedProfileKey]);

  const loadScanDetails = async (scanUuid: string) => {
    setLoadingScan(true);
    try {
      const res = await fetch(`/api/map-rank/scans/${scanUuid}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.success && data.scan) {
        setActiveScan(data.scan);
        setMapZoomOffset(0);
        const pts: MapRankGridPoint[] = data.scan.grid_points || [];
        const centerIdx = Math.floor(pts.length / 2);
        setSelectedPoint(pts[centerIdx] || pts[0] || null);
      }
    } catch (err) {
      console.error('Failed to load scan details', err);
    } finally {
      setLoadingScan(false);
    }
  };

  const fetchProfileAnalysis = async (profile: ProfileGroup | null, periodOverride?: '30d' | '90d' | '6m' | 'custom') => {
    if (!profile) return;
    const activePeriod = periodOverride || perfPeriod;
    setLoadingAnalysis(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (profile.location_name) params.set('location_name', profile.location_name);
      if (profile.business_name) params.set('business_name', profile.business_name);
      if (profile.totalReviews !== undefined) params.set('total_reviews', String(profile.totalReviews));
      if (profile.averageRating !== undefined) params.set('average_rating', String(profile.averageRating));
      params.set('period', activePeriod);
      if (activePeriod === 'custom') {
        params.set('start_date', customStartDate);
        params.set('end_date', customEndDate);
      }

      const res = await fetch(`/api/map-rank/profile-analysis?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setAnalysisData(data);
      } else {
        setErrorMsg(data?.error || data?.message || `Profile analysis failed (HTTP ${res.status}).`);
      }
    } catch {
      setErrorMsg('Failed to load profile analysis.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const fetchAllProfilesSummary = async () => {
    setLoadingAllSummary(true);
    try {
      const res = await fetch('/api/map-rank/all-profiles-summary', {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setAllProfilesSummary(data.profiles || []);
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoadingAllSummary(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'analysis' && auditSubTab === 'all') {
      fetchAllProfilesSummary();
    }
  }, [viewMode, auditSubTab]);

  useEffect(() => {
    if (viewMode === 'analysis' && selectedProfile && perfPeriod !== 'custom') {
      setAiPlan(null);
      setAiPromptText(null);
      fetchProfileAnalysis(selectedProfile, perfPeriod);
    }
  }, [viewMode, selectedProfile?.profileKey, perfPeriod]);

  const handleGenerateAiPlan = async () => {
    if (!selectedProfile || loadingAiPlan) return;
    setLoadingAiPlan(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/map-rank/profile-ai-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          location_name: selectedProfile.location_name,
          business_name: selectedProfile.business_name,
          total_reviews: selectedProfile.totalReviews,
          average_rating: selectedProfile.averageRating,
          period: perfPeriod === 'custom' ? '6m' : perfPeriod,
          language: aiLang,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.ai_plan) {
        setAiPlan(data.ai_plan);
        setAiPromptText(data.prompt || null);
        setAiModelUsed(data.model || null);
      } else {
        setErrorMsg(data?.error || 'Could not generate AI action plan.');
      }
    } catch {
      setErrorMsg('Failed to generate AI action plan.');
    } finally {
      setLoadingAiPlan(false);
    }
  };

  const escapeHtml = (value: unknown): string =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const triggerFileDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const [downloadingMapPng, setDownloadingMapPng] = useState(false);

  const handleDownloadMapImage = async () => {
    if (!selectedCampaign || !activeScan || !streetMapData) return;
    setDownloadingMapPng(true);
    try {
      const W = 1400;
      const H = 860;
      const PAD = 24;
      const TOP_BAR_H = 64;
      const KPI_H = 92;
      const MAP_X = PAD;
      const MAP_Y = TOP_BAR_H + KPI_H + 28;
      const MAP_W = 760;
      const MAP_H = 560;
      const RIGHT_X = MAP_X + MAP_W + 20;
      const RIGHT_W = W - RIGHT_X - PAD;
      const RIGHT_Y = MAP_Y;
      const RIGHT_H = MAP_H + 56;

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
        const rad = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
      };

      const drawCard = (x: number, y: number, w: number, h: number, fill = '#ffffff', stroke = '#e2e8f0', radius = 12) => {
        roundRectPath(x, y, w, h, radius);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = stroke;
          ctx.stroke();
        }
      };

      const drawTruncatedText = (text: string, x: number, y: number, maxW: number) => {
        if (ctx.measureText(text).width <= maxW) {
          ctx.fillText(text, x, y);
          return;
        }
        let t = text;
        while (t.length > 3 && ctx.measureText(`${t}…`).width > maxW) {
          t = t.slice(0, -1);
        }
        ctx.fillText(`${t}…`, x, y);
      };

      // Canvas background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);

      const bizName = selectedCampaign.business_name || selectedProfile?.business_name || 'Business Profile';
      const scanDate = activeScan.completed_at
        ? new Date(activeScan.completed_at).toLocaleDateString()
        : new Date().toLocaleDateString();

      // Top Header Bar
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, TOP_BAR_H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(bizName, PAD, 24);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillText(`MapRank Pro · Geo-Grid Report · ${scanDate}`, PAD, 46);

      // Keyword Pill in top-right of header
      const kwLabel = `Keyword: ${selectedCampaign.keyword}`;
      ctx.font = 'bold 13px Inter, system-ui, sans-serif';
      const kwTextW = Math.min(520, ctx.measureText(kwLabel).width);
      const pillW = kwTextW + 28;
      drawCard(W - PAD - pillW, 14, pillW, 36, '#4f46e5', '#6366f1', 8);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      drawTruncatedText(kwLabel, W - PAD - pillW + 14, 32, 500);

      // 4 KPI Cards Row
      const kpiGap = 14;
      const kpiW = (W - PAD * 2 - kpiGap * 3) / 4;
      const kpiY = TOP_BAR_H + 14;
      const kpis = [
        {
          label: 'Average Rank',
          value: activeScan.avg_rank !== null && activeScan.avg_rank !== undefined ? `#${activeScan.avg_rank}` : '—',
          sub: `Across ${selectedCampaign.grid_size * selectedCampaign.grid_size} pins`,
          valColor: '#0f172a',
          barPct: null as number | null,
          barColor: '',
        },
        {
          label: 'Top 3 Pack %',
          value: activeScan.top3_pct !== null && activeScan.top3_pct !== undefined ? `${activeScan.top3_pct}%` : '—',
          sub: '',
          valColor: '#047857',
          barPct: Number(activeScan.top3_pct || 0),
          barColor: '#10b981',
        },
        {
          label: 'Share of Voice',
          value: activeScan.solv_score !== null && activeScan.solv_score !== undefined ? `${activeScan.solv_score}%` : '—',
          sub: '',
          valColor: '#4338ca',
          barPct: Number(activeScan.solv_score || 0),
          barColor: '#4f46e5',
        },
        {
          label: 'Grid Coverage',
          value: `${selectedCampaign.grid_size}×${selectedCampaign.grid_size}`,
          sub: `${selectedCampaign.radius_km} km radius`,
          valColor: '#0f172a',
          barPct: null as number | null,
          barColor: '',
        },
      ];

      kpis.forEach((k, i) => {
        const kx = PAD + i * (kpiW + kpiGap);
        drawCard(kx, kpiY, kpiW, KPI_H, '#ffffff', '#e2e8f0', 12);
        ctx.fillStyle = '#475569';
        ctx.font = '600 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(k.label, kx + 16, kpiY + 20);

        ctx.fillStyle = k.valColor;
        ctx.font = 'bold 24px Inter, system-ui, sans-serif';
        ctx.fillText(k.value, kx + 16, kpiY + 49);

        if (k.barPct !== null) {
          drawCard(kx + 16, kpiY + 70, kpiW - 32, 6, '#f1f5f9', '', 3);
          const fillW = Math.max(0, Math.min(1, k.barPct / 100)) * (kpiW - 32);
          if (fillW > 0) {
            drawCard(kx + 16, kpiY + 70, fillW, 6, k.barColor, '', 3);
          }
        } else if (k.sub) {
          ctx.fillStyle = '#64748b';
          ctx.font = '12px Inter, system-ui, sans-serif';
          ctx.fillText(k.sub, kx + 16, kpiY + 73);
        }
      });

      // Left Map Card Container
      drawCard(MAP_X, MAP_Y, MAP_W, MAP_H + 56, '#ffffff', '#e2e8f0', 12);

      // Map Viewport Clip
      const innerMapX = MAP_X + 12;
      const innerMapY = MAP_Y + 12;
      const innerMapW = MAP_W - 24;
      const innerMapH = MAP_H - 12;

      ctx.save();
      roundRectPath(innerMapX, innerMapY, innerMapW, innerMapH, 10);
      ctx.clip();
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(innerMapX, innerMapY, innerMapW, innerMapH);

      const mapCenterX = innerMapX + innerMapW / 2;
      const mapCenterY = innerMapY + innerMapH / 2;

      const loadTile = async (url: string): Promise<HTMLImageElement | null> => {
        try {
          const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
          if (!res.ok) return null;
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          return await new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
              URL.revokeObjectURL(objUrl);
              resolve(img);
            };
            img.onerror = () => {
              URL.revokeObjectURL(objUrl);
              resolve(null);
            };
            img.src = objUrl;
          });
        } catch {
          return null;
        }
      };

      const loadedTiles = await Promise.all(
        streetMapData.tiles.map(async t => ({
          tile: t,
          img: await loadTile(t.url),
        }))
      );

      for (const { tile, img } of loadedTiles) {
        if (img) {
          ctx.drawImage(img, mapCenterX + tile.leftOffset, mapCenterY + tile.topOffset, TILE_SIZE, TILE_SIZE);
        }
      }

      // Draw rank pins
      const pts = activeScan.grid_points || [];
      const pinRadius = activeScan.grid_size >= 7 ? 15 : 19;
      for (const pt of pts) {
        const px = lngToPixelX(pt.lng, streetMapData.zoom);
        const py = latToPixelY(pt.lat, streetMapData.zoom);
        const cx = mapCenterX + (px - streetMapData.centerX);
        const cy = mapCenterY + (py - streetMapData.centerY);

        const rank = pt.rank;
        const fill =
          rank === null || rank === undefined
            ? '#e11d48'
            : rank <= 3
              ? '#059669'
              : rank <= 10
                ? '#f59e0b'
                : '#f97316';

        ctx.beginPath();
        ctx.arc(cx, cy + 2, pinRadius + 1, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.fill();

        const isCenter = pt.row_idx === centerCoordIndex && pt.col_idx === centerCoordIndex;
        ctx.beginPath();
        ctx.arc(cx, cy, pinRadius, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = isCenter ? 3.5 : 2.5;
        ctx.strokeStyle = isCenter ? '#4f46e5' : '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${activeScan.grid_size >= 7 ? 11 : 12}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rank !== null && rank !== undefined ? `${rank}` : '20+', cx, cy + 0.5);

        if (isCenter) {
          drawCard(cx - 24, cy + pinRadius + 3, 48, 15, '#0f172a', '', 4);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px Inter, system-ui, sans-serif';
          ctx.fillText('CENTER', cx, cy + pinRadius + 10.5);
        }
      }

      // Top-left map badge
      drawCard(innerMapX + 12, innerMapY + 12, 118, 26, 'rgba(255,255,255,0.95)', '#e2e8f0', 7);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${selectedCampaign.grid_size}×${selectedCampaign.grid_size} · ${selectedCampaign.radius_km} km`, innerMapX + 71, innerMapY + 25);

      ctx.restore();

      // Map Legend below inner map
      const legend = [
        { label: '#1–3 (Top Pack)', color: '#059669' },
        { label: '#4–10', color: '#f59e0b' },
        { label: '#11–20', color: '#f97316' },
        { label: '21+ (Unranked)', color: '#e11d48' },
      ];
      let lx = MAP_X + 20;
      const ly = MAP_Y + MAP_H + 28;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (const item of legend) {
        ctx.beginPath();
        ctx.arc(lx + 6, ly, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.font = '600 12px Inter, system-ui, sans-serif';
        ctx.fillText(item.label, lx + 17, ly);
        lx += ctx.measureText(item.label).width + 36;
      }
      ctx.fillStyle = '#64748b';
      ctx.font = '11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('© Esri · World Street Map', MAP_X + MAP_W - 14, ly);

      // Right Panel: Selected Pin & Competitors at this Pin
      drawCard(RIGHT_X, RIGHT_Y, RIGHT_W, RIGHT_H, '#ffffff', '#e2e8f0', 12);
      const inspectPt =
        selectedPoint ||
        pts.find(p => p.row_idx === centerCoordIndex && p.col_idx === centerCoordIndex) ||
        pts[0];

      if (inspectPt) {
        const isCenterInspect = inspectPt.row_idx === centerCoordIndex && inspectPt.col_idx === centerCoordIndex;
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 14px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `Pin (${inspectPt.row_idx + 1}, ${inspectPt.col_idx + 1})${isCenterInspect ? ' · Center' : ''}`,
          RIGHT_X + 18,
          RIGHT_Y + 26
        );
        ctx.fillStyle = '#64748b';
        ctx.font = '11px Inter, system-ui, sans-serif';
        ctx.fillText(`${Number(inspectPt.lat).toFixed(5)}, ${Number(inspectPt.lng).toFixed(5)}`, RIGHT_X + 18, RIGHT_Y + 45);

        // Rank badge on top right
        const pinRankStr = inspectPt.rank !== null && inspectPt.rank !== undefined ? `Rank #${inspectPt.rank}` : 'Unranked';
        drawCard(RIGHT_X + RIGHT_W - 102, RIGHT_Y + 16, 84, 28, '#059669', '', 7);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pinRankStr, RIGHT_X + RIGHT_W - 60, RIGHT_Y + 30);

        // Own business summary bar
        const ownComp = (inspectPt.competitors || []).find(c => isOwnBusiness(c.title));
        const ownRatingVal = ownComp?.rating ?? analysisData?.audit?.summary?.own_rating;
        const ownReviewsVal = ownComp?.reviews ?? analysisData?.audit?.summary?.own_reviews;
        drawCard(RIGHT_X + 16, RIGHT_Y + 62, RIGHT_W - 32, 38, '#ecfdf5', '#a7f3d0', 8);
        ctx.fillStyle = '#065f46';
        ctx.font = 'bold 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        drawTruncatedText(bizName, RIGHT_X + 28, RIGHT_Y + 81, RIGHT_W - 150);
        if (ownRatingVal) {
          ctx.fillStyle = '#b45309';
          ctx.font = 'bold 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(
            `★ ${ownRatingVal}${ownReviewsVal ? ` (${Number(ownReviewsVal).toLocaleString()})` : ''}`,
            RIGHT_X + RIGHT_W - 28,
            RIGHT_Y + 81
          );
        }

        // Competitors at this Pin heading
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('Competitors at this Pin', RIGHT_X + 18, RIGHT_Y + 122);

        const comps = (inspectPt.competitors || []).slice(0, 9);
        let cyRow = RIGHT_Y + 138;
        const rowH = 48;
        comps.forEach(comp => {
          const compTitle = String(comp.title || 'Unknown');
          const own = isOwnBusiness(compTitle);
          drawCard(
            RIGHT_X + 16,
            cyRow,
            RIGHT_W - 32,
            rowH - 6,
            own ? '#eef2ff' : '#ffffff',
            own ? '#a5b4fc' : '#e2e8f0',
            8
          );
          ctx.fillStyle = own ? '#4338ca' : '#64748b';
          ctx.font = 'bold 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`#${comp.rank}`, RIGHT_X + 28, cyRow + 21);

          ctx.fillStyle = '#0f172a';
          ctx.font = own ? 'bold 12.5px Inter, system-ui, sans-serif' : '600 12.5px Inter, system-ui, sans-serif';
          drawTruncatedText(own ? `${compTitle} (YOU)` : compTitle, RIGHT_X + 60, cyRow + 21, RIGHT_W - 190);

          if (comp.rating) {
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 11.5px Inter, system-ui, sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(
              `★ ${comp.rating}${comp.reviews ? ` (${comp.reviews.toLocaleString()})` : ''}`,
              RIGHT_X + RIGHT_W - 28,
              cyRow + 21
            );
          }
          cyRow += rowH;
        });
      }

      const slug = bizName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const kwSlug = (selectedCampaign.keyword || 'keyword').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const pngBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob || pngBlob.size === 0) {
        alert('Could not generate PNG image. Please try again.');
        return;
      }
      const blobUrl = URL.createObjectURL(pngBlob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${slug}-${kwSlug}-map-rank.png`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      console.error('Map PNG export error:', err);
      alert('Could not generate PNG image. Please refresh the page and try again.');
    } finally {
      setDownloadingMapPng(false);
    }
  };

  const handleDownloadGeoGridReport = () => {
    if (!selectedCampaign || !activeScan) return;
    const pts = activeScan.grid_points || [];
    const size = selectedCampaign.grid_size || 5;
    const bizName = selectedCampaign.business_name || selectedProfile?.business_name || 'Business Profile';
    const slug = bizName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const kwSlug = (selectedCampaign.keyword || 'keyword').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const gridRowsHtml: string[] = [];
    for (let r = 0; r < size; r++) {
      const cells: string[] = [];
      for (let c = 0; c < size; c++) {
        const pt = pts.find(p => p.row_idx === r && p.col_idx === c);
        const rank = pt?.rank;
        const bg =
          rank === null || rank === undefined
            ? '#e2e8f0;color:#475569'
            : rank <= 3
              ? '#10b981;color:#ffffff'
              : rank <= 10
                ? '#f59e0b;color:#ffffff'
                : '#ef4444;color:#ffffff';
        cells.push(
          `<td style="padding:10px;text-align:center;border-radius:8px;font-weight:700;background:${bg}">${
            rank !== null && rank !== undefined ? `#${rank}` : '20+'
          }</td>`
        );
      }
      gridRowsHtml.push(`<tr>${cells.join('')}</tr>`);
    }

    const pinRowsHtml = pts
      .map(
        pt => `<tr>
          <td>(${pt.row_idx}, ${pt.col_idx})</td>
          <td>${Number(pt.lat).toFixed(5)}, ${Number(pt.lng).toFixed(5)}</td>
          <td><strong>${pt.rank !== null && pt.rank !== undefined ? `#${pt.rank}` : '20+'}</strong></td>
          <td>${escapeHtml(pt.competitors?.[0]?.title || '—')}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Geo-Grid Detail Report — ${escapeHtml(bizName)}</title>
<style>
  body{font-family:Inter,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;}
  .wrap{max-width:960px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:28px;}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #e2e8f0;padding-bottom:16px;margin-bottom:20px;}
  .btn{background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:22px;}
  .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;}
  .kpi label{font-size:11px;color:#64748b;display:block;margin-bottom:4px;}
  .kpi strong{font-size:20px;color:#0f172a;}
  table.data{width:100%;border-collapse:collapse;font-size:12px;margin-top:10px;}
  table.data th,table.data td{border:1px solid #e2e8f0;padding:7px 10px;text-align:left;}
  table.data th{background:#f1f5f9;font-weight:600;}
  table.matrix{border-spacing:6px;border-collapse:separate;margin:12px 0 22px;}
  @media print{.btn{display:none;}body{background:#fff;padding:0;}.wrap{border:none;}}
</style></head><body><div class="wrap">
  <div class="top">
    <div>
      <h1 style="margin:0;font-size:20px;">Geo-Grid Rank Detail Report</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#475569;"><strong>${escapeHtml(bizName)}</strong> · Keyword: <strong>${escapeHtml(selectedCampaign.keyword)}</strong> · ${size}×${size} Grid (${selectedCampaign.radius_km} km)</p>
      <p style="margin:2px 0 0;font-size:11px;color:#64748b;">Scan Date: ${escapeHtml(activeScan.completed_at ? new Date(activeScan.completed_at).toLocaleString() : new Date().toLocaleString())}</p>
    </div>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="kpis">
    <div class="kpi"><label>Average Rank</label><strong>${activeScan.avg_rank !== null && activeScan.avg_rank !== undefined ? `#${activeScan.avg_rank}` : '—'}</strong></div>
    <div class="kpi"><label>Top 3 Pack %</label><strong>${activeScan.top3_pct !== null && activeScan.top3_pct !== undefined ? `${activeScan.top3_pct}%` : '—'}</strong></div>
    <div class="kpi"><label>Share of Voice (SoLV)</label><strong>${activeScan.solv_score !== null && activeScan.solv_score !== undefined ? `${activeScan.solv_score}%` : '—'}</strong></div>
    <div class="kpi"><label>Grid Pins</label><strong>${pts.length}</strong></div>
  </div>
  <h2 style="font-size:15px;margin:0 0 8px;">Rank Matrix</h2>
  <table class="matrix">${gridRowsHtml.join('')}</table>
  <h2 style="font-size:15px;margin:16px 0 6px;">Pin-by-Pin Breakdown</h2>
  <table class="data"><thead><tr><th>Grid (Row, Col)</th><th>Coordinates</th><th>Your Rank</th><th>#1 Competitor</th></tr></thead><tbody>${pinRowsHtml}</tbody></table>
</div></body></html>`;

    triggerFileDownload(html, `${slug}-${kwSlug}-geo-grid-report.html`, 'text/html;charset=utf-8');
  };

  const handleDownloadDetailHtmlReport = () => {
    if (!analysisData || !selectedProfile) return;
    const { audit, gbp_performance } = analysisData;
    const slug = selectedProfile.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const kwRows = (audit.keyword_performance || [])
      .map(
        k => `<tr>
          <td><strong>${escapeHtml(k.keyword)}</strong></td>
          <td>${k.avg_rank !== null && k.avg_rank !== undefined ? `#${k.avg_rank}` : '—'}</td>
          <td>${k.top3_pct !== null && k.top3_pct !== undefined ? `${k.top3_pct}%` : '—'}</td>
          <td>${k.solv_score !== null && k.solv_score !== undefined ? `${k.solv_score}%` : '—'}</td>
          <td>${escapeHtml(k.status)}</td>
        </tr>`
      )
      .join('');
    const searchKwRows = (gbp_performance?.keywords || [])
      .slice(0, 20)
      .map((k, idx) => `<tr><td>${idx + 1}</td><td>${escapeHtml(k.keyword)}</td><td>${Number(k.impressions || 0).toLocaleString()}</td></tr>`)
      .join('');
    const planRows = (audit.improvement_plan || [])
      .map(p => `<li><strong>[${escapeHtml(p.priority)}] ${escapeHtml(p.title)}</strong> (${escapeHtml(p.impact)}): ${escapeHtml(p.detail)}</li>`)
      .join('');
    const recRows = (analysisData.top_recommendations || [])
      .map(r => `<li><strong>[${escapeHtml(r.status.toUpperCase())}] ${escapeHtml(r.title)}</strong>: ${escapeHtml(r.detail)}</li>`)
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Profile Detail Report — ${escapeHtml(selectedProfile.business_name)}</title>
<style>
  body{font-family:Inter,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;}
  .wrap{max-width:980px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:28px;}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #e2e8f0;padding-bottom:16px;margin-bottom:20px;}
  .btn{background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px;}
  .kpi{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;}
  .kpi label{font-size:11px;color:#64748b;display:block;margin-bottom:4px;}
  .kpi strong{font-size:19px;}
  h2{font-size:15px;margin:20px 0 8px;border-bottom:1px solid #f1f5f9;padding-bottom:4px;}
  table{width:100%;border-collapse:collapse;font-size:12px;}
  th,td{border:1px solid #e2e8f0;padding:7px 10px;text-align:left;}
  th{background:#f1f5f9;font-weight:600;}
  ul{padding-left:18px;font-size:12.5px;line-height:1.6;}
  @media print{.btn{display:none;}body{background:#fff;padding:0;}.wrap{border:none;}}
</style></head><body><div class="wrap">
  <div class="top">
    <div>
      <h1 style="margin:0;font-size:20px;">GBP Profile Detail Report</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#475569;"><strong>${escapeHtml(selectedProfile.business_name)}</strong> · ${escapeHtml(selectedProfile.category || '')} · ${escapeHtml(selectedProfile.address || '')}</p>
      <p style="margin:2px 0 0;font-size:11px;color:#64748b;">Generated: ${escapeHtml(new Date().toLocaleString())} · Range: ${escapeHtml(gbp_performance?.period_label || gbp_performance?.period || 'Selected Range')}</p>
    </div>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="kpis">
    <div class="kpi"><label>SEO Health Score</label><strong>${audit.summary.health_score}/100</strong></div>
    <div class="kpi"><label>Avg Grid Rank</label><strong>${audit.summary.avg_rank ? `#${audit.summary.avg_rank}` : 'N/A'}</strong></div>
    <div class="kpi"><label>Local 3-Pack %</label><strong>${audit.summary.top3_pct ?? 'N/A'}%</strong></div>
    <div class="kpi"><label>Reviews & Rating</label><strong>${audit.summary.own_reviews ?? 'N/A'} (${audit.summary.own_rating ?? 'N/A'}★)</strong></div>
  </div>
  ${gbp_performance?.connected ? `<div class="kpis">
    <div class="kpi"><label>Interactions</label><strong>${Number(gbp_performance.metrics?.total_actions || 0).toLocaleString()}</strong></div>
    <div class="kpi"><label>Profile Views</label><strong>${Number(gbp_performance.metrics?.total_impressions || 0).toLocaleString()}</strong></div>
    <div class="kpi"><label>Calls</label><strong>${Number(gbp_performance.metrics?.call_clicks || 0).toLocaleString()}</strong></div>
    <div class="kpi"><label>Directions + Website</label><strong>${Number((gbp_performance.metrics?.direction_requests || 0) + (gbp_performance.metrics?.website_clicks || 0)).toLocaleString()}</strong></div>
  </div>` : ''}
  ${recRows ? `<h2>Top Recommendations</h2><ul>${recRows}</ul>` : ''}
  ${searchKwRows ? `<h2>Top Google Search Keywords</h2><table><thead><tr><th>#</th><th>Keyword</th><th>Impressions</th></tr></thead><tbody>${searchKwRows}</tbody></table>` : ''}
  ${kwRows ? `<h2>Tracked Keywords Performance</h2><table><thead><tr><th>Keyword</th><th>Avg Rank</th><th>Top 3 %</th><th>SoLV %</th><th>Status</th></tr></thead><tbody>${kwRows}</tbody></table>` : ''}
  ${planRows ? `<h2>Improvement Plan</h2><ul>${planRows}</ul>` : ''}
</div></body></html>`;

    triggerFileDownload(html, `${slug}-detail-report.html`, 'text/html;charset=utf-8');
  };

  const handleExportAnalysisReport = () => {
    if (!analysisData || !selectedProfile) return;
    const { audit, gbp_performance } = analysisData;
    const lines = [
      `# GBP Profile Audit & Optimization Plan — ${selectedProfile.business_name}`,
      `Generated: ${new Date().toLocaleString()}`,
      '',
      `## Summary`,
      `- SEO Health Score: ${audit.summary.health_score}/100`,
      `- Avg Grid Rank: ${audit.summary.avg_rank ? `#${audit.summary.avg_rank}` : 'N/A'}`,
      `- Avg Local 3-Pack %: ${audit.summary.top3_pct ?? 'N/A'}%`,
      `- Avg Share of Local Voice (SoLV): ${audit.summary.solv_score ?? 'N/A'}%`,
      `- Reviews: ${audit.summary.own_reviews ?? 'N/A'} (Rating: ${audit.summary.own_rating ?? 'N/A'})`,
      '',
    ];
    if (gbp_performance.keywords.length > 0) {
      lines.push('## Top Search Keywords by Impressions');
      gbp_performance.keywords.forEach((k, i) => {
        lines.push(`${i + 1}. ${k.keyword} — ${k.impressions.toLocaleString()} impressions`);
      });
      lines.push('');
    }
    lines.push('## Tracked Keywords');
    audit.keyword_performance.forEach(k => {
      lines.push(`- ${k.keyword}: Avg #${k.avg_rank ?? '—'} | Top3 ${k.top3_pct ?? '—'}% | SoLV ${k.solv_score ?? '—'}% (${k.status})`);
    });
    lines.push('');
    lines.push('## Improvement Plan');
    audit.improvement_plan.forEach(p => {
      lines.push(`- [${p.priority}] ${p.title} (${p.impact}): ${p.detail}`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedProfile.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-seo-plan.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectProfileByKey = async (profileKey: string) => {
    const profile = profiles.find(p => p.profileKey === profileKey);
    if (!profile) return;

    setSelectedProfileKey(profile.profileKey);
    setConfirmDeleteUuid(null);
    setErrorMsg(null);
    setMapZoomOffset(0);

    const firstKeyword = profile.campaigns[0] || null;
    setSelectedCampaignUuid(firstKeyword?.uuid || null);

    if (firstKeyword?.scans && firstKeyword.scans.length > 0) {
      const preferred = firstKeyword.scans.find(s => s.status === 'completed') || firstKeyword.scans[0];
      await loadScanDetails(preferred.uuid);
    } else {
      setActiveScan(null);
      setSelectedPoint(null);
    }
  };

  const handleSelectCampaign = async (campaign: MapRankCampaign) => {
    setSelectedCampaignUuid(campaign.uuid);
    setConfirmDeleteUuid(null);
    setErrorMsg(null);
    setMapZoomOffset(0);
    setMapPanOffset({ x: 0, y: 0 });
    if (campaign.scans && campaign.scans.length > 0) {
      const preferredScan = campaign.scans.find(s => s.status === 'completed') || campaign.scans[0];
      await loadScanDetails(preferredScan.uuid);
    } else {
      setActiveScan(null);
      setSelectedPoint(null);
    }
  };

  const openEditCampaignModal = (campaign: MapRankCampaign) => {
    setEditingCampaign(campaign);
    setEditError(null);
    setEditMapsUrlInput('');
    setEditForm({
      keyword: campaign.keyword,
      center_lat: String(campaign.center_lat),
      center_lng: String(campaign.center_lng),
      grid_size: campaign.grid_size,
      radius_km: campaign.radius_km,
    });
  };

  const handleParseEditMapsUrl = (value: string) => {
    setEditMapsUrlInput(value);
    const atMatch = value.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const plainMatch = value.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
    const match = atMatch || plainMatch;
    if (match) {
      setEditForm(prev => ({
        ...prev,
        center_lat: match[1],
        center_lng: match[2],
      }));
    }
  };

  const handleUpdateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign || savingEdit) return;

    const lat = parseFloat(editForm.center_lat);
    const lng = parseFloat(editForm.center_lng);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setEditError('Please enter valid Latitude (-90 to 90) and Longitude (-180 to 180).');
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/map-rank/campaigns/${editingCampaign.uuid}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          keyword: editForm.keyword.trim() || editingCampaign.keyword,
          center_lat: lat,
          center_lng: lng,
          grid_size: Number(editForm.grid_size),
          radius_km: Number(editForm.radius_km),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.campaign) {
        setCampaigns(prev => prev.map(c => (c.uuid === data.campaign.uuid ? data.campaign : c)));
        setEditingCampaign(null);
        setMapPanOffset({ x: 0, y: 0 });
        setStatusBanner('Keyword position & grid updated. Run a new scan to refresh grid pins.');
        setTimeout(() => setStatusBanner(null), 5000);
      } else {
        setEditError(data.error || data.message || 'Could not update keyword position.');
      }
    } catch {
      setEditError('Network error while updating keyword position.');
    } finally {
      setSavingEdit(false);
    }
  };

  const geocodeProfileCoordinates = async (businessName: string, address?: string) => {
    const query = [businessName, address].filter(Boolean).join(', ').trim();
    if (!query) return;

    setGeocodingGps(true);
    try {
      const tryQueries = address ? [`${businessName}, ${address}`, address, businessName] : [businessName];
      for (const q of tryQueries) {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`);
        if (!res.ok) continue;
        const data = await res.json();
        const coords = data?.features?.[0]?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const [lng, lat] = coords;
          setForm(prev => ({
            ...prev,
            center_lat: Number(lat).toFixed(6),
            center_lng: Number(lng).toFixed(6),
          }));
          return;
        }
      }
    } catch {
      // Keep current coordinates
    } finally {
      setGeocodingGps(false);
    }
  };

  const openAddKeywordsModal = (profile?: ProfileGroup | null) => {
    const target = profile || selectedProfile;
    const existingCampaign = target?.campaigns[0];
    const presetCoords = getPresetCoordsForBusiness(target?.business_name);
    setModalError(null);
    setMapsUrlInput('');
    setForm({
      location_name: target?.location_name || '',
      business_name: target?.business_name || '',
      place_id: target?.place_id || '',
      keywordsText: '',
      center_lat: existingCampaign
        ? String(existingCampaign.center_lat)
        : presetCoords
        ? String(presetCoords.lat)
        : '27.6094',
      center_lng: existingCampaign
        ? String(existingCampaign.center_lng)
        : presetCoords
        ? String(presetCoords.lng)
        : '75.1398',
      grid_size: existingCampaign ? existingCampaign.grid_size : 3,
      radius_km: existingCampaign ? existingCampaign.radius_km : 5,
    });
    setShowCreateModal(true);

    if (!existingCampaign && !presetCoords && target) {
      geocodeProfileCoordinates(target.business_name, target.address);
    }
  };

  const handleParseMapsUrl = (value: string) => {
    setMapsUrlInput(value);
    const atMatch = value.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const plainMatch = value.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
    const match = atMatch || plainMatch;
    if (match) {
      setForm(prev => ({
        ...prev,
        center_lat: match[1],
        center_lng: match[2],
      }));
    }
  };

  const handleCreateCampaigns = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;

    const keywords = form.keywordsText
      .split(/[\n,]+/)
      .map(k => k.trim())
      .filter(Boolean);

    if (keywords.length === 0) {
      setModalError('Please enter at least one keyword.');
      return;
    }

    setCreating(true);
    setModalError(null);
    setErrorMsg(null);

    try {
      const createdList: MapRankCampaign[] = [];
      for (const kw of keywords) {
        const res = await fetch('/api/map-rank/campaigns', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            location_name: form.location_name || null,
            business_name: form.business_name,
            place_id: form.place_id || null,
            keyword: kw,
            center_lat: parseFloat(form.center_lat),
            center_lng: parseFloat(form.center_lng),
            grid_size: Number(form.grid_size),
            radius_km: Number(form.radius_km),
          }),
        });
        const data = await res.json();
        if (data.success && data.campaign) {
          createdList.push(data.campaign);
        } else {
          setModalError(data.error || data.message || `Could not add keyword "${kw}".`);
          break;
        }
      }

      if (createdList.length > 0) {
        const targetProf = profiles.find(
          p =>
            (form.location_name && p.location_name === form.location_name) ||
            p.business_name.trim().toLowerCase() === form.business_name.trim().toLowerCase()
        );
        if (targetProf) {
          setSelectedProfileKey(targetProf.profileKey);
        }
        setShowCreateModal(false);
        setMapsUrlInput('');
        setCampaigns(prev => [...createdList, ...prev]);
        setSelectedCampaignUuid(createdList[0].uuid);
        setActiveScan(null);
        setSelectedPoint(null);
        if (viewMode === 'analysis' && (targetProf || selectedProfile)) {
          fetchProfileAnalysis(targetProf || selectedProfile!);
        }
      }
    } catch {
      setModalError('Network error while adding keywords.');
    } finally {
      setCreating(false);
    }
  };

  const handleRunScan = async (campaignUuid: string) => {
    if (scanningUuid) return;
    setScanningUuid(campaignUuid);
    setSelectedCampaignUuid(campaignUuid);
    setErrorMsg(null);
    setStatusBanner(null);

    try {
      const res = await fetch(`/api/map-rank/campaigns/${campaignUuid}/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ async: false }),
      });
      const data = await res.json();

      if (data.campaign) {
        setCampaigns(prev => prev.map(c => (c.uuid === campaignUuid ? data.campaign : c)));
      }

      if (data.queued_for_worker && data.scan?.uuid) {
        setActiveScan(data.scan);
        setStatusBanner('Scan queued — local PC Playwright worker is scanning Google Maps and syncing results.');
        const scanUuid = data.scan.uuid;
        let finished = false;

        for (let attempt = 0; attempt < 60; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 3000));
          const pollRes = await fetch(`/api/map-rank/scans/${scanUuid}`, {
            headers: { Accept: 'application/json' },
          });
          if (!pollRes.ok) continue;
          const pollData = await pollRes.json();
          const polledScan: MapRankScan | undefined = pollData.scan;

          if (polledScan && polledScan.status === 'completed') {
            setActiveScan(polledScan);
            const pts: MapRankGridPoint[] = polledScan.grid_points || [];
            const centerIdx = Math.floor(pts.length / 2);
            setSelectedPoint(pts[centerIdx] || pts[0] || null);
            setStatusBanner(null);
            await fetchCampaigns(true);
            finished = true;
            break;
          }
          if (polledScan && polledScan.status === 'failed') {
            setActiveScan(polledScan);
            setStatusBanner(null);
            setErrorMsg(`Scan issue: ${polledScan.error_message || 'Scanner failed'}`);
            finished = true;
            break;
          }
        }

        if (!finished) {
          setStatusBanner('Scan is still pending. Ensure your local PC worker (php artisan maprank:worker) is running.');
        }
        return;
      }

      if (data.scan) {
        setActiveScan(data.scan);
        const pts: MapRankGridPoint[] = data.scan.grid_points || [];
        const centerIdx = Math.floor(pts.length / 2);
        setSelectedPoint(pts[centerIdx] || pts[0] || null);
      }
      if (!data.success && data.error) {
        setErrorMsg(`Scan issue: ${data.error}`);
      }
    } catch {
      setErrorMsg('Failed to execute Playwright Google Maps scan.');
    } finally {
      setScanningUuid(null);
    }
  };

  const handleDeleteCampaign = async (campaignUuid: string) => {
    try {
      const res = await fetch(`/api/map-rank/campaigns/${campaignUuid}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        setConfirmDeleteUuid(null);
        const remaining = campaigns.filter(c => c.uuid !== campaignUuid);
        setCampaigns(remaining);
        if (selectedCampaignUuid === campaignUuid) {
          const nextInProfile = remaining.find(
            c =>
              (selectedProfile?.location_name && c.location_name === selectedProfile.location_name) ||
              c.business_name.trim().toLowerCase() === selectedProfile?.business_name.trim().toLowerCase()
          );
          setSelectedCampaignUuid(nextInProfile?.uuid || null);
          if (nextInProfile?.scans && nextInProfile.scans.length > 0) {
            const preferred = nextInProfile.scans.find(s => s.status === 'completed') || nextInProfile.scans[0];
            await loadScanDetails(preferred.uuid);
          } else {
            setActiveScan(null);
            setSelectedPoint(null);
          }
        }
      }
    } catch {
      setErrorMsg('Failed to delete keyword.');
    }
  };

  const handleCopyCoords = (lat: number, lng: number) => {
    navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1800);
  };

  const isOwnBusiness = (title: string) => {
    if (!selectedCampaign) return false;
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const normTitle = norm(title);
    const normTarget = norm(selectedCampaign.business_name);
    if (!normTitle || !normTarget) return false;
    if (normTitle === normTarget) return true;
    const matched = selectedPoint?.matched_title ? norm(selectedPoint.matched_title) : '';
    if (matched && normTitle === matched) return true;
    const titleWords = new Set(normTitle.split(' '));
    const targetWords = normTarget.split(' ').filter(Boolean);
    return targetWords.length > 0 && targetWords.every(w => titleWords.has(w)) && normTitle.startsWith(normTarget);
  };

  const marketLeaders = useMemo<MarketLeaderRow[]>(() => {
    const pts = activeScan?.grid_points || [];
    if (pts.length === 0) return [];

    const map = new Map<
      string,
      {
        title: string;
        appearances: number;
        top3Count: number;
        rankSum: number;
        bestRank: number;
        rating?: number | null;
        reviews?: number | null;
        isOwn: boolean;
      }
    >();

    for (const pt of pts) {
      const seenInPin = new Set<string>();
      for (const comp of pt.competitors || []) {
        const key = comp.title.trim().toLowerCase();
        if (!key || seenInPin.has(key)) continue;
        seenInPin.add(key);

        const existing = map.get(key);
        const own = isOwnBusiness(comp.title);
        if (!existing) {
          map.set(key, {
            title: comp.title,
            appearances: 1,
            top3Count: comp.rank <= 3 ? 1 : 0,
            rankSum: comp.rank,
            bestRank: comp.rank,
            rating: comp.rating ?? null,
            reviews: comp.reviews ?? null,
            isOwn: own,
          });
        } else {
          existing.appearances += 1;
          if (comp.rank <= 3) existing.top3Count += 1;
          existing.rankSum += comp.rank;
          existing.bestRank = Math.min(existing.bestRank, comp.rank);
          if (comp.rating && !existing.rating) existing.rating = comp.rating;
          if (comp.reviews && (!existing.reviews || comp.reviews > existing.reviews)) {
            existing.reviews = comp.reviews;
          }
          if (own) existing.isOwn = true;
        }
      }
    }

    return Array.from(map.entries())
      .map(([key, item]) => ({
        key,
        title: item.title,
        appearances: item.appearances,
        top3Count: item.top3Count,
        avgRank: Number((item.rankSum / item.appearances).toFixed(1)),
        bestRank: item.bestRank,
        rating: item.rating,
        reviews: item.reviews,
        isOwn: item.isOwn,
      }))
      .sort((a, b) => {
        if (b.top3Count !== a.top3Count) return b.top3Count - a.top3Count;
        if (b.appearances !== a.appearances) return b.appearances - a.appearances;
        return a.avgRank - b.avgRank;
      })
      .slice(0, 15);
  }, [activeScan, selectedCampaign]);

  const getRankBadgeStyle = (rank: number | null) => {
    if (rank === null) {
      return 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700';
    }
    if (rank <= 3) {
      return 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700';
    }
    if (rank <= 10) {
      return 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-500';
    }
    return 'bg-orange-500 text-white border-orange-600 hover:bg-orange-600';
  };

  const getMatrixPinSize = (gridSize: number) => {
    if (gridSize <= 3) return 'w-14 h-14 sm:w-16 sm:h-16 text-base sm:text-lg';
    if (gridSize <= 5) return 'w-11 h-11 sm:w-12 sm:h-12 text-xs sm:text-sm';
    return 'w-8 h-8 sm:w-9 sm:h-9 text-xs';
  };

  const streetMapData = useMemo(() => {
    if (!selectedCampaign) return null;
    const pts = activeScan?.grid_points || [];
    const baseZoom = computeAutoZoom(pts, selectedCampaign.center_lat, selectedCampaign.radius_km);
    const zoom = Math.min(17, Math.max(8, baseZoom + mapZoomOffset));

    const centerX = lngToPixelX(selectedCampaign.center_lng, zoom) - mapPanOffset.x;
    const centerY = latToPixelY(selectedCampaign.center_lat, zoom) - mapPanOffset.y;
    const centerTileX = Math.floor(centerX / TILE_SIZE);
    const centerTileY = Math.floor(centerY / TILE_SIZE);
    const maxTileIndex = Math.pow(2, zoom) - 1;

    const tiles: Array<{ tx: number; ty: number; leftOffset: number; topOffset: number; url: string }> = [];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        if (ty < 0 || ty > maxTileIndex) continue;
        const wrappedX = ((tx % (maxTileIndex + 1)) + (maxTileIndex + 1)) % (maxTileIndex + 1);
        tiles.push({
          tx,
          ty,
          leftOffset: tx * TILE_SIZE - centerX,
          topOffset: ty * TILE_SIZE - centerY,
          url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedX}`,
        });
      }
    }

    return { zoom, centerX, centerY, tiles };
  }, [selectedCampaign, activeScan, mapZoomOffset, mapPanOffset]);

  const centerCoordIndex = activeScan ? Math.floor(activeScan.grid_size / 2) : -1;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="space-y-4"
    >
      {/* SIMPLE TOP BAR: PROFILE DROPDOWN + TABS + ACTIONS */}
      <motion.section variants={staggerItem} className="card p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Title + Profile Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 leading-tight">MapRank Pro</h2>
                <p className="text-xs text-slate-600">Google Maps Rank Tracker</p>
              </div>
            </div>

            {/* Clean Profile Dropdown */}
            <div className="flex items-center gap-2 flex-1 min-w-0 max-w-md">
              <Building2 className="w-4 h-4 text-slate-500 shrink-0 hidden sm:block" />
              <select
                value={selectedProfile?.profileKey || ''}
                onChange={e => handleSelectProfileByKey(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 cursor-pointer"
              >
                {profiles.length === 0 ? (
                  <option value="">No profiles found</option>
                ) : (
                  profiles.map(p => (
                    <option key={p.profileKey} value={p.profileKey}>
                      {p.business_name} ({p.campaigns.length} {p.campaigns.length === 1 ? 'keyword' : 'keywords'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Right: 2 Main Tabs + Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('geogrid')}
                className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'geogrid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Rank Map</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('analysis')}
                className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'analysis' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Audit & Plan</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => openAddKeywordsModal(selectedProfile)}
              className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Keywords</span>
            </button>

            {selectedCampaign && viewMode === 'geogrid' && (
              <button
                type="button"
                onClick={() => handleRunScan(selectedCampaign.uuid)}
                disabled={!!scanningUuid}
                className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                {scanningUuid === selectedCampaign.uuid ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Scanning...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Run Scan</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => (viewMode === 'analysis' ? fetchProfileAnalysis(selectedProfile) : fetchCampaigns(true))}
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading || loadingAnalysis ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Clean Keyword Strip (Only when viewing Rank Map and profile has keywords) */}
        {selectedProfile && viewMode === 'geogrid' && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 mr-1">Keywords:</span>
            {profileCampaigns.length === 0 ? (
              <span className="text-xs text-slate-500">
                No keywords added yet. Click <strong>+ Add Keywords</strong> to start.
              </span>
            ) : (
              profileCampaigns.map(c => {
                const active = selectedCampaign?.uuid === c.uuid;
                const isScanningThis = scanningUuid === c.uuid;
                const isConfirming = confirmDeleteUuid === c.uuid;
                return (
                  <div
                    key={c.uuid}
                    onClick={() => handleSelectCampaign(c)}
                    className={`rounded-lg border px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="text-xs font-semibold">{c.keyword}</span>
                    {c.last_avg_rank !== null && c.last_avg_rank !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-bold tabular-nums ${
                          active ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        #{c.last_avg_rank}
                      </span>
                    )}

                    <div className="flex items-center gap-1 pl-1.5 border-l border-slate-300/40" onClick={e => e.stopPropagation()}>
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteCampaign(c.uuid)}
                            className="px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUuid(null)}
                            className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRunScan(c.uuid)}
                            disabled={!!scanningUuid}
                            className={`p-1 rounded cursor-pointer disabled:opacity-50 ${
                              active ? 'text-emerald-300 hover:text-white' : 'text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title="Run Scan"
                          >
                            {isScanningThis ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCampaignModal(c)}
                            className={`p-1 rounded cursor-pointer ${
                              active ? 'text-slate-300 hover:text-indigo-300' : 'text-slate-500 hover:text-indigo-600'
                            }`}
                            title="Edit Position & Grid"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUuid(c.uuid)}
                            className={`p-1 rounded cursor-pointer ${
                              active ? 'text-slate-300 hover:text-rose-400' : 'text-slate-500 hover:text-rose-600'
                            }`}
                            title="Delete Keyword"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </motion.section>

      <AnimatePresence>
        {statusBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-medium flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button onClick={() => setStatusBanner(null)} className="text-indigo-600 hover:text-indigo-800 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}

        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-rose-600 hover:text-rose-800 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN CONTENT */}
      {viewMode === 'analysis' ? (
        loadingAnalysis ? (
          <motion.div variants={staggerItem} className="card p-14 text-center text-slate-600 text-sm space-y-2">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-600" />
            <p>Loading profile audit & improvement plan...</p>
          </motion.div>
        ) : !analysisData ? (
          <motion.div variants={staggerItem} className="card p-12 text-center space-y-3">
            <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800">
              {selectedProfile ? `Analyze ${selectedProfile.business_name}` : 'Select a Profile'}
            </p>
            {selectedProfile && (
              <button
                type="button"
                onClick={() => fetchProfileAnalysis(selectedProfile)}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Run Profile Analysis</span>
              </button>
            )}
          </motion.div>
        ) : (
          <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
            {/* Audit Header with Single vs All Profiles Priority Toggle */}
            <motion.div variants={staggerItem} className="card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setAuditSubTab('single')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                      auditSubTab === 'single' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    This Profile Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditSubTab('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                      auditSubTab === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Profiles Priority
                  </button>
                </div>
                <span className="text-sm font-bold text-slate-900 hidden md:inline">
                  {auditSubTab === 'single' ? `${selectedProfile?.business_name} — Full Report` : 'All Profiles — Where to Work First'}
                </span>
              </div>
              {auditSubTab === 'single' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleDownloadDetailHtmlReport}
                    className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Detail Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAnalysisReport}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export (.md)</span>
                  </button>
                </div>
              )}
            </motion.div>

            {auditSubTab === 'all' ? (
              <motion.div variants={staggerItem} className="space-y-4">
                {loadingAllSummary ? (
                  <div className="card p-12 text-center text-xs text-slate-600 space-y-2">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-600" />
                    <p>Comparing all tracked profiles...</p>
                  </div>
                ) : allProfilesSummary.length === 0 ? (
                  <div className="card p-12 text-center text-xs text-slate-600">
                    No tracked profiles yet. Add keywords to start comparing profiles.
                  </div>
                ) : (
                  <>
                    {/* Visual SoLV Comparison Chart Across All Profiles */}
                    <div className="card p-4 sm:p-5 space-y-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">All Profiles Visibility & Priority Graphic</h3>
                        <p className="text-xs text-slate-600">
                          Sorted by urgency — top profiles need SEO & review focus first.
                        </p>
                      </div>
                      <div className="space-y-2.5">
                        {allProfilesSummary.map(row => {
                          const solv = row.avg_solv ?? 0;
                          const barColor =
                            row.priority_label === 'Needs Urgent Work'
                              ? 'bg-rose-600'
                              : row.priority_label === 'Growth Opportunity'
                              ? 'bg-amber-400'
                              : row.priority_label === 'Strong / Maintain'
                              ? 'bg-emerald-600'
                              : 'bg-slate-300';
                          return (
                            <div key={row.profile_key} className="space-y-1">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="font-semibold text-slate-900 truncate">{row.business_name}</span>
                                <span className="font-bold text-slate-800 tabular-nums shrink-0">
                                  {row.avg_solv !== null ? `SoLV ${row.avg_solv}% · Avg #${row.avg_rank}` : 'Not scanned'}
                                </span>
                              </div>
                              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.max(4, solv)}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Priority Action Table */}
                    <div className="card p-4 sm:p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">Which Profile Needs Work First?</h3>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full data-table">
                          <thead>
                            <tr>
                              <th>Profile</th>
                              <th>Priority</th>
                              <th>Keywords</th>
                              <th>Avg Rank</th>
                              <th>SoLV</th>
                              <th>Recommended Focus</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {allProfilesSummary.map(row => (
                              <tr key={row.profile_key}>
                                <td className="font-bold text-slate-900">{row.business_name}</td>
                                <td>
                                  <span
                                    className={`px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${
                                      row.priority_label === 'Needs Urgent Work'
                                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                        : row.priority_label === 'Growth Opportunity'
                                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                        : row.priority_label === 'Strong / Maintain'
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {row.priority_label}
                                  </span>
                                </td>
                                <td className="tabular-nums">{row.scanned_keywords}/{row.tracked_keywords}</td>
                                <td className="tabular-nums font-semibold">{row.avg_rank !== null ? `#${row.avg_rank}` : '—'}</td>
                                <td className="tabular-nums font-bold text-indigo-700">{row.avg_solv !== null ? `${row.avg_solv}%` : '—'}</td>
                                <td className="text-slate-700 max-w-xs">{row.top_issue}</td>
                                <td>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSelectProfileByKey(row.profile_key);
                                      setAuditSubTab('single');
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Open Report
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            ) : (
              <>

            {/* Full Google Business Profile Details Card */}
            {selectedProfile && (
              <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Google Business Profile Details</h3>
                    <p className="text-xs text-slate-600">Synced profile identity, rating, reviews, and location metadata</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                      {(selectedProfile.averageRating ?? analysisData.audit.summary.own_rating ?? 0).toFixed(1)}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold tabular-nums">
                      {(selectedProfile.totalReviews ?? analysisData.audit.summary.own_reviews ?? 0).toLocaleString()} Total Reviews
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500 font-semibold">Profile Name</p>
                    <p className="text-slate-900 font-bold mt-0.5">{selectedProfile.business_name}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500 font-semibold">Category / Type</p>
                    <p className="text-slate-900 font-bold mt-0.5">{selectedProfile.category || 'Google Business Profile'}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2">
                    <p className="text-slate-500 font-semibold">Address</p>
                    <p className="text-slate-900 font-semibold mt-0.5">{selectedProfile.address || 'Not specified'}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500 font-semibold">Store Code / ID</p>
                    <p className="text-slate-900 font-mono font-semibold mt-0.5 truncate">
                      {selectedProfile.storeCode || selectedProfile.location_name?.split('/').pop() || '—'}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-slate-500 font-semibold">Today New Reviews</p>
                    <p className="text-emerald-700 font-bold mt-0.5 tabular-nums">
                      +{(analysisData.reviews_insights?.today_new_reviews ?? selectedProfile.todayNewReviews ?? 0)} today
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2">
                    <p className="text-slate-500 font-semibold">GBP Resource Name</p>
                    <p className="text-slate-800 font-mono mt-0.5 truncate">{selectedProfile.location_name || 'Custom Profile'}</p>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Full Google Performance Report (Overview, Engagement, Platform Split & Time Period) */}
            <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Google Performance Report {analysisData.gbp_performance.period_label ? `(${analysisData.gbp_performance.period_label})` : ''}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Overview, Engagement, Search vs Maps Platform Split, and Customer Interactions
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    {([
                      { id: '30d', label: '30 Days' },
                      { id: '90d', label: '3 Months' },
                      { id: '6m', label: '6 Months' },
                      { id: 'custom', label: 'Custom' },
                    ] as const).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPerfPeriod(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                          perfPeriod === opt.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      analysisData.gbp_performance.connected
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {analysisData.gbp_performance.connected ? 'Live Google API' : 'Not Connected'}
                  </span>
                </div>
              </div>

              {perfPeriod === 'custom' && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <label className="font-semibold text-slate-700">From:</label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={e => setCustomStartDate(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="font-semibold text-slate-700">To:</label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={e => setCustomEndDate(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchProfileAnalysis(selectedProfile, 'custom')}
                    disabled={loadingAnalysis}
                    className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Apply Custom Range
                  </button>
                </div>
              )}

              {!analysisData.gbp_performance.connected ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  {analysisData.gbp_performance.note || 'Connect Google Business OAuth on the main dashboard to load live Google Performance metrics.'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Total Profile Views</p>
                      <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                        {analysisData.gbp_performance.metrics.total_impressions.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        Maps {analysisData.gbp_performance.metrics.maps_pct ?? 0}% · Search {analysisData.gbp_performance.metrics.search_pct ?? 0}%
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Total Interactions</p>
                      <p className="text-lg font-bold text-indigo-700 mt-1 tabular-nums">
                        {analysisData.gbp_performance.metrics.total_actions.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        Action Rate: {analysisData.gbp_performance.metrics.action_rate_pct}%
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Call Clicks</p>
                      <p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">
                        {analysisData.gbp_performance.metrics.call_clicks.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Directions</p>
                      <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                        {analysisData.gbp_performance.metrics.direction_requests.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Website Clicks</p>
                      <p className="text-lg font-bold text-indigo-700 mt-1 tabular-nums">
                        {analysisData.gbp_performance.metrics.website_clicks.toLocaleString()}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-slate-600 font-semibold">Chat & Bookings</p>
                      <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
                        {((analysisData.gbp_performance.metrics.conversations ?? 0) + (analysisData.gbp_performance.metrics.bookings ?? 0)).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        Msg: {analysisData.gbp_performance.metrics.conversations ?? 0} · Bkg: {analysisData.gbp_performance.metrics.bookings ?? 0}
                      </p>
                    </div>
                  </div>

                  {/* Audience & Devices and Platforms (Google Audience Tab Equivalent) */}
                  {(() => {
                    const m = analysisData.gbp_performance.metrics;
                    const total = Math.max(m.total_impressions, 1);
                    const segs = [
                      { label: 'Google Search – mobile', count: m.mobile_search_impressions, pct: m.mobile_search_pct ?? Math.round((m.mobile_search_impressions / total) * 100), color: '#f59e0b' },
                      { label: 'Google Maps – mobile', count: m.mobile_maps_impressions, pct: m.mobile_maps_pct ?? Math.round((m.mobile_maps_impressions / total) * 100), color: '#ef4444' },
                      { label: 'Google Search – desktop', count: m.desktop_search_impressions, pct: m.desktop_search_pct ?? Math.round((m.desktop_search_impressions / total) * 100), color: '#3b82f6' },
                      { label: 'Google Maps – desktop', count: m.desktop_maps_impressions, pct: m.desktop_maps_pct ?? Math.round((m.desktop_maps_impressions / total) * 100), color: '#10b981' },
                    ];
                    const r = 46;
                    const circ = 2 * Math.PI * r;
                    let runningOffset = 0;

                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                        {/* Left: Audience Total & YoY Growth */}
                        <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-center space-y-2">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Audience</p>
                          <p className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                            {m.total_impressions.toLocaleString()}{' '}
                            <span className="text-sm font-normal text-slate-700">people viewed your Business Profile</span>
                          </p>
                          {m.yoy_growth_pct !== null && m.yoy_growth_pct !== undefined && (
                            <div className="flex items-center gap-2 pt-1 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-bold tabular-nums inline-flex items-center gap-1 ${
                                  m.yoy_growth_pct >= 0
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {m.yoy_growth_pct >= 0 ? '↗' : '↘'} {m.yoy_growth_pct >= 0 ? `+${m.yoy_growth_pct}%` : `${m.yoy_growth_pct}%`}
                              </span>
                              <span className="text-xs text-slate-600">
                                vs. {m.prev_period_label || 'previous year'}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Right: Devices and Platforms Donut */}
                        <div className="lg:col-span-7 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Devices and platforms</p>
                          <div className="flex flex-col sm:flex-row items-center gap-5">
                            <div className="relative w-28 h-28 shrink-0">
                              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 120 120">
                                <circle cx="60" cy="60" r={r} fill="transparent" stroke="#e2e8f0" strokeWidth="16" />
                                {segs.map(seg => {
                                  const dash = (seg.count / total) * circ;
                                  const off = runningOffset;
                                  runningOffset += dash;
                                  return (
                                    <circle
                                      key={seg.label}
                                      cx="60"
                                      cy="60"
                                      r={r}
                                      fill="transparent"
                                      stroke={seg.color}
                                      strokeWidth="16"
                                      strokeDasharray={`${dash} ${circ - dash}`}
                                      strokeDashoffset={-off}
                                    />
                                  );
                                })}
                              </svg>
                            </div>

                            <div className="flex-1 w-full space-y-2 text-xs">
                              {segs.map(seg => (
                                <div key={seg.label} className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                                    <span className="text-slate-700 font-medium truncate">{seg.label}</span>
                                  </div>
                                  <span className="font-bold text-slate-900 tabular-nums shrink-0">
                                    {seg.count.toLocaleString()} · {seg.pct}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Top Recommendations (Google Performance Audience Tab Equivalent) */}
                  {analysisData.top_recommendations && analysisData.top_recommendations.length > 0 && (
                    <div className="pt-2 space-y-2.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Top Recommendations</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {analysisData.top_recommendations.map((rec, idx) => (
                          <div key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs">
                            <span
                              className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${
                                rec.status === 'action'
                                  ? 'bg-rose-600'
                                  : rec.status === 'tip'
                                  ? 'bg-indigo-600'
                                  : 'bg-emerald-600'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900">{rec.title}</p>
                              <p className="text-slate-600 mt-0.5 leading-relaxed">{rec.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </motion.div>

            {/* Customer Reviews & Top Mentions (Google Reviews Tab Equivalent) */}
            {analysisData.reviews_insights && analysisData.reviews_insights.analyzed_reviews > 0 && (
              <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Customer Reviews & Top Mentions (All Time)</h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Based on {analysisData.reviews_insights.analyzed_reviews.toLocaleString()} synced Google reviews
                      {analysisData.reviews_insights.total_reviews > 0
                        ? ` (${analysisData.reviews_insights.total_reviews.toLocaleString()} total on Google)`
                        : ''}
                    </p>
                  </div>
                  {analysisData.reviews_insights.average_rating && (
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs font-bold tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                      <span>{Number(analysisData.reviews_insights.average_rating).toFixed(1)} Google Review Score</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: 5★ to 1★ Star Distribution */}
                  <div className="lg:col-span-5 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Rating Breakdown</p>
                    <div className="space-y-2">
                      {analysisData.reviews_insights.star_distribution.map(row => (
                        <div key={row.star} className="flex items-center gap-2.5 text-xs">
                          <span className="w-8 font-semibold text-slate-800 flex items-center gap-0.5 tabular-nums shrink-0">
                            {row.star} <Star className="w-3 h-3 text-amber-500 fill-current" />
                          </span>
                          <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.star >= 4 ? 'bg-amber-400' : row.star === 3 ? 'bg-slate-400' : 'bg-rose-500'
                              }`}
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="w-20 text-right font-bold text-slate-800 tabular-nums shrink-0">
                            {row.pct}% ({row.count.toLocaleString()})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right: Top Mentions (Positive / Neutral / Negative) */}
                  <div className="lg:col-span-7 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Top Mentions ({analysisData.reviews_insights.top_mentions.length})
                      </p>
                    </div>
                    {analysisData.reviews_insights.top_mentions.length === 0 ? (
                      <p className="text-xs text-slate-600 py-4">Not enough review comments to extract top mentions yet.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {analysisData.reviews_insights.top_mentions.map(m => (
                          <div key={m.topic} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 text-xs">
                            <div className="sm:col-span-4 min-w-0">
                              <p className="font-semibold text-slate-900 truncate capitalize">{m.topic}</p>
                              <p className="text-[11px] text-slate-600 tabular-nums">{m.mentions} mentions</p>
                            </div>
                            <div className="sm:col-span-8 space-y-1">
                              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden flex">
                                <div className="h-full bg-emerald-600" style={{ width: `${m.positive_pct}%` }} />
                                <div className="h-full bg-slate-300" style={{ width: `${m.neutral_pct}%` }} />
                                <div className="h-full bg-rose-500" style={{ width: `${m.negative_pct}%` }} />
                              </div>
                              <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                                <span className="text-emerald-700">{m.positive_pct}% positive</span>
                                <span className="text-rose-700">{m.negative_pct}% negative</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* 4 Health Cards */}
            <motion.div variants={staggerContainer} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <motion.div variants={staggerItem} className="card p-4">
                <span className="text-xs font-semibold text-slate-600">SEO Health Score</span>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {analysisData.audit.summary.health_score}<span className="text-sm font-medium text-slate-500">/100</span>
                </p>
                <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${analysisData.audit.summary.health_score}%` }} />
                </div>
              </motion.div>

              <motion.div variants={staggerItem} className="card p-4">
                <span className="text-xs font-semibold text-slate-600">Avg SoLV Visibility</span>
                <p className="text-2xl font-bold text-indigo-600 mt-1 tabular-nums">
                  {analysisData.audit.summary.solv_score !== null ? `${analysisData.audit.summary.solv_score}%` : '—'}
                </p>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  {analysisData.audit.summary.scanned_keywords} of {analysisData.audit.summary.total_keywords} scanned
                </p>
              </motion.div>

              <motion.div variants={staggerItem} className="card p-4">
                <span className="text-xs font-semibold text-slate-600">Competitor Review Gap</span>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {analysisData.audit.competitor_benchmark.review_gap !== null
                    ? analysisData.audit.competitor_benchmark.review_gap === 0
                      ? 'Leading'
                      : `+${analysisData.audit.competitor_benchmark.review_gap.toLocaleString()}`
                    : '—'}
                </p>
                <p className="text-xs text-slate-600 mt-1 truncate">
                  {analysisData.audit.competitor_benchmark.top_leader
                    ? `vs ${analysisData.audit.competitor_benchmark.top_leader.title}`
                    : 'Run a scan to benchmark'}
                </p>
              </motion.div>

              <motion.div variants={staggerItem} className="card p-4">
                <span className="text-xs font-semibold text-slate-600">
                  {analysisData.gbp_performance.connected ? '30-Day GBP Impressions' : 'Avg Local 3-Pack %'}
                </span>
                <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {analysisData.gbp_performance.connected
                    ? analysisData.gbp_performance.metrics.total_impressions.toLocaleString()
                    : analysisData.audit.summary.top3_pct !== null
                    ? `${analysisData.audit.summary.top3_pct}%`
                    : '—'}
                </p>
                <p className="text-xs text-slate-600 mt-1 truncate tabular-nums">
                  {analysisData.gbp_performance.connected
                    ? `${analysisData.gbp_performance.metrics.call_clicks} calls · ${analysisData.gbp_performance.metrics.direction_requests} directions`
                    : analysisData.audit.summary.avg_rank !== null
                    ? `Avg Grid Rank #${analysisData.audit.summary.avg_rank}`
                    : 'Run a scan to measure'}
                </p>
              </motion.div>
            </motion.div>

            {/* Keyword Visibility & Weak Zones */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              <motion.div variants={staggerItem} className="xl:col-span-7 card p-4 sm:p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Keyword Impressions & Visibility</h3>
                  <p className="text-xs text-slate-600">Keywords driving impressions and where rankings need work.</p>
                </div>

                {analysisData.gbp_performance.keywords.length > 0 && (
                  <div className="space-y-3">
                    {/* Visual Mini Bar Chart for Top 8 Keywords */}
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-xs font-semibold text-slate-700">Top Search Keywords Visual</p>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 items-end h-24 pt-2">
                        {analysisData.gbp_performance.keywords.slice(0, 8).map(kw => {
                          const maxImp = analysisData.gbp_performance.keywords[0]?.impressions || 1;
                          const hPct = Math.max(12, Math.round((kw.impressions / maxImp) * 100));
                          return (
                            <div key={kw.keyword} className="flex flex-col items-center h-full justify-end gap-1" title={`${kw.keyword}: ${kw.impressions.toLocaleString()}`}>
                              <span className="text-[10px] font-bold text-indigo-700 tabular-nums">{kw.impressions >= 1000 ? `${(kw.impressions / 1000).toFixed(1)}k` : kw.impressions}</span>
                              <div className="w-full max-w-[26px] rounded-t bg-indigo-600" style={{ height: `${hPct}%` }} />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700">
                        Top Google Search Keywords ({analysisData.gbp_performance.keywords.length} shown)
                      </p>
                    </div>
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {analysisData.gbp_performance.keywords.map((kw, idx) => {
                        const maxImp = analysisData.gbp_performance.keywords[0]?.impressions || 1;
                        const pct = Math.max(6, Math.round((kw.impressions / maxImp) * 100));
                        return (
                          <div key={kw.keyword} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                {idx + 1}. {kw.keyword}
                              </span>
                              <span className="font-bold text-indigo-700 tabular-nums shrink-0">
                                {kw.impressions.toLocaleString()}{kw.is_threshold ? '+' : ''} imp
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>

              <motion.div variants={staggerItem} className="xl:col-span-5 card p-4 sm:p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Zone Check by Direction</h3>
                  <p className="text-xs text-slate-600">Average rank across Center, North, South, East, and West.</p>
                </div>

                <div className="space-y-2.5">
                  {analysisData.audit.zone_analysis.map(z => {
                    const scoreWidth = z.avg_rank !== null ? Math.max(8, Math.round(((22 - Math.min(21, z.avg_rank)) / 21) * 100)) : 0;
                    const barColor =
                      z.avg_rank === null
                        ? 'bg-slate-300'
                        : z.avg_rank <= 3
                        ? 'bg-emerald-600'
                        : z.avg_rank <= 10
                        ? 'bg-amber-400'
                        : 'bg-rose-600';
                    return (
                      <div key={z.direction} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{z.direction}</span>
                          <span className="tabular-nums font-bold text-slate-900">
                            {z.avg_rank !== null ? `Avg #${z.avg_rank}` : 'No data'}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${scoreWidth}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {analysisData.audit.competitor_benchmark.top_leader && (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">Top Area Competitor</p>
                    <p className="text-sm font-bold text-slate-900">
                      {analysisData.audit.competitor_benchmark.top_leader.title}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-700 tabular-nums">
                      <span>
                        Competitor Reviews: <strong>{analysisData.audit.competitor_benchmark.top_leader.reviews?.toLocaleString() ?? 'N/A'}</strong>
                      </span>
                      <span>
                        Your Reviews: <strong>{analysisData.audit.summary.own_reviews?.toLocaleString() ?? 'N/A'}</strong>
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>

            {/* AI Profile Strategist (Prompt + What To Work On) */}
            <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">AI Profile Strategist — What to Work On</h3>
                    <p className="text-xs text-slate-600">
                      Builds a data-grounded AI prompt from this full report and extracts exact priority actions.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setAiLang('hinglish')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        aiLang === 'hinglish' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Hinglish
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiLang('english')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        aiLang === 'english' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      English
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateAiPlan}
                    disabled={loadingAiPlan}
                    className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {loadingAiPlan ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Analyzing with AI...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{aiPlan ? 'Regenerate AI Plan' : 'Generate AI Work Plan'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {!aiPlan ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span>
                    Click <strong>Generate AI Work Plan</strong> to analyze your Views, Calls, Search Keywords, Top Mentions sentiment, and Geo-Grid ranks with Gemini AI.
                  </span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Executive Verdict */}
                  <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-800">AI Executive Summary</span>
                      {aiModelUsed && (
                        <span className="text-[11px] font-semibold text-indigo-700">Model: {aiModelUsed}</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-900 leading-relaxed font-medium">
                      {aiPlan.executive_summary}
                    </p>
                  </div>

                  {/* Focus Areas */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiPlan.focus_areas.map((fa, idx) => (
                      <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                              fa.priority === 'P1'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : fa.priority === 'P2'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                            }`}
                          >
                            {fa.priority}
                          </span>
                          <span className="text-xs font-semibold text-slate-700 tabular-nums">{fa.current_metric}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900">{fa.area}</p>
                        <p className="text-xs text-slate-600">{fa.why_it_matters}</p>
                        <ul className="space-y-1 pt-1 border-t border-slate-100 text-xs text-slate-800 list-disc pl-4">
                          {fa.action_steps.map((st, sIdx) => (
                            <li key={sIdx}>{st}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {/* 7-Day Quick Wins */}
                  {aiPlan.quick_wins_this_week && aiPlan.quick_wins_this_week.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">7-Day Quick Wins</p>
                      <ul className="space-y-1 text-xs text-emerald-950 list-disc pl-4 font-medium">
                        {aiPlan.quick_wins_this_week.map((qw, qIdx) => (
                          <li key={qIdx}>{qw}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* View / Copy AI Prompt */}
                  {aiPromptText && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowAiPrompt(v => !v)}
                        className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                      >
                        {showAiPrompt ? 'Hide AI Prompt' : 'View / Copy Generated AI Prompt'}
                      </button>
                      {showAiPrompt && (
                        <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] overflow-x-auto whitespace-pre-wrap leading-relaxed">
                          {aiPromptText}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </motion.div>

            {/* Actionable Improvement Plan */}
            <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Actionable Improvement Plan</h3>
                  <p className="text-xs text-slate-600">Clear steps to improve rankings, reviews, and local visibility.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {analysisData.audit.improvement_plan.map((item, idx) => (
                  <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                          item.priority === 'P1'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : item.priority === 'P2'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                        }`}
                      >
                        {item.priority}
                      </span>
                      <span className="text-xs font-semibold text-emerald-700">{item.impact}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* LAST SECTION: Tracked Keywords Performance & Location Optimization Toolkit */}
            <motion.div variants={staggerItem} className="card p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tracked Keywords Performance & Location Actions</h3>
                  <p className="text-xs text-slate-600">
                    Click <strong>Work on Keyword</strong> on any keyword to get ready-to-use GBP Posts, Review Prompts & local ranking actions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAddKeywordsModal(selectedProfile)}
                  className="h-8 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Keyword</span>
                </button>
              </div>

              {analysisData.audit.keyword_performance.length === 0 ? (
                <p className="text-xs text-slate-600 py-4 text-center">No tracked keywords for this profile yet.</p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full data-table">
                    <thead>
                      <tr>
                        <th>Keyword</th>
                        <th>Grid</th>
                        <th>Avg Rank</th>
                        <th>Top 3 %</th>
                        <th>SoLV</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysisData.audit.keyword_performance.map(row => {
                        const isExpanded = selectedBoostKeywordUuid === row.uuid;
                        return (
                          <tr key={row.uuid} className={isExpanded ? 'bg-indigo-50/50' : ''}>
                            <td className="font-bold text-slate-900">{row.keyword}</td>
                            <td className="tabular-nums text-slate-700">{row.grid_size}×{row.grid_size} ({row.radius_km}km)</td>
                            <td className="tabular-nums font-semibold">{row.avg_rank !== null ? `#${row.avg_rank}` : '—'}</td>
                            <td className="tabular-nums font-medium">{row.top3_pct !== null ? `${row.top3_pct}%` : '—'}</td>
                            <td className="tabular-nums font-bold text-indigo-700">
                              {row.solv_score !== null ? `${row.solv_score}%` : '—'}
                            </td>
                            <td>
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${
                                  row.status === 'dominant'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : row.status === 'growth'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : row.status === 'critical'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                            <td>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedBoostKeywordUuid(isExpanded ? null : row.uuid)}
                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                    isExpanded
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                                  }`}
                                >
                                  {isExpanded ? 'Hide Plan' : 'Work on Keyword'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const camp = profileCampaigns.find(c => c.uuid === row.uuid);
                                    if (camp) handleSelectCampaign(camp);
                                    setViewMode('geogrid');
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                                >
                                  View Map
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRunScan(row.uuid)}
                                  disabled={!!scanningUuid}
                                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {scanningUuid === row.uuid ? 'Scanning...' : 'Scan'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Human-Controlled Keyword + Location Execution Center */}
              {selectedBoostKeywordUuid && (() => {
                const kwRow = analysisData.audit.keyword_performance.find(k => k.uuid === selectedBoostKeywordUuid);
                if (!kwRow) return null;
                const bizName = selectedProfile?.business_name || 'Our Business';
                const locName = selectedProfile?.location_name || '';
                const addr = selectedProfile?.address || 'Sikar, Rajasthan';
                const weakDirs = analysisData.audit.zone_analysis
                  .filter(z => z.direction !== 'Center' && z.avg_rank !== null && z.avg_rank > 3)
                  .sort((a, b) => (b.avg_rank ?? 0) - (a.avg_rank ?? 0))
                  .slice(0, 2)
                  .map(z => `${z.direction} (Avg #${z.avg_rank})`);

                const defaultPost = `Looking for ${kwRow.keyword}? Visit ${bizName} at ${addr}. Experience proven results, expert guidance, and dedicated support. Call or get directions on Google Maps today!`;
                const reviewPrompt = `If you had a great experience at ${bizName}, please mention "${kwRow.keyword}" and our location (${addr.split(',')[0]}) in your Google review${officialReviewUrl ? `:\n${officialReviewUrl}` : '!'}`;

                const copyBlock = (key: string, txt: string) => {
                  navigator.clipboard?.writeText(txt);
                  setCopiedToolkitKey(key);
                  setTimeout(() => setCopiedToolkitKey(null), 1800);
                };

                const handleGenerateAiPostDraft = async () => {
                  setGeneratingPost(true);
                  setToolkitNotice(null);
                  try {
                    const topic = `${kwRow.keyword} at ${bizName}${weakDirs.length > 0 ? ` serving ${weakDirs.join(' & ')}` : ''}`;
                    const res = await fetch('/api/gbp/posts/ai-post', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                      body: JSON.stringify({
                        businessName: bizName,
                        topicType: 'STANDARD',
                        promptTopic: topic,
                        existingText: postDraftText || defaultPost,
                      }),
                    });
                    const data = await res.json();
                    if (data.success && data.postText) {
                      setPostDraftText(data.postText);
                    } else {
                      setPostDraftText(defaultPost);
                    }
                  } catch {
                    setPostDraftText(defaultPost);
                  } finally {
                    setGeneratingPost(false);
                  }
                };

                const handlePublishPostToGoogle = async () => {
                  const textToPublish = (postDraftText || defaultPost).trim();
                  if (!locName || !textToPublish) return;
                  setPublishingPost(true);
                  setToolkitNotice(null);
                  try {
                    const res = await fetch('/api/gbp/posts', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                      body: JSON.stringify({
                        locationName: locName,
                        summary: textToPublish,
                        topicType: 'STANDARD',
                      }),
                    });
                    const data = await res.json();
                    if (res.ok && !data.error) {
                      setToolkitNotice(`Post published directly to Google Business Profile for "${kwRow.keyword}"!`);
                    } else {
                      setToolkitNotice(`Post publish failed: ${data.error || 'Check GBP OAuth connection.'}`);
                    }
                  } catch {
                    setToolkitNotice('Network error while publishing post to Google.');
                  } finally {
                    setPublishingPost(false);
                  }
                };

                const handleLoadReplyDrafts = async () => {
                  if (!locName) return;
                  setLoadingDrafts(true);
                  setToolkitNotice(null);
                  try {
                    const res = await fetch('/api/map-rank/keyword-reply-drafts', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                      body: JSON.stringify({
                        location_name: locName,
                        business_name: bizName,
                        keyword: kwRow.keyword,
                        include_keyword: replyIncludeKeyword,
                        limit: replyLimit,
                      }),
                    });
                    const data = await res.json();
                    if (data.success) {
                      setReplyDrafts(
                        (data.drafts || []).map((d: any) => ({ ...d, approved: true, published: false }))
                      );
                      if ((data.drafts || []).length === 0) {
                        setToolkitNotice('No unreplied reviews found for this profile!');
                      }
                    } else {
                      setToolkitNotice(data.error || 'Could not load unreplied review drafts.');
                    }
                  } catch {
                    setToolkitNotice('Failed to load reply drafts.');
                  } finally {
                    setLoadingDrafts(false);
                  }
                };

                const handlePublishApprovedReplies = async () => {
                  const toSend = replyDrafts.filter(d => d.approved && !d.published && d.draftReply.trim() !== '');
                  if (!locName || toSend.length === 0) return;
                  setPublishingReplies(true);
                  setToolkitNotice(null);
                  let sentCount = 0;
                  for (const item of toSend) {
                    try {
                      const res = await fetch('/api/gbp/reviews/reply', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                        body: JSON.stringify({
                          locationName: locName,
                          reviewName: item.reviewName,
                          reviewId: item.reviewId,
                          comment: item.draftReply.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (res.ok && !data.error) {
                        sentCount++;
                        setReplyDrafts(prev =>
                          prev.map(r => (r.reviewId === item.reviewId ? { ...r, published: true } : r))
                        );
                      }
                    } catch {
                      // Continue remaining approved replies
                    }
                  }
                  setPublishingReplies(false);
                  setToolkitNotice(`Published ${sentCount} of ${toSend.length} approved replies to Google!`);
                };

                const handleAddKeywordService = async () => {
                  if (!locName) return;
                  setAddingService(true);
                  setToolkitNotice(null);
                  try {
                    const res = await fetch('/api/gbp/services', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                      body: JSON.stringify({
                        locationName: locName,
                        name: kwRow.keyword,
                        category: selectedProfile?.category || 'General',
                        description: `${kwRow.keyword} at ${bizName}, ${addr}`,
                      }),
                    });
                    const data = await res.json();
                    if (res.ok && !data.error) {
                      setToolkitNotice(`"${kwRow.keyword}" added to Google Business Profile Services!`);
                    } else {
                      setToolkitNotice(`Service update issue: ${data.error || 'Could not add service.'}`);
                    }
                  } catch {
                    setToolkitNotice('Failed to add GBP service.');
                  } finally {
                    setAddingService(false);
                  }
                };

                const handleLoadDescription = async () => {
                  if (!locName) return;
                  setLoadingDesc(true);
                  setToolkitNotice(null);
                  try {
                    const res = await fetch(`/api/map-rank/gbp-description?location_name=${encodeURIComponent(locName)}`);
                    const data = await res.json();
                    if (data.success) {
                      setGbpDescText(data.description || '');
                    } else {
                      setToolkitNotice(data.error || 'Could not load description.');
                    }
                  } catch {
                    setToolkitNotice('Failed to load GBP description.');
                  } finally {
                    setLoadingDesc(false);
                  }
                };

                const handleSaveDescription = async () => {
                  if (!locName || !gbpDescText.trim()) return;
                  setSavingDesc(true);
                  setToolkitNotice(null);
                  try {
                    const res = await fetch('/api/map-rank/gbp-description', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                      body: JSON.stringify({ location_name: locName, description: gbpDescText.trim() }),
                    });
                    const data = await res.json();
                    if (data.success) {
                      setToolkitNotice('Business Description updated on Google Business Profile!');
                    } else {
                      setToolkitNotice(data.error || 'Could not save description.');
                    }
                  } catch {
                    setToolkitNotice('Failed to save GBP description.');
                  } finally {
                    setSavingDesc(false);
                  }
                };

                const handleFetchReviewLink = async () => {
                  if (!locName) return;
                  try {
                    const res = await fetch(`/api/gbp/review-link?locationName=${encodeURIComponent(locName)}`);
                    const data = await res.json();
                    if (data.reviewUrl || data.writeReviewUrl || data.reviewLink) {
                      setOfficialReviewUrl(data.writeReviewUrl || data.reviewUrl || data.reviewLink);
                    }
                  } catch {
                    // Ignore
                  }
                };

                const approvedCount = replyDrafts.filter(d => d.approved && !d.published).length;

                return (
                  <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-sm font-bold text-indigo-950">
                          Human-Controlled Keyword Execution: "{kwRow.keyword}"
                        </p>
                        <p className="text-slate-700 mt-0.5">
                          Avg Rank: <strong>{kwRow.avg_rank ? `#${kwRow.avg_rank}` : 'Unscanned'}</strong> · SoLV: <strong>{kwRow.solv_score ?? 0}%</strong>
                          {weakDirs.length > 0 ? ` · Weak Zones: ${weakDirs.join(', ')}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedBoostKeywordUuid(null)}
                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 4 Execution Tabs */}
                    <div className="inline-flex rounded-lg bg-white p-0.5 border border-indigo-200 flex-wrap gap-0.5">
                      {([
                        { id: 'post', label: '1. Publish Post' },
                        { id: 'replies', label: '2. Review Replies (Control)' },
                        { id: 'services', label: '3. Services & Description' },
                        { id: 'link', label: '4. Review Link' },
                      ] as const).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setToolkitTab(tab.id);
                            setToolkitNotice(null);
                            if (tab.id === 'services' && gbpDescText === '') handleLoadDescription();
                            if (tab.id === 'link' && !officialReviewUrl) handleFetchReviewLink();
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            toolkitTab === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {toolkitNotice && (
                      <div className="p-2.5 rounded-lg bg-white border border-indigo-300 text-indigo-950 font-semibold">
                        {toolkitNotice}
                      </div>
                    )}

                    {/* TAB 1: PUBLISH KEYWORD POST */}
                    {toolkitTab === 'post' && (
                      <div className="p-3.5 rounded-lg bg-white border border-indigo-200/80 space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-bold text-slate-900">Edit & Publish Google Post for "{kwRow.keyword}"</span>
                          <button
                            type="button"
                            onClick={handleGenerateAiPostDraft}
                            disabled={generatingPost}
                            className="h-8 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{generatingPost ? 'Writing...' : 'Generate AI Post'}</span>
                          </button>
                        </div>
                        <textarea
                          rows={4}
                          value={postDraftText || defaultPost}
                          onChange={e => setPostDraftText(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 text-xs leading-relaxed"
                        />
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => copyBlock('post', postDraftText || defaultPost)}
                            className="h-8 px-3 rounded-lg border border-slate-200 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedToolkitKey === 'post' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedToolkitKey === 'post' ? 'Copied' : 'Copy Text'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handlePublishPostToGoogle}
                            disabled={publishingPost || !locName}
                            className="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {publishingPost ? 'Publishing...' : 'Publish Post to Google'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: HUMAN-CONTROLLED REVIEW REPLIES */}
                    {toolkitTab === 'replies' && (
                      <div className="p-3.5 rounded-lg bg-white border border-indigo-200/80 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
                          <div className="flex items-center gap-4 flex-wrap">
                            <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={replyIncludeKeyword}
                                onChange={e => setReplyIncludeKeyword(e.target.checked)}
                                className="rounded border-slate-300 text-indigo-600"
                              />
                              <span>Include keyword "{kwRow.keyword}" in replies</span>
                            </label>

                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-700">How many reviews:</span>
                              <select
                                value={replyLimit}
                                onChange={e => setReplyLimit(Number(e.target.value))}
                                className="h-8 px-2 rounded-lg border border-slate-300 bg-slate-50 font-semibold text-slate-900"
                              >
                                <option value={3}>3 reviews</option>
                                <option value={5}>5 reviews</option>
                                <option value={10}>10 reviews</option>
                                <option value={15}>15 reviews</option>
                              </select>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={handleLoadReplyDrafts}
                            disabled={loadingDrafts || !locName}
                            className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{loadingDrafts ? 'Drafting...' : 'Load & Draft AI Replies'}</span>
                          </button>
                        </div>

                        {replyDrafts.length === 0 ? (
                          <p className="text-slate-600 py-2">
                            Click <strong>Load & Draft AI Replies</strong> to preview unreplied reviews and edit each reply before publishing. Nothing is posted until you approve.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                              {replyDrafts.map(item => (
                                <div key={item.reviewId} className={`p-3 rounded-lg border space-y-2 ${item.published ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="flex items-center gap-2 font-bold text-slate-900 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={item.approved}
                                        disabled={item.published}
                                        onChange={e =>
                                          setReplyDrafts(prev =>
                                            prev.map(r => (r.reviewId === item.reviewId ? { ...r, approved: e.target.checked } : r))
                                          )
                                        }
                                        className="rounded border-slate-300 text-indigo-600"
                                      />
                                      <span>{item.reviewer}</span>
                                      <span className="text-amber-600 font-semibold">({item.starRating})</span>
                                    </label>
                                    {item.published && (
                                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                        Published
                                      </span>
                                    )}
                                  </div>
                                  {item.comment && (
                                    <p className="text-slate-700 italic bg-white p-2 rounded border border-slate-200">
                                      "{item.comment}"
                                    </p>
                                  )}
                                  <textarea
                                    rows={2}
                                    disabled={item.published}
                                    value={item.draftReply}
                                    onChange={e =>
                                      setReplyDrafts(prev =>
                                        prev.map(r => (r.reviewId === item.reviewId ? { ...r, draftReply: e.target.value } : r))
                                      )
                                    }
                                    className="w-full p-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                                  />
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center justify-end pt-1">
                              <button
                                type="button"
                                onClick={handlePublishApprovedReplies}
                                disabled={publishingReplies || approvedCount === 0}
                                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                              >
                                {publishingReplies ? 'Publishing...' : `Publish Approved Replies (${approvedCount})`}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 3: GBP SERVICES & DESCRIPTION */}
                    {toolkitTab === 'services' && (
                      <div className="p-3.5 rounded-lg bg-white border border-indigo-200/80 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap pb-2.5 border-b border-slate-100">
                          <div>
                            <p className="font-bold text-slate-900">Add "{kwRow.keyword}" as a GBP Service</p>
                            <p className="text-slate-600">Directly registers this keyword in Google Business Profile Services.</p>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddKeywordService}
                            disabled={addingService || !locName}
                            className="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {addingService ? 'Adding...' : 'Add to GBP Services'}
                          </button>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-slate-900">GBP Business Description (Max 750 chars)</p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setGbpDescText(prev => (prev ? `${prev} ${kwRow.keyword}` : `${bizName} offers ${kwRow.keyword} in ${addr}.`).slice(0, 750))}
                                className="text-indigo-600 font-semibold cursor-pointer"
                              >
                                + Insert Keyword
                              </button>
                              <button
                                type="button"
                                onClick={handleLoadDescription}
                                disabled={loadingDesc}
                                className="text-slate-600 font-semibold cursor-pointer"
                              >
                                {loadingDesc ? 'Loading...' : 'Reload'}
                              </button>
                            </div>
                          </div>
                          <textarea
                            rows={3}
                            maxLength={750}
                            value={gbpDescText}
                            onChange={e => setGbpDescText(e.target.value)}
                            placeholder="Load or write your Google Business Profile description..."
                            className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 text-xs"
                          />
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500 tabular-nums">{gbpDescText.length}/750 characters</span>
                            <button
                              type="button"
                              onClick={handleSaveDescription}
                              disabled={savingDesc || !gbpDescText.trim() || !locName}
                              className="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {savingDesc ? 'Saving...' : 'Save Description to Google'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 4: OFFICIAL REVIEW LINK + PROMPT */}
                    {toolkitTab === 'link' && (
                      <div className="p-3.5 rounded-lg bg-white border border-indigo-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">Official Google Review Link + Keyword Prompt</span>
                          <button
                            type="button"
                            onClick={() => copyBlock('rev', reviewPrompt)}
                            className="text-indigo-600 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedToolkitKey === 'rev' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedToolkitKey === 'rev' ? 'Copied' : 'Copy Message'}</span>
                          </button>
                        </div>
                        <p className="text-slate-700 leading-relaxed whitespace-pre-line">{reviewPrompt}</p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </motion.div>
              </>
            )}
          </motion.div>
        )
      ) : loading && campaigns.length === 0 ? (
        <motion.div variants={staggerItem} className="card p-14 text-center text-slate-600 text-sm space-y-2">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-600" />
          <p>Loading rank reports...</p>
        </motion.div>
      ) : !selectedCampaign ? (
        <motion.div variants={staggerItem} className="card p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {selectedProfile ? `No keywords for ${selectedProfile.business_name}` : 'Select a Profile'}
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
              Add one or more target keywords to generate a Geo-Grid rank report for this profile.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddKeywordsModal(selectedProfile)}
            className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Keywords</span>
          </button>
        </motion.div>
      ) : (
        <motion.div
          key={selectedCampaign.uuid}
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-4"
        >
          {/* 4 Simple KPI Cards */}
          <motion.div variants={staggerContainer} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <motion.div variants={staggerItem} className="card p-4">
              <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
                <span>Average Rank</span>
                <TrendingUp className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {activeScan?.avg_rank !== null && activeScan?.avg_rank !== undefined ? `#${activeScan.avg_rank}` : '—'}
              </p>
              <p className="text-xs text-slate-600 mt-1">Across {selectedCampaign.grid_size * selectedCampaign.grid_size} pins</p>
            </motion.div>

            <motion.div variants={staggerItem} className="card p-4">
              <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
                <span>Top 3 Pack %</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {activeScan?.top3_pct !== null && activeScan?.top3_pct !== undefined ? `${activeScan.top3_pct}%` : '—'}
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.min(100, activeScan?.top3_pct || 0)}%` }} />
              </div>
            </motion.div>

            <motion.div variants={staggerItem} className="card p-4">
              <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
                <span>Share of Voice</span>
                <Target className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-bold text-indigo-700 mt-1 tabular-nums">
                {activeScan?.solv_score !== null && activeScan?.solv_score !== undefined ? `${activeScan.solv_score}%` : '—'}
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
                <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${Math.min(100, activeScan?.solv_score || 0)}%` }} />
              </div>
            </motion.div>

            <motion.div variants={staggerItem} className="card p-4">
              <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
                <span>Grid Coverage</span>
                <Grid className="w-4 h-4 text-slate-500" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {selectedCampaign.grid_size}×{selectedCampaign.grid_size}
              </p>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                {selectedCampaign.radius_km} km radius
              </p>
            </motion.div>
          </motion.div>

          {/* Main Split: Geo-Grid Map (7/12) + Competitor Inspector (5/12) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* LEFT: Geo-Grid Map */}
            <motion.div variants={staggerItem} className="xl:col-span-7 card p-4 sm:p-5 flex flex-col justify-between space-y-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Geo-Grid Map</h3>
                  <p className="text-xs text-slate-600">Click any pin to see competitors at that location.</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedCampaign.scans && selectedCampaign.scans.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <select
                        value={activeScan?.uuid || ''}
                        onChange={e => loadScanDetails(e.target.value)}
                        className="h-8 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 font-medium text-slate-800 outline-none max-w-[180px]"
                      >
                        {selectedCampaign.scans.map(s => (
                          <option key={s.uuid} value={s.uuid}>
                            {s.completed_at
                              ? new Date(s.completed_at).toLocaleDateString()
                              : new Date(s.created_at || Date.now()).toLocaleDateString()}{' '}
                            ({s.status})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setMapMode('street')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        mapMode === 'street' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      <span>Street Map</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapMode('matrix')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        mapMode === 'matrix' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Matrix</span>
                    </button>
                  </div>

                  {activeScan && streetMapData && (
                    <button
                      type="button"
                      onClick={handleDownloadMapImage}
                      disabled={downloadingMapPng}
                      className="h-8 px-3 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      title="Download Keyword Map Rank Photo (.png)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingMapPng ? 'Saving...' : 'Download Map (.png)'}</span>
                    </button>
                  )}

                  {activeScan && (
                    <button
                      type="button"
                      onClick={handleDownloadGeoGridReport}
                      className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      title="Download Geo-Grid Detail Report (HTML / Printable PDF)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Report</span>
                    </button>
                  )}
                </div>
              </div>

              {loadingScan ? (
                <div className="h-[450px] flex items-center justify-center text-slate-600 text-xs gap-2 bg-slate-50 rounded-xl border border-slate-200">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>Loading scan...</span>
                </div>
              ) : activeScan && (activeScan.status === 'pending' || activeScan.status === 'running') ? (
                <div className="h-[450px] bg-indigo-50/60 border border-indigo-200 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                  <RefreshCw className="w-7 h-7 text-indigo-600 animate-spin" />
                  <div>
                    <p className="text-sm font-bold text-indigo-950">
                      {activeScan.status === 'pending' ? 'Queued for Local PC Worker' : 'Scanning Google Maps Grid...'}
                    </p>
                    <p className="text-xs text-indigo-800 mt-1 max-w-sm">
                      Checking {activeScan.total_points} GPS coordinates for "{selectedCampaign.keyword}".
                    </p>
                  </div>
                </div>
              ) : activeScan && activeScan.status === 'failed' && (!activeScan.grid_points || activeScan.grid_points.length === 0) ? (
                <div className="h-[450px] bg-rose-50/60 border border-rose-200 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <AlertCircle className="w-7 h-7 text-rose-600" />
                  <div>
                    <p className="text-sm font-bold text-rose-900">Last Scan Failed</p>
                    <p className="text-xs text-rose-800 mt-1 max-w-md line-clamp-3">
                      {activeScan.error_message || 'Scanner process encountered an error.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRunScan(selectedCampaign.uuid)}
                    disabled={!!scanningUuid}
                    className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Retry Scan</span>
                  </button>
                </div>
              ) : !activeScan || !activeScan.grid_points || activeScan.grid_points.length === 0 ? (
                <div className="h-[450px] bg-slate-50 border border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <MapPin className="w-7 h-7 text-slate-500" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">Ready to Scan</p>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm">
                      Run a live scan to measure "{selectedCampaign.business_name}" across {selectedCampaign.grid_size * selectedCampaign.grid_size} GPS points.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRunScan(selectedCampaign.uuid)}
                    disabled={!!scanningUuid}
                    className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{scanningUuid === selectedCampaign.uuid ? 'Scanning...' : 'Run Live Scan'}</span>
                  </button>
                </div>
              ) : mapMode === 'street' && streetMapData ? (
                <div
                  className={`relative h-[450px] w-full rounded-xl border border-slate-200 overflow-hidden bg-slate-100 select-none ${
                    isPanningMap ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                  onPointerDown={e => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    setIsPanningMap(true);
                    setPanDragStart({
                      x: e.clientX,
                      y: e.clientY,
                      origX: mapPanOffset.x,
                      origY: mapPanOffset.y,
                    });
                  }}
                  onPointerMove={e => {
                    if (!isPanningMap || !panDragStart) return;
                    setMapPanOffset({
                      x: panDragStart.origX + (e.clientX - panDragStart.x),
                      y: panDragStart.origY + (e.clientY - panDragStart.y),
                    });
                  }}
                  onPointerUp={() => {
                    setIsPanningMap(false);
                    setPanDragStart(null);
                  }}
                  onPointerLeave={() => {
                    setIsPanningMap(false);
                    setPanDragStart(null);
                  }}
                >
                  <div className="absolute inset-0 pointer-events-none">
                    {streetMapData.tiles.map(t => (
                      <img
                        key={`${t.tx}-${t.ty}-${streetMapData.zoom}`}
                        src={t.url}
                        alt=""
                        draggable={false}
                        className="absolute max-w-none"
                        style={{
                          width: `${TILE_SIZE}px`,
                          height: `${TILE_SIZE}px`,
                          left: `calc(50% + ${t.leftOffset}px)`,
                          top: `calc(50% + ${t.topOffset}px)`,
                        }}
                      />
                    ))}
                  </div>

                  <div className="absolute inset-0 bg-slate-900/5 pointer-events-none" />

                  <div className="absolute top-3 right-3 z-30 flex flex-col bg-white/95 backdrop-blur-xs rounded-lg border border-slate-200 shadow-sm overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setMapZoomOffset(z => Math.min(3, z + 1))}
                      className="p-1.5 hover:bg-slate-100 text-slate-800 border-b border-slate-100 cursor-pointer"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapZoomOffset(z => Math.max(-3, z - 1))}
                      className="p-1.5 hover:bg-slate-100 text-slate-800 border-b border-slate-100 cursor-pointer"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMapZoomOffset(0);
                        setMapPanOffset({ x: 0, y: 0 });
                      }}
                      className="p-1.5 hover:bg-slate-100 text-slate-800 border-b border-slate-100 cursor-pointer"
                      title="Reset View (Zoom & Center)"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCampaignModal(selectedCampaign)}
                      className="p-1.5 hover:bg-indigo-50 text-indigo-700 cursor-pointer"
                      title="Edit Keyword Position & Grid"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="absolute top-3 left-3 z-30 bg-white/95 backdrop-blur-xs px-2.5 py-1 rounded-lg border border-slate-200 shadow-sm flex items-center gap-2 text-xs">
                    <Navigation className="w-3.5 h-3.5 text-indigo-600" />
                    <span className="font-semibold text-slate-900">{selectedCampaign.grid_size}×{selectedCampaign.grid_size}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-700 font-medium tabular-nums">{selectedCampaign.radius_km} km</span>
                  </div>

                  {activeScan.grid_points.map((pt, idx) => {
                    const px = lngToPixelX(pt.lng, streetMapData.zoom);
                    const py = latToPixelY(pt.lat, streetMapData.zoom);
                    const offsetX = px - streetMapData.centerX;
                    const offsetY = py - streetMapData.centerY;
                    const isSelectedPt = selectedPoint?.id === pt.id;
                    const isCenterPt = pt.row_idx === centerCoordIndex && pt.col_idx === centerCoordIndex;
                    const pinSize = activeScan.grid_size >= 7 ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-xs';

                    return (
                      <motion.button
                        key={pt.id}
                        initial={{ opacity: 0, scale: 0.7, x: '-50%', y: '-50%' }}
                        animate={{ opacity: 1, scale: isSelectedPt ? 1.2 : 1, x: '-50%', y: '-50%' }}
                        transition={{ delay: idx * 0.015, duration: 0.18 }}
                        type="button"
                        onClick={() => {
                          setSelectedPoint(pt);
                          setInspectorTab('pin');
                        }}
                        style={{
                          left: `calc(50% + ${offsetX}px)`,
                          top: `calc(50% + ${offsetY}px)`,
                        }}
                        className={`absolute rounded-full border-2 font-bold tabular-nums flex items-center justify-center shadow-md cursor-pointer ${pinSize} ${getRankBadgeStyle(
                          pt.rank
                        )} ${isSelectedPt ? 'ring-4 ring-indigo-600/40 z-30' : 'z-20 hover:scale-110'}`}
                        title={`Pin (${pt.row_idx + 1}, ${pt.col_idx + 1}) | ${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)} | Rank: ${pt.rank ?? '21+'}`}
                      >
                        <span>{pt.rank ?? '21+'}</span>
                        {isCenterPt && (
                          <span className="absolute -bottom-2.5 px-1.5 rounded bg-slate-900 text-white text-[9px] font-bold uppercase tracking-wider">
                            Center
                          </span>
                        )}
                      </motion.button>
                    );
                  })}

                  <div className="absolute bottom-2 right-2 z-20 bg-white/90 px-2 py-0.5 rounded text-[10px] font-medium text-slate-700">
                    © Esri · World Street Map
                  </div>
                </div>
              ) : (
                <div
                  className="h-[450px] bg-slate-50 rounded-xl p-6 border border-slate-200 relative overflow-hidden flex items-center justify-center"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)',
                    backgroundSize: '28px 28px',
                  }}
                >
                  <span className="absolute top-2.5 left-1/2 -translate-x-1/2 text-xs font-semibold text-slate-500">N</span>
                  <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 text-xs font-semibold text-slate-500">S</span>
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">W</span>
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">E</span>

                  <div
                    className="grid gap-3 sm:gap-4 place-items-center mx-auto max-w-sm"
                    style={{
                      gridTemplateColumns: `repeat(${activeScan.grid_size}, minmax(0, 1fr))`,
                    }}
                  >
                    {activeScan.grid_points.map((pt, idx) => {
                      const isSelectedPt = selectedPoint?.id === pt.id;
                      const isCenterPt = pt.row_idx === centerCoordIndex && pt.col_idx === centerCoordIndex;
                      return (
                        <motion.button
                          key={pt.id}
                          initial={{ opacity: 0, scale: 0.75 }}
                          animate={{ opacity: 1, scale: isSelectedPt ? 1.1 : 1 }}
                          transition={{ delay: idx * 0.015, duration: 0.18 }}
                          type="button"
                          onClick={() => {
                            setSelectedPoint(pt);
                            setInspectorTab('pin');
                          }}
                          className={`relative rounded-full border-2 font-bold tabular-nums flex items-center justify-center shadow-sm cursor-pointer ${getMatrixPinSize(
                            activeScan.grid_size
                          )} ${getRankBadgeStyle(pt.rank)} ${
                            isSelectedPt ? 'ring-4 ring-indigo-500/40 z-20' : 'hover:scale-105'
                          }`}
                        >
                          <span>{pt.rank ?? '21+'}</span>
                          {isCenterPt && (
                            <span className="absolute -bottom-2 px-1.5 rounded bg-slate-900 text-white text-[9px] font-bold uppercase">
                              Center
                            </span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-700 font-medium pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" /> #1–3 (Top Pack)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" /> #4–10
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> #11–20
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" /> 21+ (Unranked)
                </span>
              </div>
            </motion.div>

            {/* RIGHT: Competitor Inspector */}
            <motion.div variants={staggerItem} className="xl:col-span-5 card p-4 sm:p-5 flex flex-col space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('pin')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      inspectorTab === 'pin' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Selected Pin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('leaders')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      inspectorTab === 'leaders' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Top Competitors</span>
                  </button>
                </div>

                {inspectorTab === 'pin' && selectedPoint && (
                  <a
                    href={`https://www.google.com/maps/search/${encodeURIComponent(selectedCampaign.keyword)}/@${selectedPoint.lat},${selectedPoint.lng},15z`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1 shrink-0"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {inspectorTab === 'pin' ? (
                !selectedPoint ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center space-y-2">
                    <Compass className="w-8 h-8 text-slate-400" />
                    <p className="text-xs text-slate-600 max-w-xs">
                      Select any pin on the map to inspect rankings and competitors.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 flex-1 flex flex-col">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-700">
                          Pin ({selectedPoint.row_idx + 1}, {selectedPoint.col_idx + 1})
                          {selectedPoint.row_idx === centerCoordIndex && selectedPoint.col_idx === centerCoordIndex ? ' · Center' : ''}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-xs font-mono text-slate-800 truncate">
                            {selectedPoint.lat.toFixed(5)}, {selectedPoint.lng.toFixed(5)}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleCopyCoords(selectedPoint.lat, selectedPoint.lng)}
                            className="text-slate-500 hover:text-indigo-600 cursor-pointer"
                            title="Copy GPS Coordinates"
                          >
                            {copiedCoords ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums shrink-0 ${getRankBadgeStyle(selectedPoint.rank)}`}>
                        Rank {selectedPoint.rank ? `#${selectedPoint.rank}` : '21+'}
                      </span>
                    </div>

                    {selectedPoint.matched_title && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="font-semibold truncate">{selectedPoint.matched_title}</span>
                        {selectedPoint.matched_rating && (
                          <span className="ml-auto text-xs font-bold flex items-center gap-0.5 tabular-nums shrink-0">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                            {selectedPoint.matched_rating}
                            {selectedPoint.matched_reviews ? ` (${selectedPoint.matched_reviews.toLocaleString()})` : ''}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex-1 flex flex-col min-h-0">
                      <p className="text-xs font-semibold text-slate-700 mb-2">Competitors at this Pin</p>
                      {!selectedPoint.competitors || selectedPoint.competitors.length === 0 ? (
                        <p className="text-xs text-slate-600 py-6 text-center">No competitor data captured for this pin.</p>
                      ) : (
                        <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                          {selectedPoint.competitors.map((comp, idx) => {
                            const own = isOwnBusiness(comp.title);
                            return (
                              <div
                                key={`${comp.rank}-${idx}`}
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                                  own ? 'border-indigo-300 bg-indigo-50/70' : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-6 h-6 rounded-full font-bold text-xs tabular-nums flex items-center justify-center shrink-0 ${
                                      comp.rank <= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800'
                                    }`}
                                  >
                                    #{comp.rank}
                                  </span>
                                  <span className={`truncate ${own ? 'font-bold text-indigo-950' : 'font-semibold text-slate-900'}`}>
                                    {comp.title}
                                  </span>
                                  {own && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold uppercase shrink-0">
                                      You
                                    </span>
                                  )}
                                </div>
                                {comp.rating && (
                                  <span className="text-xs text-slate-700 flex items-center gap-1 tabular-nums shrink-0">
                                    <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                                    {comp.rating}
                                    {comp.reviews ? ` (${comp.reviews.toLocaleString()})` : ''}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-2.5 flex-1 flex flex-col">
                  <p className="text-xs text-slate-600">
                    Top businesses across all {activeScan?.total_points || 0} grid coordinates.
                  </p>
                  {marketLeaders.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-600">
                      Run a scan to see top competitors across this geo-grid.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[405px] overflow-y-auto pr-1">
                      {marketLeaders.map((leader, idx) => {
                        const totalPts = activeScan?.total_points || 1;
                        const top3Share = Math.round((leader.top3Count / totalPts) * 100);
                        return (
                          <div
                            key={leader.key}
                            className={`p-2.5 rounded-lg border space-y-1 ${
                              leader.isOwn ? 'border-indigo-300 bg-indigo-50/70' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-800 font-bold text-xs tabular-nums flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <span className={`truncate ${leader.isOwn ? 'font-bold text-indigo-950' : 'font-semibold text-slate-900'}`}>
                                  {leader.title}
                                </span>
                                {leader.isOwn && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold uppercase shrink-0">
                                    You
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-bold text-slate-800 tabular-nums shrink-0">
                                Avg #{leader.avgRank}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-xs text-slate-700 tabular-nums">
                              <span>
                                Top 3 in <strong className="text-emerald-700">{leader.top3Count}/{totalPts}</strong> pins ({top3Share}%) · Best #{leader.bestRank}
                              </span>
                              {leader.rating && (
                                <span className="flex items-center gap-0.5">
                                  <Star className="w-3.5 h-3.5 text-amber-500 fill-current" />
                                  {leader.rating}
                                  {leader.reviews ? ` (${leader.reviews.toLocaleString()})` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}

      {/* Add Keywords Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="card max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Add Keywords {form.business_name ? `— ${form.business_name}` : ''}
                  </h3>
                </div>
                <button onClick={() => setShowCreateModal(false)} className="text-slate-500 hover:text-slate-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <form onSubmit={handleCreateCampaigns} className="space-y-3.5 text-xs">
                {profiles.length > 0 && (
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">Business Profile *</label>
                    <select
                      value={
                        profiles.find(
                          p =>
                            (p.location_name && p.location_name === form.location_name) ||
                            p.business_name === form.business_name
                        )?.profileKey || '__custom__'
                      }
                      onChange={e => {
                        const prof = profiles.find(p => p.profileKey === e.target.value);
                        if (prof) {
                          const existing = prof.campaigns[0];
                          const presetCoords = getPresetCoordsForBusiness(prof.business_name);
                          setForm(prev => ({
                            ...prev,
                            location_name: prof.location_name || '',
                            business_name: prof.business_name,
                            place_id: prof.place_id || '',
                            center_lat: existing
                              ? String(existing.center_lat)
                              : presetCoords
                              ? String(presetCoords.lat)
                              : prev.center_lat,
                            center_lng: existing
                              ? String(existing.center_lng)
                              : presetCoords
                              ? String(presetCoords.lng)
                              : prev.center_lng,
                          }));
                          if (!existing && !presetCoords) {
                            geocodeProfileCoordinates(prof.business_name, prof.address);
                          }
                        } else {
                          setForm(prev => ({ ...prev, location_name: '', business_name: '', place_id: '' }));
                        }
                      }}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                    >
                      {profiles.map(p => (
                        <option key={p.profileKey} value={p.profileKey}>
                          {p.business_name} ({p.campaigns.length} keywords)
                        </option>
                      ))}
                      <option value="__custom__">-- Custom Business Name --</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="font-semibold text-slate-800 block mb-1">Business Name (as on Google Maps) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PCP Sikar (Prime Branch)"
                    value={form.business_name}
                    onChange={e => setForm({ ...form, business_name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-800 block mb-1">
                    Target Keywords * <span className="font-normal text-slate-600">(1 per line or comma-separated)</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder={'best neet coaching in sikar\nbest jee coaching in sikar\ntop coaching institute in sikar'}
                    value={form.keywordsText}
                    onChange={e => setForm({ ...form, keywordsText: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-800 block mb-1">Paste Google Maps URL or "lat, lng" (Optional)</label>
                  <input
                    type="text"
                    placeholder="https://www.google.com/maps/@27.6094,75.1398,15z"
                    value={mapsUrlInput}
                    onChange={e => handleParseMapsUrl(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                    <label className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <span>Center GPS Coordinates *</span>
                      {geocodingGps && (
                        <span className="text-xs font-medium text-indigo-600 flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Detecting...
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const prof = profiles.find(
                            p =>
                              (p.location_name && p.location_name === form.location_name) ||
                              p.business_name === form.business_name
                          );
                          geocodeProfileCoordinates(form.business_name, prof?.address);
                        }}
                        disabled={geocodingGps || !form.business_name}
                        className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Auto-Detect GPS
                      </button>
                      {CITY_PRESETS.map(city => (
                        <button
                          key={city.label}
                          type="button"
                          onClick={() => setForm({ ...form, center_lat: String(city.lat), center_lng: String(city.lng) })}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                        >
                          {city.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Latitude"
                      value={form.center_lat}
                      onChange={e => setForm({ ...form, center_lat: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Longitude"
                      value={form.center_lng}
                      onChange={e => setForm({ ...form, center_lng: e.target.value })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">Grid Size</label>
                    <select
                      value={form.grid_size}
                      onChange={e => setForm({ ...form, grid_size: Number(e.target.value) })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                    >
                      <option value={3}>3×3 (9 Pins)</option>
                      <option value={5}>5×5 (25 Pins)</option>
                      <option value={7}>7×7 (49 Pins)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">Radius (km)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="50"
                      required
                      value={form.radius_km}
                      onChange={e => setForm({ ...form, radius_km: Number(e.target.value) })}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="h-9 px-4 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {creating ? 'Adding...' : 'Add Keywords'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {editingCampaign && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setEditingCampaign(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Edit Keyword Position & Grid — {editingCampaign.business_name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCampaign(null)}
                  className="text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {editError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <form onSubmit={handleUpdateCampaign} className="space-y-3.5 text-xs">
                <div>
                  <label className="font-semibold text-slate-800 block mb-1">Keyword *</label>
                  <input
                    type="text"
                    required
                    value={editForm.keyword}
                    onChange={e => setEditForm(prev => ({ ...prev, keyword: e.target.value }))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-800 block mb-1">Paste Google Maps URL or "lat, lng" (Optional)</label>
                  <input
                    type="text"
                    placeholder="https://www.google.com/maps/@27.6094,75.1398,15z"
                    value={editMapsUrlInput}
                    onChange={e => handleParseEditMapsUrl(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                    <label className="font-semibold text-slate-800">Center GPS Coordinates *</label>
                    <div className="flex items-center gap-1 flex-wrap">
                      {CITY_PRESETS.map(city => (
                        <button
                          key={city.label}
                          type="button"
                          onClick={() =>
                            setEditForm(prev => ({
                              ...prev,
                              center_lat: String(city.lat),
                              center_lng: String(city.lng),
                            }))
                          }
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                        >
                          {city.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Latitude"
                      value={editForm.center_lat}
                      onChange={e => setEditForm(prev => ({ ...prev, center_lat: e.target.value }))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="Longitude"
                      value={editForm.center_lng}
                      onChange={e => setEditForm(prev => ({ ...prev, center_lng: e.target.value }))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">Grid Size</label>
                    <select
                      value={editForm.grid_size}
                      onChange={e => setEditForm(prev => ({ ...prev, grid_size: Number(e.target.value) }))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                    >
                      <option value={3}>3×3 (9 Pins)</option>
                      <option value={5}>5×5 (25 Pins)</option>
                      <option value={7}>7×7 (49 Pins)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-800 block mb-1">Radius (km)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="50"
                      required
                      value={editForm.radius_km}
                      onChange={e => setEditForm(prev => ({ ...prev, radius_km: Number(e.target.value) }))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingCampaign(null)}
                    className="h-9 px-4 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingEdit ? 'Saving...' : 'Save Position & Grid'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
