import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listCategories,
  listProducts,
  upsertProduct,
  deleteProduct,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/products")({
  head: () => ({ meta: [
    { title: "Products | Gift Card Bot" },
    { name: "description", content: "Manage products for your Telegram gift-card bot." },
    { property: "og:title", content: "Products | Gift Card Bot" },
    { property: "og:description", content: "Manage products for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ProductsPage,
});

function ProductsPage() {
  const qc = useQueryClient();
  const listCatsFn = useServerFn(listCategories);
  const listFn = useServerFn(listProducts);
  const upsertFn = useServerFn(upsertProduct);
  const deleteFn = useServerFn(deleteProduct);

  const { data: cats = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => listCatsFn(),
  });
  const { data: products = [] } = useQuery({
    queryKey: ["products"],
    queryFn: () => listFn(),
  });

  const [form, setForm] = useState({
    category_id: "",
    name: "",
    description: "",
    price_usd: 0,
    active: true,
    bin: "",
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  const upsert = useMutation({
    mutationFn: (input: any) => upsertFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      setForm({ category_id: "", name: "", description: "", price_usd: 0, active: true, bin: "" });
      setEditingId(null);
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Products</h1>

      <div className="mt-6 rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">
          {editingId ? "Edit product" : "Add product"}
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label>Category</Label>
            <Select
              value={form.category_id}
              onValueChange={(v) => setForm({ ...form, category_id: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a category" />
              </SelectTrigger>
              <SelectContent>
                {cats.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Name</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label>Price (USD)</Label>
            <Input
              type="number"
              step="0.01"
              value={form.price_usd}
              onChange={(e) =>
                setForm({ ...form, price_usd: Number(e.target.value) || 0 })
              }
            />
          </div>
          <div className="flex items-end gap-2">
            <Label>Active</Label>
            <Switch
              checked={form.active}
              onCheckedChange={(v) => setForm({ ...form, active: v })}
            />
          </div>
          <div>
            <Label>BIN (first 6 digits, optional)</Label>
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="e.g. 411111"
              value={form.bin}
              onChange={(e) =>
                setForm({ ...form, bin: e.target.value.replace(/\D/g, "").slice(0, 6) })
              }
            />
          </div>
          <div className="sm:col-span-2">
            <Label>Description</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
            />
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button
            disabled={!form.category_id || !form.name || upsert.isPending}
            onClick={() =>
              upsert.mutate({
                id: editingId ?? undefined,
                category_id: form.category_id,
                name: form.name.trim(),
                description: form.description || null,
                price_usd: Number(form.price_usd),
                active: form.active,
                bin: form.bin || null,
              })
            }
          >
            {editingId ? "Update" : "Add"}
          </Button>
          {editingId && (
            <Button
              variant="outline"
              onClick={() => {
                setEditingId(null);
                setForm({
                  category_id: "",
                  name: "",
                  description: "",
                  price_usd: 0,
                  active: true,
                  bin: "",
                });
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Product</th>
              <th className="px-4 py-2 font-medium">Category</th>
              <th className="px-4 py-2 font-medium">Price</th>
              <th className="px-4 py-2 font-medium">Active</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  No products yet.
                </td>
              </tr>
            )}
            {products.map((p: any) => (
              <tr key={p.id} className="border-t">
                <td className="px-4 py-2">
                  <div className="font-medium">{p.name}</div>
                  {p.description && (
                    <div className="text-xs text-muted-foreground line-clamp-1">
                      {p.description}
                    </div>
                  )}
                </td>
                <td className="px-4 py-2">{p.categories?.name ?? "—"}</td>
                <td className="px-4 py-2">${Number(p.price_usd).toFixed(2)}</td>
                <td className="px-4 py-2">{p.active ? "Yes" : "No"}</td>
                <td className="px-4 py-2 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingId(p.id);
                        setForm({
                          category_id: p.category_id,
                          name: p.name,
                          description: p.description ?? "",
                          price_usd: Number(p.price_usd),
                          active: p.active,
                          bin: p.bin ?? "",
                        });
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        if (confirm(`Delete "${p.name}"?`)) del.mutate(p.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
