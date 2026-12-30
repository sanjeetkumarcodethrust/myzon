import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  User,
  Send,
  Square,
  RotateCcw,
  Plus,
  Trash2,
  Sun,
  Moon,
  Sparkles,
  Maximize2,
  History,
  X,
  Wrench,
  AlertCircle,
} from 'lucide-react';
import {
  streamAiChat,
  listAiConversations,
  getAiConversation,
  deleteAiConversation,
} from '../../utils/aiApi';
import { MarkdownMessage } from './MarkdownMessage';
import { AiStructuredCards } from './AiStructuredCards';

export const WELCOME_MESSAGE =
  "Hi! I'm MyZon AI, your intelligent shopping assistant. I can help you find products, compare options, manage your cart, track orders, and answer questions about MyZon. How can I help you today?";

const SUGGESTED_QUESTIONS = [
  'Show me smartphones under ₹50,000',
  'Compare iPhone 15 Mobile Phone and OnePlus 12 5G Smartphone',
  "What is MyZon's 7-day return policy?",
  'Show my cart items and total',
];

export const MyZonAiWorkspace = ({
  mode = 'panel', // 'panel' | 'full'
  onClose,
  isExpanded = false,
  onToggleExpand,
}) => {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('myzon_ai_theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const isLight = theme === 'light';

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [showHistory, setShowHistory] = useState(mode === 'full');

  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', content: WELCOME_MESSAGE, cards: [], citations: [] },
  ]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUserPrompt, setLastUserPrompt] = useState('');

  const abortRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const toggleTheme = () => {
    const next = isLight ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem('myzon_ai_theme', next);
    } catch {
      // ignore
    }
  };

  const refreshConversations = async () => {
    try {
      const res = await listAiConversations();
      if (Array.isArray(res?.data)) setConversations(res.data);
    } catch {
      // Ignore if backend unavailable
    }
  };

  useEffect(() => {
    refreshConversations();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming, activeTool]);

  const handleNewChat = () => {
    if (abortRef.current) abortRef.current.abort();
    setIsStreaming(false);
    setActiveTool('');
    setErrorMsg('');
    setActiveConversationId(null);
    setMessages([
      { id: `welcome-${Date.now()}`, role: 'assistant', content: WELCOME_MESSAGE, cards: [], citations: [] },
    ]);
    inputRef.current?.focus();
  };

  const handleLoadConversation = async (id) => {
    if (isStreaming) return;
    setErrorMsg('');
    try {
      const res = await getAiConversation(id);
      const conv = res?.data;
      if (conv) {
        setActiveConversationId(conv.id);
        const mapped = (conv.messages || [])
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m, idx) => ({
            id: m._id || `${conv.id}-${idx}`,
            role: m.role,
            content: m.content,
            cards: m.cards || [],
            citations: m.citations || [],
            pendingAction: m.pendingAction || null,
          }));
        setMessages(
          mapped.length > 0
            ? mapped
            : [{ id: 'welcome', role: 'assistant', content: WELCOME_MESSAGE, cards: [], citations: [] }]
        );
        if (mode === 'panel') setShowHistory(false);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not load conversation.');
    }
  };

  const handleDeleteConversation = async (e, id) => {
    e.stopPropagation();
    try {
      await deleteAiConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete conversation.');
    }
  };

  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setActiveTool('');
  };

  const sendMessage = async (textToSend) => {
    const trimmed = String(textToSend || '').trim();
    if (!trimmed || isStreaming) return;

    setErrorMsg('');
    setLastUserPrompt(trimmed);
    setInput('');

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now() + 1}`;

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: trimmed },
      { id: assistantMsgId, role: 'assistant', content: '', cards: [], citations: [], pendingAction: null },
    ]);

    setIsStreaming(true);
    setActiveTool('');
    const controller = new AbortController();
    abortRef.current = controller;

    let receivedDone = false;
    let receivedError = false;

    try {
      await streamAiChat({
        message: trimmed,
        conversationId: activeConversationId,
        signal: controller.signal,
        onEvent: (evt) => {
          if (evt.type === 'meta' && evt.conversationId) {
            setActiveConversationId(evt.conversationId);
          } else if (evt.type === 'token' && evt.content) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: m.content + evt.content } : m))
            );
          } else if (evt.type === 'tool_start') {
            setActiveTool(evt.name || 'tool');
          } else if (evt.type === 'tool_result') {
            setActiveTool('');
          } else if (evt.type === 'cards' && evt.card) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, cards: [...(m.cards || []), evt.card] } : m
              )
            );
          } else if (evt.type === 'confirmation_required' && evt.pendingAction) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, pendingAction: evt.pendingAction } : m
              )
            );
          } else if (evt.type === 'done' && evt.data) {
            receivedDone = true;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: evt.data.reply || m.content,
                      cards: evt.data.cards?.length ? evt.data.cards : m.cards,
                      citations: evt.data.citations || m.citations,
                      pendingAction: evt.data.pendingAction || m.pendingAction,
                    }
                  : m
              )
            );
            if (evt.data.conversationId) setActiveConversationId(evt.data.conversationId);
          } else if (evt.type === 'error') {
            receivedError = true;
            setErrorMsg(evt.message || 'MyZon AI encountered an error.');
            setMessages((prev) =>
              prev.filter((m) => m.id !== assistantMsgId || m.content || (m.cards && m.cards.length > 0))
            );
          }
        },
      });
      if (!receivedDone && !receivedError && !controller.signal.aborted) {
        setErrorMsg('MyZon AI stream ended unexpectedly. Please try again.');
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantMsgId || m.content || (m.cards && m.cards.length > 0))
        );
      }
      refreshConversations();
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err.message || 'Failed to connect to MyZon AI.');
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantMsgId || m.content || (m.cards && m.cards.length > 0))
        );
      }
    } finally {
      setIsStreaming(false);
      setActiveTool('');
      abortRef.current = null;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && mode === 'panel' && onClose) {
      onClose();
    }
  };

  const shellClass = isLight
    ? 'bg-neutral-50 text-neutral-900 border-neutral-200'
    : 'bg-[#0e0f12] text-neutral-100 border-neutral-800';
  const bodyBg = isLight ? 'bg-neutral-100' : 'bg-[#0a0b0e]';
  const sidebarBg = isLight ? 'bg-white border-neutral-200' : 'bg-[#121316] border-neutral-800';

  return (
    <div
      onKeyDown={handleKeyDown}
      className={`flex flex-col h-full w-full overflow-hidden border ${shellClass}`}
      role="region"
      aria-label="MyZon AI Assistant"
    >
      {/* Header */}
      <div className={`px-4 py-3 flex items-center justify-between border-b shrink-0 ${sidebarBg}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
              isLight
                ? 'border-neutral-200 hover:bg-neutral-100 text-neutral-700'
                : 'border-neutral-800 hover:bg-neutral-800 text-neutral-300'
            }`}
            title="Toggle conversation history"
            aria-label="Toggle conversation history"
          >
            <History size={15} />
          </button>
          <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Bot size={17} />
          </div>
          <div className="min-w-0">
            <h3 className="font-black text-xs flex items-center gap-1.5 truncate">
              <span>MyZon AI</span>
              <span className="text-[9px] bg-amber-400/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full font-bold">
                LIVE AGENT
              </span>
            </h3>
            <p className={`text-[10px] truncate ${isLight ? 'text-neutral-500' : 'text-neutral-400'}`}>
              EN / हिंदी / Hinglish • Tools & RAG Enabled
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewChat}
            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
              isLight
                ? 'border-neutral-200 hover:bg-neutral-100 text-neutral-700'
                : 'border-neutral-800 hover:bg-neutral-800 text-neutral-300'
            }`}
            title="New Chat"
            aria-label="New Chat"
          >
            <Plus size={15} />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
              isLight
                ? 'border-neutral-200 hover:bg-neutral-100 text-neutral-700'
                : 'border-neutral-800 hover:bg-neutral-800 text-neutral-300'
            }`}
            title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            aria-label="Toggle theme"
          >
            {isLight ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          {mode === 'panel' && onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                isLight
                  ? 'border-neutral-200 hover:bg-neutral-100 text-neutral-700'
                  : 'border-neutral-800 hover:bg-neutral-800 text-neutral-300'
              }`}
              title={isExpanded ? 'Restore size' : 'Expand panel'}
              aria-label="Expand chat panel"
            >
              <Maximize2 size={14} />
            </button>
          )}

          {mode === 'panel' && (
            <Link
              to="/ai"
              onClick={onClose}
              className="text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-400/15 text-amber-400 border border-amber-500/30 hover:bg-amber-400/25 transition-colors"
              title="Open full-screen MyZon AI"
            >
              Full View
            </Link>
          )}

          {mode === 'panel' && onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                isLight ? 'text-neutral-500 hover:bg-neutral-100' : 'text-neutral-400 hover:bg-neutral-800 hover:text-white'
              }`}
              aria-label="Close MyZon AI"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area (Optional History Sidebar + Chat Stream) */}
      <div className="flex-1 flex min-h-0 relative">
        {showHistory && (
          <aside
            className={`w-64 border-r flex flex-col shrink-0 z-20 ${
              mode === 'panel' ? 'absolute inset-y-0 left-0 shadow-2xl' : 'hidden md:flex'
            } ${sidebarBg}`}
          >
            <div className="p-3 border-b border-neutral-800/40 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                Conversations
              </span>
              <button
                type="button"
                onClick={handleNewChat}
                className="text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
              >
                + New
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {conversations.length === 0 ? (
                <p className={`text-[11px] p-3 ${isLight ? 'text-neutral-500' : 'text-neutral-500'}`}>
                  No saved conversations yet.
                </p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleLoadConversation(c.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleLoadConversation(c.id)}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                      activeConversationId === c.id
                        ? 'bg-amber-400/15 text-amber-400 border border-amber-500/30 font-bold'
                        : isLight
                          ? 'hover:bg-neutral-100 text-neutral-700'
                          : 'hover:bg-neutral-900 text-neutral-300'
                    }`}
                  >
                    <span className="truncate">{c.title || 'MyZon AI Chat'}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(e, c.id)}
                      className="opacity-60 hover:opacity-100 text-rose-400 p-1 cursor-pointer"
                      aria-label="Delete conversation"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Messages + Composer */}
        <div className={`flex-1 flex flex-col min-w-0 ${bodyBg}`}>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role !== 'user' && (
                  <div className="w-7 h-7 rounded-full bg-neutral-800 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot size={14} />
                  </div>
                )}

                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-neutral-950 font-semibold rounded-tr-none'
                      : isLight
                        ? 'bg-white text-neutral-800 border border-neutral-200 rounded-tl-none'
                        : 'bg-[#121316] text-neutral-200 border border-neutral-800 rounded-tl-none'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      {msg.content ? (
                        <MarkdownMessage content={msg.content} isLight={isLight} />
                      ) : isStreaming ? (
                        <div className="flex items-center gap-1.5 text-xs text-amber-400 py-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" />
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce [animation-delay:120ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce [animation-delay:240ms]" />
                          <span className="ml-1 text-[11px] font-semibold">Thinking...</span>
                        </div>
                      ) : null}

                      <AiStructuredCards
                        cards={msg.cards}
                        citations={msg.citations}
                        pendingAction={msg.pendingAction}
                        isLight={isLight}
                      />
                    </>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="w-7 h-7 rounded-full bg-amber-400 text-neutral-950 flex items-center justify-center shrink-0 mt-0.5 font-bold">
                    <User size={14} />
                  </div>
                )}
              </div>
            ))}

            {activeTool && (
              <div className="flex items-center gap-2 text-[11px] text-amber-400 font-semibold pl-9">
                <Wrench size={12} className="animate-spin" />
                <span>Running tool: {activeTool}...</span>
              </div>
            )}

            {messages.length === 1 && !isStreaming && (
              <div className="pt-2">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-2">
                  <Sparkles size={11} />
                  <span>Try asking</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className={`text-[11px] px-3 py-1.5 rounded-full border text-left cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-white border-neutral-300 hover:border-amber-400 text-neutral-700'
                          : 'bg-[#121316] border-neutral-800 hover:border-amber-500/50 text-neutral-300 hover:text-amber-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-2 text-xs text-rose-300">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
                {lastUserPrompt && !isStreaming && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastUserPrompt)}
                    className="bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw size={11} />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input Composer */}
          <form onSubmit={handleSubmit} className={`p-3 border-t flex items-center gap-2 shrink-0 ${sidebarBg}`}>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask MyZon AI in English, हिंदी, or Hinglish..."
              aria-label="Message MyZon AI"
              className={`flex-1 rounded-full px-4 py-2.5 text-xs border focus:outline-none focus:border-amber-400 transition-colors ${
                isLight
                  ? 'bg-neutral-100 text-neutral-900 border-neutral-300 placeholder-neutral-500'
                  : 'bg-neutral-900 text-white border-neutral-700 placeholder-neutral-500'
              }`}
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="bg-rose-500 hover:bg-rose-600 text-white p-2.5 rounded-full transition-colors cursor-pointer shrink-0"
                title="Stop generating"
                aria-label="Stop generating"
              >
                <Square size={14} className="fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-neutral-950 p-2.5 rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                title="Send message"
                aria-label="Send message"
              >
                <Send size={15} />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
