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
    if (!channel) {
      throw new Error(
        "Broadcast channel is not configured. Set it in Settings first (e.g. @yourchannel or -100…).",
      );
    }
    const { sendMessage } = await import("@/lib/telegram.server");
    const res: any = await sendMessage(channel, data.text);
    if (!res || res.ok === false) {
      const desc = res?.description ?? "Unknown Telegram error";
      throw new Error(
        `Telegram rejected the message: ${desc}. Add the bot to "${channel}" as an admin with "Post messages" permission, and confirm the channel ID (public: @username, private: -100…).`,
      );
    }
    return { ok: true, message_id: res.result?.message_id };
  });
