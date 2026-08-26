import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  listAvailableBins,
  deleteAvailableBin,
  bulkImportBins,
  setAvailableBinActive,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/bins")({
  component: BinsPage,
});

function BinsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAvailableBins);
  const delFn = useServerFn(deleteAvailableBin);
  const importFn = useServerFn(bulkImportBins);
  const activeFn = useServerFn(setAvailableBinActive);
  const [text, setText] = useState("");
  const [price, setPrice] = useState(20);
  const [q, setQ] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);

  const { data: bins = [] } = useQuery({
    queryKey: ["available-bins"],
    queryFn: () => listFn(),
  });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["available-bins"] });

  const imp = useMutation({
    mutationFn: () => importFn({ data: { text, price_usd: price } }),
    onSuccess: (r: any) => {
      invalidate();
      setText("");
      toast.success(
        `Added ${r.added} BIN(s)${r.skipped ? `, skipped ${r.skipped} duplicate(s)` : ""}`,
      );
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => activeFn({ data: v }),
    onSuccess: () => invalidate(),
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (bins as any[]).filter((b) => {
      if (onlyActive && !b.active) return false;
      if (!needle) return true;
      return [b.bin, b.brand, b.card_type, b.level, b.bank, b.country]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [bins, q, onlyActive]);

  const total = (bins as any[]).length;
  const liveCount = (bins as any[]).filter((b) => b.active).length;

  return (
    <div>
      <h1 className="text-2xl font-semibold">Available BINs</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Paste BINs — one per line, comma or space separated. Bank, scheme, type,
        level and country are looked up automatically. Only active BINs are
        listed in the bot.
      </p>

      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        <span className="rounded-md border bg-card px-3 py-1.5">
          Total: <strong>{total}</strong>
        </span>
        <span className="rounded-md border bg-card px-3 py-1.5">
          Live in bot: <strong>{liveCount}</strong>
        </span>
        <span className="rounded-md border bg-card px-3 py-1.5">
          Hidden: <strong>{total - liveCount}</strong>
        </span>
      </div>

      <div className="mt-6 rounded-lg border bg-card p-4">
        <Label>Paste BINs</Label>
        <Textarea
          rows={8}
          className="mt-2 font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"411111\n542418, 545231\n4147202512345678"}
        />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <Label>Price for all (USD)</Label>
            <Input
              type="number"
              className="w-32"
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
            />
          </div>
          <Button
            disabled={!text.trim() || imp.isPending}
            onClick={() => imp.mutate()}
          >
            {imp.isPending ? "Importing…" : "Import BINs"}
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Input
          className="max-w-xs"
          placeholder="Search BIN, bank, brand, country…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button
          size="sm"
          variant={onlyActive ? "default" : "outline"}
          onClick={() => setOnlyActive((v) => !v)}
        >
          {onlyActive ? "Showing active only" : "Show active only"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {rows.length} shown
        </span>
      </div>

      <div className="mt-3 overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">BIN</th>
              <th className="px-4 py-2 font-medium">Brand / Type / Level</th>
              <th className="px-4 py-2 font-medium">Bank</th>
              <th className="px-4 py-2 font-medium">Country</th>
              <th className="px-4 py-2 font-medium">Price</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center text-muted-foreground"
                >
                  {total === 0 ? "No BINs listed yet." : "No matches."}
                </td>
              </tr>
            )}
            {rows.map((b: any) => (
              <tr key={b.id} className="border-t">
                <td className="px-4 py-2 font-mono text-xs">{b.bin}</td>
                <td className="px-4 py-2">
                  {[b.brand, b.card_type, b.level].filter(Boolean).join(" · ") ||
                    "—"}
                </td>
                <td className="px-4 py-2">{b.bank || "—"}</td>
                <td className="px-4 py-2">{b.country || "—"}</td>
                <td className="px-4 py-2">${Number(b.price_usd).toFixed(2)}</td>
                <td className="px-4 py-2">
                  <span
                    className={
                      "rounded px-2 py-0.5 text-xs " +
                      (b.active
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground")
                    }
                  >
                    {b.active ? "active" : "hidden"}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      toggle.mutate({ id: b.id, active: !b.active })
                    }
                  >
                    {b.active ? "Hide" : "Activate"}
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
