import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listBotUsers, adjustUserBalance, setUserBlocked } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/users")({
  head: () => ({ meta: [
    { title: "Users | Gift Card Bot" },
    { name: "description", content: "Manage users for your Telegram gift-card bot." },
    { property: "og:title", content: "Users | Gift Card Bot" },
    { property: "og:description", content: "Manage users for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: UsersPage,
});

function UsersPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listBotUsers);
  const adjFn = useServerFn(adjustUserBalance);
  const blockFn = useServerFn(setUserBlocked);
  const { data: users = [] } = useQuery({
    queryKey: ["bot-users"],
    queryFn: () => listFn(),
  });

  const adjust = useMutation({
    mutationFn: (input: any) => adjFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bot-users"] });
      toast.success("Balance updated");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const block = useMutation({
    mutationFn: (input: any) => blockFn({ data: input }),
    onSuccess: (_r, v: any) => {
      qc.invalidateQueries({ queryKey: ["bot-users"] });
      toast.success(v.blocked ? "User blocked" : "User unblocked");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Users</h1>
      <div className="mt-6 overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-2 font-medium">Telegram</th>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Balance</th>
              <th className="px-4 py-2 font-medium">Adjust ($)</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                  No bot users yet.
                </td>
              </tr>
            )}
            {users.map((u: any) => (
              <UserRow
                key={u.id}
                user={u}
                onAdjust={(delta) =>
                  adjust.mutate({ user_id: u.id, delta_usd: delta })
                }
                onToggleBlock={() =>
                  block.mutate({ user_id: u.id, blocked: !u.blocked })
                }
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UserRow({
  user,
  onAdjust,
  onToggleBlock,
}: {
  user: any;
  onAdjust: (delta: number) => void;
  onToggleBlock: () => void;
}) {
  const [delta, setDelta] = useState("");
  return (
    <tr className="border-t">
      <td className="px-4 py-2">
        <div className="font-mono text-xs">{user.telegram_id}</div>
        {user.username && (
          <div className="text-xs text-muted-foreground">@{user.username}</div>
        )}
      </td>
      <td className="px-4 py-2">{user.first_name ?? "—"}</td>
      <td className="px-4 py-2 font-medium">
        ${Number(user.balance_usd).toFixed(2)}
      </td>
      <td className="px-4 py-2">
        <Input
          type="number"
          step="0.01"
          className="w-28"
          placeholder="+10 or -5"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
        />
      </td>
      <td className="px-4 py-2">
        {user.blocked ? (
          <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
            Blocked
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Active</span>
        )}
      </td>
      <td className="px-4 py-2 text-right space-x-2 whitespace-nowrap">
        <Button
          size="sm"
          disabled={!delta}
          onClick={() => {
            const n = Number(delta);
            if (!Number.isFinite(n) || n === 0) return;
            onAdjust(n);
            setDelta("");
          }}
        >
          Apply
        </Button>
        <Button
          size="sm"
          variant={user.blocked ? "outline" : "destructive"}
          onClick={onToggleBlock}
        >
          {user.blocked ? "Unblock" : "Block"}
        </Button>
      </td>
    </tr>
  );
}
