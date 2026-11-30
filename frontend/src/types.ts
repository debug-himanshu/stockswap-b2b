export type ListingMode = 'BARTER_SWAP' | 'FLASH_LIQUIDATION' | 'BOTH';
export type TallySyncStatus = 'PENDING_ERP_SYNC' | 'XML_READY' | 'SYNCED' | 'FAILED';

export interface BatchItem {
  id: string;
  sku_name: string;
  batch_number: string;
  expiry_date: string;
  days_to_expiry: number;
  available_qty: number;
  unit_rate: number;
  avg_daily_sales_qty: number;
  city: string;
  distance_km: number;
  is_listed: boolean;
}

export interface MatchCard {
  id: string;
  listing_id: string;
  counterparty_name: string;
  city: string;
  distance_km: number;
  match_score: number;
  listing_mode: ListingMode;
  outgoing_sku: string;
  outgoing_qty: number;
  outgoing_days_left: number;
  outgoing_net_value: number;
  incoming_sku?: string | null;
  incoming_qty?: number | null;
  incoming_net_value?: number | null;
  net_cash_delta: number;
  status: 'PROPOSED' | 'ACCEPTED' | 'REJECTED';
}

export interface VoucherItem {
  deal_id: string;
  counterparty_name: string;
  voucher_type: 'STOCK_JOURNAL' | 'SALES_VOUCHER';
  net_amount: number;
  gst_amount: number;
  tally_sync_status: TallySyncStatus;
  tally_voucher_no?: string | null;
}
