import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listProspects } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/prospects")({
  head: () => ({ meta: [
    { title: "Prospects | Gift Card Bot" },
    { name: "description", content: "Customers who almost bought but didn't complete a purchase." },
    { property: "og:title", content: "Prospects | Gift Card Bot" },
    { property: "og:description", content: "Customers who almost bought but didn't complete a purchase." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ProspectsPage,
});

const EVENT_LABEL: Record<string, string> = {
  view: "👀 Viewed a product",
  add_cart: "🛒 Added to cart",
  bin_search: "🔍 Searched a BIN",
  buy_failed: "❌ Tried to buy (no balance)",
};

function ProspectsPage() {
  const fn = useServerFn(listProspects);
  const { data: prospects = [] } = useQuery({
    queryKey: ["prospects"],
    queryFn: () => fn(),
    refetchInterval: 30000,
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Prospects</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        People who showed buying intent but haven't placed an order yet. Hottest
        leads first.
      </p>
      <div className="mt-6 space-y-3">
        {prospects.length === 0 && (
          <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No prospects yet. They'll appear here as customers browse, search
            BINs, and add to cart.
          </div>
        )}
        {prospects.map((p: any) => (
          <div key={p.user_id} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium">
                  {p.user?.username
                    ? "@" + p.user.username
                    : (p.user?.first_name ?? "Unknown")}
                  {p.user?.blocked && (
                    <span className="ml-2 rounded bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                      Blocked
                    </span>
                  )}
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {p.user?.telegram_id}
                </div>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                {new Date(p.last_at).toLocaleString()}
              </div>
            </div>
            <div className="mt-2 text-sm">
              {EVENT_LABEL[p.last_event] ?? p.last_event}
              {p.last_detail && (
                <span className="text-muted-foreground"> — {p.last_detail}</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {p.counts.buy_failed > 0 && (
                <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-red-600 dark:text-red-400">
                  {p.counts.buy_failed}× failed checkout
                </span>
              )}
              {p.counts.add_cart > 0 && (
                <span className="rounded-full bg-yellow-500/10 px-2 py-0.5 text-yellow-700 dark:text-yellow-400">
                  {p.counts.add_cart}× added to cart
                </span>
              )}
              {p.counts.bin_search > 0 && (
                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-blue-600 dark:text-blue-400">
                  {p.counts.bin_search}× BIN search
                </span>
              )}
              {p.counts.view > 0 && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                  {p.counts.view}× product view
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
