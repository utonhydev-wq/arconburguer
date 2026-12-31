import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { BRAND } from '../data/menuData';
import {
  ASSISTANT_QUICK_CHIPS,
  generateAssistantReply,
} from '../utils/assistantLogic';
import {
  buildChatPromoSummaries,
  buildChatStatusContext,
  CLIENT_CHAT_TIMEOUT_MS,
  MAX_HISTORY_MESSAGES,
  sliceRecentChatHistory,
} from '../utils/chatAtendente';
import { getPromotionValidityBadge, Promotion } from '../utils/promotionsLogic';
import { StoreStatus } from '../utils/storeHours';
import {
  AssistantEmblemIcon,
  BagIcon,
  CloseIcon,
  WhatsAppIcon,
} from './BrandGraphics';

interface FloatingStackAndChatProps {
  cartCount: number;
  status: StoreStatus;
  activePromotions: Promotion[];
  liveMenuSummary?: string;
  onOpenCart: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  showWhatsAppCta?: boolean;
}

export const FloatingStackAndChat = memo(function FloatingStackAndChat({
  cartCount,
  status,
  activePromotions,
  liveMenuSummary,
  onOpenCart,
}: FloatingStackAndChatProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'assistant',
      text: `Olá! Bem-vindo à Arcon Burguer — Na Brasa.\n${status.detailedLabel}.\n\nPergunte sobre os burgers 100g ou 150g Premium, escala de pressão, horários ou endereço!`,
    },
  ]);

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chatOpen) return;
    const area = scrollAreaRef.current;
    if (area) {
      area.scrollTop = area.scrollHeight;
    }
  }, [messages, isTyping, chatOpen]);

  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChatOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatOpen]);

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || isTyping) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: trimmed,
      };

      const updatedHistory = [...messagesRef.current, userMsg];
      messagesRef.current = updatedHistory;
      setMessages(updatedHistory);
      setInput('');
      setIsTyping(true);

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, CLIENT_CHAT_TIMEOUT_MS);

      try {
        const recentMessages = sliceRecentChatHistory(
          updatedHistory,
          MAX_HISTORY_MESSAGES
        );
        const promoSummaries = buildChatPromoSummaries(
          activePromotions,
          (promo) => getPromotionValidityBadge(promo as Promotion)
        );
        const statusContext = buildChatStatusContext(status);

        const response = await fetch('/api/chat-atendente', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: recentMessages,
            status: statusContext,
            promocoesAtivas: promoSummaries,
            ...(liveMenuSummary ? { cardapio: liveMenuSummary } : {}),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as {
          reply?: unknown;
          showWhatsAppCta?: unknown;
        };
        const replyText =
          typeof data.reply === 'string' ? data.reply.trim() : '';
        if (!replyText) {
          throw new Error('Empty AI reply');
        }

        if (!isMountedRef.current) return;
        const botMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: replyText,
          showWhatsAppCta: Boolean(data.showWhatsAppCta),
        };
        setMessages((prev) => [...prev, botMsg]);
      } catch {
        if (!isMountedRef.current) return;
        // Seamless smart fallback to local attendant logic + WhatsApp button (zero technical errors)
        const fallback = generateAssistantReply(
          trimmed,
          new Date(),
          activePromotions
        );
        const botMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: fallback.text,
          showWhatsAppCta: true,
        };
        setMessages((prev) => [...prev, botMsg]);
      } finally {
        window.clearTimeout(timeoutId);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (isMountedRef.current) {
          setIsTyping(false);
        }
      }
    },
    [isTyping, activePromotions, status, liveMenuSummary]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {/* Compact AI Agent Chat Window (anchored bottom-right, 4 quick chips INSIDE scrollable area) */}
      {chatOpen && (
        <section
          role="dialog"
          aria-label="Atendimento rápido Arcon Burguer"
          data-testid="ai-chat-window"
          className="fixed right-3 sm:right-5 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[60] w-[min(86vw,325px)] sm:w-[330px] max-h-[min(390px,calc(100dvh-10.5rem))] rounded-[24px] border border-slate-200 dark:border-white/15 bg-[#FAF8F5] dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Compact Header */}
          <div className="shrink-0 px-4 py-3 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A]/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#111827] border border-[#FF5A00]/80 flex items-center justify-center shrink-0">
                <AssistantEmblemIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                  Atendente Arcon
                </h3>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {status.compactLabel} • Cardápio ao vivo
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Fechar atendimento rápido"
              className="w-9 h-9 rounded-full border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-[#FF5A00] hover:text-[#FF5A00] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Messages Area — Quick Chips live INSIDE here, never fixed in footer */}
          <div
            ref={scrollAreaRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 flex flex-col gap-2.5"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-line ${
                    msg.sender === 'user'
                      ? 'bg-[#FF5A00] text-white rounded-br-sm'
                      : 'bg-white dark:bg-[#1B2436] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.showWhatsAppCta && (
                  <a
                    href={BRAND.whatsappBaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold transition-colors"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>Falar no WhatsApp</span>
                  </a>
                )}
              </div>
            ))}

            {/* Discreet Typing Indicator while waiting for Gemini */}
            {isTyping && (
              <div
                role="status"
                aria-live="polite"
                data-testid="chat-typing-indicator"
                className="flex flex-col items-start"
              >
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm px-3 py-2 text-xs text-slate-500 dark:text-slate-300 bg-white dark:bg-[#1B2436] border border-slate-200 dark:border-white/10">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-pulse"
                  />
                  <span>Digitando...</span>
                </div>
              </div>
            )}

            {/* 4 Quick Chips in 2x2 grid INSIDE scrollable message area */}
            <div className="pt-1">
              <div className="grid grid-cols-2 gap-1.5">
                {ASSISTANT_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isTyping}
                    onClick={() => void sendMessage(chip)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] disabled:opacity-60 text-[11px] font-semibold text-slate-700 dark:text-slate-200 text-left leading-tight transition-colors cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input Footer */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 p-2.5 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#090E1A]/90 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pergunte sobre o cardápio..."
              aria-label="Mensagem para o atendente"
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1B2436] text-[16px] sm:text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            />
            <button
              type="submit"
              disabled={isTyping || !input.trim()}
              aria-label="Enviar mensagem"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              Enviar
            </button>
          </form>
        </section>
      )}

      {/* Single Right Vertical Floating Stack (Top to Bottom: Bag -> AI Agent -> WhatsApp) */}
      <div className="fixed right-3 sm:right-5 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-3 pointer-events-none">
        {/* 1. Circular Bag Button (Visible strictly when count > 0, GPU opacity+scale 150ms) */}
        <button
          type="button"
          onClick={onOpenCart}
          aria-label={`Abrir sacola com ${cartCount} ${
            cartCount === 1 ? 'item' : 'itens'
          }`}
          data-testid="floating-bag-btn"
          className={`relative w-14 h-14 rounded-full bg-[#FF5A00] hover:bg-[#EA580C] text-white shadow-xl shadow-[#FF5A00]/35 flex items-center justify-center transition-[transform,opacity] duration-150 cursor-pointer ${
            cartCount > 0
              ? 'opacity-100 scale-100 pointer-events-auto'
              : 'opacity-0 scale-75 pointer-events-none'
          }`}
          aria-hidden={cartCount === 0}
          tabIndex={cartCount > 0 ? 0 : -1}
        >
          <BagIcon className="w-6 h-6" />
          <span
            data-testid="floating-bag-count"
            className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-extrabold tabular-nums flex items-center justify-center border-2 border-[#FF5A00]"
          >
            {cartCount}
          </span>
        </button>

        {/* 2. Circular AI Agent Button (Disappears completely when chat is open) */}
        {!chatOpen && (
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label="Abrir atendimento rápido do cardápio"
            data-testid="floating-ai-btn"
            className="pointer-events-auto w-14 h-14 rounded-full bg-[#111827] border-[1.5px] border-[#FF5A00] shadow-xl shadow-black/40 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform duration-150 cursor-pointer"
          >
            <AssistantEmblemIcon className="w-8 h-8" />
          </button>
        )}

        {/* 3. Circular WhatsApp Button with subtle 3.8s GPU-only pulsing ring */}
        <div className="relative pointer-events-auto">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-emerald-500 animate-wa-ring pointer-events-none"
          />
          <a
            href={BRAND.whatsappBaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Conversar no WhatsApp da Arcon Burguer"
            className="relative w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl shadow-emerald-600/35 flex items-center justify-center transition-colors"
          >
            <WhatsAppIcon className="w-7 h-7" />
          </a>
        </div>
      </div>
    </>
  );
});
