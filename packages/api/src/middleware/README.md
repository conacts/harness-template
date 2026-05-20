# API Middleware

Middleware owns cross-route API behavior. Keep it small, explicit, and tested at
the middleware boundary.

Current middleware:

- `api-key-auth.ts`: extracts and verifies API key actor context.
- `error-handler.ts`: serializes thrown errors into the standard API error body.
- `validation.ts`: adapts Hono Zod validation failures into the standard API
  error body.

Rules for new middleware:

- Do not own domain behavior here. Domain policy belongs in `modules/*`.
- Return API errors through `createApiErrorBody` or throw `ApiError`.
- Normalize request inputs before passing them to downstream services.
- Fail loudly for developer wiring mistakes.
- Add focused `*.unit.test.ts` coverage next to the middleware.
