import React, { useState } from "react";
import {
  sendAgentChat,
  type AgentChatHistoryItem,
  type StockSwapRole,
} from "./api";

interface StockSwapAgentProps {
  defaultRole?: StockSwapRole;
}

interface DisplayMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools: string[];
}

function normalizeTools(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry: unknown): string => {
      if (typeof entry === "string") return entry;
      if (
        entry &&
        typeof entry === "object" &&
        "tool" in entry &&
        typeof (entry as { tool?: unknown }).tool === "string"
      ) {
        return (entry as { tool: string }).tool;
      }
      return "";
    })
    .filter((name: string) => name.length > 0);
}

export default function StockSwapAgent({
  defaultRole = "buyer",
}: StockSwapAgentProps) {
  const [open, setOpen] = useState<boolean>(false);
  const [role, setRole] = useState<StockSwapRole>(defaultRole);
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([
    {
      id: "welcome-1",
      role: "assistant",
      content:
        "StockSwap AI Copilot ready hai. Buyer ke liye salt/medicine/near-expiry rescue ya Seller ke liye batch/stock/availability ke baare mein poochhein.",
      tools: [],
    },
  ]);

  React.useEffect(() => {
    setRole(defaultRole);
  }, [defaultRole]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const userMsg: DisplayMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      tools: [],
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    const history: AgentChatHistoryItem[] = nextMessages
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    try {
      const res = await sendAgentChat({
        message: trimmed,
        role,
        history,
      });

      const toolsList = normalizeTools(
        (res as { tools_used?: unknown } | undefined)?.tools_used
      );

      const botMsg: DisplayMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          typeof res?.reply === "string" && res.reply.trim()
            ? res.reply
            : "Response received.",
        tools: toolsList,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : "Could not reach copilot.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: `Copilot error: ${errText}`,
          tools: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-5 bottom-5 z-40 rounded-2xl bg-zinc-950 px-4 py-3 text-xs font-semibold text-white shadow-xl transition hover:bg-zinc-800"
      >
        AI Copilot ({role.toUpperCase()})
      </button>
    );
  }

  return (
    <div className="fixed right-5 bottom-5 z-40 flex w-80 max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:w-96">
      <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          <span className="text-xs font-semibold text-zinc-950">
            StockSwap Copilot
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setRole((prev) => (prev === "buyer" ? "seller" : "buyer"))
            }
            className="rounded-lg border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-zinc-700 hover:text-zinc-950"
          >
            {role}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-zinc-200 bg-white px-2 py-0.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="max-h-72 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl p-2.5 leading-relaxed ${
              m.role === "user"
                ? "ml-6 bg-zinc-950 text-white"
                : "mr-4 border border-zinc-200/80 bg-zinc-50 text-zinc-800"
            }`}
          >
            <div>{m.content}</div>
            {m.tools.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {m.tools.map((toolName, idx) => (
                  <span
                    key={`${m.id}-tool-${idx}`}
                    className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-900"
                  >
                    {toolName}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="mr-4 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 font-mono text-[11px] text-zinc-500">
            Thinking...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => void handleSend(e)}
        className="flex items-center gap-2 border-t border-zinc-100 p-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about stock, expiry, blood, UPI..."
          className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-zinc-950"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}