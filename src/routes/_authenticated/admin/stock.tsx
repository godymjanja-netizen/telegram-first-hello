import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listProducts,
  listStock,
  addStockCodes,
  deleteStockCode,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/stock")({
  head: () => ({ meta: [
    { title: "Stock | Gift Card Bot" },
    { name: "description", content: "Manage stock for your Telegram gift-card bot." },
    { property: "og:title", content: "Stock | Gift Card Bot" },
    { property: "og:description", content: "Manage stock for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: StockPage,
});

function StockPage() {
  const qc = useQueryClient();
  const productsFn = useServerFn(listProducts);
  const listFn = useServerFn(listStock);
  const addFn = useServerFn(addStockCodes);
  const delFn = useServerFn(deleteStockCode);

  const [productId, setProductId] = useState<string>("");
  const [codes, setCodes] = useState("");

  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: () => productsFn(),
  });
  const { data: stock = [] } = useQuery({
    queryKey: ["stock", productId],
    queryFn: () =>
      listFn({ data: productId ? { product_id: productId } : {} }),
  });

  const counts = useMemo(() => {
    const map: Record<string, { available: number; delivered: number }> = {};
    stock.forEach((s: any) => {
      map[s.product_id] ??= { available: 0, delivered: 0 };
      if (s.status === "available") map[s.product_id].available++;
      else map[s.product_id].delivered++;
    });
    return map;
  }, [stock]);

  const add = useMutation({
    mutationFn: (input: any) => addFn({ data: input }),
    onSuccess: (r: any) => {
      qc.invalidateQueries({ queryKey: ["stock"] });
      setCodes("");
      toast.success(`Added ${r.inserted} codes`);
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Stock</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Optional pool of pre-loaded gift-card codes. Orders are fulfilled
        manually from the Orders page — you can copy a code from here.
      </p>

      <div className="mt-6 rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">Add codes</h2>
        <div className="mt-3 grid gap-3">
          <div>
            <Label>Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose product" />
              </SelectTrigger>
              <SelectContent>
                {products.map((p: any) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} ({p.categories?.name ?? "—"})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Codes (one per line)</Label>
            <Textarea
              rows={6}
              value={codes}
              onChange={(e) => setCodes(e.target.value)}
              placeholder="ABCD-1234\nWXYZ-5678"
            />
          </div>
          <div>
            <Button
              disabled={!productId || !codes.trim() || add.isPending}
              onClick={() => add.mutate({ product_id: productId, codes })}
            >
              Add
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Code</th>
              <th className="px-4 py-2 font-medium">Product</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {stock.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  No codes.
                </td>
              </tr>
            )}
            {stock.map((s: any) => (
              <tr key={s.id} className="border-t">
                <td className="px-4 py-2 font-mono text-xs">{s.code}</td>
                <td className="px-4 py-2">{s.products?.name ?? "—"}</td>
                <td className="px-4 py-2">{s.status}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigator.clipboard.writeText(s.code)}
                  >
                    Copy
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="ml-2"
                    onClick={() => {
                      if (confirm("Delete this code?")) del.mutate(s.id);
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
