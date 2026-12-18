export type RoundStatus = "pending" | "preparing" | "served";
export type OrderStatus = RoundStatus | "verification_pending" | "cancelled";

export const STATUS_FLOW: RoundStatus[] = ["pending", "preparing", "served"];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  verification_pending: "OTP baaki",
  pending: "Pending",
  preparing: "Preparing",
  served: "Served",
  cancelled: "Cancelled",
};

export const STATUS_STYLE: Record<OrderStatus, string> = {
  verification_pending: "bg-neutral-100 text-neutral-700 border border-neutral-200",
  pending: "bg-amber-50 text-amber-800 border border-amber-200/80",
  preparing: "bg-sky-50 text-sky-800 border border-sky-200/80",
  served: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
  cancelled: "bg-rose-50 text-rose-700 border border-rose-200/80",
};

export type LineItem = { id: string; name: string; price: number; qty: number };

export type RoundOrder = {
  id: string;
  restaurant_id: string;
  table_number: string;
  items: LineItem[];
  total: number;
  status: OrderStatus;
  session_id: string | null;
  round_no: number | null;
  created_at: string;
};

export type TableSession = {
  id: string;
  restaurant_id: string;
  table_number: string;
  otp: string;
  status: "pending" | "active" | "closed";
  current_round: number;
  opened_at: string | null;
  created_at: string;
};

// ---------- Billing ----------
export type DiscountType = "none" | "flat" | "percent";

export type BillingSettings = {
  gst_enabled: boolean;
  gst_percent: number;
  discount_enabled: boolean;
};

export type Bill = {
  id: string;
  restaurant_id: string;
  bill_no: number;
  table_number: string;
  restaurant_name: string;
  rounds: { round_no: number | null; items: LineItem[]; total: number }[];
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  gst_applied: boolean;
  gst_percent: number;
  gst_amount: number;
  total: number;
  created_at: string;
};
