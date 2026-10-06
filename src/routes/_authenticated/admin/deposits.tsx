import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listDeposits,
  approveDeposit,
  rejectDeposit,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/deposits")({
  head: () => ({ meta: [
    { title: "Deposits | Gift Card Bot" },
    { name: "description", content: "Manage deposits for your Telegram gift-card bot." },
    { property: "og:title", content: "Deposits | Gift Card Bot" },
    { property: "og:description", content: "Manage deposits for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DepositsPage,
});

function DepositsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listDeposits);
  const approveFn = useServerFn(approveDeposit);
  const rejectFn = useServerFn(rejectDeposit);
  const { data: deposits = [] } = useQuery({
    queryKey: ["deposits"],
    queryFn: () => listFn(),
  });

  const approve = useMutation({
    mutationFn: (input: any) => approveFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      qc.invalidateQueries({ queryKey: ["bot-users"] });
      toast.success("Approved & credited");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });
  const reject = useMutation({
    mutationFn: (input: any) => rejectFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Rejected");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Deposits</h1>
      <div className="mt-6 space-y-3">
        {deposits.length === 0 && (
          <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No deposits yet.
          </div>
        )}
        {deposits.map((d: any) => (
          <DepositCard
            key={d.id}
            deposit={d}
            onApprove={(amount_usd, amount_btc) =>
              approve.mutate({ deposit_id: d.id, amount_usd, amount_btc })
            }
            onReject={(note) => reject.mutate({ deposit_id: d.id, note })}
          />
        ))}
      </div>
    </div>
  );
}

function DepositCard({
  deposit,
  onApprove,
  onReject,
}: {
  deposit: any;
  onApprove: (usd: number, btc?: number) => void;
  onReject: (note?: string) => void;
}) {
  const user = deposit.bot_users;
  const [usd, setUsd] = useState("");
  const [btc, setBtc] = useState("");
  const [note, setNote] = useState("");
  const badge =
    deposit.status === "approved"
      ? "bg-green-500/10 text-green-600 dark:text-green-400"
      : deposit.status === "rejected"
        ? "bg-red-500/10 text-red-600 dark:text-red-400"
        : "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400";
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm">
            <span className="mr-2 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-xs font-semibold uppercase text-primary">
              {deposit.coin ?? "BTC"}
            </span>
            User: {user?.username ? "@" + user.username : user?.first_name} ·{" "}
            <span className="font-mono">{user?.telegram_id}</span>
          </div>
          <div className="mt-1 break-all font-mono text-xs text-muted-foreground">
            tx: {deposit.tx_hash}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {new Date(deposit.created_at).toLocaleString()}
          </div>
        </div>
        <span
          className={
            "inline-block rounded-full px-2 py-0.5 text-xs font-medium " + badge
          }
        >
          {deposit.status}
        </span>
      </div>
      {deposit.status === "pending" && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <div>
            <Label>USD to credit</Label>
            <Input
              type="number"
              step="0.01"
              value={usd}
              onChange={(e) => setUsd(e.target.value)}
              placeholder="e.g. 50.00"
            />
          </div>
          <div>
            <Label>BTC amount (optional)</Label>
            <Input
              type="number"
              step="0.00000001"
              value={btc}
              onChange={(e) => setBtc(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              disabled={!usd || Number(usd) <= 0}
              onClick={() =>
                onApprove(Number(usd), btc ? Number(btc) : undefined)
              }
            >
              Approve
            </Button>
          </div>
          <div className="flex items-end">
            <Button
              variant="destructive"
              onClick={() => {
                const n = prompt("Rejection note (optional):", "") ?? undefined;
                onReject(n || undefined);
              }}
            >
              Reject
            </Button>
          </div>
        </div>
      )}
      {deposit.status === "approved" && (
        <div className="mt-2 text-sm">
          Credited <b>${Number(deposit.amount_usd).toFixed(2)}</b>
          {deposit.amount_btc ? ` (${deposit.amount_btc} BTC)` : ""}
        </div>
      )}
      {deposit.status === "rejected" && deposit.note && (
        <div className="mt-2 text-sm text-muted-foreground">
          Note: {deposit.note}
        </div>
      )}
    </div>
  );
}
