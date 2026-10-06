import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { listContactMessages, replyToContact } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/contacts")({
  head: () => ({ meta: [
    { title: "Support Messages | Gift Card Bot" },
    { name: "description", content: "Manage support messages for your Telegram gift-card bot." },
    { property: "og:title", content: "Support Messages | Gift Card Bot" },
    { property: "og:description", content: "Manage support messages for your Telegram gift-card bot." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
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
        Messages sent through the "Contact Admin" menu in Telegram. Reply below and
        the bot will DM the user.
      </p>
      <div className="mt-6 space-y-3">
        {msgs.length === 0 && (
          <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
            No messages yet.
          </div>
        )}
        {msgs.map((m: any) => (
          <MessageCard key={m.id} m={m} />
        ))}
      </div>
    </div>
  );
}

function MessageCard({ m }: { m: any }) {
  const qc = useQueryClient();
  const replyFn = useServerFn(replyToContact);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);

  const mut = useMutation({
    mutationFn: (t: string) => replyFn({ data: { id: m.id, text: t } }),
    onSuccess: () => {
      toast.success("Reply sent to the user in Telegram");
      setText("");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["contact-messages"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to send reply"),
  });

  return (
    <div className="rounded-lg border bg-card p-4">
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

      {m.admin_reply && (
        <div className="mt-3 rounded-md border-l-2 border-primary bg-muted/50 p-3">
          <div className="text-xs text-muted-foreground">
            Your reply · {m.replied_at ? new Date(m.replied_at).toLocaleString() : ""}
          </div>
          <div className="mt-1 whitespace-pre-wrap text-sm">{m.admin_reply}</div>
        </div>
      )}

      {open ? (
        <div className="mt-3 space-y-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="Type your reply to this user…"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!text.trim() || mut.isPending}
              onClick={() => mut.mutate(text.trim())}
            >
              {mut.isPending ? "Sending…" : "Send reply"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => setOpen(true)}
        >
          {m.admin_reply ? "Reply again" : "Reply"}
        </Button>
      )}
    </div>
  );
}
