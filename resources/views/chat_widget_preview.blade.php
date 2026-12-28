<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>{{ $widget->title }}</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: #ffffff;
            color: #171717;
            display: flex;
            flex-direction: column;
            height: 100vh;
            overflow: hidden;
            -webkit-font-smoothing: antialiased;
        }

        body.coss-expanded {
            max-width: 840px;
            margin: 0 auto;
            box-shadow: 0 0 50px rgba(0,0,0,0.14);
            border-left: 1px solid #e5e5e5;
            border-right: 1px solid #e5e5e5;
        }
        body.coss-expanded .coss-body {
            padding: 24px 28px;
        }
        body.coss-expanded .coss-msg-group {
            max-width: 80%;
        }

        /* Coss UI Chat Header */
        .coss-header {
            background: #ffffff;
            border-bottom: 1px solid #e5e5e5;
            padding: 12px 16px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-shrink: 0;
            position: sticky;
            top: 0;
            z-index: 10;
        }
        .header-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .coss-avatar {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            background: #171717;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            flex-shrink: 0;
        }
        .online-dot {
            width: 9px;
            height: 9px;
            border-radius: 50%;
            background: #10b981;
            box-shadow: 0 0 0 2px #ffffff;
            position: absolute;
            bottom: -1px;
            right: -1px;
        }
        .title-box { min-width: 0; }
        .title-box h3 {
            font-size: 13.5px;
            font-weight: 600;
            color: #171717;
            line-height: 1.25;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .status-pill {
            display: flex;
            align-items: center;
            gap: 5px;
            font-size: 11px;
            color: #737373;
            margin-top: 2px;
        }
        .pulse-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #10b981;
            animation: pulse 2s infinite;
        }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

        /* Coss UI Conversation Stream */
        .coss-body {
            flex: 1;
            padding: 16px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 14px;
            background: #fafafa;
        }
        .date-badge {
            align-self: center;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            font-weight: 600;
            color: #a3a3a3;
            background: #f5f5f5;
            border: 1px solid #e5e5e5;
            padding: 3px 10px;
            border-radius: 12px;
        }

        .coss-msg-group {
            display: flex;
            gap: 8px;
            max-width: 88%;
            animation: cossFadeIn 0.18s ease-out;
        }
        .coss-msg-group.bot,
        .coss-msg-group.agent {
            align-self: flex-start;
        }
        .coss-msg-group.visitor {
            align-self: flex-end;
            flex-direction: row-reverse;
        }
        .coss-msg-group.system {
            align-self: center;
            max-width: 90%;
            justify-content: center;
            flex-direction: column;
            align-items: center;
        }

        .coss-msg-avatar {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            background: #171717;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            margin-top: 2px;
        }
        .coss-msg-avatar.visitor {
            background: #e5e5e5;
            color: #525252;
        }
        .coss-msg-avatar.agent {
            background: #0284c7;
            color: #ffffff;
        }
        .coss-agent-badge {
            display: inline-flex;
            align-items: center;
            font-size: 9.5px;
            font-weight: 600;
            background: #e0f2fe;
            color: #0369a1;
            padding: 1px 5px;
            border-radius: 4px;
            margin-left: 5px;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }

        .coss-msg-content {
            display: flex;
            flex-direction: column;
            gap: 3px;
            min-width: 0;
        }
        .coss-msg-header {
            display: flex;
            align-items: baseline;
            gap: 6px;
            padding: 0 2px;
        }
        .coss-sender-name {
            font-size: 11px;
            font-weight: 600;
            color: #171717;
        }
        .coss-timestamp {
            font-size: 10px;
            color: #a3a3a3;
        }

        .coss-bubble {
            padding: 10px 14px;
            font-size: 13px;
            line-height: 1.45;
            word-break: break-word;
            box-shadow: 0 1px 2px rgba(0,0,0,0.03);
        }
        .coss-msg-group.bot .coss-bubble,
        .coss-msg-group.agent .coss-bubble {
            background: #ffffff;
            color: #171717;
            border: 1px solid #e5e5e5;
            border-radius: 18px;
            border-top-left-radius: 4px;
        }
@php
    $safeBrandColor = preg_match('/^#[0-9a-fA-F]{3,8}$/', (string) ($widget->brand_color ?? ''))
        ? (string) $widget->brand_color
        : '#171717';
@endphp
        .coss-msg-group.visitor .coss-bubble {
            background: {{ $safeBrandColor }};
            color: #ffffff;
            border-radius: 18px;
            border-top-right-radius: 4px;
        }
        .coss-msg-group.system .coss-bubble {
            background: #f5f5f5;
            color: #525252;
            border: 1px solid #e5e5e5;
            border-radius: 16px;
            font-size: 11.5px;
            padding: 6px 12px;
            text-align: center;
        }

        /* Coss Interactive Quick-Reply Option Chips */
        .coss-buttons-box {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 5px;
        }
        .coss-choice-chip {
            background: #ffffff;
            border: 1px solid #e5e5e5;
            color: #262626;
            border-radius: 12px;
            padding: 6px 12px;
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.02);
            transition: all 0.15s ease;
        }
        .coss-choice-chip:hover {
            background: #f5f5f5;
            border-color: #d4d4d4;
            transform: translateY(-1px);
        }
        .coss-choice-chip:active {
            transform: scale(0.97);
        }
        .coss-choice-chip svg {
            width: 12px;
            height: 12px;
            color: #a3a3a3;
            transition: transform 0.15s;
        }
        .coss-choice-chip:hover svg {
            transform: translateX(1px);
            color: #525252;
        }

        /* CSAT Stars */
        .csat-box {
            background: #ffffff;
            border: 1px solid #e5e5e5;
            border-radius: 14px;
            padding: 12px;
            text-align: center;
            width: 100%;
            margin-top: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.03);
        }
        .stars-row { display: flex; justify-content: center; gap: 8px; margin: 8px 0; font-size: 22px; cursor: pointer; }
        .star-item { color: #d4d4d4; transition: color 0.15s, transform 0.15s; }
        .star-item:hover, .star-item.active { color: #f59e0b; transform: scale(1.1); }

        /* Coss Bouncing 3-Dot Typing Indicator */
        .coss-typing-group {
            display: none;
            align-items: flex-start;
            gap: 8px;
            max-width: 80%;
            animation: cossFadeIn 0.15s ease-out;
        }
        .coss-typing-bubble {
            background: #ffffff;
            border: 1px solid #e5e5e5;
            border-radius: 18px;
            border-top-left-radius: 4px;
            padding: 10px 14px;
            display: flex;
            align-items: center;
            gap: 4px;
            height: 36px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.03);
        }
        .coss-typing-dot {
            width: 5px;
            height: 5px;
            border-radius: 50%;
            background: #a3a3a3;
            animation: cossBounce 1.4s infinite ease-in-out both;
        }
        .coss-typing-dot:nth-child(1) { animation-delay: -0.32s; }
        .coss-typing-dot:nth-child(2) { animation-delay: -0.16s; }
        @keyframes cossBounce { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1.0); } }

        /* Coss UI Signature Composer */
        .coss-footer {
            padding: 12px;
            background: #ffffff;
            border-top: 1px solid #e5e5e5;
            flex-shrink: 0;
        }
        .coss-composer-card {
            border: 1px solid #e5e5e5;
            border-radius: 16px;
            background: #fafafa;
            padding: 8px 10px;
            box-shadow: 0 1px 2px rgba(0,0,0,0.02);
            transition: all 0.2s ease;
        }
        .coss-composer-card:focus-within {
            border-color: #a3a3a3;
            background: #ffffff;
            box-shadow: 0 0 0 3px rgba(0,0,0,0.04);
        }
        .coss-textarea {
            width: 100%;
            resize: none;
            border: none;
            background: transparent;
            font-family: inherit;
            font-size: 13px;
            color: #171717;
            outline: none;
            line-height: 1.4;
            max-height: 100px;
            min-height: 28px;
        }
        .coss-textarea::placeholder { color: #a3a3a3; }

        .coss-composer-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-top: 1px solid #f0f0f0;
            padding-top: 6px;
            margin-top: 4px;
        }
        .coss-composer-hint {
            font-size: 10px;
            color: #a3a3a3;
            display: flex;
            align-items: center;
            gap: 4px;
        }
        .coss-kbd {
            font-family: inherit;
            background: #f5f5f5;
            border: 1px solid #e5e5e5;
            border-radius: 4px;
            padding: 1px 4px;
            color: #525252;
            font-size: 9.5px;
        }
        .coss-submit-btn {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            background: #171717;
            color: #ffffff;
            border: none;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.15s ease;
            outline: none;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .coss-submit-btn:hover {
            background: #262626;
            transform: scale(1.05);
        }
        .coss-submit-btn:active {
            transform: scale(0.95);
        }
        .coss-submit-btn:disabled {
            opacity: 0.3;
            cursor: not-allowed;
            transform: none;
        }

        @keyframes cossFadeIn {
            from { opacity: 0; transform: translateY(4px); }
            to { opacity: 1; transform: translateY(0); }
        }

        /* Coss Pinned Banner */
        .coss-pinned-banner {
            display: none;
            align-items: center;
            justify-content: space-between;
            background: #fafafa;
            border-bottom: 1px solid #e5e5e5;
            padding: 8px 16px;
            font-size: 11.5px;
            color: #262626;
            cursor: pointer;
            transition: background 0.15s;
        }
        .coss-pinned-banner:hover { background: #f0f0f0; }
        .coss-pinned-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .coss-pinned-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11px; }

        /* Coss Quoted Reply Bar */
        .coss-reply-bar {
            display: none;
            align-items: center;
            justify-content: space-between;
            background: #f5f5f5;
            border: 1px solid #e5e5e5;
            border-radius: 10px;
            padding: 6px 10px;
            margin-bottom: 8px;
            font-size: 11.5px;
            color: #262626;
        }
        .coss-reply-left { display: flex; align-items: center; gap: 6px; min-width: 0; }
        .coss-reply-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0.8; }

        /* Coss Message Quoted Preview inside bubble */
        .coss-quote-preview {
            display: flex;
            align-items: flex-start;
            gap: 6px;
            background: rgba(0,0,0,0.04);
            border-radius: 8px;
            padding: 6px 8px;
            margin-bottom: 6px;
            font-size: 11px;
            cursor: pointer;
        }
        .coss-msg-group.visitor .coss-quote-preview {
            background: rgba(255,255,255,0.15);
        }

        /* Coss Message Hover Action Bar */
        .coss-msg-group { position: relative; }
        .coss-action-bar {
            position: absolute;
            top: -12px;
            display: none;
            align-items: center;
            gap: 2px;
            background: #ffffff;
            border: 1px solid #e5e5e5;
            border-radius: 20px;
            padding: 2px 4px;
            box-shadow: 0 2px 6px rgba(0,0,0,0.08);
            z-index: 10;
        }
        .coss-msg-group:hover .coss-action-bar { display: flex; }
        .coss-msg-group.bot .coss-action-bar,
        .coss-msg-group.agent .coss-action-bar { right: 0; }
        .coss-msg-group.visitor .coss-action-bar { left: 0; }
        .coss-act-btn {
            background: none;
            border: none;
            cursor: pointer;
            padding: 3px;
            border-radius: 50%;
            color: #737373;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.15s;
        }
        .coss-act-btn:hover { background: #f0f0f0; color: #171717; }

        /* Coss Emoji Reaction Chips */
        .coss-reactions-row {
            display: flex;
            flex-wrap: wrap;
            gap: 4px;
            margin-top: 4px;
        }
        .coss-reaction-chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: #ffffff;
            border: 1px solid #e5e5e5;
            border-radius: 12px;
            padding: 2px 6px;
            font-size: 11px;
            cursor: pointer;
            transition: transform 0.1s;
        }
        .coss-reaction-chip:active { transform: scale(0.92); }
        .coss-reaction-chip.active { background: #eff6ff; border-color: #bfdbfe; font-weight: 600; }

        /* Coss Inline Reaction Picker */
        .coss-emoji-picker-inline {
            position: absolute;
            top: 24px;
            background: #ffffff;
            border: 1px solid #e5e5e5;
            border-radius: 20px;
            padding: 4px 6px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.12);
            display: flex;
            gap: 4px;
            z-index: 20;
        }
        .coss-emoji-item {
            cursor: pointer;
            font-size: 14px;
            padding: 2px 4px;
            border-radius: 4px;
            transition: transform 0.15s;
        }
        .coss-emoji-item:hover { transform: scale(1.25); }

        .coss-pulse-highlight {
            animation: cossPulse 1.8s ease-out;
        }
        @keyframes cossPulse {
            0% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.7); }
            70% { box-shadow: 0 0 0 10px rgba(99, 102, 241, 0); }
            100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0); }
        }
    </style>
</head>
<body>
    <!-- Coss UI Header -->
    <header class="coss-header">
        <div class="header-left">
            <div class="coss-avatar" style="background: {{ $safeBrandColor }};">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="10" rx="2"></rect>
                    <circle cx="12" cy="5" r="2"></circle>
                    <path d="M12 7v4"></path>
                    <line x1="8" y1="16" x2="8.01" y2="16"></line>
                    <line x1="16" y1="16" x2="16.01" y2="16"></line>
                </svg>
                <div class="online-dot"></div>
            </div>
            <div class="title-box">
                <h3 id="widget-title">{{ $widget->title }}</h3>
                <div class="status-pill">
                    <span class="pulse-dot"></span>
                    <span id="widget-status">{{ $widget->subtitle }}</span>
                </div>
            </div>
        </div>
        <div class="header-right" style="display:flex;align-items:center;gap:4px;">
            <button id="expand-toggle-btn" class="coss-act-btn" title="Expand widget view" style="padding:6px;">
                <svg id="expand-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
                <svg id="compress-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="10" y1="14" x2="3" y2="21"></line></svg>
            </button>
            <button id="sound-toggle-btn" class="coss-act-btn" title="Toggle sound" style="padding:6px;">
                <svg id="sound-icon-on" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
                <svg id="sound-icon-off" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>
            </button>
        </div>
    </header>

    <!-- Coss Pinned Message Banner -->
    <div id="coss-pinned-banner" class="coss-pinned-banner">
        <div class="coss-pinned-left" id="coss-pinned-click">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>
            <div style="min-width:0;">
                <strong style="margin-right:4px;">Pinned:</strong>
                <span class="coss-pinned-text" id="coss-pinned-text"></span>
            </div>
        </div>
        <button id="coss-unpin-btn" class="coss-act-btn" title="Unpin">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
    </div>

    <!-- Coss UI Conversation Stream -->
    <main class="coss-body" id="chat-stream">
        <div class="date-badge">Today</div>
    </main>

    <!-- Coss Bouncing Typing Indicator -->
    <div class="coss-typing-group" id="typing-ind">
        <div class="coss-msg-avatar" style="background: {{ $safeBrandColor }};">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="10" rx="2"></rect>
                <circle cx="12" cy="5" r="2"></circle>
                <path d="M12 7v4"></path>
            </svg>
        </div>
        <div class="coss-typing-bubble">
            <span class="coss-typing-dot"></span>
            <span class="coss-typing-dot"></span>
            <span class="coss-typing-dot"></span>
        </div>
    </div>

    <!-- Coss UI Signature Message Composer -->
    <footer class="coss-footer">
        <!-- Replying quote banner -->
        <div id="coss-reply-bar" class="coss-reply-bar">
            <div class="coss-reply-left">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 10 20 15 15 20"></polyline><path d="M4 4v7a4 4 0 0 0 4 4h12"></path></svg>
                <strong id="coss-reply-author" style="margin-right:4px;"></strong>
                <span class="coss-reply-text" id="coss-reply-text"></span>
            </div>
            <button id="coss-cancel-reply-btn" class="coss-act-btn" title="Cancel reply">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        </div>
        <div class="coss-composer-card">
            <textarea
                id="chat-input"
                class="coss-textarea"
                rows="1"
                placeholder="Write a message…"
                autocomplete="off"
            ></textarea>
            <div class="coss-composer-toolbar">
                <div class="coss-composer-hint">
                    <span>Press</span>
                    <kbd class="coss-kbd">Enter ↵</kbd>
                    <span>to send</span>
                </div>
                <button id="send-btn" class="coss-submit-btn" aria-label="Send message">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="19" x2="12" y2="5"></line>
                        <polyline points="5 12 12 5 19 12"></polyline>
                    </svg>
                </button>
            </div>
        </div>
    </footer>

    <script>
        (function() {
            var widgetId = {!! \Illuminate\Support\Js::from((string) $widget->uuid) !!};
            var pageUrl = {!! \Illuminate\Support\Js::from((string) $pageUrl) !!} || window.location.href;
            var visitorToken = localStorage.getItem('gbp_chat_visitor_token') || '';
            var conversationUuid = null;
            var lastMessageId = 0;
            var chatStream = document.getElementById('chat-stream');
            var chatInput = document.getElementById('chat-input');
            var sendBtn = document.getElementById('send-btn');
            var typingInd = document.getElementById('typing-ind');
            var soundEnabled = true;
            var soundToggleBtn = document.getElementById('sound-toggle-btn');
            var soundIconOn = document.getElementById('sound-icon-on');
            var soundIconOff = document.getElementById('sound-icon-off');
            var pinnedBanner = document.getElementById('coss-pinned-banner');
            var pinnedText = document.getElementById('coss-pinned-text');
            var pinnedClick = document.getElementById('coss-pinned-click');
            var unpinBtn = document.getElementById('coss-unpin-btn');
            var pinnedMsgId = null;

            var replyBar = document.getElementById('coss-reply-bar');
            var replyAuthorEl = document.getElementById('coss-reply-author');
            var replyTextEl = document.getElementById('coss-reply-text');
            var cancelReplyBtn = document.getElementById('coss-cancel-reply-btn');
            var activeReplyQuote = null;

            // Sound Toggle
            if (soundToggleBtn) {
                soundToggleBtn.addEventListener('click', function() {
                    soundEnabled = !soundEnabled;
                    if (soundIconOn) soundIconOn.style.display = soundEnabled ? 'inline' : 'none';
                    if (soundIconOff) soundIconOff.style.display = soundEnabled ? 'none' : 'inline';
                });
            }

            // Pinned Jump & Unpin
            if (pinnedClick) {
                pinnedClick.addEventListener('click', function() {
                    if (pinnedMsgId) {
                        var target = document.getElementById(pinnedMsgId);
                        if (target) {
                            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            target.classList.add('coss-pulse-highlight');
                            setTimeout(function() { target.classList.remove('coss-pulse-highlight'); }, 2000);
                        }
                    }
                });
            }
            if (unpinBtn) {
                unpinBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    pinnedMsgId = null;
                    if (pinnedBanner) pinnedBanner.style.display = 'none';
                });
            }

            // Cancel Reply
            if (cancelReplyBtn) {
                cancelReplyBtn.addEventListener('click', function() {
                    activeReplyQuote = null;
                    if (replyBar) replyBar.style.display = 'none';
                });
            }

            function getFormattedTime() {
                var d = new Date();
                var h = d.getHours();
                var m = d.getMinutes();
                var ampm = h >= 12 ? 'PM' : 'AM';
                h = h % 12;
                h = h ? h : 12;
                m = m < 10 ? '0' + m : m;
                return h + ':' + m + ' ' + ampm;
            }

            // Web Audio API Synthesizer Chime
            function playChime() {
                if (!soundEnabled) return;
                try {
                    var ctx = new (window.AudioContext || window.webkitAudioContext)();
                    var osc = ctx.createOscillator();
                    var gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
                    gain.gain.setValueAtTime(0.12, ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.3);
                } catch(e) {}
            }

            // Auto-resizing textarea
            chatInput.addEventListener('input', function() {
                chatInput.style.height = 'auto';
                chatInput.style.height = Math.min(chatInput.scrollHeight, 100) + 'px';
            });

            // Append Coss message bubble
            function appendMessage(msg, isInitial) {
                // Deduplicate by message ID if present
                if (msg.id) {
                    var existing = document.getElementById('coss-row-' + msg.id) || document.querySelector('[data-msg-id="' + msg.id + '"]');
                    if (existing) {
                        if (Number(msg.id) > lastMessageId) {
                            lastMessageId = Number(msg.id);
                        }
                        return;
                    }
                }

                // Always advance lastMessageId if this message has a higher ID
                if (msg.id && Number(msg.id) > lastMessageId) {
                    lastMessageId = Number(msg.id);
                }

                var group = document.createElement('div');
                var type = msg.sender_type || 'bot';
                var rowId = 'coss-row-' + (msg.id || ('local-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4)));
                group.id = rowId;
                if (msg.id) {
                    group.setAttribute('data-msg-id', msg.id);
                } else if (type === 'visitor') {
                    group.setAttribute('data-local-visitor', 'true');
                }
                group.className = 'coss-msg-group ' + type;

                if (type === 'system') {
                    var sysBubble = document.createElement('div');
                    sysBubble.className = 'coss-bubble';
                    sysBubble.innerText = msg.content || '';
                    group.appendChild(sysBubble);

                    // If system message has CSAT rating
                    if (msg.metadata && msg.metadata.show_csat) {
                        var csatBox = document.createElement('div');
                        csatBox.className = 'csat-box';
                        var starSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
                        csatBox.innerHTML = '<strong style="font-size:12px;color:#262626;display:block;margin-bottom:6px;text-align:center;">Rate your experience:</strong><div class="stars-row" style="justify-content:center;">' +
                            '<span class="star-item" data-v="1">' + starSvg + '</span>' +
                            '<span class="star-item" data-v="2">' + starSvg + '</span>' +
                            '<span class="star-item" data-v="3">' + starSvg + '</span>' +
                            '<span class="star-item" data-v="4">' + starSvg + '</span>' +
                            '<span class="star-item" data-v="5">' + starSvg + '</span>' +
                            '</div>';
                        group.appendChild(csatBox);

                        setTimeout(function() {
                            var stars = csatBox.querySelectorAll('.star-item');
                            stars.forEach(function(s) {
                                s.onclick = function() {
                                    var val = parseInt(s.getAttribute('data-v'), 10);
                                    stars.forEach(function(st, idx) {
                                        st.classList.toggle('active', idx < val);
                                    });
                                    submitRating(val);
                                };
                            });
                        }, 50);
                    }

                    chatStream.appendChild(group);
                    chatStream.scrollTop = chatStream.scrollHeight;
                    return;
                }

                // Avatar (guarded against duplicate insertion)
                if (!group.querySelector('.coss-msg-avatar')) {
                    var avatar = document.createElement('div');
                    if (type === 'visitor') {
                        avatar.className = 'coss-msg-avatar visitor';
                        avatar.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
                    } else if (type === 'agent') {
                        avatar.className = 'coss-msg-avatar agent';
                        avatar.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
                    } else {
                        avatar.className = 'coss-msg-avatar';
                        avatar.style.background = {!! \Illuminate\Support\Js::from($safeBrandColor) !!};
                        avatar.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"></rect><circle cx="12" cy="5" r="2"></circle><path d="M12 7v4"></path></svg>';
                    }
                    group.appendChild(avatar);
                }

                // Content container
                var content = document.createElement('div');
                content.className = 'coss-msg-content';

                // Header with name & timestamp
                var header = document.createElement('div');
                header.className = 'coss-msg-header';
                if (type === 'visitor') {
                    header.style.justifyContent = 'flex-end';
                }
                var senderName = document.createElement('span');
                senderName.className = 'coss-sender-name';
                if (type === 'visitor') {
                    senderName.innerText = 'You';
                } else if (type === 'agent') {
                    senderName.innerText = msg.sender_name || 'Support Agent';
                    var badge = document.createElement('span');
                    badge.className = 'coss-agent-badge';
                    badge.innerText = 'Agent';
                    senderName.appendChild(badge);
                } else {
                    senderName.innerText = msg.sender_name || 'Assistant';
                }
                var time = document.createElement('span');
                time.className = 'coss-timestamp';
                time.innerText = getFormattedTime();
                header.appendChild(senderName);
                header.appendChild(time);
                content.appendChild(header);

                // Bubble
                var bubble = document.createElement('div');
                bubble.className = 'coss-bubble';

                // Attached Quoted Reply Reference
                if (msg.metadata && msg.metadata.reply_to) {
                    var quoteBox = document.createElement('div');
                    quoteBox.className = 'coss-quote-preview';
                    quoteBox.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 10 20 15 15 20"></polyline><path d="M4 4v7a4 4 0 0 0 4 4h12"></path></svg>';
                    var quoteSpan = document.createElement('span');
                    quoteSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
                    if (msg.metadata.reply_to.author) {
                        var authorStrong = document.createElement('strong');
                        authorStrong.textContent = String(msg.metadata.reply_to.author) + ': ';
                        quoteSpan.appendChild(authorStrong);
                    }
                    quoteSpan.appendChild(document.createTextNode(String(msg.metadata.reply_to.text || '')));
                    quoteBox.appendChild(quoteSpan);
                    if (msg.metadata.reply_to.id) {
                        quoteBox.onclick = function() {
                            var t = document.getElementById(msg.metadata.reply_to.id);
                            if (t) {
                                t.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                t.classList.add('coss-pulse-highlight');
                                setTimeout(function() { t.classList.remove('coss-pulse-highlight'); }, 2000);
                            }
                        };
                    }
                    bubble.appendChild(quoteBox);
                }

                var textSpan = document.createElement('span');
                textSpan.innerText = msg.content || '';
                bubble.appendChild(textSpan);
                content.appendChild(bubble);

                // Reaction chips row container
                var reactionsRow = document.createElement('div');
                reactionsRow.className = 'coss-reactions-row';
                content.appendChild(reactionsRow);

                // Coss Hover Action Bar
                var actBar = document.createElement('div');
                actBar.className = 'coss-action-bar';

                // React Emoji button
                var reactBtn = document.createElement('button');
                reactBtn.type = 'button';
                reactBtn.className = 'coss-act-btn';
                reactBtn.title = 'Add reaction';
                reactBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M8 14s1.5 2 4 2 4-2 4-2"></path><line x1="9" y1="9" x2="9.01" y2="9"></line><line x1="15" y1="9" x2="15.01" y2="9"></line></svg>';
                
                var pickerOpen = false;
                var pickerPopup = null;
                reactBtn.onclick = function(e) {
                    e.stopPropagation();
                    if (pickerOpen && pickerPopup) {
                        pickerPopup.remove();
                        pickerOpen = false;
                        return;
                    }
                    pickerOpen = true;
                    pickerPopup = document.createElement('div');
                    pickerPopup.className = 'coss-emoji-picker-inline';
                    var emojis = ['👍', '❤️', '😂', '😮', '👏', '🎉', '🔥'];
                    emojis.forEach(function(em) {
                        var emSpan = document.createElement('span');
                        emSpan.className = 'coss-emoji-item';
                        emSpan.innerText = em;
                        emSpan.onclick = function(ev) {
                            ev.stopPropagation();
                            addReaction(em);
                            pickerPopup.remove();
                            pickerOpen = false;
                        };
                        pickerPopup.appendChild(emSpan);
                    });
                    group.appendChild(pickerPopup);
                };

                // Add Reaction helper
                function addReaction(emoji) {
                    var existingChip = null;
                    reactionsRow.querySelectorAll('[data-emoji]').forEach(function(el) {
                        if (el.getAttribute('data-emoji') === emoji) {
                            existingChip = el;
                        }
                    });
                    if (existingChip) {
                        var countSpan = existingChip.querySelector('.count');
                        var count = parseInt(countSpan.innerText, 10) || 1;
                        if (existingChip.classList.contains('active')) {
                            count--;
                            existingChip.classList.remove('active');
                            if (count <= 0) {
                                existingChip.remove();
                            } else {
                                countSpan.innerText = count;
                            }
                        } else {
                            count++;
                            existingChip.classList.add('active');
                            countSpan.innerText = count;
                        }
                    } else {
                        var chip = document.createElement('button');
                        chip.type = 'button';
                        chip.className = 'coss-reaction-chip active';
                        chip.setAttribute('data-emoji', emoji);
                        var emNode = document.createElement('span');
                        emNode.textContent = emoji;
                        var cntNode = document.createElement('span');
                        cntNode.className = 'count';
                        cntNode.textContent = '1';
                        chip.appendChild(emNode);
                        chip.appendChild(cntNode);
                        chip.onclick = function() {
                            addReaction(emoji);
                        };
                        reactionsRow.appendChild(chip);
                    }
                }

                // Reply button
                var replyBtn = document.createElement('button');
                replyBtn.type = 'button';
                replyBtn.className = 'coss-act-btn';
                replyBtn.title = 'Reply';
                replyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"></polyline><path d="M20 18v-2a4 4 0 0 0-4-4H4"></path></svg>';
                replyBtn.onclick = function() {
                    activeReplyQuote = {
                        id: rowId,
                        author: type === 'visitor' ? 'You' : (msg.sender_name || 'Assistant'),
                        text: (msg.content || '').slice(0, 70)
                    };
                    if (replyBar && replyAuthorEl && replyTextEl) {
                        replyAuthorEl.innerText = activeReplyQuote.author + ':';
                        replyTextEl.innerText = activeReplyQuote.text;
                        replyBar.style.display = 'flex';
                    }
                    chatInput.focus();
                };

                // Pin button
                var pinBtn = document.createElement('button');
                pinBtn.type = 'button';
                pinBtn.className = 'coss-act-btn';
                pinBtn.title = 'Pin message';
                pinBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="17" x2="12" y2="22"></line><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"></path></svg>';
                pinBtn.onclick = function() {
                    pinnedMsgId = rowId;
                    if (pinnedBanner && pinnedText) {
                        pinnedText.innerText = (msg.content || '').slice(0, 80);
                        pinnedBanner.style.display = 'flex';
                    }
                };

                // Copy button
                var copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'coss-act-btn';
                copyBtn.title = 'Copy text';
                copyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
                copyBtn.onclick = function() {
                    navigator.clipboard.writeText(msg.content || '');
                };

                actBar.appendChild(reactBtn);
                actBar.appendChild(replyBtn);
                actBar.appendChild(pinBtn);
                actBar.appendChild(copyBtn);
                group.appendChild(actBar);

                // Buttons choices
                if (msg.metadata && msg.metadata.buttons && msg.metadata.buttons.length > 0) {
                    var btnBox = document.createElement('div');
                    btnBox.className = 'coss-buttons-box';
                    msg.metadata.buttons.forEach(function(b) {
                        var btn = document.createElement('button');
                        btn.className = 'coss-choice-chip';
                        var btnLabel = document.createElement('span');
                        btnLabel.textContent = b.text || '';
                        btn.appendChild(btnLabel);
                        btn.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>');
                        btn.onclick = function() {
                            sendPayload(b.text, b.id || b.targetNodeId);
                            btnBox.style.pointerEvents = 'none';
                            btnBox.style.opacity = '0.6';
                        };
                        btnBox.appendChild(btn);
                    });
                    content.appendChild(btnBox);
                }

                // CSAT survey
                if (msg.metadata && msg.metadata.show_csat) {
                    var csatBox = document.createElement('div');
                    csatBox.className = 'csat-box';
                    var starSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
                    csatBox.innerHTML = '<strong style="font-size:12px;color:#262626;">Rate your experience:</strong><div class="stars-row">' +
                        '<span class="star-item" data-v="1">' + starSvg + '</span>' +
                        '<span class="star-item" data-v="2">' + starSvg + '</span>' +
                        '<span class="star-item" data-v="3">' + starSvg + '</span>' +
                        '<span class="star-item" data-v="4">' + starSvg + '</span>' +
                        '<span class="star-item" data-v="5">' + starSvg + '</span>' +
                        '</div>';
                    content.appendChild(csatBox);

                    setTimeout(function() {
                        var stars = csatBox.querySelectorAll('.star-item');
                        stars.forEach(function(s) {
                            s.onclick = function() {
                                var val = parseInt(s.getAttribute('data-v'), 10);
                                stars.forEach(function(st, idx) {
                                    st.classList.toggle('active', idx < val);
                                });
                                submitRating(val);
                            };
                        });
                    }, 50);
                }

                var shouldAutoScroll = isInitial || type === 'visitor' || (chatStream.scrollHeight - chatStream.scrollTop - chatStream.clientHeight < 140);
                group.appendChild(content);
                chatStream.appendChild(group);
                if (shouldAutoScroll) {
                    chatStream.scrollTop = chatStream.scrollHeight;
                }

                if (!isInitial && type !== 'visitor') {
                    playChime();
                }

                if (msg.id && msg.id > lastMessageId) {
                    lastMessageId = msg.id;
                }
            }

            // Init session
            fetch('/api/chat/public/init', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({
                    widget_id: widgetId,
                    visitor_token: visitorToken,
                    page_url: pageUrl
                })
            })
            .then(function(res) { return res.json(); })
            .then(function(data) {
                if (data.success) {
                    visitorToken = data.visitor_token;
                    localStorage.setItem('gbp_chat_visitor_token', visitorToken);
                    conversationUuid = data.conversation_uuid;

                    if (data.assigned_agent) {
                        document.getElementById('widget-status').innerText = 'Connected with ' + data.assigned_agent.name;
                    }

                    if (data.messages && data.messages.length > 0) {
                        data.messages.forEach(function(m) {
                            appendMessage(m, true);
                        });
                    }

                    startPolling();
                }
            })
            .catch(function(err) {
                console.error('Failed to init chat session', err);
            });

            // Send message or choice
            function sendPayload(text, buttonPayload) {
                if (!conversationUuid) return;

                var replyMeta = activeReplyQuote ? { reply_to: activeReplyQuote } : null;
                appendMessage({ sender_type: 'visitor', content: text, metadata: replyMeta }, false);
                if (replyBar) replyBar.style.display = 'none';
                activeReplyQuote = null;

                typingInd.style.display = 'flex';
                chatStream.scrollTop = chatStream.scrollHeight;

                fetch('/api/chat/public/message', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({
                        conversation_uuid: conversationUuid,
                        content: text,
                        button_payload: buttonPayload,
                        visitor_token: visitorToken
                    })
                })
                .then(function(res) { return res.json(); })
                .then(function(data) {
                    typingInd.style.display = 'none';
                    if (data.success && data.messages) {
                        data.messages.forEach(function(m) {
                            if (m.sender_type === 'visitor') {
                                // Link server ID to local pending visitor element
                                var pendingEl = document.querySelector('.coss-msg-group.visitor[data-local-visitor="true"]');
                                if (pendingEl) {
                                    pendingEl.removeAttribute('data-local-visitor');
                                    pendingEl.id = 'coss-row-' + m.id;
                                    pendingEl.setAttribute('data-msg-id', m.id);
                                    if (Number(m.id) > lastMessageId) {
                                        lastMessageId = Number(m.id);
                                    }
                                } else if (!document.getElementById('coss-row-' + m.id) && !document.querySelector('[data-msg-id="' + m.id + '"]')) {
                                    appendMessage(m, false);
                                }
                            } else if (Number(m.id) > lastMessageId) {
                                appendMessage(m, false);
                            }
                        });
                    }
                })
                .catch(function() {
                    typingInd.style.display = 'none';
                });
            }

            function submitRating(rating) {
                if (!conversationUuid || !visitorToken) return;
                fetch('/api/chat/public/feedback', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        conversation_uuid: conversationUuid,
                        visitor_token: visitorToken,
                        rating: rating
                    })
                });
            }

            // Polling sync (completely silent in background, pauses when tab is hidden)
            function startPolling() {
                setInterval(function() {
                    if (document.hidden || !conversationUuid || !visitorToken) return;
                    fetch('/api/chat/public/sync?conversation_uuid=' + encodeURIComponent(conversationUuid) + '&visitor_token=' + encodeURIComponent(visitorToken) + '&after_id=' + lastMessageId, { cache: 'no-store' })
                    .then(function(res) { return res.json(); })
                    .then(function(data) {
                        if (data.success && data.messages) {
                            data.messages.forEach(function(m) {
                                if (m.sender_type === 'visitor') {
                                    // Check if this visitor message was already appended locally
                                    if (document.getElementById('coss-row-' + m.id) || document.querySelector('[data-msg-id="' + m.id + '"]')) {
                                        if (Number(m.id) > lastMessageId) lastMessageId = Number(m.id);
                                        return;
                                    }
                                    var pendingEl = document.querySelector('.coss-msg-group.visitor[data-local-visitor="true"]');
                                    if (pendingEl) {
                                        pendingEl.removeAttribute('data-local-visitor');
                                        pendingEl.id = 'coss-row-' + m.id;
                                        pendingEl.setAttribute('data-msg-id', m.id);
                                        if (Number(m.id) > lastMessageId) lastMessageId = Number(m.id);
                                        return;
                                    }
                                }
                                appendMessage(m, false);
                            });
                        }
                        if (data.assigned_agent) {
                            var statusEl = document.getElementById('widget-status');
                            var nextStatus = 'Connected with ' + data.assigned_agent.name;
                            if (statusEl && statusEl.innerText !== nextStatus) {
                                statusEl.innerText = nextStatus;
                            }
                        }
                    })
                    .catch(function() {});
                }, 3000);
            }

            // Expand / Compress widget view button
            var expandBtn = document.getElementById('expand-toggle-btn');
            var expandIcon = document.getElementById('expand-icon');
            var compressIcon = document.getElementById('compress-icon');
            var isExpanded = false;
            if (expandBtn) {
                expandBtn.onclick = function() {
                    isExpanded = !isExpanded;
                    if (isExpanded) {
                        document.body.classList.add('coss-expanded');
                        if (expandIcon) expandIcon.style.display = 'none';
                        if (compressIcon) compressIcon.style.display = 'block';
                    } else {
                        document.body.classList.remove('coss-expanded');
                        if (expandIcon) expandIcon.style.display = 'block';
                        if (compressIcon) compressIcon.style.display = 'none';
                    }
                    try {
                        window.parent.postMessage({ type: 'gbp_chat_toggle_expand', expanded: isExpanded }, '*');
                    } catch(e) {}
                };
            }

            // Enter key to send (Shift+Enter for newline)
            chatInput.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    var val = chatInput.value.trim();
                    if (val) {
                        sendPayload(val, null);
                        chatInput.value = '';
                        chatInput.style.height = 'auto';
                    }
                }
            });

            sendBtn.addEventListener('click', function() {
                var val = chatInput.value.trim();
                if (val) {
                    sendPayload(val, null);
                    chatInput.value = '';
                    chatInput.style.height = 'auto';
                }
            });
        })();
    </script>
</body>
</html>
