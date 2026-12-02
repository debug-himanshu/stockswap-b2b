import React, { useEffect, useRef, useState } from "react";
import {
  sendAgentChat,
  type AgentChatHistoryItem,
  type StockSwapRole,
} from "./api";

interface ChatMessage {
  id: string;
  sender: "user" | "agent";
  text: string;
  toolsUsed?: string[];
  timestamp: string;
}

const BUYER_QUICK_PROMPTS = [
  "Amoxicillin ya Augmentin ka stock aur batch dikhao",
  "30-40 km mein O- blood / platelets availability check karo",
  "120 units @ Rs 145 par 40% advance UPI/QR kitna hoga?",
];

const SELLER_QUICK_PROMPTS = [
  "Agle 60 din mein expire hone wala stock aur discount suggest karo",
  "Cold-chain medicine listing ke liye batch aur compliance checklist do",
  "Payment ke baad pickup aur drop OTP handoff kaise kaam karta hai?",
];

function getTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export const StockSwapAgent: React.FC<{ defaultRole?: StockSwapRole }> = ({
  defaultRole = "buyer",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [role, setRole] = useState<StockSwapRole>(defaultRole);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "welcome-1",
      sender: "agent",
      text: "Namaste! Main StockSwap B2B AI Copilot hoon. Medicine/formula search, 30–40 km blood SOS, near-expiry deadstock alerts, ya 40% advance calculation mein help kar sakta hoon.",
      timestamp: getTimeLabel(),
    },
  ]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRole(defaultRole);
  }, [defaultRole]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, isOpen]);

  const activePrompts = role === "buyer" ? BUYER_QUICK_PROMPTS : SELLER_QUICK_PROMPTS;

  const handleSend = async (customText?: string) => {
    const trimmed = (customText ?? input).trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: trimmed,
      timestamp: getTimeLabel(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!customText) {
      setInput("");
    }
    setLoading(true);

    const historyPayload: AgentChatHistoryItem[] = nextMessages
      .filter((m) => m.id !== "welcome-1")
      .slice(-8)
      .map((m) => ({
        role: m.sender === "user" ? "user" : "assistant",
        content: m.text,
      }));

    try {
      const res = await sendAgentChat({
        message: trimmed,
        role,
        history: historyPayload,
      });

      const toolNames = Array.from(
        new Set((res.tools_used || []).map((t) => t.tool).filter(Boolean))
      );

      const agentMsg: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        sender: "agent",
        text: res.reply,
        toolsUsed: toolNames,
        timestamp: getTimeLabel(),
      };

      setMessages((prev) => [...prev, agentMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Agent se connect nahi ho paya.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2.5 rounded-full border border-sky-200/80 bg-white/90 px-4 py-3 text-sm font-semibold text-slate-900 shadow-lg backdrop-blur-md transition hover:-translate-y-0.5 hover:border-sky-400 hover:bg-white"
          aria-label="Open StockSwap AI Copilot"
        >
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
          <span>StockSwap AI</span>
        </button>
      ) : (
        <div className="flex h-[540px] w-[370px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200/80 bg-white/80 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <h3 className="text-sm font-bold tracking-tight text-slate-900">
                  StockSwap AI Copilot
                </h3>
              </div>
              <p className="text-[11px] text-slate-500">
                {role === "buyer" ? "Buyer Mode • Search, Blood & Advance" : "Seller Mode • Expiry, Listing & OTP"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close AI Copilot"
            >
              ✕
            </button>
          </div>

          {/* Buyer / Seller Role Switcher */}
          <div className="flex gap-1.5 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
            <button
              type="button"
              onClick={() => setRole("buyer")}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                role === "buyer"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              Buyer / Customer
            </button>
            <button
              type="button"
              onClick={() => setRole("seller")}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                role === "seller"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              Seller
            </button>
          </div>

          {/* Quick Action Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-white/70 px-3 py-2">
            {activePrompts.map((promptText) => (
              <button
                key={promptText}
                type="button"
                disabled={loading}
                onClick={() => void handleSend(promptText)}
                className="shrink-0 rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-medium text-sky-800 transition hover:bg-sky-100 disabled:opacity-50"
              >
                {promptText}
              </button>
            ))}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.sender === "user"
                      ? "bg-sky-600 text-white rounded-br-sm"
                      : "border border-slate-200/80 bg-slate-50 text-slate-800 rounded-bl-sm"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {msg.toolsUsed.map((tool) => (
                      <span
                        key={tool}
                        className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
                      >
                        ✓ {tool}
                      </span>
                    ))}
                  </div>
                )}

                <span className="mt-1 px-1 text-[10px] text-slate-400">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="h-2 w-2 animate-bounce rounded-full bg-sky-500" />
                <span>Agent stock & rules check kar raha hai...</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input Box */}
          <div className="border-t border-slate-200/80 bg-white p-2.5">
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  role === "buyer"
                    ? "Medicine, formula, blood SOS ya advance poochho..."
                    : "Near-expiry stock, listing ya OTP ke baare mein poochho..."
                }
                className="max-h-24 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={loading || !input.trim()}
                onClick={() => void handleSend()}
                className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockSwapAgent;