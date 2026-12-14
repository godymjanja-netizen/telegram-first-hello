import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  getAdminSettings,
  updateAdminSettings,
  rotateSyncSecret,
  broadcastToChannel,
  reconnectTelegramBot,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [
    { title: "Settings | Gift Card Bot" },
    { name: "description", content: "Manage settings for your Telegram gift-card bot." },
    { property: "og:title", content: "Settings | Gift Card Bot" },
    { property: "og:description", content: "Manage settings for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getAdminSettings);
  const updateFn = useServerFn(updateAdminSettings);
  const rotateFn = useServerFn(rotateSyncSecret);
  const broadcastFn = useServerFn(broadcastToChannel);
  const reconnectFn = useServerFn(reconnectTelegramBot);
  const { data } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => getFn(),
  });

  const [form, setForm] = useState({
    btc_address: "",
    usdt_address: "",
    usdt_network: "TRC20",
    ltc_address: "",
    admin_chat_id: "",
    welcome_message: "",
    broadcast_channel_id: "",
    channel_link: "",
    website_link: "",
    browse_label: "Browse Gift Cards",
  });
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (data) {
      setForm({
        btc_address: (data as any).btc_address ?? "",
        usdt_address: (data as any).usdt_address ?? "",
        usdt_network: (data as any).usdt_network ?? "TRC20",
        ltc_address: (data as any).ltc_address ?? "",
        admin_chat_id: (data as any).admin_chat_id ?? "",
        welcome_message: (data as any).welcome_message ?? "",
        broadcast_channel_id: (data as any).broadcast_channel_id ?? "",
        channel_link: (data as any).channel_link ?? "",
        website_link: (data as any).website_link ?? "",
        browse_label: (data as any).browse_label ?? "Browse Gift Cards",
      });
    }
  }, [data]);

  const save = useMutation({
    mutationFn: (input: any) => updateFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const rotate = useMutation({
    mutationFn: () => rotateFn(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-settings"] });
      toast.success("New sync secret generated");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const broadcast = useMutation({
    mutationFn: (text: string) => broadcastFn({ data: { text } }),
    onSuccess: (r: any) => {
      setAnnouncement("");
      toast.success(
        `Broadcast sent to ${r?.subscribers ?? 0} user(s)` +
          (r?.failed ? ` (${r.failed} unreachable)` : ""),
      );
    },

    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const reconnect = useMutation({
    mutationFn: () => reconnectFn(),
    onSuccess: (result: any) => toast.success(`@${result?.botUsername ?? "elite2shopbot"} connected. Send /start to open its menu.`),
    onError: (e: any) => toast.error(e?.message ?? "Could not reconnect the bot"),
  });

  const syncSecret = (data as any)?.sync_secret ?? "";

  return (
    <div>
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="mt-6 max-w-xl rounded-lg border bg-card p-6 space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Telegram bot</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            This connection accepts updates only from @elite2shopbot. The saved token is checked before its webhook and command menu are refreshed.
          </p>
        </div>
        <Button onClick={() => reconnect.mutate()} disabled={reconnect.isPending}>
          {reconnect.isPending ? "Checking bot…" : "Verify & reconnect @elite2shopbot"}
        </Button>
      </div>
      <div className="mt-6 max-w-xl rounded-lg border bg-card p-6 space-y-4">
        <div>
          <Label>BTC deposit address</Label>
          <Input
            value={form.btc_address}
            onChange={(e) => setForm({ ...form, btc_address: e.target.value })}
            placeholder="bc1..."
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
          <div>
            <Label>USDT deposit address</Label>
            <Input
              value={form.usdt_address}
              onChange={(e) => setForm({ ...form, usdt_address: e.target.value })}
              placeholder="T... (TRC20) or 0x... (ERC20)"
            />
          </div>
          <div>
            <Label>USDT network</Label>
            <Input
              value={form.usdt_network}
              onChange={(e) => setForm({ ...form, usdt_network: e.target.value })}
              placeholder="TRC20"
            />
          </div>
        </div>
        <div>
          <Label>LTC deposit address</Label>
          <Input
            value={form.ltc_address}
            onChange={(e) => setForm({ ...form, ltc_address: e.target.value })}
            placeholder="ltc1..."
          />
        </div>
        <div>
          <Label>Admin Telegram chat ID</Label>
          <Input
            value={form.admin_chat_id}
            onChange={(e) => setForm({ ...form, admin_chat_id: e.target.value })}
            placeholder="e.g. 123456789"
          />
        </div>
        <div>
          <Label>Browse button label</Label>
          <Input
            value={form.browse_label}
            onChange={(e) => setForm({ ...form, browse_label: e.target.value })}
            placeholder="Browse Gift Cards"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Text of the first button in the bot main menu.
          </p>
        </div>
        <div>
          <Label>Welcome message</Label>
          <Textarea
            rows={3}
            value={form.welcome_message}
            onChange={(e) =>
              setForm({ ...form, welcome_message: e.target.value })
            }
          />
        </div>
        <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
          Save changes
        </Button>
      </div>

      {/* Website integration */}
      <div className="mt-8 max-w-xl rounded-lg border bg-card p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Website integration</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Connects the bot to your gift-card website. The website POSTs
            changes to <code>/api/public/site-sync</code> here and the bot
            mirrors the catalog + auto-posts to your Telegram channel.
          </p>
        </div>

        <div>
          <Label>Telegram broadcast channel ID</Label>
          <Input
            value={form.broadcast_channel_id}
            onChange={(e) =>
              setForm({ ...form, broadcast_channel_id: e.target.value })
            }
            placeholder="@yourchannel  or  -1001234567890"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Add the bot to the channel as admin with "Post messages" permission.
          </p>
        </div>

        <div>
          <Label>Public channel link (shown in bot menu)</Label>
          <Input
            value={form.channel_link}
            onChange={(e) => setForm({ ...form, channel_link: e.target.value })}
            placeholder="https://t.me/yourchannel"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Full https URL. A "📣 Join our Channel" button appears in the bot main menu when set.
          </p>
        </div>

        <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
          Save channel
        </Button>

        <div className="border-t pt-4">
          <Label>Sync secret (used by the website webhook)</Label>
          <div className="mt-1 flex gap-2">
            <Input
              readOnly
              value={syncSecret || "(not generated yet)"}
              className="font-mono text-xs"
            />
            <Button
              variant="outline"
              onClick={() => rotate.mutate()}
              disabled={rotate.isPending}
            >
              {syncSecret ? "Rotate" : "Generate"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            The website must send this in the <code>X-Sync-Secret</code>{" "}
            header on every call.
          </p>
        </div>
      </div>

      {/* Manual broadcast */}
      <div className="mt-8 max-w-xl rounded-lg border bg-card p-6 space-y-3">
        <h2 className="text-lg font-semibold">Broadcast</h2>
        <p className="text-xs text-muted-foreground">
          Sends to your Telegram channel (if set) and to every user who has
          pressed Start in the bot.
        </p>
        <Textarea
          rows={4}
          value={announcement}
          onChange={(e) => setAnnouncement(e.target.value)}
          placeholder="Write an announcement (HTML allowed: <b>, <i>, <code>, <a href>)…"
        />
        <Button
          onClick={() => broadcast.mutate(announcement)}
          disabled={broadcast.isPending || !announcement.trim()}
        >
          Send broadcast
        </Button>
      </div>
    </div>
  );
}
