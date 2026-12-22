## ADDED Requirements

### Requirement: CLI chat table shows the quiet mark

The phase table under `variant chat` on the CLI page SHALL keep the eight phases and their emoji. The `wrapup-done` row SHALL sit on the right-hand done side of that table. The emoji cell of `wrapup-done` SHALL show 🎁 and SHALL append ✔️, so the done column names both the present of the wrap-up chat and the quiet mark of the other listed chats.

#### Scenario: wrapup-done cell names both marks

- **WHEN** the phase table under `variant chat` of the built CLI page is read
- **THEN** the `wrapup-done` row is on the right-hand side of the table
- **AND** its emoji cell contains 🎁 and ✔️
