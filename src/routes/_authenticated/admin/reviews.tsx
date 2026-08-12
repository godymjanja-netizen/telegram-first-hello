import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  listReviews,
  setReviewApproved,
  deleteReview,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/reviews")({
  component: ReviewsPage,
});

function ReviewsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listReviews);
  const approveFn = useServerFn(setReviewApproved);
  const delFn = useServerFn(deleteReview);

  const { data } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () => listFn(),
  });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["admin-reviews"] });

  const approve = useMutation({
    mutationFn: (v: { id: string; approved: boolean }) => approveFn({ data: v }),
    onSuccess: () => {
      invalidate();
      toast.success("Updated");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const rows = (data ?? []) as any[];
  const avg = rows.length
    ? rows.reduce((a, r) => a + Number(r.rating || 0), 0) / rows.length
    : 0;

  return (
    <div>
      <h1 className="text-2xl font-semibold">Reviews</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        New reviews stay hidden until you approve them. Pending ones are listed
        first — only approved reviews show in the bot.
      </p>
      {rows.length > 0 && (
        <p className="mt-2 text-sm">
          Pending: <strong>{rows.filter((r) => !r.approved).length}</strong> ·
          Average rating (approved):{" "}
          <strong>
            {(() => {
              const ap = rows.filter((r) => r.approved);
              return ap.length
                ? (
                    ap.reduce((a, r) => a + Number(r.rating || 0), 0) /
                    ap.length
                  ).toFixed(1)
                : "—";
            })()}{" "}
            / 5
          </strong>
        </p>
      )}

      <div className="mt-6 space-y-3">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        )}
        {rows.map((r) => (
          <div key={r.id} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="mr-2">
                  {"⭐".repeat(Math.max(1, Math.min(5, r.rating)))}
                </span>
                <span className="font-medium">
                  {r.bot_users?.username
                    ? `@${r.bot_users.username}`
                    : (r.bot_users?.first_name ?? "Customer")}
                </span>
                <span className="ml-2 text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </span>
                {!r.approved && (
                  <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs">
                    hidden
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    approve.mutate({ id: r.id, approved: !r.approved })
                  }
                >
                  {r.approved ? "Hide" : "Show"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => remove.mutate(r.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{r.comment}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
