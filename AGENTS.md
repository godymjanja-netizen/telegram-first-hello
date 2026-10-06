<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep BIN imports silent; a separate admin-authorized notification handler verifies imported BIN IDs and sends channel and subscriber deliveries independently.
- Register a Telegram channel from membership updates only when the configured owner initiated the change; preserve manual channel settings as a fallback.
- Share BIN parsing between browser and server and bound metadata lookups with timeouts so preview and import interpret pasted inputs identically.
