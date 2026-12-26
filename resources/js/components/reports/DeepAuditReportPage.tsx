import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Search,
  Star,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Phone,
  Copy,
  Check,
  MessageSquare,
  X,
  Eye,
} from 'lucide-react';
import { escapeHtml } from '../../utils/htmlUtils';
import { formatLocalDate, getBusinessShiftedDate } from '../../utils/dateUtils';
import { ProfileChangeEvent } from '../../types';

interface DeletedEvent {
  date: string;
  locationName: string;
  title: string;
  staffBracket: string;
  staffPhone: string;
  before: number;
  newOnDate: number;
  after: number;
  deletedCount: number;
  netDiff: number;
}

interface ProfileHistoryRow {
  date: string;
  before: number;
  total: number;
  newReviews: number;
  deletedReviews: number;
  netChange: number;
  rating: number;
  previousRating?: number;
  ratingDelta?: number;
  ratingChangedAt?: string | null;
  ratingChangedAtDisplay?: string | null;
}

interface DeepProfileItem {
  id: string;
  v4Name?: string | null;
  title: string;
  averageRating: number;
  startRating?: number;
  endRating?: number;
  ratingChangeInRange?: number;
  ratingDropCount?: number;
  ratingIncreaseCount?: number;
  lastRatingDrop?: ProfileChangeEvent | null;
  lastRatingDropAt?: string | null;
  lastRatingDropDisplay?: string | null;
  lastChangeAt?: string | null;
  lastChangeDisplay?: string | null;
  currentTotalReviews: number;
  repliedCount: number;
  pendingCount: number;
  assignedStaffBracket: string;
  assignedStaffPhone: string;
  todayTarget: number;
  todayDelivered: number;
  todayShortfall: number;
  rangeNewReviews: number;
  rangeDeletedReviews: number;
  netChange: number;
  deletedEvents: DeletedEvent[];
  ratingDropEvents?: ProfileChangeEvent[];
  changeEvents?: ProfileChangeEvent[];
  history: ProfileHistoryRow[];
}

interface DailyBreakdownRow {
  date: string;
  profilesCount: number;
  totalReviews: number;
  newReviews: number;
  deletedReviews: number;
  netChange: number;
  averageRating: number;
}

interface DeepReviewItem {
  reviewId: string;
  locationName: string;
  locationTitle: string;
  reviewerName: string;
  starNumber: number;
  comment: string;
  createTime: string | null;
  replyComment: string | null;
  replyTime: string | null;
  isReplied: boolean;
}

interface DeepReportResponse {
  success: boolean;
  summary: {
    fromDate: string;
    toDate: string;
    totalProfiles: number;
    combinedTotalReviews: number;
    rangeNewReviews: number;
    rangeDeletedReviews: number;
    rangeRatingDrops?: number;
    rangeRatingIncreases?: number;
    profilesWithRatingDrop?: number;
    totalChangeEvents?: number;
    totalTargetsToday: number;
    totalDeliveredToday: number;
    totalShortfallToday: number;
    totalReplied: number;
    totalPending: number;
    averageRating: number;
  };
  profiles: DeepProfileItem[];
  deletedTimeline: DeletedEvent[];
  ratingChangesTimeline?: ProfileChangeEvent[];
  ratingDropsTimeline?: ProfileChangeEvent[];
  changeTimeline?: ProfileChangeEvent[];
  dailyBreakdown: DailyBreakdownRow[];
  reviews: DeepReviewItem[];
  starDistribution: Record<number, number>;
}

const fmtStar = (val?: number | null): string =>
  val !== null && val !== undefined && Number.isFinite(Number(val)) ? Number(val).toFixed(1) : '0.0';

const fmtDelta = (val?: number | null): string => {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n) || Math.abs(n) < 0.05) return '0.0';
  const rounded = n.toFixed(1);
  return n > 0 ? `+${rounded}` : rounded;
};

export const DeepAuditReportPage: React.FC = () => {
  const todayStr = useMemo(() => formatLocalDate(getBusinessShiftedDate()), []);
  const defaultFromStr = useMemo(() => {
    const d = getBusinessShiftedDate();
    d.setDate(d.getDate() - 13);
    return formatLocalDate(d);
  }, []);

  const [fromDate, setFromDate] = useState(defaultFromStr);
  const [toDate, setToDate] = useState(todayStr);
  const [locationFilter, setLocationFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DeepReportResponse | null>(null);
  const [profileOptions, setProfileOptions] = useState<Array<{ id: string; title: string }>>([]);

  const [activeSection, setActiveSection] = useState<'overview' | 'ratingChanges' | 'deleted' | 'daily' | 'reviews'>('overview');
  const [onlyRatingDropsFilter, setOnlyRatingDropsFilter] = useState(false);
  const [changeLogFilter, setChangeLogFilter] = useState<'all' | 'rating_drop' | 'rating_increase' | 'reviews_dropped'>('all');
  const [starFilter, setStarFilter] = useState<'all' | '5' | '4' | '3' | 'critical'>('all');
  const [replyFilter, setReplyFilter] = useState<'all' | 'replied' | 'pending'>('all');
  const [reviewSearch, setReviewSearch] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<DeepProfileItem | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const fetchDeepReport = async (f = fromDate, t = toDate, loc = locationFilter) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from: f, to: t, location: loc });
      const res = await fetch(`/api/gbp/deep-report?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || json.message || 'Failed to load deep report.');
      } else {
        setData(json);
        if (Array.isArray(json.profiles) && json.profiles.length > 0) {
          if (loc === 'all') {
            setProfileOptions(json.profiles.map((p: DeepProfileItem) => ({ id: p.id, title: p.title })));
          } else {
            setProfileOptions((prev) => (prev.length > 0 ? prev : json.profiles.map((p: DeepProfileItem) => ({ id: p.id, title: p.title }))));
          }
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Network error loading deep report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeepReport();
  }, []);

  const applyPresetRange = (days: number) => {
    const end = getBusinessShiftedDate();
    const start = getBusinessShiftedDate();
    start.setDate(end.getDate() - (days - 1));
    const f = formatLocalDate(start);
    const t = formatLocalDate(end);
    setFromDate(f);
    setToDate(t);
    fetchDeepReport(f, t, locationFilter);
  };

  const filteredReviews = useMemo(() => {
    if (!data?.reviews) return [];
    const q = reviewSearch.trim().toLowerCase();
    return data.reviews.filter((r) => {
      if (starFilter === '5' && r.starNumber !== 5) return false;
      if (starFilter === '4' && r.starNumber !== 4) return false;
      if (starFilter === '3' && r.starNumber !== 3) return false;
      if (starFilter === 'critical' && r.starNumber > 2) return false;
      if (replyFilter === 'replied' && !r.isReplied) return false;
      if (replyFilter === 'pending' && r.isReplied) return false;
      if (q) {
        const hay = `${r.locationTitle} ${r.reviewerName} ${r.comment} ${r.replyComment || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, starFilter, replyFilter, reviewSearch]);

  const visibleOverviewProfiles = useMemo(() => {
    const list = data?.profiles || [];
    if (!onlyRatingDropsFilter) return list;
    return list.filter(
      (p) => (p.ratingDropCount ?? 0) > 0 || (p.ratingChangeInRange ?? 0) <= -0.05 || Boolean(p.lastRatingDrop)
    );
  }, [data?.profiles, onlyRatingDropsFilter]);

  const filteredChangeEvents = useMemo(() => {
    const list = data?.changeTimeline || [];
    if (changeLogFilter === 'all') return list;
    return list.filter((ev) => ev.changeType === changeLogFilter);
  }, [data?.changeTimeline, changeLogFilter]);

  const handleExportCsv = () => {
    if (!data?.profiles) return;
    const headers = [
      'Profile Title',
      'Assigned Staff',
      'Phone',
      'Rating',
      'Range Rating Change',
      'Rating Drops Count',
      'Last Rating Drop At',
      'Total Reviews',
      'Today Target',
      'Today Delivered',
      'Today Shortfall',
      'Range New Reviews',
      'Range Deleted Reviews',
      'Net Change',
      'Pending Replies',
    ];
    const rows = data.profiles.map((p) => [
      `"${p.title.replace(/"/g, '""')}"`,
      `"${p.assignedStaffBracket.replace(/[()]/g, '').replace(/"/g, '""')}"`,
      `"${p.assignedStaffPhone.replace(/"/g, '""')}"`,
      p.averageRating !== undefined ? fmtStar(p.averageRating) : '0.0',
      fmtDelta(p.ratingChangeInRange ?? 0),
      p.ratingDropCount ?? 0,
      `"${(p.lastRatingDropDisplay || p.lastRatingDrop?.date || '').replace(/"/g, '""')}"`,
      p.currentTotalReviews,
      p.todayTarget,
      p.todayDelivered,
      p.todayShortfall,
      p.rangeNewReviews,
      p.rangeDeletedReviews,
      p.netChange,
      p.pendingCount,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gbp-deep-report-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const buildWhatsAppSummary = (): string => {
    if (!data) return '';
    const s = data.summary;
    const lines: string[] = [
      '*GBP Deep Audit & Custom Report*',
      `Period: ${s.fromDate} to ${s.toDate}`,
      '------------------------------------',
      '',
    ];

    data.profiles.forEach((p, idx) => {
      const bracket = p.assignedStaffBracket ? ` ${p.assignedStaffBracket}` : '';
      lines.push(`📍 ${idx + 1}. *${p.title}*${bracket}`);
      if (p.assignedStaffPhone) {
        lines.push(`📞 Phone: ${p.assignedStaffPhone}`);
      }
      const statusText = p.todayShortfall > 0 ? `⚠️ Shortfall: ${p.todayShortfall}` : '✅ Target Met';
      lines.push(`🎯 Target: ${p.todayTarget} | Delivered: ${p.todayDelivered} | ${statusText}`);
      lines.push(
        `📈 Range New: +${p.rangeNewReviews} | 🗑️ Deleted: ${p.rangeDeletedReviews} | Net: ${p.netChange >= 0 ? `+${p.netChange}` : p.netChange}`
      );
      const ratingDropTxt = Math.abs(p.ratingChangeInRange ?? 0) >= 0.05
        ? ` (${fmtDelta(p.ratingChangeInRange)}★ range)`
        : '';
      lines.push(`⭐ Rating: ${fmtStar(p.averageRating)}${ratingDropTxt} | Total Reviews: ${p.currentTotalReviews}`);
      if (p.lastRatingDrop) {
        lines.push(`   ⚠️ Last Rating Drop: ${p.lastRatingDrop.changedAtDisplay || p.lastRatingDrop.date} (${fmtStar(p.lastRatingDrop.previousRating)}★ ➔ ${fmtStar(p.lastRatingDrop.newRating)}★)`);
      }
      lines.push('');
    });

    lines.push('------------------------------------');
    lines.push('*Overall Summary:*');
    lines.push(`Total Profiles: ${s.totalProfiles} | Combined Reviews: ${s.combinedTotalReviews}`);
    lines.push(`New Reviews (Range): +${s.rangeNewReviews} | Deleted / Dropped: ${s.rangeDeletedReviews}`);
    lines.push(`Rating Drops (Range): ${s.rangeRatingDrops ?? 0} | Rating Gains: ${s.rangeRatingIncreases ?? 0}`);
    lines.push(`Today's Target: ${s.totalTargetsToday} | Delivered: ${s.totalDeliveredToday} | Shortfall: ${s.totalShortfallToday}`);
    lines.push(`Average Rating: ${Number(s.averageRating).toFixed(1)}★ | Pending Replies: ${s.totalPending}`);

    if (data.ratingDropsTimeline && data.ratingDropsTimeline.length > 0) {
      lines.push('');
      lines.push('*Rating Drop / Decreased Log (When Rating Dropped):*');
      data.ratingDropsTimeline.slice(0, 15).forEach((ev, idx) => {
        const bracket = ev.staffBracket ? ` ${ev.staffBracket}` : '';
        lines.push(`${idx + 1}. ${ev.changedAtDisplay || ev.date} — *${ev.title}*${bracket}: ${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★ (${fmtDelta(ev.ratingDelta)}★)`);
        if (ev.staffPhone) {
          lines.push(`   📞 Phone: ${ev.staffPhone}`);
        }
      });
    }

    if (data.deletedTimeline.length > 0) {
      lines.push('');
      lines.push('*Deleted / Dropped Reviews Timeline:*');
      data.deletedTimeline.slice(0, 15).forEach((d, idx) => {
        const dBracket = d.staffBracket ? ` ${d.staffBracket}` : '';
        lines.push(`${idx + 1}. ${d.date} — *${d.title}*${dBracket}: -${d.deletedCount} deleted (${d.before} ➔ ${d.after})`);
        if (d.staffPhone) {
          lines.push(`   📞 Phone: ${d.staffPhone}`);
        }
      });
    }

    return lines.join('\n');
  };

  const handleCopyWhatsApp = () => {
    const text = buildWhatsAppSummary();
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2500);
  };

  const handleSendWhatsApp = () => {
    const text = buildWhatsAppSummary();
    if (!text) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handlePrintPdf = () => {
    if (!data) return;
    const win = window.open('', '_blank', 'width=1050,height=800');
    if (!win) {
      alert('Please allow popups to print/save the PDF report.');
      return;
    }
    const s = data.summary;
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>GBP Deep Audit Report (${escapeHtml(s.fromDate)} to ${escapeHtml(s.toDate)})</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 10px; margin: 0; padding: 14px; }
          .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4f46e5; padding-bottom: 8px; margin-bottom: 12px; }
          h1 { font-size: 16px; margin: 0; }
          h2 { font-size: 12px; margin: 14px 0 6px; color: #1e293b; border-left: 3px solid #4f46e5; padding-left: 6px; }
          .kpis { display: flex; gap: 8px; margin-bottom: 12px; }
          .kpi { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; background: #f8fafc; }
          .kpi-l { font-size: 8px; text-transform: uppercase; color: #64748b; font-weight: 700; }
          .kpi-v { font-size: 14px; font-weight: 800; margin-top: 2px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          th { background: #f1f5f9; text-align: left; padding: 5px 6px; border-bottom: 1.5px solid #cbd5e1; font-size: 9px; }
          td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; font-size: 9px; }
          .red { color: #be123c; font-weight: 700; }
          .green { color: #047857; font-weight: 700; }
          @media print { .no-print { display: none; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom:10px;padding:8px 12px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:6px;display:flex;justify-content:space-between;align-items:center;">
          <strong>GBP Deep Audit &amp; Deleted Reviews Report</strong>
          <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:none;padding:6px 14px;border-radius:5px;font-weight:bold;cursor:pointer;">Print / Save PDF</button>
        </div>
        <div class="head">
          <div>
            <h1>Google Business Profile — Deep Audit, Targets &amp; Deleted Reviews Report</h1>
            <div style="color:#64748b;margin-top:2px;">Period: ${escapeHtml(s.fromDate)} to ${escapeHtml(s.toDate)} | Profiles: ${s.totalProfiles}</div>
          </div>
          <div style="font-weight:700;color:#4f46e5;">DEEP AUDIT REPORT</div>
        </div>
        <div class="kpis">
          <div class="kpi"><div class="kpi-l">Combined Reviews</div><div class="kpi-v">${s.combinedTotalReviews}</div></div>
          <div class="kpi"><div class="kpi-l">New Reviews (Range)</div><div class="kpi-v green">+${s.rangeNewReviews}</div></div>
          <div class="kpi"><div class="kpi-l">Deleted / Dropped</div><div class="kpi-v red">${s.rangeDeletedReviews}</div></div>
          <div class="kpi"><div class="kpi-l">Rating Drops (Range)</div><div class="kpi-v red">${s.rangeRatingDrops ?? 0}</div></div>
          <div class="kpi"><div class="kpi-l">Today Target / Done</div><div class="kpi-v">${s.totalDeliveredToday} / ${s.totalTargetsToday}</div></div>
          <div class="kpi"><div class="kpi-l">Today Shortfall</div><div class="kpi-v red">${s.totalShortfallToday}</div></div>
          <div class="kpi"><div class="kpi-l">Avg Rating</div><div class="kpi-v">${s.averageRating} ★</div></div>
        </div>

        <h2>1. Profile-Wise Targets, Growth &amp; Deleted Reviews</h2>
        <table>
          <thead>
            <tr>
              <th>#</th><th>Profile &amp; Assigned Person</th><th>Rating</th><th>Total</th>
              <th>Target</th><th>Delivered</th><th>Shortfall</th>
              <th>Range New</th><th>Deleted</th><th>Net</th>
            </tr>
          </thead>
          <tbody>
            ${data.profiles
              .map(
                (p, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(p.title)}</strong> ${escapeHtml(p.assignedStaffBracket)}${p.assignedStaffPhone ? `<br><span style="color:#4338ca;">📞 ${escapeHtml(p.assignedStaffPhone)}</span>` : ''}</td>
                <td>${fmtStar(p.averageRating)} ★</td>
                <td>${p.currentTotalReviews}</td>
                <td>${p.todayTarget}</td>
                <td>${p.todayDelivered}</td>
                <td class="${p.todayShortfall > 0 ? 'red' : 'green'}">${p.todayShortfall > 0 ? `${p.todayShortfall} Short` : 'Met'}</td>
                <td class="green">+${p.rangeNewReviews}</td>
                <td class="${p.rangeDeletedReviews > 0 ? 'red' : ''}">${p.rangeDeletedReviews}</td>
                <td>${p.netChange >= 0 ? `+${p.netChange}` : p.netChange}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>

        <h2>2. Rating Drops &amp; Change Log (Date &amp; Time)</h2>
        <table>
          <thead>
            <tr><th>Date &amp; Time (IST)</th><th>Profile &amp; Staff</th><th>Event</th><th>Rating Change</th><th>Reviews Change</th></tr>
          </thead>
          <tbody>
            ${
              !data.changeTimeline || data.changeTimeline.length === 0
                ? '<tr><td colspan="5">No rating or drop changes recorded in this range.</td></tr>'
                : data.changeTimeline
                    .slice(0, 40)
                    .map(
                      (ev) => `
                <tr>
                  <td><strong>${escapeHtml(ev.changedAtDisplay || ev.date)}</strong></td>
                  <td>${escapeHtml(ev.title)} ${escapeHtml(ev.staffBracket || '')}</td>
                  <td class="${ev.changeType === 'rating_drop' || ev.changeType === 'reviews_dropped' ? 'red' : 'green'}">${escapeHtml(ev.changeType.replace('_', ' ').toUpperCase())}</td>
                  <td>${ev.previousRating !== null && ev.newRating !== null ? `${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★ (${fmtDelta(ev.ratingDelta)})` : '—'}</td>
                  <td>${ev.previousTotalReviews !== null ? `${ev.previousTotalReviews} ➔ ${ev.newTotalReviews}` : ev.newTotalReviews}${ev.deletedCount > 0 ? ` (-${ev.deletedCount} del)` : ''}</td>
                </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>

        <h2>3. Deleted / Dropped Reviews Timeline (Date-Wise)</h2>
        <table>
          <thead>
            <tr><th>Date</th><th>Profile &amp; Staff</th><th>Before</th><th>New</th><th>Closing</th><th>Deleted Count</th></tr>
          </thead>
          <tbody>
            ${
              data.deletedTimeline.length === 0
                ? '<tr><td colspan="6">No deleted or dropped reviews detected in this date range.</td></tr>'
                : data.deletedTimeline
                    .map(
                      (d) => `
                <tr>
                  <td><strong>${escapeHtml(d.date)}</strong></td>
                  <td>${escapeHtml(d.title)} ${escapeHtml(d.staffBracket)}${d.staffPhone ? `<br><span style="color:#4338ca;">📞 ${escapeHtml(d.staffPhone)}</span>` : ''}</td>
                  <td>${d.before}</td>
                  <td>+${d.newOnDate}</td>
                  <td>${d.after}</td>
                  <td class="red">-${d.deletedCount} Deleted</td>
                </tr>`
                    )
                    .join('')
            }
          </tbody>
        </table>
      </body>
      </html>
    `;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Filters */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-200 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Deep Audit, Targets &amp; Deleted Reviews Report
              </h2>
              <p className="text-xs text-slate-500">
                Complete drill-down of daily targets, custom date-range growth, deleted/dropped reviews by date, and customer reviews.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSendWhatsApp}
              disabled={!data}
              className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Send WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              disabled={!data}
              className="h-9 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {copiedWa ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWa ? 'Copied!' : 'Copy WhatsApp'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!data}
              className="h-9 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={!data}
              className="h-9 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Custom Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-100 items-end text-xs">
          <div className="md:col-span-4 flex items-center gap-1.5 flex-wrap">
            {[
              { label: 'Today', days: 1 },
              { label: '7 Days', days: 7 },
              { label: '14 Days', days: 14 },
              { label: '30 Days', days: 30 },
              { label: '60 Days', days: 60 },
            ].map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => applyPresetRange(p.days)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-semibold cursor-pointer transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-600 mb-1">From Date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-600 mb-1">To Date</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block font-semibold text-slate-600 mb-1">Profile / Branch</label>
            <select
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                fetchDeepReport(fromDate, toDate, e.target.value);
              }}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium"
            >
              <option value="all">All Connected Profiles</option>
              {(profileOptions.length > 0 ? profileOptions : data?.profiles || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <button
              type="button"
              onClick={() => fetchDeepReport()}
              disabled={loading}
              className="w-full h-9 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              title="Generate Report"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="md:hidden">Apply</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Row */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase text-slate-500">Total Reviews</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {data.summary.combinedTotalReviews.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {data.summary.totalProfiles} profiles · {Number(data.summary.averageRating).toFixed(1)}★ avg
            </p>
          </div>

          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase text-emerald-700">New Reviews (Range)</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
              +{data.summary.rangeNewReviews}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">{data.summary.fromDate} → {data.summary.toDate}</p>
          </div>

          <div className="card p-4 border-rose-200 bg-rose-50/40">
            <p className="text-[11px] font-bold uppercase text-rose-700 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Rating Drops</span>
            </p>
            <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
              {data.summary.rangeRatingDrops ?? 0}
            </p>
            <p className="text-[11px] text-rose-700/80 mt-0.5">
              +{data.summary.rangeRatingIncreases ?? 0} gains · {data.summary.totalChangeEvents ?? 0} events
            </p>
          </div>

          <div className="card p-4 border-rose-200 bg-rose-50/40">
            <p className="text-[11px] font-bold uppercase text-rose-700 flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" />
              <span>Deleted / Dropped</span>
            </p>
            <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
              {data.summary.rangeDeletedReviews}
            </p>
            <p className="text-[11px] text-rose-700/80 mt-0.5">{data.deletedTimeline.length} date events detected</p>
          </div>

          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase text-indigo-700">Today Target vs Done</p>
            <p className="text-2xl font-extrabold text-indigo-700 mt-1 tabular-nums">
              {data.summary.totalDeliveredToday} / {data.summary.totalTargetsToday}
            </p>
            <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
              {data.summary.totalShortfallToday > 0 ? `${data.summary.totalShortfallToday} Shortfall` : 'All Targets Met'}
            </p>
          </div>

          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase text-amber-700">Pending Owner Replies</p>
            <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {data.summary.totalPending}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">{data.summary.totalReplied} replied</p>
          </div>
        </div>
      )}

      {/* Section Switcher */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { id: 'overview', label: 'Profiles, Targets & Drops', count: data?.profiles.length },
          { id: 'ratingChanges', label: 'Rating Drops & Change Log', count: data?.changeTimeline?.length ?? 0 },
          { id: 'deleted', label: 'Deleted Reviews (Date-Wise)', count: data?.deletedTimeline.length },
          { id: 'daily', label: 'Date-Wise Daily Log', count: data?.dailyBreakdown.length },
          { id: 'reviews', label: 'Customer Reviews Deep-Dive', count: filteredReviews.length },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id as any)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer border transition-colors ${
              activeSection === tab.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                activeSection === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* SECTION 1: PROFILES OVERVIEW */}
      {activeSection === 'overview' && data && (
        <div className="card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-600">
              Showing {visibleOverviewProfiles.length} of {data.profiles.length} profiles
              {(data.summary.profilesWithRatingDrop ?? 0) > 0 && (
                <span className="ml-2 text-rose-700 font-bold">
                  ({data.summary.profilesWithRatingDrop} with rating drop in range)
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setOnlyRatingDropsFilter((v) => !v)}
              className={`px-2.5 py-1 rounded-md font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
                onlyRatingDropsFilter
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>{onlyRatingDropsFilter ? 'Showing Rating Drops Only' : 'Filter: Only Rating Drops'}</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Profile &amp; Assigned Person</th>
                  <th className="p-3 text-center">Rating</th>
                  <th className="p-3 text-center">Total</th>
                  <th className="p-3 text-center">Target</th>
                  <th className="p-3 text-center">Delivered</th>
                  <th className="p-3 text-center">Shortfall</th>
                  <th className="p-3 text-center">Range New</th>
                  <th className="p-3 text-center">Deleted</th>
                  <th className="p-3 text-center">Net</th>
                  <th className="p-3 text-right">Deep View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleOverviewProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-500">
                      No profiles with a rating drop matched in this date range.
                    </td>
                  </tr>
                ) : visibleOverviewProfiles.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-400">{idx + 1}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{p.title}</span>
                        {p.assignedStaffBracket && (
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                            {p.assignedStaffBracket}
                          </span>
                        )}
                      </div>
                      {p.assignedStaffPhone && (
                        <div className="text-[11px] text-indigo-700 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" />
                          <span>{p.assignedStaffPhone}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center tabular-nums">
                      <div className="font-bold text-amber-700">{fmtStar(p.averageRating)}★</div>
                      {Math.abs(p.ratingChangeInRange ?? 0) >= 0.05 && (
                        <div className={`text-[10px] font-bold ${(p.ratingChangeInRange ?? 0) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {(p.ratingChangeInRange ?? 0) > 0 ? `▲ ${fmtDelta(p.ratingChangeInRange)}` : `▼ ${fmtDelta(p.ratingChangeInRange)}`}★
                        </div>
                      )}
                      {p.lastRatingDrop && (
                        <div
                          className="text-[10px] text-rose-700 font-semibold mt-0.5"
                          title={`Last rating drop: ${p.lastRatingDrop.changedAtDisplay || p.lastRatingDrop.date} (${fmtStar(p.lastRatingDrop.previousRating)}★ ➔ ${fmtStar(p.lastRatingDrop.newRating)}★)`}
                        >
                          Drop: {p.lastRatingDrop.date}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center font-bold text-slate-800 tabular-nums">{p.currentTotalReviews}</td>
                    <td className="p-3 text-center font-bold text-indigo-700 tabular-nums">{p.todayTarget}</td>
                    <td className="p-3 text-center font-bold text-slate-800 tabular-nums">{p.todayDelivered}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        p.todayShortfall > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {p.todayShortfall > 0 ? `${p.todayShortfall} Short` : 'Met ✓'}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold text-emerald-700 tabular-nums">+{p.rangeNewReviews}</td>
                    <td className="p-3 text-center">
                      {p.rangeDeletedReviews > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold tabular-nums">
                          -{p.rangeDeletedReviews}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className={`p-3 text-center font-bold tabular-nums ${p.netChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {p.netChange >= 0 ? `+${p.netChange}` : p.netChange}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(p)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Details</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: RATING DROPS & FULL CHANGE AUDIT LOG */}
      {activeSection === 'ratingChanges' && data && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Rating Drops ("Rating Kam Kab Hui") &amp; Change Audit Timeline
              </h3>
              <p className="text-xs text-slate-500">
                Exact date and IST timestamp for every rating drop, rating improvement, and review count drop across profiles.
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              {[
                { key: 'all', label: `All Changes (${data.changeTimeline?.length ?? 0})` },
                { key: 'rating_drop', label: `Rating Drops (${data.summary.rangeRatingDrops ?? 0})` },
                { key: 'rating_increase', label: `Rating Gains (${data.summary.rangeRatingIncreases ?? 0})` },
                { key: 'reviews_dropped', label: 'Reviews Dropped' },
              ].map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setChangeLogFilter(btn.key as any)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border transition-colors ${
                    changeLogFilter === btn.key
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {filteredChangeEvents.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No rating drops or change events recorded for the selected filter in {data.summary.fromDate} → {data.summary.toDate}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Date &amp; Time (IST)</th>
                    <th className="p-3">Profile &amp; Assigned Staff</th>
                    <th className="p-3 text-center">Change Event</th>
                    <th className="p-3 text-center">Rating Before ➔ After</th>
                    <th className="p-3 text-center">Reviews Before ➔ After</th>
                    <th className="p-3 text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredChangeEvents.map((ev, idx) => {
                    const isDrop = ev.changeType === 'rating_drop' || ev.changeType === 'reviews_dropped';
                    const isGain = ev.changeType === 'rating_increase';
                    return (
                      <tr key={`${ev.locationName}-${ev.changedAt}-${idx}`} className={isDrop ? 'hover:bg-rose-50/40' : 'hover:bg-slate-50'}>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-bold text-slate-900 tabular-nums">{ev.date}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">{ev.changedAtDisplay || ev.changedAt}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{ev.title}</span>
                            {ev.staffBracket && (
                              <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold">
                                {ev.staffBracket}
                              </span>
                            )}
                          </div>
                          {ev.staffPhone && <div className="text-[11px] text-indigo-700">📞 {ev.staffPhone}</div>}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isDrop
                              ? 'bg-rose-100 text-rose-800'
                              : isGain
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {ev.changeType === 'rating_drop' && '▼ Rating Dropped'}
                            {ev.changeType === 'rating_increase' && '▲ Rating Increased'}
                            {ev.changeType === 'reviews_dropped' && `🗑️ -${ev.deletedCount} Reviews Dropped`}
                            {ev.changeType === 'baseline_change' && 'Baseline Edited'}
                          </span>
                        </td>
                        <td className="p-3 text-center tabular-nums">
                          {ev.previousRating !== null && ev.newRating !== null ? (
                            <span className="font-bold">
                              {fmtStar(ev.previousRating)}★ ➔{' '}
                              <span className={ev.ratingDelta < 0 ? 'text-rose-700' : ev.ratingDelta > 0 ? 'text-emerald-700' : 'text-slate-800'}>
                                {fmtStar(ev.newRating)}★
                              </span>
                              {Math.abs(ev.ratingDelta) >= 0.05 && (
                                <span className={`ml-1 text-[10px] ${ev.ratingDelta < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  ({fmtDelta(ev.ratingDelta)})
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="p-3 text-center tabular-nums font-semibold text-slate-700">
                          {ev.previousTotalReviews !== null ? `${ev.previousTotalReviews} ➔ ${ev.newTotalReviews}` : ev.newTotalReviews}
                        </td>
                        <td className="p-3 text-right text-[11px] text-slate-500">
                          {ev.source || 'sync'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: DELETED / DROPPED REVIEWS BY DATE */}
      {activeSection === 'deleted' && data && (
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-rose-50/40 flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-rose-900">Deleted / Dropped Reviews Log (Date-Wise)</h3>
              <p className="text-xs text-rose-700">
                Tracks every date where a profile's total review count dropped compared to its opening count + new reviews received.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold">
              Total Deleted: {data.summary.rangeDeletedReviews}
            </span>
          </div>
          {data.deletedTimeline.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No deleted or dropped reviews were detected between {data.summary.fromDate} and {data.summary.toDate}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Profile &amp; Staff</th>
                    <th className="p-3 text-center">Opening Count</th>
                    <th className="p-3 text-center">New on Date</th>
                    <th className="p-3 text-center">Closing Count</th>
                    <th className="p-3 text-center">Deleted / Dropped</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.deletedTimeline.map((d, idx) => (
                    <tr key={`${d.locationName}-${d.date}-${idx}`} className="hover:bg-rose-50/30">
                      <td className="p-3 font-bold text-slate-900 tabular-nums">{d.date}</td>
                      <td className="p-3">
                        <span className="font-bold text-slate-800">{d.title}</span>{' '}
                        <span className="text-emerald-700 font-semibold">{d.staffBracket}</span>
                        {d.staffPhone && <div className="text-[11px] text-indigo-700">📞 {d.staffPhone}</div>}
                      </td>
                      <td className="p-3 text-center tabular-nums">{d.before}</td>
                      <td className="p-3 text-center text-emerald-700 font-semibold tabular-nums">+{d.newOnDate}</td>
                      <td className="p-3 text-center font-bold tabular-nums">{d.after}</td>
                      <td className="p-3 text-center">
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold tabular-nums">
                          -{d.deletedCount} Deleted
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: DATE-WISE DAILY LOG */}
      {activeSection === 'daily' && data && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3 text-center">Profiles Tracked</th>
                  <th className="p-3 text-center">New Reviews</th>
                  <th className="p-3 text-center">Deleted / Dropped</th>
                  <th className="p-3 text-center">Net Change</th>
                  <th className="p-3 text-center">Closing Total</th>
                  <th className="p-3 text-center">Avg Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.dailyBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No daily historical records found in this date range.
                    </td>
                  </tr>
                ) : (
                  data.dailyBreakdown.map((row) => (
                    <tr key={row.date} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900 tabular-nums">{row.date}</td>
                      <td className="p-3 text-center tabular-nums">{row.profilesCount}</td>
                      <td className="p-3 text-center font-bold text-emerald-700 tabular-nums">+{row.newReviews}</td>
                      <td className="p-3 text-center font-bold text-rose-700 tabular-nums">
                        {row.deletedReviews > 0 ? `-${row.deletedReviews}` : '0'}
                      </td>
                      <td className={`p-3 text-center font-bold tabular-nums ${row.netChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {row.netChange >= 0 ? `+${row.netChange}` : row.netChange}
                      </td>
                      <td className="p-3 text-center font-bold text-slate-800 tabular-nums">{row.totalReviews.toLocaleString()}</td>
                      <td className="p-3 text-center font-bold text-amber-700 tabular-nums">{row.averageRating}★</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 4: CUSTOMER REVIEWS DEEP-DIVE */}
      {activeSection === 'reviews' && data && (
        <div className="card p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="Search reviewer, profile, or comment..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <select
                value={starFilter}
                onChange={(e) => setStarFilter(e.target.value as any)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
              >
                <option value="all">All Stars</option>
                <option value="5">5★ Only</option>
                <option value="4">4★ Only</option>
                <option value="3">3★ Only</option>
                <option value="critical">1★–2★ Critical</option>
              </select>

              <select
                value={replyFilter}
                onChange={(e) => setReplyFilter(e.target.value as any)}
                className="p-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
              >
                <option value="all">All Reply Status</option>
                <option value="replied">Replied</option>
                <option value="pending">Pending Reply</option>
              </select>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No cached reviews match the selected filters in this date range.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredReviews.map((r) => (
                <div key={r.reviewId} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">{r.reviewerName}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px]">
                        {r.locationTitle}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-bold">
                        {r.starNumber}★
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {r.createTime ? new Date(r.createTime).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{r.comment || '(No written comment)'}</p>
                  {r.replyComment ? (
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                      <strong>Owner Reply:</strong> {r.replyComment}
                    </div>
                  ) : (
                    <span className="inline-block text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                      Pending Owner Reply
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROFILE DRILL-DOWN MODAL */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedProfile(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[88vh] overflow-y-auto p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedProfile.title} {selectedProfile.assignedStaffBracket}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedProfile.assignedStaffPhone ? `📞 ${selectedProfile.assignedStaffPhone} · ` : ''}
                  {selectedProfile.averageRating}★ · {selectedProfile.currentTotalReviews} Total Reviews
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200">
                <span className="text-indigo-700 font-semibold block">Today Target</span>
                <strong className="text-lg text-indigo-900">{selectedProfile.todayTarget}</strong>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="text-emerald-700 font-semibold block">Delivered / New</span>
                <strong className="text-lg text-emerald-900">
                  {selectedProfile.todayDelivered} (+{selectedProfile.rangeNewReviews} range)
                </strong>
              </div>
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                <span className="text-rose-700 font-semibold block">Deleted (Range)</span>
                <strong className="text-lg text-rose-900">{selectedProfile.rangeDeletedReviews}</strong>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-600 font-semibold block">Today Shortfall</span>
                <strong className="text-lg text-slate-900">{selectedProfile.todayShortfall}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-bold uppercase text-slate-600">Date-by-Date History &amp; Rating Changes</h4>
                {selectedProfile.lastRatingDrop && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800">
                    Last Rating Drop: {selectedProfile.lastRatingDrop.changedAtDisplay || selectedProfile.lastRatingDrop.date} ({fmtStar(selectedProfile.lastRatingDrop.previousRating)}★ ➔ {fmtStar(selectedProfile.lastRatingDrop.newRating)}★)
                  </span>
                )}
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2 text-center">Before</th>
                      <th className="p-2 text-center">New</th>
                      <th className="p-2 text-center">Deleted</th>
                      <th className="p-2 text-center">Closing</th>
                      <th className="p-2 text-center">Rating &amp; Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedProfile.history.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center text-slate-400">
                          No historical rows in this range.
                        </td>
                      </tr>
                    ) : (
                      [...selectedProfile.history].reverse().map((h) => (
                        <tr key={h.date}>
                          <td className="p-2 font-bold tabular-nums">{h.date}</td>
                          <td className="p-2 text-center tabular-nums">{h.before}</td>
                          <td className="p-2 text-center text-emerald-700 font-bold tabular-nums">+{h.newReviews}</td>
                          <td className="p-2 text-center text-rose-700 font-bold tabular-nums">
                            {h.deletedReviews > 0 ? `-${h.deletedReviews}` : '0'}
                          </td>
                          <td className="p-2 text-center font-bold tabular-nums">{h.total}</td>
                          <td className="p-2 text-center tabular-nums">
                            <span className="font-bold text-amber-700">{fmtStar(h.rating)}★</span>
                            {Math.abs(h.ratingDelta ?? 0) >= 0.05 && (
                              <div className={`text-[10px] font-bold ${(h.ratingDelta ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                {fmtStar(h.previousRating)}★ ➔ {fmtStar(h.rating)}★ ({fmtDelta(h.ratingDelta)})
                              </div>
                            )}
                            {h.ratingChangedAtDisplay && (
                              <div className="text-[10px] text-slate-500">{h.ratingChangedAtDisplay}</div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedProfile.changeEvents && selectedProfile.changeEvents.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase text-slate-600">Recorded Change &amp; Rating Drop Log</h4>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {selectedProfile.changeEvents.map((ev, idx) => (
                    <div key={`${ev.changedAt}-${idx}`} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className={`font-bold ${ev.changeType === 'rating_drop' || ev.changeType === 'reviews_dropped' ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {ev.changeType === 'rating_drop' && `Rating Dropped (${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★)`}
                          {ev.changeType === 'rating_increase' && `Rating Increased (${fmtStar(ev.previousRating)}★ ➔ ${fmtStar(ev.newRating)}★)`}
                          {ev.changeType === 'reviews_dropped' && `-${ev.deletedCount} Reviews Dropped (${ev.previousTotalReviews} ➔ ${ev.newTotalReviews})`}
                          {ev.changeType === 'baseline_change' && `Baseline Updated (${ev.previousTotalReviews} ➔ ${ev.newTotalReviews})`}
                        </span>
                        <span className="text-slate-500 ml-2">({ev.source || 'sync'})</span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap tabular-nums">
                        {ev.changedAtDisplay || ev.date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
