import {
  createFileRoute,
  Outlet,
  redirect,
  Link,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { bootstrapOrCheckAdmin } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw redirect({ to: "/auth" });
    }
    return { userId: data.user.id, userEmail: data.user.email };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { userEmail } = Route.useRouteContext();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    bootstrapOrCheckAdmin()
      .then((res) => {
        setIsAdmin(res.isAdmin);
        if (res.bootstrapped) toast.success("You are now the admin.");
        setReady(true);
      })
      .catch((err) => {
        console.error(err);
        toast.error("Could not verify admin access");
        setReady(true);
      });
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border bg-card p-6 text-center">
          <h2 className="text-lg font-semibold">No admin access</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your account ({userEmail}) does not have admin privileges.
          </p>
          <Button className="mt-4" onClick={signOut} variant="outline">
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  const nav = [
    { to: "/admin", label: "Overview" },
    { to: "/admin/categories", label: "Categories" },
    { to: "/admin/products", label: "Products" },
    { to: "/admin/stock", label: "Stock" },
    { to: "/admin/bins", label: "Available BINs" },
    { to: "/admin/users", label: "Users" },
    { to: "/admin/prospects", label: "Prospects" },
    { to: "/admin/orders", label: "Orders" },
    { to: "/admin/deposits", label: "Deposits" },
    { to: "/admin/contacts", label: "Messages" },
    { to: "/admin/payments", label: "Payment methods" },
    { to: "/admin/settings", label: "Settings" },
  ] as const;

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="w-56 shrink-0 border-r bg-sidebar text-sidebar-foreground">
        <div className="border-b px-4 py-4">
          <div className="text-sm font-semibold">Gift Card Admin</div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {userEmail}
          </div>
        </div>
        <nav className="p-2">
          {nav.map((n) => {
            const active =
              n.to === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={
                  "block rounded-md px-3 py-2 text-sm " +
                  (active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")
                }
              >
                {n.label}
              </Link>
            );
          })}
          <button
            onClick={signOut}
            className="mt-4 block w-full rounded-md px-3 py-2 text-left text-sm text-muted-foreground hover:bg-sidebar-accent"
          >
            Sign out
          </button>
        </nav>
      </aside>
      <main className="flex-1 overflow-x-auto">
        <div className="mx-auto max-w-6xl px-6 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
