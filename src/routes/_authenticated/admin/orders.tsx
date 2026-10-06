import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listOrders, fulfillOrder, cancelOrder } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/orders")({
  head: () => ({ meta: [
    { title: "Orders | Gift Card Bot" },
    { name: "description", content: "Manage orders for your Telegram gift-card bot." },
    { property: "og:title", content: "Orders | Gift Card Bot" },
    { property: "og:description", content: "Manage orders for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: OrdersPage,
});

function OrdersPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listOrders);
  const fulfillFn = useServerFn(fulfillOrder);
  const cancelFn = useServerFn(cancelOrder);
  const { data: orders = [] } = useQuery({
    queryKey: ["orders"],
    queryFn: () => listFn(),
  });

  const fulfill = useMutation({
    mutationFn: (input: any) => fulfillFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Delivered");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const cancel = useMutation({
    mutationFn: (order_id: string) => cancelFn({ data: { order_id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Cancelled & refunded");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Orders</h1>
      <div className="mt-6 space-y-3">
        {orders.length === 0 && (
          <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No orders yet.
          </div>
        )}
        {orders.map((o: any) => (
          <OrderCard
            key={o.id}
            order={o}
            onFulfill={(code) => fulfill.mutate({ order_id: o.id, code })}
            onCancel={() => {
              if (confirm("Cancel and refund this order?")) cancel.mutate(o.id);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function OrderCard({
  order,
  onFulfill,
  onCancel,
}: {
  order: any;
  onFulfill: (code: string) => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const user = order.bot_users;
  const badge =
    order.status === "fulfilled"
      ? "bg-green-500/10 text-green-600 dark:text-green-400"
      : order.status === "cancelled"
        ? "bg-red-500/10 text-red-600 dark:text-red-400"
        : "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400";

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-medium">{order.products?.name ?? "Product"}</div>
          <div className="text-xs text-muted-foreground">
            #{order.id.slice(0, 8)} ·{" "}
            {new Date(order.created_at).toLocaleString()}
          </div>
          <div className="mt-1 text-sm">
            User: {user?.username ? "@" + user.username : user?.first_name} ·{" "}
            <span className="font-mono">{user?.telegram_id}</span>
          </div>
        </div>
        <div className="text-right">
          <div className="font-semibold">
            ${Number(order.price_usd).toFixed(2)}
          </div>
          <span
            className={
              "mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium " +
              badge
            }
          >
            {order.status}
          </span>
        </div>
      </div>

      {order.status === "pending" && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[240px]">
            <Input
              placeholder="Gift card code to send buyer"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <Button
            disabled={!code.trim()}
            onClick={() => {
              onFulfill(code.trim());
              setCode("");
            }}
          >
            Deliver
          </Button>
          <Button variant="destructive" onClick={onCancel}>
            Cancel & refund
          </Button>
        </div>
      )}
      {order.status === "fulfilled" && order.delivered_code && (
        <div className="mt-3 rounded-md bg-muted p-2 font-mono text-xs">
          {order.delivered_code}
        </div>
      )}
    </div>
  );
}
