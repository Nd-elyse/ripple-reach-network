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

- Keep password recovery on public routes, outside the authenticated shell, so email recovery links can establish a session before password updates.
- Use `src/lib/page-meta.ts` for leaf metadata; each content route supplies a unique title and description so sharing previews identify the actual page.
- Keep optional conversation selection optional in the Messages search schema so navigation can open the inbox without a conversation ID.
