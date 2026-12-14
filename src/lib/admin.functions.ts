import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(context: any) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden: admin role required");
}

// Check if there is any admin at all. If not, and caller is authenticated,
// grant them admin. This is a one-time bootstrap.
export const bootstrapOrCheckAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");

    if ((count ?? 0) === 0) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: context.userId, role: "admin" });
      if (error) throw new Error(error.message);
      return { isAdmin: true, bootstrapped: true };
    }

    const { data } = await supabaseAdmin
      .from("user_roles")
      .select("id")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: !!data, bootstrapped: false };
  });

// -------- Overview --------
export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const [users, orders, pendingOrders, deposits, pendingDeposits, contacts] =
      await Promise.all([
        supabaseAdmin.from("bot_users").select("*", { count: "exact", head: true }),
        supabaseAdmin.from("orders").select("*", { count: "exact", head: true }),
        supabaseAdmin
          .from("orders")
          .select("*", { count: "exact", head: true })
          .eq("status", "pending"),
        supabaseAdmin.from("deposits").select("*", { count: "exact", head: true }),
        supabaseAdmin
          .from("deposits")
          .select("*", { count: "exact", head: true })
          .eq("status", "pending"),
        supabaseAdmin
          .from("contact_messages")
          .select("*", { count: "exact", head: true }),
      ]);
    return {
      users: users.count ?? 0,
      orders: orders.count ?? 0,
      pendingOrders: pendingOrders.count ?? 0,
      deposits: deposits.count ?? 0,
      pendingDeposits: pendingDeposits.count ?? 0,
      contacts: contacts.count ?? 0,
    };
  });

// -------- Categories --------
export const listCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("categories")
      .select("*")
      .order("sort_order")
      .order("name");
    return data ?? [];
  });

export const upsertCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().min(1).max(100),
        sort_order: z.number().int().min(0).max(9999).default(0),
        active: z.boolean().default(true),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("categories")
        .update({ name: data.name, sort_order: data.sort_order, active: data.active })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("categories").insert({
        name: data.name,
        sort_order: data.sort_order,
        active: data.active,
      });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("categories")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -------- Products --------
export const listProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("products")
      .select("*, categories(name)")
      .order("created_at", { ascending: false });
    return data ?? [];
  });

export const upsertProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        category_id: z.string().uuid(),
        name: z.string().min(1).max(200),
        description: z.string().max(2000).optional().nullable(),
        price_usd: z.number().min(0).max(100000),
        active: z.boolean().default(true),
        bin: z
          .string()
          .regex(/^\d{6}$/, "BIN must be 6 digits")
          .optional()
          .nullable()
          .or(z.literal("")),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const payload = {
      category_id: data.category_id,
      name: data.name,
      description: data.description ?? null,
      price_usd: data.price_usd,
      active: data.active,
      bin: data.bin ? data.bin : null,
    };
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("products")
        .update(payload)
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from("products").insert(payload);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("products")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -------- Gift card codes (stock) --------
export const listStock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ product_id: z.string().uuid().optional() }).parse(v ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    let q = supabaseAdmin
      .from("gift_card_codes")
      .select("*, products(name)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (data.product_id) q = q.eq("product_id", data.product_id);
    const { data: rows } = await q;
    return rows ?? [];
  });

export const addStockCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        product_id: z.string().uuid(),
        codes: z.string().min(1).max(50000),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const codes = data.codes
      .split(/\r?\n/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (codes.length === 0) return { inserted: 0 };
    const rows = codes.map((code) => ({ product_id: data.product_id, code }));
    const { error } = await supabaseAdmin.from("gift_card_codes").insert(rows);
    if (error) throw new Error(error.message);
    return { inserted: rows.length };
  });

export const deleteStockCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("gift_card_codes")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -------- Bot Users --------
export const listBotUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("bot_users")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

export const setUserBlocked = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ user_id: z.string().uuid(), blocked: z.boolean() }).parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("bot_users")
      .update({ blocked: data.blocked } as any)
      .eq("id", data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adjustUserBalance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        user_id: z.string().uuid(),
        delta_usd: z.number().min(-1000000).max(1000000),
        note: z.string().max(500).optional(),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: u, error } = await supabaseAdmin
      .from("bot_users")
      .select("balance_usd")
      .eq("id", data.user_id)
      .single();
    if (error) throw new Error(error.message);
    const next = Math.max(
      0,
      Math.round((Number(u.balance_usd) + data.delta_usd) * 100) / 100,
    );
    const { error: e2 } = await supabaseAdmin
      .from("bot_users")
      .update({ balance_usd: next })
      .eq("id", data.user_id);
    if (e2) throw new Error(e2.message);
    return { balance_usd: next };
  });

// -------- Orders --------
export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("orders")
      .select(
        "*, bot_users(telegram_id, username, first_name), products(name)",
      )
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

export const fulfillOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        order_id: z.string().uuid(),
        code: z.string().min(1).max(500),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("*, bot_users(telegram_id), products(name)")
      .eq("id", data.order_id)
      .single();
    if (error) throw new Error(error.message);
    if (order.status !== "pending") throw new Error("Order not pending");

    const { error: e2 } = await supabaseAdmin
      .from("orders")
      .update({
        status: "fulfilled",
        delivered_code: data.code,
        fulfilled_at: new Date().toISOString(),
      })
      .eq("id", data.order_id);
    if (e2) throw new Error(e2.message);

    // Notify user via telegram
    const { sendMessage } = await import("@/lib/telegram.server");
    const tgId = (order as any).bot_users?.telegram_id;
    if (tgId) {
      await sendMessage(
        tgId,
        `✅ Your order for <b>${(order as any).products?.name ?? "product"}</b> is ready.\n\nYour code:\n<code>${data.code.replaceAll("<", "&lt;")}</code>`,
      );
    }
    return { ok: true };
  });

export const cancelOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ order_id: z.string().uuid() }).parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", data.order_id)
      .single();
    if (error) throw new Error(error.message);
    if (order.status !== "pending") throw new Error("Order not pending");

    // Refund balance
    const { data: u } = await supabaseAdmin
      .from("bot_users")
      .select("balance_usd")
      .eq("id", order.user_id)
      .single();
    const next =
      Math.round((Number(u!.balance_usd) + Number(order.price_usd)) * 100) / 100;
    await supabaseAdmin
      .from("bot_users")
      .update({ balance_usd: next })
      .eq("id", order.user_id);
    await supabaseAdmin
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", data.order_id);
    return { ok: true };
  });

// -------- Deposits --------
export const listDeposits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("deposits")
      .select("*, bot_users(telegram_id, username, first_name)")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

export const approveDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        deposit_id: z.string().uuid(),
        amount_usd: z.number().min(0).max(1000000),
        amount_btc: z.number().min(0).max(1000).optional(),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: dep, error } = await supabaseAdmin
      .from("deposits")
      .select("*, bot_users(telegram_id, balance_usd)")
      .eq("id", data.deposit_id)
      .single();
    if (error) throw new Error(error.message);
    if (dep.status !== "pending") throw new Error("Not pending");

    const currBal = Number((dep as any).bot_users?.balance_usd ?? 0);
    const nextBal = Math.round((currBal + data.amount_usd) * 100) / 100;
    await supabaseAdmin
      .from("bot_users")
      .update({ balance_usd: nextBal })
      .eq("id", dep.user_id);
    await supabaseAdmin
      .from("deposits")
      .update({
        status: "approved",
        amount_usd: data.amount_usd,
        amount_btc: data.amount_btc ?? null,
        approved_at: new Date().toISOString(),
      })
      .eq("id", data.deposit_id);

    const { sendMessage } = await import("@/lib/telegram.server");
    const tgId = (dep as any).bot_users?.telegram_id;
    if (tgId) {
      await sendMessage(
        tgId,
        `✅ Deposit confirmed. $${data.amount_usd.toFixed(2)} credited to your balance.\nNew balance: $${nextBal.toFixed(2)}`,
      );
    }
    return { ok: true, balance_usd: nextBal };
  });

export const rejectDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        deposit_id: z.string().uuid(),
        note: z.string().max(500).optional(),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: dep, error } = await supabaseAdmin
      .from("deposits")
      .select("*, bot_users(telegram_id)")
      .eq("id", data.deposit_id)
      .single();
    if (error) throw new Error(error.message);
    if (dep.status !== "pending") throw new Error("Not pending");
    await supabaseAdmin
      .from("deposits")
      .update({ status: "rejected", note: data.note ?? null })
      .eq("id", data.deposit_id);

    const { sendMessage } = await import("@/lib/telegram.server");
    const tgId = (dep as any).bot_users?.telegram_id;
    if (tgId) {
      await sendMessage(
        tgId,
        `❌ Deposit rejected.${data.note ? "\nReason: " + data.note : ""}`,
      );
    }
    return { ok: true };
  });

// -------- Contact messages --------
export const listContactMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data } = await supabaseAdmin
      .from("contact_messages")
      .select("*, bot_users(telegram_id, username, first_name)")
      .order("created_at", { ascending: false })
      .limit(500);
    return data ?? [];
  });

// -------- Settings --------
export const getAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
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
  });

export const updateAdminSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        btc_address: z.string().max(200),
        usdt_address: z.string().max(200).optional().default(""),
        usdt_network: z.string().max(30).optional().default("TRC20"),
        ltc_address: z.string().max(200).optional().default(""),
        admin_chat_id: z.string().max(50),
        welcome_message: z.string().max(1000),
        broadcast_channel_id: z.string().max(100).optional().default(""),
        channel_link: z.string().max(500).optional().default(""),
        website_link: z.string().max(500).optional().default(""),
        browse_label: z.string().max(60).optional().default("Browse Gift Cards"),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("admin_settings")
      .update({
        btc_address: data.btc_address,
        usdt_address: data.usdt_address ?? null,
        usdt_network: data.usdt_network ?? "TRC20",
        ltc_address: data.ltc_address ?? null,
        admin_chat_id: data.admin_chat_id,
        welcome_message: data.welcome_message,
        broadcast_channel_id: data.broadcast_channel_id ?? null,
        channel_link: data.channel_link ?? null,
        website_link: data.website_link || null,
        browse_label: data.browse_label?.trim() || "Browse Gift Cards",
        updated_at: new Date().toISOString(),
      } as any)
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Generate (or rotate) the sync secret used by the website's webhook calls.
export const rotateSyncSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const secret = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const { error } = await supabaseAdmin
      .from("admin_settings")
      .update({ sync_secret: secret, updated_at: new Date().toISOString() } as any)
      .eq("id", true);
    if (error) throw new Error(error.message);
    return { sync_secret: secret };
  });

// Manual admin broadcast: sends a message to the configured Telegram channel.
export const broadcastToChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ text: z.string().min(1).max(4000) }).parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: s } = await supabaseAdmin
      .from("admin_settings")
      .select("broadcast_channel_id")
      .eq("id", true)
      .maybeSingle();
    const channel = (s as any)?.broadcast_channel_id;
    const { sendMessage } = await import("@/lib/telegram.server");

    let channelError: string | null = null;
    if (channel) {
      const res: any = await sendMessage(channel, data.text);
      if (!res || res.ok === false) {
        channelError = res?.description ?? "Unknown Telegram error";
      }
    }

    // Fan out to EVERYONE who ever touched the bot: subscribers + bot_users.
    const [{ data: subs }, { data: botUsers }] = await Promise.all([
      supabaseAdmin.from("subscribers").select("telegram_id"),
      supabaseAdmin.from("bot_users").select("telegram_id"),
    ]);
    const ids = new Set<string>();
    for (const row of [...(subs ?? []), ...(botUsers ?? [])]) {
      const id = (row as any)?.telegram_id;
      if (id !== null && id !== undefined) ids.add(String(id));
    }

    let sent = 0;
    let failed = 0;
    for (const id of ids) {
      const r: any = await sendMessage(id, data.text);
      if (r && r.ok !== false) sent++;
      else failed++;
      await new Promise((res) => setTimeout(res, 40));
    }

    if (!channel && ids.size === 0) {
      throw new Error(
        "No broadcast channel configured and nobody has used the bot yet.",
      );
    }
    if (channelError) {
      throw new Error(
        `Sent to ${sent} user(s), but the channel rejected the message: ${channelError}. Add the bot to "${channel}" as an admin with "Post messages" permission.`,
      );
    }
    return { ok: true, subscribers: sent, failed, recipients: ids.size, channel: !!channel };

  });

// -------- Available BINs (manual list) --------
export const listAvailableBins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data, error } = await supabaseAdmin
      .from("available_bins")
      .select("*")
      .order("bin");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertAvailableBin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        bin: z.string().regex(/^\d{6,8}$/, "BIN must be 6-8 digits"),
        brand: z.string().max(60).optional().default(""),
        card_type: z.string().max(60).optional().default(""),
        level: z.string().max(60).optional().default(""),
        bank: z.string().max(120).optional().default(""),
        country: z.string().max(60).optional().default(""),
        price_usd: z.number().nonnegative().optional().default(20),
        notes: z.string().max(500).optional().default(""),
        active: z.boolean().optional().default(true),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const row = {
      bin: data.bin,
      brand: data.brand || null,
      card_type: data.card_type || null,
      level: data.level || null,
      bank: data.bank || null,
      country: data.country || null,
      price_usd: data.price_usd,
      notes: data.notes || null,
      active: data.active,
    };
    const q = data.id
      ? supabaseAdmin.from("available_bins").update(row).eq("id", data.id)
      : supabaseAdmin.from("available_bins").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setAvailableBinActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z.object({ id: z.string().uuid(), active: z.boolean() }).parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("available_bins")
      .update({ active: data.active })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAvailableBin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("available_bins")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const bulkImportBins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        text: z.string().min(1).max(20000),
        price_usd: z.number().nonnegative().optional().default(20),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { lookupBinMeta, parseBins } = await import("@/lib/bin-lookup.server");

    const bins = parseBins(data.text).slice(0, 200);
    if (bins.length === 0) throw new Error("No 6-digit BINs found in the text");

    const { data: existingRows } = await supabaseAdmin
      .from("available_bins")
      .select("bin")
      .in("bin", bins);
    const existing = new Set((existingRows ?? []).map((r: any) => r.bin));
    const fresh = bins.filter((b) => !existing.has(b));

    const rows: any[] = [];
    for (let i = 0; i < fresh.length; i += 10) {
      const chunk = fresh.slice(i, i + 10);
      const metas = await Promise.all(chunk.map((b) => lookupBinMeta(b)));
      chunk.forEach((bin, idx) => {
        const m = metas[idx];
        rows.push({
          bin,
          brand: m?.scheme?.toUpperCase() || null,
          card_type: m?.type?.toUpperCase() || null,
          level: m?.level?.toUpperCase() || null,
          bank: m?.bank || null,
          country: m?.country || null,
          price_usd: data.price_usd,
          active: true,
        });
      });
    }

    if (rows.length) {
      const { error } = await supabaseAdmin.from("available_bins").insert(rows);
      if (error) throw new Error(error.message);
      return {
        added: rows.length,
        skipped: bins.length - rows.length,
        enriched: rows.filter((r) => r.bank || r.brand).length,
      };
    }
    return {
      added: rows.length,
      skipped: bins.length - rows.length,
      enriched: rows.filter((r) => r.bank || r.brand).length,
    };
  });

// Manual "new base" announcement: admin presses Broadcast after importing.
export const broadcastNewBase = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { count: number }) => ({ count: Math.max(1, Math.floor(Number(d?.count) || 0)) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { notifyAllUsers, sendMessage, getSettings } = await import("@/lib/telegram.server");
    const announcement = `🆕 <b>New base uploaded</b>\n📦 <b>${data.count}</b> BINs added`;
    const settings = await getSettings();
    const [usersResult, channelResult] = await Promise.allSettled([
      notifyAllUsers(announcement, {
        reply_markup: { inline_keyboard: [[{ text: "🔍 Search a BIN", callback_data: "menu:search" }]] },
      }),
      settings.broadcast_channel_id
        ? sendMessage(settings.broadcast_channel_id, announcement)
        : Promise.resolve(null),
    ]);
    const notificationFailed = usersResult.status === "rejected" ||
      channelResult.status === "rejected" ||
      (channelResult.status === "fulfilled" && (channelResult.value as any)?.ok === false);
    return {
      sent: usersResult.status === "fulfilled" ? usersResult.value : 0,
      notificationFailed,
    };
  });

// -------- Support replies --------
export const replyToContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({ id: z.string().uuid(), text: z.string().min(1).max(4000) })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data: msg } = await supabaseAdmin
      .from("contact_messages")
      .select("*, bot_users(telegram_id)")
      .eq("id", data.id)
      .maybeSingle();
    const chatId = (msg as any)?.bot_users?.telegram_id;
    if (!chatId) throw new Error("Could not find the Telegram user for this message.");

    const { sendMessage, backKeyboard } = await import("@/lib/telegram.server");
    const res: any = await sendMessage(
      chatId,
      `📩 <b>Support reply</b>\n\n${data.text}`,
      { reply_markup: backKeyboard() },
    );
    if (!res || res.ok === false) {
      throw new Error(res?.description ?? "Telegram rejected the message.");
    }

    await supabaseAdmin
      .from("contact_messages")
      .update({ admin_reply: data.text, replied_at: new Date().toISOString() } as any)
      .eq("id", data.id);

    return { ok: true };
  });

// --- Extra payment methods ---
export const listPaymentMethods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { data, error } = await supabaseAdmin
      .from("payment_methods" as any)
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const upsertPaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().min(1).max(60),
        network: z.string().max(60).optional().default(""),
        address: z.string().max(300).optional().default(""),
        instructions: z.string().max(500).optional().default(""),
        active: z.boolean().optional().default(true),
        sort_order: z.number().int().optional().default(0),
      })
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const row = {
      name: data.name,
      network: data.network || null,
      address: data.address,
      instructions: data.instructions || null,
      active: data.active,
      sort_order: data.sort_order,
    };
    const q = data.id
      ? supabaseAdmin.from("payment_methods" as any).update(row as any).eq("id", data.id)
      : supabaseAdmin.from("payment_methods" as any).insert(row as any);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePaymentMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { error } = await supabaseAdmin
      .from("payment_methods" as any)
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// -------- Prospects (almost-buyers) --------
export const listProspects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const [{ data: events }, { data: orders }, { data: cartRows }] = await Promise.all([
      supabaseAdmin
        .from("prospect_events" as any)
        .select("id, user_id, event, detail, created_at, bot_users(telegram_id, username, first_name, blocked)")
        .order("created_at", { ascending: false })
        .limit(500),
      supabaseAdmin.from("orders").select("user_id"),
      // Historical signal: items left in carts by users who never ordered.
      supabaseAdmin
        .from("cart_items")
        .select("user_id, quantity, created_at, products(name), bot_users(telegram_id, username, first_name, blocked)"),
    ]);
    const buyers = new Set((orders ?? []).map((o: any) => o.user_id));
    const byUser = new Map<string, any>();
    for (const e of (events ?? []) as any[]) {
      if (buyers.has(e.user_id)) continue; // already converted
      let p = byUser.get(e.user_id);
      if (!p) {
        p = {
          user_id: e.user_id,
          user: e.bot_users,
          last_event: e.event,
          last_detail: e.detail,
          last_at: e.created_at,
          counts: { view: 0, add_cart: 0, bin_search: 0, buy_failed: 0 },
        };
        byUser.set(e.user_id, p);
      }
      if (p.counts[e.event] !== undefined) p.counts[e.event]++;
    }
    // Fold in abandoned carts (pre-dates prospect tracking).
    for (const c of (cartRows ?? []) as any[]) {
      if (buyers.has(c.user_id)) continue;
      let p = byUser.get(c.user_id);
      if (!p) {
        p = {
          user_id: c.user_id,
          user: c.bot_users,
          last_event: "add_cart",
          last_detail: c.products?.name ?? "",
          last_at: c.created_at,
          counts: { view: 0, add_cart: 0, bin_search: 0, buy_failed: 0 },
        };
        byUser.set(c.user_id, p);
      }
      p.counts.add_cart += c.quantity ?? 1;
    }
    return [...byUser.values()].sort(
      (a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime(),
    );
  });

// Reconnect the configured Telegram bot without exposing its token.
export const reconnectTelegramBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { tgCall, syncBotCommands, telegramWebhookSecret } = await import("@/lib/telegram.server");
    const identity = await tgCall("getMe", {});
    if (identity?.ok !== true || !identity.result?.username) {
      throw new Error(identity?.description ?? "Telegram could not identify the saved bot token.");
    }
    const botUsername = String(identity.result.username).toLowerCase();
    if (botUsername !== "elite2shopbot") {
      throw new Error(`The saved token belongs to @${identity.result.username}, not @elite2shopbot. Update TELEGRAM_BOT_TOKEN with the @elite2shopbot token, then try again.`);
    }
    const webhookUrl =
      "https://telegram-first-hello.lovable.app/api/public/telegram/webhook";
    const allowedUpdates = [
      "message",
      "edited_message",
      "channel_post",
      "edited_channel_post",
      "callback_query",
      "my_chat_member",
    ];

    const webhook = await tgCall("setWebhook", {
      url: webhookUrl,
      allowed_updates: allowedUpdates,
      secret_token: telegramWebhookSecret(),
    });
    if (webhook?.ok !== true) {
      throw new Error(webhook?.description ?? "Telegram could not connect the bot.");
    }

    const commands = await syncBotCommands();
    if (commands?.ok !== true) {
      throw new Error(commands?.description ?? "Telegram could not refresh the bot commands.");
    }

    const info = await tgCall("getWebhookInfo", {});
    if (info?.ok !== true || info.result?.url !== webhookUrl) {
      throw new Error("Telegram did not confirm the bot connection.");
    }

    return { ok: true, botUsername: identity.result.username, botId: identity.result.id };
  });
