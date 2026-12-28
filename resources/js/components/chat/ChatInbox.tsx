import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  Search,
  User,
  Bot,
  Send,
  Sparkles,
  Lock,
  UserCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Globe,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  ShieldAlert,
  Volume2,
  VolumeX,
  Bookmark,
  ChevronDown,
  Info,
  Phone,
  Mail,
  MapPin,
  Star,
  Users,
  X,
  ArrowRight,
  Eye,
  SlidersHorizontal,
  ArrowUp,
  CheckCheck,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { ChatConversationItem, ChatMessageItem, ChatCannedResponseItem, PanelUser } from '../../types';

interface ChatInboxProps {
  panelUser: PanelUser | null;
}

const getConversationsSignature = (list: ChatConversationItem[]): string =>
  JSON.stringify(
    list.map(c => [
      c.uuid,
      c.status,
      c.visitor_name,
      c.last_message_at,
      c.assigned_user?.id ?? null,
      c.assigned_user?.name ?? null,
      c.last_message?.created_at ?? null,
      c.last_message?.content ?? null,
      c.last_message?.sender_type ?? null,
      c.last_message?.sender_name ?? null,
      (c as any).widget?.name ?? null,
    ])
  );

const getConversationSignature = (conv: ChatConversationItem | null): string =>
  JSON.stringify(
    conv
      ? [
          conv.uuid,
          conv.status,
          conv.priority,
          conv.visitor_name,
          conv.visitor_email,
          conv.visitor_phone,
          conv.visitor_ip,
          conv.visitor_city,
          conv.visitor_page_url,
          conv.visitor_referrer,
          conv.assigned_user?.id ?? null,
          conv.assigned_user?.name ?? null,
          conv.last_message_at,
          conv.resolved_at,
          conv.csat_rating,
          conv.csat_feedback,
          conv.collected_data ?? null,
        ]
      : null
  );

const getMessagesSignature = (list: ChatMessageItem[]): string =>
  JSON.stringify(
    list.map(m => [
      m.id,
      m.uuid,
      m.sender_type,
      m.sender_name,
      m.message_type,
      m.content,
      m.is_read,
      m.metadata ?? null,
    ])
  );

const getTeamSignature = (list: Array<{ id: number; name: string; email: string; role: string }>): string =>
  JSON.stringify(list.map(t => [t.id, t.name, t.email, t.role]));

export const ChatInbox: React.FC<ChatInboxProps> = ({ panelUser }) => {
  const [conversations, setConversations] = useState<ChatConversationItem[]>([]);
  const [counts, setCounts] = useState({ all: 0, unassigned: 0, mine: 0, bot: 0, resolved: 0 });
  const [activeFilter, setActiveFilter] = useState<'all' | 'unassigned' | 'mine' | 'bot' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<ChatConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<Array<{ id: number; name: string; email: string; role: string }>>([]);

  // Mobile / Responsive Navigation state: 'list' (inbox queue) | 'chat' (active message thread) | 'details' (visitor telemetry)
  const [mobilePane, setMobilePane] = useState<'list' | 'chat' | 'details'>('list');
  const [showDetailsSidebar, setShowDetailsSidebar] = useState(true);

  // Message composer
  const [replyText, setReplyText] = useState('');
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Canned responses
  const [cannedResponses, setCannedResponses] = useState<ChatCannedResponseItem[]>([]);
  const [showCannedDropdown, setShowCannedDropdown] = useState(false);

  // Status & Priority updating
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [reassigning, setReassigning] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const lastMessageIdRef = useRef<number>(0);
  const hasLoadedListRef = useRef(false);
  const listReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);
  const isFetchingListRef = useRef(false);
  const isFetchingDetailRef = useRef(false);
  const pendingScrollRef = useRef<'auto' | 'smooth' | null>(null);
  const activeFilterRef = useRef(activeFilter);
  const searchQueryRef = useRef(searchQuery);
  const selectedUuidRef = useRef(selectedUuid);
  const soundEnabledRef = useRef(soundEnabled);
  const conversationsSigRef = useRef('');
  const countsSigRef = useRef('');
  const conversationSigRef = useRef('');
  const messagesSigRef = useRef('');
  const teamMembersSigRef = useRef('');
  const threadCacheRef = useRef<
    Map<string, { conversation: ChatConversationItem; messages: ChatMessageItem[] }>
  >(new Map());

  activeFilterRef.current = activeFilter;
  searchQueryRef.current = searchQuery;
  selectedUuidRef.current = selectedUuid;
  soundEnabledRef.current = soundEnabled;

  // Synthesize pleasant sound notification using Web Audio API
  const playNotificationSound = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, audioCtx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, audioCtx.currentTime + 0.15); // G5
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } catch (_) {}
  };

  // Fetch conversations list (silent background sync never shows spinner or triggers unnecessary re-renders)
  const fetchConversations = async (silent = false) => {
    if (silent && isFetchingListRef.current) return;
    const reqId = ++listReqIdRef.current;
    const showLoader = !silent && !hasLoadedListRef.current;
    if (showLoader) setLoadingList(true);
    isFetchingListRef.current = true;
    try {
      const params = new URLSearchParams({
        filter: activeFilterRef.current,
        search: searchQueryRef.current
      });
      const res = await fetch(`/api/chat/admin/conversations?${params.toString()}`, {
        cache: 'no-store'
      });
      const data = await res.json();
      if (reqId !== listReqIdRef.current) return;

      if (data.success) {
        hasLoadedListRef.current = true;
        const nextConversations: ChatConversationItem[] = data.conversations || [];
        const nextSig = getConversationsSignature(nextConversations);
        if (nextSig !== conversationsSigRef.current) {
          conversationsSigRef.current = nextSig;
          setConversations(nextConversations);
        }

        if (data.counts) {
          const nextCountsSig = JSON.stringify(data.counts);
          if (nextCountsSig !== countsSigRef.current) {
            countsSigRef.current = nextCountsSig;
            setCounts(data.counts);
          }
        }

        // Auto-select first if none selected on desktop
        if (!selectedUuidRef.current && nextConversations.length > 0 && window.innerWidth >= 1024) {
          setSelectedUuid(nextConversations[0].uuid);
        }
      }
    } catch (err) {
      if (!silent) console.error('Failed to load conversations', err);
    } finally {
      if (reqId === listReqIdRef.current) {
        isFetchingListRef.current = false;
      }
      if (showLoader) setLoadingList(false);
    }
  };

  // Fetch full details & messages of selected conversation silently after initial load
  const fetchConversationDetails = async (uuid: string, silent = false) => {
    if (!uuid || (silent && isFetchingDetailRef.current)) return;
    const reqId = ++detailReqIdRef.current;
    const hasCached = threadCacheRef.current.has(uuid);
    const showLoader = !silent && !hasCached;
    if (showLoader) setLoadingMessages(true);
    isFetchingDetailRef.current = true;
    try {
      const res = await fetch(`/api/chat/admin/conversations/${uuid}`, {
        cache: 'no-store'
      });
      const data = await res.json();
      if (reqId !== detailReqIdRef.current || selectedUuidRef.current !== uuid) return;

      if (data.success) {
        const nextConv: ChatConversationItem = data.conversation;
        const nextMessages: ChatMessageItem[] = data.messages || [];

        const prevMaxId = lastMessageIdRef.current;
        const maxId = nextMessages.length > 0 ? Math.max(...nextMessages.map(m => Number(m.id) || 0)) : 0;

        // Check scroll position before updating messages DOM
        const container = messagesContainerRef.current;
        const isNearBottom = !container || container.scrollHeight - container.scrollTop - container.clientHeight < 140;

        threadCacheRef.current.set(uuid, { conversation: nextConv, messages: nextMessages });

        const nextConvSig = getConversationSignature(nextConv);
        if (nextConvSig !== conversationSigRef.current) {
          conversationSigRef.current = nextConvSig;
          setSelectedConversation(nextConv);
        }

        const nextMsgSig = getMessagesSignature(nextMessages);
        if (nextMsgSig !== messagesSigRef.current) {
          messagesSigRef.current = nextMsgSig;
          if (!silent) {
            pendingScrollRef.current = 'auto';
          } else if (maxId > prevMaxId && isNearBottom) {
            pendingScrollRef.current = 'smooth';
          } else {
            pendingScrollRef.current = null;
          }
          setMessages(nextMessages);
        }

        if (data.team_members) {
          const nextTeamSig = getTeamSignature(data.team_members);
          if (nextTeamSig !== teamMembersSigRef.current) {
            teamMembersSigRef.current = nextTeamSig;
            setTeamMembers(data.team_members);
          }
        }

        // Check for new message sound
        if (maxId > 0) {
          if (prevMaxId > 0 && maxId > prevMaxId) {
            const latestMsg = nextMessages.find(m => Number(m.id) === maxId);
            if (latestMsg && latestMsg.sender_type === 'visitor') {
              playNotificationSound();
            }
          }
          lastMessageIdRef.current = maxId;
        } else {
          lastMessageIdRef.current = 0;
        }
      }
    } catch (err) {
      if (!silent) console.error('Failed to fetch conversation details', err);
    } finally {
      if (reqId === detailReqIdRef.current) {
        isFetchingDetailRef.current = false;
      }
      if (showLoader) setLoadingMessages(false);
    }
  };

  // Fetch canned responses once on mount
  const fetchCanned = async () => {
    try {
      const res = await fetch('/api/chat/admin/canned-responses', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setCannedResponses(data.canned_responses || []);
      }
    } catch (err) {
      console.error('Failed to load canned responses', err);
    }
  };

  useEffect(() => {
    fetchCanned();
  }, []);

  // Re-fetch conversation list without spinner flicker on filter/search change
  useEffect(() => {
    if (!hasLoadedListRef.current) {
      fetchConversations(false);
      return;
    }
    const timer = window.setTimeout(() => {
      fetchConversations(true);
    }, searchQuery ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [activeFilter, searchQuery]);

  // Switch active conversation instantaneously from memory cache when available, then silently sync
  useEffect(() => {
    if (!selectedUuid) return;
    selectedUuidRef.current = selectedUuid;
    const cached = threadCacheRef.current.get(selectedUuid);
    if (cached) {
      conversationSigRef.current = getConversationSignature(cached.conversation);
      messagesSigRef.current = getMessagesSignature(cached.messages);
      lastMessageIdRef.current =
        cached.messages.length > 0 ? Math.max(...cached.messages.map(m => Number(m.id) || 0)) : 0;
      pendingScrollRef.current = 'auto';
      setSelectedConversation(cached.conversation);
      setMessages(cached.messages);
      setLoadingMessages(false);
      fetchConversationDetails(selectedUuid, true);
    } else {
      conversationSigRef.current = '';
      messagesSigRef.current = '';
      lastMessageIdRef.current = 0;
      pendingScrollRef.current = 'auto';
      fetchConversationDetails(selectedUuid, false);
    }
  }, [selectedUuid]);

  // Single silent background sync loop (uses refs so search/filter state is never stale, pauses in hidden tabs)
  useEffect(() => {
    const runSilentSync = () => {
      if (document.visibilityState === 'hidden') return;
      fetchConversations(true);
      if (selectedUuidRef.current) {
        fetchConversationDetails(selectedUuidRef.current, true);
      }
    };

    const interval = window.setInterval(runSilentSync, 4000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runSilentSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Scroll to bottom ONLY when explicitly requested (open chat, send message, or new message while near bottom)
  useEffect(() => {
    const behavior = pendingScrollRef.current;
    if (!behavior) return;
    pendingScrollRef.current = null;
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, [messages, selectedUuid]);

  // Select a conversation and switch to chat view immediately
  const handleOpenConversation = (uuid: string) => {
    setSelectedUuid(uuid);
    setMobilePane('chat');
  };

  // Send reply or private note
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!replyText.trim() || !selectedUuid || sendingMessage) return;

    setSendingMessage(true);
    try {
      const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content || '';
      const res = await fetch(`/api/chat/admin/conversations/${selectedUuid}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-CSRF-TOKEN': csrfToken
        },
        body: JSON.stringify({
          content: replyText.trim(),
          message_type: isPrivateNote ? 'private_note' : 'text'
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.message) {
        // Invalidate any older in-flight thread poll so it cannot briefly remove the newly sent message
        detailReqIdRef.current += 1;
        isFetchingDetailRef.current = false;
        pendingScrollRef.current = 'smooth';
        setMessages(prev => {
          const next = [...prev, data.message];
          messagesSigRef.current = getMessagesSignature(next);
          if (selectedConversation) {
            threadCacheRef.current.set(selectedUuid, { conversation: selectedConversation, messages: next });
          }
          if (Number(data.message.id) > lastMessageIdRef.current) {
            lastMessageIdRef.current = Number(data.message.id);
          }
          return next;
        });
        setReplyText('');
        // Refresh conversation list state silently
        fetchConversations(true);
      } else {
        console.warn('Failed to send message:', data);
      }
    } catch (err) {
      console.error('Failed to send message', err);
    } finally {
      setSendingMessage(false);
    }
  };

  // Generate 1-click AI Reply Assist using Google Gemini
  const handleGenerateAiReply = async () => {
    if (!selectedUuid || generatingAi) return;
    setGeneratingAi(true);
    setAiError(null);
    try {
      const res = await fetch(`/api/chat/admin/conversations/${selectedUuid}/ai-reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      const data = await res.json();
      if (data.success && data.suggested_reply) {
        setReplyText(data.suggested_reply);
        setIsPrivateNote(false);
      } else {
        let msg = data.error || 'Could not generate AI reply.';
        if (typeof msg === 'string' && (msg.includes('quota') || msg.includes('429'))) {
          msg = 'Gemini AI quota limit reached for this free-tier key. Please try again shortly or configure an upgraded API key.';
        }
        setAiError(msg);
        setTimeout(() => setAiError(null), 8000);
      }
    } catch (err: any) {
      console.error('AI suggestion failed', err);
      setAiError(err?.message || 'Failed to reach AI service.');
      setTimeout(() => setAiError(null), 8000);
    } finally {
      setGeneratingAi(false);
    }
  };

  // Assign conversation to a team member
  const handleAssignAgent = async (userId: number | null) => {
    if (!selectedUuid || reassigning) return;
    setReassigning(true);
    try {
      const res = await fetch(`/api/chat/admin/conversations/${selectedUuid}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      });
      const data = await res.json();
      if (data.success) {
        fetchConversationDetails(selectedUuid, true);
        fetchConversations(true);
      }
    } catch (err) {
      console.error('Failed to assign agent', err);
    } finally {
      setReassigning(false);
    }
  };

  // Update conversation status (active, resolved, closed)
  const handleStatusChange = async (newStatus: string) => {
    if (!selectedUuid || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/chat/admin/conversations/${selectedUuid}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        fetchConversationDetails(selectedUuid, true);
        fetchConversations(true);
      }
    } catch (err) {
      console.error('Failed to update status', err);
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Insert canned response
  const handleInsertCanned = (content: string) => {
    setReplyText(content);
    setShowCannedDropdown(false);
  };

  return (
    <div
      className={`flex flex-col lg:flex-row bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden transition-all duration-200 ${
        isFullscreen
          ? 'fixed inset-2 z-50 h-[calc(100vh-16px)] max-h-none rounded-2xl shadow-2xl border-indigo-400 ring-4 ring-indigo-500/10'
          : 'h-[820px] max-h-[88vh] min-h-[680px] relative'
      }`}
    >
      
      {/* ======================================================== */}
      {/* COLUMN 1: CONVERSATIONS QUEUE & FILTERS */}
      {/* ======================================================== */}
      <div
        className={`w-full lg:w-80 xl:w-96 flex flex-col border-r border-slate-200 bg-slate-50/50 shrink-0 ${
          mobilePane === 'list' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Header & Search */}
        <div className="p-3.5 border-b border-slate-200 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <MessageSquare className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Inbox Queue</h3>
                <p className="text-xs text-slate-500">Live website visitors</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsFullscreen(!isFullscreen)}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Expanded Mode'}
                className={`p-2 rounded-lg border transition ${
                  isFullscreen
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={soundEnabled ? 'Mute alert sounds' : 'Enable alert sounds'}
                className={`p-2 rounded-lg border transition ${
                  soundEnabled
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                    : 'bg-slate-100 border-slate-200 text-slate-400'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search visitor, email, phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition ${
                activeFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              All ({counts.all})
            </button>
            <button
              onClick={() => setActiveFilter('unassigned')}
              className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition ${
                activeFilter === 'unassigned'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Waiting ({counts.unassigned})
            </button>
            <button
              onClick={() => setActiveFilter('mine')}
              className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeFilter === 'mine'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              My chats ({counts.mine})
            </button>
            <button
              onClick={() => setActiveFilter('bot')}
              className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition ${
                activeFilter === 'bot'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Bot ({counts.bot})
            </button>
            <button
              onClick={() => setActiveFilter('resolved')}
              className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition ${
                activeFilter === 'resolved'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Closed
            </button>
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingList ? (
            <div className="p-8 text-center text-slate-400 space-y-2">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
              <p className="text-xs">Loading conversations...</p>
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center text-slate-400 space-y-2">
              <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-xs font-medium text-slate-600">No conversations found</p>
              <p className="text-[11px]">Incoming website visitor chats will appear here in real-time.</p>
            </div>
          ) : (
            conversations.map(conv => {
              const isSelected = selectedUuid === conv.uuid;
              return (
                <div
                  key={conv.uuid}
                  onClick={() => handleOpenConversation(conv.uuid)}
                  className={`p-3.5 cursor-pointer transition flex items-start gap-3 select-none relative group ${
                    isSelected
                      ? 'bg-indigo-50/90 font-medium shadow-xs'
                      : 'hover:bg-slate-100/80 bg-white'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-semibold text-xs uppercase shadow-2xs">
                      {conv.visitor_name ? (
                        conv.visitor_name.charAt(0).toUpperCase()
                      ) : (
                        <User className="w-5 h-5 text-slate-600" />
                      )}
                    </div>
                    {conv.status === 'bot' ? (
                      <span
                        className="absolute -bottom-1 -right-1 p-0.5 bg-purple-500 rounded-full text-white"
                        title="Handled by Bot"
                      >
                        <Bot className="w-3 h-3" />
                      </span>
                    ) : (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"
                        title="Online"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="font-semibold text-slate-900 text-xs truncate">
                        {conv.visitor_name || 'Anonymous Visitor'}
                      </h4>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap">
                        {conv.last_message_at
                          ? new Date(conv.last_message_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : ''}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {conv.last_message ? (
                        <span>
                          {conv.last_message.sender_type === 'agent' && (
                            <span className="font-semibold text-indigo-600">You: </span>
                          )}
                          {conv.last_message.content}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">Chat initiated</span>
                      )}
                    </p>

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            conv.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : conv.status === 'waiting'
                              ? 'bg-amber-100 text-amber-700'
                              : conv.status === 'bot'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {conv.status.toUpperCase()}
                        </span>

                        {(conv as any).widget?.name && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 truncate max-w-[100px]"
                            title={`Website / Widget: ${(conv as any).widget.name}`}
                          >
                            {(conv as any).widget.name}
                          </span>
                        )}

                        {conv.assigned_user ? (
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 truncate max-w-[90px]">
                            <UserCheck className="w-3 h-3 text-indigo-500 shrink-0" />
                            <span className="truncate">{conv.assigned_user.name}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-600 font-medium">Unassigned</span>
                        )}
                      </div>

                      {/* Explicit Open Chat Action Pill */}
                      <span className="text-[11px] font-semibold text-indigo-600 group-hover:text-indigo-800 flex items-center gap-0.5 transition">
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* COLUMN 2: ACTIVE CONVERSATION TIMELINE */}
      {/* ======================================================== */}
      <div
        className={`flex-1 flex flex-col bg-slate-50/40 min-w-0 ${
          mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {selectedConversation ? (
          <>
            {/* Top Chat Header Bar */}
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Back to List Button for Mobile / Small screens */}
                <button
                  type="button"
                  onClick={() => setMobilePane('list')}
                  className="lg:hidden p-1.5 -ml-1 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-xl flex items-center gap-1 text-xs font-bold transition"
                  title="Back to conversations list"
                >
                  <ChevronLeft className="w-5 h-5 text-indigo-600" />
                  <span>Queue</span>
                </button>

                <div className="w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shadow-sm shrink-0">
                  {selectedConversation.visitor_name ? (
                    selectedConversation.visitor_name.charAt(0).toUpperCase()
                  ) : (
                    <User className="w-4 h-4 text-white" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                      {selectedConversation.visitor_name || 'Visitor'}
                    </h3>
                    <span
                      className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        selectedConversation.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : selectedConversation.status === 'waiting'
                          ? 'bg-amber-100 text-amber-800'
                          : selectedConversation.status === 'bot'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {selectedConversation.status}
                    </span>
                  </div>

                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                    {selectedConversation.visitor_page_url ? (
                      <>
                        <Globe className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-[180px] sm:max-w-xs">
                          {selectedConversation.visitor_page_url}
                        </span>
                      </>
                    ) : (
                      <span>Active Website Visitor</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Action Buttons in Header */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Resolve / Reopen Status Toggle */}
                {selectedConversation.status !== 'resolved' ? (
                  <button
                    onClick={() => handleStatusChange('resolved')}
                    disabled={updatingStatus}
                    className="px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-sm"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Resolve</span>
                  </button>
                ) : (
                  <button
                    onClick={() => handleStatusChange('active')}
                    disabled={updatingStatus}
                    className="px-2.5 sm:px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reopen</span>
                  </button>
                )}

                {/* Toggle Visitor Telemetry Sidebar */}
                <button
                  type="button"
                  onClick={() => setShowDetailsSidebar(!showDetailsSidebar)}
                  className={`p-1.5 rounded-xl border transition ${
                    showDetailsSidebar
                      ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                      : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                  }`}
                  title="Toggle Visitor Info"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className={`p-1.5 rounded-xl border transition ${
                    isFullscreen
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                  }`}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Chat Mode'}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Message Stream */}
            <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-slate-50/30">
              {loadingMessages ? (
                <div className="p-8 text-center text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
                  <p className="text-xs mt-2">Loading messages...</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-medium text-slate-600">No messages in this chat yet.</p>
                  <p className="text-[11px]">Type below to send the first response to this visitor.</p>
                </div>
              ) : (
                messages.map(m => {
                  // Internal Private Whisper Note
                  if (m.message_type === 'private_note') {
                    return (
                      <div
                        key={m.uuid}
                        className="bg-amber-50 border border-amber-200/90 rounded-2xl p-3.5 max-w-xl mx-auto my-2.5 shadow-xs"
                      >
                        <div className="flex items-center gap-1.5 text-amber-900 text-xs font-bold mb-1">
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Internal Private Note ({m.sender_name})</span>
                          <span className="text-[10px] text-amber-600/80 ml-auto font-normal">
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-amber-950 leading-relaxed font-sans">{m.content}</p>
                        <p className="text-[10px] text-amber-600/70 mt-1 italic">
                          🔒 Visible only to internal team members. Visitor cannot see this.
                        </p>
                      </div>
                    );
                  }

                  // System Event Message
                  if (m.sender_type === 'system') {
                    return (
                      <div key={m.uuid} className="text-center my-2">
                        <span className="bg-slate-200/80 text-slate-600 text-[11px] px-3 py-1 rounded-full font-medium inline-block shadow-2xs">
                          {m.content}
                        </span>
                      </div>
                    );
                  }

                  const isVisitor = m.sender_type === 'visitor';
                  const isAgent = m.sender_type === 'agent';
                  const isBot = m.sender_type === 'bot';

                  return (
                    <div
                      key={m.uuid}
                      className={`flex items-start gap-2.5 max-w-[88%] sm:max-w-[80%] ${
                        isAgent ? 'ml-auto flex-row-reverse' : ''
                      } group`}
                    >
                      {/* Coss Avatar */}
                      <div
                        className={`size-7 rounded-full flex items-center justify-center text-xs shrink-0 shadow-2xs mt-0.5 ${
                          isAgent
                            ? 'bg-indigo-600 text-white'
                            : isBot
                            ? 'bg-neutral-900 text-white'
                            : 'bg-neutral-200 text-neutral-700 font-semibold'
                        }`}
                      >
                        {isAgent ? (
                          <User className="size-3.5 text-white" />
                        ) : isBot ? (
                          <Bot className="size-3.5 text-neutral-100" />
                        ) : (
                          <User className="size-3.5 text-neutral-600" />
                        )}
                      </div>

                      {/* Content & Bubble */}
                      <div className={`space-y-1 flex-1 min-w-0 flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}>
                        <div className="flex items-baseline gap-2 px-1">
                          <span className="text-xs font-semibold text-neutral-900">{m.sender_name}</span>
                          <span className="text-[10px] text-neutral-400 font-normal">
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>

                        <div
                          className={`p-3 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-2xs break-words max-w-full ${
                            isAgent
                              ? 'bg-neutral-900 text-white rounded-tr-xs'
                              : isBot
                              ? 'bg-white border border-neutral-200/90 text-neutral-900 rounded-tl-xs'
                              : 'bg-white border border-neutral-200/90 text-neutral-900 rounded-tl-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{m.content}</p>

                          {/* Coss Interactive Option Chips metadata if sent by bot */}
                          {m.metadata?.buttons && m.metadata.buttons.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-neutral-100 flex flex-wrap gap-1.5">
                              {m.metadata.buttons.map((b: any, idx: number) => (
                                <span
                                  key={idx}
                                  className="px-3 py-1 rounded-xl border border-neutral-200 bg-white text-neutral-800 text-xs font-medium shadow-2xs flex items-center gap-1.5"
                                >
                                  <span>{b.text}</span>
                                  <ChevronRight className="size-3 text-neutral-400" />
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Delivery receipts for outgoing messages */}
                        {isAgent && (
                          <div className="flex items-center gap-1 text-[10px] text-neutral-400 px-1 pt-0.5">
                            <span>Delivered</span>
                            <CheckCheck className="size-3 text-neutral-400" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input & Action Panel */}
            <div className="p-3 bg-white border-t border-slate-200 space-y-2.5">
              {/* Message Mode Switcher: Public Reply vs Private Whisper Note */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setIsPrivateNote(false)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      !isPrivateNote
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Public Reply</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPrivateNote(true)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                      isPrivateNote
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 hover:text-amber-700'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Private Note</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Canned Responses Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowCannedDropdown(!showCannedDropdown)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium flex items-center gap-1 transition"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-slate-500" />
                      <span className="hidden sm:inline">Canned</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </button>

                    {showCannedDropdown && (
                      <div className="absolute bottom-full mb-2 right-0 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-1.5 max-h-56 overflow-y-auto">
                        <p className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Saved Templates</p>
                        {cannedResponses.map(item => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleInsertCanned(item.content)}
                            className="w-full text-left px-2 py-1.5 hover:bg-indigo-50 rounded-lg text-xs transition"
                          >
                            <span className="font-semibold text-indigo-600 mr-1">{item.shortcut}</span>
                            <span className="text-slate-700 truncate">{item.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 1-Click AI Reply Assist using Gemini */}
                  <button
                    type="button"
                    onClick={handleGenerateAiReply}
                    disabled={generatingAi}
                    className="px-2.5 sm:px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingAi ? 'Generating...' : 'AI assist'}</span>
                  </button>
                </div>
              </div>

              {/* Notice indicator for Private Note mode */}
              {isPrivateNote && (
                <div className="px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800 flex items-center gap-1.5 font-medium animate-in fade-in">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Internal Note Mode: The visitor will NOT see this message. Visible only to team members.</span>
                </div>
              )}

              {/* AI Error Notification Banner */}
              {aiError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-2 shadow-2xs animate-in fade-in">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="truncate">{aiError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiError(null)}
                    className="text-rose-400 hover:text-rose-600 shrink-0 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Coss UI Signature Message Composer */}
              <form
                onSubmit={handleSendMessage}
                className={`relative rounded-2xl border p-2 shadow-2xs transition-all focus-within:ring-2 ${
                  isPrivateNote
                    ? 'border-amber-300 bg-amber-50/70 focus-within:border-amber-400 focus-within:bg-white focus-within:ring-amber-500/10'
                    : 'border-neutral-200 bg-neutral-50/70 focus-within:border-neutral-400 focus-within:bg-white focus-within:ring-neutral-900/5'
                }`}
              >
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={e => setReplyText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={
                    isPrivateNote
                      ? 'Write a private internal note for the team…'
                      : 'Write a message to visitor…'
                  }
                  className="w-full resize-none bg-transparent px-2.5 py-1 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none min-h-[40px] leading-relaxed"
                />

                <div className="flex items-center justify-between pt-1.5 border-t border-neutral-200/60 mt-1 px-1">
                  <span className="text-[11px] text-neutral-400">
                    Enter to send <span className="px-1 opacity-40">/</span> Shift + Enter for a new line
                  </span>

                  <button
                    type="submit"
                    disabled={!replyText.trim() || sendingMessage}
                    aria-label="Send message"
                    className={`size-7 sm:size-8 rounded-full text-white flex items-center justify-center transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs cursor-pointer ${
                      isPrivateNote ? 'bg-amber-600 hover:bg-amber-700' : 'bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <ArrowUp className="size-4" />
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-3">
            <MessageSquare className="w-12 h-12 text-slate-300" />
            <h4 className="font-semibold text-slate-700 text-sm">Select a Conversation</h4>
            <p className="text-xs text-slate-400 max-w-sm">
              Choose an active visitor from the left queue to respond, view their current page telemetry, or assign them to a team member.
            </p>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* COLUMN 3: VISITOR CONTEXT & ASSIGNMENT SIDEBAR */}
      {/* ======================================================== */}
      {selectedConversation && showDetailsSidebar && (
        <div className="w-full lg:w-72 xl:w-80 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-4 overflow-y-auto space-y-4 shrink-0 shadow-lg lg:shadow-none animate-in slide-in-from-right duration-150">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-indigo-600" />
              <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">Visitor Telemetry</h4>
            </div>
            <button
              onClick={() => setShowDetailsSidebar(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              title="Hide sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Team Member Real-Time Assignment */}
          <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              Assigned Team Member
            </label>
            <select
              value={selectedConversation.assigned_user?.id || ''}
              onChange={e => handleAssignAgent(e.target.value ? parseInt(e.target.value, 10) : null)}
              disabled={reassigning}
              className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">(Unassigned / Bot Queue)</option>
              {teamMembers.map(member => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.role})
                </option>
              ))}
            </select>
          </div>

          {/* Contact Details */}
          <div className="space-y-2.5">
            <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Contact Info</h5>

            <div className="flex items-center gap-2.5 text-xs text-slate-700">
              <User className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-medium text-slate-900 truncate">
                {selectedConversation.visitor_name || 'Anonymous Visitor'}
              </span>
            </div>

            {selectedConversation.visitor_email && (
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <a
                  href={`mailto:${selectedConversation.visitor_email}`}
                  className="text-indigo-600 hover:underline truncate"
                >
                  {selectedConversation.visitor_email}
                </a>
              </div>
            )}

            {selectedConversation.visitor_phone && (
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                <a
                  href={`tel:${selectedConversation.visitor_phone}`}
                  className="text-indigo-600 hover:underline font-medium"
                >
                  {selectedConversation.visitor_phone}
                </a>
              </div>
            )}

            {selectedConversation.visitor_ip && (
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">
                  {selectedConversation.visitor_city || 'Location'}: {selectedConversation.visitor_ip}
                </span>
              </div>
            )}

            {/* Quick Outreach Actions */}
            <div className="pt-2 flex flex-wrap gap-1.5">
              {selectedConversation.visitor_phone && (
                <>
                  <a
                    href={`https://wa.me/${selectedConversation.visitor_phone.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 min-w-[90px] py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition shadow-xs"
                    title="Open WhatsApp chat with this lead"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`tel:${selectedConversation.visitor_phone}`}
                    className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition border border-slate-200"
                    title="Direct Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                </>
              )}

              {selectedConversation.visitor_email && (
                <a
                  href={`mailto:${selectedConversation.visitor_email}`}
                  className="py-1.5 px-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition border border-indigo-200"
                  title="Send Email"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </a>
              )}
            </div>
          </div>

          {/* Flow Collected Data / Form Inputs */}
          {selectedConversation.collected_data && Object.keys(selectedConversation.collected_data).length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Bookmark className="w-3.5 h-3.5 text-indigo-500" />
                <span>Captured Lead Attributes</span>
              </h5>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                {Object.entries(selectedConversation.collected_data).map(([key, val]) => (
                  <div key={key} className="flex items-start justify-between gap-2 py-0.5 border-b border-slate-100 last:border-0">
                    <span className="text-[10px] text-slate-500 capitalize font-medium">{key.replace(/_/g, ' ')}:</span>
                    <span className="font-semibold text-slate-800 text-right text-[11px] break-all">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Page Context */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Browsing Telemetry</h5>
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-1.5 text-xs">
              <div>
                <p className="text-[10px] text-slate-400 font-semibold">Active Webpage:</p>
                <p className="text-slate-800 font-medium truncate" title={selectedConversation.visitor_page_url}>
                  {selectedConversation.visitor_page_url || 'Unknown page'}
                </p>
              </div>
              {selectedConversation.visitor_referrer && (
                <div>
                  <p className="text-[10px] text-slate-400 font-semibold">Referrer Source:</p>
                  <p className="text-slate-600 truncate">{selectedConversation.visitor_referrer}</p>
                </div>
              )}
            </div>
          </div>

          {/* CSAT Feedback (if rated) */}
          {selectedConversation.csat_rating && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-amber-700 font-bold text-xs">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                <span>CSAT Rating: {selectedConversation.csat_rating}/5 Stars</span>
              </div>
              {selectedConversation.csat_feedback && (
                <p className="text-xs text-amber-900 italic mt-1">"{selectedConversation.csat_feedback}"</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
