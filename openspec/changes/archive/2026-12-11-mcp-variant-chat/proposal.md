## Why

`variant chat phase` finds the Cursor chat from the shell variable `CURSOR_CONVERSATION_ID`. An MCP `tools/call` does not carry that id: the arguments are only what the caller sends, and the server process is shared across chats and is not that shell. A caller that reports a phase through MCP has to pass the chat id, and the tool text has to say where the id comes from, or the caller omits it or invents one.

## What Changes

- Add the MCP tool `variant_chat_phase`. It records a spec phase for one Cursor chat and asks the editor to put that phase emoji on the chat title, the same way `variant chat phase` does once a chat id is known.
- `chatId` is required. The tool does not read `CURSOR_CONVERSATION_ID` and does not fall back to the variant's last chat. A missing or empty `chatId` fails and records nothing.
- The tool description and the `chatId` parameter description both say that the tool call does not include the chat id, and that the caller passes the unchanged output of `printenv CURSOR_CONVERSATION_ID` from this chat's shell. The parameter description also says not to invent an id and not to reuse an id from another chat.
- `phase` is required and is one of the eight spec phases. `slug` and `title` are optional.
- Document the tool on the MCP page, in the README tool list, and in the changelog. The chat-id instruction is that page and the tool description.
- The four spec skills report with `variant -s $slug chat phase <phase>` and `variant -s $slug chat phase <phase>-done`, each followed by `fire-n-forget, no chat output`.
- `variant chat phase` stays as it is, including its environment-variable and last-chat fallbacks.

Non-goals:

- Do not put the chat-id instruction in the `vw-spec-*` skills.
- Do not add a second CLI command, and do not expose `backfill` on the tool.

## Capabilities

### New Capabilities

- `variant-mcp/chat-phase`: the `variant_chat_phase` tool, the required caller-supplied chat id, and the description text that tells the caller how to obtain it.

### Modified Capabilities

- `docs/site`: the MCP server page gains a Chat section whose only tool is `variant_chat_phase`, linked to `variant chat` on the CLI page. The chat-id instruction is in that section.
- `meta/spec-skills`: the phase lines are `variant -s $slug chat phase <phase>` followed by `fire-n-forget, no chat output`.

## Impact

- `packages/variant-mcp` registers the tool and tests the schema text, the missing-id failure, and a successful record that asks the editor socket for the emoji.
- The socket helper that asks the editor for `setChatEmoji` is shared with the CLI, so the MCP server does not depend on the CLI package.
- `docs/vscode/mcp.md`, `README.md`, `CHANGELOG.md`, and the docs-site test that lists MCP headings.
