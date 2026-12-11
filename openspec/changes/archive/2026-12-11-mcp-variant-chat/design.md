## Context

See proposal.md for why the tool exists. `variant chat phase` stays a CLI-only command. The MCP server builds one strict-object tool per entry of `commands[]`, named `variant_<name>`, and the CLI builds a subcommand from the same array. The chat command is not in that array: its CLI form is `variant chat phase`, and its chat id is `--chat-id`, else `CURSOR_CONVERSATION_ID` in that process, else the variant's last chat.

The extension registers one stdio server per window. The registered environment override is `ELECTRON_RUN_AS_NODE=1` and nothing else. A `tools/call` on that server carries the arguments the model supplied. Cursor does not add the chat id to those arguments or to `_meta` (that object is a progress token). An in-process MCP provider can see a conversation id; this server is not on that path. The agent shell does export `CURSOR_CONVERSATION_ID`. `variant-mcp` cannot import `variant-cli`: the CLI package depends on the MCP package.

## Goals / Non-Goals

**Goals:**

- One tool, `variant_chat_phase`, whose schema text tells the caller to pass `printenv CURSOR_CONVERSATION_ID`.
- The same phase record and `setChatEmoji` request as the CLI once a chat id is present.
- A missing id fails closed.

**Non-Goals:**

- Reading the chat id from `_meta` or from the server environment, even if a later client starts sending one.
- Switching the `vw-spec-*` skills off `variant chat phase`.
- A `variant chatPhase` CLI command.

## Decisions

### The caller passes `chatId`, and both descriptions say how

The tool description and the `chatId` property description both say that the tool call does not include the chat id and that the value is the unchanged output of `printenv CURSOR_CONVERSATION_ID` from this chat's shell. The property description also forbids inventing an id or reusing one from another chat. The exact sentences are in the `variant-mcp/chat-phase` spec.

Models pick a tool from its description and fill arguments from the property description. Either text alone is easy to miss. The shell command is named because that is the only place Cursor puts the id for this server.

Alternative: an optional `chatId` that falls back like the CLI. Rejected. The server process is shared, so its environment is not the calling chat, and the variant's last chat can be a different chat. A fallback would stamp the wrong title.

Alternative: read a conversation id from `_meta` when the argument is absent. Rejected. Today's stdio call does not send one, so the caller would still have to pass it, and a hidden source would make the recorded id hard to predict.

### Register the tool beside the generated tools

`server.ts` registers `variant_chat_phase` next to the `commands[]` loop, with its own strict object. It is not a `CommandDefinition`.

Alternative: add `chatPhase` to `commands[]` with a tool-name override and skip it in the CLI. That still touches completions, help, and every consumer of the array to avoid a second command `variant chatPhase` and a camelCase tool name. A single registration keeps the snake_case name the caller asked for and leaves the CLI command alone.

Property order is `slug`, `phase`, `chatId`, `title`, so the MCP parameter table keeps `slug` first, which the docs table rule already requires. `phase` and `chatId` are required. Empty or whitespace `chatId` fails schema validation before any write. `phase` is the eight-value enum.

### Share the editor request through `variant-ipc`

Move the existing `setChatEmoji` client (five-second timeout, debug log of the exchange, no retry) into `variant-ipc`. The CLI and the MCP server both pass it as the chat-phase emoji hook. `variant-ipc` already depends on `variant-log` and owns the socket client.

Alternative: copy the helper into `variant-mcp`. Rejected. The timeout and the log lines would drift from the CLI.

On success the tool returns the JSON result the library already returns. No editor still succeeds, with the emoji outcome in that JSON. The handler does not read `CURSOR_CONVERSATION_ID`.

## Risks / Trade-offs

- [Caller invents a well-formed id] → The description forbids it. The server cannot check the id against the live chat, because the call does not carry one. A wrong id puts the emoji on the wrong chat. Residual risk.
- [Caller omits `chatId`] → Required field. The call fails and writes nothing, so the model can retry with `printenv`.
- [Skills keep using the CLI] → Two ways to report a phase. Accepted: the shell path already has the id, and forcing every skill through MCP would add a `printenv` step the CLI does not need.

## Migration Plan

No stored-data migration. Ship the tool with the server. Rollback is removing the registration. Phases already recorded stay. `variant chat phase` is unchanged, so the skills keep working through the rollback.
