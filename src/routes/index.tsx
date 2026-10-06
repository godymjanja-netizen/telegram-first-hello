import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gift Card Bot" },
      {
        name: "description",
        content:
          "Buy gift cards via Telegram, funded with Bitcoin. Instant delivery, private.",
      },
      { property: "og:title", content: "Gift Card Bot" },
      {
        property: "og:description",
        content: "Buy gift cards via Telegram, funded with Bitcoin.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
        <div className="rounded-full border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          Powered by Telegram + Bitcoin
        </div>
        <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-6xl">
          Gift cards, delivered by bot.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">
          Browse, top up with BTC, and receive your codes instantly in
          Telegram. Everything else lives quietly in the background.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href="https://t.me/"
            className="inline-flex items-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Open the bot
          </a>
          <Link
            to="/admin"
            className="inline-flex items-center rounded-md border px-5 py-2.5 text-sm font-medium hover:bg-accent"
          >
            Admin dashboard →
          </Link>
        </div>
      </main>
    </div>
  );
}
