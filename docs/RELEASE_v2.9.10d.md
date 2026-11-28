# v2.9.10d — Puzzles & Secret Locations

Three optional, persistent treasure trails unlock on days 1, 3 and 6. Players search eight local hidden objects spread across several buildings, record their discoveries in a trail notebook, and solve a letter cipher, numeric combination or symbolic sequence using server-owned keypads. A wrong combination can be retried without an official resource cost.

Each solution reveals a previously unlisted secret room on the city atlas. Enter the room and inspect its collectible; discovery remains unique to the player. The existing hotel archive is unchanged.

All requirements, clue visibility, locations, input tokens, buffer limits, answers, reward uniqueness and event-day gates are validated server-side. The existing adventure epoch/revision and request replay controls protect writes; QA reset clears progress without a new database table. No official points, resources, prizes or Discord changes.

Existing art is reused for rooms, with responsive keypad and notebook controls. The trails are independent of existing mysteries and encounters. Regression coverage includes each full trail, invalid input, incorrect combination, retry, persistence, player isolation, QA reset, browser rendering and PostgreSQL.
