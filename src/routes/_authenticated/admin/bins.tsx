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
  listAvailableBins,
  deleteAvailableBin,
  bulkImportBins,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/bins")({
  component: BinsPage,
});

function BinsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAvailableBins);
  const delFn = useServerFn(deleteAvailableBin);
  const importFn = useServerFn(bulkImportBins);
  const [text, setText] = useState("");
  const [price, setPrice] = useState(20);

  const { data: bins = [] } = useQuery({
    queryKey: ["available-bins"],
    queryFn: () => listFn(),
  });

  const imp = useMutation({
    mutationFn: () => importFn({ data: { text, price_usd: price } }),
    onSuccess: (r: any) => {
      qc.invalidateQueries({ queryKey: ["available-bins"] });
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
      qc.invalidateQueries({ queryKey: ["available-bins"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Available BINs</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Paste BINs — one per line, comma or space separated. Bank, scheme, type,
        level and country are looked up automatically.
      </p>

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
