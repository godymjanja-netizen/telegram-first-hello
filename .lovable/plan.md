## Goal
Extend the existing Telegram bot (webhook + token untouched) with a full gift-card storefront and a web admin dashboard. `/start` will still respond, but instead of just "Bot is online." it will now show the main menu inline keyboard.

## Stack additions
- **Lovable Cloud (Supabase)** — new; needed for database, admin auth, RLS.
- Existing webhook route stays at `src/routes/api/public/telegram/webhook.ts`; only its handler body is extended.

## Database schema (Lovable Cloud)
- `categories` (id, name, sort_order, active)
- `products` (id, category_id, name, description, price_usd, active)
- `gift_card_codes` (id, product_id, code, status: available|reserved|delivered, order_id, delivered_at) — kept for future; not required for manual fulfillment but useful for stock counts
- `bot_users` (id, telegram_id unique, username, first_name, balance_usd numeric, created_at)
- `orders` (id, user_id → bot_users, product_id, price_usd, status: pending|fulfilled|cancelled, delivered_code text, created_at, fulfilled_at)
- `deposits` (id, user_id → bot_users, tx_hash, amount_btc, amount_usd, status: pending|approved|rejected, created_at, approved_at)
- `admin_settings` (singleton row: btc_address, admin_chat_id, welcome_message)
- `user_roles` (user_id → auth.users, role enum: admin) + `has_role()` security-definer function
- `contact_messages` (id, user_id → bot_users, message, created_at, forwarded)

RLS: all tables locked down; `authenticated` admins (via `has_role`) read/write everything through the web dashboard. Bot server functions use the service-role admin client and enforce logic themselves.

## Telegram bot (extends existing webhook)
Single POST handler with a switch on:
- `/start` → upsert `bot_users`, reply with welcome text + inline keyboard: Browse Gift Cards, Balance, Profile, My Orders, Deposit BTC, Contact Admin
- callback_query with `menu:*` data → same handler dispatches:
  - `menu:browse` → list categories buttons → `cat:<id>` shows products → `buy:<product_id>` creates a `pending` order, deducts balance if sufficient, notifies admin chat with "Fulfill" info; otherwise replies "Insufficient balance".
  - `menu:balance` → shows `balance_usd`
  - `menu:profile` → telegram id/username + balance + total orders
  - `menu:orders` → last 10 orders
  - `menu:deposit` → shows BTC address from `admin_settings`, prompts user to reply with tx hash; next text message from that user is captured as a deposit row (`pending`)
  - `menu:contact` → prompts user to type a message; next text captured, saved to `contact_messages`, forwarded to admin chat
- Simple per-user "awaiting" state stored in a `bot_state` column on `bot_users` (`idle | awaiting_tx | awaiting_contact`) so the next text message is routed correctly.

All Telegram API calls use the existing `process.env.TELEGRAM_BOT_TOKEN` and `https://api.telegram.org/bot<token>/...`. No connector required.

## Web admin dashboard (separate from Telegram)
Routes (TanStack):
- `/admin` (public) → login form (Supabase email/password). No self-signup UI; the first admin is seeded via a one-time server function protected by an `ADMIN_BOOTSTRAP_TOKEN` secret, then it becomes admin-only.
- `/_authenticated/admin/*` (integration-managed gate + `has_role('admin')` check via server fn):
  - Overview (counts)
  - Categories (CRUD)
  - Products (CRUD, per-category)
  - Users (list bot_users, adjust balance, view orders)
  - Orders (list, mark fulfilled with code — server fn also DMs the code to the buyer via Telegram)
  - Deposits (approve → credits USD to balance at admin-entered rate; reject)
  - Settings (BTC address, admin chat ID, welcome message)

All admin mutations are `createServerFn` + `requireSupabaseAuth` + `has_role('admin')` check, then use `supabaseAdmin` for writes.

## What stays untouched
- Existing webhook file path
- Bot token secret
- Registered webhook URL with Telegram
- `/start` still responds immediately (now with menu instead of plain text)

## Out of scope for this iteration
- Automated BTC monitoring / on-chain confirmation (manual approval only)
- Pre-loaded code inventory delivery (manual admin fulfillment only)
- Per-user unique BTC deposit addresses

## Order of implementation
1. Enable Lovable Cloud.
2. Create schema + RLS + `has_role`.
3. Extend webhook with menu, callbacks, buy flow, deposit/contact capture.
4. Build admin dashboard shell + login + role-gated routes.
5. Build admin CRUD pages.
6. Seed default `admin_settings` row.
7. Verify `/start` still replies in Telegram after deploy.