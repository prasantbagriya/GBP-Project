import React, { useState, useEffect, useMemo } from 'react';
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
  Search,
  Copy,
  Check,
  Navigation,
} from 'lucide-react';
import { Location, MapRankCampaign, MapRankScan, MapRankGridPoint } from '../types';

interface MapRankDashboardProps {
  activeLocation?: Location | null;
  locations: Location[];
}

const CITY_PRESETS = [
  { label: 'Sikar, RJ', lat: 27.6094, lng: 75.1398 },
  { label: 'Jaipur, RJ', lat: 26.9124, lng: 75.7873 },
  { label: 'New Delhi', lat: 28.6139, lng: 77.2090 },
  { label: 'Mumbai', lat: 19.0760, lng: 72.8777 },
];

export const MapRankDashboard: React.FC<MapRankDashboardProps> = ({ activeLocation, locations }) => {
  const [campaigns, setCampaigns] = useState<MapRankCampaign[]>([]);
  const [selectedCampaignUuid, setSelectedCampaignUuid] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<MapRankScan | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<MapRankGridPoint | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingScan, setLoadingScan] = useState(false);
  const [scanningUuid, setScanningUuid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [campaignFilter, setCampaignFilter] = useState('');
  const [confirmDeleteUuid, setConfirmDeleteUuid] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [mapsUrlInput, setMapsUrlInput] = useState('');
  const [form, setForm] = useState({
    location_name: activeLocation?.v4Name || activeLocation?.name || '',
    business_name: activeLocation?.title || '',
    place_id: activeLocation?.metadata?.placeId || '',
    keyword: '',
    center_lat: '27.6094',
    center_lng: '75.1398',
    grid_size: 3,
    radius_km: 5,
  });

  useEffect(() => {
    if (activeLocation) {
      setForm(prev => ({
        ...prev,
        location_name: prev.location_name || activeLocation.v4Name || activeLocation.name || '',
        business_name: prev.business_name || activeLocation.title || '',
        place_id: prev.place_id || activeLocation.metadata?.placeId || '',
      }));
    }
  }, [activeLocation]);

  const fetchCampaigns = async (preserveSelected = true) => {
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

        const targetUuid =
          preserveSelected && selectedCampaignUuid && list.some(c => c.uuid === selectedCampaignUuid)
            ? selectedCampaignUuid
            : list[0]?.uuid || null;

        setSelectedCampaignUuid(targetUuid);
        const chosen = list.find(c => c.uuid === targetUuid);
        if (chosen?.scans && chosen.scans.length > 0) {
          const preferredScan = chosen.scans.find(s => s.status === 'completed') || chosen.scans[0];
          await loadScanDetails(preferredScan.uuid);
        } else {
          setActiveScan(null);
          setSelectedPoint(null);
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

  const loadScanDetails = async (scanUuid: string) => {
    setLoadingScan(true);
    try {
      const res = await fetch(`/api/map-rank/scans/${scanUuid}`, {
        headers: { Accept: 'application/json' },
      });
      const data = await res.json();
      if (data.success && data.scan) {
        setActiveScan(data.scan);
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

  const selectedCampaign = useMemo(
    () => campaigns.find(c => c.uuid === selectedCampaignUuid) || null,
    [campaigns, selectedCampaignUuid]
  );

  const filteredCampaigns = useMemo(() => {
    const q = campaignFilter.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(
      c =>
        c.keyword.toLowerCase().includes(q) ||
        c.business_name.toLowerCase().includes(q)
    );
  }, [campaigns, campaignFilter]);

  const handleSelectCampaign = async (campaign: MapRankCampaign) => {
    setSelectedCampaignUuid(campaign.uuid);
    setConfirmDeleteUuid(null);
    setErrorMsg(null);
    if (campaign.scans && campaign.scans.length > 0) {
      const preferredScan = campaign.scans.find(s => s.status === 'completed') || campaign.scans[0];
      await loadScanDetails(preferredScan.uuid);
    } else {
      setActiveScan(null);
      setSelectedPoint(null);
    }
  };

  const handleParseMapsUrl = (value: string) => {
    setMapsUrlInput(value);
    // Match @lat,lng in Google Maps URLs or plain "lat, lng"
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

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setModalError(null);
    setErrorMsg(null);

    try {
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
          keyword: form.keyword,
          center_lat: parseFloat(form.center_lat),
          center_lng: parseFloat(form.center_lng),
          grid_size: Number(form.grid_size),
          radius_km: Number(form.radius_km),
        }),
      });
      const data = await res.json();
      if (data.success && data.campaign) {
        setShowCreateModal(false);
        setMapsUrlInput('');
        setForm(prev => ({ ...prev, keyword: '' }));
        setCampaigns(prev => [data.campaign, ...prev]);
        setSelectedCampaignUuid(data.campaign.uuid);
        setActiveScan(null);
        setSelectedPoint(null);
      } else {
        setModalError(data.error || data.message || 'Could not create campaign.');
      }
    } catch {
      setModalError('Network error while creating campaign.');
    } finally {
      setCreating(false);
    }
  };

  const handleRunScan = async (campaignUuid: string) => {
    if (scanningUuid) return;
    setScanningUuid(campaignUuid);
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

      // If queued on live server for the local PC Playwright worker, poll until completed
      if (data.queued_for_worker && data.scan?.uuid) {
        setActiveScan(data.scan);
        setStatusBanner('Scan queued! Your local PC Playwright worker is scanning Google Maps and syncing results to the live server...');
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
          const next = remaining[0] || null;
          setSelectedCampaignUuid(next?.uuid || null);
          if (next?.scans && next.scans.length > 0) {
            const preferred = next.scans.find(s => s.status === 'completed') || next.scans[0];
            await loadScanDetails(preferred.uuid);
          } else {
            setActiveScan(null);
            setSelectedPoint(null);
          }
        }
      }
    } catch {
      setErrorMsg('Failed to delete campaign.');
    }
  };

  const handleCopyCoords = (lat: number, lng: number) => {
    navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 1800);
  };

  const getRankBadgeStyle = (rank: number | null) => {
    if (rank === null) {
      return 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700';
    }
    if (rank <= 3) {
      return 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600';
    }
    if (rank <= 10) {
      return 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-500';
    }
    return 'bg-orange-500 text-white border-orange-600 hover:bg-orange-600';
  };

  const getPinSizeClass = (gridSize: number) => {
    if (gridSize <= 3) return 'w-14 h-14 sm:w-16 sm:h-16 text-base sm:text-lg';
    if (gridSize <= 5) return 'w-11 h-11 sm:w-12 sm:h-12 text-xs sm:text-sm';
    return 'w-8 h-8 sm:w-10 sm:h-10 text-[11px] sm:text-xs';
  };

  const isOwnBusiness = (title: string) => {
    if (!selectedCampaign) return false;
    const t = title.toLowerCase();
    const matched = selectedPoint?.matched_title?.toLowerCase();
    if (matched && t === matched) return true;
    const targetWords = selectedCampaign.business_name.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    return targetWords.length > 0 && targetWords.every(w => t.includes(w));
  };

  const centerCoordIndex = activeScan ? Math.floor(activeScan.grid_size / 2) : -1;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">MapRank Pro — Local Grid Rank Tracker</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Playwright Geo-Grid
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Track real Google Maps rankings across N×N GPS coordinates, Share of Local Voice (SoLV), and pin-level competitors.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchCampaigns(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setShowCreateModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Rank Campaign</span>
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
            <span className="font-medium">{statusBanner}</span>
          </div>
          <button onClick={() => setStatusBanner(null)} className="text-indigo-500 hover:text-indigo-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Layout: Left Campaigns List (4 Cols) + Right Geo-Grid Heatmap & Inspector (8 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Campaigns List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tracked Keywords ({campaigns.length})
              </h3>
            </div>
            {campaigns.length > 3 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={campaignFilter}
                  onChange={e => setCampaignFilter(e.target.value)}
                  placeholder="Filter keyword or business..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 outline-none focus:border-indigo-400"
                />
              </div>
            )}
          </div>

          {loading && campaigns.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
              <p>Loading campaigns...</p>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">No Rank Campaigns Yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Create your first keyword + geo-grid campaign to scan Google Maps rankings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setShowCreateModal(true);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Campaign</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {filteredCampaigns.map(c => {
                const isSelected = c.uuid === selectedCampaignUuid;
                const isScanningThis = scanningUuid === c.uuid;
                const isConfirmingDelete = confirmDeleteUuid === c.uuid;

                return (
                  <div
                    key={c.uuid}
                    onClick={() => handleSelectCampaign(c)}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-indigo-50/70 border-l-4 border-l-indigo-600' : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Search className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <h4 className="text-xs font-bold text-slate-900 truncate">{c.keyword}</h4>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5 pl-5">{c.business_name}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0">
                        {c.grid_size}×{c.grid_size} · {c.radius_km}km
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-slate-100 text-center">
                      <div>
                        <p className="text-[10px] text-slate-400">Avg Rank</p>
                        <p className="text-xs font-bold text-slate-900">
                          {c.last_avg_rank !== null && c.last_avg_rank !== undefined ? `#${c.last_avg_rank}` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Top 3</p>
                        <p className="text-xs font-bold text-emerald-600">
                          {c.last_top3_pct !== null && c.last_top3_pct !== undefined ? `${c.last_top3_pct}%` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">SoLV</p>
                        <p className="text-xs font-bold text-indigo-600">
                          {c.last_solv_score !== null && c.last_solv_score !== undefined ? `${c.last_solv_score}%` : '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-3">
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {c.last_scanned_at ? new Date(c.last_scanned_at).toLocaleDateString() : 'Never scanned'}
                      </span>

                      <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteCampaign(c.uuid)}
                              className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUuid(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold cursor-pointer"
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
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              {isScanningThis ? (
                                <>
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                  <span>Scanning...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Scan</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUuid(c.uuid)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete Campaign"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: Active Campaign + Geo-Grid Heatmap + Pin Competitor Inspector */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedCampaign ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 shadow-xs">
              <Compass className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-700">Select or create a campaign to view Geo-Grid Rankings</p>
              <p className="text-xs text-slate-400 mt-1">
                Each campaign tracks your business across an N×N GPS grid around your target city.
              </p>
            </div>
          ) : (
            <>
              {/* Active Campaign Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 truncate">{selectedCampaign.business_name}</span>
                    <span className="text-slate-300">•</span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                      "{selectedCampaign.keyword}"
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="w-3 h-3 text-slate-400" />
                      {selectedCampaign.center_lat.toFixed(4)}, {selectedCampaign.center_lng.toFixed(4)}
                    </span>
                    <span>·</span>
                    <span>{selectedCampaign.grid_size}×{selectedCampaign.grid_size} Grid ({selectedCampaign.radius_km} km radius)</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedCampaign.scans && selectedCampaign.scans.length > 0 && (
                    <select
                      value={activeScan?.uuid || ''}
                      onChange={e => loadScanDetails(e.target.value)}
                      className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 font-medium text-slate-700 outline-none max-w-[200px]"
                    >
                      {selectedCampaign.scans.map(s => (
                        <option key={s.uuid} value={s.uuid}>
                          {s.completed_at ? new Date(s.completed_at).toLocaleString() : new Date(s.created_at || Date.now()).toLocaleString()} ({s.status})
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRunScan(selectedCampaign.uuid)}
                    disabled={!!scanningUuid}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {scanningUuid === selectedCampaign.uuid ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Scanning...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Run Live Scan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Active Campaign KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                    <span>Average Rank</span>
                    <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                  </div>
                  <p className="text-xl font-extrabold text-slate-900 mt-1">
                    {activeScan?.avg_rank !== null && activeScan?.avg_rank !== undefined ? `#${activeScan.avg_rank}` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Across all grid pins</p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                    <span>Top 3 Pack %</span>
                    <Award className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                  <p className="text-xl font-extrabold text-emerald-600 mt-1">
                    {activeScan?.top3_pct !== null && activeScan?.top3_pct !== undefined ? `${activeScan.top3_pct}%` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {activeScan ? `${activeScan.top3_count} of ${activeScan.total_points} pins` : 'Local 3-Pack share'}
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                    <span>Share of Voice</span>
                    <Target className="w-3.5 h-3.5 text-purple-500" />
                  </div>
                  <p className="text-xl font-extrabold text-indigo-600 mt-1">
                    {activeScan?.solv_score !== null && activeScan?.solv_score !== undefined ? `${activeScan.solv_score}%` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Weighted SoLV visibility</p>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
                    <span>Grid Pins</span>
                    <Grid className="w-3.5 h-3.5 text-slate-500" />
                  </div>
                  <p className="text-xl font-extrabold text-slate-900 mt-1">
                    {selectedCampaign.grid_size * selectedCampaign.grid_size} Pins
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{selectedCampaign.radius_km} km search radius</p>
                </div>
              </div>

              {/* Geo-Grid + Inspector Split */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Geo-Grid Heatmap */}
                <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Geo-Grid Radar</h3>
                      <p className="text-[11px] text-slate-500">
                        Click any numbered pin to inspect top Google Maps competitors at that GPS coordinate.
                      </p>
                    </div>
                    {activeScan && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          activeScan.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : activeScan.status === 'failed'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}
                      >
                        {activeScan.status}
                      </span>
                    )}
                  </div>

                  {loadingScan ? (
                    <div className="h-80 flex items-center justify-center text-slate-400 text-xs gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />
                      <span>Loading geo-grid scan...</span>
                    </div>
                  ) : activeScan && (activeScan.status === 'pending' || activeScan.status === 'running') ? (
                    <div className="h-80 bg-indigo-50/50 border border-indigo-200 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
                      <div>
                        <p className="text-sm font-bold text-indigo-950">
                          {activeScan.status === 'pending' ? 'Queued for Local PC Playwright Worker' : 'Scanning Google Maps Grid...'}
                        </p>
                        <p className="text-xs text-indigo-700 mt-1 max-w-sm">
                          Your local PC worker is checking {activeScan.total_points} GPS coordinates and syncing live rankings.
                        </p>
                      </div>
                    </div>
                  ) : activeScan && activeScan.status === 'failed' && (!activeScan.grid_points || activeScan.grid_points.length === 0) ? (
                    <div className="h-80 bg-rose-50/60 border border-rose-200 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <AlertCircle className="w-8 h-8 text-rose-600" />
                      <div>
                        <p className="text-sm font-bold text-rose-900">Last Scan Failed</p>
                        <p className="text-xs text-rose-700 mt-1 max-w-md line-clamp-3">
                          {activeScan.error_message || 'Scanner process encountered an error.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRunScan(selectedCampaign.uuid)}
                        disabled={!!scanningUuid}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Retry Live Scan</span>
                      </button>
                    </div>
                  ) : !activeScan || !activeScan.grid_points || activeScan.grid_points.length === 0 ? (
                    <div className="h-80 bg-slate-50 border border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-6 text-center space-y-3">
                      <MapPin className="w-8 h-8 text-indigo-500" />
                      <div>
                        <p className="text-sm font-bold text-slate-800">Ready to Scan Google Maps</p>
                        <p className="text-xs text-slate-500 mt-1 max-w-sm">
                          Click "Run Live Scan" to check "{selectedCampaign.business_name}" across {selectedCampaign.grid_size * selectedCampaign.grid_size} GPS coordinates.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRunScan(selectedCampaign.uuid)}
                        disabled={!!scanningUuid}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{scanningUuid === selectedCampaign.uuid ? 'Scanning via Playwright...' : 'Run Live Scan'}</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Radar Map Surface */}
                      <div
                        className="bg-slate-100/90 rounded-2xl p-6 sm:p-8 border border-slate-200 relative overflow-hidden"
                        style={{
                          backgroundImage:
                            'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                          backgroundSize: '28px 28px',
                        }}
                      >
                        {/* Radar Rings & Crosshairs */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-full border border-indigo-300/40" />
                          <div className="absolute w-72 h-72 sm:w-88 sm:h-88 rounded-full border border-slate-300/50 border-dashed" />
                        </div>

                        {/* Compass Labels */}
                        <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[10px] font-bold text-slate-400 tracking-widest">N</span>
                        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-bold text-slate-400 tracking-widest">S</span>
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 tracking-widest">W</span>
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 tracking-widest">E</span>

                        <div
                          className="relative z-10 grid gap-3 sm:gap-4 place-items-center mx-auto max-w-sm py-2"
                          style={{
                            gridTemplateColumns: `repeat(${activeScan.grid_size}, minmax(0, 1fr))`,
                          }}
                        >
                          {activeScan.grid_points.map(pt => {
                            const isSelectedPt = selectedPoint?.id === pt.id;
                            const isCenterPt = pt.row_idx === centerCoordIndex && pt.col_idx === centerCoordIndex;
                            return (
                              <button
                                key={pt.id}
                                type="button"
                                onClick={() => setSelectedPoint(pt)}
                                className={`relative rounded-full border-2 font-extrabold flex items-center justify-center shadow-md transition-all cursor-pointer ${getPinSizeClass(
                                  activeScan.grid_size
                                )} ${getRankBadgeStyle(pt.rank)} ${
                                  isSelectedPt ? 'ring-4 ring-indigo-500/45 scale-110 z-20' : 'hover:scale-105'
                                }`}
                                title={`Pin (${pt.row_idx + 1}, ${pt.col_idx + 1}) | ${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)} | Rank: ${pt.rank ?? '21+'}`}
                              >
                                <span>{pt.rank ?? '21+'}</span>
                                {isCenterPt && (
                                  <span className="absolute -bottom-2 px-1.5 py-0.2 rounded-full bg-slate-900 text-white text-[8px] font-bold uppercase tracking-wider shadow-xs">
                                    Center
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Legend */}
                      <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-600 pt-1">
                        <span className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> #1–3 (Top Pack)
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
                    </>
                  )}
                </div>

                {/* Pin Competitor Inspector */}
                <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900">Pin Competitor Breakdown</h3>
                    {selectedPoint && (
                      <a
                        href={`https://www.google.com/maps/search/${encodeURIComponent(selectedCampaign.keyword)}/@${selectedPoint.lat},${selectedPoint.lng},15z`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                      >
                        <span>Open Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {!selectedPoint ? (
                    <div className="py-12 text-center space-y-2">
                      <Compass className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-xs text-slate-500">
                        Click any pin on the geo-grid to inspect competitors at that exact GPS coordinate.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Grid Pin ({selectedPoint.row_idx + 1}, {selectedPoint.col_idx + 1})
                            {selectedPoint.row_idx === centerCoordIndex && selectedPoint.col_idx === centerCoordIndex ? ' · Center' : ''}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-xs font-mono text-slate-700 truncate">
                              {selectedPoint.lat.toFixed(5)}, {selectedPoint.lng.toFixed(5)}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleCopyCoords(selectedPoint.lat, selectedPoint.lng)}
                              className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                              title="Copy GPS Coordinates"
                            >
                              {copiedCoords ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-extrabold border shrink-0 ${getRankBadgeStyle(selectedPoint.rank)}`}>
                          Rank {selectedPoint.rank ? `#${selectedPoint.rank}` : '21+'}
                        </span>
                      </div>

                      {selectedPoint.matched_title && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-semibold truncate">{selectedPoint.matched_title}</span>
                          {selectedPoint.matched_rating && (
                            <span className="ml-auto text-[11px] font-bold flex items-center gap-0.5 shrink-0">
                              <Star className="w-3 h-3 text-amber-500 fill-current" />
                              {selectedPoint.matched_rating}
                              {selectedPoint.matched_reviews ? ` (${selectedPoint.matched_reviews.toLocaleString()})` : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          Top Competitors at this Pin
                        </p>
                        {!selectedPoint.competitors || selectedPoint.competitors.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">No competitor data captured for this pin.</p>
                        ) : (
                          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
                            {selectedPoint.competitors.map((comp, idx) => {
                              const own = isOwnBusiness(comp.title);
                              return (
                                <div
                                  key={`${comp.rank}-${idx}`}
                                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors ${
                                    own
                                      ? 'border-indigo-300 bg-indigo-50/70'
                                      : 'border-slate-200 bg-white'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-full font-bold text-[11px] flex items-center justify-center shrink-0 ${
                                        comp.rank <= 3
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      #{comp.rank}
                                    </span>
                                    <span className={`truncate ${own ? 'font-bold text-indigo-950' : 'font-semibold text-slate-800'}`}>
                                      {comp.title}
                                    </span>
                                    {own && (
                                      <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-bold uppercase shrink-0">
                                        You
                                      </span>
                                    )}
                                  </div>
                                  {comp.rating && (
                                    <span className="text-[11px] text-slate-600 flex items-center gap-1 shrink-0">
                                      <Star className="w-3 h-3 text-amber-500 fill-current" />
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
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Campaign Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-rose-600" />
                <h3 className="text-sm font-bold text-slate-900">New MapRank Pro Campaign</h3>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateCampaign} className="space-y-3.5 text-xs">
              {locations.length > 0 && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Link GBP Profile (Optional)</label>
                  <select
                    value={form.location_name}
                    onChange={e => {
                      const loc = locations.find(l => (l.v4Name || l.name) === e.target.value);
                      setForm(prev => ({
                        ...prev,
                        location_name: e.target.value,
                        business_name: loc?.title || prev.business_name,
                        place_id: loc?.metadata?.placeId || prev.place_id,
                      }));
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-medium"
                  >
                    <option value="">-- Custom Business Name --</option>
                    {locations.map(l => (
                      <option key={l.v4Name || l.name} value={l.v4Name || l.name}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Business Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. PCP Sikar"
                    value={form.business_name}
                    onChange={e => setForm({ ...form, business_name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Keyword *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. best neet coaching in sikar"
                    value={form.keyword}
                    onChange={e => setForm({ ...form, keyword: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Quick Paste Google Maps URL or "lat, lng" (Optional)</label>
                <input
                  type="text"
                  placeholder="https://www.google.com/maps/@27.6094,75.1398,15z"
                  value={mapsUrlInput}
                  onChange={e => handleParseMapsUrl(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Center GPS Coordinates *</label>
                  <div className="flex items-center gap-1 flex-wrap">
                    {CITY_PRESETS.map(city => (
                      <button
                        key={city.label}
                        type="button"
                        onClick={() => setForm({ ...form, center_lat: String(city.lat), center_lng: String(city.lng) })}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-[10px] font-semibold cursor-pointer"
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
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="Longitude"
                    value={form.center_lng}
                    onChange={e => setForm({ ...form, center_lng: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Grid Size</label>
                  <select
                    value={form.grid_size}
                    onChange={e => setForm({ ...form, grid_size: Number(e.target.value) })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  >
                    <option value={3}>3×3 (9 Pins — Fast)</option>
                    <option value={5}>5×5 (25 Pins — Standard)</option>
                    <option value={7}>7×7 (49 Pins — Deep)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Radius (km)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="50"
                    required
                    value={form.radius_km}
                    onChange={e => setForm({ ...form, radius_km: Number(e.target.value) })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
                <span>Grid Summary:</span>
                <span className="font-bold text-slate-800">
                  {form.grid_size}×{form.grid_size} = {form.grid_size * form.grid_size} GPS Pins · {form.radius_km} km radius
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
