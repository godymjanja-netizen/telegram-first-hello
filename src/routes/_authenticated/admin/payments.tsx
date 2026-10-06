import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  listPaymentMethods,
  upsertPaymentMethod,
  deletePaymentMethod,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  head: () => ({ meta: [
    { title: "Payments | Gift Card Bot" },
    { name: "description", content: "Manage payments for your Telegram gift-card bot." },
    { property: "og:title", content: "Payments | Gift Card Bot" },
    { property: "og:description", content: "Manage payments for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PaymentsPage,
});

const empty = {
  id: undefined as string | undefined,
  name: "",
  network: "",
  address: "",
  instructions: "",
  active: true,
  sort_order: 0,
};

function PaymentsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listPaymentMethods);
  const saveFn = useServerFn(upsertPaymentMethod);
  const delFn = useServerFn(deletePaymentMethod);

  const { data } = useQuery({
    queryKey: ["admin-payment-methods"],
    queryFn: () => listFn(),
  });
  const [form, setForm] = useState({ ...empty });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["admin-payment-methods"] });

  const save = useMutation({
    mutationFn: (v: any) => saveFn({ data: v }),
    onSuccess: () => {
      invalidate();
      setForm({ ...empty });
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const rows = (data ?? []) as any[];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Payment methods</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Extra deposit options shown in the bot alongside BTC, USDT and LTC
        (e.g. ETH, SOL, Cash App, bank transfer).
      </p>

      <div className="mt-6 max-w-xl space-y-4 rounded-lg border bg-card p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_160px]">
          <div>
            <Label>Name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ethereum"
            />
          </div>
          <div>
            <Label>Network (optional)</Label>
            <Input
              value={form.network}
              onChange={(e) => setForm({ ...form, network: e.target.value })}
              placeholder="ERC20"
            />
          </div>
        </div>
        <div>
          <Label>Address / payment details</Label>
          <Input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="0x..."
          />
        </div>
        <div>
          <Label>Instructions (optional)</Label>
          <Textarea
            rows={2}
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
            placeholder="Send only ETH on ERC20. Include the tx hash after paying."
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Sort order</Label>
            <Input
              type="number"
              value={form.sort_order}
              onChange={(e) =>
                setForm({ ...form, sort_order: Number(e.target.value) || 0 })
              }
            />
          </div>
          <label className="mt-6 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            Active (shown in bot)
          </label>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => save.mutate(form)}
            disabled={save.isPending || !form.name.trim()}
          >
            {form.id ? "Update method" : "Add method"}
          </Button>
          {form.id && (
            <Button variant="outline" onClick={() => setForm({ ...empty })}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      <div className="mt-8 space-y-3">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No extra payment methods yet.
          </p>
        )}
        {rows.map((m) => (
          <div
            key={m.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
          >
            <div className="text-sm">
              <div className="font-medium">
                {m.name}
                {m.network ? ` (${m.network})` : ""}
                {!m.active && (
                  <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs">
                    inactive
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                {m.address || "(no address)"}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm({
                    id: m.id,
                    name: m.name ?? "",
                    network: m.network ?? "",
                    address: m.address ?? "",
                    instructions: m.instructions ?? "",
                    active: !!m.active,
                    sort_order: m.sort_order ?? 0,
                  })
                }
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => remove.mutate(m.id)}
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
