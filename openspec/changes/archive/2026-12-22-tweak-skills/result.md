# Result: token savings

Baseline `origin/main`, compared with the working tree of `feat/tweak-skills`.
Tokens are estimated as bytes / 4, the estimate `vw-spec-iterate` uses for its size check; no tokenizer ran.
Code blocks, commands, tables and the file tree are unchanged, so only prose shrank.

## Per file

| File                                       | Bytes before | Bytes after |   Saved | Saved % | Tokens before | Tokens after | Tokens saved |
| ------------------------------------------ | -----------: | ----------: | ------: | ------: | ------------: | -----------: | -----------: |
| `AGENTS.md`                                |        8,534 |       8,367 |     167 |    2.0% |         2,134 |        2,092 |           42 |
| `CONTRIBUTING.md`                          |       17,519 |      15,845 |   1,674 |    9.6% |         4,380 |        3,961 |          418 |
| `.agents/skills/vw-spec-start/SKILL.md`    |        4,074 |       3,777 |     297 |    7.3% |         1,018 |          944 |           74 |
| `.agents/skills/vw-spec-iterate/SKILL.md`  |        6,954 |       6,841 |     113 |    1.6% |         1,738 |        1,710 |           28 |
| `.agents/skills/vw-spec-pipeline/SKILL.md` |        3,703 |       3,603 |     100 |    2.7% |           926 |          901 |           25 |
| `.agents/skills/vw-spec-wrapup/SKILL.md`   |        6,165 |       5,633 |     532 |    8.6% |         1,541 |        1,408 |          133 |
| **Total**                                  |   **46,949** |  **44,066** | **2,883** | **6.1%** |   **11,737** |   **11,016** |      **721** |

Words: 6,718 before, 5,929 after (−11.7%).
Bytes understate the cut because the removed filler words are short.
`AGENTS.md` shows a small saving because it gained the prefix and `ai-exec` definition (code, kept as is).
`CONTRIBUTING.md` no longer repeats the prefix; it is given once, in `AGENTS.md`.

## Per session

Sessions read `AGENTS.md`, `CONTRIBUTING.md` and the skill in full (hard gates):

| Session                                                   | Tokens before | Tokens after | Saved |
| --------------------------------------------------------- | ------------: | -----------: | ----: |
| `vw-spec-start` (`AGENTS.md` + `CONTRIBUTING.md` + skill) |         7,532 |        6,997 |   534 |
| `vw-spec-iterate` (same three files)                      |         8,252 |        7,763 |   488 |
| `vw-spec-pipeline` (skill only)                           |           926 |          901 |    25 |
| `vw-spec-wrapup` (skill only)                             |         1,541 |        1,408 |   133 |

## Other effects

- `ai-exec` replaces `set -x`: each command is echoed once with its exit status on stderr, and the agent no longer writes `echo '---what---'` lines.
- Skill tests no longer depend on bold step titles, so later rewrites of the skills are not blocked by them.
- `trigger.spec.ts` of `chat-renamer-vscode` polls for the result of a setting change instead of sleeping a fixed 25 ms, which failed on a loaded machine.
