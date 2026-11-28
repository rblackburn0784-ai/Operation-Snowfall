# v2.9.10b — Christmas Mysteries 2.0

- All seven original mysteries are accessible from their daily city location, with illustrated scene hotspots, three evidence objects, an unrelated object, three suspect interviews, a case-specific deduction puzzle and an evidence selection board.
- Discover all clues, interview suspects, solve the puzzle and select two supporting clues before making a web investigation accusation. Invalid evidence pair does not consume an attempt. Wrong suspects use the existing shared two-attempt allowance.
- Canonical MysteryEngine transaction helpers preserve Discord behaviour and share actual clue, guess and solved records with the browser; no duplicate reward or scoring engine. The legacy activity API remains compatible with existing clients, while the website uses the new investigation UI.
- Day-scoped interviews, puzzle completion and proof selections persist within the existing adventure save. QA resets clear both the canonical mystery records and the adventure state. Server-owned answers and evidence are never sent before discovery.
- Existing artwork is reused. Puzzles are introductory deduction and multiple-choice interactions, not a separate physics or custom graphical puzzle engine. Later releases expand encounters, secrets and artwork.
- Seven-day parameterized regressions, shared Discord state, player isolation, reset, browser rendering and PostgreSQL transaction tests.
