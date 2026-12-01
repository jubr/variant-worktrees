## MODIFIED Requirements

### Requirement: Sentences are on separate lines

Prose in the Markdown files under `docs/`, and in `CONTRIBUTING.md` and `AGENTS.md` at the repository root, SHALL put each sentence on a line of its own, which Markdown renders as one paragraph. Consecutive sentences MAY share a line while the line stays below 100 characters. This applies to paragraphs and list items, and not to headings, tables, fenced code, HTML or front matter. A repository test SHALL fail for a file whose prose differs from what the rule produces, and a script SHALL rewrite a file to comply.

#### Scenario: A long sentence has its own line

- **WHEN** a paragraph holds two sentences of which the combined line would be 100 characters or more
- **THEN** they are on two lines

#### Scenario: Short sentences share a line

- **WHEN** two consecutive sentences together are shorter than 100 characters
- **THEN** a file that puts them on separate lines fails the test

#### Scenario: Every docs file complies

- **WHEN** the rule is applied to each tracked Markdown file under `docs/`
- **THEN** the result equals the file

#### Scenario: The contributor files comply

- **WHEN** the rule is applied to `CONTRIBUTING.md` and `AGENTS.md`
- **THEN** the result equals the file
- **AND** the script that rewrites the docs rewrites those two files as well
