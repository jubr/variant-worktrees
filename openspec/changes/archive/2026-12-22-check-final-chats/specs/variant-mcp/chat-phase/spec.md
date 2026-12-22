## ADDED Requirements

### Requirement: wrapup-done quiets the other listed chats

A successful `variant_chat_phase` call with `phase` `wrapup-done` SHALL quiet every other chat listed for that variant, under the same conditions as `variant chat phase wrapup-done` (`variant-cli/chat-phase`, `variant-api/chat-phase`). The reporting chat SHALL still receive the emoji of `wrapup-done`. The call SHALL still succeed when no editor answers. The successful result SHALL be JSON text and SHALL NOT be a tool error.

#### Scenario: Tool quiets the earlier chat

- **WHEN** `runtime.chats.cursor` lists `c2` then `c1` and a client calls `variant_chat_phase` with `phase` `wrapup-done` and `chatId` `c2`, and an editor is listening
- **THEN** the editor socket received `setChatEmoji` for chat `c2` with 🎁
- **AND** the editor socket received `setChatEmoji` for chat `c1` with ✔️
- **AND** the tool result is JSON and is not an error

#### Scenario: No editor

- **WHEN** a client calls `variant_chat_phase` with `phase` `wrapup-done` and `chatId` `c2`, another chat is listed, and no editor is listening
- **THEN** the phase and the chats are recorded
- **AND** the tool result is JSON and is not an error
