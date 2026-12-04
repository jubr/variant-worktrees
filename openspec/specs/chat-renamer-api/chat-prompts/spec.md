# chat-renamer-api/chat-prompts Specification

## Purpose

Reads what the user said in a Cursor chat, so a host can learn which skills or commands the chat used, without the extension API, which does not expose it.


## Requirements

### Requirement: Reading the user prompts of a chat

`readUserPrompts` SHALL return the texts of the user messages of a chat, oldest first, given the chat id. It SHALL read Cursor's store (`cursorDiskKV` in `state.vscdb`, the rows `bubbleId:<chat>:<bubble>` whose `type` is the user's, ordered by `createdAt`) read-only, and SHALL keep to the key range of that chat. A chat id that is not a plain id (letters, digits, `_`, `-`) SHALL give an empty list. When the store is missing, cannot be queried or holds no message of the chat, it SHALL fall back to the agent transcripts: the file `<chat>.jsonl` below the `agent-transcripts` folder of any project folder of `~/.cursor/projects`, whose lines `{"role":"user","message":{"content":[{"type":"text","text":…}]}}` give the user messages, each as the trimmed content of its `<user_query>` element, or the whole text when it has none; the file lies in a folder named after the chat or directly in `agent-transcripts`. It SHALL resolve to an empty list when neither source has the chat, and SHALL NOT throw for an unreadable source. The result SHALL name the source that answered.

#### Scenario: From the store

- **WHEN** the store holds two user bubbles and one assistant bubble of chat `c1`
- **THEN** the result lists the two user texts in order and names the store as its source

#### Scenario: From the transcripts

- **WHEN** the store has no row of chat `c2` and a transcript `c2.jsonl` has a user line and an assistant line
- **THEN** the result lists the text of the user line and names the transcripts as its source

#### Scenario: Neither

- **WHEN** neither source knows chat `c3`, or the store cannot be queried and no transcript exists
- **THEN** the result is an empty list and nothing is thrown
