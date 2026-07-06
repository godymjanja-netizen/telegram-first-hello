// Public webhook the gift-card website POSTs to whenever its data changes.
// Auth: header `X-Sync-Secret` must match admin_settings.sync_secret.
// Body: { type, data }
//   type = "category.upsert" | "category.delete"
//        | "product.upsert"  | "product.delete"
//        | "announcement"    | "stock.added"
//
// On product.upsert we auto-broadcast to the Telegram channel when either:
//   - the product is new (external_id not previously seen), OR
//   - a BIN is being added (previously null, now set to a different 6-digit value).
// Manual announcements always broadcast.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/site-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import(
          "@/integrations/supabase/client.server"
        );

        let body: any;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "invalid json" }, { status: 400 });
        }

        const { data: settings } = await supabaseAdmin
          .from("admin_settings")
          .select("sync_secret, broadcast_channel_id")
          .eq("id", true)
          .maybeSingle();

        const secret = (settings as any)?.sync_secret;
        const provided = request.headers.get("X-Sync-Secret") ?? "";
        if (!secret || provided !== secret) {
          return new Response("Unauthorized", { status: 401 });
        }

        const channel = (settings as any)?.broadcast_channel_id ?? "";
        const { type, data } = body ?? {};
        if (typeof type !== "string" || !data) {
          return Response.json({ error: "type and data required" }, { status: 400 });
        }

        try {
          switch (type) {
            case "category.upsert":
              return await categoryUpsert(supabaseAdmin, data);
            case "category.delete":
              return await categoryDelete(supabaseAdmin, data);
            case "product.upsert":
              return await productUpsert(supabaseAdmin, data, channel);
            case "product.delete":
              return await productDelete(supabaseAdmin, data);
            case "stock.added":
              return await stockAdded(supabaseAdmin, data, channel);
            case "announcement":
              return await announcement(data, channel);
            default:
              return Response.json({ error: `unknown type: ${type}` }, { status: 400 });
          }
        } catch (err: any) {
          console.error("[site-sync]", err);
          return Response.json({ error: err?.message ?? "error" }, { status: 500 });
        }
      },
    },
  },
});

// ---- handlers ----

async function categoryUpsert(admin: any, d: any) {
  if (!d.external_id || !d.name) throw new Error("external_id and name required");
  const payload = {
    external_id: String(d.external_id),
    name: String(d.name),
    sort_order: Number.isFinite(d.sort_order) ? Number(d.sort_order) : 0,
    active: d.active !== false,
  };
  const { data: existing } = await admin
    .from("categories")
    .select("id")
    .eq("external_id", payload.external_id)
    .maybeSingle();
  if (existing) {
    const { error } = await admin
      .from("categories")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw error;
    return Response.json({ ok: true, action: "updated", id: existing.id });
  }
  const { data: ins, error } = await admin
    .from("categories")
    .insert(payload)
    .select("id")
    .single();
  if (error) throw error;
  return Response.json({ ok: true, action: "created", id: ins.id });
}

async function categoryDelete(admin: any, d: any) {
  if (!d.external_id) throw new Error("external_id required");
  await admin
    .from("categories")
    .delete()
    .eq("external_id", String(d.external_id));
  return Response.json({ ok: true });
}

async function productUpsert(admin: any, d: any, channel: string) {
  if (!d.external_id || !d.name || !d.category_external_id) {
    throw new Error("external_id, name, category_external_id required");
  }
  const bin =
    typeof d.bin === "string" && /^\d{6}$/.test(d.bin) ? d.bin : null;
  const price = Number(d.price_usd);
  if (!Number.isFinite(price) || price < 0) throw new Error("invalid price_usd");

  const { data: cat } = await admin
    .from("categories")
    .select("id, name")
    .eq("external_id", String(d.category_external_id))
    .maybeSingle();
  if (!cat) throw new Error("category not found for category_external_id");

  const { data: existing } = await admin
    .from("products")
    .select("id, bin")
    .eq("external_id", String(d.external_id))
    .maybeSingle();

  const payload = {
    external_id: String(d.external_id),
    category_id: cat.id,
    name: String(d.name),
    description: d.description ?? null,
    price_usd: price,
    active: d.active !== false,
    bin,
  };

  let isNew = false;
  let binAdded = false;
  if (existing) {
    const { error } = await admin
      .from("products")
      .update(payload)
      .eq("id", existing.id);
    if (error) throw error;
    if (!existing.bin && bin) binAdded = true;
  } else {
    const { error } = await admin.from("products").insert(payload);
    if (error) throw error;
    isNew = true;
  }

  if (channel && payload.active) {
    const { sendMessage } = await import("@/lib/telegram.server");
    if (isNew) {
      await sendMessage(
        channel,
        `🆕 <b>New gift card</b>\n\n` +
          `<b>${esc(payload.name)}</b>\n` +
          `Category: ${esc(cat.name)}\n` +
          (bin ? `BIN: <code>${esc(bin)}</code>\n` : "") +
          `Price: <b>$${price.toFixed(2)}</b>\n\n` +
          `Open the bot to buy 👉`,
      );
    } else if (binAdded && bin) {
      await sendMessage(
        channel,
        `🔢 <b>New BIN available</b>\n\n` +
          `<b>${esc(payload.name)}</b>\n` +
          `BIN: <code>${esc(bin)}</code>\n` +
          `Price: <b>$${price.toFixed(2)}</b>`,
      );
    }
  }

  return Response.json({ ok: true, action: isNew ? "created" : "updated" });
}

async function productDelete(admin: any, d: any) {
  if (!d.external_id) throw new Error("external_id required");
  await admin
    .from("products")
    .delete()
    .eq("external_id", String(d.external_id));
  return Response.json({ ok: true });
}

async function stockAdded(admin: any, d: any, channel: string) {
  if (!d.product_external_id) throw new Error("product_external_id required");
  const { data: p } = await admin
    .from("products")
    .select("name, bin, price_usd, active")
    .eq("external_id", String(d.product_external_id))
    .maybeSingle();
  if (!p) return Response.json({ ok: true, skipped: "product not found" });
  if (channel && p.active) {
    const { sendMessage } = await import("@/lib/telegram.server");
    const qty = Number.isFinite(d.quantity) ? Number(d.quantity) : null;
    await sendMessage(
      channel,
      `📦 <b>Stock restocked</b>\n\n` +
        `<b>${esc(p.name)}</b>\n` +
        (p.bin ? `BIN: <code>${esc(p.bin)}</code>\n` : "") +
        `Price: <b>$${Number(p.price_usd).toFixed(2)}</b>` +
        (qty ? `\nAdded: ${qty} code${qty > 1 ? "s" : ""}` : ""),
    );
  }
  return Response.json({ ok: true });
}

async function announcement(d: any, channel: string) {
  if (!channel) throw new Error("broadcast_channel_id not configured");
  if (!d.text || typeof d.text !== "string") throw new Error("text required");
  const { sendMessage } = await import("@/lib/telegram.server");
  await sendMessage(channel, d.text);
  return Response.json({ ok: true });
}

function esc(s: any) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
