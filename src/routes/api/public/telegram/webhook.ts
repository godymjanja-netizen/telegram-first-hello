import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = process.env.TELEGRAM_BOT_TOKEN;
        if (!token) {
          return new Response("Bot token not configured", { status: 500 });
        }

        let update: any;
        try {
          update = await request.json();
        } catch {
          return Response.json({ ok: true, ignored: "invalid json" });
        }

        const message = update?.message ?? update?.edited_message;
        const chatId = message?.chat?.id;
        const text: string = message?.text ?? "";

        if (!chatId) {
          return Response.json({ ok: true, ignored: true });
        }

        // Respond immediately to /start
        if (text.trim().startsWith("/start")) {
          const res = await fetch(
            `https://api.telegram.org/bot${token}/sendMessage`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                text: "Bot is online.",
              }),
            },
          );
          if (!res.ok) {
            const errText = await res.text();
            console.error("Telegram sendMessage failed:", res.status, errText);
            return Response.json(
              { ok: false, error: errText },
              { status: 500 },
            );
          }
        }

        return Response.json({ ok: true });
      },
    },
  },
});
