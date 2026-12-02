export type UserRole = "buyer" | "seller";
export type StockSwapRole = "buyer" | "seller";

export interface SessionUser {
  id?: string;
  name?: string;
  email?: string;
  role?: UserRole;
  city?: string;
  phone?: string;
  upi_id?: string;
  drug_license?: string;
  gstin?: string;
  isDemo?: boolean;
}

export interface OrderRecord {
  id: string;
  buyer_id?: string;
  item_id: string;
  item_name: string;
  qty: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_plan: string;
  payment_status: string;
  upi_id: string;
  upi_app: string;
  utr_ref?: string;
  otp: string;
  recipient_name?: string;
  phone?: string;
  delivery_address?: string;
  created_at?: number;
  updated_at?: number;
}

export interface AgentChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface AgentChatToolUsed {
  tool: string;
  detail?: string;
}

export interface AgentChatResponse {
  reply: string;
  role?: StockSwapRole;
  tools_used?: Array<AgentChatToolUsed | string>;
}

export const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const TOKEN_STORAGE_KEY = "stockswap_token";

export function setAuthToken(token: string | null | undefined): void {
  if (token && token.trim()) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody?.detail) message = errBody.detail;
    } catch {
      // ignore non-json error response
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  city?: string;
  phone?: string;
  upi_id?: string;
  drug_license?: string;
  gstin?: string;
  isDemo?: boolean;
}): Promise<{ access_token: string; user: SessionUser }> {
  const data = await requestJson<{ access_token: string; user: SessionUser }>(
    "/api/auth/register",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  setAuthToken(data.access_token);
  return data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<{ access_token: string; user: SessionUser }> {
  const data = await requestJson<{ access_token: string; user: SessionUser }>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  setAuthToken(data.access_token);
  return data;
}

export async function getListings(params: {
  q?: string;
  city?: string;
}): Promise<{ items: Array<Record<string, unknown>>; count: number }> {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.city) search.set("city", params.city);
  const qs = search.toString();
  return requestJson<{ items: Array<Record<string, unknown>>; count: number }>(
    `/api/listings${qs ? `?${qs}` : ""}`
  );
}

export async function createListing(
  payload: Record<string, unknown>
): Promise<{ item: Record<string, unknown>; status: string }> {
  return requestJson<{ item: Record<string, unknown>; status: string }>(
    "/api/listings",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteListing(
  listingId: string | number
): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/listings/${encodeURIComponent(String(listingId))}`,
    {
      method: "DELETE",
    }
  );
}

export async function createOrder(
  payload: Record<string, unknown>,
  idempotencyKey?: string
): Promise<{ order: OrderRecord; status: string }> {
  const key =
    idempotencyKey ||
    (typeof payload.idempotency_key === "string"
      ? payload.idempotency_key
      : undefined);
  return requestJson<{ order: OrderRecord; status: string }>("/api/orders", {
    method: "POST",
    headers: key ? { "X-Idempotency-Key": key } : undefined,
    body: JSON.stringify(payload),
  });
}

export async function getOrders(): Promise<{
  orders: OrderRecord[];
  count: number;
}> {
  return requestJson<{ orders: OrderRecord[]; count: number }>("/api/orders");
}

export async function settleOrderBalance(
  orderId: string,
  payload: { otp: string; utr_ref?: string }
): Promise<{ order: OrderRecord; status: string }> {
  return requestJson<{ order: OrderRecord; status: string }>(
    `/api/orders/${encodeURIComponent(orderId)}/settle-balance`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function sendAgentChat(payload: {
  message: string;
  role?: StockSwapRole;
  history?: AgentChatHistoryItem[];
}): Promise<AgentChatResponse> {
  try {
    const res = await requestJson<AgentChatResponse>("/api/agent/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const rawTools = Array.isArray(res.tools_used) ? res.tools_used : [];
    const normalizedTools: AgentChatToolUsed[] = rawTools.map((entry) =>
      typeof entry === "string" ? { tool: entry } : entry
    );
    return {
      ...res,
      tools_used: normalizedTools,
    };
  } catch {
    const activeRole = payload.role || "buyer";
    const q = payload.message.trim();
    if (activeRole === "seller") {
      return {
        role: "seller",
        tools_used: [{ tool: "local_seller_copilot" }],
        reply: `Seller Copilot: "${q || "stock"}" ke liye batch, expiry date, city, quantity aur unit rate clear rakhein. Near-expiry (<=60 days) items jaldi rescue hote hain.`,
      };
    }
    return {
      role: "buyer",
      tools_used: [{ tool: "local_buyer_copilot" }],
      reply: `Buyer Copilot: "${q || "medicines"}" ko search bar mein medicine name, salt/formula, ya city se filter karein. Checkout mein 40% advance + 60% delivery ya 100% upfront UPI (kushwaha36@ptyes) select kar sakte hain.`,
    };
  }
}