import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listContactMessages } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/contacts")({
  component: ContactsPage,
});

function ContactsPage() {
  const listFn = useServerFn(listContactMessages);
  const { data: msgs = [] } = useQuery({
    queryKey: ["contact-messages"],
    queryFn: () => listFn(),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Messages</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Messages sent through the "Contact Admin" menu in Telegram.
      </p>
      <div className="mt-6 space-y-3">
        {msgs.length === 0 && (
          <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No messages yet.
          </div>
        )}
        {msgs.map((m: any) => (
          <div key={m.id} className="rounded-lg border bg-card p-4">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {m.bot_users?.username
                  ? "@" + m.bot_users.username
                  : m.bot_users?.first_name}{" "}
                · <span className="font-mono">{m.bot_users?.telegram_id}</span>
              </span>
              <span>{new Date(m.created_at).toLocaleString()}</span>
            </div>
            <div className="mt-2 whitespace-pre-wrap text-sm">{m.message}</div>
            {m.forwarded && (
              <div className="mt-2 text-xs text-green-600">Forwarded to admin chat</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
