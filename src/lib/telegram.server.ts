// Server-only Telegram helpers. Never import from client code.
import { createHash, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const TG_API = "https://api.telegram.org";

export const DEFAULT_BIN_PRICE_USD = 20;
export type Coin = "BTC" | "USDT" | "LTC";

function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN not configured");
  return t;
}

export function telegramWebhookSecret() {
  return createHash("sha256")
    .update(`telegram-webhook:${token()}`)
    .digest("base64url");
}

export function isTelegramWebhookSecretValid(actual: string | null) {
  if (!actual) return false;
  const expectedBytes = Buffer.from(telegramWebhookSecret());
  const actualBytes = Buffer.from(actual);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

// Telegram channel/supergroup IDs must be negative and start with -100.
// Users often paste the bare numeric ID from Telegram — normalize it.
export function normalizeChatId(id: string | number): string | number {
  if (typeof id === "number") return id;
  const s = String(id).trim();
  if (!s) return s;
  if (s.startsWith("@") || s.startsWith("-")) return s;
  if (/^\d+$/.test(s)) {
    // Bare numeric: channels/supergroups start with 100… → prefix -.
    if (s.startsWith("100")) return `-${s}`;
    return s; // plain user chat id
  }
  return s;
}


export async function tgCall(method: string, body: Record<string, unknown>) {
  const res = await fetch(`${TG_API}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data && data.ok === false)) {
    console.error(`[telegram] ${method} failed`, res.status, data);
  }
  return data;
}

export const sendMessage = (
  chat_id: number | string,
  text: string,
  extra: Record<string, unknown> = {},
) =>
  tgCall("sendMessage", {
    chat_id: normalizeChatId(chat_id),
    text,
    parse_mode: "HTML",
    ...extra,
  });


export const answerCallback = (callback_query_id: string, text?: string) =>
  tgCall("answerCallbackQuery", { callback_query_id, text });

export const editMessage = (
  chat_id: number | string,
  message_id: number,
  text: string,
  extra: Record<string, unknown> = {},
) =>
  tgCall("editMessageText", {
    chat_id,
    message_id,
    text,
    parse_mode: "HTML",
    ...extra,
  });

export const mainMenuKeyboard = (settings?: any) => {
  const browseLabel = settings?.browse_label?.trim() || "Browse Gift Cards";
  const rows: any[] = [
    [{ text: `🎁 ${browseLabel}`, callback_data: "menu:browse" }],
    [
      { text: "🛒 Cart", callback_data: "menu:cart" },
      { text: "💰 Balance", callback_data: "menu:balance" },
    ],
    [
      { text: "👤 Profile", callback_data: "menu:profile" },
      { text: "📦 My Orders", callback_data: "menu:orders" },
    ],
    [
      { text: "₿ Deposit Crypto", callback_data: "menu:deposit" },
      { text: "📩 Contact Admin", callback_data: "menu:contact" },
    ],
  ];
  return { inline_keyboard: rows };
};


export const backKeyboard = () => ({
  inline_keyboard: [[{ text: "⬅️ Main Menu", callback_data: "menu:main" }]],
});

export async function listActivePaymentMethods() {
  const { data } = await supabaseAdmin
    .from("payment_methods" as any)
    .select("*")
    .eq("active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  return (data ?? []) as any[];
}

export const coinDepositKeyboard = (extraMethods: any[] = []) => {
  const rows: any[] = [
    [{ text: "₿ Bitcoin (BTC)", callback_data: "dep:BTC" }],
    [{ text: "₮ Tether (USDT)", callback_data: "dep:USDT" }],
    [{ text: "Ł Litecoin (LTC)", callback_data: "dep:LTC" }],
  ];
  for (const m of extraMethods) {
    rows.push([
      {
        text: `💠 ${m.name}${m.network ? ` (${m.network})` : ""}`,
        callback_data: `dep:pm:${m.id}`,
      },
    ]);
  }
  rows.push([{ text: "⬅️ Main Menu", callback_data: "menu:main" }]);
  return { inline_keyboard: rows };
};

export function stars(n: number) {
  const r = Math.max(1, Math.min(5, Math.round(Number(n) || 0)));
  return "⭐".repeat(r);
}

export async function upsertBotUser(from: {
  id: number;
  username?: string;
  first_name?: string;
}) {
  const { data: existing } = await supabaseAdmin
    .from("bot_users")
    .select("*")
    .eq("telegram_id", from.id)
    .maybeSingle();

  if (existing) {
    if (
      existing.username !== (from.username ?? null) ||
      existing.first_name !== (from.first_name ?? null)
    ) {
      await supabaseAdmin
        .from("bot_users")
        .update({
          username: from.username ?? null,
          first_name: from.first_name ?? null,
        })
        .eq("id", existing.id);
    }
    return existing;
  }

  const { data: created, error } = await supabaseAdmin
    .from("bot_users")
    .insert({
      telegram_id: from.id,
      username: from.username ?? null,
      first_name: from.first_name ?? null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return created!;
}

export async function setBotUserState(
  botUserId: string,
  state: string,
  extra: Record<string, unknown> = {},
) {
  await supabaseAdmin
    .from("bot_users")
    .update({ state, ...extra } as any)
    .eq("id", botUserId);
}

export async function getSettings() {
  const { data } = await supabaseAdmin
    .from("admin_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  return (
    data ?? {
      btc_address: "",
      usdt_address: "",
      usdt_network: "TRC20",
      ltc_address: "",
      admin_chat_id: "",
      broadcast_channel_id: "",
      welcome_message: "Welcome! Use the menu below.",
      browse_label: "Browse Gift Cards",
    }
  );

}

export function fmtUsd(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return `$${v.toFixed(2)}`;
}

export function coinAddress(
  settings: any,
  coin: Coin,
): { address: string; label: string } {
  if (coin === "USDT") {
    return {
      address: settings.usdt_address ?? "",
      label: `USDT (${settings.usdt_network ?? "TRC20"})`,
    };
  }
  if (coin === "LTC") return { address: settings.ltc_address ?? "", label: "Litecoin (LTC)" };
  return { address: settings.btc_address ?? "", label: "Bitcoin (BTC)" };
}

// Send a message to everyone who ever used the bot (subscribers + bot_users), skipping blocked users.
export async function notifyAllUsers(text: string, extra: Record<string, unknown> = {}) {
  const [{ data: subs }, { data: users }] = await Promise.all([
    supabaseAdmin.from("subscribers").select("telegram_id"),
    supabaseAdmin.from("bot_users").select("telegram_id, blocked"),
  ]);
  const blocked = new Set((users ?? []).filter((u: any) => u.blocked).map((u: any) => String(u.telegram_id)));
  const ids = new Set<string>();
  for (const r of [...(subs ?? []), ...(users ?? [])]) {
    const id = String((r as any).telegram_id ?? "");
    if (id && !blocked.has(id)) ids.add(id);
  }
  let sent = 0;
  for (const id of ids) {
    const r: any = await sendMessage(id, text, extra);
    if (r?.ok === true) sent++;
    await new Promise((res) => setTimeout(res, 40));
  }
  return sent;
}

export const TRUST_LINE =
  "⚡ <b>Fast & reliable:</b> orders delivered within <b>5 minutes</b> · deposits credited after network confirmation (BTC ~10–30 min, USDT/LTC ~2–10 min) · 24/7 support.";

// Record a buying-intent signal (viewed product, added to cart, searched BIN,
// failed checkout). Best-effort: never blocks the bot flow.
export type ProspectEvent = "view" | "add_cart" | "bin_search" | "buy_failed";
export async function trackProspect(
  botUserId: string | undefined,
  event: ProspectEvent,
  detail = "",
) {
  if (!botUserId) return;
  try {
    await supabaseAdmin
      .from("prospect_events" as any)
      .insert({ user_id: botUserId, event, detail });
  } catch (e) {
    console.error("[prospect] track failed", e);
  }
}

// True when the user is a member of the required channel (or none is set).
export async function isChatMember(userId: number, channelId: string | null | undefined): Promise<boolean> {
  const channel = String(channelId ?? "").trim();
  if (!channel) return true;
  const r: any = await tgCall("getChatMember", {
    chat_id: normalizeChatId(channel),
    user_id: userId,
  });
  const status = r?.result?.status;
  return r?.ok === true && ["creator", "administrator", "member", "restricted"].includes(status);
}

// Commands list shown in Telegram's menu: static + every enabled endpoint command.
export async function buildBotCommands(): Promise<{ command: string; description: string }[]> {
  const { data: eps } = await supabaseAdmin
    .from("api_endpoints")
    .select("name, command_name, description")
    .eq("enabled", true)
    .order("created_at", { ascending: true });
  const list = [
    { command: "start", description: "Open the main menu" },
    { command: "help", description: "How to use this bot" },
    { command: "status", description: "Balance, free tries and usage" },
    { command: "balance", description: "Show your balance" },
    { command: "history", description: "Your recent requests" },
    { command: "verify", description: "Verify channel membership" },
    { command: "bin", description: "BIN lookup — /bin 411111" },
    { command: "cancel", description: "Cancel the current action" },
  ];
  for (const e of (eps ?? []) as any[]) {
    if (!/^[a-z][a-z0-9_]{0,31}$/.test(e.command_name)) continue;
    list.push({
      command: e.command_name,
      description: String(e.description || e.name).slice(0, 256),
    });
  }
  return list;
}

// Push the command menu to Telegram (call after endpoint changes or /synccommands).
export async function syncBotCommands() {
  const commands = await buildBotCommands();
  return tgCall("setMyCommands", { commands });
}
