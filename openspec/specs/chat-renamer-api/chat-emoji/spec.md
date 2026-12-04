# chat-renamer-api/chat-emoji Specification

## Purpose

How an emoji is put in front of a Cursor chat title and applied to a chat, independent of the editor, so every host of the renamer marks chats the same way.


## Requirements

### Requirement: A title gets one leading emoji

Putting an emoji on a title SHALL give the emoji, one space and the title without its own leading emoji. A leading emoji is the first grapheme of the title when it is pictographic (including a variation selector, a skin tone, a zero-width-joined sequence or a flag), together with the spaces after it. A title without a leading emoji SHALL keep all its text. A title that already starts with that emoji and one space SHALL be returned unchanged. The emoji argument SHALL be exactly one emoji grapheme; anything else, and a title that is empty without its leading emoji, SHALL be refused with a message naming the problem.

#### Scenario: Prepend

- **WHEN** the emoji 🧪 is put on `demo`
- **THEN** the title is `🧪 demo`

#### Scenario: Replace

- **WHEN** the emoji 🔨 is put on `▶️ demo`
- **THEN** the title is `🔨 demo`

#### Scenario: Replace without a space

- **WHEN** the emoji 🔨 is put on `▶️demo`
- **THEN** the title is `🔨 demo`

#### Scenario: Same emoji

- **WHEN** the emoji 🔨 is put on `🔨 demo`
- **THEN** the title is `🔨 demo` and no rename is needed

#### Scenario: Sequence emoji replaced as a whole

- **WHEN** the emoji 🔨 is put on `👩‍💻 demo`
- **THEN** the title is `🔨 demo`

#### Scenario: Not one emoji

- **WHEN** the emoji argument is `ab` or an empty string
- **THEN** it is refused and no title is produced

### Requirement: Setting the emoji of a chat

`setChatEmoji` with a chat id and an emoji SHALL read the title of that chat from Cursor's session catalog, put the emoji on it, and write the result as the chat's title only when it differs. It SHALL resolve with the resulting title. It SHALL fail with a message when the id is empty, the catalog is not available in the build, the chat is not in the catalog, or the chat has no title yet.

#### Scenario: Title written

- **WHEN** the catalog lists chat `c1` titled `demo` and 🧪 is set
- **THEN** the chat is renamed `🧪 demo` and the call resolves `🧪 demo`

#### Scenario: Unchanged title is not written

- **WHEN** chat `c1` is titled `🧪 demo` and 🧪 is set
- **THEN** no rename is made and the call resolves `🧪 demo`

#### Scenario: Chat not listed

- **WHEN** the catalog does not list chat `c9`
- **THEN** the call fails naming `c9`

#### Scenario: No title yet

- **WHEN** chat `c1` is listed without a title
- **THEN** the call fails saying the chat has no title

### Requirement: A leading emoji does not change a title's base

Comparing the bases of two titles and numbering a title among its peers SHALL ignore a leading emoji of either, so a chat marked with an emoji still counts as the same chat as the unmarked title.

#### Scenario: Same base with an emoji

- **WHEN** the titles `🔨 demo` and `demo2` are compared
- **THEN** they share a base

#### Scenario: Numbering among marked peers

- **WHEN** `demo` is numbered against the peer titles `🔨 demo`
- **THEN** the result is `demo2`
