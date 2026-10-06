import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  listCategories,
  upsertCategory,
  deleteCategory,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/categories")({
  head: () => ({ meta: [
    { title: "Categories | Gift Card Bot" },
    { name: "description", content: "Manage categories for your Telegram gift-card bot." },
    { property: "og:title", content: "Categories | Gift Card Bot" },
    { property: "og:description", content: "Manage categories for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listCategories);
  const upsertFn = useServerFn(upsertCategory);
  const deleteFn = useServerFn(deleteCategory);

  const { data: cats = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => listFn(),
  });

  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState(0);

  const upsert = useMutation({
    mutationFn: (input: any) => upsertFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      setName("");
      setSortOrder(0);
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Categories</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Groups of gift cards shown to buyers in Telegram.
      </p>

      <div className="mt-6 rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">Add category</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px_auto]">
          <div>
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amazon"
            />
          </div>
          <div>
            <Label>Sort order</Label>
            <Input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
            />
          </div>
          <div className="flex items-end">
            <Button
              disabled={!name.trim() || upsert.isPending}
              onClick={() =>
                upsert.mutate({ name: name.trim(), sort_order: sortOrder, active: true })
              }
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
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Sort</th>
              <th className="px-4 py-2 font-medium">Active</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {cats.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  No categories yet.
                </td>
              </tr>
            )}
            {cats.map((c: any) => (
              <CategoryRow
                key={c.id}
                category={c}
                onSave={(input) => upsert.mutate({ id: c.id, ...input })}
                onDelete={() => {
                  if (confirm(`Delete category "${c.name}"?`)) del.mutate(c.id);
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CategoryRow({
  category,
  onSave,
  onDelete,
}: {
  category: any;
  onSave: (input: { name: string; sort_order: number; active: boolean }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [sortOrder, setSortOrder] = useState(category.sort_order);
  const [active, setActive] = useState(category.active);
  const dirty =
    name !== category.name ||
    sortOrder !== category.sort_order ||
    active !== category.active;

  return (
    <tr className="border-t">
      <td className="px-4 py-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </td>
      <td className="px-4 py-2 w-24">
        <Input
          type="number"
          value={sortOrder}
          onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
        />
      </td>
      <td className="px-4 py-2">
        <Switch checked={active} onCheckedChange={setActive} />
      </td>
      <td className="px-4 py-2 text-right">
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            disabled={!dirty}
            onClick={() => onSave({ name, sort_order: sortOrder, active })}
          >
            Save
          </Button>
          <Button size="sm" variant="destructive" onClick={onDelete}>
            Delete
          </Button>
        </div>
      </td>
    </tr>
  );
}
