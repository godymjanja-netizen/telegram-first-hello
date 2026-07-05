import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getAdminSettings, updateAdminSettings } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getAdminSettings);
  const updateFn = useServerFn(updateAdminSettings);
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
  });

  useEffect(() => {
    if (data) {
      setForm({
        btc_address: (data as any).btc_address ?? "",
        usdt_address: (data as any).usdt_address ?? "",
        usdt_network: (data as any).usdt_network ?? "TRC20",
        ltc_address: (data as any).ltc_address ?? "",
        admin_chat_id: data.admin_chat_id ?? "",
        welcome_message: data.welcome_message ?? "",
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

  return (
    <div>
      <h1 className="text-2xl font-semibold">Settings</h1>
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
          <p className="mt-1 text-xs text-muted-foreground">
            Addresses are shown to users when they pick a coin under "Deposit Crypto".
          </p>
        </div>
        <div>
          <Label>Admin Telegram chat ID</Label>
          <Input
            value={form.admin_chat_id}
            onChange={(e) => setForm({ ...form, admin_chat_id: e.target.value })}
            placeholder="e.g. 123456789"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Order notifications, deposits, and contact messages are forwarded
            to this chat. Message the bot as your admin account, then check the
            Users page to find the Telegram ID.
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
          <p className="mt-1 text-xs text-muted-foreground">
            Shown when the user sends /start.
          </p>
        </div>
        <Button
          onClick={() => save.mutate(form)}
          disabled={save.isPending}
        >
          Save changes
        </Button>
      </div>
    </div>
  );
}
