# Vastbound Connected Worlds — behavior and limitations

The relationship graph is local to the personal collection. A directed link `{ id, kind }` on a source item's `connections` array means **the target title** has the stated relationship to the source. One edge is stored per pair. Reverse labels are computed when viewing the target's dossier, so the link works both ways without conflicting copies.

| Relationship kind | From source to target | From target to source |
|---|---|---|
| `sequel` | Next sequel | Preceded by |
| `prequel` | Earlier prequel | Followed by |
| `franchise` | Same franchise | Same franchise |
| `adaptation` | Adaptation of this work | Based on this work |
| `edition` | Another edition | Another edition |
| `season` | Next season | Previous season |
| `spinoff` | Spin-off of this work | Origin of spin-off |
| `remake` | Remake of this work | Earlier version |

## Safety, privacy and integrity

- IDs, not titles, maintain references across renames, ratings or changes in status.
- The graph is not automatically inferred. Users explicitly choose relation types; cross-media links are allowed.
- Never transmit private ratings, activity history, notes, lists or these links to external catalog providers.
- `normalizeConnections` allows up to 80 outgoing edges per title, validates edge types, prohibits self-links and duplicate target IDs.
- `validateImport` rejects missing target IDs, malformed edges and duplicate links to the same pair in reverse directions, without inventing or deleting records silently.
- Deleting one or multiple titles cleans all incoming/outgoing references from remaining titles. No other title's tracking records change.
- `connectedUniverse` breadth-first traversal includes only reachable saved titles. It is a **user-curated graph**, not a source-verified franchise database.
- External source-side sequels, connected universes, TV season metadata and publishers' edition graphs still need provider adapters, attribution, permission checks, and tests.

## Verification

`node tests/connections.test.mjs`

`python tests/browser_connections.py`

The Chromium browser test exercises link, reverse labels, navigation, unlink, persistence, and a non-scrolling dossier at 1280×850, 900×600, 390×844 and 320×568. Wider regression tests and real hosted persistence verification remain separate release gates.
