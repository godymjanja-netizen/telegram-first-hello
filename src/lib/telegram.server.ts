// Server-only Telegram helpers. Never import from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const TG_API = "https://api.telegram.org";

function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN not configured");
  return t;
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
) => tgCall("sendMessage", { chat_id, text, parse_mode: "HTML", ...extra });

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

// Main menu keyboard
export const mainMenuKeyboard = () => ({
  inline_keyboard: [
    [{ text: "🎁 Browse Gift Cards", callback_data: "menu:browse" }],
    [
      { text: "💰 Balance", callback_data: "menu:balance" },
      { text: "👤 Profile", callback_data: "menu:profile" },
    ],
    [
      { text: "📦 My Orders", callback_data: "menu:orders" },
      { text: "₿ Deposit BTC", callback_data: "menu:deposit" },
    ],
    [{ text: "📩 Contact Admin", callback_data: "menu:contact" }],
  ],
});

export const backKeyboard = () => ({
  inline_keyboard: [[{ text: "⬅️ Main Menu", callback_data: "menu:main" }]],
});

// Ensure a bot_user row for this telegram user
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
  state: "idle" | "awaiting_tx" | "awaiting_contact",
) {
  await supabaseAdmin
    .from("bot_users")
    .update({ state })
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
      admin_chat_id: "",
      welcome_message: "Welcome! Use the menu below.",
    }
  );
}

export function fmtUsd(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return `$${v.toFixed(2)}`;
}
