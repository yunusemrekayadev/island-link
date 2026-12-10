# Island Link

Island Link is an original two-player strategy game for Android and iOS. Players expand their harbor networks across an archipelago and race to capture three beacons. Play online with an invite code or share a device in offline pass-and-play mode.

[![Island Link CI](https://github.com/yunusemrekayadev/island-link/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/yunusemrekayadev/island-link/actions/workflows/ci.yml)

## Screenshots

| Archipelago | Match | Replay |
| --- | --- | --- |
| ![Island Link home and the island chart](docs/screenshots/archipelago.png) | ![A local game after Tide builds toward Juniper](docs/screenshots/match.png) | ![Replay of the first bridge placement](docs/screenshots/replay.png) |

## Rules and features

- Tide starts at harbor E and plays first. Ember starts at harbor L. On each turn, build one bridge that touches your existing network. A route can carry one bridge. Both players can reach the same ordinary island.
- The first network to reach a beacon claims it. Capture three to win. If both players run out of legal bridges, the higher beacon count wins. Equal scores produce a draw.
- Invite a second player with a ten-character code. The lobby lists the twenty most recent matches. Active boards poll while the app is in the foreground and refresh when it returns.
- Replay the game from its initial position. Resume local matches offline, and retry online moves after a failed connection using the original command ID.
- Choose English or Turkish and use a light, dark, or system appearance. The chart includes accessible island names, harbor and beacon labels, and explicit turn and score text.

## Technology decisions

| Technology | Reason |
| --- | --- |
| React Native, Expo, and strict TypeScript | Use a shared mobile codebase and one deterministic rules engine on the client and server. |
| Expo Router | Give the lobby, settings, practice board, and each online match stable routes. |
| React reducers and typed events | Model lobby loading, turn updates, confirmations, recovery, and offline practice through testable transitions. This carries forward the Bloc design from the Flutter roadmap. |
| Node.js HTTP and node-postgres | Keep credentials and authoritative move validation in the API. Use parameterized SQL and bounded requests. |
| CockroachDB | Atomically check the current version and append exactly one move event, with bounded retries on serializable conflicts. |
| SecureStore and AsyncStorage | Store the bearer credential in encrypted OS storage. Keep preferences, local practice history, and pending command metadata on the device. |

[Versioned Expo SDK docs](https://docs.expo.dev/versions/v58.0.0/) · [CockroachDB transaction retry reference](https://docs.cockroachlabs.com/docs/stable/transaction-retry-error-reference)

## Architecture

~~~mermaid
flowchart LR
  UI["Expo Router screens"] --> STATE["Reducer and online synchronization"]
  STATE --> RULES["Shared deterministic game rules"]
  STATE --> DEVICE["Device persistence"]
  STATE --> HTTPS["Typed HTTP adapter"]
  HTTPS --> API["Guest-authenticated Node.js API"]
  API --> RULES
  API --> TX["Serializable transaction"]
  TX --> CRDB[("CockroachDB")]
  CRDB -->|Ordered events| API
~~~

A move carries the expected version and a stable UUID. The API checks membership, checks for a prior command, validates the turn and bridge, then inserts an event and updates the match version in the same transaction. Repeating an accepted command returns the current match. A distinct command with an old version receives a conflict and the app refreshes the board. The API retries SQLSTATE `40001` with jitter. A lost response leaves the request available for retry on the device.

### CockroachDB schema

~~~mermaid
erDiagram
  ISLAND_PLAYERS ||--o{ ISLAND_MATCHES : hosts
  ISLAND_PLAYERS o|--o{ ISLAND_MATCHES : joins
  ISLAND_MATCHES ||--o{ ISLAND_MOVES : records
  ISLAND_PLAYERS ||--o{ ISLAND_MOVES : plays

  ISLAND_PLAYERS {
    uuid id PK
    string name
    string token_digest UK
  }
  ISLAND_MATCHES {
    uuid id PK
    string code UK
    uuid tide_id FK
    uuid ember_id FK
    int version
    string outcome
    timestamptz updated_at
  }
  ISLAND_MOVES {
    uuid match_id PK, FK
    int version PK
    uuid actor_id FK
    uuid command_id
    jsonb action
  }
~~~

The move table additionally enforces uniqueness on `(match_id, actor_id, command_id)`. The API reconstructs a board from ordered moves. The match row holds the current version and outcome for lookups and turn validation.

### Project layout

~~~text
island-link/
├── assets/                      App icon
├── backend/
│   ├── migrations/              CockroachDB schema
│   ├── compose.yml              Local CockroachDB
│   ├── migrate.mjs              Idempotent development migration
│   ├── server.mjs               HTTP routes and input limits
│   ├── store.mjs                Persistence and transaction retry
│   └── island.test.mjs          HTTP, concurrency, and replay tests
├── docs/screenshots/            Android screenshots
├── src/
│   ├── app/                     Expo Router screens
│   ├── presentation/            Chart, game UI, theme, and strings
│   ├── domain/                  Shared rules and typed contracts
│   ├── data/                    HTTP and device adapters
│   └── state/                   Reducers and foreground polling
├── tests/                       Mobile, domain, and transport tests
├── tool/                        Native Android smoke test
└── .github/workflows/ci.yml     CI and environment checks
~~~

## Run locally

Use Node.js 24, npm, Docker with Compose, and an Android emulator or iOS simulator. The mobile app runs in an Expo Go client compatible with SDK 58.

~~~sh
npm ci
npm start
~~~

Select **Pass and play** to start an offline match. To run online matches, start the backend in a second terminal.

~~~sh
npm --prefix backend ci
docker compose -p island-link -f backend/compose.yml up -d --wait
npm --prefix backend run migrate
npm --prefix backend start
~~~

The Android emulator can reach the API at `http://10.0.2.2:18820/`. Enter that address in **Settings → Multiplayer server** in a debug client, or copy the root `.env.example` to `.env` and restart Expo. An iOS simulator can use `http://127.0.0.1:18820/` in a debug client. Use separate devices or emulator instances to register two guests. Create a match, share the invite code, and join with the second profile.

The Compose fixture binds CockroachDB to the loopback interface. For a hosted setup, provision the schema for your CockroachDB database, configure `ISLAND_DATABASE_URL` with TLS, and serve the API behind HTTPS. Keep DB credentials in deployment secrets. Production builds accept HTTPS server URLs. The app persists one guest credential on the device and binds it to the server origin. The APK can play offline immediately and connect online after you enter a reachable server.

## Tests and CI

~~~sh
npm run lint
npm run typecheck
npm test -- --coverage
npm run build:bundle
npm --prefix backend test
~~~

Enable the database integration suite once CockroachDB is running by setting `ISLAND_LIVE_TEST=1` before `npm --prefix backend test`. In PowerShell, use `$env:ISLAND_LIVE_TEST = '1'`. The test covers competing joins and moves, duplicate requests, replay after recreating the API, and a finished game. The workflow enforces 60% line coverage for the shared domain, state, and HTTP adapter.

GitHub Actions builds and emulator-tests an x86-64 APK. Download it under **Artifacts** on a passing run. The `main`, `dev`, and `test` branches map to GitHub environments with the corresponding names. Commits follow Conventional Commits.

## Future work

- Add rated matchmaking and multiple balanced charts.
- Give guests a way to recover their profile across devices.
- Add native iOS build verification and a hosted multiplayer preview.

## License

MIT. See [LICENSE](LICENSE).
