export const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_BASE?: string } }).env
    ?.VITE_API_BASE ||
  (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env
    ?.VITE_API_URL ||
  "http://127.0.0.1:8000";

export type StockSwapRole = "buyer" | "seller";
export type AgentChatRole = StockSwapRole;

export interface SessionUser {
  name?: string;
  email?: string;
  phone?: string;
  role?: StockSwapRole;
  city?: string;
  drug_license?: string;
  gstin?: string;
  upi_id?: string;
  isDemo?: boolean;
  [key: string]: unknown;
}

export interface AgentChatHistoryItem {
  role: "user" | "assistant" | StockSwapRole;
  content?: string;
  text?: string;
}

export interface AgentChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AgentChatPayload {
  message: string;
  role?: StockSwapRole;
  history?: AgentChatHistoryItem[] | AgentChatMessage[];
}

export interface AgentToolCallItem {
  tool: string;
}

export interface AgentChatResponse {
  reply: string;
  text: string;
  message: string;
  response: string;
  tools_used: AgentToolCallItem[];
  toolsUsed: AgentToolCallItem[];
  data?: unknown;
}

async function requestJson<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const normalizedBase = API_BASE.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${normalizedBase}${normalizedPath}`;

  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  return requestJson<T>(path, options);
}

export async function getListings(params?: Record<string, string>) {
  const qs = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        qs.set(k, String(v));
      }
    });
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson(`/api/listings${suffix}`);
}

export async function listCatalog(params?: Record<string, string>) {
  return getListings(params);
}

export async function createListing(body: Record<string, unknown>) {
  return requestJson(`/api/listings`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function createOrder(body: Record<string, unknown>) {
  return requestJson(`/api/orders`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getBloodAvailability(params?: Record<string, string>) {
  const qs = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        qs.set(k, String(v));
      }
    });
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson(`/api/blood${suffix}`);
}

export async function sendAgentChat(
  payload: AgentChatPayload
): Promise<AgentChatResponse> {
  const raw = await requestJson<Record<string, unknown>>(`/api/agent/chat`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  const rawCandidate =
    raw?.reply ?? raw?.text ?? raw?.message ?? raw?.response ?? "";
  const safeText: string =
    typeof rawCandidate === "string" ? rawCandidate : String(rawCandidate || "");

  const rawTools = Array.isArray(raw?.tools_used)
    ? raw.tools_used
    : Array.isArray(raw?.toolsUsed)
    ? raw.toolsUsed
    : [];

  const normalizedTools: AgentToolCallItem[] = rawTools
    .map((item) => {
      if (typeof item === "string") return { tool: item };
      if (item && typeof item === "object" && "tool" in item) {
        return { tool: String((item as { tool?: unknown }).tool ?? "") };
      }
      return { tool: "" };
    })
    .filter((item) => item.tool.length > 0);

  return {
    data: raw?.data,
    reply: safeText,
    text: safeText,
    message: safeText,
    response: safeText,
    tools_used: normalizedTools,
    toolsUsed: normalizedTools,
  };
}

export default {
  API_BASE,
  apiFetch,
  getListings,
  listCatalog,
  createListing,
  createOrder,
  getBloodAvailability,
  sendAgentChat,
};