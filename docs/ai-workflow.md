# How AI was used

An AI coding assistant, Claude, wrote the code, the tests and these documents. This note says how the result was checked and what the checks found.

## Checks

- **API tests** run the real server against an in-memory Postgres. They cover permissions, simultaneous saves, sharing changes and bad uploads.
- **Browser tests** run the production build in Chrome with two signed-in people at once.
- **The hosted build** was run against a real Postgres server, with two copies starting at the same moment.
- **Screenshots** of each screen were reviewed at desktop and phone width.

## What the checks changed

- On a phone, the share box squeezed names into a column a few letters wide. The layout now wraps.
- Two servers starting together on an empty database could each have tried to create the tables and added the welcome document twice. Setup now takes a database lock, and only the server that creates the first account adds the document.
- Leaving a document right after typing could have lost the last words. The editor now saves on the way out, and a browser test covers it.

## Where AI output needs the most care

The places most likely to look right and be wrong were access rules and overlapping saves, so those have the most tests.
