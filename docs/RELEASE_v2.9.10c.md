# v2.9.10c — Encounters 2.0

- Seven daily city side adventures, each with two initial observations, character dialogue, three branching approaches, an approach-specific task object and a resolution decision. Twenty-one route combinations.
- Kindness, investigation and harmless mischief lead to the canonical existing souvenir variants. Incorrect task resolutions allow retry; players can reconsider a route before completion.
- Current-stage-only server snapshots; day, phase, location, canonical identity, revision and epoch gates. Route and observations persist in the existing adventure record. No additional tables.
- The shared WinterFunEngine encounter transaction helper preserves Discord semantics and prevents duplicate rewards across platforms. A Discord-completed encounter appears completed on web, without a fabricated web ending.
- City markers and location entry points replace the old browser encounter choice buttons while retaining legacy API compatibility. Existing mysteries, dispatch, city discoveries and arcade remain available.
- No official points, currency or prizes. QA resets clear both adventure notes and the canonical encounter award. Existing artwork reused, bespoke scenes deferred.
- Added regression coverage for all 21 branches, invalid stage actions, day changes, shared rewards, replays, reset and browser presentation, plus PostgreSQL transaction checks.
