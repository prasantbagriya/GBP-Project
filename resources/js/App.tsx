/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { 
  Building2, 
  MapPin, 
  LogOut, 
  RefreshCw, 
  FileSpreadsheet, 
  Star, 
  Users, 
  TrendingUp, 
  ExternalLink, 
  AlertCircle,
  MessageSquare,
  Send,
  Sparkles,
  Tag,
  Plus,
  Trash2,
  Edit3,
  Download,
  BarChart3,
  Bot,
  Check,
  Clock,
  Megaphone,
  Briefcase,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  CheckCheck,
  ArrowUpRight,
  Menu,
  X,
  QrCode,
  Share2,
  Power,
  MessageCircle,
  Code,
  Upload,
  Smartphone,
  Target,
  Play,
  Video,
  Bell
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Location, Review, Post, BusinessService, TabType, HubType, AiAutomationRules, PanelUser } from './types';
import { GrowthTools } from './components/GrowthTools';
import { AiRulesSettings } from './components/AiRulesSettings';
import { registerWebPushToken } from './utils/firebasePush';
import { DailyWhatsAppReport } from './components/DailyWhatsAppReport';
import { WebsiteWidget } from './components/WebsiteWidget';
import { MobileBottomNav } from './components/MobileBottomNav';
import { LoginPage } from './components/LoginPage';
import { ReportErrorBoundary } from './components/reports/ReportErrorBoundary';
import { StarDistributionDonut } from './components/reports/StarDistributionDonut';
import { ResponseHealthGauge } from './components/reports/ResponseHealthGauge';
import { AiSentimentTopicsCard } from './components/reports/AiSentimentTopicsCard';
import { InfoTooltip } from './components/InfoTooltip';
import { lazyWithRetry } from './utils/lazyWithRetry';

const DailyReviewTargetPage = lazyWithRetry(() => import('./components/DailyReviewTargetPage').then(m => ({ default: m.DailyReviewTargetPage })));
const TeamManagement = lazyWithRetry(() => import('./components/TeamManagement').then(m => ({ default: m.TeamManagement })));
const ReportsDashboard = lazyWithRetry(() => import('./components/reports/ReportsDashboard').then(m => ({ default: m.ReportsDashboard })));
const DeepAuditReportPage = lazyWithRetry(() => import('./components/reports/DeepAuditReportPage').then(m => ({ default: m.DeepAuditReportPage })));
const FacebookDashboard = lazyWithRetry(() => import('./components/facebook/FacebookDashboard').then(m => ({ default: m.FacebookDashboard })));
const ChatManager = lazyWithRetry(() => import('./components/chat/ChatManager').then(m => ({ default: m.ChatManager })));
const MapRankDashboard = lazyWithRetry(() => import('./components/MapRankDashboard').then(m => ({ default: m.MapRankDashboard })));
import { getBusinessShiftedDate, isTodayBusinessDay as isToday, formatReviewTimestamp, formatLocalDate } from './utils/dateUtils';
import { isItemAllowedForMember } from './utils/profileIsolation';
import { parseStarRating } from './utils/reviewUtils';

export default function App() {
  const [panelUser, setPanelUser] = useState<PanelUser | null>(null);
  const [isCheckingPanelAuth, setIsCheckingPanelAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [activeHub, setActiveHub] = useState<HubType>('reputation');

  // Auto-sync activeHub whenever activeTab changes
  useEffect(() => {
    if (['dashboard', 'posts', 'services', 'growth', 'widget'].includes(activeTab)) {
      setActiveHub('reputation');
    } else if (['chat', 'facebook'].includes(activeTab)) {
      setActiveHub('inbox');
    } else if (['autoreply'].includes(activeTab)) {
      setActiveHub('automation');
    } else if (['reports', 'deepReport', 'whatsappReport', 'reviewTargets', 'sheets'].includes(activeTab)) {
      setActiveHub('reports');
    } else if (['team'].includes(activeTab)) {
      setActiveHub('team');
    }
  }, [activeTab]);
  const [authStatus, setAuthStatus] = useState<boolean | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // PWA Install Prompt State
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(false);
  const [showInstallGuideModal, setShowInstallGuideModal] = useState<boolean>(false);
  
  // Mobile drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Desktop sidebar collapse state (chota / bada toggle)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Header refresh state
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Locations & Selection
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported' | 'error'>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  useEffect(() => {
    if (!panelUser) return;
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      registerWebPushToken(false).then(res => setPushStatus(res.status));
    }
  }, [panelUser]);

  const [fcmBanner, setFcmBanner] = useState<{ title: string; body: string } | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.title) {
        setFcmBanner({ title: detail.title, body: detail.body || '' });
        setTimeout(() => setFcmBanner(null), 12000);
      }
    };
    window.addEventListener('gbp_fcm_message', handler);
    return () => window.removeEventListener('gbp_fcm_message', handler);
  }, []);

  const cleanLocationKey = (k?: string | null): string => {
    if (!k) return '';
    return k.replace(/^accounts\/[^/]+\/locations\//, '').replace(/^locations\//, '').trim();
  };

  const activeLoc = useMemo(() => {
    if (!selectedLocation || locations.length === 0) return locations[0] || null;
    const targetClean = cleanLocationKey(selectedLocation);
    return (
      locations.find(l => {
        if (l.v4Name && l.v4Name === selectedLocation) return true;
        if (l.name === selectedLocation) return true;
        if (l.id && l.id === selectedLocation) return true;
        if (cleanLocationKey(l.v4Name) === targetClean) return true;
        if (cleanLocationKey(l.name) === targetClean) return true;
        if (cleanLocationKey(l.id) === targetClean) return true;
        if (l.storeCode && l.storeCode === targetClean) return true;
        if (l.title && l.title.toLowerCase() === selectedLocation.toLowerCase()) return true;
        return false;
      }) ||
      locations[0] ||
      null
    );
  }, [locations, selectedLocation]);
  
  // Reviews & Replies
  const [reviews, setReviews] = useState<Review[]>([]);
  const [allTimeTotalReviews, setAllTimeTotalReviews] = useState<number | null>(null);
  const [allTimeAverageRating, setAllTimeAverageRating] = useState<number | null>(null);
  const [serverTodayReviewsCount, setServerTodayReviewsCount] = useState<number | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'unreplied' | 'replied' | 'critical' | 'today'>('all');
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [replyingReview, setReplyingReview] = useState<Review | null>(null);
  const [replyText, setReplyText] = useState('');
  const [aiGeneratingReply, setAiGeneratingReply] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Auto-Reply Settings
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoReplyTone, setAutoReplyTone] = useState('Warm & Courteous');
  const [autoReplyPromptInstructions, setAutoReplyPromptInstructions] = useState('Always mention our manager direct contact for ratings below 3 stars.');
  const [autoReplyingAll, setAutoReplyingAll] = useState(false);
  const [autoReplyProgress, setAutoReplyProgress] = useState<{ current: number; total: number } | null>(null);

  // Gemini AI Status & Toggle State
  const [geminiEnabled, setGeminiEnabled] = useState(true);
  const [aiRules, setAiRules] = useState<AiAutomationRules | null>(null);
  const [togglingAi, setTogglingAi] = useState(false);
  const [aiSettingsFeedback, setAiSettingsFeedback] = useState<string | null>(null);

  // Top Navigation Auto-Hide on Scroll
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    if (currentScrollY > 50 && currentScrollY > lastScrollYRef.current) {
      // User is scrolling down past 50px -> hide top header
      setHeaderVisible(false);
    } else {
      // User is scrolling up or at top -> show top header
      setHeaderVisible(true);
    }
    lastScrollYRef.current = currentScrollY;
  };

  // Reports Filter & Export
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [linkedSheet, setLinkedSheet] = useState<{ spreadsheetId: string; spreadsheetUrl: string; title?: string; updated_at?: string; created_at?: string } | null>(null);
  const [loadingSheetInfo, setLoadingSheetInfo] = useState(false);
  const [autoCreatingSheet, setAutoCreatingSheet] = useState(false);
  const [manualSheetInput, setManualSheetInput] = useState('');
  const [showManualSheetInput, setShowManualSheetInput] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Posts
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsNextPageToken, setPostsNextPageToken] = useState<string | null>(null);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [showNewPostModal, setShowNewPostModal] = useState(false);
  const [newPostType, setNewPostType] = useState<'STANDARD' | 'OFFER' | 'EVENT'>('STANDARD');
  const [newPostSummary, setNewPostSummary] = useState('');
  const [newPostCtaType, setNewPostCtaType] = useState<'BOOK' | 'ORDER' | 'SHOP' | 'LEARN_MORE' | 'CALL' | 'SIGN_UP' | 'NONE'>('NONE');
  const [newPostCtaUrl, setNewPostCtaUrl] = useState('');
  const [newPostCoupon, setNewPostCoupon] = useState('');
  const [newPostMediaUrl, setNewPostMediaUrl] = useState('');
  const [generatingAiPost, setGeneratingAiPost] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);

  // Edit & Delete Post States
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [showEditPostModal, setShowEditPostModal] = useState(false);
  const [editPostType, setEditPostType] = useState<'STANDARD' | 'OFFER' | 'EVENT'>('STANDARD');
  const [editPostSummary, setEditPostSummary] = useState('');
  const [editPostCtaType, setEditPostCtaType] = useState<'BOOK' | 'ORDER' | 'SHOP' | 'LEARN_MORE' | 'CALL' | 'SIGN_UP' | 'NONE'>('NONE');
  const [editPostCtaUrl, setEditPostCtaUrl] = useState('');
  const [editPostCoupon, setEditPostCoupon] = useState('');
  const [editPostMediaUrl, setEditPostMediaUrl] = useState('');
  const [updatingPost, setUpdatingPost] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  // Image Upload & Facebook Integration States
  const [uploadingWebp, setUploadingWebp] = useState(false);
  const [showFbImporter, setShowFbImporter] = useState(false);
  const [showEditFbImporter, setShowEditFbImporter] = useState(false);
  const [savedFbPages, setSavedFbPages] = useState<{ name: string; url: string }[]>(() => {
    try {
      const stored = localStorage.getItem('gbp_saved_fb_pages');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [fbPageUrl, setFbPageUrl] = useState(() => {
    try {
      const stored = localStorage.getItem('gbp_active_fb_page_url');
      if (stored) return stored;
    } catch {}
    return '';
  });
  const [tempFbPageInput, setTempFbPageInput] = useState('');
  const [showAddFbPage, setShowAddFbPage] = useState(false);
  const [newFbPageName, setNewFbPageName] = useState('');
  const [newFbPageUrl, setNewFbPageUrl] = useState('');
  const [fbPastedContent, setFbPastedContent] = useState('');
  const [fbExtractionSuccess, setFbExtractionSuccess] = useState<string | null>(null);
  const [extractingFbPost, setExtractingFbPost] = useState(false);
  const createFileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  // Services
  const [services, setServices] = useState<BusinessService[]>([]);
  const [showAddServiceModal, setShowAddServiceModal] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('General');
  const [newServicePrice, setNewServicePrice] = useState('0');
  const [newServicePriceType, setNewServicePriceType] = useState<'FIXED' | 'STARTING_AT' | 'FREE'>('FIXED');
  const [newServiceDesc, setNewServiceDesc] = useState('');

  // Translations
  const t = {
    appName: 'SyncPro Live',
    appSub: 'GBP Automation Suite',
    dashboard: 'Dashboard',
    reviewsReplies: 'Reviews & Replies',
    reportsWeekly: 'Weekly & Reports',
    autoReply: 'AI Auto-Reply',
    profilePosts: 'Profile Posts',
    servicesManager: 'Services Manager',
    growthTools: 'QR & Growth Tools',
    sheetsSync: 'Sheets Sync',
    todayReviews: "Reviews Today",
    avgRating: 'Average Rating',
    replyRate: 'Response Rate',
    monitoringActive: 'Live Monitor Active',
    connectGoogle: 'Connect Google Account',
    disconnect: 'Disconnect Account',
    whatsappReport: 'WhatsApp Report',
    deepReport: 'Deep Audit Report',
    reviewTargets: 'Daily Targets',
    widget: 'Website Widget',
    team: 'Team & Access',
    chat: 'Support Chatbot'
  };

  const checkPanelAuth = async () => {
    // If arriving with a password reset link, do not restore previous session
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('reset_otp') || p.get('otp')) {
        setPanelUser(null);
        setIsCheckingPanelAuth(false);
        return;
      }
    } catch {}

    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          setPanelUser(data.user);
        } else {
          setPanelUser(null);
        }
      } else {
        setPanelUser(null);
      }
    } catch (e) {
      setPanelUser(null);
    } finally {
      setIsCheckingPanelAuth(false);
    }
  };

  const clearGbpAccountState = () => {
    setLocations([]);
    setSelectedLocation(null);
    setReviews([]);
    setAllTimeTotalReviews(null);
    setAllTimeAverageRating(null);
    setServerTodayReviewsCount(null);
    setPosts([]);
    setPostsNextPageToken(null);
    setServices([]);
    setLinkedSheet(null);
    setSpreadsheetId('');
  };

  const handlePanelLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
    } catch (e) {}
    setPanelUser(null);
    setAuthStatus(false);
    setUserEmail(null);
    clearGbpAccountState();
    setActiveTab('dashboard');
  };

  useEffect(() => {
    checkPanelAuth().finally(() => {
      setLoading(false);
    });

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        clearGbpAccountState();
        setAuthStatus(true);
        checkAuth();
      }
    };
    window.addEventListener('message', handleMessage);

    // Detect if already installed / standalone
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
    if (isStandalone) {
      setIsAppInstalled(true);
    }

    // Capture beforeinstallprompt event for PWA
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Strict Profile Sync: When panelUser changes or logs in, immediately refresh Google auth status and authorized locations
  useEffect(() => {
    if (panelUser) {
      setLoading(true);
      clearGbpAccountState();
      fetchAiSettings();
      checkAuth();
    }
  }, [panelUser?.id, panelUser?.role, panelUser?.assigned_wing]);

  const handleInstallAppClick = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choiceResult = await deferredInstallPrompt.userChoice;
        if (choiceResult?.outcome === 'accepted') {
          setIsAppInstalled(true);
        }
        setDeferredInstallPrompt(null);
      } catch (err) {
        setShowInstallGuideModal(true);
      }
    } else {
      setShowInstallGuideModal(true);
    }
  };

  const fetchAiSettings = async (locName?: string | null) => {
    try {
      const targetLoc = locName || selectedLocation || activeLoc?.v4Name || activeLoc?.name;
      const url = targetLoc
        ? `/api/settings/ai-rules?locationName=${encodeURIComponent(targetLoc)}`
        : '/api/settings/ai-rules';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.rules) {
          setAiRules(data.rules);
          if (!targetLoc) {
            setGeminiEnabled(!!data.rules.enabled);
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load AI settings:', e);
    }
  };

  const toggleGeminiAi = async () => {
    setTogglingAi(true);
    setAiSettingsFeedback(null);
    try {
      const newStatus = !geminiEnabled;
      const res = await fetch('/api/settings/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: newStatus })
      });
      const data = await res.json();
      setGeminiEnabled(!!data.enabled);
      setAiSettingsFeedback(data.enabled 
        ? ('Google Gemini AI has been enabled!')
        : ('Google Gemini AI disabled (template fallback active)!')
      );
      setTimeout(() => setAiSettingsFeedback(null), 3500);
    } catch (e) {
      alert('Failed to toggle AI settings');
    } finally {
      setTogglingAi(false);
    }
  };

  const checkAuth = async () => {
    try {
      const res = await fetch('/api/user/status');
      if (res.ok) {
        const data = await res.json();
        setAuthStatus(data.isAuthenticated ?? false);
        if (data.clientId) {
          setClientId(data.clientId);
        }
        setUserEmail(data.userEmail || null);
      } else {
        setAuthStatus(false);
        setUserEmail(null);
      }
      await fetchLocations();
    } catch (err) {
      setAuthStatus(false);
      await fetchLocations();
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async (refresh: boolean = false) => {
    try {
      const res = await fetch(`/api/gbp/locations${refresh ? '?refresh=true' : ''}`);
      if (res.ok) {
        const data = await res.json();
        let locs: Location[] = data.locations || [];

        // Strict Client-Side Filter: If user is a member, strictly isolate to their assigned profile
        if (panelUser && panelUser.role !== 'admin') {
          locs = locs.filter(l => isItemAllowedForMember(l.title || '', l.v4Name || l.name || l.id || '', panelUser));
        }

        setLocations(locs);
        if (locs.length > 0) {
          const targetClean = cleanLocationKey(selectedLocation);
          const currentValid = selectedLocation && locs.find(l => {
            if (l.v4Name && l.v4Name === selectedLocation) return true;
            if (l.name === selectedLocation) return true;
            if (l.id && l.id === selectedLocation) return true;
            if (cleanLocationKey(l.v4Name) === targetClean) return true;
            if (cleanLocationKey(l.name) === targetClean) return true;
            if (cleanLocationKey(l.id) === targetClean) return true;
            if (l.storeCode && l.storeCode === targetClean) return true;
            if (l.title && l.title.toLowerCase() === selectedLocation.toLowerCase()) return true;
            return false;
          });
          const activeItem = currentValid || locs[0];
          const chosenKey = activeItem.v4Name || activeItem.name;
          setSelectedLocation(chosenKey);
          loadAllData(chosenKey, refresh);
        } else {
          setSelectedLocation(null);
          setReviews([]);
          setPosts([]);
          setServices([]);
        }
      } else {
        setLocations([]);
        setSelectedLocation(null);
        setReviews([]);
        setPosts([]);
        setServices([]);
      }
    } catch (err) {
      setLocations([]);
      setSelectedLocation(null);
      setReviews([]);
      setPosts([]);
      setServices([]);
    }
  };

  const handleLocationChange = (newLocationKey: string) => {
    if (!newLocationKey) return;
    setSelectedLocation(newLocationKey);

    // Immediately clear previous profile's data so stale stats never linger
    setReviews([]);
    setAllTimeTotalReviews(null);
    setAllTimeAverageRating(null);
    setServerTodayReviewsCount(null);
    setPosts([]);
    setPostsNextPageToken(null);
    setServices([]);
    setLinkedSheet(null);
    setSpreadsheetId('');

    const targetClean = cleanLocationKey(newLocationKey);
    const matched = locations.find(l => {
      if (l.v4Name && l.v4Name === newLocationKey) return true;
      if (l.name === newLocationKey) return true;
      if (l.id && l.id === newLocationKey) return true;
      if (cleanLocationKey(l.v4Name) === targetClean) return true;
      if (cleanLocationKey(l.name) === targetClean) return true;
      if (cleanLocationKey(l.id) === targetClean) return true;
      if (l.storeCode && l.storeCode === targetClean) return true;
      if (l.title && l.title.toLowerCase() === newLocationKey.toLowerCase()) return true;
      return false;
    });
    const effectiveParam = matched?.v4Name || matched?.name || newLocationKey;
    loadAllData(effectiveParam, false);
  };

  const loadAllData = (locationName?: string | null, refresh: boolean = false) => {
    if (!locationName) {
      setReviews([]);
      setPosts([]);
      setPostsNextPageToken(null);
      setServices([]);
      setLinkedSheet(null);
      setSpreadsheetId('');
      return;
    }
    fetchReviews(locationName, refresh);
    fetchPosts(locationName, refresh);
    fetchServices(locationName, refresh);
    fetchLinkedSheet(locationName);
    fetchAiSettings(locationName);
  };

  const fetchLinkedSheet = async (locName?: string | null) => {
    const target = locName || selectedLocation;
    if (!target) return;
    setLoadingSheetInfo(true);
    try {
      const res = await fetch(`/api/sync/sheets/info?locationName=${encodeURIComponent(target)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.sheet && data.sheet.spreadsheetId) {
          setLinkedSheet(data.sheet);
          setSpreadsheetId(data.sheet.spreadsheetId);
        } else {
          setLinkedSheet(null);
        }
      }
    } catch (e) {
      // ignore
    } finally {
      setLoadingSheetInfo(false);
    }
  };

  const handleAutoCreateSheet = async () => {
    if (!selectedLocation) {
      alert('Please select a business location first.');
      return;
    }
    setAutoCreatingSheet(true);
    setSyncFeedback(null);
    try {
      const res = await fetch('/api/sync/sheets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: selectedLocation,
          locationTitle: activeLoc?.title || 'Google Business Profile'
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.sheet) {
        setLinkedSheet(data.sheet);
        setSpreadsheetId(data.sheet.spreadsheetId);
        setSyncStatus('success');
        setSyncFeedback(data.message || 'Google Sheet permanently connected to your profile!');
        setTimeout(() => setSyncStatus('idle'), 4000);
      } else {
        alert(data.error || 'Failed to create Google Sheet. Please check Google permissions.');
      }
    } catch (e: any) {
      alert(e.message || 'Error creating Google Sheet');
    } finally {
      setAutoCreatingSheet(false);
    }
  };

  const handleLinkExistingSheet = async (idToLink: string) => {
    if (!idToLink.trim()) return;
    setLoadingSheetInfo(true);
    try {
      const res = await fetch('/api/sync/sheets/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: selectedLocation,
          spreadsheetId: idToLink.trim(),
          title: `${activeLoc?.title || 'GBP'} (Connected Sheet)`
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.sheet) {
        setLinkedSheet(data.sheet);
        setSpreadsheetId(data.sheet.spreadsheetId);
        setShowManualSheetInput(false);
        setManualSheetInput('');
        setSyncStatus('success');
        setSyncFeedback('Google Sheet connected permanently!');
        setTimeout(() => setSyncStatus('idle'), 4000);
      } else {
        alert(data.error || 'Failed to connect spreadsheet');
      }
    } catch (e) {
      alert('Failed to connect spreadsheet');
    } finally {
      setLoadingSheetInfo(false);
    }
  };

  const handleDisconnectSheet = async () => {
    if (!confirm('Are you sure you want to disconnect this Google Sheet? You can connect or create another sheet anytime.')) return;
    try {
      await fetch(`/api/sync/sheets/info?locationName=${encodeURIComponent(selectedLocation || '')}&disconnect=true`, { method: 'POST' });
      setLinkedSheet(null);
      setSpreadsheetId('');
      setSyncFeedback('Google Sheet disconnected.');
      setTimeout(() => setSyncFeedback(null), 3000);
    } catch (e) {
      // ignore
    }
  };

  const fetchReviews = async (
    locationName: string,
    refresh: boolean = false,
    continueSync: boolean = false,
    batchCount: number = 0
  ) => {
    if (!locationName) {
      setReviews([]);
      setAllTimeTotalReviews(0);
      setAllTimeAverageRating(0);
      setServerTodayReviewsCount(0);
      return;
    }
    try {
      const qs = new URLSearchParams({ locationName });
      if (refresh) qs.set('refresh', 'true');
      if (continueSync) qs.set('continue_sync', 'true');
      const res = await fetch(`/api/gbp/reviews?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const revList = (data.reviews || []).slice().sort((a: any, b: any) => {
          return new Date(b.createTime || 0).getTime() - new Date(a.createTime || 0).getTime();
        });
        setReviews(revList);
        if (data.todayReviewsCount !== undefined && data.todayReviewsCount !== null) {
          setServerTodayReviewsCount(Number(data.todayReviewsCount));
        }
        if (data.totalReviewCount !== undefined && data.totalReviewCount !== null) {
          setAllTimeTotalReviews(Number(data.totalReviewCount));
        } else {
          setAllTimeTotalReviews(revList.length);
        }
        if (data.averageRating !== undefined && data.averageRating !== null) {
          setAllTimeAverageRating(Number(data.averageRating));
        } else if (revList.length > 0) {
          const totalPoints = revList.reduce((acc: number, r: any) => acc + parseRating(r.starRating), 0);
          setAllTimeAverageRating(Number((totalPoints / revList.length).toFixed(1)));
        } else {
          setAllTimeAverageRating(0);
        }

        // Automatically continue syncing remaining Google review pages in background batches
        if (data.hasMorePages && batchCount < 4) {
          void fetchReviews(locationName, true, true, batchCount + 1);
        }
      } else if (!continueSync) {
        setReviews([]);
        setAllTimeTotalReviews(0);
        setAllTimeAverageRating(0);
        setServerTodayReviewsCount(0);
      }
    } catch (err) {
      if (!continueSync) {
        setReviews([]);
        setAllTimeTotalReviews(0);
        setAllTimeAverageRating(0);
        setServerTodayReviewsCount(0);
      }
    }
  };

  const fetchPosts = async (locationName: string, refresh: boolean = false) => {
    if (!locationName) {
      setPosts([]);
      setPostsNextPageToken(null);
      return;
    }
    setLoadingPosts(true);
    try {
      const res = await fetch(`/api/gbp/posts?locationName=${encodeURIComponent(locationName)}&pageSize=6${refresh ? '&refresh=true' : ''}`);
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts || []);
        setPostsNextPageToken(data.nextPageToken || null);
      } else {
        setPosts([]);
        setPostsNextPageToken(null);
      }
    } catch (err) {
      setPosts([]);
      setPostsNextPageToken(null);
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleLoadMorePosts = async () => {
    if (!selectedLocation || !postsNextPageToken || loadingMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const res = await fetch(`/api/gbp/posts?locationName=${encodeURIComponent(selectedLocation)}&pageSize=6&pageToken=${encodeURIComponent(postsNextPageToken)}`);
      if (res.ok) {
        const data = await res.json();
        const incomingPosts: Post[] = data.posts || [];
        setPosts(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const uniqueNew = incomingPosts.filter(p => !existingIds.has(p.id));
          return [...prev, ...uniqueNew];
        });
        setPostsNextPageToken(data.nextPageToken || null);
      }
    } catch (err) {
      console.error('Failed to load more posts', err);
    } finally {
      setLoadingMorePosts(false);
    }
  };

  const fetchServices = async (locationName: string, refresh: boolean = false) => {
    if (!locationName) {
      setServices([]);
      return;
    }
    try {
      const res = await fetch(`/api/gbp/services?locationName=${encodeURIComponent(locationName)}${refresh ? '&refresh=true' : ''}`);
      if (res.ok) {
        const data = await res.json();
        setServices(data.services || []);
      } else {
        setServices([]);
      }
    } catch (err) {
      setServices([]);
    }
  };

  const handleConnect = async () => {
    // 1. Google Identity Services (GIS) initCodeClient with postmessage
    // Completely bypasses ModSecurity 406 error because authentication happens via GIS popup, avoiding URL queries!
    const effectiveClientId = clientId;
    const gis = (window as any).google?.accounts?.oauth2;

    if (gis && effectiveClientId) {
      try {
        const client = gis.initCodeClient({
          client_id: effectiveClientId,
          scope: 'https://www.googleapis.com/auth/business.manage https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/spreadsheets',
          ux_mode: 'popup',
          prompt: 'select_account consent',
          callback: async (response: any) => {
            if (response.error) {
              console.error('Google Auth Error:', response);
              alert('Google Sign-In failed: ' + response.error);
              return;
            }
            if (response.code) {
              try {
                const exRes = await fetch('/api/gbp/exchange-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ code: response.code })
                });
                const exData = await exRes.json();
                if (exData.success) {
                  clearGbpAccountState();
                  setAuthStatus(true);
                  setUserEmail(exData.userEmail || null);
                  fetchLocations(true);
                  alert(`Google Account (${exData.userEmail || 'Account'}) connected successfully on this device!`);
                } else {
                  alert('Login failed: ' + (exData.error || 'Server error'));
                }
              } catch (err) {
                alert('Connection error exchanging auth code.');
              }
            }
          }
        });
        client.requestCode();
        return;
      } catch (err) {
        console.warn('GIS client initialization error, falling back:', err);
      }
    }

    // 2. Fallback popup if GIS is blocked or loading
    try {
      const res = await fetch('/api/gbp/auth-url');
      const { url } = await res.json();
      if (url) {
        window.open(url, 'google_auth', 'width=600,height=700');
      }
    } catch (e) {
      alert('Error initiating Google Login.');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/logout', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        }
      });
    } catch (e) {}
    setAuthStatus(false);
    setUserEmail(null);
    clearGbpAccountState();
  };

  // Live Background Monitor: Silently check for new incoming reviews and auto-reply every 60 seconds
  useEffect(() => {
    if (!authStatus || !activeLoc) return;

    const locName = activeLoc.v4Name || activeLoc.name;
    if (!locName) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/gbp/reviews/auto-reply-new', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            locationName: locName,
            force: false,
            limit: 5
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.repliedCount > 0) {
            // New incoming review was received and automatically replied to according to profile rules!
            fetchReviews(locName);
          }
        }
      } catch (err) {
        // Silent background execution
      }
    }, 60000); // Poll every 60 seconds

    return () => clearInterval(interval);
  }, [authStatus, activeLoc]);

  // Background Multi-Profile Monitor: Checks all linked branches every 3 minutes
  useEffect(() => {
    if (!authStatus || locations.length <= 1) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/gbp/reviews/auto-reply-new', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            locationName: 'all',
            force: false,
            limit: 3
          })
        });

        if (res.ok) {
          const data = await res.json();
          const targetLoc = activeLoc?.v4Name || activeLoc?.name;
          if (data && data.totalReplied > 0 && targetLoc) {
            fetchReviews(targetLoc);
          }
        }
      } catch (err) {
        // Silent background execution
      }
    }, 180000); // Every 3 minutes

    return () => clearInterval(interval);
  }, [authStatus, locations.length, activeLoc]);


  const parseRating = (val: any): number => {
    return parseStarRating(val);
  };

  const todayReviews = useMemo(() => {
    return reviews
      .filter(r => isToday(r.createTime))
      .sort((a, b) => new Date(b.createTime || 0).getTime() - new Date(a.createTime || 0).getTime());
  }, [reviews]);

  const recentReviewsList = useMemo(() => {
    const sorted = [...reviews].sort(
      (a, b) => new Date(b.createTime || 0).getTime() - new Date(a.createTime || 0).getTime()
    );
    return sorted.slice(0, 6);
  }, [reviews]);

  const effectiveTodayCount = useMemo(() => {
    if (reviews.length > 0) {
      return todayReviews.length;
    }
    return serverTodayReviewsCount ?? 0;
  }, [reviews.length, todayReviews.length, serverTodayReviewsCount]);
  const repliedReviews = useMemo(() => reviews.filter(r => !!r.reviewReply?.comment), [reviews]);
  const pendingReviews = useMemo(() => reviews.filter(r => !r.reviewReply?.comment), [reviews]);

  const avgRating = useMemo(() => {
    if (allTimeAverageRating !== null && allTimeAverageRating !== undefined && !isNaN(allTimeAverageRating)) {
      return Number(allTimeAverageRating).toFixed(1);
    }
    if (reviews.length === 0) return '0.0';
    const total = reviews.reduce((acc, r) => acc + parseRating(r.starRating), 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews, allTimeAverageRating]);

  const totalRatingsCount = useMemo(() => {
    if (allTimeTotalReviews !== null && allTimeTotalReviews !== undefined && allTimeTotalReviews > reviews.length) {
      return allTimeTotalReviews;
    }
    return reviews.length;
  }, [allTimeTotalReviews, reviews.length]);

  const responseRate = useMemo(() => {
    if (reviews.length === 0) return 0;
    return Math.min(100, Math.round((repliedReviews.length / reviews.length) * 100));
  }, [reviews, repliedReviews]);

  const displayedReviews = useMemo(() => {
    let list = reviews;
    if (reviewFilter === 'unreplied') list = pendingReviews;
    else if (reviewFilter === 'replied') list = repliedReviews;
    else if (reviewFilter === 'today') list = todayReviews;
    else if (reviewFilter === 'critical') list = reviews.filter(r => parseRating(r.starRating) <= 3);

    if (starFilter) {
      list = list.filter(r => parseRating(r.starRating) === starFilter);
    }
    return list;
  }, [reviews, reviewFilter, starFilter, pendingReviews, repliedReviews, todayReviews]);

  const ratingDistribution = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach(r => {
      const s = parseRating(r.starRating);
      if (s >= 1 && s <= 5) counts[s] = (counts[s] || 0) + 1;
    });
    return counts;
  }, [reviews]);

  const weeklyDayBreakdown = useMemo(() => {
    const days: { dateLabel: string; dayName: string; total: number; avgRating: number; fiveStars: number; negative: number; replied: number }[] = [];
    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      // 5:00 AM daily cutoff: shift current time so days roll over at 5:00 AM IST
      const shiftedNow = getBusinessShiftedDate(now);
      const d = new Date(shiftedNow.getFullYear(), shiftedNow.getMonth(), shiftedNow.getDate() - i);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 5, 0, 0);
      const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 4, 59, 59, 999);

      const dayReviews = reviews.filter(r => {
        const revTime = new Date(r.createTime).getTime();
        return revTime >= dayStart.getTime() && revTime <= dayEnd.getTime();
      });

      const dayTotal = dayReviews.length;
      const dayFive = dayReviews.filter(r => parseRating(r.starRating) === 5).length;
      const dayNegative = dayReviews.filter(r => parseRating(r.starRating) <= 3).length;
      const dayReplied = dayReviews.filter(r => !!r.reviewReply?.comment).length;
      const dayAvg = dayTotal > 0 ? Number((dayReviews.reduce((sum, r) => sum + parseRating(r.starRating), 0) / dayTotal).toFixed(1)) : 5.0;

      days.push({
        dateLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        dayName: i === 0 ? ('Today') : i === 1 ? ('Yesterday') : d.toLocaleDateString('en-US', { weekday: 'short' }),
        total: dayTotal,
        avgRating: dayAvg,
        fiveStars: dayFive,
        negative: dayNegative,
        replied: dayReplied
      });
    }

    return days;
  }, [reviews]);

  const homeSentimentBreakdown = useMemo(() => {
    let pos = 0;
    let neu = 0;
    let crit = 0;
    const keywordFrequencies: { [word: string]: number } = {};
    const candidateThemes = [
      'Staff', 'Doctor', 'Service', 'Cleanliness', 'Support', 
      'Response', 'Management', 'Quality', 'Environment', 'Facilities', 
      'Teaching', 'Care', 'Treatment', 'Fees', 'Experience'
    ];

    reviews.forEach((r) => {
      const rate = parseStarRating(r?.starRating);

      if (rate >= 4) pos++;
      else if (rate === 3) neu++;
      else crit++;

      const text = (r?.comment || '').toLowerCase();
      candidateThemes.forEach(theme => {
        if (text.includes(theme.toLowerCase())) {
          keywordFrequencies[theme] = (keywordFrequencies[theme] || 0) + 1;
        }
      });
    });

    if (pos + neu + crit === 0) {
      pos = reviews.length > 0 ? Math.round(reviews.length * 0.9) : 25;
      neu = reviews.length > 0 ? Math.round(reviews.length * 0.08) : 2;
      crit = reviews.length > 0 ? Math.max(reviews.length - pos - neu, 0) : 1;
    }

    const sortedKeywords = Object.entries(keywordFrequencies)
      .sort((a, b) => b[1] - a[1])
      .map(entry => entry[0]);

    const finalKeywords = sortedKeywords.length >= 3 
      ? sortedKeywords.slice(0, 6)
      : ['Service Quality', 'Staff Courtesy', 'Prompt Response', 'Cleanliness', 'Trust & Care', 'Management'];

    const total = Math.max(pos + neu + crit, 1);
    const posRatio = pos / total;
    const summary = `Customer feedback indicates ${
      posRatio >= 0.85 
        ? 'overwhelmingly positive brand reputation (>85% positive)' 
        : posRatio >= 0.70 
        ? 'healthy customer satisfaction' 
        : 'areas requiring active review management'
    } with high engagement on key Google Maps search keywords.`;

    return {
      positive: pos,
      neutral: neu,
      critical: crit,
      keywords: finalKeywords,
      summaryText: summary
    };
  }, [reviews]);

  // Reply handlers
  const handleOpenReplyModal = (rev: Review, autoDraft: boolean = false) => {
    setReplyingReview(rev);
    const existing = rev.reviewReply?.comment || '';
    setReplyText(existing);
    if (!existing && autoDraft) {
      handleGenerateAiReply(rev);
    }
  };

  const handleGenerateAiReply = async (rev: Review) => {
    setAiGeneratingReply(true);
    try {
      const res = await fetch('/api/reviews/ai-reply', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          reviewerName: rev.reviewer?.displayName || 'Customer',
          starRating: rev.starRating,
          comment: rev.comment || '',
          tone: aiRules?.tone || autoReplyTone,
          businessName: activeLoc?.title || 'Our Business',
          customInstructions: aiRules?.customInstructions || autoReplyPromptInstructions,
          enforceRules: false
        })
      });
      const data = await res.json();
      if (data.reply) {
        setReplyText(data.reply);
      } else if (data.error) {
        alert(data.error);
      } else {
        alert('Could not generate AI reply. Please check your Gemini connection.');
      }
    } catch (err) {
      console.error('Error generating AI reply:', err);
      alert('Failed to generate AI reply. Please try again.');
    } finally {
      setAiGeneratingReply(false);
    }
  };

  const handleSubmitReply = async () => {
    if (!replyingReview || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await fetch('/api/gbp/reviews/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewId: replyingReview.reviewId,
          reviewName: replyingReview.name,
          locationName: activeLoc?.v4Name || activeLoc?.name,
          comment: replyText
        })
      });
      const data = await res.json();
      if (data.success) {
        // Build a safe reviewReply — Google sometimes returns {} so we fallback to the submitted text
        const updatedReply = {
          comment: data.reviewReply?.comment || replyText,
          updateTime: data.reviewReply?.updateTime || new Date().toISOString()
        };
        setReviews(prev => prev.map(r => r.reviewId === replyingReview.reviewId ? { ...r, reviewReply: updatedReply } : r));
        setReplyingReview(null);
        setReplyText('');
      } else {
        alert(data.error || 'Failed to send reply to Google');
      }
    } catch (err) {
      alert('Failed to send reply to Google');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteReply = async (reviewId: string, reviewName?: string) => {
    if (!confirm('Are you sure you want to delete this reply from Google Business Profile?')) return;
    try {
      await fetch('/api/gbp/reviews/reply', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId, reviewName, locationName: activeLoc?.v4Name || activeLoc?.name })
      });
      setReviews(prev => prev.map(r => {
        if (r.reviewId === reviewId) {
          const copy = { ...r };
          delete copy.reviewReply;
          return copy;
        }
        return r;
      }));
    } catch (e) {
      console.error(e);
    }
  };

  const handlePurgeReview = async (reviewId: string) => {
    if (!confirm('क्या आप इस रिव्यू को सिस्टम से हटाना चाहते हैं? (अगर यह रिव्यू Google पर डिलीट हो चुका है तो यह सिस्टम से तुरंत हट जाएगा)')) return;
    try {
      const res = await fetch('/api/gbp/reviews/cached', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '',
        },
        body: JSON.stringify({ reviewId, locationName: activeLoc?.v4Name || activeLoc?.name })
      });
      if (res.ok) {
        setReviews(prev => prev.filter(r => r.reviewId !== reviewId));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAutoReplyNewReviews = async () => {
    if (!activeLoc) {
      alert('Please select a business profile first.');
      return;
    }

    const locName = activeLoc.v4Name || activeLoc.name;
    const locTitle = activeLoc.title || 'this profile';

    if (pendingReviews.length === 0) {
      alert(`All reviews for "${locTitle}" already have owner replies!`);
      return;
    }

    setAutoReplyingAll(true);
    setAutoReplyProgress({ current: 0, total: pendingReviews.length });

    try {
      const res = await fetch('/api/gbp/reviews/auto-reply-new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: locName,
          force: false
        })
      });

      const data = await res.json();

      if (data.success) {
        if (data.replies && data.replies.length > 0) {
          const repliedMap = new Map();
          data.replies.forEach((rep: any) => {
            repliedMap.set(rep.reviewId, {
              comment: rep.reply,
              updateTime: rep.updateTime || new Date().toISOString()
            });
          });

          setReviews(prev => prev.map(r => {
            if (repliedMap.has(r.reviewId)) {
              return { ...r, reviewReply: repliedMap.get(r.reviewId) };
            }
            return r;
          }));

          setAutoReplyProgress({ current: data.repliedCount, total: data.repliedCount });
          alert(`Success: ${data.message || `Replied to ${data.repliedCount} new review(s) for "${locTitle}"!`}`);
        } else if (data.skippedCount > 0) {
          alert(`Notice: ${data.message || `No reviews were replied to. ${data.skippedCount} review(s) did not match this profile's rules.`}`);
        } else {
          alert(data.message || `No pending reviews waiting for replies on "${locTitle}".`);
        }
      } else {
        if (data.enabled === false) {
          alert(`Auto-Reply is currently DISABLED for "${locTitle}". Please enable it in the Profile AI Rules below and click Save Rules.`);
        } else {
          alert(data.message || 'Auto-reply was unable to complete for this profile.');
        }
      }
    } catch (err: any) {
      alert('Auto-reply failed: ' + (err?.message || 'Network error'));
    } finally {
      setTimeout(() => {
        setAutoReplyingAll(false);
        setAutoReplyProgress(null);
      }, 500);
    }
  };

  const handleAutoReplyAllPending = handleAutoReplyNewReviews;

  const handleAutoReplyAllProfiles = async () => {
    setAutoReplyingAll(true);
    setAutoReplyProgress({ current: 0, total: 10 });

    try {
      const res = await fetch('/api/gbp/reviews/auto-reply-new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: 'all',
          force: false
        })
      });

      const data = await res.json();
      if (data.success) {
        // Refresh reviews for current active location if any
        if (activeLoc) {
          fetchReviews(activeLoc.v4Name || activeLoc.name);
        }
        setAutoReplyProgress({ current: data.totalReplied || 0, total: data.totalReplied || 0 });
        alert(`Success: ${data.message || `Auto-replied across all profiles! Total replied: ${data.totalReplied || 0}`}`);
      } else {
        alert(data.message || 'Auto-reply was unable to complete across all profiles.');
      }
    } catch (err: any) {
      alert('Auto-reply for all profiles failed: ' + (err?.message || 'Network error'));
    } finally {
      setTimeout(() => {
        setAutoReplyingAll(false);
        setAutoReplyProgress(null);
      }, 500);
    }
  };

  const tryCompressImageToBlob = async (file: File): Promise<{ blob: Blob; mime: string } | null> => {
    return new Promise((resolve) => {
      if (file.type === 'image/svg+xml') {
        resolve(null);
        return;
      }

      const img = new Image();
      let objectUrl = '';
      try {
        objectUrl = URL.createObjectURL(file);
      } catch {
        resolve(null);
        return;
      }

      const cleanup = () => {
        try {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        } catch {}
      };

      img.onload = () => {
        try {
          const maxDim = 1600;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;

          if (!width || !height) {
            cleanup();
            resolve(null);
            return;
          }

          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cleanup();
            resolve(null);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          cleanup();

          // Try exporting to WebP first
          canvas.toBlob(
            (webpBlob) => {
              if (webpBlob && webpBlob.size > 0) {
                resolve({ blob: webpBlob, mime: 'image/webp' });
              } else {
                // Fallback to JPEG if WebP is unsupported or failed in this browser
                canvas.toBlob(
                  (jpegBlob) => {
                    if (jpegBlob && jpegBlob.size > 0) {
                      resolve({ blob: jpegBlob, mime: 'image/jpeg' });
                    } else {
                      resolve(null);
                    }
                  },
                  'image/jpeg',
                  0.85
                );
              }
            },
            'image/webp',
            0.82
          );
        } catch {
          cleanup();
          resolve(null);
        }
      };

      img.onerror = () => {
        cleanup();
        resolve(null);
      };

      img.src = objectUrl;
    });
  };

  const isPlayableVideoUrl = (url?: string): boolean => {
    if (!url) return false;
    return /\.(mp4|mov|webm|avi|m4v|3gp|mkv|wmv)(\?.*)?$/i.test(url) || url.startsWith('blob:') || url.startsWith('data:video/');
  };

  const isVideoMedia = (url?: string, format?: string): boolean => {
    if (format === 'VIDEO') return true;
    if (!url) return false;
    return isPlayableVideoUrl(url);
  };

  const uploadMediaToServer = async (file: File): Promise<string> => {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|avi|m4v|3gp|mkv|wmv)$/i.test(file.name);

    // If it's a video, upload directly via FormData (skip image canvas compression)
    if (isVideo) {
      const formData = new FormData();
      formData.append('image', file, file.name);

      const res = await fetch('/api/gbp/posts/upload-image', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: formData,
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {}

      if (res.ok && data?.success && data?.url) {
        return data.url;
      }

      const errMsg = data?.error || data?.message || (data?.errors ? Object.values(data.errors).flat().join(', ') : '') || `Server error (${res.status})`;
      throw new Error(errMsg);
    }

    // Otherwise, attempt client-side image compression
    const compressed = await tryCompressImageToBlob(file);

    const formData = new FormData();
    if (compressed && compressed.blob) {
      const ext = compressed.mime === 'image/webp' ? 'webp' : 'jpg';
      formData.append('image', compressed.blob, `photo.${ext}`);
    } else {
      formData.append('image', file, file.name);
    }

    let firstErrorMsg = '';
    try {
      const res = await fetch('/api/gbp/posts/upload-image', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: formData,
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {}

      if (res.ok && data?.success && data?.url) {
        return data.url;
      }

      firstErrorMsg = data?.error || data?.message || (data?.errors ? Object.values(data.errors).flat().join(', ') : '') || `Server error (${res.status})`;
    } catch (err: any) {
      firstErrorMsg = err?.message || 'Network error during upload';
    }

    // Step 3: Base64 JSON fallback if multipart was rejected by server limits or network
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(compressed?.blob || file);
      });

      const res = await fetch('/api/gbp/posts/upload-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          image_base64: base64Data,
          filename: file.name,
        }),
      });

      let data: any = null;
      try {
        data = await res.json();
      } catch {}

      if (res.ok && data?.success && data?.url) {
        return data.url;
      }

      const errMsg = data?.error || data?.message || firstErrorMsg || 'Upload failed';
      throw new Error(errMsg);
    } catch (fallbackErr: any) {
      throw new Error(fallbackErr?.message || firstErrorMsg || 'Failed to upload photo');
    }
  };

  const handleImageFilePicked = async (file: File, isEdit: boolean) => {
    if (!file) return;
    setUploadingWebp(true);
    try {
      const uploadedUrl = await uploadMediaToServer(file);
      if (isEdit) {
        setEditPostMediaUrl(uploadedUrl);
      } else {
        setNewPostMediaUrl(uploadedUrl);
      }
    } catch (err: any) {
      alert(err?.message || 'Error uploading media file');
    } finally {
      setUploadingWebp(false);
      if (createFileInputRef.current) createFileInputRef.current.value = '';
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  };

  const handleSelectFbPage = (url: string) => {
    setFbPageUrl(url);
    setTempFbPageInput(url);
    try {
      localStorage.setItem('gbp_active_fb_page_url', url);
    } catch {}
  };

  const handleAddFbPage = () => {
    let cleanUrl = newFbPageUrl.trim();
    if (!cleanUrl) return;
    if (!cleanUrl.startsWith('http')) {
      cleanUrl = 'https://' + cleanUrl;
    }
    const derivedName = cleanUrl.replace(/https?:\/\/(www\.)?facebook\.com\/?/i, '').replace(/[\/\?].*$/, '');
    const name = newFbPageName.trim() || derivedName || 'Facebook Page';

    const exists = savedFbPages.some(p => p.url.toLowerCase() === cleanUrl.toLowerCase());
    let updated = savedFbPages;
    if (!exists) {
      updated = [...savedFbPages, { name, url: cleanUrl }];
      setSavedFbPages(updated);
      try {
        localStorage.setItem('gbp_saved_fb_pages', JSON.stringify(updated));
      } catch {}
    }
    handleSelectFbPage(cleanUrl);
    setNewFbPageName('');
    setNewFbPageUrl('');
    setShowAddFbPage(false);
  };

  const handleRemoveFbPage = (urlToRemove: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const updated = savedFbPages.filter(p => p.url !== urlToRemove);
    setSavedFbPages(updated);
    try {
      localStorage.setItem('gbp_saved_fb_pages', JSON.stringify(updated));
    } catch {}
    if (fbPageUrl === urlToRemove && updated.length > 0) {
      handleSelectFbPage(updated[0].url);
    }
  };

  const handleExtractFbPost = async (isEdit: boolean = false, andAiGenerate: boolean = false) => {
    const raw = fbPastedContent.trim();
    if (!raw) return;

    setExtractingFbPost(true);
    setFbExtractionSuccess(null);

    let extractedPhotoUrl = '';
    let extractedText = '';
    let rewrittenText = '';

    // 1. Call backend server link extractor to fetch OpenGraph post metadata, rewrite to Google format, and download photo
    try {
      const res = await fetch('/api/gbp/posts/extract-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ 
          content: raw,
          fbPageUrl: fbPageUrl || undefined,
          aiRewrite: andAiGenerate,
          businessName: activeLoc?.title || 'Our Business',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          if (data.mediaUrl) extractedPhotoUrl = data.mediaUrl;
          if (data.caption) extractedText = data.caption;
          if (data.rewrittenCaption) rewrittenText = data.rewrittenCaption;
        } else if (data.error) {
          console.warn('Backend extract message:', data.error);
        }
      }
    } catch (e) {
      console.warn('Backend post link extraction error, falling back to local regex', e);
    }

    // 2. Local fallback and user-pasted text preservation
    if (!extractedPhotoUrl) {
      const imgMatch = raw.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (imgMatch && imgMatch[1]) {
        extractedPhotoUrl = imgMatch[1];
      } else {
        const urlRegex = /(https?:\/\/[^\s"'<>]+(?:\.(?:jpg|jpeg|png|webp|gif|mp4|mov)|fbcdn\.net[^\s"'<>]*|fbsbx\.com[^\s"'<>]*))/i;
        const urlMatch = raw.match(urlRegex);
        if (urlMatch && urlMatch[1]) {
          extractedPhotoUrl = urlMatch[1];
        }
      }
    }

    // Check if user typed or pasted a longer text directly in the input box
    let localPastedText = raw;
    if (extractedPhotoUrl) {
      localPastedText = localPastedText.replace(extractedPhotoUrl, '');
    }
    localPastedText = localPastedText
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/[^\s"'<>]+/gi, '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();

    if (localPastedText && localPastedText.length >= 25) {
      // If local pasted text is longer than extracted text or extracted text was truncated
      if (!extractedText || localPastedText.length > extractedText.length || /(?:\.\.\.|…|\bSee [Mm]ore)\s*$/.test(extractedText)) {
        extractedText = localPastedText;
      }
    } else if (!extractedText && localPastedText && !/^https?:\/\/[^\s]+$/i.test(localPastedText)) {
      extractedText = localPastedText;
    }

    const finalText = rewrittenText || extractedText;

    // 3. Populate post fields: caption -> Summary text, photo -> Media URL upload
    if (extractedPhotoUrl) {
      if (isEdit) {
        setEditPostMediaUrl(extractedPhotoUrl);
      } else {
        setNewPostMediaUrl(extractedPhotoUrl);
      }
    }

    if (finalText) {
      if (isEdit) {
        setEditPostSummary(finalText);
      } else {
        setNewPostSummary(finalText);
      }
    }

    setExtractingFbPost(false);

    if (extractedPhotoUrl || finalText) {
      setFbExtractionSuccess(
        andAiGenerate
          ? `✓ AI Post created with photo & caption!`
          : `✓ Extracted: ${extractedPhotoUrl ? 'Photo loaded ' : ''}${finalText ? '• Full caption loaded' : ''}`
      );
    } else {
      setFbExtractionSuccess(`⚠️ Could not extract photo or text from link. Please check link or paste caption manually.`);
    }

    setTimeout(() => setFbExtractionSuccess(null), 6000);
    setFbPastedContent('');

    // 4. Trigger AI rewrite fallback if requested but backend didn't return rewrittenCaption
    if (andAiGenerate && !rewrittenText && (extractedText || extractedPhotoUrl)) {
      handleAiPostAction(isEdit, extractedText, extractedPhotoUrl);
    }
  };

  const handleAiPostAction = async (isEdit: boolean = false, overrideText?: string, overrideMediaUrl?: string) => {
    const currentText = overrideText !== undefined ? overrideText : (isEdit ? editPostSummary : newPostSummary);
    const currentMedia = overrideMediaUrl !== undefined ? overrideMediaUrl : (isEdit ? editPostMediaUrl : newPostMediaUrl);
    const currentType = isEdit ? editPostType : newPostType;
    setGeneratingAiPost(true);
    try {
      const res = await fetch('/api/gbp/posts/ai-post', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          topicType: currentType,
          businessName: activeLoc?.title || 'Our Business',
          promptTopic: 'Special Update',
          existingText: (currentText || '').trim(),
          mediaUrl: currentMedia || undefined,
        }),
      });
      const data = await res.json();
      if (data.content) {
        if (isEdit) {
          setEditPostSummary(data.content);
        } else {
          setNewPostSummary(data.content);
        }
      } else if (data.error) {
        alert(data.error);
      }
    } catch (err) {
      console.error('AI Post Generation error:', err);
      alert('Failed to generate AI post. Please try again.');
    } finally {
      setGeneratingAiPost(false);
    }
  };

  const handleCreatePost = async () => {
    if (!newPostSummary.trim()) return alert('Please enter post text');
    if (!activeLoc?.name) return alert('No active Google location selected');
    setCreatingPost(true);
    try {
      const res = await fetch('/api/gbp/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: activeLoc?.name,
          topicType: newPostType,
          summary: newPostSummary,
          callToAction: (newPostCtaType && newPostCtaType !== 'NONE') ? {
            actionType: newPostCtaType,
            url: newPostCtaType === 'CALL' ? undefined : (newPostCtaUrl.trim() || undefined)
          } : undefined,
          mediaUrl: newPostMediaUrl || undefined,
          offer: newPostType === 'OFFER' && newPostCoupon ? { couponCode: newPostCoupon } : undefined
        })
      });
      const data = await res.json();
      if (data.success && data.post) {
        setPosts(prev => [data.post, ...prev]);
        setShowNewPostModal(false);
        setNewPostSummary('');
      } else {
        alert(data.error || 'Failed to publish post to Google');
      }
    } catch (e) {
      alert('Error publishing post to Google');
    } finally {
      setCreatingPost(false);
    }
  };

  const openEditPostModal = (post: Post) => {
    setEditingPost(post);
    setEditPostType(post.topicType || 'STANDARD');
    setEditPostSummary(post.summary || '');
    setEditPostCtaType(post.callToAction?.actionType || (post.callToAction?.url ? 'LEARN_MORE' : 'NONE'));
    setEditPostCtaUrl(post.callToAction?.url || '');
    setEditPostCoupon(post.offer?.couponCode || '');
    setEditPostMediaUrl(post.mediaUrl || '');
    setShowEditPostModal(true);
  };

  const handleUpdatePost = async () => {
    if (!editingPost) return;
    if (!editPostSummary.trim()) return alert('Please enter post text');
    setUpdatingPost(true);
    try {
      const res = await fetch('/api/gbp/posts/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: editingPost.id,
          locationName: activeLoc?.name || selectedLocation,
          topicType: editPostType,
          summary: editPostSummary,
          callToAction: (editPostCtaType && editPostCtaType !== 'NONE') ? {
            actionType: editPostCtaType,
            url: editPostCtaType === 'CALL' ? undefined : (editPostCtaUrl.trim() || undefined)
          } : undefined,
          mediaUrl: editPostMediaUrl || undefined,
          offer: editPostType === 'OFFER' && editPostCoupon ? { couponCode: editPostCoupon } : undefined
        })
      });
      const data = await res.json();
      if (data.success && data.post) {
        setPosts(prev => prev.map(p => p.id === editingPost.id ? { ...p, ...data.post } : p));
        setShowEditPostModal(false);
        setEditingPost(null);
      } else {
        alert(data.error || 'Failed to update post on Google');
      }
    } catch (e) {
      alert('Error updating post on Google');
    } finally {
      setUpdatingPost(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post from Google Search and Maps? This cannot be undone.')) return;
    setDeletingPostId(postId);
    try {
      const res = await fetch('/api/gbp/posts/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId,
          locationName: activeLoc?.name || selectedLocation
        })
      });
      const data = await res.json();
      if (data.success) {
        setPosts(prev => prev.filter(p => p.id !== postId));
      } else {
        alert(data.error || 'Failed to delete post from Google');
      }
    } catch (e) {
      alert('Error deleting post from Google');
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleAddService = async () => {
    if (!newServiceName.trim()) return alert('Please enter service name');
    if (!activeLoc?.name) return alert('No active Google location selected');
    try {
      const res = await fetch('/api/gbp/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: activeLoc?.name,
          category: newServiceCategory,
          name: newServiceName,
          price: Number(newServicePrice) || 0,
          priceType: newServicePriceType,
          currency: 'INR',
          description: newServiceDesc
        })
      });
      const data = await res.json();
      if (data.success && data.service) {
        setServices(prev => [...prev, data.service]);
        setShowAddServiceModal(false);
        setNewServiceName('');
        setNewServiceDesc('');
      } else {
        alert(data.error || 'Failed to add service on Google');
      }
    } catch (e) {
      alert('Failed to add service on Google');
    }
  };

  const handleSyncToSheets = async (customReport: boolean = false) => {
    const targetSheetId = spreadsheetId.trim() || linkedSheet?.spreadsheetId;
    if (!targetSheetId) {
      alert('Please connect or create your Google Sheet first.');
      return;
    }
    setSyncStatus('syncing');
    setSyncFeedback('Exporting data to your Google Sheet...');

    let dataToExport: (string | number)[][] = [];
    const sheetTitle = customReport ? 'GBP_Analytics_Report' : 'Reviews_Log';

    if (customReport) {
      dataToExport = [
        ['GOOGLE BUSINESS PROFILE - PERFORMANCE & REVIEWS REPORT'],
        ['Generated At', new Date().toLocaleString()],
        ['Profile Name', activeLoc?.title || 'Google Business Profile'],
        [''],
        ['SUMMARY METRICS', 'VALUE'],
        ['Total Reviews Count', reviews.length],
        ['Today Reviews Count', todayReviews.length],
        ['Average Star Rating', avgRating],
        ['Response Rate (%)', `${responseRate}%`],
        ['Total Replied Reviews', repliedReviews.length],
        ['Total Pending Reviews', pendingReviews.length],
        [''],
        ['WEEKLY REVIEW BREAKDOWN (DAY BY DAY)'],
        ['Day', 'Date', 'Total Reviews', '5 Stars', 'Negative (<=3)', 'Avg Rating', 'Replied']
      ];

      weeklyDayBreakdown.forEach(day => {
        dataToExport.push([day.dayName, day.dateLabel, day.total, day.fiveStars, day.negative, day.avgRating, day.replied]);
      });

      dataToExport.push(['']);
      dataToExport.push(['DETAILED REVIEWS & REPLIES LOG']);
      dataToExport.push(['Review ID', 'Date & Time', 'Reviewer', 'Rating', 'Customer Comment', 'Owner Reply', 'Reply Date']);

      reviews.forEach(r => {
        dataToExport.push([
          r.reviewId,
          new Date(r.createTime).toLocaleString(),
          r.reviewer.displayName,
          parseRating(r.starRating),
          r.comment || '',
          r.reviewReply?.comment || '(Pending)',
          r.reviewReply?.updateTime ? new Date(r.reviewReply.updateTime).toLocaleString() : ''
        ]);
      });
    } else {
      const headers = ['Review ID', 'Reviewer Name', 'Star Rating', 'Review Comment', 'Date & Time', 'Owner Reply', 'Reply Time'];
      const rows = reviews.map(r => [
        r.reviewId,
        r.reviewer.displayName,
        parseRating(r.starRating),
        r.comment || '',
        new Date(r.createTime).toLocaleString(),
        r.reviewReply?.comment || '(Not Replied)',
        r.reviewReply?.updateTime ? new Date(r.reviewReply.updateTime).toLocaleString() : '-'
      ]);
      dataToExport = [headers, ...rows];
    }

    try {
      const res = await fetch('/api/sync/sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: selectedLocation,
          spreadsheetId: targetSheetId,
          data: dataToExport,
          sheetTitle
        })
      });
      const resData = await res.json();
      if (res.ok) {
        setSyncStatus('success');
        setSyncFeedback(`Exported rows to ${resData.range || 'sheet'}!`);
        setTimeout(() => setSyncStatus('idle'), 4000);
      } else {
        setSyncStatus('error');
        setSyncFeedback(resData.error || 'Failed to sync to Google Sheets.');
      }
    } catch (err: any) {
      setSyncStatus('error');
      setSyncFeedback(err.message || 'Sync failed');
    }
  };

  const handleDownloadCsv = () => {
    const headers = ['Review ID', 'Reviewer', 'Rating', 'Date', 'Customer Comment', 'Owner Reply', 'Reply Date'];
    const rows = reviews.map(r => [
      `"${r.reviewId}"`,
      `"${r.reviewer.displayName.replace(/"/g, '""')}"`,
      parseRating(r.starRating),
      `"${new Date(r.createTime).toLocaleDateString()}"`,
      `"${(r.comment || '').replace(/"/g, '""')}"`,
      `"${(r.reviewReply?.comment || '').replace(/"/g, '""')}"`,
      `"${r.reviewReply?.updateTime ? new Date(r.reviewReply.updateTime).toLocaleDateString() : ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `GBP_Reviews_${formatLocalDate(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isCheckingPanelAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-500" />
          <p className="text-slate-400 text-sm font-medium">Securing session...</p>
        </div>
      </div>
    );
  }

  if (!panelUser) {
    return (
      <LoginPage
        onLoginSuccess={(user) => {
          setPanelUser(user);
          fetchLocations(true);
          try {
            if (window.location.search) {
              window.history.replaceState({}, document.title, '/dashboard');
            }
          } catch {}
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-slate-500 text-sm font-medium">Loading Google Business Profile Suite...</p>
        </div>
      </div>
    );
  }

  // Contextual Sub-Items Grouped by Hub (4-Hub Unified Architecture)
  const hubConfig: Record<HubType, {
    title: string;
    subtitle: string;
    items: { id: TabType; label: string; icon: React.ReactElement; badge?: number | string }[];
  }> = {
    reputation: {
      title: 'Reputation & GBP',
      subtitle: '',
      items: [
        { id: 'dashboard', label: 'Overview & KPIs', icon: <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" /> },
        { id: 'reviews', label: 'Reviews & Replies', icon: <MessageSquare className="w-4 h-4 text-slate-600 shrink-0" />, badge: pendingReviews.length || undefined },
        { id: 'posts', label: 'GBP Post Studio', icon: <Megaphone className="w-4 h-4 text-slate-600 shrink-0" /> },
        { id: 'services', label: 'Services & Menu', icon: <Briefcase className="w-4 h-4 text-slate-600 shrink-0" /> },
        { id: 'growth', label: 'Growth Tools (QR)', icon: <QrCode className="w-4 h-4 text-slate-600 shrink-0" /> },
        { id: 'widget', label: 'Website Review Badge', icon: <Code className="w-4 h-4 text-indigo-500 shrink-0" /> },
      ]
    },
    inbox: {
      title: 'Omnichannel Inbox',
      subtitle: '',
      items: [
        { id: 'chat', label: 'Support Live Chat', icon: <Bot className="w-4 h-4 text-indigo-600 shrink-0" /> },
        { id: 'facebook', label: 'Meta / Facebook Suite', icon: <Share2 className="w-4 h-4 text-indigo-600 shrink-0" /> },
        { id: 'reviews', label: 'Google Reviews Moderation', icon: <MessageSquare className="w-4 h-4 text-slate-600 shrink-0" />, badge: pendingReviews.length || undefined },
      ]
    },
    automation: {
      title: 'Automation Studio',
      subtitle: '',
      items: [
        { id: 'autoreply', label: 'AI Auto-Reply Rules', icon: <Sparkles className="w-4 h-4 text-amber-500 shrink-0" /> },
        { id: 'chat', label: 'Visual Chatbot Flows', icon: <Bot className="w-4 h-4 text-indigo-600 shrink-0" /> },
      ]
    },
    reports: {
      title: 'Analytics & Reports',
      subtitle: '',
      items: [
        { id: 'reports', label: 'Executive Analytics', icon: <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" /> },
        { id: 'deepReport', label: 'Deep Audit & Deleted Log', icon: <BarChart3 className="w-4 h-4 text-rose-600 shrink-0" /> },
        { id: 'maprank', label: 'MapRank Pro (Local SEO)', icon: <MapPin className="w-4 h-4 text-rose-500 shrink-0" /> },
        { id: 'reviewTargets', label: 'Daily Review Targets', icon: <Target className="w-4 h-4 text-indigo-500 shrink-0" /> },
        { id: 'whatsappReport', label: 'WhatsApp Daily Digest', icon: <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" /> },
        { id: 'sheets', label: 'Google Sheets 2-Way Sync', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" /> },
      ]
    },
    team: {
      title: 'Administration',
      subtitle: '',
      items: [
        { id: 'team', label: 'Team & Role Access', icon: <Users className="w-4 h-4 text-slate-700 shrink-0" /> },
      ]
    }
  };

  return (
    <div className="flex bg-slate-50 min-h-screen w-full text-slate-900 font-sans overflow-x-hidden">
      {/* ========================================================================= */}
      {/* TIER 1: 64px SLIM ICON RAIL */}
      {/* ========================================================================= */}
      <aside className="hidden md:flex w-16 bg-neutral-900 text-neutral-400 h-screen flex-col items-center py-4 justify-between sticky top-0 z-30 shrink-0 select-none border-r border-neutral-800">
        <div className="space-y-4 flex flex-col items-center w-full">
          {/* App Brand Mark */}
          <div 
            onClick={() => { setActiveHub('reputation'); setActiveTab('dashboard'); }}
            className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-medium text-base cursor-pointer hover:bg-indigo-700 transition-colors"
            title={`${t.appName} - Dashboard`}
          >
            P
          </div>

          {/* Hub Switcher Rail Icons */}
          <nav className="space-y-2 flex flex-col items-center w-full px-2">
            {/* Hub 1: Reputation */}
            <button
              type="button"
              onClick={() => {
                setActiveHub('reputation');
                if (!['dashboard', 'reviews', 'posts', 'services', 'growth', 'widget'].includes(activeTab)) {
                  setActiveTab('dashboard');
                }
                if (sidebarCollapsed) setSidebarCollapsed(false);
              }}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                activeHub === 'reputation' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Reputation & Local SEO (Google Business)"
            >
              <Star className="w-5 h-5" />
              <span className="sr-only">Reputation</span>
            </button>

            {/* Hub 2: Omnichannel Inbox */}
            <button
              type="button"
              onClick={() => {
                setActiveHub('inbox');
                if (!['chat', 'facebook'].includes(activeTab)) {
                  setActiveTab('chat');
                }
                if (sidebarCollapsed) setSidebarCollapsed(false);
              }}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                activeHub === 'inbox' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Omnichannel Inbox (Live Chat, Meta, Google)"
            >
              <MessageSquare className="w-5 h-5" />
              {pendingReviews.length > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-neutral-900" />
              )}
              <span className="sr-only">Inbox</span>
            </button>

            {/* Hub 3: Automation Studio */}
            <button
              type="button"
              onClick={() => {
                setActiveHub('automation');
                if (!['autoreply'].includes(activeTab)) {
                  setActiveTab('autoreply');
                }
                if (sidebarCollapsed) setSidebarCollapsed(false);
              }}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                activeHub === 'automation' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Automation & AI Flow Studio"
            >
              <Bot className="w-5 h-5" />
              <span className="sr-only">Automation</span>
            </button>

            {/* Hub 4: Intelligence & Reports */}
            <button
              type="button"
              onClick={() => {
                setActiveHub('reports');
                if (!['reports', 'deepReport', 'whatsappReport', 'reviewTargets', 'sheets'].includes(activeTab)) {
                  setActiveTab('reports');
                }
                if (sidebarCollapsed) setSidebarCollapsed(false);
              }}
              className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                activeHub === 'reports' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
              title="Intelligence, Target Streaks & WhatsApp Digest"
            >
              <TrendingUp className="w-5 h-5" />
              <span className="sr-only">Reports</span>
            </button>

            {/* Hub 5: Team Management (Admin Only) */}
            {panelUser?.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setActiveHub('team');
                  setActiveTab('team');
                  if (sidebarCollapsed) setSidebarCollapsed(false);
                }}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer relative ${
                  activeHub === 'team' 
                    ? 'bg-indigo-600 text-white' 
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
                title="Team Management & Access"
              >
                <Users className="w-5 h-5" />
                <span className="sr-only">Team</span>
              </button>
            )}
          </nav>
        </div>

        {/* Bottom Actions on Rail */}
        <div className="space-y-3 flex flex-col items-center w-full px-2">
          {!isAppInstalled && (
            <button
              type="button"
              onClick={handleInstallAppClick}
              className="w-10 h-10 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              title="Install Progressive Web App"
            >
              <Smartphone className="w-4.5 h-4.5" />
            </button>
          )}

          {/* User Profile Avatar */}
          {panelUser && (
            <div 
              onClick={() => {
                if (panelUser?.role === 'admin') {
                  setActiveHub('team');
                  setActiveTab('team');
                }
              }}
              className="w-8 h-8 rounded-md bg-neutral-800 text-neutral-200 border border-neutral-700 font-medium text-xs flex items-center justify-center cursor-pointer hover:bg-neutral-700 transition-colors"
              title={`${panelUser.name} (${panelUser.role})${panelUser.assigned_wing ? ` • Wing: ${panelUser.assigned_wing}` : ''}`}
            >
              {(panelUser.name || 'U').charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* TIER 2: 224px CONTEXTUAL SUB-DRAWER (Collapsible) */}
      {/* ========================================================================= */}
      <aside className={`hidden md:flex ${
        sidebarCollapsed ? 'w-0 p-0 border-none opacity-0 overflow-hidden' : 'w-56 p-3.5 border-r border-slate-200 opacity-100'
      } bg-white h-screen flex-col justify-between sticky top-0 overflow-y-auto sidebar-scroll z-20 shrink-0 transition-all duration-200 ease-in-out`}>
        <div className="space-y-4">
          {/* Sub-Drawer Header with Collapse Button */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-900 block truncate">
              {hubConfig[activeHub]?.title || 'Workspace'}
            </span>
            <button
              onClick={() => setSidebarCollapsed(true)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              title="Collapse sub-panel"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Location Selector (Compact) */}
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1 flex items-center justify-between">
              <span>Business profile</span>
              <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-bold">{locations.length}</span>
            </div>
            <select 
              value={activeLoc ? (activeLoc.v4Name || activeLoc.name) : (selectedLocation || '')}
              onChange={(e) => handleLocationChange(e.target.value)}
              className="w-full text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg p-2 text-slate-900 outline-none focus:border-indigo-600 cursor-pointer transition-colors shadow-2xs"
            >
              {locations.length === 0 ? (
                <option value="">{authStatus ? ('No locations found') : ('Connect Google')}</option>
              ) : (
                locations.map(loc => {
                  const val = loc.v4Name || loc.name;
                  return (
                    <option key={val} value={val}>
                      {loc.title} {loc.storeCode ? `(${loc.storeCode})` : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* Context Sub-Items Navigation */}
          <nav className="space-y-0.5 pt-1">
            {hubConfig[activeHub]?.items.map(item => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  activeTab === item.id 
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold shadow-2xs' 
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 tabular-nums font-bold ${
                    typeof item.badge === 'number' ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Footer Channel Status & Google Auth */}
        <div className="mt-auto space-y-2.5 pt-3 border-t border-slate-200 text-xs">

          {panelUser?.role === 'admin' ? (
            authStatus ? (
              <button 
                onClick={handleLogout} 
                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title={t.disconnect}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.disconnect}</span>
              </button>
            ) : (
              <button
                onClick={handleConnect}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2 rounded-lg text-xs transition-colors flex items-center justify-center gap-2"
                title={t.connectGoogle}
              >
                <img src="https://www.google.com/favicon.ico" className="w-3.5 h-3.5 invert brightness-200" alt="" />
                <span>{t.connectGoogle}</span>
              </button>
            )
          ) : (
            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-500 text-center shadow-2xs">
              <span className="font-bold text-slate-900 block truncate">{panelUser?.name}</span>
              <span className="text-[10px] text-emerald-700 font-semibold">Connected via admin</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Off-Canvas Drawer Overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div 
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl p-6 flex flex-col z-10 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center text-white font-bold">G</div>
                  <span className="font-bold text-slate-800 text-base">{t.appName}</span>
                </div>
                <button 
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobile Profile Switcher */}
              <div className="mb-4">
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  {'Select Location'}
                </label>
                <select 
                  value={activeLoc ? (activeLoc.v4Name || activeLoc.name) : (selectedLocation || '')}
                  onChange={(e) => {
                    handleLocationChange(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md p-2 text-slate-700 outline-none cursor-pointer"
                >
                  {locations.length === 0 ? (
                    <option value="">{authStatus ? ('No locations found') : ('Connect Google')}</option>
                  ) : (
                    locations.map(loc => {
                      const val = loc.v4Name || loc.name;
                      return (
                        <option key={val} value={val}>
                          {loc.title} {loc.storeCode ? `(${loc.storeCode})` : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              {/* Install App Banner in Mobile Drawer */}
              {!isAppInstalled && (
                <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 leading-tight">Install App</div>
                      <div className="text-[10px] text-slate-500">Fast access on home screen</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleInstallAppClick();
                    }}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
                  >
                    Install
                  </button>
                </div>
              )}

              {/* Mobile Nav Links Grouped by Hub */}
              <nav className="space-y-4 flex-1 pb-4">
                {(Object.keys(hubConfig) as HubType[]).map(hubKey => {
                  const hub = hubConfig[hubKey];
                  return (
                    <div key={hubKey} className="space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 block">
                        {hub.title}
                      </span>
                      {hub.items.map(item => (
                        <button
                          key={item.id}
                          onClick={() => {
                            setActiveHub(hubKey);
                            setActiveTab(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                            activeTab === item.id 
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs font-bold' 
                              : 'text-slate-800 hover:bg-slate-100 font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 truncate">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge !== undefined && (
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                              typeof item.badge === 'number' ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-700'
                            }`}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </nav>

              {panelUser && (
                <div className="mt-4 p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {(panelUser.name || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate leading-tight">
                        {panelUser.name}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${panelUser.role === 'admin' ? 'bg-purple-500' : 'bg-indigo-500'}`} />
                        <span className="capitalize">{panelUser.role}</span>
                      </div>
                    </div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handlePanelLogout();
                    }}
                    className="px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 border border-rose-200"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              )}

              {panelUser?.role === 'admin' && authStatus && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <button 
                    onClick={handleLogout}
                    className="w-full text-xs text-red-600 font-semibold py-1.5 text-center cursor-pointer"
                  >
                    {t.disconnect}
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main onScroll={handleMainScroll} className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto sidebar-scroll pb-20 md:pb-8">
        {/* Sticky Header with Hamburger - Smoothly auto-hides on scroll down */}
        {fcmBanner && (
          <div className="bg-indigo-600 text-white px-4 py-2.5 text-xs flex items-center justify-between gap-3 z-40 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 shrink-0" />
              <div className="truncate">
                <strong className="mr-1.5">{fcmBanner.title}:</strong>
                <span>{fcmBanner.body}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFcmBanner(null)}
              className="text-white/80 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <header className={`h-14 sm:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 flex items-center justify-between px-3 sm:px-6 md:px-8 text-sm shrink-0 sticky top-0 z-30 flex-nowrap overflow-hidden transition-transform duration-200 ease-in-out ${
          headerVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
        }`}>
          {/* Left section: Hamburger menu & Profile info (Strictly Single Line) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-nowrap">
            {/* Hamburger on Mobile */}
            <button 
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden w-8 h-8 flex items-center justify-center -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg focus:outline-none transition-colors cursor-pointer shrink-0"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop Expand Drawer Button if collapsed */}
            {sidebarCollapsed && (
              <button 
                onClick={() => setSidebarCollapsed(false)}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-2xs"
                title="Expand Navigation Drawer"
              >
                <ChevronRight className="w-3.5 h-3.5 text-indigo-600" />
                <span className="capitalize">{activeHub}</span>
              </button>
            )}

            {/* Location / Business Title & Status (Single Line) */}
            <div 
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileMenuOpen(true);
                }
              }}
              className="flex items-center gap-2 min-w-0 cursor-pointer md:cursor-default group p-1 -m-1 rounded-lg hover:bg-slate-50 md:hover:bg-transparent transition-colors flex-nowrap"
              title={'Tap to switch location'}
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0 text-indigo-600 shadow-2xs">
                <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>

              <div className="flex items-center gap-2 min-w-0 flex-nowrap">
                <span className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[120px] xs:max-w-[160px] sm:max-w-[240px] md:max-w-[320px] whitespace-nowrap">
                  {activeLoc?.title || (authStatus ? ('No Location') : ('Connect Account'))}
                </span>
                
                {/* Live solid dot right next to title */}
                {activeLoc && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Profile connected" />
                )}

                {/* Subtle chevron on mobile */}
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 md:hidden shrink-0" />
                
                {/* Live Status badge on desktop */}
                {activeLoc && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> Live
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right section: Header action buttons (Single Line & Uniform Height) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
            {/* Gemini AI Enable / Disable Header Toggle Button */}
            <button
              onClick={toggleGeminiAi}
              disabled={togglingAi}
              className={`h-8 sm:h-9 px-2.5 sm:px-3 border rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs ${
                geminiEnabled
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-slate-100 border-slate-300 text-slate-600'
              }`}
              title={geminiEnabled 
                ? ('Gemini AI Active - Click to Disable') 
                : ('Gemini AI Disabled - Click to Enable')}
            >
              <Sparkles className={`w-3.5 h-3.5 ${geminiEnabled ? 'text-indigo-600' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">
                {geminiEnabled 
                  ? ('AI on') 
                  : ('AI off')}
              </span>
              <span className={`w-1.5 h-1.5 rounded-full ${geminiEnabled ? 'bg-indigo-600' : 'bg-slate-400'}`} />
            </button>

            {/* Push Notification Bell (12 PM & 5 PM Daily Report Alerts) */}
            {panelUser && pushStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={async () => {
                  const res = await registerWebPushToken(true);
                  setPushStatus(res.status);
                }}
                className={`h-8 sm:h-9 px-2 sm:px-2.5 border rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  pushStatus === 'granted'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : pushStatus === 'denied'
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                }`}
                title={
                  pushStatus === 'granted'
                    ? 'Daily 12 PM & 5 PM Push Alerts Enabled'
                    : pushStatus === 'denied'
                    ? 'Browser notifications blocked — enable in browser site settings'
                    : 'Enable 12 PM & 5 PM Daily Report Push Notifications'
                }
              >
                <Bell className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">
                  {pushStatus === 'granted' ? 'Alerts On' : pushStatus === 'denied' ? 'Blocked' : 'Enable Alerts'}
                </span>
              </button>
            )}

            {/* Refresh Button with feedback */}
            <button 
              onClick={async () => {
                if (isRefreshing) return;
                setIsRefreshing(true);
                try {
                  await fetchLocations(true);
                  if (activeLoc) {
                    await loadAllData(activeLoc.v4Name || activeLoc.name, true);
                  }
                } finally {
                  setTimeout(() => setIsRefreshing(false), 600);
                }
              }}
              disabled={isRefreshing}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
              title={'Live Refresh from Google API'}
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`} />
            </button>

            {/* Panel User Pill & Sign Out */}
            {panelUser && (
              <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-neutral-200">
                <button
                  type="button"
                  onClick={() => {
                    if (panelUser?.role === 'admin') {
                      setActiveTab('team');
                    }
                  }}
                  className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    panelUser?.role === 'admin' ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    activeTab === 'team'
                      ? 'bg-indigo-50 border border-indigo-200 text-indigo-700'
                      : 'bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700'
                  }`}
                  title={panelUser.role === 'admin' ? `Logged in as ${panelUser.name} (Admin). Click to manage team.` : `Logged in as ${panelUser.name} (${panelUser.role})${panelUser.assigned_wing ? ` • Wing: ${panelUser.assigned_wing}` : ''}`}
                >
                  <div className="w-5 h-5 rounded bg-indigo-600 text-white font-medium text-[10px] flex items-center justify-center shrink-0">
                    {(panelUser.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <span className="hidden sm:inline font-normal truncate max-w-[90px]">
                    {panelUser.name}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded capitalize text-slate-700 bg-slate-100 border border-slate-200 font-medium">
                    {panelUser.role}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handlePanelLogout}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  title="Sign Out from Panel"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Content Container - Compact on Mobile, Spacious on Desktop */}
        <div className="p-2.5 sm:p-5 lg:p-6 space-y-3.5 sm:space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
          {!authStatus && (
            <div className="p-5 sm:p-6 bg-slate-900 text-white rounded-xl border border-slate-800 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-indigo-400 shrink-0" />
                  <span>Connect Your Google Business Profile</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                  Connect your official Google account to sync live reviews, replies, posts, operating hours, and services in real-time.
                </p>
              </div>
              <button
                onClick={handleConnect}
                className="px-4 py-2.5 bg-white text-slate-900 hover:bg-slate-100 font-semibold text-xs sm:text-sm rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <img src="https://www.google.com/favicon.ico" className="w-4 h-4 shrink-0" alt="" />
                <span>Connect with Google</span>
              </button>
            </div>
          )}

          {authStatus && locations.length === 0 && (
            <div className="card p-8 text-center text-slate-500 space-y-3 border-dashed border-2 border-slate-300">
              <Building2 className="w-10 h-10 mx-auto text-slate-400" />
              <h3 className="text-sm font-bold text-slate-700">
                {'No Business Locations Found'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {'Your connected Google account does not have any active Google Business Profile locations, or permissions are pending.'}
              </p>
              <button
                onClick={() => loadAllData()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm"
              >
                {'Retry Live Sync'}
              </button>
            </div>
          )}

          {/* ================= TAB: DASHBOARD ================= */}
          {activeTab === 'dashboard' && (
            <div className="space-y-3.5 sm:space-y-6">
              {/* Responsive 4 Stats Grid (2x2 on Mobile, 4x1 on Desktop) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-6">
                <div 
                  onClick={() => {
                    setActiveTab('reviews');
                    setReviewFilter('today');
                    setStarFilter(null);
                  }}
                  className="card p-3 sm:p-5 hover:border-slate-300 cursor-pointer transition-all group"
                  title="Click to view today's reviews"
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider truncate">
                      {"Reviews Today"}
                    </div>
                    <span className="text-[10px] text-indigo-600 group-hover:underline font-semibold flex items-center gap-0.5 shrink-0">
                      View <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-800">{effectiveTodayCount}</div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-2 font-medium flex items-center gap-1 truncate">
                    <TrendingUp className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{effectiveTodayCount > 0 ? `+${effectiveTodayCount} today` : "Today's new reviews"}</span>
                  </div>
                </div>

                <div className="card p-3 sm:p-5 hover:border-slate-300 transition-all">
                  <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1 flex items-center justify-between gap-1">
                    <span className="truncate">{'Avg Rating'}</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                    <span>{avgRating}</span>
                    <div className="flex text-amber-400">
                      {[1,2,3,4,5].map(i => (
                        <Star key={i} className={`w-3 sm:w-3.5 h-3 sm:h-3.5 ${i <= Math.round(Number(avgRating)) ? 'fill-amber-400' : 'text-slate-200'}`} />
                      ))}
                    </div>
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-2 font-medium truncate">
                    {`Total ${totalRatingsCount} ratings`}
                  </div>
                </div>

                <div className="card p-3 sm:p-5 hover:border-slate-300 transition-all">
                  <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1 flex items-center justify-between gap-1">
                    <span className="truncate">{'Response Rate'}</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-800">{responseRate}%</div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-2 font-medium truncate">
                    {`${repliedReviews.length} replied / ${pendingReviews.length} pending`}
                  </div>
                </div>

                <div className="card p-3 sm:p-5 hover:border-slate-300 transition-all">
                  <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1 flex items-center justify-between gap-1">
                    <span className="truncate">{'Posts & Services'}</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold text-slate-800">{posts.length + services.length}</div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-2 font-medium truncate">
                    {`${posts.length} posts, ${services.length} services`}
                  </div>
                </div>
              </div>

              {/* Daily WhatsApp Growth Banner */}
              <div className="card p-4 sm:p-5 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-slate-900 text-sm">
                        {'Daily WhatsApp Growth Report'}
                      </h4>
                      <span className="text-[10px] bg-slate-100 text-slate-700 border border-slate-200 font-medium px-2 py-0.5 rounded-md">
                        {locations.length} {locations.length === 1 ? 'Profile' : 'Profiles'}
                      </span>
                    </div>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {'Generate complete daily review report with today vs before comparison for all profiles linked to this Google account.'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
                  <button 
                    onClick={() => setActiveTab('deepReport')}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    title="Open Deep Audit, Custom Date Range & Deleted Reviews Report"
                  >
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>Deep Report</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('reviewTargets')}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    title="Open Target Planner"
                  >
                    <Target className="w-4 h-4 shrink-0" />
                    <span>Open Target Planner</span>
                  </button>
                  <button 
                    onClick={() => setActiveTab('whatsappReport')}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg shadow-2xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp Report</span>
                  </button>
                </div>
              </div>

              {/* Row 1: Star Rating Distribution (Left) & Last 7 Days Velocity (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                {/* Left: Star Rating Distribution & Reputation Quality */}
                <StarDistributionDonut
                  ratingsCount={{
                    five: ratingDistribution[5] || 0,
                    four: ratingDistribution[4] || 0,
                    three: ratingDistribution[3] || 0,
                    two: ratingDistribution[2] || 0,
                    one: ratingDistribution[1] || 0,
                  }}
                  totalReviews={totalRatingsCount || reviews.length}
                  avgRating={avgRating ?? 0}
                  selectedStarFilter={starFilter}
                  onSelectStarFilter={setStarFilter}
                />

                {/* Right: Modern 7 Days Review Velocity Column & Trend Graph */}
                {(() => {
                  const total7d = weeklyDayBreakdown.reduce((sum, d) => sum + d.total, 0);
                  const maxDaily = Math.max(...weeklyDayBreakdown.map((d) => d.total), 1);
                  const peakDay = weeklyDayBreakdown.reduce((prev, curr) => (curr.total > prev.total ? curr : prev), weeklyDayBreakdown[0]);
                  const dailyAvg = (total7d / 7).toFixed(1);
                  const fiveStar7d = weeklyDayBreakdown.reduce((sum, d) => sum + d.fiveStars, 0);
                  const fiveStarPct = total7d > 0 ? Math.round((fiveStar7d / total7d) * 100) : 0;

                  return (
                    <div className="card p-4 sm:p-5 space-y-4 flex flex-col justify-between">
                      {/* Header with Title and Velocity Pills */}
                      <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4 text-indigo-600" />
                            Last 7 Days Velocity & Inflow
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">Day-by-day customer review volume and Google sync</p>
                        </div>
                        
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs px-2.5 py-1 bg-indigo-50 text-indigo-700 font-bold rounded-md border border-indigo-200 shadow-2xs whitespace-nowrap">
                            +{total7d} Total
                          </span>
                          <span className="text-xs px-2 py-1 bg-slate-100 text-slate-600 font-medium rounded-md whitespace-nowrap">
                            ~{dailyAvg}/day
                          </span>
                        </div>
                      </div>

                      {/* Interactive Vertical Column Chart */}
                      <div className="pt-2">
                        <div className="flex items-end justify-between gap-1.5 sm:gap-2 h-36 px-1 border-b border-slate-100 pb-2">
                          {weeklyDayBreakdown.map((item, idx) => {
                            const isPeak = item.total === peakDay?.total && item.total > 0;
                            const isToday = idx === weeklyDayBreakdown.length - 1;
                            const heightPct = item.total === 0 ? 6 : Math.max(14, Math.round((item.total / maxDaily) * 100));

                            return (
                              <div
                                key={idx}
                                className="flex-1 flex flex-col items-center justify-end h-full group relative cursor-pointer"
                                title={`${item.dayName} (${item.dateLabel}): ${item.total} reviews`}
                              >
                                {/* Floating Hover Card */}
                                <div className="absolute -top-12 z-20 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[10px] rounded px-2 py-1 pointer-events-none whitespace-nowrap shadow-lg">
                                  <div className="font-bold">{item.dayName}, {item.dateLabel}</div>
                                  <div className="text-slate-300">Total: {item.total} | 5★: {item.fiveStars}</div>
                                </div>

                                {/* Review Count Badge on top of Bar */}
                                <span className={`text-[10px] mb-1 font-bold transition-all ${
                                  isPeak 
                                    ? 'text-indigo-700 scale-105' 
                                    : item.total > 0 
                                    ? 'text-slate-700' 
                                    : 'text-slate-300 font-normal'
                                }`}>
                                  {item.total > 0 ? item.total : '0'}
                                </span>

                                {/* Animated Vertical Bar */}
                                <div className="w-full max-w-[28px] bg-slate-100 rounded-t-md overflow-hidden flex items-end h-full">
                                  <div
                                    className={`w-full rounded-t-md transition-all duration-300 ${
                                      isToday
                                        ? 'bg-indigo-600'
                                        : isPeak
                                        ? 'bg-indigo-500'
                                        : item.total > 0
                                        ? 'bg-slate-400 group-hover:bg-indigo-400'
                                        : 'bg-slate-200'
                                    }`}
                                    style={{ height: `${heightPct}%` }}
                                  />
                                </div>

                                {/* Day Name */}
                                <span className={`text-[11px] mt-2 font-medium transition-colors ${
                                  isToday ? 'font-bold text-indigo-700' : 'text-slate-500 group-hover:text-slate-900'
                                }`}>
                                  {item.dayName.slice(0, 3)}
                                </span>

                                {/* Date Subtitle */}
                                <span className="text-[9px] text-slate-400">
                                  {item.dateLabel.split(' ')[0]}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Velocity Quality Score & Monthly Run-rate */}
                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        <div className="p-2.5 bg-indigo-50/60 rounded-md border border-indigo-100/80">
                          <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider block">7-Day Quality Score</span>
                          <span className="font-bold text-slate-800 text-xs">{fiveStar7d} of {total7d} are 5★ ({fiveStarPct}%)</span>
                        </div>
                        <div className="p-2.5 bg-emerald-50/60 rounded-md border border-emerald-100/80">
                          <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider block">Monthly Run-rate</span>
                          <span className="font-bold text-slate-800 text-xs">~{Math.round(Number(dailyAvg) * 30)} reviews / month</span>
                        </div>
                      </div>

                      {/* Velocity Insights Footer */}
                      <div className="flex items-center justify-between text-[11px] pt-1 text-slate-500 font-medium border-t border-slate-100">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <span className="truncate">
                            {peakDay && peakDay.total > 0 
                              ? `Peak velocity: ${peakDay.dayName} (+${peakDay.total} reviews)` 
                              : 'Steady weekly velocity'}
                          </span>
                        </div>
                        <span className="text-indigo-600 font-semibold shrink-0">Live Google Sync</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Row 2: Deep GBP Performance Graphics (Response SLA Speedometer + AI Sentiment & Maps Keywords) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                {/* Graphic 1: Customer Response SLA & Algorithm Health Speedometer */}
                <ResponseHealthGauge
                  replyRate={responseRate}
                  totalReviews={totalRatingsCount || reviews.length}
                  repliedCount={repliedReviews.length}
                  pendingCount={pendingReviews.length}
                  onViewUnreplied={() => setActiveTab('reviews')}
                  onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                />

                {/* Graphic 2: Gemini AI Sentiment Polarity & Google Maps Keyword Intelligence */}
                <AiSentimentTopicsCard
                  positiveCount={homeSentimentBreakdown.positive}
                  neutralCount={homeSentimentBreakdown.neutral}
                  criticalCount={homeSentimentBreakdown.critical}
                  topKeywords={homeSentimentBreakdown.keywords}
                  summaryText={homeSentimentBreakdown.summaryText}
                  reviews={reviews}
                />
              </div>

              {/* Recent Reviews & Owner Replies (Full-Width Card) */}
              <div className="card overflow-hidden flex flex-col">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-800 text-sm">
                      {'Recent Reviews & Owner Replies'}
                    </h3>
                    <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold px-2 py-0.5 rounded-full">
                      {totalRatingsCount || allTimeTotalReviews || reviews.length} {'All-Time'}
                    </span>
                    {effectiveTodayCount > 0 && (
                      <button 
                        onClick={() => {
                          setActiveTab('reviews');
                          setReviewFilter('today');
                          setStarFilter(null);
                        }}
                        className="text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1 transition-colors cursor-pointer"
                        title="Click to view all reviews received today"
                      >
                        <Sparkles className="w-3 h-3" />
                        +{effectiveTodayCount} Today
                      </button>
                    )}
                  </div>
                  <button 
                    onClick={() => setActiveTab('reviews')}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                  >
                    {'View All'} <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100 overflow-y-auto max-h-[500px]">
                  {reviews.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 space-y-2">
                      <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
                      <p className="text-xs font-semibold text-slate-500">
                        {'No reviews found yet'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {'Live reviews from your Google Business Profile will appear here.'}
                      </p>
                    </div>
                  ) : (
                    recentReviewsList.map((rev) => {
                      const stars = parseRating(rev.starRating);
                      const hasReply = !!rev.reviewReply?.comment;
                      const todayReview = isToday(rev.createTime);

                        return (
                          <div key={rev.reviewId} className="p-4 hover:bg-slate-50/60 transition-colors space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                {rev.reviewer.profilePhotoUrl ? (
                                  <img 
                                    src={rev.reviewer.profilePhotoUrl} 
                                    className="w-8 h-8 rounded-full border border-slate-200"
                                    alt=""
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center shrink-0">
                                    {(rev.reviewer.displayName || 'G').charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-xs text-slate-800">{rev.reviewer.displayName}</span>
                                    {todayReview && (
                                      <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 rounded">
                                        TODAY
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                                    <div className="flex text-amber-400">
                                      {[1,2,3,4,5].map(i => (
                                        <Star key={i} className={`w-3 h-3 ${i <= stars ? 'fill-amber-400' : 'text-slate-200'}`} />
                                      ))}
                                    </div>
                                    <span>•</span>
                                    <span className="font-medium text-slate-500">{formatReviewTimestamp(rev.createTime)}</span>
                                  </div>
                                </div>
                              </div>

                            {hasReply ? (
                              <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1 shrink-0 whitespace-nowrap">
                                <CheckCheck className="w-3 h-3" /> {'Replied'}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenReplyModal(rev, true)}
                                  className="px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  title="Draft instant personalized response with Gemini AI"
                                >
                                  <Sparkles className="w-3 h-3 shrink-0" /> <span className="whitespace-nowrap">AI Reply</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenReplyModal(rev, false)}
                                  className="px-2.5 py-1 text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  title="Open reply modal"
                                >
                                  <MessageSquare className="w-3 h-3 shrink-0" /> <span className="whitespace-nowrap">Reply</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 leading-relaxed sm:pl-11">
                            {rev.comment || <span className="italic text-slate-400">No written text provided.</span>}
                          </p>

                          {hasReply && (
                            <div className="sm:ml-11 p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <span>Response from owner</span>
                                <span>{new Date(rev.reviewReply!.updateTime).toLocaleDateString()}</span>
                              </div>
                              <p className="text-slate-700 italic font-medium">"{rev.reviewReply!.comment}"</p>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: GROWTH & QR TOOLS ================= */}
          {activeTab === 'growth' && (
            <GrowthTools 
              location={activeLoc} 
              reviews={reviews} 
              geminiEnabled={geminiEnabled} 
              onToggleAi={toggleGeminiAi} 
              onOpenWhatsAppReport={() => setActiveTab('whatsappReport')}
            />
          )}

          {/* ================= TAB: DAILY WHATSAPP REPORT ================= */}
          {activeTab === 'whatsappReport' && (
            <DailyWhatsAppReport 
              userEmail={panelUser?.email}
              currentUser={panelUser}
              onNavigateTab={(tab) => setActiveTab(tab as TabType)}
              onSelectLocation={(locName) => {
                handleLocationChange(locName);
                setActiveTab('dashboard');
              }}
            />
          )}

          {/* ================= TAB: DEEP AUDIT & DELETED REVIEWS REPORT ================= */}
          {activeTab === 'deepReport' && (
            <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Deep Audit Report...</div>}>
              <DeepAuditReportPage />
            </Suspense>
          )}

          {/* ================= TAB: DAILY REVIEW TARGETS & GOALS ================= */}
          {activeTab === 'reviewTargets' && (
            <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Daily Targets...</div>}>
              <DailyReviewTargetPage 
                userEmail={panelUser?.email}
                currentUser={panelUser}
                onSelectLocation={(locName) => {
                  handleLocationChange(locName);
                  setActiveTab('dashboard');
                }}
              />
            </Suspense>
          )}

          {/* ================= TAB: WEBSITE REVIEWS WIDGET ================= */}
          {activeTab === 'widget' && (
            <WebsiteWidget 
              locations={locations}
              activeLocation={activeLoc}
              onSelectLocation={handleLocationChange}
            />
          )}

          {/* ================= TAB: FACEBOOK SUITE ================= */}
          {activeTab === 'facebook' && (
            <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Facebook Suite...</div>}>
              <FacebookDashboard />
            </Suspense>
          )}

          {/* ================= TAB: REVIEWS & REPLIES ================= */}
          {activeTab === 'reviews' && (
            <div className="space-y-3.5 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">{t.reviewsReplies}</h2>
                  <p className="text-slate-500 text-xs">
                    {'Monitor feedback, read merchant replies, and publish direct responses to Google.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button 
                    onClick={handleDownloadCsv}
                    className="flex-1 sm:flex-initial px-3 py-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 rounded-lg text-xs font-normal flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>CSV</span>
                  </button>

                  <button 
                    onClick={() => setActiveTab('autoreply')}
                    className="flex-1 sm:flex-initial px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Auto-reply</span>
                  </button>
                </div>
              </div>

              {/* Segmented Filter Control */}
              <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg overflow-x-auto text-xs font-normal">
                {[
                  { id: 'all', label: `All (${totalRatingsCount || allTimeTotalReviews || reviews.length})` },
                  { id: 'today', label: `Today (${effectiveTodayCount})` },
                  { id: 'unreplied', label: `Pending (${pendingReviews.length})` },
                  { id: 'replied', label: `Replied (${repliedReviews.length})` },
                  { id: 'critical', label: 'Critical (1-3)' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => {
                      setReviewFilter(f.id as any);
                      if (f.id === 'today') setStarFilter(null);
                    }}
                    className={`px-3 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      reviewFilter === f.id ? 'bg-white text-neutral-900 border border-neutral-200/80 font-medium' : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Review Cards */}
              <div className="space-y-4">
                {displayedReviews.length === 0 ? (
                  <div className="card p-12 text-center text-neutral-400 space-y-3">
                    <MessageSquare className="w-10 h-10 mx-auto text-neutral-300" />
                    <h3 className="text-sm font-medium text-neutral-700">
                      {'No reviews found'}
                    </h3>
                    <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                      {'No live Google reviews found matching this filter for the selected location.'}
                    </p>
                  </div>
                ) : (
                  displayedReviews.map((rev) => {
                    const stars = parseRating(rev.starRating);
                    const hasReply = !!rev.reviewReply?.comment;

                    return (
                      <div key={rev.reviewId} className="card p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {rev.reviewer.profilePhotoUrl ? (
                              <img 
                                src={rev.reviewer.profilePhotoUrl} 
                                className="w-9 h-9 rounded-full border border-neutral-200 mt-0.5 shrink-0"
                                alt=""
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200 font-medium text-xs flex items-center justify-center mt-0.5 shrink-0">
                                {(rev.reviewer.displayName || 'G').charAt(0).toUpperCase()}
                              </div>
                            )}
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-medium text-sm text-neutral-900">{rev.reviewer.displayName}</h4>
                              {isToday(rev.createTime) && (
                                <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium px-1.5 py-0.2 rounded">
                                  Today
                                </span>
                              )}
                              <span className="text-xs text-neutral-500 font-normal">
                                {formatReviewTimestamp(rev.createTime)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 mt-1 text-amber-500">
                              {[1,2,3,4,5].map(i => (
                                <Star key={i} className={`w-3.5 h-3.5 ${i <= stars ? 'fill-amber-400 text-amber-400' : 'text-neutral-200'}`} />
                              ))}
                              <span className="text-xs font-normal text-neutral-600 ml-1 tabular-nums">{stars} / 5</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap shrink-0">
                          {hasReply ? (
                            <span className="text-xs font-normal text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0">
                              <CheckCheck className="w-3.5 h-3.5 shrink-0" /> <span className="whitespace-nowrap">{'Replied'}</span>
                            </span>
                          ) : (
                            <span className="text-xs font-normal text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md flex items-center gap-1 whitespace-nowrap shrink-0">
                              <Clock className="w-3.5 h-3.5 shrink-0" /> <span className="whitespace-nowrap">{'Pending reply'}</span>
                            </span>
                          )}

                          {!hasReply ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button 
                                type="button"
                                onClick={() => handleOpenReplyModal(rev, true)}
                                className="px-2.5 py-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                title="Draft instant response with Gemini AI"
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span className="whitespace-nowrap">{'AI reply'}</span>
                              </button>
                              <button 
                                type="button"
                                onClick={() => handleOpenReplyModal(rev, false)}
                                className="px-2.5 py-1 text-xs font-normal bg-white hover:bg-neutral-50 text-neutral-700 rounded-md transition-colors flex items-center gap-1 cursor-pointer border border-neutral-200 whitespace-nowrap shrink-0"
                                title="Open reply modal"
                              >
                                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                <span className="whitespace-nowrap">{'Reply'}</span>
                              </button>
                            </div>
                          ) : (
                            <button 
                              type="button"
                              onClick={() => handleOpenReplyModal(rev, false)}
                              className="px-2.5 py-1 text-xs font-normal bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 border border-neutral-200"
                            >
                              <Edit3 className="w-3.5 h-3.5 shrink-0" />
                              <span className="whitespace-nowrap">{'Edit'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handlePurgeReview(rev.reviewId)}
                            className="p-1 text-neutral-400 hover:text-red-500 rounded transition-colors ml-0.5"
                            title="Remove cached review"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Review Text */}
                      <div className="bg-neutral-50 p-3 rounded-lg border border-neutral-200/80 text-xs text-neutral-700 leading-relaxed">
                        {rev.comment || <span className="text-neutral-400 italic">User left a rating without written feedback.</span>}
                      </div>

                      {/* Reply Box */}
                      {hasReply && (
                        <div className="p-3.5 bg-neutral-50 border border-neutral-200/80 rounded-lg space-y-1 text-xs">
                          <div className="flex items-center justify-between text-xs font-medium text-neutral-900">
                            <span className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-indigo-700" />
                              Official merchant response
                            </span>
                            <button 
                              onClick={() => handleDeleteReply(rev.reviewId, rev.name)}
                              className="text-neutral-400 hover:text-red-600 p-1"
                              title="Delete reply"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-neutral-700 font-normal">"{rev.reviewReply!.comment}"</p>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              </div>
            </div>
          )}

          {/* ================= TAB: REPORTS & ANALYTICS ================= */}
          {activeTab === 'reports' && (
            <ReportErrorBoundary fallbackTitle="Review Analytics & Custom Reports">
              <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Analytics Reports...</div>}>
                <ReportsDashboard
                  locations={locations || []}
                  activeLocation={activeLoc}
                  reviews={reviews || []}
                  todayReviews={todayReviews || []}
                  repliedReviews={repliedReviews || []}
                  pendingReviews={pendingReviews || []}
                  avgRating={avgRating ?? 0}
                  responseRate={responseRate ?? 0}
                  weeklyDayBreakdown={weeklyDayBreakdown || []}
                  onDownloadCsv={handleDownloadCsv}
                  onSyncToSheets={() => handleSyncToSheets(true)}
                  onSelectLocation={(loc) => handleLocationChange(loc.v4Name || loc.name)}
                  onNavigateTab={(tab) => setActiveTab(tab as TabType)}
                  isSyncing={syncStatus === 'syncing'}
                />
              </Suspense>
            </ReportErrorBoundary>
          )}

          {/* ================= TAB: AUTO-REPLY AI ================= */}
          {activeTab === 'autoreply' && (
            <div className="space-y-3">
              {/* Gemini AI Global Enable/Disable Compact Bar */}
              <div className={`card p-2.5 sm:p-3 border flex items-center justify-between gap-2.5 transition-all ${
                geminiEnabled 
                  ? 'bg-indigo-50/50 border-indigo-200' 
                  : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-1.5 rounded-md flex items-center justify-center shrink-0 ${
                    geminiEnabled ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-slate-200 text-slate-500'
                  }`}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-bold text-slate-800 text-xs sm:text-sm">
                        Google Gemini 2.5 Flash AI
                      </h3>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                        geminiEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {geminiEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                      {geminiEnabled
                        ? 'Crafting personalized, high-conversion responses for each review'
                        : 'AI disabled; safe static templates active'}
                    </p>
                  </div>
                </div>

                <button
                  onClick={toggleGeminiAi}
                  disabled={togglingAi}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1 shadow-2xs cursor-pointer whitespace-nowrap shrink-0 ${
                    geminiEnabled
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>
                    {togglingAi ? '...' : (geminiEnabled ? 'Disable AI' : 'Enable AI')}
                  </span>
                </button>
              </div>

              {aiSettingsFeedback && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md text-xs font-bold flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>{aiSettingsFeedback}</span>
                </div>
              )}

              <div className="card p-2.5 sm:p-3 border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Bot className="w-4 h-4 text-indigo-600 shrink-0" />
                  <h2 className="text-xs sm:text-sm font-bold text-slate-800 shrink-0">{t.autoReply}:</h2>
                  {activeLoc && (
                    <span className="text-[11px] sm:text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold px-2 py-0.5 rounded-md truncate max-w-[180px] sm:max-w-xs">
                      {activeLoc.title}
                    </span>
                  )}
                </div>

                <div className={`grid ${locations.length > 1 ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 sm:flex sm:flex-row sm:items-center sm:gap-2 w-full sm:w-auto shrink-0`}>
                  {locations.length > 1 && (
                    <div className="min-w-0 w-full sm:w-auto flex items-center sm:gap-1.5">
                      <label className="hidden sm:inline text-[11px] font-semibold text-slate-500 whitespace-nowrap">Profile:</label>
                      <select
                        value={activeLoc ? (activeLoc.v4Name || activeLoc.name) : (selectedLocation || '')}
                        onChange={(e) => handleLocationChange(e.target.value)}
                        aria-label="Select Profile"
                        className="w-full sm:w-auto text-[11px] sm:text-xs font-semibold bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md py-1.5 px-1.5 sm:px-2.5 text-slate-700 outline-none focus:border-indigo-600 cursor-pointer truncate"
                      >
                        {locations.map(loc => {
                          const val = loc.v4Name || loc.name;
                          return (
                            <option key={val} value={val}>
                              {loc.title} {loc.storeCode ? `(${loc.storeCode})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {/* Auto-Reply This Profile */}
                  <button 
                    onClick={handleAutoReplyAllPending}
                    disabled={autoReplyingAll || pendingReviews.length === 0}
                    className="w-full sm:w-auto px-1.5 sm:px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-md text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 shadow-xs whitespace-nowrap cursor-pointer truncate"
                    title="Auto-reply to all pending reviews on this specific profile"
                  >
                    {autoReplyingAll ? <RefreshCw className="w-3 h-3 shrink-0 animate-spin" /> : <Bot className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate hidden sm:inline">
                      {autoReplyingAll 
                        ? 'Replying...' 
                        : `Auto-Reply Profile (${pendingReviews.length})`}
                    </span>
                    <span className="truncate sm:hidden">
                      {autoReplyingAll ? 'Replying...' : `Profile (${pendingReviews.length})`}
                    </span>
                  </button>

                  {/* Auto-Reply Across ALL Profiles */}
                  <button 
                    onClick={handleAutoReplyAllProfiles}
                    disabled={autoReplyingAll}
                    className="w-full sm:w-auto px-1.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-md text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 shadow-xs whitespace-nowrap cursor-pointer truncate"
                    title="Run AI Auto-Reply across all connected Google Business profiles"
                  >
                    {autoReplyingAll ? <RefreshCw className="w-3 h-3 shrink-0 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate hidden sm:inline">Auto-Reply All Profiles</span>
                    <span className="truncate sm:hidden">All Profiles</span>
                  </button>
                </div>
              </div>

              {autoReplyProgress && (
                <div className="card p-4 bg-indigo-50 border-indigo-200 space-y-2">
                  <div className="flex justify-between text-xs font-bold text-indigo-900">
                    <span>Sending AI-crafted replies...</span>
                    <span>{autoReplyProgress.current} / {autoReplyProgress.total}</span>
                  </div>
                  <div className="w-full bg-indigo-200 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                      style={{ width: `${(autoReplyProgress.current / autoReplyProgress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="w-full max-w-full">
                <AiRulesSettings 
                  onRulesUpdated={(updated) => setAiRules(updated)}
                  locationName={activeLoc?.v4Name || activeLoc?.name}
                  locationTitle={activeLoc?.title}
                />
              </div>
            </div>
          )}

          {/* ================= TAB: PROFILE POSTS ================= */}
          {activeTab === 'posts' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-slate-800">{t.profilePosts}</h2>
                      {posts.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium border border-slate-200">
                          {posts.length} {postsNextPageToken ? '(Latest 6)' : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 text-xs">
                      {'Publish updates, offers, and events directly onto your Google Search and Maps listing.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button 
                    onClick={() => selectedLocation && fetchPosts(selectedLocation, true)}
                    disabled={loadingPosts}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                    title="Refresh posts from Google"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loadingPosts ? 'animate-spin' : ''}`} />
                    <span>{'Refresh'}</span>
                  </button>

                  <button 
                    onClick={() => setShowNewPostModal(true)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    {'Create Google Post'}
                  </button>
                </div>
              </div>

              {loadingPosts && posts.length === 0 ? (
                <div className="card p-12 text-center text-slate-400 space-y-3">
                  <RefreshCw className="w-8 h-8 mx-auto text-indigo-600 animate-spin" />
                  <h3 className="text-sm font-bold text-slate-600">
                    {'Loading latest 6 posts from Google...'}
                  </h3>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {'Fetching the latest Google Business Profile posts quickly.'}
                  </p>
                </div>
              ) : posts.length === 0 ? (
                <div className="card p-12 text-center text-slate-400 space-y-3">
                  <Megaphone className="w-10 h-10 mx-auto text-slate-300" />
                  <h3 className="text-sm font-bold text-slate-600">
                    {'No Google Posts yet'}
                  </h3>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {'Click "Create Google Post" above to publish live updates, announcements, or offers directly to Google.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {posts.map((post) => (
                  <div key={post.id} className="card overflow-hidden flex flex-col hover:shadow-md transition-shadow">
                    {post.mediaUrl && (
                      <div className="h-44 w-full overflow-hidden bg-slate-900 relative group">
                        {isPlayableVideoUrl(post.sourceUrl || post.mediaUrl) ? (
                          <video 
                            src={post.sourceUrl && isPlayableVideoUrl(post.sourceUrl) ? post.sourceUrl : post.mediaUrl} 
                            controls 
                            className="w-full h-full object-cover bg-black" 
                            onError={(e) => {
                              const videoEl = e.currentTarget;
                              videoEl.style.display = 'none';
                              const imgEl = videoEl.nextElementSibling as HTMLElement;
                              if (imgEl) imgEl.style.display = 'block';
                            }}
                          />
                        ) : null}

                        <img 
                          src={post.mediaUrl} 
                          className="w-full h-full object-cover" 
                          alt="Post media" 
                          style={{ display: isPlayableVideoUrl(post.sourceUrl || post.mediaUrl) ? 'none' : 'block' }}
                        />

                        {post.mediaFormat === 'VIDEO' && !isPlayableVideoUrl(post.sourceUrl || post.mediaUrl) && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors pointer-events-none">
                            <div className="w-10 h-10 rounded-full bg-slate-900/80 text-white flex items-center justify-center shadow-lg backdrop-blur-xs">
                              <Play className="w-5 h-5 fill-white ml-0.5" />
                            </div>
                          </div>
                        )}

                        <span className="absolute top-3 left-3 text-[10px] font-bold px-2 py-0.5 rounded shadow bg-slate-900/80 text-white uppercase tracking-wider backdrop-blur-sm">
                          {post.topicType}
                        </span>

                        {post.mediaFormat === 'VIDEO' && (
                          <span className="absolute top-3 right-3 text-[10px] font-bold px-2 py-0.5 rounded shadow bg-indigo-600/90 text-white uppercase tracking-wider backdrop-blur-sm flex items-center gap-1">
                            <Video className="w-3 h-3" /> Video
                          </span>
                        )}
                      </div>
                    )}

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(post.createTime).toLocaleDateString()}
                          </span>
                          <span className="text-emerald-600 font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Live on Google
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed font-normal">
                          {post.summary}
                        </p>

                        {post.offer?.couponCode && (
                          <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs font-bold text-amber-900 flex items-center justify-between">
                            <span>Coupon: {post.offer.couponCode}</span>
                            <Tag className="w-3.5 h-3.5 text-amber-700" />
                          </div>
                        )}
                      </div>

                      {/* Action Bar: CTA Button + Edit & Delete Buttons */}
                      <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
                        {post.callToAction && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">CTA Button</span>
                            <a 
                              href={post.callToAction.url} 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-md"
                            >
                              {post.callToAction.actionType}
                              <ArrowUpRight className="w-3 h-3" />
                            </a>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => openEditPostModal(post)}
                            className="flex-1 py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                            title="Edit this post"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            disabled={deletingPostId === post.id}
                            className="flex-1 py-1.5 px-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
                            title="Delete this post from Google"
                          >
                            {deletingPostId === post.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{deletingPostId === post.id ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              )}

              {posts.length > 0 && postsNextPageToken && (
                <div className="flex flex-col items-center justify-center pt-2 pb-6 gap-2">
                  <button
                    type="button"
                    onClick={handleLoadMorePosts}
                    disabled={loadingMorePosts}
                    className="px-6 py-2.5 bg-white border border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/50 hover:text-indigo-600 text-slate-700 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {loadingMorePosts ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                        <span>{'Loading next 6 posts from Google...'}</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4 text-slate-500" />
                        <span>{'Load 6 More Posts'}</span>
                      </>
                    )}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    {`Showing latest ${posts.length} posts. Click above to load older posts from Google.`}
                  </span>
                </div>
              )}

              {posts.length > 0 && !postsNextPageToken && (
                <div className="text-center py-4 text-xs text-slate-400 font-medium">
                  {`✓ All ${posts.length} posts loaded`}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: SERVICES MANAGER ================= */}
          {activeTab === 'services' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">{t.servicesManager}</h2>
                  <p className="text-slate-500 text-xs">
                    {'Add and manage services offered on your Google Business listing.'}
                  </p>
                </div>

                <button 
                  onClick={() => setShowAddServiceModal(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-sm self-start sm:self-auto cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {'Add Service'}
                </button>
              </div>

              {services.length === 0 ? (
                <div className="card p-12 text-center text-slate-400 space-y-3">
                  <Briefcase className="w-10 h-10 mx-auto text-slate-300" />
                  <h3 className="text-sm font-bold text-slate-600">
                    {'No services listed yet'}
                  </h3>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {'Add the services and pricing your business offers so customers can discover them on Google Maps.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                  {services.map((srv) => (
                  <div key={srv.id} className="card p-5 space-y-3 hover:border-slate-300 transition-colors">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                          {srv.category}
                        </span>
                        <h4 className="font-bold text-slate-800 text-sm mt-1">{srv.name}</h4>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold bg-slate-100 text-slate-800 px-2 py-1 rounded">
                          {srv.priceType === 'FREE' ? 'FREE' : `${srv.priceType === 'STARTING_AT' ? 'From ' : ''}₹${srv.price}`}
                        </span>
                        <button 
                          onClick={async () => {
                            const locParam = activeLoc?.name ? `?locationName=${encodeURIComponent(activeLoc.name)}` : '';
                            const res = await fetch(`/api/gbp/services/${srv.id}${locParam}`, { method: 'DELETE' });
                            if (res.ok) {
                              setServices(prev => prev.filter(s => s.id !== srv.id));
                            }
                          }}
                          className="text-slate-400 hover:text-red-500 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {srv.description || 'No service description provided.'}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400 font-medium">
                      <span className="flex items-center gap-1 text-emerald-600">
                        <Check className="w-3 h-3" /> Synced to Google Profile
                      </span>
                      <span>Active</span>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </div>
          )}

          {/* ================= TAB: SHEETS SYNC ================= */}
          {activeTab === 'sheets' && (
            <div className="space-y-6 max-w-4xl">
              <div className="flex flex-row items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-bold text-slate-800">{t.sheetsSync}</h2>
                    <InfoTooltip 
                      title="Sheets Sync"
                      content="Export all reviews, merchant replies, and weekly analytics directly to your Google Sheet."
                    />
                  </div>
                </div>

                {linkedSheet && (
                  <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-3 py-1 rounded-md inline-flex items-center gap-1.5 shadow-2xs shrink-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Permanent Sheet Linked
                  </span>
                )}
              </div>

              {loadingSheetInfo ? (
                <div className="card p-8 text-center text-slate-400 space-y-2">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600" />
                  <p className="text-xs">Checking connected Google Sheet...</p>
                </div>
              ) : linkedSheet ? (
                /* Connected State: Sheet is already created and remembered permanently! */
                <div className="space-y-6">
                  <div className="card p-5 sm:p-6 bg-white border border-slate-200 rounded-xl space-y-4 shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-md bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0 shadow-md shadow-emerald-600/20">
                          <FileSpreadsheet className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-slate-800 text-base truncate">
                              {linkedSheet.title || 'GBP Live Sync Spreadsheet'}
                            </h3>
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded shrink-0">
                              Connected
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            ID: {linkedSheet.spreadsheetId}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-stretch sm:self-auto flex-wrap">
                        <a
                          href={linkedSheet.spreadsheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 sm:flex-none px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open in Sheets ↗</span>
                        </a>

                        <button
                          type="button"
                          onClick={handleDisconnectSheet}
                          className="flex-1 sm:flex-none px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-600 hover:text-red-600 border border-slate-200 rounded-md text-xs font-semibold transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                          title="Disconnect this sheet to connect another"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600 leading-relaxed">
                        <strong className="text-slate-900 font-semibold">Live Sync Active:</strong> Updated reviews and analytics sync to this sheet whenever you run export below.
                      </span>
                    </div>
                  </div>

                  {/* 2 Export Action Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button 
                      onClick={() => handleSyncToSheets(false)}
                      disabled={syncStatus === 'syncing'}
                      className="p-5 bg-white border border-slate-200 hover:border-indigo-500 rounded-xl text-left space-y-3 transition-all group shadow-2xs cursor-pointer w-full"
                    >
                      <div className="w-9 h-9 rounded-md bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-800 group-hover:text-indigo-600 flex items-center justify-between gap-1">
                          <span>Export Reviews Log</span>
                          <span className="text-[11px] font-semibold text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Sync Now →</span>
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">Pushes customer name, review ID, star rating, comment, date, and owner reply into <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">Reviews_Log</code>.</p>
                      </div>
                    </button>

                    <button 
                      onClick={() => handleSyncToSheets(true)}
                      disabled={syncStatus === 'syncing'}
                      className="p-5 bg-white border border-slate-200 hover:border-emerald-500 rounded-xl text-left space-y-3 transition-all group shadow-2xs cursor-pointer w-full"
                    >
                      <div className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                        <TrendingUp className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-800 group-hover:text-emerald-600 flex items-center justify-between gap-1">
                          <span>Export Full Analytics Report</span>
                          <span className="text-[11px] font-semibold text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">Sync Now →</span>
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">Pushes summary metrics, today's review counts, and 7-day breakdown into <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">GBP_Analytics_Report</code>.</p>
                      </div>
                    </button>
                  </div>

                  {syncFeedback && (
                    <div className={`p-3.5 rounded-md text-xs font-semibold flex items-center gap-2 ${syncStatus === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      {syncStatus === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0 text-emerald-600" />}
                      <span>{syncFeedback}</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Not Connected State: Offer 1-Click Auto Create or Manual Link */
                <div className="card p-4 sm:p-6 space-y-5 sm:space-y-6">
                  {/* Option 1: 1-Click Auto Generate */}
                  <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl shadow-2xs">
                    <div className="flex flex-row items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md inline-block">
                            Recommended
                          </span>
                          <InfoTooltip 
                            title="Auto-Create & Link Google Sheet"
                            content={`A permanent Google Sheet named '${activeLoc?.title || 'Your Business'}' will be automatically created in your Google Drive with ready-to-use Reviews_Log and GBP_Analytics_Report tabs.`}
                          />
                        </div>
                        <h3 className="font-bold text-slate-800 text-xs sm:text-sm mt-1 flex items-center gap-1.5 truncate">
                          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span className="truncate">1-Click Auto-Create & Link Sheet</span>
                        </h3>
                      </div>

                      <div className="shrink-0">
                        <button
                          type="button"
                          onClick={handleAutoCreateSheet}
                          disabled={autoCreatingSheet}
                          className="px-3 sm:px-4 py-2 sm:py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-md text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                        >
                          {autoCreatingSheet ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          <span className="hidden xs:inline">{autoCreatingSheet ? 'Creating...' : 'Create & Link Sheet'}</span>
                          <span className="xs:hidden">{autoCreatingSheet ? '...' : 'Create Sheet'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Option 2: Connect Existing Sheet (Collapsible / Alternative) */}
                  <div className="pt-2 border-t border-slate-100">
                    {!showManualSheetInput ? (
                      <button
                        type="button"
                        onClick={() => setShowManualSheetInput(true)}
                        className="text-xs text-slate-500 hover:text-slate-800 font-semibold underline underline-offset-2 cursor-pointer text-left block"
                      >
                        Already have an existing Google Sheet? Connect with Spreadsheet ID / URL →
                      </button>
                    ) : (
                      <div className="p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <label className="text-xs font-bold text-slate-700">Connect Existing Spreadsheet</label>
                            <InfoTooltip 
                              title="Connect Existing Spreadsheet"
                              content="Paste either the Sheet ID (found between /d/ and /edit in the URL) or paste the full Google Sheets link from your browser address bar."
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowManualSheetInput(false)}
                            className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input 
                            type="text" 
                            placeholder="Paste Spreadsheet ID or full Google Sheet URL..." 
                            value={manualSheetInput}
                            onChange={(e) => setManualSheetInput(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs text-slate-700 focus:border-indigo-600 outline-none shadow-2xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleLinkExistingSheet(manualSheetInput)}
                            disabled={!manualSheetInput.trim()}
                            className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-black disabled:opacity-50 text-white rounded-md text-xs font-bold transition-all shrink-0 cursor-pointer whitespace-nowrap shadow-2xs text-center"
                          >
                            Link Sheet
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {syncFeedback && (
                    <div className={`p-3.5 rounded-md text-xs font-semibold flex items-center gap-2 ${syncStatus === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      {syncStatus === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0 text-emerald-600" />}
                      <span>{syncFeedback}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: TEAM MANAGEMENT ================= */}
          {activeTab === 'team' && (
            panelUser?.role === 'admin' ? (
              <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Team Management...</div>}>
                <TeamManagement currentUser={panelUser} availableLocations={locations} />
              </Suspense>
            ) : (
              <div className="p-8 text-center bg-white rounded-lg border border-slate-200 max-w-lg mx-auto mt-12 shadow-sm">
                <ShieldCheck className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-800">Admin Access Required</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Team and role management is restricted to Super Admins.
                </p>
              </div>
            )
          )}

          {/* ================= TAB: WEBSITE SUPPORT CHATBOT ================= */}
          {activeTab === 'chat' && (
            <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading Chat Support...</div>}>
              <ChatManager panelUser={panelUser} />
            </Suspense>
          )}

          {/* ================= TAB: MAPRANK PRO (GOOGLE MAPS RANK TRACKING) ================= */}
          {activeTab === 'maprank' && (
            <Suspense fallback={<div className="p-10 text-center text-xs text-slate-500">Loading MapRank Pro...</div>}>
              <MapRankDashboard activeLocation={activeLoc} locations={locations} />
            </Suspense>
          )}

        </div>
      </main>

      {/* Mobile Bottom Navigation (Visible on mobile < 768px) */}
      <MobileBottomNav 
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        pendingReviewsCount={pendingReviews.length}
        openMobileMenu={() => setMobileMenuOpen(true)}
      />

      {/* Modal: Reply to Review */}
      {replyingReview && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm flex min-h-screen items-start sm:items-center justify-center p-3 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-xl card p-5 sm:p-6 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="font-medium text-neutral-900 text-sm">Reply to Google review</h3>
                <p className="text-neutral-500 text-xs">Response publishes directly to your Google Business Profile.</p>
              </div>
              <button onClick={() => setReplyingReview(null)} className="text-neutral-400 hover:text-neutral-700 text-sm">✕</button>
            </div>

            <div className="p-3 bg-neutral-50 rounded-lg space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-900">{replyingReview.reviewer.displayName}</span>
                <span className="text-amber-500 font-medium tabular-nums">{parseRating(replyingReview.starRating)} ★</span>
              </div>
              <p className="text-neutral-600 italic">"{replyingReview.comment || 'No text comment provided'}"</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-neutral-700">Your response</label>
                <button
                  type="button"
                  onClick={() => handleGenerateAiReply(replyingReview)}
                  disabled={aiGeneratingReply}
                  className="text-xs font-normal text-indigo-700 hover:text-indigo-800 flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                  title="Generate or polish reply with Gemini AI"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-indigo-600 ${aiGeneratingReply ? 'animate-spin' : ''}`} />
                  {aiGeneratingReply ? 'Writing with Gemini...' : (replyText.trim() ? 'AI rewrite reply' : 'Generate AI reply')}
                </button>
              </div>

              <textarea 
                rows={4}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Type your response to the customer or click Generate AI reply above..."
                className="w-full p-3 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-900 focus:outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600/20 leading-relaxed transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
              <button 
                onClick={() => setReplyingReview(null)}
                className="px-3 py-1.5 text-xs font-normal text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button 
                onClick={handleSubmitReply}
                disabled={sendingReply || !replyText.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {sendingReply ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {sendingReply ? 'Publishing...' : 'Publish to Google'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal: Create Post */}
      {showNewPostModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs flex min-h-screen items-start sm:items-center justify-center p-3 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`w-full card p-5 sm:p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto my-auto transition-all duration-300 ${showFbImporter ? 'max-w-5xl' : 'max-w-lg'}`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-sm">Create Google Business Post</h3>
              </div>
              <button 
                onClick={() => { setShowNewPostModal(false); setShowFbImporter(false); }} 
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className={`grid gap-5 ${showFbImporter ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {/* Facebook Page Importer Panel */}
              {showFbImporter && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 flex flex-col">
                  {/* Panel Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-1.5 text-blue-600 font-bold text-xs">
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      <span>Facebook Page Feed</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddFbPage(prev => !prev)}
                        className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-bold flex items-center gap-1 cursor-pointer transition-colors border border-indigo-200"
                        title="Add and save a new Facebook page"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Page</span>
                      </button>
                      <a 
                        href={fbPageUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 font-semibold"
                        title="Open this Facebook page in new tab"
                      >
                        <span>Open Page</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Inline Add New Facebook Page Form */}
                  {showAddFbPage && (
                    <div className="p-2.5 bg-indigo-50/80 border border-indigo-200 rounded-lg space-y-2 text-xs">
                      <div className="font-bold text-indigo-900 text-[11px] flex items-center justify-between">
                        <span>Save New Facebook Page</span>
                        <button 
                          type="button" 
                          onClick={() => setShowAddFbPage(false)} 
                          className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={newFbPageName}
                          onChange={(e) => setNewFbPageName(e.target.value)}
                          placeholder="Page Label (e.g. Coaching Sikar)"
                          className="p-1.5 bg-white border border-indigo-300 rounded text-[11px] outline-none"
                        />
                        <input
                          type="text"
                          value={newFbPageUrl}
                          onChange={(e) => setNewFbPageUrl(e.target.value)}
                          placeholder="https://www.facebook.com/yourpage"
                          className="p-1.5 bg-white border border-indigo-300 rounded text-[11px] outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowAddFbPage(false)}
                          className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAddFbPage}
                          disabled={!newFbPageUrl.trim()}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[11px] font-bold cursor-pointer shadow-2xs"
                        >
                          Save & Load
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Compact Unified Bar: Page Select + URL Input + Load Button */}
                  <div className="flex items-center gap-1.5 w-full bg-white border border-slate-200 rounded-lg p-1 shadow-2xs">
                    <select
                      value={fbPageUrl}
                      onChange={(e) => handleSelectFbPage(e.target.value)}
                      className="w-24 sm:w-28 h-7 px-1.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-600 cursor-pointer truncate shrink-0"
                      title="Select saved Facebook page"
                    >
                      {savedFbPages.map(p => (
                        <option key={p.url} value={p.url}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    <input 
                      type="text" 
                      value={tempFbPageInput}
                      onChange={(e) => setTempFbPageInput(e.target.value)}
                      placeholder="Paste FB page URL..."
                      className="flex-1 min-w-0 h-7 px-2 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-indigo-500"
                    />

                    {savedFbPages.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => handleRemoveFbPage(fbPageUrl, e)}
                        title="Delete this saved page"
                        className="h-7 w-6 flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 rounded cursor-pointer shrink-0 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSelectFbPage(tempFbPageInput)}
                      className="h-7 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold cursor-pointer whitespace-nowrap shadow-2xs shrink-0 flex items-center gap-1 transition-all"
                      title="Load Facebook Page Feed"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Load</span>
                    </button>
                  </div>

                  {/* Embedded Facebook Page Iframe Widget as per user spec */}
                  <div className="fb-page shadow-xs rounded-lg overflow-hidden bg-white w-full border border-slate-200 flex-1 min-h-[360px]">
                    <iframe
                      key={fbPageUrl}
                      src={`https://www.facebook.com/v17.0/plugins/page.php?adapt_container_width=true&app_id=&container_width=450&height=400&hide_cover=false&href=${encodeURIComponent(fbPageUrl)}&locale=en_US&sdk=joey&show_facepile=true&small_header=false&tabs=timeline&width=450`}
                      width="100%"
                      height="380"
                      style={{ border: 'none', overflow: 'hidden' }}
                      scrolling="yes"
                      frameBorder="0"
                      allowFullScreen={true}
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                      className="w-full h-full min-h-[360px]"
                      title="Facebook Page Live Timeline"
                    />
                  </div>

                  {/* Smart Post Extractor */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        Post Content & Photo Extractor
                      </span>
                      <span className="text-[10px] text-slate-400">Copy text/image from feed above</span>
                    </div>
                    <textarea
                      rows={2}
                      value={fbPastedContent}
                      onChange={(e) => setFbPastedContent(e.target.value)}
                      placeholder="Paste post text, photo link, or embed code here..."
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:border-indigo-600 resize-none font-sans"
                    />

                    {fbExtractionSuccess && (
                      <div className="p-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[11px] font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{fbExtractionSuccess}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={!fbPastedContent.trim() || extractingFbPost}
                        onClick={() => handleExtractFbPost(false, false)}
                        className="flex-1 min-w-[125px] py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-[11px] rounded shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1"
                        title="Extracts caption into text content and photo into media upload"
                      >
                        {extractingFbPost ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Extracting...</span>
                          </>
                        ) : (
                          <span>Extract Caption & Photo</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={(!fbPastedContent.trim() && !newPostSummary.trim()) || extractingFbPost}
                        onClick={() => {
                          if (fbPastedContent.trim()) {
                            handleExtractFbPost(false, true);
                          } else {
                            handleAiPostAction(false);
                          }
                        }}
                        className="flex-1 min-w-[130px] py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-[11px] rounded shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1"
                        title="Extracts post and rewrites Google post based specifically on this post's content"
                      >
                        {extractingFbPost ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Extracting...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Extract & AI Rewrite</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Fields */}
              <div className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Post Type</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['STANDARD', 'OFFER', 'EVENT'] as const).map(type => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setNewPostType(type)}
                        className={`p-2 rounded-lg border font-bold text-center cursor-pointer transition-all ${newPostType === type ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
                      >
                        {type === 'STANDARD' ? "What's New" : type === 'OFFER' ? 'Special Offer' : 'Event'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-1.5 flex-nowrap w-full overflow-hidden">
                    <label className="font-bold text-slate-800 text-xs shrink-0 whitespace-nowrap">Post Summary / Text</label>
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 flex-nowrap">
                      <button
                        type="button"
                        onClick={() => handleAiPostAction(false)}
                        disabled={generatingAiPost}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] sm:text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        title={newPostSummary.trim() ? "AI Rewrite & Polish this post with CTA" : "Auto-generate a new post draft with Gemini AI"}
                      >
                        <Sparkles className={`w-3 h-3 ${generatingAiPost ? 'animate-spin' : ''}`} />
                        <span>{generatingAiPost ? 'Writing...' : (newPostSummary.trim() ? 'AI Rewrite' : 'Generate with AI')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowFbImporter(prev => !prev)}
                        className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold border transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                          showFbImporter 
                            ? 'bg-indigo-600 text-white border-indigo-600' 
                            : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                        }`}
                        title="Import content from Facebook Page feed"
                      >
                        <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                        <span>{showFbImporter ? 'Hide FB' : 'Import from Facebook'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea 
                    rows={4}
                    value={newPostSummary}
                    onChange={(e) => setNewPostSummary(e.target.value)}
                    placeholder="Announce your update, offers, or events on Google..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-600 focus:bg-white transition-all shadow-2xs"
                  />
                </div>

                {newPostType === 'OFFER' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Coupon Code (Optional)</label>
                    <input 
                      type="text" 
                      placeholder="SPECIAL20"
                      value={newPostCoupon}
                      onChange={(e) => setNewPostCoupon(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Call to Action (Button)</label>
                    <select 
                      value={newPostCtaType}
                      onChange={(e: any) => setNewPostCtaType(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none cursor-pointer font-semibold"
                    >
                      <option value="NONE">None</option>
                      <option value="CALL">Call Now (Phone Call)</option>
                      <option value="LEARN_MORE">Learn More</option>
                      <option value="BOOK">Book</option>
                      <option value="ORDER">Order Online</option>
                      <option value="SHOP">Shop</option>
                      <option value="SIGN_UP">Sign Up</option>
                    </select>
                  </div>

                  <div>
                    {newPostCtaType === 'CALL' ? (
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Phone Number for Call (Optional)
                        </label>
                        <input 
                          type="text" 
                          value={newPostCtaUrl}
                          onChange={(e) => setNewPostCtaUrl(e.target.value)}
                          placeholder="+91 9610447938 (or blank for listing phone)"
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-600 focus:bg-white"
                        />
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setNewPostCtaUrl('+91 9610447938')}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            +91 9610447938
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewPostCtaUrl('+91 9024031003')}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            +91 9024031003
                          </button>
                        </div>
                      </div>
                    ) : newPostCtaType === 'NONE' ? (
                      <div>
                        <label className="font-bold text-slate-400 block mb-1">Target Link URL</label>
                        <input 
                          type="text" 
                          disabled 
                          placeholder="No URL needed" 
                          className="w-full p-2 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-400 cursor-not-allowed font-medium" 
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Target Link URL (Optional)
                        </label>
                        <input 
                          type="text" 
                          value={newPostCtaUrl}
                          onChange={(e) => setNewPostCtaUrl(e.target.value)}
                          placeholder="https://... (Optional)"
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Photo or Video URL</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      value={newPostMediaUrl}
                      onChange={(e) => setNewPostMediaUrl(e.target.value)}
                      placeholder="https://example.com/media.mp4 or upload below"
                      className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-600 focus:bg-white"
                    />
                    <input 
                      ref={createFileInputRef}
                      type="file" 
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageFilePicked(file, false);
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingWebp}
                      onClick={() => createFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                      title="Upload photo or video from your computer or phone"
                    >
                      {uploadingWebp ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Photo / Video</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Supports photos (JPG, PNG, WebP) & videos (MP4, MOV, WebM) — auto-formatted for Google Business Profile.
                  </p>
                  {newPostMediaUrl && (
                    <div className="mt-2 relative inline-block group border border-slate-200 rounded-lg overflow-hidden bg-slate-100 shadow-2xs">
                      {isVideoMedia(newPostMediaUrl) ? (
                        <video 
                          src={newPostMediaUrl} 
                          controls 
                          className="w-48 h-28 object-cover rounded-lg bg-black" 
                        />
                      ) : (
                        <img 
                          src={newPostMediaUrl} 
                          alt="Post Preview" 
                          className="w-32 h-20 object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setNewPostMediaUrl('')}
                        className="absolute top-1 right-1 bg-red-600/80 hover:bg-red-700 text-white w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center cursor-pointer shadow"
                        title="Remove media"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button 
                onClick={() => { setShowNewPostModal(false); setShowFbImporter(false); }} 
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button 
                onClick={handleCreatePost}
                disabled={creatingPost || !newPostSummary.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer"
              >
                {creatingPost ? 'Publishing...' : 'Publish to Google'}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal: Edit Post */}
      {showEditPostModal && editingPost && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs flex min-h-screen items-start sm:items-center justify-center p-3 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`w-full card p-5 sm:p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto my-auto transition-all duration-300 ${showEditFbImporter ? 'max-w-5xl' : 'max-w-lg'}`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-sm">Edit Google Business Post</h3>
              </div>
              <button 
                onClick={() => { setShowEditPostModal(false); setEditingPost(null); setShowEditFbImporter(false); }} 
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className={`grid gap-5 ${showEditFbImporter ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {/* Facebook Page Importer Panel */}
              {showEditFbImporter && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 flex flex-col">
                  {/* Panel Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-1.5 text-blue-600 font-bold text-xs">
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      <span>Facebook Page Feed</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddFbPage(prev => !prev)}
                        className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-bold flex items-center gap-1 cursor-pointer transition-colors border border-indigo-200"
                        title="Add and save a new Facebook page"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Page</span>
                      </button>
                      <a 
                        href={fbPageUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 font-semibold"
                        title="Open this Facebook page in new tab"
                      >
                        <span>Open Page</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  {/* Inline Add New Facebook Page Form */}
                  {showAddFbPage && (
                    <div className="p-2.5 bg-indigo-50/80 border border-indigo-200 rounded-lg space-y-2 text-xs">
                      <div className="font-bold text-indigo-900 text-[11px] flex items-center justify-between">
                        <span>Save New Facebook Page</span>
                        <button 
                          type="button" 
                          onClick={() => setShowAddFbPage(false)} 
                          className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={newFbPageName}
                          onChange={(e) => setNewFbPageName(e.target.value)}
                          placeholder="Page Label (e.g. Coaching Sikar)"
                          className="p-1.5 bg-white border border-indigo-300 rounded text-[11px] outline-none"
                        />
                        <input
                          type="text"
                          value={newFbPageUrl}
                          onChange={(e) => setNewFbPageUrl(e.target.value)}
                          placeholder="https://www.facebook.com/yourpage"
                          className="p-1.5 bg-white border border-indigo-300 rounded text-[11px] outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowAddFbPage(false)}
                          className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAddFbPage}
                          disabled={!newFbPageUrl.trim()}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[11px] font-bold cursor-pointer shadow-2xs"
                        >
                          Save & Load
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Compact Unified Bar: Page Select + URL Input + Load Button */}
                  <div className="flex items-center gap-1.5 w-full bg-white border border-slate-200 rounded-lg p-1 shadow-2xs">
                    <select
                      value={fbPageUrl}
                      onChange={(e) => handleSelectFbPage(e.target.value)}
                      className="w-24 sm:w-28 h-7 px-1.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-600 cursor-pointer truncate shrink-0"
                      title="Select saved Facebook page"
                    >
                      {savedFbPages.map(p => (
                        <option key={p.url} value={p.url}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    <input 
                      type="text" 
                      value={tempFbPageInput}
                      onChange={(e) => setTempFbPageInput(e.target.value)}
                      placeholder="Paste FB page URL..."
                      className="flex-1 min-w-0 h-7 px-2 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:border-indigo-500"
                    />

                    {savedFbPages.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => handleRemoveFbPage(fbPageUrl, e)}
                        title="Delete this saved page"
                        className="h-7 w-6 flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 rounded cursor-pointer shrink-0 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSelectFbPage(tempFbPageInput)}
                      className="h-7 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold cursor-pointer whitespace-nowrap shadow-2xs shrink-0 flex items-center gap-1 transition-all"
                      title="Load Facebook Page Feed"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Load</span>
                    </button>
                  </div>

                  {/* Embedded Facebook Page Iframe Widget as per user spec */}
                  <div className="fb-page shadow-xs rounded-lg overflow-hidden bg-white w-full border border-slate-200 flex-1 min-h-[360px]">
                    <iframe
                      key={fbPageUrl}
                      src={`https://www.facebook.com/v17.0/plugins/page.php?adapt_container_width=true&app_id=&container_width=450&height=400&hide_cover=false&href=${encodeURIComponent(fbPageUrl)}&locale=en_US&sdk=joey&show_facepile=true&small_header=false&tabs=timeline&width=450`}
                      width="100%"
                      height="380"
                      style={{ border: 'none', overflow: 'hidden' }}
                      scrolling="yes"
                      frameBorder="0"
                      allowFullScreen={true}
                      allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                      className="w-full h-full min-h-[360px]"
                      title="Facebook Page Live Timeline"
                    />
                  </div>

                  {/* Smart Post Extractor */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 space-y-2 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        Post Content & Photo Extractor
                      </span>
                      <span className="text-[10px] text-slate-400">Copy text/image from feed above</span>
                    </div>
                    <textarea
                      rows={2}
                      value={fbPastedContent}
                      onChange={(e) => setFbPastedContent(e.target.value)}
                      placeholder="Paste post text, photo link, or embed code here..."
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:border-indigo-600 resize-none font-sans"
                    />

                    {fbExtractionSuccess && (
                      <div className="p-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[11px] font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{fbExtractionSuccess}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={!fbPastedContent.trim() || extractingFbPost}
                        onClick={() => handleExtractFbPost(true, false)}
                        className="flex-1 min-w-[125px] py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-[11px] rounded shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1"
                        title="Extracts caption into text content and photo into media upload"
                      >
                        {extractingFbPost ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Extracting...</span>
                          </>
                        ) : (
                          <span>Extract Caption & Photo</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={(!fbPastedContent.trim() && !editPostSummary.trim()) || extractingFbPost}
                        onClick={() => {
                          if (fbPastedContent.trim()) {
                            handleExtractFbPost(true, true);
                          } else {
                            handleAiPostAction(true);
                          }
                        }}
                        className="flex-1 min-w-[130px] py-1.5 px-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-[11px] rounded shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1"
                        title="Extracts post and rewrites Google post based specifically on this post's content"
                      >
                        {extractingFbPost ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Extracting...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Extract & AI Rewrite</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Form Fields */}
              <div className="space-y-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Post Type</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['STANDARD', 'OFFER', 'EVENT'] as const).map(type => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setEditPostType(type)}
                        className={`p-2 rounded-md border font-bold text-center transition-all cursor-pointer ${editPostType === type ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-slate-50 border-slate-200 text-slate-600'}`}
                      >
                        {type === 'STANDARD' ? "What's New" : type === 'OFFER' ? 'Special Offer' : 'Event'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-1.5 flex-nowrap w-full overflow-hidden">
                    <label className="font-bold text-slate-800 text-xs shrink-0 whitespace-nowrap">Post Summary / Text</label>
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 flex-nowrap">
                      <button
                        type="button"
                        onClick={() => handleAiPostAction(true)}
                        disabled={generatingAiPost}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] sm:text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        title={editPostSummary.trim() ? "AI Rewrite & Polish this post with CTA" : "Auto-generate a new post draft with Gemini AI"}
                      >
                        <Sparkles className={`w-3 h-3 ${generatingAiPost ? 'animate-spin' : ''}`} />
                        <span>{generatingAiPost ? 'Writing...' : (editPostSummary.trim() ? 'AI Rewrite' : 'Generate with AI')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEditFbImporter(prev => !prev)}
                        className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold border transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                          showEditFbImporter 
                            ? 'bg-indigo-600 text-white border-indigo-600' 
                            : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                        }`}
                        title="Import content from Facebook Page feed"
                      >
                        <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                        <span>{showEditFbImporter ? 'Hide FB' : 'Import from Facebook'}</span>
                      </button>
                    </div>
                  </div>
                  <textarea 
                    rows={4}
                    value={editPostSummary}
                    onChange={(e) => setEditPostSummary(e.target.value)}
                    placeholder="Update your announcement or offer text..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none focus:border-indigo-600 focus:bg-white transition-all shadow-2xs"
                  />
                </div>

                {editPostType === 'OFFER' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Coupon Code (Optional)</label>
                    <input 
                      type="text" 
                      placeholder="SPECIAL20"
                      value={editPostCoupon}
                      onChange={(e) => setEditPostCoupon(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Call to Action (Button)</label>
                    <select 
                      value={editPostCtaType}
                      onChange={(e: any) => setNewPostCtaType(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none cursor-pointer font-semibold"
                    >
                      <option value="NONE">None</option>
                      <option value="CALL">Call Now (Phone Call)</option>
                      <option value="LEARN_MORE">Learn More</option>
                      <option value="BOOK">Book</option>
                      <option value="ORDER">Order Online</option>
                      <option value="SHOP">Shop</option>
                      <option value="SIGN_UP">Sign Up</option>
                    </select>
                  </div>

                  <div>
                    {editPostCtaType === 'CALL' ? (
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Phone Number for Call (Optional)
                        </label>
                        <input 
                          type="text" 
                          value={editPostCtaUrl}
                          onChange={(e) => setEditPostCtaUrl(e.target.value)}
                          placeholder="+91 9610447938 (or blank for listing phone)"
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none focus:border-indigo-600 focus:bg-white"
                        />
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setEditPostCtaUrl('+91 9610447938')}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            +91 9610447938
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditPostCtaUrl('+91 9024031003')}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            +91 9024031003
                          </button>
                        </div>
                      </div>
                    ) : editPostCtaType === 'NONE' ? (
                      <div>
                        <label className="font-bold text-slate-400 block mb-1">Target Link URL</label>
                        <input 
                          type="text" 
                          disabled 
                          placeholder="No URL needed" 
                          className="w-full p-2 bg-slate-100 border border-slate-200 rounded-md text-xs text-slate-400 cursor-not-allowed font-medium" 
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Target Link URL (Optional)
                        </label>
                        <input 
                          type="text" 
                          value={editPostCtaUrl}
                          onChange={(e) => setEditPostCtaUrl(e.target.value)}
                          placeholder="https://... (Optional)"
                          className="w-full p-2 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Photo or Video URL</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      value={editPostMediaUrl}
                      onChange={(e) => setEditPostMediaUrl(e.target.value)}
                      placeholder="https://example.com/media.mp4 or upload below"
                      className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-md text-xs outline-none focus:border-indigo-600 focus:bg-white"
                    />
                    <input 
                      ref={editFileInputRef}
                      type="file" 
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageFilePicked(file, true);
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingWebp}
                      onClick={() => editFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-md text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                      title="Upload photo or video from your computer or phone"
                    >
                      {uploadingWebp ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Photo / Video</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Supports photos (JPG, PNG, WebP) & videos (MP4, MOV, WebM) — auto-formatted for Google Business Profile.
                  </p>
                  {editPostMediaUrl && (
                    <div className="mt-2 relative inline-block group border border-slate-200 rounded-lg overflow-hidden bg-slate-100 shadow-2xs">
                      {isVideoMedia(editPostMediaUrl) ? (
                        <video 
                          src={editPostMediaUrl} 
                          controls 
                          className="w-48 h-28 object-cover rounded-lg bg-black" 
                        />
                      ) : (
                        <img 
                          src={editPostMediaUrl} 
                          alt="Post Preview" 
                          className="w-32 h-20 object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setEditPostMediaUrl('')}
                        className="absolute top-1 right-1 bg-red-600/80 hover:bg-red-700 text-white w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center cursor-pointer shadow"
                        title="Remove media"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button 
                type="button"
                onClick={() => { setShowEditPostModal(false); setEditingPost(null); setShowEditFbImporter(false); }} 
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={handleUpdatePost}
                disabled={updatingPost || !editPostSummary.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-md text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {updatingPost && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{updatingPost ? 'Updating...' : 'Save Changes'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Modal: Add Service */}
      {showAddServiceModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 backdrop-blur-xs flex min-h-screen items-start sm:items-center justify-center p-3 sm:p-6">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md card p-5 sm:p-6 space-y-4 shadow-xl my-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-800 text-sm">Add Business Service</h3>
              <button onClick={() => setShowAddServiceModal(false)} className="text-slate-400 text-sm font-bold">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Category</label>
                <select 
                  value={newServiceCategory}
                  onChange={(e) => setNewServiceCategory(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none"
                >
                  <option value="Dining & Experiences">Dining & Experiences</option>
                  <option value="Catering & Events">Catering & Events</option>
                  <option value="Takeaway & Delivery">Takeaway & Delivery</option>
                  <option value="Reservations & VIP">Reservations & VIP</option>
                  <option value="Custom Service">Custom Service</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Name</label>
                <input 
                  type="text" 
                  value={newServiceName}
                  onChange={(e) => setNewServiceName(e.target.value)}
                  placeholder="e.g. Birthday Party Hall Booking"
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Price Type</label>
                  <select 
                    value={newServicePriceType}
                    onChange={(e: any) => setNewServicePriceType(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none"
                  >
                    <option value="FIXED">Fixed Price</option>
                    <option value="STARTING_AT">Starting At</option>
                    <option value="FREE">Free</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Price (₹)</label>
                  <input 
                    type="number" 
                    value={newServicePrice}
                    onChange={(e) => setNewServicePrice(e.target.value)}
                    disabled={newServicePriceType === 'FREE'}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <textarea 
                  rows={2}
                  value={newServiceDesc}
                  onChange={(e) => setNewServiceDesc(e.target.value)}
                  placeholder="Details about what is included..."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setShowAddServiceModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">
                Cancel
              </button>
              <button 
                onClick={handleAddService}
                disabled={!newServiceName.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm"
              >
                Save Service
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* PWA Install Guide Modal */}
      {showInstallGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative"
          >
            <button 
              onClick={() => setShowInstallGuideModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-xs">
                <Smartphone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Install Prince Edu Hub App</h3>
                <p className="text-xs text-slate-500">Fast 1-click access right from your screen</p>
              </div>
            </div>

            <div className="space-y-3.5 my-5 text-xs text-slate-700">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
                  Android (Chrome / Edge)
                </div>
                <p className="text-slate-600 pl-6.5 leading-relaxed">
                  Tap browser menu <strong>(⋮)</strong> at top-right &rarr; Select <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
                  iPhone & iPad (Safari)
                </div>
                <p className="text-slate-600 pl-6.5 leading-relaxed">
                  Tap the <strong>Share</strong> button (box with up arrow) &rarr; Scroll down and tap <strong>"Add to Home Screen"</strong> (➕).
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">3</span>
                  Windows & Mac (Desktop)
                </div>
                <p className="text-slate-600 pl-6.5 leading-relaxed">
                  Look at the right side of the URL bar at the top &rarr; Click the <strong>Install icon</strong> (🖥️ or ⊕) &rarr; Click <strong>"Install"</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button 
                onClick={() => setShowInstallGuideModal(false)}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                Got It, Thank You!
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
