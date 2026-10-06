import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getAdminOverview } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [
    { title: "Overview | Gift Card Bot" },
    { name: "description", content: "Manage overview for your Telegram gift-card bot." },
    { property: "og:title", content: "Overview | Gift Card Bot" },
    { property: "og:description", content: "Manage overview for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: OverviewPage,
});

function OverviewPage() {
  const fn = useServerFn(getAdminOverview);
  const { data } = useQuery({ queryKey: ["admin-overview"], queryFn: () => fn() });

  const cards = [
    { label: "Bot users", value: data?.users ?? 0 },
    { label: "Total orders", value: data?.orders ?? 0, hint: `${data?.pendingOrders ?? 0} pending` },
    { label: "Deposits", value: data?.deposits ?? 0, hint: `${data?.pendingDeposits ?? 0} pending` },
    { label: "Messages", value: data?.contacts ?? 0 },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Overview</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Live status of your gift-card store.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-lg border bg-card p-4">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              {c.label}
            </div>
            <div className="mt-2 text-3xl font-semibold">{c.value}</div>
            {c.hint && (
              <div className="mt-1 text-xs text-muted-foreground">{c.hint}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
