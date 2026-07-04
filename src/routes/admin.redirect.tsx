import { createFileRoute, redirect } from "@tanstack/react-router";

// Redirect /admin -> /_authenticated/admin (which handles the actual auth gate)
export const Route = createFileRoute("/admin")({
  beforeLoad: () => {
    throw redirect({ to: "/admin" as any, replace: true });
  },
});
