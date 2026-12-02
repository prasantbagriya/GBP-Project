import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Bot,
  User,
  ArrowUp,
  ArrowDown,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  RotateCcw,
  X,
  ChevronRight,
  Sparkles,
  Send,
  MessageSquare,
  ShieldCheck,
  Headphones,
  CornerDownLeft,
  CornerDownRight,
  Smile,
  SmilePlus,
  Pin,
  PinOff,
  Copy,
  Info,
  Trash2,
  Volume2,
  VolumeX,
  Paperclip,
  AtSign,
  Layers,
  WifiOff,
  RefreshCw
} from 'lucide-react';
import { FlowNodeItem, FlowEdgeItem } from '../../types';

// ============================================================================
// Types & Interfaces
// ============================================================================

export interface ChatReaction {
  emoji: string;
  count: number;
  hasReacted: boolean;
  members: string[];
}

export interface CossChatMessage {
  id: string;
  sender: 'bot' | 'user' | 'system' | 'maya' | 'jordan' | 'alex';
  authorName: string;
  authorRole?: string;
  authorColor?: string;
  authorInitials?: string;
  text: string;
  timestamp: string;
  dateLabel: string;
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  replyTo?: {
    id: string;
    author: string;
    text: string;
  };
  reactions: ChatReaction[];
  buttons?: Array<{ id: string; text: string; targetNodeId?: string }>;
  isPinned?: boolean;
  forwarded?: boolean;
}

export type ChatScenario =
  | 'flow'
  | 'conversation'
  | 'pinned'
  | 'unread'
  | 'typing'
  | 'offline'
  | 'reconnecting'
  | 'failed'
  | 'long'
  | 'empty';

export interface CossChatSimulatorProps {
  isOpen: boolean;
  onClose: () => void;
  flowName: string;
  nodes: FlowNodeItem[];
  edges: FlowEdgeItem[];
}

// ============================================================================
// Official Coss Member & Emoji Presets (from coss.com/ui/chat)
// ============================================================================

const COSS_MEMBERS = {
  maya: {
    role: 'host',
    name: 'Maya Chen',
    handle: 'Maya',
    initials: 'MC',
    color: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-200'
  },
  jordan: {
    role: 'co-host',
    name: 'Jordan Lee',
    handle: 'Jordan',
    initials: 'JL',
    color: 'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950 dark:text-violet-200'
  },
  alex: {
    role: 'guest',
    name: 'Alex Morgan',
    handle: 'Alex',
    initials: 'AM',
    color: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-200'
  },
  user: {
    role: 'co-host',
    name: 'Sam Rivera',
    handle: 'You',
    initials: 'SR',
    color: 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
  },
  bot: {
    role: 'assistant',
    name: 'Smart Assistant',
    handle: 'Bot',
    initials: 'AI',
    color: 'bg-indigo-600 text-white dark:bg-indigo-500'
  }
};

const EMOJI_OPTIONS = [
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '❤️', label: 'Heart' },
  { emoji: '😂', label: 'Joy' },
  { emoji: '😮', label: 'Surprised' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '🎉', label: 'Party' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '🚀', label: 'Rocket' }
];

const OFFICIAL_COSS_MESSAGES: CossChatMessage[] = [
  {
    id: 'coss-1',
    sender: 'maya',
    authorName: 'Maya Chen',
    authorRole: 'Host',
    authorInitials: 'MC',
    authorColor: COSS_MEMBERS.maya.color,
    text: 'The new direction is ready for a first look. Would love your eyes on the little details before we share it.',
    dateLabel: 'Yesterday',
    timestamp: '10:42 AM',
    reactions: [],
    forwarded: true
  },
  {
    id: 'coss-2',
    sender: 'jordan',
    authorName: 'Jordan Lee',
    authorRole: 'Co-host',
    authorInitials: 'JL',
    authorColor: COSS_MEMBERS.jordan.color,
    text: 'Much calmer. The spacing makes all the difference ✨',
    dateLabel: 'Yesterday',
    timestamp: '10:44 AM',
    reactions: [{ emoji: '❤️', count: 2, hasReacted: true, members: ['Maya Chen', 'You'] }]
  },
  {
    id: 'coss-3',
    sender: 'user',
    authorName: 'Sam Rivera (You)',
    authorRole: 'Co-host',
    authorInitials: 'SR',
    authorColor: COSS_MEMBERS.user.color,
    text: 'Agreed. Everything has a little more room to breathe.',
    dateLabel: 'Today',
    timestamp: '10:46 AM',
    status: 'read',
    reactions: []
  },
  {
    id: 'coss-4',
    sender: 'alex',
    authorName: 'Alex Morgan',
    authorRole: 'Guest',
    authorInitials: 'AM',
    authorColor: COSS_MEMBERS.alex.color,
    text: 'Quick walkthrough at 2? @You would love your take on the final flow.',
    dateLabel: 'Today',
    timestamp: '10:48 AM',
    reactions: []
  },
  {
    id: 'coss-5',
    sender: 'user',
    authorName: 'Sam Rivera (You)',
    authorRole: 'Co-host',
    authorInitials: 'SR',
    authorColor: COSS_MEMBERS.user.color,
    text: 'Sounds good — see you then. I have the updated wireframes ready.',
    dateLabel: 'Today',
    timestamp: '10:49 AM',
    replyTo: {
      id: 'coss-4',
      author: 'Alex Morgan',
      text: 'Quick walkthrough at 2? @You would love your take on the final flow.'
    },
    status: 'read',
    reactions: [{ emoji: '👍', count: 1, hasReacted: false, members: ['Jordan Lee'] }],
    isPinned: true
  },
  {
    id: 'coss-6',
    sender: 'maya',
    authorName: 'Maya Chen',
    authorRole: 'Host',
    authorInitials: 'MC',
    authorColor: COSS_MEMBERS.maya.color,
    text: 'Perfect. I’ll bring the coffee ☕',
    dateLabel: 'Today',
    timestamp: '10:50 AM',
    reactions: []
  }
];

// ============================================================================
// CossChatSimulator Main Component
// ============================================================================

export const CossChatSimulator: React.FC<CossChatSimulatorProps> = ({
  isOpen,
  onClose,
  flowName,
  nodes,
  edges
}) => {
  // Scenario & Conversation state
  const [scenario, setScenario] = useState<ChatScenario>('flow');
  const [messages, setMessages] = useState<CossChatMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [typingLabel, setTypingLabel] = useState('Assistant is typing…');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Interaction states (Pinned message, Reply quoting, Emoji picker popover, Info modal)
  const [pinnedMessageId, setPinnedMessageId] = useState<string | null>(null);
  const [activeReply, setActiveReply] = useState<{ id: string; author: string; text: string } | null>(null);
  const [emojiPickerMsgId, setEmojiPickerMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [infoModalMsg, setInfoModalMsg] = useState<CossChatMessage | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadDividerIndex, setUnreadDividerIndex] = useState<number | null>(null);

  // References
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const flowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getNowTime = () =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Web Audio Synthesizer for pleasant Coss sound chimes
  const playChime = useCallback((type: 'sent' | 'received' | 'reaction' = 'received') => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';

      if (type === 'sent') {
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      } else if (type === 'received') {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      } else {
        osc.frequency.setValueAtTime(659.25, ctx.currentTime); // E5
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (_) {}
  }, [soundEnabled]);

  // Toast announcement helper
  const showNotice = (text: string) => {
    setCopyNotice(text);
    setTimeout(() => setCopyNotice(null), 2500);
  };

  // Auto-scroll helper
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  // Jump to specific message and pulse highlight it
  const jumpToMessage = useCallback((id: string) => {
    const el = messageRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(id);
      setTimeout(() => setHighlightedMsgId(null), 2000);
    }
  }, []);

  // Handle scroll detection for "Jump to Latest" button
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    setShowScrollBottom(distanceToBottom > 160);
  };

  // Reset & load selected scenario
  const loadScenario = useCallback((targetScenario: ChatScenario) => {
    if (flowTimerRef.current) clearTimeout(flowTimerRef.current);
    setScenario(targetScenario);
    setActiveReply(null);
    setEmojiPickerMsgId(null);
    setHighlightedMsgId(null);
    setInfoModalMsg(null);
    setIsTyping(false);

    if (targetScenario === 'flow') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      startFlowSimulation();
    } else if (targetScenario === 'conversation') {
      setUnreadDividerIndex(null);
      setPinnedMessageId('coss-5');
      setMessages(OFFICIAL_COSS_MESSAGES);
    } else if (targetScenario === 'pinned') {
      setUnreadDividerIndex(null);
      setPinnedMessageId('coss-5');
      setMessages(OFFICIAL_COSS_MESSAGES);
    } else if (targetScenario === 'unread') {
      setPinnedMessageId('coss-5');
      setUnreadDividerIndex(3);
      setMessages(OFFICIAL_COSS_MESSAGES);
    } else if (targetScenario === 'typing') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      setMessages(OFFICIAL_COSS_MESSAGES.slice(0, 4));
      setIsTyping(true);
      setTypingLabel('Maya Chen is typing…');
    } else if (targetScenario === 'offline' || targetScenario === 'reconnecting') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      setMessages(OFFICIAL_COSS_MESSAGES.slice(0, 4));
    } else if (targetScenario === 'failed') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      setMessages([
        ...OFFICIAL_COSS_MESSAGES.slice(0, 3),
        {
          id: 'failed-1',
          sender: 'user',
          authorName: 'Sam Rivera (You)',
          authorRole: 'Co-host',
          authorInitials: 'SR',
          authorColor: COSS_MEMBERS.user.color,
          text: 'Can everyone see the prototype link? Let me know if permissions are working.',
          dateLabel: 'Today',
          timestamp: '10:48 AM',
          status: 'failed',
          reactions: []
        }
      ]);
    } else if (targetScenario === 'long') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      setMessages([
        ...OFFICIAL_COSS_MESSAGES.slice(0, 2),
        {
          id: 'long-msg-1',
          sender: 'maya',
          authorName: 'Maya Chen',
          authorRole: 'Host',
          authorInitials: 'MC',
          authorColor: COSS_MEMBERS.maya.color,
          text: `I wrote down the full walkthrough so everyone can review it before we meet.

First, we’ll look at the event page as a guest and make sure the date, location, and group details are easy to find. Then we’ll open the chat and check that the conversation feels useful without taking over the page.

After that, let’s try a few everyday situations: catching up on older messages, replying to a specific note, mentioning someone, and finding a pinned update. I’d also like us to check what happens when several people are typing and when a message takes a moment to send.

Finally, we should look at the narrow layout together. The drawer needs to leave enough room for actions beside each bubble, keep the composer comfortable to use, and make long notes like this one easy to skim.`,
          dateLabel: 'Today',
          timestamp: '10:49 AM',
          reactions: [{ emoji: '👍', count: 3, hasReacted: true, members: ['Alex Morgan', 'Jordan Lee', 'You'] }]
        }
      ]);
    } else if (targetScenario === 'empty') {
      setUnreadDividerIndex(null);
      setPinnedMessageId(null);
      setMessages([]);
    }
  }, [nodes, edges]);

  // Advance simulation through flow edges and nodes
  const advanceSimulator = useCallback(
    (fromNodeId: string, currentHistory: CossChatMessage[]) => {
      const outgoing = edges.filter(e => e.source === fromNodeId);
      if (outgoing.length === 0) {
        setIsTyping(false);
        return;
      }

      const targetId = outgoing[0].target;
      const targetNode = nodes.find(n => n.id === targetId);
      if (!targetNode) {
        setIsTyping(false);
        return;
      }

      setCurrentNodeId(targetId);
      setIsTyping(true);
      setTypingLabel('Assistant is typing…');

      const timestamp = getNowTime();

      if (targetNode.type === 'message') {
        const msgText = targetNode.data.message || targetNode.data.text || 'Hello! How can I assist you today?';
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          playChime('received');
          const newMsg: CossChatMessage = {
            id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
            sender: 'bot',
            authorName: 'Smart Assistant',
            authorRole: 'Bot',
            authorInitials: 'AI',
            authorColor: COSS_MEMBERS.bot.color,
            text: msgText,
            timestamp,
            dateLabel: 'Today',
            reactions: []
          };
          const updated = [...currentHistory, newMsg];
          setMessages(updated);

          const nextEdges = edges.filter(e => e.source === targetId);
          if (nextEdges.length > 0) {
            setIsTyping(true);
            flowTimerRef.current = setTimeout(() => {
              advanceSimulator(targetId, updated);
            }, 700);
          }
        }, 500);
      } else if (targetNode.type === 'buttons') {
        const prompt = targetNode.data.prompt || 'Please choose an option below:';
        const btns = targetNode.data.buttons || [];
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          playChime('received');
          const newMsg: CossChatMessage = {
            id: `btn-${Date.now()}`,
            sender: 'bot',
            authorName: 'Smart Assistant',
            authorRole: 'Bot',
            authorInitials: 'AI',
            authorColor: COSS_MEMBERS.bot.color,
            text: prompt,
            buttons: btns,
            timestamp,
            dateLabel: 'Today',
            reactions: []
          };
          setMessages(prev => [...prev, newMsg]);
        }, 500);
      } else if (targetNode.type === 'input') {
        const prompt = targetNode.data.prompt || 'Please enter your response:';
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          playChime('received');
          const newMsg: CossChatMessage = {
            id: `inp-${Date.now()}`,
            sender: 'bot',
            authorName: 'Smart Assistant',
            authorRole: 'Bot',
            authorInitials: 'AI',
            authorColor: COSS_MEMBERS.bot.color,
            text: prompt,
            timestamp,
            dateLabel: 'Today',
            reactions: []
          };
          setMessages(prev => [...prev, newMsg]);
          setTimeout(() => textareaRef.current?.focus(), 150);
        }, 500);
      } else if (targetNode.type === 'gemini_ai') {
        const prompt = targetNode.data.prompt || 'AI Query';
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          playChime('received');
          const newMsg: CossChatMessage = {
            id: `ai-${Date.now()}`,
            sender: 'bot',
            authorName: 'Gemini AI Engine',
            authorRole: 'AI Model',
            authorInitials: '✨',
            authorColor: 'bg-purple-600 text-white',
            text: `[Gemini AI Simulation] Here is the intelligent analysis for "${prompt}": Everything is set up and configured according to best practices.`,
            timestamp,
            dateLabel: 'Today',
            reactions: [{ emoji: '🔥', count: 1, hasReacted: true, members: ['You'] }]
          };
          const updated = [...currentHistory, newMsg];
          setMessages(updated);

          const nextEdges = edges.filter(e => e.source === targetId);
          if (nextEdges.length > 0) {
            setIsTyping(true);
            flowTimerRef.current = setTimeout(() => {
              advanceSimulator(targetId, updated);
            }, 700);
          }
        }, 800);
      } else if (targetNode.type === 'handoff') {
        const note = targetNode.data.notificationMessage || 'Transferring conversation to a human support agent...';
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          playChime('received');
          const newMsg: CossChatMessage = {
            id: `sys-${Date.now()}`,
            sender: 'system',
            authorName: 'System',
            text: note,
            timestamp,
            dateLabel: 'Today',
            reactions: []
          };
          setMessages(prev => [...prev, newMsg]);
        }, 500);
      } else if (targetNode.type === 'end') {
        flowTimerRef.current = setTimeout(() => {
          setIsTyping(false);
          const newMsg: CossChatMessage = {
            id: `end-${Date.now()}`,
            sender: 'system',
            authorName: 'System',
            text: '✓ Flow simulation complete. Click Reset to test from the beginning.',
            timestamp,
            dateLabel: 'Today',
            reactions: []
          };
          setMessages(prev => [...prev, newMsg]);
        }, 400);
      }
    },
    [nodes, edges, playChime]
  );

  // Start flow simulation from trigger node
  const startFlowSimulation = useCallback(() => {
    if (flowTimerRef.current) clearTimeout(flowTimerRef.current);
    const triggerNode = nodes.find(n => n.type === 'trigger') || nodes[0];
    if (!triggerNode) {
      setMessages([
        {
          id: 'init-empty',
          sender: 'system',
          authorName: 'System',
          text: 'No nodes found in this chatbot flow. Add nodes in the canvas to simulate.',
          timestamp: getNowTime(),
          dateLabel: 'Today',
          reactions: []
        }
      ]);
      return;
    }

    setCurrentNodeId(triggerNode.id);
    setIsTyping(true);
    setTypingLabel('Assistant is connecting…');

    const greeting = triggerNode.data.greeting || triggerNode.data.message || 'Welcome! How can we assist you today?';
    flowTimerRef.current = setTimeout(() => {
      setIsTyping(false);
      playChime('received');
      const firstMsg: CossChatMessage = {
        id: `msg-${Date.now()}`,
        sender: 'bot',
        authorName: 'Smart Assistant',
        authorRole: 'Bot',
        authorInitials: 'AI',
        authorColor: COSS_MEMBERS.bot.color,
        text: greeting,
        timestamp: getNowTime(),
        dateLabel: 'Today',
        reactions: []
      };
      setMessages([firstMsg]);

      // Move to next node after greeting
      flowTimerRef.current = setTimeout(() => {
        advanceSimulator(triggerNode.id, [firstMsg]);
      }, 600);
    }, 400);
  }, [nodes, edges, advanceSimulator, playChime]);

  // Initialization when modal opens
  useEffect(() => {
    if (isOpen) {
      loadScenario('flow');
    }
    return () => {
      if (flowTimerRef.current) clearTimeout(flowTimerRef.current);
    };
  }, [isOpen, loadScenario]);

  // Auto-scroll on new messages or typing indicator
  useEffect(() => {
    if (isOpen) {
      scrollToBottom('smooth');
    }
  }, [isOpen, messages, isTyping, scrollToBottom]);

  // Send visitor message
  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = inputText.trim();
    if (!text) return;

    playChime('sent');
    const newMsg: CossChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      authorName: 'Sam Rivera (You)',
      authorRole: 'Co-host',
      authorInitials: 'SR',
      authorColor: COSS_MEMBERS.user.color,
      text,
      timestamp: getNowTime(),
      dateLabel: 'Today',
      status: 'delivered',
      replyTo: activeReply || undefined,
      reactions: []
    };

    const updated = [...messages, newMsg];
    setMessages(updated);
    setInputText('');
    setActiveReply(null);

    // If simulating chatbot flow
    if (scenario === 'flow' && currentNodeId) {
      setIsTyping(true);
      setTypingLabel('Assistant is typing…');
      flowTimerRef.current = setTimeout(() => {
        advanceSimulator(currentNodeId, updated);
      }, 700);
    } else if (scenario === 'conversation') {
      // Simulate reply from Maya
      setIsTyping(true);
      setTypingLabel('Maya Chen is typing…');
      flowTimerRef.current = setTimeout(() => {
        setIsTyping(false);
        playChime('received');
        const replyResponses = [
          'Thanks for sharing! I’ll take a look ✨',
          'Love that. Let’s pick it up in the walkthrough.',
          'Noted — I’ll bring this back to the group.'
        ];
        const botReply: CossChatMessage = {
          id: `maya-${Date.now()}`,
          sender: 'maya',
          authorName: 'Maya Chen',
          authorRole: 'Host',
          authorInitials: 'MC',
          authorColor: COSS_MEMBERS.maya.color,
          text: replyResponses[Math.floor(Math.random() * replyResponses.length)],
          timestamp: getNowTime(),
          dateLabel: 'Today',
          reactions: []
        };
        setMessages(prev => [...prev, botReply]);
      }, 1400);
    }
  };

  // Quick reply button selection in flow
  const handleButtonClick = (btn: { id: string; text: string; targetNodeId?: string }) => {
    playChime('sent');
    const userChoiceMsg: CossChatMessage = {
      id: `user-btn-${Date.now()}`,
      sender: 'user',
      authorName: 'Sam Rivera (You)',
      authorRole: 'Co-host',
      authorInitials: 'SR',
      authorColor: COSS_MEMBERS.user.color,
      text: btn.text,
      timestamp: getNowTime(),
      dateLabel: 'Today',
      status: 'delivered',
      reactions: []
    };

    const updated = [...messages, userChoiceMsg];
    setMessages(updated);

    if (btn.targetNodeId) {
      setCurrentNodeId(btn.targetNodeId);
      setIsTyping(true);
      setTypingLabel('Assistant is typing…');
      flowTimerRef.current = setTimeout(() => {
        advanceSimulator(btn.targetNodeId!, updated);
      }, 600);
    } else if (currentNodeId) {
      setIsTyping(true);
      setTypingLabel('Assistant is typing…');
      flowTimerRef.current = setTimeout(() => {
        advanceSimulator(currentNodeId, updated);
      }, 600);
    }
  };

  // Toggle emoji reaction on message
  const handleToggleReaction = (msgId: string, emoji: string) => {
    playChime('reaction');
    setMessages(prev =>
      prev.map(msg => {
        if (msg.id !== msgId) return msg;
        const reactions = [...msg.reactions];
        const existingIdx = reactions.findIndex(r => r.emoji === emoji);

        if (existingIdx >= 0) {
          const item = reactions[existingIdx];
          if (item.hasReacted) {
            // Remove user reaction
            if (item.count <= 1) {
              reactions.splice(existingIdx, 1);
            } else {
              reactions[existingIdx] = {
                ...item,
                count: item.count - 1,
                hasReacted: false,
                members: item.members.filter(m => m !== 'You')
              };
            }
          } else {
            // Add user reaction
            reactions[existingIdx] = {
              ...item,
              count: item.count + 1,
              hasReacted: true,
              members: [...item.members, 'You']
            };
          }
        } else {
          // New reaction emoji
          reactions.push({
            emoji,
            count: 1,
            hasReacted: true,
            members: ['You']
          });
        }

        return { ...msg, reactions };
      })
    );
    setEmojiPickerMsgId(null);
  };

  // Toggle Pin message
  const handleTogglePin = (msg: CossChatMessage) => {
    if (pinnedMessageId === msg.id) {
      setPinnedMessageId(null);
      showNotice('Message unpinned');
    } else {
      setPinnedMessageId(msg.id);
      showNotice('Message pinned to top');
    }
  };

  // Copy message text to clipboard
  const handleCopyText = (text: string) => {
    navigator.clipboard?.writeText(text);
    showNotice('Copied to clipboard');
  };

  // Delete message from simulator
  const handleDeleteMessage = (msgId: string) => {
    setMessages(prev => prev.filter(m => m.id !== msgId));
    if (pinnedMessageId === msgId) setPinnedMessageId(null);
    showNotice('Message removed');
  };

  // Retry failed message
  const handleRetryFailed = (msgId: string) => {
    setMessages(prev =>
      prev.map(m => (m.id === msgId ? { ...m, status: 'delivered' } : m))
    );
    showNotice('Message sent successfully');
  };

  if (!isOpen) return null;

  const pinnedMessage = messages.find(m => m.id === pinnedMessageId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Toast Notification */}
      {copyNotice && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-60 px-4 py-2 bg-neutral-900/95 text-white text-xs font-medium rounded-full shadow-lg border border-neutral-700/80 backdrop-blur-md animate-in slide-in-from-top-3 fade-in duration-150">
          {copyNotice}
        </div>
      )}

      {/* Coss Chat Window */}
      <div className="relative flex flex-col w-full max-w-2xl h-[92vh] max-h-[820px] bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden text-neutral-900 dark:text-neutral-100 font-sans">
        
        {/* ================================================================= */}
        {/* 1. COSS UI CHAT HEADER */}
        {/* ================================================================= */}
        <div className="relative z-20 flex items-center justify-between px-5 py-3.5 border-b border-neutral-200/80 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            {/* Header Avatar */}
            <div className="relative size-9 rounded-full bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
              <span>CO</span>
              <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-neutral-900" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm leading-tight truncate">
                  {scenario === 'flow' ? flowName || 'Chatbot Flow' : 'The Studio'}
                </h3>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                  Coss UI
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {scenario === 'flow'
                  ? 'Interactive Node & Edge Simulator'
                  : 'Maya Chen, Jordan Lee, Alex Morgan, and You'}
              </p>
            </div>
          </div>

          {/* Header Actions & Scenario Selector */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Scenario Picker Dropdown */}
            <div className="relative">
              <select
                aria-label="Select Coss UI Scenario"
                value={scenario}
                onChange={e => loadScenario(e.target.value as ChatScenario)}
                className="text-xs bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 rounded-full px-3 py-1.5 font-medium border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer transition-colors"
              >
                <option value="flow">🤖 Bot Flow</option>
                <option value="conversation">💬 Coss Conversation</option>
                <option value="pinned">📌 Pinned Message</option>
                <option value="unread">👀 Unread Messages</option>
                <option value="typing">✍️ Someone Typing</option>
                <option value="offline">📶 Offline Mode</option>
                <option value="reconnecting">🔄 Reconnecting</option>
                <option value="failed">⚠️ Delivery & Retry</option>
                <option value="long">📜 Long Message</option>
                <option value="empty">✨ First Message</option>
              </select>
            </div>

            {/* Sound Mute/Unmute */}
            <button
              onClick={() => {
                setSoundEnabled(!soundEnabled);
                showNotice(soundEnabled ? 'Sound muted' : 'Sound enabled');
              }}
              title={soundEnabled ? 'Mute sound chimes' : 'Enable sound chimes'}
              className="p-2 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors"
            >
              {soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4 text-neutral-400" />}
            </button>

            {/* Reset / Restart */}
            <button
              onClick={() => {
                loadScenario(scenario);
                showNotice('Chat simulator restarted');
              }}
              title="Restart simulator"
              className="p-2 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors"
            >
              <RotateCcw className="size-4" />
            </button>

            {/* Close */}
            <button
              onClick={onClose}
              title="Close simulator"
              className="p-2 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full transition-colors"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 2. PINNED MESSAGE BANNER (coss.com/ui/chat signature) */}
        {/* ================================================================= */}
        {pinnedMessage && (
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-2 border-b border-neutral-200/70 dark:border-neutral-800/80 bg-neutral-50/90 dark:bg-neutral-900/90 text-xs">
            <button
              onClick={() => jumpToMessage(pinnedMessage.id)}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity"
              title="Click to jump to pinned message"
            >
              <Pin className="size-3.5 text-neutral-500 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-neutral-600 dark:text-neutral-300 mr-1.5">
                  Pinned:
                </span>
                <span className="text-neutral-700 dark:text-neutral-300 font-normal truncate">
                  {pinnedMessage.text}
                </span>
              </div>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => jumpToMessage(pinnedMessage.id)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded"
                title="Jump"
              >
                <ChevronRight className="size-3.5" />
              </button>
              <button
                onClick={() => setPinnedMessageId(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded"
                title="Unpin"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* 3. STATUS BARS (Offline / Reconnecting) */}
        {/* ================================================================= */}
        {(scenario === 'offline' || scenario === 'reconnecting') && (
          <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <WifiOff className="size-3.5 shrink-0" />
              <span>
                {scenario === 'offline'
                  ? 'You’re offline. Messages will send when connection is restored.'
                  : 'Reconnecting to chat…'}
              </span>
            </div>
            <button
              onClick={() => {
                setScenario('reconnecting');
                setTimeout(() => {
                  setScenario('conversation');
                  showNotice('Reconnected to chat');
                }, 1200);
              }}
              className="px-2.5 py-1 bg-amber-200/70 hover:bg-amber-300/80 dark:bg-amber-800/50 dark:hover:bg-amber-700/60 rounded text-[11px] font-semibold transition-colors flex items-center gap-1"
            >
              <RefreshCw className="size-3" /> Reconnect
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* 4. CONVERSATION TIMELINE */}
        {/* ================================================================= */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative flex-1 overflow-y-auto px-4 py-5 space-y-4 bg-neutral-50/50 dark:bg-neutral-950/30"
        >
          {/* Empty State */}
          {messages.length === 0 && !isTyping && (
            <div className="flex flex-col items-center justify-center h-full text-center p-6 text-neutral-400 dark:text-neutral-500">
              <MessageSquare className="size-10 mb-3 stroke-[1.25] opacity-50" />
              <p className="font-semibold text-sm text-neutral-700 dark:text-neutral-300">
                No messages yet
              </p>
              <p className="text-xs max-w-xs mt-1">
                Say hello or pick a scenario above to test the rich Coss UI chat features.
              </p>
            </div>
          )}

          {/* Sticky Date Pill */}
          {messages.length > 0 && (
            <div className="sticky top-1 z-10 flex justify-center pointer-events-none">
              <span className="px-3 py-1 bg-white/90 dark:bg-neutral-800/90 text-neutral-600 dark:text-neutral-300 border border-neutral-200/80 dark:border-neutral-700/80 text-[10px] font-semibold tracking-wider uppercase rounded-full shadow-xs backdrop-blur-sm">
                Today
              </span>
            </div>
          )}

          {/* Messages List */}
          {messages.map((msg, index) => {
            const isUser = msg.sender === 'user';
            const isSystem = msg.sender === 'system';
            const isHighlighted = highlightedMsgId === msg.id;
            const isPinned = pinnedMessageId === msg.id;

            return (
              <React.Fragment key={msg.id}>
                {/* Coss Unread Divider */}
                {unreadDividerIndex === index && (
                  <div className="flex items-center gap-3 my-4">
                    <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                    <span className="px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 rounded-full border border-indigo-200 dark:border-indigo-800">
                      New messages
                    </span>
                    <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                )}

                {/* System Message */}
                {isSystem ? (
                  <div
                    ref={el => {
                      messageRefs.current[msg.id] = el;
                    }}
                    className="flex justify-center my-2"
                  >
                    <span className="px-3 py-1.5 text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800/80 rounded-full border border-neutral-200 dark:border-neutral-700 text-center max-w-md">
                      {msg.text}
                    </span>
                  </div>
                ) : (
                  /* Standard Incoming / Outgoing Message Bubble Group */
                  <div
                    ref={el => {
                      messageRefs.current[msg.id] = el;
                    }}
                    className={`group/message relative flex gap-2.5 max-w-[85%] sm:max-w-[78%] transition-all duration-300 ${
                      isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'
                    } ${isHighlighted ? 'ring-2 ring-indigo-500 ring-offset-2 rounded-2xl' : ''}`}
                  >
                    {/* Message Avatar */}
                    <div
                      className={`size-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 select-none shadow-xs mt-0.5 ${
                        msg.authorColor || 'bg-neutral-200 text-neutral-800'
                      }`}
                      title={msg.authorName}
                    >
                      {msg.authorInitials || (isUser ? 'SR' : 'AI')}
                    </div>

                    <div className="flex flex-col min-w-0">
                      {/* Author Header */}
                      <div
                        className={`flex items-baseline gap-2 mb-1 px-1 ${
                          isUser ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                          {msg.authorName}
                        </span>
                        {msg.authorRole && (
                          <span className="text-[10px] text-neutral-400 font-medium">
                            {msg.authorRole}
                          </span>
                        )}
                        <span className="text-[10px] text-neutral-400 font-normal">
                          {msg.timestamp}
                        </span>
                        {isPinned && (
                          <span
                            title="Pinned message"
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400"
                          >
                            <Pin className="size-3" />
                          </span>
                        )}
                      </div>

                      {/* Bubble with Embedded Quote Reference & Action Toolbar */}
                      <div className="relative group/bubble">
                        <div
                          className={`relative px-4 py-3 text-xs sm:text-sm leading-relaxed rounded-2xl shadow-xs break-words ${
                            isUser
                              ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded-tr-xs'
                              : 'bg-white dark:bg-neutral-850 text-neutral-900 dark:text-neutral-100 border border-neutral-200/90 dark:border-neutral-800 rounded-tl-xs'
                          }`}
                        >
                          {/* Forwarded tag */}
                          {msg.forwarded && (
                            <div className="text-[10px] italic text-neutral-400 mb-1 flex items-center gap-1">
                              <span>Forwarded message</span>
                            </div>
                          )}

                          {/* Quoted Reply Reference */}
                          {msg.replyTo && (
                            <button
                              type="button"
                              onClick={() => jumpToMessage(msg.replyTo!.id)}
                              className={`flex items-start gap-1.5 p-2 mb-2 rounded-lg text-left text-xs transition-colors w-full border ${
                                isUser
                                  ? 'bg-neutral-800/80 text-neutral-200 border-neutral-700 hover:bg-neutral-700/80'
                                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200/80 dark:hover:bg-neutral-700/80'
                              }`}
                            >
                              <CornerDownRight className="size-3.5 mt-0.5 shrink-0 opacity-70" />
                              <div className="min-w-0">
                                <div className="font-semibold text-[11px] truncate">
                                  {msg.replyTo.author}
                                </div>
                                <div className="text-[11px] opacity-80 truncate line-clamp-1">
                                  {msg.replyTo.text}
                                </div>
                              </div>
                            </button>
                          )}

                          {/* Message Text */}
                          <div className="whitespace-pre-line">{msg.text}</div>

                          {/* Interactive Flow Buttons (Choice Chips) */}
                          {msg.buttons && msg.buttons.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                              {msg.buttons.map(btn => (
                                <button
                                  key={btn.id}
                                  onClick={() => handleButtonClick(btn)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 transition-all hover:-translate-y-0.5 active:scale-95 shadow-2xs"
                                >
                                  <span>{btn.text}</span>
                                  <ChevronRight className="size-3 text-neutral-400" />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Message Status & Receipts Indicator */}
                          {isUser && msg.status && (
                            <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-neutral-400">
                              {msg.status === 'sending' && (
                                <span className="flex items-center gap-1">
                                  <Clock className="size-3 animate-spin" /> Sending…
                                </span>
                              )}
                              {msg.status === 'sent' && (
                                <span className="flex items-center gap-1" title="Sent">
                                  <Check className="size-3" />
                                </span>
                              )}
                              {msg.status === 'delivered' && (
                                <span className="flex items-center gap-1" title="Delivered">
                                  <CheckCheck className="size-3" />
                                </span>
                              )}
                              {msg.status === 'read' && (
                                <span className="flex items-center gap-1 text-sky-400" title="Read">
                                  <CheckCheck className="size-3" />
                                </span>
                              )}
                              {msg.status === 'failed' && (
                                <button
                                  onClick={() => handleRetryFailed(msg.id)}
                                  className="flex items-center gap-1 text-rose-500 font-semibold hover:underline"
                                  title="Failed to deliver. Click to retry."
                                >
                                  <AlertCircle className="size-3" /> Not delivered · Retry
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* ======================================================= */}
                        {/* COSS HOVER ACTION TOOLBAR (Reply, React, Pin, Copy, Info) */}
                        {/* ======================================================= */}
                        <div
                          className={`absolute -top-3 z-30 flex items-center gap-0.5 p-0.5 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 shadow-md opacity-0 group-hover/message:opacity-100 transition-opacity ${
                            isUser ? 'left-0 -translate-x-3/4' : 'right-0 translate-x-3/4'
                          }`}
                        >
                          {/* Quick React Button */}
                          <div className="relative">
                            <button
                              onClick={() =>
                                setEmojiPickerMsgId(
                                  emojiPickerMsgId === msg.id ? null : msg.id
                                )
                              }
                              title="Add reaction"
                              className="p-1.5 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                            >
                              <SmilePlus className="size-3.5" />
                            </button>

                            {/* Inline Emoji Picker Popover */}
                            {emojiPickerMsgId === msg.id && (
                              <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 p-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-full shadow-xl">
                                {EMOJI_OPTIONS.map(opt => (
                                  <button
                                    key={opt.emoji}
                                    onClick={() => handleToggleReaction(msg.id, opt.emoji)}
                                    title={opt.label}
                                    className="p-1.5 hover:scale-125 transition-transform text-base rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700"
                                  >
                                    {opt.emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Reply Button */}
                          <button
                            onClick={() => {
                              setActiveReply({
                                id: msg.id,
                                author: msg.authorName,
                                text: msg.text
                              });
                              textareaRef.current?.focus();
                            }}
                            title="Reply to message"
                            className="p-1.5 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                          >
                            <CornerDownLeft className="size-3.5" />
                          </button>

                          {/* Pin / Unpin Button */}
                          <button
                            onClick={() => handleTogglePin(msg)}
                            title={isPinned ? 'Unpin message' : 'Pin message'}
                            className={`p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors ${
                              isPinned
                                ? 'text-amber-500 font-bold'
                                : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                            }`}
                          >
                            {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                          </button>

                          {/* Copy Text Button */}
                          <button
                            onClick={() => handleCopyText(msg.text)}
                            title="Copy message"
                            className="p-1.5 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                          >
                            <Copy className="size-3.5" />
                          </button>

                          {/* Message Info Button */}
                          <button
                            onClick={() => setInfoModalMsg(msg)}
                            title="Message info"
                            className="p-1.5 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                          >
                            <Info className="size-3.5" />
                          </button>

                          {/* Delete Message Button */}
                          <button
                            onClick={() => handleDeleteMessage(msg.id)}
                            title="Delete message"
                            className="p-1.5 text-neutral-500 hover:text-rose-500 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* ======================================================= */}
                      {/* EMOJI REACTION CHIPS (coss.com/ui/chat reaction system) */}
                      {/* ======================================================= */}
                      {msg.reactions && msg.reactions.length > 0 && (
                        <div
                          className={`flex flex-wrap gap-1 mt-1.5 px-0.5 ${
                            isUser ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          {msg.reactions.map(r => (
                            <button
                              key={r.emoji}
                              onClick={() => handleToggleReaction(msg.id, r.emoji)}
                              title={`Reacted by: ${r.members.join(', ')}`}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full border transition-all active:scale-90 ${
                                r.hasReacted
                                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/60 dark:border-indigo-700 dark:text-indigo-300 font-semibold'
                                  : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50 dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-300'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              <span className="text-[11px] font-medium">{r.count}</span>
                            </button>
                          ))}
                          <button
                            onClick={() =>
                              setEmojiPickerMsgId(
                                emojiPickerMsgId === msg.id ? null : msg.id
                              )
                            }
                            className="inline-flex items-center justify-center size-6 rounded-full border border-dashed border-neutral-300 dark:border-neutral-700 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:border-neutral-400 text-xs transition-colors"
                            title="Add reaction"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="flex items-center gap-2.5 max-w-xs animate-in fade-in duration-200">
              <div className="size-8 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center font-bold text-xs shrink-0 text-neutral-600 dark:text-neutral-300 shadow-xs">
                AI
              </div>
              <div className="flex items-center gap-1 px-3.5 py-2.5 rounded-2xl rounded-tl-xs bg-white dark:bg-neutral-850 border border-neutral-200 dark:border-neutral-800 shadow-xs">
                <span className="size-2 rounded-full bg-neutral-400 dark:bg-neutral-500 animate-bounce" />
                <span className="size-2 rounded-full bg-neutral-400 dark:bg-neutral-500 animate-bounce [animation-delay:0.2s]" />
                <span className="size-2 rounded-full bg-neutral-400 dark:bg-neutral-500 animate-bounce [animation-delay:0.4s]" />
                <span className="text-[11px] text-neutral-500 ml-1.5 font-medium">
                  {typingLabel}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Floating Jump to Latest Button */}
        {showScrollBottom && (
          <div className="absolute bottom-24 right-6 z-30">
            <button
              onClick={() => scrollToBottom('smooth')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded-full shadow-lg hover:opacity-90 active:scale-95 text-xs font-semibold transition-all"
            >
              <ArrowDown className="size-3.5" />
              <span>Latest</span>
            </button>
          </div>
        )}

        {/* ================================================================= */}
        {/* 5. COSS ADAPTIVE COMPOSER (coss.com/ui/chat signature design) */}
        {/* ================================================================= */}
        <div className="relative z-20 px-4 pt-2 pb-4 bg-white dark:bg-neutral-900 border-t border-neutral-200/80 dark:border-neutral-800">
          
          {/* Replying Banner */}
          {activeReply && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 mb-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-700 dark:text-neutral-300 animate-in fade-in duration-150">
              <div className="flex items-center gap-2 min-w-0">
                <CornerDownRight className="size-3.5 text-neutral-500 shrink-0" />
                <span className="font-semibold">{activeReply.author}:</span>
                <span className="truncate opacity-80">{activeReply.text}</span>
              </div>
              <button
                onClick={() => setActiveReply(null)}
                className="p-1 hover:text-neutral-900 dark:hover:text-white rounded"
                title="Cancel reply"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {/* Composer Input Frame */}
          <form
            onSubmit={handleSendMessage}
            className="flex flex-col rounded-2xl border border-neutral-200 dark:border-neutral-700 focus-within:border-neutral-400 dark:focus-within:border-neutral-500 bg-neutral-50/60 dark:bg-neutral-950/40 p-2 transition-colors shadow-2xs"
          >
            {/* Textarea */}
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={
                activeReply ? `Reply to ${activeReply.author}…` : 'Message the group…'
              }
              className="w-full resize-none bg-transparent px-2 py-1 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none min-h-[38px] max-h-32"
            />

            {/* Composer Toolbar */}
            <div className="flex items-center justify-between pt-1 border-t border-neutral-200/50 dark:border-neutral-800/80 mt-1">
              {/* Shortcut buttons */}
              <div className="flex items-center gap-1">
                {/* Emoji Shortcut */}
                <button
                  type="button"
                  onClick={() => {
                    setInputText(prev => prev + ' 😊');
                    textareaRef.current?.focus();
                  }}
                  title="Insert emoji"
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
                >
                  <Smile className="size-4" />
                </button>

                {/* Mention Shortcut */}
                <button
                  type="button"
                  onClick={() => {
                    setInputText(prev => prev + ' @');
                    textareaRef.current?.focus();
                  }}
                  title="Mention someone"
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
                >
                  <AtSign className="size-4" />
                </button>

                {/* Attachment Shortcut */}
                <button
                  type="button"
                  onClick={() => showNotice('Attachment preview simulated')}
                  title="Attach file"
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
                >
                  <Paperclip className="size-4" />
                </button>
              </div>

              {/* Keyboard Hint & Signature ArrowUp Send Button */}
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-block text-[11px] text-neutral-400 select-none">
                  Enter to send · Shift + Enter for new line
                </span>

                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className={`size-8 rounded-full flex items-center justify-center transition-all ${
                    inputText.trim()
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 hover:scale-105 active:scale-95 shadow-xs'
                      : 'bg-neutral-200 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-600 cursor-not-allowed'
                  }`}
                  title="Send message"
                >
                  <ArrowUp className="size-4 stroke-[2.25]" />
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* ================================================================= */}
        {/* 6. MESSAGE INFO DIALOG (coss.com/ui/chat message info) */}
        {/* ================================================================= */}
        {infoModalMsg && (
          <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="w-full max-w-sm p-5 bg-white dark:bg-neutral-850 rounded-2xl border border-neutral-200 dark:border-neutral-700 shadow-2xl space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-700 pb-3">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Info className="size-4 text-indigo-500" />
                  <span>Message Details</span>
                </div>
                <button
                  onClick={() => setInfoModalMsg(null)}
                  className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-neutral-600 dark:text-neutral-300">
                <div className="flex justify-between">
                  <span className="text-neutral-400">Author:</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">
                    {infoModalMsg.authorName} ({infoModalMsg.authorRole || infoModalMsg.sender})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Timestamp:</span>
                  <span>{infoModalMsg.timestamp}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Date:</span>
                  <span>{infoModalMsg.dateLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Delivery Status:</span>
                  <span className="capitalize font-medium text-emerald-600 dark:text-emerald-400">
                    {infoModalMsg.status || 'delivered'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Length:</span>
                  <span>{infoModalMsg.text.length} characters</span>
                </div>
                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-neutral-400 block mb-1">Content:</span>
                  <p className="p-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-mono text-[11px] max-h-32 overflow-y-auto">
                    {infoModalMsg.text}
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setInfoModalMsg(null)}
                  className="px-4 py-1.5 bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded-lg font-semibold hover:opacity-90"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
