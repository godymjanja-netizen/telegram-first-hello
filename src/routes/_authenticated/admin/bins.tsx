import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listAvailableBins,
  upsertAvailableBin,
  deleteAvailableBin,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/bins")({
  component: BinsPage,
});

const empty = {
  id: undefined as string | undefined,
  bin: "",
  brand: "",
  card_type: "",
  level: "",
  bank: "",
  country: "",
  price_usd: 20,
  notes: "",
  active: true,
};

function BinsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAvailableBins);
  const saveFn = useServerFn(upsertAvailableBin);
  const delFn = useServerFn(deleteAvailableBin);
  const [form, setForm] = useState({ ...empty });

  const { data: bins = [] } = useQuery({
    queryKey: ["available-bins"],
    queryFn: () => listFn(),
  });

  const save = useMutation({
    mutationFn: (input: any) => saveFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["available-bins"] });
      setForm({ ...empty });
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["available-bins"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Available BINs</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Manually list BINs that are in stock. Users see them under “📋 Available
        BINs” in the bot.
      </p>

      <div className="mt-6 rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">
          {form.id ? "Edit BIN" : "Add BIN"}
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <Label>BIN (6-8 digits)</Label>
            <Input
              value={form.bin}
              onChange={(e) =>
                setForm({ ...form, bin: e.target.value.replace(/\D/g, "") })
              }
              placeholder="411111"
            />
          </div>
          <div>
            <Label>Brand / scheme</Label>
            <Input
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              placeholder="VISA"
            />
          </div>
          <div>
            <Label>Type</Label>
            <Input
              value={form.card_type}
              onChange={(e) => setForm({ ...form, card_type: e.target.value })}
              placeholder="DEBIT / CREDIT"
            />
          </div>
          <div>
            <Label>Level</Label>
            <Input
              value={form.level}
              onChange={(e) => setForm({ ...form, level: e.target.value })}
              placeholder="PLATINUM"
            />
          </div>
          <div>
            <Label>Bank</Label>
            <Input
              value={form.bank}
              onChange={(e) => setForm({ ...form, bank: e.target.value })}
              placeholder="Chase"
            />
          </div>
          <div>
            <Label>Country</Label>
            <Input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
              placeholder="United States"
            />
          </div>
          <div>
            <Label>Price (USD)</Label>
            <Input
              type="number"
              value={form.price_usd}
              onChange={(e) =>
                setForm({ ...form, price_usd: Number(e.target.value) })
              }
            />
          </div>
          <div className="sm:col-span-2">
            <Label>Notes</Label>
            <Input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            disabled={form.bin.length < 6 || save.isPending}
            onClick={() => save.mutate(form)}
          >
            {form.id ? "Update" : "Add"}
          </Button>
          {form.id && (
            <Button variant="outline" onClick={() => setForm({ ...empty })}>
              Cancel
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">BIN</th>
              <th className="px-4 py-2 font-medium">Details</th>
              <th className="px-4 py-2 font-medium">Price</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {bins.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  className="px-4 py-6 text-center text-muted-foreground"
                >
                  No BINs listed yet.
                </td>
              </tr>
            )}
            {bins.map((b: any) => (
              <tr key={b.id} className="border-t">
                <td className="px-4 py-2 font-mono text-xs">{b.bin}</td>
                <td className="px-4 py-2">
                  {[b.brand, b.card_type, b.level, b.bank, b.country]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </td>
                <td className="px-4 py-2">${Number(b.price_usd).toFixed(2)}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setForm({
                        id: b.id,
                        bin: b.bin ?? "",
                        brand: b.brand ?? "",
                        card_type: b.card_type ?? "",
                        level: b.level ?? "",
                        bank: b.bank ?? "",
                        country: b.country ?? "",
                        price_usd: Number(b.price_usd ?? 20),
                        notes: b.notes ?? "",
                        active: b.active ?? true,
                      })
                    }
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="ml-2"
                    onClick={() => {
                      if (confirm("Delete this BIN?")) del.mutate(b.id);
                    }}
                  >
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
