# CLI App Rules

`apps/cli` is the agent-friendly operator surface for the running API.

## Do

- Keep commands API-first and JSON by default.
- Model command failures explicitly and run Effect programs at command handler
  boundaries.
- Prefer small client helpers and focused command tests over shelling out in
  tests.

## Do Not

- Do not import database repositories or package internals to bypass the API.
- Do not print secrets or raw API keys after creation unless the command is
  explicitly the credential creation boundary.
- Do not make CLI smoke behavior a substitute for API package tests.
