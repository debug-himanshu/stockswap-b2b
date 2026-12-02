export type StockSwapRole = "buyer" | "seller";

export type TargetType = "CATALOG" | "BLOOD" | "MEDICAL";

export type PaymentPlan = "FULL_100" | "ADVANCE_40_DELIVERY_60";

export interface AgentChatHistoryItem {
  role: "user" | "assistant" | "model";
  content: string;
}

export interface AgentToolCallTrace {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface AgentChatResponse {
  reply: string;
  role: StockSwapRole;
  tools_used: AgentToolCallTrace[];
}

export interface InventoryItem {
  id: string;
  name: string;
  formula?: string;
  category?: string;
  batch_no?: string;
  expiry_date?: string;
  cold_chain?: boolean;
  unit_price_inr?: number;
  quantity?: number;
  distance_km?: number;
  seller_name?: string;
  pickup_point?: string;
  drop_point?: string;
}

export interface BloodUnitItem {
  id: string;
  blood_group: string;
  component?: string;
  units_available: number;
  distance_km: number;
  pickup_point?: string;
  drop_point?: string;
  sos_ready?: boolean;
}

export interface AdvanceCalculation {
  subtotal_inr: number;
  advance_pct: number;
  advance_payable_inr: number;
  balance_due_inr: number;
}

const envObj =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const API_BASE_URL: string =
  envObj.VITE_API_BASE_URL ||
  envObj.VITE_BACKEND_URL ||
  "http://127.0.0.1:8000";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === "string") {
        errorMessage = errBody.detail;
      } else if (errBody) {
        errorMessage = JSON.stringify(errBody);
      }
    } catch {
      const fallbackText = await response.text();
      if (fallbackText) {
        errorMessage = fallbackText;
      }
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

// ---------------------------------------------------------------------------
// AI Copilot / Agent Endpoint (/api/agent/chat)
// ---------------------------------------------------------------------------

export async function sendAgentChat(params: {
  message: string;
  role: StockSwapRole;
  history?: AgentChatHistoryItem[];
}): Promise<AgentChatResponse> {
  return requestJson<AgentChatResponse>("/api/agent/chat", {
    method: "POST",
    body: JSON.stringify({
      message: params.message,
      role: params.role,
      history: params.history ?? [],
    }),
  });
}

// ---------------------------------------------------------------------------
// StockSwap B2B Inventory, Blood SOS (30-40 km) & Payment Helpers
// ---------------------------------------------------------------------------

export async function fetchInventory(params?: {
  q?: string;
  radius_km?: number;
  cold_chain_only?: boolean;
}): Promise<InventoryItem[]> {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (typeof params?.radius_km === "number") {
    search.set("radius_km", String(params.radius_km));
  }
  if (typeof params?.cold_chain_only === "boolean") {
    search.set("cold_chain_only", String(params.cold_chain_only));
  }
  const qs = search.toString();
  const data = await requestJson<InventoryItem[] | { items?: InventoryItem[] }>(
    `/api/inventory${qs ? `?${qs}` : ""}`
  );
  return Array.isArray(data) ? data : data.items ?? [];
}

export async function fetchBloodUnits(params?: {
  blood_group?: string;
  max_distance_km?: number;
}): Promise<BloodUnitItem[]> {
  const search = new URLSearchParams();
  if (params?.blood_group) search.set("blood_group", params.blood_group);
  if (typeof params?.max_distance_km === "number") {
    search.set("max_distance_km", String(params.max_distance_km));
  }
  const qs = search.toString();
  const data = await requestJson<BloodUnitItem[] | { items?: BloodUnitItem[] }>(
    `/api/blood${qs ? `?${qs}` : ""}`
  );
  return Array.isArray(data) ? data : data.items ?? [];
}

export function calculateAdvanceSplit(
  unitPriceInr: number,
  quantity: number,
  paymentPlan: PaymentPlan = "ADVANCE_40_DELIVERY_60"
): AdvanceCalculation {
  const safePrice = Number.isFinite(unitPriceInr) && unitPriceInr > 0 ? unitPriceInr : 0;
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const subtotal = Number((safePrice * safeQty).toFixed(2));
  const advancePct = paymentPlan === "ADVANCE_40_DELIVERY_60" ? 40 : 100;
  const advancePayable = Number(((subtotal * advancePct) / 100).toFixed(2));
  const balanceDue = Number((subtotal - advancePayable).toFixed(2));

  return {
    subtotal_inr: subtotal,
    advance_pct: advancePct,
    advance_payable_inr: advancePayable,
    balance_due_inr: balanceDue,
  };
}

export async function createPaymentOrder(payload: {
  target_type: TargetType;
  amount: number;
  payment_plan: PaymentPlan;
  payment_method?: "UPI" | "QR";
  receiver_upi_id?: string;
  pickup_point?: string;
  drop_point?: string;
}): Promise<Record<string, unknown>> {
  return requestJson<Record<string, unknown>>("/api/payments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}