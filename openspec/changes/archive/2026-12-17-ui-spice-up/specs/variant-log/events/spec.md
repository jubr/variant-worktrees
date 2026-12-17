## MODIFIED Requirements

### Requirement: Origin is one enum

A log event MAY carry an origin. The origin SHALL be one enum whose members are `cli`, `mcp`, and `ui`, in that order. Each member's value SHALL be that same word. The origin SHALL sit on the same event as the level and the message.

#### Scenario: Two members in order

- **WHEN** a host reads the origin enum
- **THEN** the values are `cli`, `mcp`, and `ui`, in that order, and there is no other member

#### Scenario: Origin rides on the event

- **WHEN** a host is receiving events and an info event is emitted with origin `cli`
- **THEN** the host receives one event whose origin is the enum member whose value is `cli`

#### Scenario: UI origin rides on the event

- **WHEN** a host is receiving events and an info event is emitted with origin `ui`
- **THEN** the host receives one event whose origin is the enum member whose value is `ui`
