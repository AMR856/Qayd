export type User = {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
};

export type ListenerStatus = "running" | "stopped" | "error";

export type Listener = {
  id: string;
  label: string | null;
  channel_input: string;
  resolved_chat_id: number | null;
  chat_title: string | null;
  bot_username: string | null;
  status: ListenerStatus;
  last_error: string | null;
  last_error_at: string | null;
  token_hint: string;
  created_at: string;
  updated_at: string;
  payment_count: number;
  total_value: number;
  total_usd: number;
  payments_today: number;
  last_payment_at: string | null;
  last_activity_at: string | null;
};

export type LogKind = "message" | "event";
export type LogLevel = "info" | "warning" | "error";

export type LogItem = {
  id: number;
  kind: LogKind;
  level: LogLevel;
  text: string;
  update_id: number | null;
  message_id: number | null;
  edited_at: string | null;
  parsed_count: number;
  created_at: string;
};

export type LogPage = {
  items: LogItem[];
  next_before_id: number | null;
};

export type LogDetail = LogItem & {
  payments: Payment[];
};

export type LogDeleteResult = {
  deleted: number;
};

export type PaymentCurrency = "SYP" | "USD";
export type PaymentKind = "payment" | "refund";

export type Payment = {
  id: number;
  value: number;
  currency: PaymentCurrency;
  kind: PaymentKind;
  name: string;
  description: string | null;
  month: number;
  source: string;
  received_at: string;
  message_date: string | null;
  update_id: number | null;
  message_id: number | null;
  item_index: number;
};

export type PaymentPage = {
  items: Payment[];
  total: number;
  total_value: number;
  total_usd: number;
  page: number;
  page_size: number;
};

export type LogFilters = {
  level?: LogLevel;
  kind?: LogKind;
};

export type PaymentFilters = {
  q?: string;
  month?: number;
  dateFrom?: string;
  dateTo?: string;
};

export type ListenerPayload = {
  label?: string | null;
  channel_input?: string;
  bot_token?: string;
};

export type BotTokenInfo = {
  id: number;
  username: string | null;
  first_name: string | null;
  can_join_groups: boolean;
  can_read_all_group_messages: boolean;
  webhook_url: string | null;
};

export type ChannelCheck = {
  chat_id: number;
  chat_type: string;
  title: string | null;
  username: string | null;
  bot_status: string | null;
  is_admin: boolean;
  can_read: boolean;
  message: string;
};

export type ChannelDiscovery = {
  chats: ChannelCheck[];
};

export type ExportColumn = {
  key: string;
  header: string;
  field: string | null;
  default: string | null;
};

export type DateOrder = "dmy" | "mdy";

export type WhatsAppRow = {
  date: string | null;
  sender: string;
  raw: string;
  value: number | null;
  name: string;
  description: string;
  month: number | null;
  source: string;
  currency: PaymentCurrency;
  kind: PaymentKind;
  cells: string[];
};

export type WhatsAppParseResponse = {
  rows: WhatsAppRow[];
  columns: ExportColumn[];
  message_count: number;
  row_count: number;
  unmatched_messages: number;
  date_order: DateOrder;
  date_order_ambiguous: boolean;
  total_syp: number;
  total_usd: number;
  senders: string[];
  errors: string[];
};
