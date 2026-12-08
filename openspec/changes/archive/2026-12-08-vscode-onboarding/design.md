## Context

See proposal.md for why. The dialog is one webview page (`buildOnboardingHtml`) with a 20×20 icon, a stacked Prefix field inside `Advanced`, and a fixed intro. Detection runs only inside `init` when the file step writes `variants.yaml`. The no-config introduction is `viewsWelcome` markdown on the Explorer tree and the activity-bar tree. That markdown renders text, command buttons, and codicons. It does not place `media/icon-128.png` at a chosen size.

## Goals / Non-Goals

**Goals:**

- One preview of what `variant init` would write, shared by the intro sentence and the `Detected values` list, with no write until Initialize.

**Non-Goals:**

- A second detection implementation. The preview asks the same renderer `init` uses and discards the file text.
- Changing the activity-bar container title, the `Variant:` command category, or which file `init` writes.
- Replacing `viewsWelcome`. The no-config introduction and the empty-list welcome stay on the trees and show no extension icon.

## Decisions

1. **Preview is `renderInitConfig`, not a write.** On open, the dialog runs that render for the onboarding directory and passes the summary into the page: abbreviation, whether a database was detected (`databaseSource` `env`, the case that writes a `db` key), the database type, the base branch or none, and each watch key with its kind when it has one. The page keeps the Prefix line in step with the text field, because the written prefix is the field, not a second detected value. The sentence does not include the prefix, so typing in Advanced does not change it. Alternative: shell out to `variant init` with a dry run. Rejected: there is no dry run, and the renderer is already pure. Alternative: parse the rendered YAML back in the page. Rejected: the summary is the contract the spec lists, and the page should not learn the file format.

2. **Failure leaves a usable dialog.** A preview that throws shows its message inside `Detected values` and the ports-only intro. Initialize still runs `init`, which keeps today's failure and Trust behavior. The preview does not add a second Trust button.

3. **40×40 is the current 20×20 doubled, in the dialog only.** The dialog keeps `media/icon-128.png` at the top right. No new asset. The tree welcomes do not show it: `viewsWelcome` stays, and that markdown cannot place the PNG, so those screens have no icon.

4. **Prefix row is one flex row.** The label and the input share the row; the input takes the remaining width and may shrink. The invalid-prefix message stays outside `Advanced`.

5. **Play follows the watches play would start.** A down row shows the play control only when `loadConfig` for that row's directory reports at least one watch: a listed `variant.watches` entry, or a Vite or NestJS watch detection would start when the file omits `watches`. A package script does not count unless the file lists it. `main` with no worktree uses the workspace folder, the same directory the action uses. The row's context value gains `has-watch`, and the inline `when` clause requires it. Editing `variants.yaml` refreshes the tree so the control appears or disappears without a reload. Alternative: hide play when the runtime record's `watches` map is empty. Rejected: a down variant that has not been started has an empty map and still needs play.

## Risks / Trade-offs

- [Opening the dialog runs detection, including a Mise environment read] → the same read `init` already does on Initialize. A failure is shown and does not block Cancel.
- [A 40px icon and a horizontal Prefix field in a narrow sidebar] → the page already scrolls; the input uses the leftover width.
- [The list describes detection now, which can differ from an existing `variants.yaml` that Initialize will not overwrite] → the disabled checkbox and its note already say the file is left as it is. The list is what detection finds, not a diff against the file.

## Migration Plan

UI only. Rollback is reverting the extension. No file format, command, or stored-state change.

## Open Questions

None.
