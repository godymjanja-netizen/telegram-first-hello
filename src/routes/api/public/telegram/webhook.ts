import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "crypto";
import {
  sendMessage,
  answerCallback,
  editMessage,
  mainMenuKeyboard,
  backKeyboard,
  coinDepositKeyboard,
  upsertBotUser,
  setBotUserState,
  getSettings,
  fmtUsd,
  coinAddress,
  listActivePaymentMethods,
  DEFAULT_BIN_PRICE_USD,
  type Coin,
  TRUST_LINE,
  tgCall,
  trackProspect,
  isChatMember,
  syncBotCommands,
} from "@/lib/telegram.server";
import {
  callApiEndpoint,
  formatApiResponse,
  parseParamNames,
} from "@/lib/api-connector.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env.TELEGRAM_BOT_TOKEN) {
          return new Response("Bot token not configured", { status: 500 });
        }

        let update: any;
        try {
          update = await request.json();
        } catch {
          return Response.json({ ok: true, ignored: "invalid json" });
        }

        try {
          if (update.my_chat_member?.chat?.type === "channel") {
            const membership = update.my_chat_member;
            const settings = await getSettings();
            // Only the configured owner can register a broadcast destination.
            if (String(membership.from?.id) === String(settings.admin_chat_id).trim()) {
              const status = membership.new_chat_member?.status;
              if (status === "administrator" && membership.new_chat_member?.can_post_messages !== false) {
                const verified = await tgCall("getChat", { chat_id: membership.chat.id });
                if (verified.ok && verified.result?.type === "channel") {
                  const { error } = await supabaseAdmin.from("admin_settings")
                    .upsert({ id: true, broadcast_channel_id: String(membership.chat.id) });
                  if (error) throw error;
                }
              } else if (["left", "kicked"].includes(status) && String(settings.broadcast_channel_id) === String(membership.chat.id)) {
                const { error } = await supabaseAdmin.from("admin_settings")
                  .update({ broadcast_channel_id: "" }).eq("id", true);
                if (error) throw error;
              }
            }
          } else if (update.callback_query) {
            await handleCallback(update.callback_query);
          } else {
            const msg =
              update.message ??
              update.edited_message ??
              update.channel_post ??
              update.edited_channel_post;
            if (msg) await handleMessage(msg);
          }
        } catch (err) {
          console.error("[telegram webhook] error:", err);
        }

        return Response.json({ ok: true });
      },
    },
  },
});

async function handleMessage(msg: any) {
  const from = msg.from;
  const chatId = msg.chat?.id;
  const chatType: string = msg.chat?.type ?? "private";
  const rawText: string = (msg.text ?? msg.caption ?? "").trim();
  if (!chatId) return;

  // Normalize commands: strip "@BotName" suffix so /bin@MyBot works in groups/channels.
  const text = rawText.replace(/^(\/[A-Za-z0-9_]+)@[A-Za-z0-9_]+/, "$1");

  // Channel posts have no `from` user. Only handle /bin there (public lookup).
  if (!from || chatType === "channel") {
    if (text.startsWith("/bin")) {
      const arg = text.slice(4).trim().replace(/\D/g, "");
      if (arg.length >= 6) {
        await handleBinSearchPublic(chatId, arg.slice(0, 6));
      } else {
        await sendMessage(
          chatId,
          "🔍 <b>BIN lookup</b>\n\nUsage: <code>/bin 411111</code>",
        );
      }
    }
    return;
  }

  const botUser = await upsertBotUser(from);

  const settingsForAuth = await getSettings();
  const isAdminChat =
    !!settingsForAuth.admin_chat_id &&
    String(settingsForAuth.admin_chat_id).replace(/^-100/, "") ===
      String(from.id);

  if (isAdminChat && /^\/(block|unblock|blocked)\b/.test(text)) {
    await handleAdminBlockCommand(chatId, text);
    return;
  }

  if ((botUser as any).blocked) {
    if (chatType === "private") {
      await sendMessage(chatId, "🚫 You have been blocked from using this bot.");
    }
    return;
  }



  if (!text.startsWith("/")) {
    if (botUser.state === "awaiting_tx") {
      await handleTxSubmission(botUser, chatId, text);
      return;
    }
    if (botUser.state === "awaiting_contact") {
      await handleContactMessage(botUser, chatId, text);
      return;
    }
    if ((botUser.state as string) === "awaiting_bin") {
      await handleBinSearch(botUser, chatId, text);
      return;
    }
    if ((botUser.state as string) === "awaiting_endpoint" && (botUser as any).pending_endpoint_id) {
      await runApiCommandFromText(botUser, chatId, String((botUser as any).pending_endpoint_id), text);
      return;
    }
    // Ignore free-form chatter in groups.
    if (chatType !== "private") return;
  }

  if (text === "/start" || text === "/menu") {
    await supabaseAdmin
      .from("subscribers")
      .upsert(
        {
          telegram_id: from.id,
          username: from.username ?? null,
          first_name: from.first_name ?? null,
        },
        { onConflict: "telegram_id" },
      );

    const settings = await getSettings();
    await sendMessage(
      chatId,
      `${settings.welcome_message}\n\nHi ${escapeHtml(from.first_name ?? "there")}!\n\n${TRUST_LINE}\n\nChoose an option:`,
      { reply_markup: mainMenuKeyboard(settings) },
    );
    return;
  }

  if (text === "/cancel") {
    await setBotUserState(botUser.id, "idle", { pending_coin: null, pending_endpoint_id: null } as any);
    await sendMessage(chatId, "Cancelled.", {
      reply_markup: mainMenuKeyboard(await getSettings()),
    });
    return;
  }

  if (text.startsWith("/bin")) {
    const arg = text.slice(4).trim().replace(/\D/g, "");
    if (arg.length >= 6) {
      // In groups/channels answer inline without requiring state.
      if (chatType !== "private") {
        await handleBinSearchPublic(chatId, arg.slice(0, 6));
      } else {
        await handleBinSearch(botUser, chatId, arg.slice(0, 6));
      }
    } else {
      if (chatType !== "private") {
        await sendMessage(chatId, "Usage: <code>/bin 411111</code>");
      } else {
        await setBotUserState(botUser.id, "awaiting_bin");
        await sendMessage(
          chatId,
          "🔍 <b>BIN lookup</b>\n\nSend the first <b>6 digits</b> of a card, or use <code>/bin 411111</code>. Send /cancel to abort.",
        );
      }
    }
    return;
  }

  const [first, ...rest] = text.split(/\s+/);
  if (first.startsWith("/")) {
    const cmd = first.slice(1).toLowerCase().replace(/@[^@]*$/, "");
    const handled = await handleBotCommand(botUser, chatId, chatType, cmd, rest, isAdminChat);
    if (handled) return;
  }

  if (chatType === "private") {
    await sendMessage(chatId, "Use the menu below:", {
      reply_markup: mainMenuKeyboard(await getSettings()),
    });
  }
}

async function handleBotCommand(
  botUser: any,
  chatId: number,
  chatType: string,
  command: string,
  args: string[],
  isAdminChat: boolean,
): Promise<boolean> {
  if (command === "help") {
    const { data: endpoints } = await supabaseAdmin
      .from("api_endpoints")
      .select("name, command_name, description, param_names, cost_per_request, requires_membership, api_providers(enabled)")
      .eq("enabled", true)
      .order("created_at", { ascending: true });
    const rows = (endpoints ?? []).filter((endpoint: any) => {
      const provider = Array.isArray(endpoint.api_providers)
        ? endpoint.api_providers[0]
        : endpoint.api_providers;
      return provider?.enabled === true;
    });
    const dynamic = rows.map((endpoint: any) => {
      const params = parseParamNames(endpoint.param_names);
      const usage = params.length ? ` ${params.map((name) => `<${escapeHtml(name)}>`).join(" ")}` : "";
      const price = Number(endpoint.cost_per_request) > 0
        ? ` · ${fmtUsd(endpoint.cost_per_request)}`
        : " · free";
      const membership = endpoint.requires_membership ? " · channel required" : "";
      const description = endpoint.description
        ? ` — ${escapeHtml(endpoint.description)}`
        : "";
      return `/${escapeHtml(endpoint.command_name)}${usage}${price}${membership}${description}`;
    });
    await sendMessage(
      chatId,
      `<b>Bot commands</b>\n\n/start — Open the main menu\n/help — Show commands\n/status — Usage and free requests\n/balance — View your balance\n/history — Recent API requests\n/verify — Check channel membership\n/bin 411111 — BIN lookup\n/cancel — Cancel the current action${dynamic.length ? `\n\n<b>Available API commands</b>\n${dynamic.join("\n")}` : ""}`,
    );
    return true;
  }

  if (command === "balance") {
    if (chatType !== "private") {
      await sendMessage(chatId, "For privacy, check your balance in a private chat with the bot.");
      return true;
    }
    const { data: user } = await supabaseAdmin
      .from("bot_users")
      .select("balance_usd")
      .eq("id", botUser.id)
      .maybeSingle();
    await sendMessage(chatId, `💰 <b>Balance</b>\n\n${fmtUsd(user?.balance_usd ?? botUser.balance_usd)}`);
    return true;
  }

  if (command === "status") {
    if (chatType !== "private") {
      await sendMessage(chatId, "For privacy, check your usage in a private chat with the bot.");
      return true;
    }
    const [settings, balanceResult, usageResult] = await Promise.all([
      getSettings(),
      supabaseAdmin.from("bot_users").select("balance_usd").eq("id", botUser.id).maybeSingle(),
      supabaseAdmin
        .from("endpoint_usage")
        .select("requests, trials_used, total_cost, api_endpoints(name, command_name)")
        .eq("user_id", botUser.id),
    ]);
    const trialLimit = Math.max(0, Number((settings as any).free_trial_requests ?? 1));
    const usageLines = (usageResult.data ?? []).map((usage: any) => {
      const endpoint = Array.isArray(usage.api_endpoints)
        ? usage.api_endpoints[0]
        : usage.api_endpoints;
      if (!endpoint) return null;
      const remaining = Math.max(0, trialLimit - Number(usage.trials_used ?? 0));
      return `/${escapeHtml(endpoint.command_name)} — ${Number(usage.requests ?? 0)} request(s), ${remaining} free request(s) left, charged ${fmtUsd(usage.total_cost)}`;
    }).filter(Boolean);
    await sendMessage(
      chatId,
      `📊 <b>Your status</b>\n\nBalance: <b>${fmtUsd(balanceResult.data?.balance_usd ?? botUser.balance_usd)}</b>\nFree requests are counted per command.${usageLines.length ? `\n\n${usageLines.join("\n")}` : "\n\nNo API requests yet."}`,
    );
    return true;
  }

  if (command === "history") {
    if (chatType !== "private") {
      await sendMessage(chatId, "For privacy, view request history in a private chat with the bot.");
      return true;
    }
    const { data: logs } = await supabaseAdmin
      .from("api_request_logs")
      .select("created_at, ok, error, used_trial, charged_usd, status_code, api_endpoints(name, command_name)")
      .eq("user_id", botUser.id)
      .order("created_at", { ascending: false })
      .limit(10);
    if (!logs?.length) {
      await sendMessage(chatId, "📜 <b>Recent requests</b>\n\nNo API requests yet.");
      return true;
    }
    const lines = logs.map((log: any) => {
      const endpoint = Array.isArray(log.api_endpoints) ? log.api_endpoints[0] : log.api_endpoints;
      const outcome = log.error === "in-flight"
        ? "in progress"
        : log.ok
          ? "complete"
          : `failed${log.status_code ? ` · HTTP ${log.status_code}` : ""}`;
      const payment = log.used_trial ? "free trial" : `charged ${fmtUsd(log.charged_usd)}`;
      const when = new Date(log.created_at).toLocaleString("en-GB", { timeZone: "UTC" });
      return `• <b>${escapeHtml(endpoint?.name ?? endpoint?.command_name ?? "API request")}</b> — ${outcome}, ${payment}\n  ${escapeHtml(when)} UTC`;
    });
    await sendMessage(chatId, `📜 <b>Recent requests</b>\n\n${lines.join("\n")}`);
    return true;
  }

  if (command === "verify") {
    if (chatType !== "private") {
      await sendMessage(chatId, "Please verify channel membership in a private chat with the bot.");
      return true;
    }
    const settings = await getSettings();
    const channel = String((settings as any).required_channel_id ?? "").trim();
    if (!channel) {
      await sendMessage(chatId, "✅ No channel membership is required.");
      return true;
    }
    const member = await isChatMember(Number(botUser.telegram_id), channel);
    await sendMessage(chatId, member
      ? "✅ Your channel membership is verified."
      : "❌ I couldn't verify your membership. Join the required channel, then try /verify again.");
    return true;
  }

  if (command === "admin") {
    if (!isAdminChat) {
      await sendMessage(chatId, "This command is for the bot administrator only.");
      return true;
    }
    await sendMessage(
      chatId,
      "🛠 <b>Bot admin</b>\n\nUse the website dashboard to manage the store.\n/synccommands — Refresh the Telegram command menu",
    );
    return true;
  }

  if (command === "synccommands") {
    if (!isAdminChat) {
      await sendMessage(chatId, "This command is for the bot administrator only.");
      return true;
    }
    const result: any = await syncBotCommands();
    await sendMessage(chatId, result?.ok
      ? "✅ Telegram command menu refreshed."
      : "❌ Telegram could not refresh the command menu. Please try again later.");
    return true;
  }

  const { data: endpoint } = await supabaseAdmin
    .from("api_endpoints")
    .select("command_name")
    .eq("command_name", command)
    .eq("enabled", true)
    .maybeSingle();
  if (!endpoint) return false;
  if (chatType !== "private") {
    await sendMessage(chatId, "For privacy, run API commands in a private chat with the bot.");
    return true;
  }
  await runApiCommandFromText(botUser, chatId, endpoint.command_name, args.join(" "));
  return true;
}

async function runApiCommandFromText(
  botUser: any,
  chatId: number,
  endpointId: string,
  text: string,
) {
  const { data: endpoint } = await supabaseAdmin
    .from("api_endpoints")
    .select("*, api_providers(*)")
    .eq("id", endpointId)
    .maybeSingle();
  const providerValue = (endpoint as any)?.api_providers;
  const provider = Array.isArray(providerValue) ? providerValue[0] : providerValue;
  if (!endpoint || !endpoint.enabled || !provider?.enabled) {
    await setBotUserState(botUser.id, "idle", { pending_endpoint_id: null } as any);
    await sendMessage(chatId, "That API command is currently unavailable.");
    return;
  }

  const names = parseParamNames(endpoint.param_names);
  const values = text.trim() ? text.trim().split(/\s+/) : [];
  if (values.length !== names.length) {
    if (values.length === 0 && names.length > 0) {
      await setBotUserState(botUser.id, "awaiting_endpoint", { pending_endpoint_id: endpoint.id } as any);
      await sendMessage(
        chatId,
        `Send ${names.length === 1 ? "the value" : "these values in order"}: <code>${names.map(escapeHtml).join(" ")}</code>.\nUse /cancel to stop.`,
      );
    } else {
      await sendMessage(
        chatId,
        `This command needs ${names.length} value(s): <code>/${escapeHtml(endpoint.command_name)}${names.length ? ` ${names.map((name) => `<${escapeHtml(name)}>`).join(" ")}` : ""}</code>.`,
      );
    }
    return;
  }

  await setBotUserState(botUser.id, "idle", { pending_endpoint_id: null } as any);
  const settings = await getSettings();
  if (endpoint.requires_membership && !(await isChatMember(Number(botUser.telegram_id), (settings as any).required_channel_id))) {
    await sendMessage(chatId, "❌ Join the required channel first, then try this command again.");
    return;
  }

  const params = Object.fromEntries(names.map((name, index) => [name, values[index]]));
  const dedupeInput = `${botUser.id}\n${endpoint.id}\n${names.map((name) => `${name}=${params[name]}`).join("\n")}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(dedupeInput));
  const dedupeKey = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const cost = Number(endpoint.cost_per_request ?? 0);
  const reservationResult = await supabaseAdmin.rpc("consume_endpoint_request", {
    p_user: botUser.id,
    p_endpoint: endpoint.id,
    p_dedupe_key: dedupeKey,
    p_cost: cost,
    p_trial_limit: Math.max(0, Number((settings as any).free_trial_requests ?? 1)),
  });
  if (reservationResult.error) {
    console.error("[api command] request reservation failed:", reservationResult.error.message);
    await sendMessage(chatId, "This request couldn't be started right now. Please try again later.");
    return;
  }
  const reservation = reservationResult.data as any;
  if (reservation?.decision === "duplicate") {
    await sendMessage(chatId, "This same request was already submitted today. Change a value or try again tomorrow.");
    return;
  }
  if (reservation?.decision === "insufficient") {
    await sendMessage(chatId, `❌ Not enough balance. This request costs ${fmtUsd(cost)}; your balance is ${fmtUsd(reservation.balance)}.`);
    return;
  }
  if (reservation?.decision !== "ok" || !reservation.log_id) {
    await sendMessage(chatId, escapeHtml(String(reservation?.error ?? "This command is currently unavailable.")));
    return;
  }

  let result: any;
  try {
    result = await callApiEndpoint(endpoint as any, provider as any, params);
  } catch (error) {
    console.error("[api command] provider request failed:", error);
    result = { ok: false, status: 0, data: null, text: "", durationMs: 0, error: "The provider request failed." };
  }

  if (!result.ok) {
    const release = await supabaseAdmin.rpc("release_endpoint_request", { p_log_id: reservation.log_id });
    if (release.error) console.error("[api command] failed to release request:", release.error.message);
    await sendMessage(
      chatId,
      `❌ ${escapeHtml(result.error ?? `Provider request failed${result.status ? ` (HTTP ${result.status})` : ""}.`)}${release.error ? " An administrator has been notified about the billing status." : " Your request allowance or charge was restored."}`,
    );
    return;
  }

  const { error: logError } = await supabaseAdmin
    .from("api_request_logs")
    .update({
      params,
      status_code: result.status || null,
      ok: true,
      error: null,
      response_excerpt: String(result.text ?? "").slice(0, 2000),
      cost_usd: cost,
      duration_ms: result.durationMs,
    })
    .eq("id", reservation.log_id);
  if (logError) console.error("[api command] response log update failed:", logError.message);

  const receipt = reservation.used_trial
    ? "🆓 Free request used."
    : `💳 Charged ${fmtUsd(reservation.charged)}.`;
  await sendMessage(
    chatId,
    `${formatApiResponse(result)}\n\n${receipt}${logError ? "\nRequest completed; usage history may be delayed." : ""}`,
  );
}

async function handleAdminBlockCommand(chatId: number | string, text: string) {
  const [cmd, ...rest] = text.trim().split(/\s+/);
  if (cmd === "/blocked") {
    const { data } = await supabaseAdmin
      .from("bot_users")
      .select("telegram_id, username, first_name")
      .eq("blocked", true as any)
      .limit(50);
    if (!data || data.length === 0) {
      await sendMessage(chatId, "✅ No blocked users.");
      return;
    }
    const lines = data
      .map(
        (u: any) =>
          `• <code>${u.telegram_id}</code>${u.username ? ` @${u.username}` : ""}`,
      )
      .join("\n");
    await sendMessage(chatId, `🚫 <b>Blocked users</b>\n\n${lines}`);
    return;
  }

  const target = (rest[0] ?? "").replace(/^@/, "");
  if (!target) {
    await sendMessage(
      chatId,
      `Usage: <code>${cmd} 123456789</code> or <code>${cmd} @username</code>`,
    );
    return;
  }

  const query = supabaseAdmin.from("bot_users").select("id, telegram_id, username");
  const { data: user } = /^\d+$/.test(target)
    ? await query.eq("telegram_id", Number(target)).maybeSingle()
    : await query.ilike("username", target).maybeSingle();

  if (!user) {
    await sendMessage(chatId, `❌ No bot user found for <code>${target}</code>.`);
    return;
  }

  const blocked = cmd === "/block";
  await supabaseAdmin
    .from("bot_users")
    .update({ blocked } as any)
    .eq("id", user.id);

  await sendMessage(
    chatId,
    `${blocked ? "🚫 Blocked" : "✅ Unblocked"} <code>${user.telegram_id}</code>${
      user.username ? ` (@${user.username})` : ""
    }.`,
  );
}


async function handleCallback(cb: any) {
  const from = cb.from;
  const chatId = cb.message?.chat?.id;
  const messageId = cb.message?.message_id;
  const data: string = cb.data ?? "";
  if (!from || !chatId || !messageId) return;

  const botUser = await upsertBotUser(from);
  if ((botUser as any).blocked) {
    await answerCallback(cb.id, "🚫 You are blocked from using this bot.");
    return;
  }
  await answerCallback(cb.id);

  const [ns, arg, arg2] = data.split(":");

  if (ns === "menu") {
    switch (arg) {
      case "main":
        return showMain(chatId, messageId, from);
      case "browse":
        return showCategories(chatId, messageId);
      case "search":
      case "bins": // legacy "Available BINs" button now opens BIN search
        await setBotUserState(botUser.id, "awaiting_bin");
        return editMessage(
          chatId,
          messageId,
          `🔍 <b>Search by BIN</b>\n\nType the first <b>6 digits</b> of the card BIN. Send /cancel to abort.`,
          { reply_markup: backKeyboard() },
        );
      case "cart":
        return showCart(chatId, messageId, botUser.id);
      case "balance":
        return editMessage(
          chatId,
          messageId,
          `💰 <b>Balance</b>\n\n${fmtUsd(botUser.balance_usd)}`,
          { reply_markup: backKeyboard() },
        );
      case "profile": {
        const { count } = await supabaseAdmin
          .from("orders")
          .select("*", { count: "exact", head: true })
          .eq("user_id", botUser.id);
        return editMessage(
          chatId,
          messageId,
          `👤 <b>Profile</b>\n\n` +
            `Name: ${escapeHtml(botUser.first_name ?? "-")}\n` +
            `Username: ${botUser.username ? "@" + escapeHtml(botUser.username) : "-"}\n` +
            `Telegram ID: <code>${botUser.telegram_id}</code>\n` +
            `Balance: ${fmtUsd(botUser.balance_usd)}\n` +
            `Total orders: ${count ?? 0}`,
          { reply_markup: backKeyboard() },
        );
      }
      case "orders":
        return showOrders(chatId, messageId, botUser.id);
      case "deposit":
        return editMessage(
          chatId,
          messageId,
          "₿ <b>Deposit Crypto</b>\n\n⏱ Credited right after network confirmation: BTC ~10–30 min, USDT/LTC ~2–10 min.\n\nChoose the payment method you want to use:",
          { reply_markup: coinDepositKeyboard(await listActivePaymentMethods()) },
        );
      case "contact":
        await setBotUserState(botUser.id, "awaiting_contact");
        return editMessage(
          chatId,
          messageId,
          `📩 <b>Contact Admin</b>\n\nType your message and send it. Use /cancel to abort.`,
          { reply_markup: backKeyboard() },
        );
    }
  }

  // Legacy "Available BINs" buttons from older messages: fall back to the main menu.
  if (ns === "bins" || ns === "bx" || ns === "bo") {
    return showMain(chatId, messageId, from);
  }

  // Buy a specific listed BIN: bb:<bin>
  if (ns === "bb" && /^\d{6}$/.test(arg ?? "")) {
    const { data: ab } = await supabaseAdmin
      .from("available_bins")
      .select("*")
      .eq("bin", arg)
      .eq("active", true)
      .maybeSingle();
    if (!ab) {
      return editMessage(chatId, messageId, "❌ This BIN is no longer available.", {
        reply_markup: { inline_keyboard: [[{ text: "🔍 Search a BIN", callback_data: "menu:search" }]] },
      });
    }
    const productId = await getOrCreateBinProduct(
      arg,
      { scheme: ab.brand, type: ab.card_type, brand: ab.level, bank: ab.bank, country: ab.country },
      Number(ab.price_usd),
    );
    await setBotUserState(botUser.id, botUser.state ?? "idle", { last_bin: arg });
    botUser.last_bin = arg;
    return showProductDetail(chatId, messageId, productId, botUser);
  }

  if (ns === "cd" && arg) {
    return showCountdown(chatId, messageId, arg);
  }

  if (ns === "dep") {
    if (arg === "pm" && arg2) {
      return showCustomDeposit(chatId, messageId, botUser.id, arg2);
    }
    const coin = arg as Coin;
    if (coin === "BTC" || coin === "USDT" || coin === "LTC") {
      return showDepositForCoin(chatId, messageId, botUser.id, coin);
    }
  }

  if (ns === "cat") return showProducts(chatId, messageId, arg);
  if (ns === "prod") return showProductDetail(chatId, messageId, arg, botUser);
  if (ns === "buy") return handleBuyNow(botUser, chatId, messageId, arg);

  if (ns === "cart") {
    if (arg === "add") return handleAddToCart(botUser, chatId, messageId, arg2);
    if (arg === "rm") return handleRemoveFromCart(botUser, chatId, messageId, arg2);
    if (arg === "clear") return handleClearCart(botUser, chatId, messageId);
    if (arg === "checkout") return handleCheckout(botUser, chatId, messageId);
  }
}

async function showMain(chatId: number, messageId: number, from: any) {
  const settings = await getSettings();
  await editMessage(
    chatId,
    messageId,
    `${settings.welcome_message}\n\nHi ${escapeHtml(from.first_name ?? "there")}!\n\n${TRUST_LINE}\n\nChoose an option:`,
    { reply_markup: mainMenuKeyboard(settings) },
  );
}

async function showCategories(chatId: number, messageId: number) {
  const { data } = await supabaseAdmin
    .from("categories")
    .select("id, name")
    .eq("active", true)
    .neq("name", "BIN Cards")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (!data || data.length === 0) {
    return editMessage(
      chatId,
      messageId,
      "🎁 <b>Gift Cards</b>\n\nNo categories available yet. Please check back later.",
      { reply_markup: backKeyboard() },
    );
  }

  const buttons: any[][] = data.map((c) => [
    { text: c.name, callback_data: `cat:${c.id}` },
  ]);
  buttons.push([{ text: "⬅️ Main Menu", callback_data: "menu:main" }]);
  await editMessage(chatId, messageId, "🎁 <b>Choose a category</b>", {
    reply_markup: { inline_keyboard: buttons },
  });
}

async function showProducts(chatId: number, messageId: number, categoryId: string) {
  const { data: cat } = await supabaseAdmin
    .from("categories")
    .select("name")
    .eq("id", categoryId)
    .maybeSingle();
  const { data } = await supabaseAdmin
    .from("products")
    .select("id, name, price_usd")
    .eq("category_id", categoryId)
    .eq("active", true)
    .order("name");

  const buttons: any[][] = (data ?? []).map((p) => [
    { text: `${p.name} — ${fmtUsd(p.price_usd)}`, callback_data: `prod:${p.id}` },
  ]);
  buttons.push([
    { text: "⬅️ Categories", callback_data: "menu:browse" },
    { text: "🏠 Main", callback_data: "menu:main" },
  ]);

  await editMessage(
    chatId,
    messageId,
    `🎁 <b>${escapeHtml(cat?.name ?? "Products")}</b>\n\n${
      data && data.length ? "Pick a product:" : "No products available."
    }`,
    { reply_markup: { inline_keyboard: buttons } },
  );
}

// A product is tied to one exact BIN only when the bot created it for that BIN.
function isBinProduct(p: { name?: string | null; bin?: string | null }) {
  return !!p.bin && /^BIN \d{6}/.test(p.name ?? "");
}

// Random, varied selection of in-stock BINs (different banks/brands).
async function diverseBins(limit = 5, exclude?: string | null) {
  const { data } = await supabaseAdmin
    .from("available_bins")
    .select("bin, brand, card_type, level, bank, country")
    .eq("active", true)
    .limit(500);
  const pool = (data ?? []).filter((b: any) => b.bin !== exclude);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const seen = new Set<string>();
  const out: any[] = [];
  for (const b of pool) {
    const key = `${b.bank ?? ""}|${b.brand ?? ""}|${b.country ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(b);
    if (out.length >= limit) break;
  }
  return out;
}

function binShortLine(b: any) {
  const meta = [b.brand, b.card_type, b.level].filter(Boolean).join(" ");
  const geo = [flag(b.country), b.bank].filter(Boolean).join(" ");
  return `💳 <code>${escapeHtml(b.bin)}</code>${meta ? " · " + escapeHtml(meta) : ""}${geo ? " · " + escapeHtml(geo) : ""}`;
}

async function showProductDetail(
  chatId: number,
  messageId: number,
  productId: string,
  botUser?: any,
) {
  const { data: p } = await supabaseAdmin
    .from("products")
    .select("id, name, description, price_usd, category_id, bin")
    .eq("id", productId)
    .maybeSingle();
  if (!p) {
    return editMessage(chatId, messageId, "Product not found.", {
      reply_markup: backKeyboard(),
    });
  }
  // Never sell a BIN that's no longer listed (old buttons/carts).
  if (isBinProduct(p) && !(await getListedBin(p.bin!))) {
    return editMessage(chatId, messageId, "❌ This BIN is no longer in stock.", {
      reply_markup: { inline_keyboard: [[{ text: "🔍 Search a BIN", callback_data: "menu:search" }], [{ text: "🏠 Main Menu", callback_data: "menu:main" }]] },
    });
  }
  void trackProspect(botUser?.id, "view", p.name);
  let binBlock = "";
  if (isBinProduct(p)) {
    binBlock = `\n🎯 BIN: <code>${escapeHtml(p.bin!)}</code>`;
  } else {
    const mine = botUser?.last_bin as string | undefined;
    if (mine) {
      binBlock = `\n🎯 Your BIN: <code>${escapeHtml(mine)}</code>`;
    } else {
      // No BIN chosen: assign one random in-stock BIN instead of listing options.
      const [rnd] = await diverseBins(1, null);
      if (rnd) {
        binBlock = `\n🎲 BIN: ${binShortLine(rnd)}`;
        if (botUser) {
          await setBotUserState(botUser.id, botUser.state ?? "idle", { last_bin: rnd.bin });
          botUser.last_bin = rnd.bin;
        }
      }
    }
  }
  await editMessage(
    chatId,
    messageId,
    `<b>${escapeHtml(p.name)}</b>${p.description ? "\n" + escapeHtml(p.description) : ""}${binBlock}\n\nPrice: <b>${fmtUsd(p.price_usd)}</b>` +
      (isBinProduct(p) ? "" : `\n<i>Prefer a specific BIN? Tap 🔍 Choose BIN.</i>`),
    {
      reply_markup: {
        inline_keyboard: [
          ...(isBinProduct(p)
            ? []
            : [[{ text: "🔍 Choose BIN", callback_data: "menu:search" }]]),
          [
            { text: `💳 Buy Now — ${fmtUsd(p.price_usd)}`, callback_data: `buy:${p.id}` },
            { text: "🛒 Add to Cart", callback_data: `cart:add:${p.id}` },
          ],
          [
            { text: "⬅️ Back", callback_data: p.category_id ? `cat:${p.category_id}` : "menu:browse" },
            { text: "🏠 Main", callback_data: "menu:main" },
          ],
        ],
      },
    },
  );
}

// --- Buy now (single, immediate) ---
async function handleBuyNow(
  botUser: any,
  chatId: number,
  messageId: number,
  productId: string,
) {
  const { data: p } = await supabaseAdmin
    .from("products")
    .select("id, name, price_usd, active, bin")
    .eq("id", productId)
    .maybeSingle();
  if (!p || !p.active) {
    return editMessage(chatId, messageId, "Product unavailable.", {
      reply_markup: backKeyboard(),
    });
  }
  return chargeAndCreateOrders(botUser, chatId, messageId, [
    {
      id: p.id,
      name: p.name,
      price_usd: Number(p.price_usd),
      quantity: 1,
      bin: orderBin(p, botUser),
    },
  ]);
}

// --- Cart ---
async function handleAddToCart(
  botUser: any,
  chatId: number,
  messageId: number,
  productId: string,
) {
  const { data: p } = await supabaseAdmin
    .from("products")
    .select("id, active")
    .eq("id", productId)
    .maybeSingle();
  if (!p || !p.active) {
    return editMessage(chatId, messageId, "Product unavailable.", {
      reply_markup: backKeyboard(),
    });
  }

  void trackProspect(botUser.id, "add_cart", productId);
  const { data: existing } = await supabaseAdmin
    .from("cart_items")
    .select("id, quantity")
    .eq("user_id", botUser.id)
    .eq("product_id", productId)
    .maybeSingle();

  if (existing) {
    await supabaseAdmin
      .from("cart_items")
      .update({ quantity: existing.quantity + 1 })
      .eq("id", existing.id);
  } else {
    await supabaseAdmin
      .from("cart_items")
      .insert({ user_id: botUser.id, product_id: productId, quantity: 1 });
  }
  return showCart(chatId, messageId, botUser.id, "✅ Added to cart.\n\n");
}

async function handleRemoveFromCart(
  botUser: any,
  chatId: number,
  messageId: number,
  productId: string,
) {
  await supabaseAdmin
    .from("cart_items")
    .delete()
    .eq("user_id", botUser.id)
    .eq("product_id", productId);
  return showCart(chatId, messageId, botUser.id);
}

async function handleClearCart(botUser: any, chatId: number, messageId: number) {
  await supabaseAdmin.from("cart_items").delete().eq("user_id", botUser.id);
  return showCart(chatId, messageId, botUser.id);
}

async function showCart(
  chatId: number,
  messageId: number,
  botUserId: string,
  prefix = "",
) {
  const { data } = await supabaseAdmin
    .from("cart_items")
    .select("product_id, quantity, products(id, name, price_usd, active)")
    .eq("user_id", botUserId)
    .order("created_at", { ascending: true });

  const items = (data ?? []).filter((r: any) => r.products?.active);
  if (items.length === 0) {
    return editMessage(
      chatId,
      messageId,
      `${prefix}🛒 <b>Cart</b>\n\nYour cart is empty. Browse gift cards to add items.`,
      { reply_markup: backKeyboard() },
    );
  }

  let total = 0;
  const lines = items.map((r: any) => {
    const sub = Number(r.products.price_usd) * r.quantity;
    total += sub;
    return `• ${escapeHtml(r.products.name)} × ${r.quantity} — ${fmtUsd(sub)}`;
  });

  const removeButtons = items.map((r: any) => [
    { text: `🗑 Remove ${r.products.name}`, callback_data: `cart:rm:${r.products.id}` },
  ]);

  await editMessage(
    chatId,
    messageId,
    `${prefix}🛒 <b>Cart</b>\n\n${lines.join("\n")}\n\n<b>Total: ${fmtUsd(total)}</b>`,
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: `✅ Checkout — ${fmtUsd(total)}`, callback_data: "cart:checkout" }],
          ...removeButtons,
          [
            { text: "🧹 Clear Cart", callback_data: "cart:clear" },
            { text: "🏠 Main", callback_data: "menu:main" },
          ],
        ],
      },
    },
  );
}

async function handleCheckout(botUser: any, chatId: number, messageId: number) {
  const { data } = await supabaseAdmin
    .from("cart_items")
    .select("product_id, quantity, products(id, name, price_usd, active, bin)")
    .eq("user_id", botUser.id);
  const items = (data ?? []).filter((r: any) => r.products?.active);
  if (items.length === 0) {
    return editMessage(chatId, messageId, "🛒 Your cart is empty.", {
      reply_markup: backKeyboard(),
    });
  }

  const expanded = items.map((r: any) => ({
    id: r.products.id,
    name: r.products.name,
    price_usd: Number(r.products.price_usd),
    quantity: r.quantity,
    bin: orderBin(r.products, botUser),
  }));

  const ok = await chargeAndCreateOrders(botUser, chatId, messageId, expanded);
  if (ok) {
    await supabaseAdmin.from("cart_items").delete().eq("user_id", botUser.id);
  }
}

// Exact-BIN products keep their BIN; generic products use the customer's searched BIN.
function orderBin(p: any, botUser: any): string | null {
  if (isBinProduct(p)) return p.bin;
  return botUser?.last_bin ?? null;
}

async function chargeAndCreateOrders(
  botUser: any,
  chatId: number,
  messageId: number,
  items: { id: string; name: string; price_usd: number; quantity: number; bin?: string | null }[],
) {
  const total =
    Math.round(items.reduce((s, i) => s + i.price_usd * i.quantity, 0) * 100) / 100;
  const balance = Number(botUser.balance_usd);
  if (balance < total) {
    void trackProspect(
      botUser.id,
      "buy_failed",
      `${items.map((i) => i.name).join(", ")} — total ${fmtUsd(total)}, balance ${fmtUsd(balance)}`,
    );
    await editMessage(
      chatId,
      messageId,
      `❌ Insufficient balance.\n\nTotal: ${fmtUsd(total)}\nBalance: ${fmtUsd(balance)}\n\nUse Deposit Crypto to add funds.`,
      { reply_markup: backKeyboard() },
    );
    return false;
  }

  const newBalance = Math.round((balance - total) * 100) / 100;
  const { error: updErr } = await supabaseAdmin
    .from("bot_users")
    .update({ balance_usd: newBalance })
    .eq("id", botUser.id);
  if (updErr) {
    console.error(updErr);
    await editMessage(chatId, messageId, "Something went wrong. Try again.", {
      reply_markup: backKeyboard(),
    });
    return false;
  }

  // Flatten quantities into individual order rows so admin fulfills each
  const rows: any[] = [];
  for (const it of items) {
    for (let i = 0; i < it.quantity; i++) {
      rows.push({
        user_id: botUser.id,
        product_id: it.id,
        price_usd: it.price_usd,
        status: "pending",
        bin: it.bin ?? null,
      });
    }
  }
  const { data: created, error: ordErr } = await supabaseAdmin
    .from("orders")
    .insert(rows as any)
    .select("id");
  if (ordErr) {
    await supabaseAdmin
      .from("bot_users")
      .update({ balance_usd: balance })
      .eq("id", botUser.id);
    await editMessage(chatId, messageId, "Order could not be created.", {
      reply_markup: backKeyboard(),
    });
    return false;
  }

  const summary = items
    .map(
      (i) =>
        `• ${escapeHtml(i.name)}${i.bin ? ` (BIN <code>${escapeHtml(i.bin)}</code>)` : ""} × ${i.quantity} — ${fmtUsd(i.price_usd * i.quantity)}`,
    )
    .join("\n");

  const firstOrderId = created?.[0]?.id as string | undefined;
  const deadline = Date.now() + DELIVERY_WINDOW_MS;

  await editMessage(
    chatId,
    messageId,
    `✅ <b>Order placed!</b>\n\n${summary}\n\n<b>Total: ${fmtUsd(total)}</b>\nNew balance: ${fmtUsd(newBalance)}\n\n${countdownLine(deadline)}\n\n⚡ Most orders arrive well before the timer ends.`,
    { reply_markup: countdownKeyboard(firstOrderId) },
  );

  const settings = await getSettings();
  const adminText =
    `🆕 <b>New order (${created?.length ?? rows.length} item${rows.length > 1 ? "s" : ""})</b>\n` +
    `User: ${botUser.username ? "@" + botUser.username : botUser.first_name}\n` +
    `TG ID: <code>${botUser.telegram_id}</code>\nTotal: ${fmtUsd(total)}\n\n${summary}\n\n` +
    `${countdownLine(deadline)}`;
  const adminKb = countdownKeyboard(firstOrderId);
  if (settings.admin_chat_id) {
    await sendMessage(settings.admin_chat_id, adminText, { reply_markup: adminKb });
  }
  return true;
}

const DELIVERY_WINDOW_MS = 5 * 60 * 1000;

function countdownLine(deadlineMs: number) {
  const left = deadlineMs - Date.now();
  if (left <= 0) return "⏱ <b>Delivery countdown:</b> time is up — delivering now.";
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `⏱ <b>Delivery countdown:</b> ${m}m ${String(s).padStart(2, "0")}s remaining (5-minute delivery window).`;
}

function countdownKeyboard(orderId?: string) {
  const rows: any[] = [];
  if (orderId) rows.push([{ text: "🔄 Refresh countdown", callback_data: `cd:${orderId}` }]);
  rows.push([{ text: "⬅️ Main Menu", callback_data: "menu:main" }]);
  return { inline_keyboard: rows };
}

async function showCountdown(chatId: number, messageId: number, orderId: string) {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, created_at, price_usd, delivered_code, products(name)")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return;
  const name = escapeHtml((order as any).products?.name ?? "Product");
  if (order.status === "fulfilled") {
    return editMessage(
      chatId,
      messageId,
      `✅ <b>Delivered</b>\n\n${name} — ${fmtUsd(order.price_usd)}${
        order.delivered_code ? `\nCode: <code>${escapeHtml(order.delivered_code)}</code>` : ""
      }`,
      { reply_markup: backKeyboard() },
    );
  }
  if (order.status === "cancelled") {
    return editMessage(chatId, messageId, `❌ <b>Order cancelled & refunded</b>\n\n${name}`, {
      reply_markup: backKeyboard(),
    });
  }
  const deadline = new Date(order.created_at).getTime() + DELIVERY_WINDOW_MS;
  return editMessage(
    chatId,
    messageId,
    `⏳ <b>Order in progress</b>\n\n${name} — ${fmtUsd(order.price_usd)}\n\n${countdownLine(deadline)}`,
    { reply_markup: countdownKeyboard(order.id) },
  );
}


// --- Orders ---
async function showOrders(chatId: number, messageId: number, userId: string) {
  const { data } = await supabaseAdmin
    .from("orders")
    .select("id, price_usd, status, created_at, delivered_code, products(name)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (!data || data.length === 0) {
    return editMessage(chatId, messageId, "📦 <b>My Orders</b>\n\nNo orders yet.", {
      reply_markup: backKeyboard(),
    });
  }

  const lines = data.map((o: any) => {
    const status =
      o.status === "fulfilled" ? "✅" : o.status === "cancelled" ? "❌" : "⏳";
    const code =
      o.status === "fulfilled" && o.delivered_code
        ? `\n   Code: <code>${escapeHtml(o.delivered_code)}</code>`
        : "";
    return `${status} ${escapeHtml(o.products?.name ?? "Product")} — ${fmtUsd(o.price_usd)}${code}`;
  });

  await editMessage(
    chatId,
    messageId,
    `📦 <b>My Orders</b>\n\n${lines.join("\n")}`,
    { reply_markup: backKeyboard() },
  );
}

// --- Deposits (multi-coin) ---
async function showCustomDeposit(
  chatId: number,
  messageId: number,
  botUserId: string,
  methodId: string,
) {
  const { data: m } = await supabaseAdmin
    .from("payment_methods" as any)
    .select("*")
    .eq("id", methodId)
    .maybeSingle();
  if (!m) {
    await editMessage(chatId, messageId, "Payment method not found.", {
      reply_markup: backKeyboard(),
    });
    return;
  }
  const method = m as any;
  const label = `${method.name}${method.network ? ` (${method.network})` : ""}`;
  await setBotUserState(botUserId, "awaiting_tx", { pending_coin: method.name });
  await editMessage(
    chatId,
    messageId,
    `<b>Deposit ${escapeHtml(label)}</b>\n\nSend funds to:\n<code>${escapeHtml(method.address || "(not configured yet — contact admin)")}</code>` +
      (method.instructions ? `\n\n${escapeHtml(method.instructions)}` : "") +
      `\n\nAfter sending, reply with your <b>transaction hash / reference</b>. An admin will confirm and credit your balance in USD.\n\nSend /cancel to abort.`,
    { reply_markup: backKeyboard() },
  );
}

async function showDepositForCoin(
  chatId: number,
  messageId: number,
  botUserId: string,
  coin: Coin,
) {
  const settings = await getSettings();
  const { address, label } = coinAddress(settings, coin);
  await setBotUserState(botUserId, "awaiting_tx", { pending_coin: coin });
  const addr = address || "(not configured yet — contact admin)";
  await editMessage(
    chatId,
    messageId,
    `<b>Deposit ${escapeHtml(label)}</b>\n\nSend funds to:\n<code>${escapeHtml(addr)}</code>\n\nAfter sending, reply with your <b>transaction hash</b>. An admin will confirm and credit your balance in USD.\n\nSend /cancel to abort.`,
    { reply_markup: backKeyboard() },
  );
}

async function handleTxSubmission(botUser: any, chatId: number, text: string) {
  const tx = text.trim();
  if (tx.length < 10 || tx.length > 200) {
    await sendMessage(
      chatId,
      "That doesn't look like a valid transaction hash. Please paste the tx hash, or send /cancel.",
    );
    return;
  }
  const coin = (botUser.pending_coin as Coin) || "BTC";

  await supabaseAdmin.from("deposits").insert({
    user_id: botUser.id,
    tx_hash: tx,
    status: "pending",
    coin,
  });
  await setBotUserState(botUser.id, "idle", { pending_coin: null });
  await sendMessage(
    chatId,
    `✅ ${coin} transaction submitted. An admin will review and credit your balance.`,
    { reply_markup: mainMenuKeyboard() },
  );

  const settings = await getSettings();
  if (settings.admin_chat_id) {
    await sendMessage(
      settings.admin_chat_id,
      `💰 <b>New ${coin} deposit pending</b>\nUser: ${botUser.username ? "@" + botUser.username : botUser.first_name}\nTG ID: <code>${botUser.telegram_id}</code>\nTx: <code>${escapeHtml(tx)}</code>`,
    );
  }
}

// --- Contact ---
async function handleContactMessage(botUser: any, chatId: number, text: string) {
  if (text.length < 1 || text.length > 2000) {
    await sendMessage(chatId, "Message too long or empty. Try again or /cancel.");
    return;
  }
  const { data: cm } = await supabaseAdmin
    .from("contact_messages")
    .insert({ user_id: botUser.id, message: text })
    .select("id")
    .single();
  await setBotUserState(botUser.id, "idle");
  await sendMessage(chatId, "✅ Message sent to admin. We'll get back to you.", {
    reply_markup: mainMenuKeyboard(),
  });

  const settings = await getSettings();
  if (settings.admin_chat_id) {
    const ok = await sendMessage(
      settings.admin_chat_id,
      `📩 <b>Contact message</b>\nFrom: ${botUser.username ? "@" + botUser.username : botUser.first_name}\nTG ID: <code>${botUser.telegram_id}</code>\n\n${escapeHtml(text)}`,
    );
    if (ok && cm?.id) {
      await supabaseAdmin
        .from("contact_messages")
        .update({ forwarded: true })
        .eq("id", cm.id);
    }
  }
}

// --- BIN search (universal lookup; purchase price only shown inside bot purchase flow) ---
// Queries multiple public BIN databases in parallel and merges the best result.
export type BinInfo = {
  scheme?: string;
  type?: string;
  brand?: string;
  level?: string;
  bank?: string;
  country?: string;
  country_code?: string;
  country_emoji?: string;
  prepaid?: boolean;
  currency?: string;
};

async function lookupBinlist(bin: string): Promise<BinInfo | null> {
  try {
    const res = await fetch(`https://lookup.binlist.net/${bin}`, {
      headers: { "Accept-Version": "3" },
    });
    if (!res.ok) return null;
    const d: any = await res.json();
    return {
      scheme: d.scheme,
      type: d.type,
      brand: d.brand,
      bank: d.bank?.name,
      country: d.country?.name,
      country_code: d.country?.alpha2,
      country_emoji: d.country?.emoji,
      prepaid: d.prepaid,
      currency: d.country?.currency,
    };
  } catch {
    return null;
  }
}

async function lookupHandyApi(bin: string): Promise<BinInfo | null> {
  try {
    const res = await fetch(`https://data.handyapi.com/bin/${bin}`);
    if (!res.ok) return null;
    const d: any = await res.json();
    if (d.Status !== "SUCCESS") return null;
    return {
      scheme: d.Scheme,
      type: d.Type,
      brand: d.CardTier,
      level: d.CardTier,
      bank: d.Issuer,
      country: d.Country?.Name,
      country_code: d.Country?.A2,
    };
  } catch {
    return null;
  }
}

function flagFromCC(cc?: string): string {
  if (!cc || cc.length !== 2) return "";
  const A = 0x1f1e6;
  return String.fromCodePoint(
    A + cc.toUpperCase().charCodeAt(0) - 65,
    A + cc.toUpperCase().charCodeAt(1) - 65,
  );
}

async function lookupBin(bin: string): Promise<BinInfo | null> {
  const [a, b] = await Promise.all([lookupBinlist(bin), lookupHandyApi(bin)]);
  if (!a && !b) return null;
  const merged: BinInfo = {
    scheme: a?.scheme ?? b?.scheme,
    type: a?.type ?? b?.type,
    brand: a?.brand ?? b?.brand,
    level: b?.level ?? a?.brand,
    bank: a?.bank ?? b?.bank,
    country: a?.country ?? b?.country,
    country_code: a?.country_code ?? b?.country_code,
    country_emoji: a?.country_emoji ?? flagFromCC(b?.country_code),
    prepaid: a?.prepaid,
    currency: a?.currency,
  };
  return merged;
}

async function getOrCreateBinProduct(bin: string, info: any, price?: number) {
  // Admin-listed price wins over the default.
  if (price === undefined) {
    const { data: ab } = await supabaseAdmin
      .from("available_bins")
      .select("price_usd")
      .eq("bin", bin)
      .maybeSingle();
    if (ab) price = Number(ab.price_usd);
  }
  const finalPrice = price && price > 0 ? price : DEFAULT_BIN_PRICE_USD;
  const { data: existing } = await supabaseAdmin
    .from("products")
    .select("id, name, price_usd, active")
    .eq("bin", bin)
    .like("name", "BIN %")
    .limit(1)
    .maybeSingle();
  if (existing) {
    const patch: any = {};
    if (!existing.active) patch.active = true;
    if (Number(existing.price_usd) !== finalPrice) patch.price_usd = finalPrice;
    if (Object.keys(patch).length)
      await supabaseAdmin.from("products").update(patch).eq("id", existing.id);
    return existing.id as string;
  }

  // Ensure a "BIN Cards" category exists
  let categoryId: string | null = null;
  const { data: cat } = await supabaseAdmin
    .from("categories")
    .select("id")
    .eq("name", "BIN Cards")
    .maybeSingle();
  if (cat) categoryId = cat.id;
  else {
    const { data: newCat } = await supabaseAdmin
      .from("categories")
      .insert({ name: "BIN Cards", active: true, sort_order: 100 })
      .select("id")
      .single();
    categoryId = newCat?.id ?? null;
  }
  if (!categoryId) throw new Error("Could not create BIN category");

  const parts = [info?.scheme, info?.type, info?.brand].filter(Boolean).join(" · ");
  const name = `BIN ${bin}${info?.bank ? " — " + info.bank : ""}`;
  const description =
    (parts ? parts.toUpperCase() + "\n" : "") +
    (info?.country ? `${info.country_emoji ?? ""} ${info.country}` : "");

  const { data: created, error } = await supabaseAdmin
    .from("products")
    .insert({
      category_id: categoryId,
      name,
      description,
      price_usd: finalPrice,
      active: true,
      bin,
    })
    .select("id")
    .single();
  if (error) throw error;
  return created!.id as string;
}

function formatBinDetails(info: BinInfo | null): string {
  return info
    ? [
        info.scheme && `Scheme: <b>${escapeHtml(info.scheme.toUpperCase())}</b>`,
        info.type && `Type: <b>${escapeHtml(info.type.toUpperCase())}</b>`,
        info.level && `Level: <b>${escapeHtml(info.level.toUpperCase())}</b>`,
        info.brand && info.brand !== info.level && `Brand: ${escapeHtml(info.brand)}`,
        info.bank && `Bank: <b>${escapeHtml(info.bank)}</b>`,
        info.country &&
          `Country: ${info.country_emoji ?? ""} ${escapeHtml(info.country)}${info.country_code ? ` (${info.country_code})` : ""}`,
        info.currency && `Currency: ${escapeHtml(info.currency)}`,
        info.prepaid ? `Prepaid: yes` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "No public metadata available.";
}

async function handleBinSearch(botUser: any, chatId: number, text: string) {
  const bin = text.replace(/\D/g, "").slice(0, 6);
  if (bin.length !== 6) {
    await sendMessage(
      chatId,
      "Please send exactly <b>6 digits</b> for the BIN, or /cancel.",
    );
    return;
  }
  await setBotUserState(botUser.id, "idle");

  await sendMessage(chatId, `🔎 Checking BIN <code>${bin}</code>…`);

  const info = await lookupBin(bin);
  void trackProspect(botUser.id, "bin_search", bin);
  const details = formatBinDetails(info);
  const listed = await getListedBin(bin);

  if (!listed) {
    const alts = await similarListedBins(info);
    const rows: any[] = alts.map((b: any) => [
      { text: `🛒 ${b.bin}${b.country ? " · " + b.country : ""}`, callback_data: `bb:${b.bin}` },
    ]);
    rows.push([{ text: "🔍 Search another", callback_data: "menu:search" }, { text: "🏠 Main Menu", callback_data: "menu:main" }]);
    await sendMessage(
      chatId,
      `🔍 <b>BIN ${bin}</b>\n❌ <b>Not in stock right now</b>\n\n${details}` +
        (alts.length ? `\n\n✨ <b>Similar BINs in stock:</b>` : `\n\nBrowse what's in stock below — new bases are added often.`),
      { reply_markup: { inline_keyboard: rows } },
    );
    return;
  }

  await setBotUserState(botUser.id, "idle", { last_bin: bin });
  botUser.last_bin = bin;
  const productId = await getOrCreateBinProduct(bin, info ?? {}, Number(listed.price_usd));
  await sendMessage(
    chatId,
    `🔍 <b>BIN ${bin}</b>\n✅ <b>In stock</b>\n\n${details}`,
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "💳 Purchase", callback_data: `prod:${productId}` }],
          [{ text: "🏠 Main Menu", callback_data: "menu:main" }],
        ],
      },
    },
  );
}

async function getListedBin(bin: string) {
  const { data } = await supabaseAdmin
    .from("available_bins")
    .select("*")
    .eq("bin", bin)
    .eq("active", true)
    .maybeSingle();
  return data;
}

// Suggest in-stock BINs matching the searched BIN's brand/country so a miss isn't a dead end.
async function similarListedBins(info: any) {
  const pick = async (col: string, val?: string) => {
    if (!val) return [];
    const { data } = await supabaseAdmin
      .from("available_bins").select("bin, country").eq("active", true)
      .ilike(col, `%${val}%`).limit(4);
    return data ?? [];
  };
  let out: any[] = await pick("country", info?.country);
  if (out.length < 4) out = [...out, ...(await pick("brand", info?.scheme))];
  if (!out.length) {
    const { data } = await supabaseAdmin
      .from("available_bins").select("bin, country").eq("active", true).limit(4);
    out = data ?? [];
  }
  const seen = new Set<string>();
  return out.filter((b) => !seen.has(b.bin) && seen.add(b.bin)).slice(0, 4);
}

async function handleBinSearchPublic(chatId: number | string, bin: string) {
  bin = bin.replace(/\D/g, "").slice(0, 6);
  if (bin.length !== 6) {
    await sendMessage(chatId, "Usage: <code>/bin 411111</code>");
    return;
  }
  const info = await lookupBin(bin);
  const details = formatBinDetails(info);
  const listed = await getListedBin(bin);

  await sendMessage(
    chatId,
    `🔍 <b>BIN ${bin}</b>\n${listed ? "✅ <b>In stock</b> — buy it in the bot" : "❌ <b>Not in stock</b>"}\n\n${details}`,
  );
}

function escapeHtml(s: string) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}


function flag(country?: string | null) {
  const c = String(country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return "";
  return String.fromCodePoint(
    ...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  );
}

