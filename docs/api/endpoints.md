# API Endpoints

Base URL: use `HARNESS_API_URL` from `.harness/local/resolved.env` after
running `pnpm runtime:setup`.

## Authentication

Authentication is not implemented yet. Future CLI calls should use the running
API rather than importing repositories directly.

## OpenAPI

### GET /openapi.json

Return the generated OpenAPI document.

- **Auth**: None.
- **Response 200**: OpenAPI 3.0 JSON document.

## System

### GET /health

Check whether the API process is running.

- **Auth**: None.
- **Response 200**: `{ "ok": true, "service": "api" }`

### GET /ready

Check whether the API can reach required dependencies.

- **Auth**: None.
- **Response 200**: `{ "ok": true, "database": { "ok": true } }`
- **Response 503**:
  `{ "ok": false, "database": { "ok": false, "error": "..." } }`

## Identity

### GET /identity

Describe the identity domain module that will own users, organizations, and
memberships.

- **Auth**: None.
- **Response 200**:
  `{ "module": "identity", "resources": ["users", "organizations", "memberships"] }`

### GET /identity/users

List users.

- **Auth**: None.
- **Response 200**: `{ "users": [IdentityUser] }`

### GET /identity/users/:id

Get a user by ID.

- **Auth**: None.
- **Response 200**: `{ "user": IdentityUser }`
- **Response 404**: `{ "error": "User not found." }`

### POST /identity/users

Create a user.

- **Auth**: None.
- **Body**: `{ "email": "ada@example.com", "name": "Ada Lovelace" }`
- **Response 201**: `{ "user": IdentityUser }`
- **Response 400**: validation error.
- **Response 409**: `{ "error": "User email already exists." }`

### PATCH /identity/users/:id

Update a user.

- **Auth**: None.
- **Body**: `{ "email": "ada@example.com", "name": null }`
- **Response 200**: `{ "user": IdentityUser }`
- **Response 400**: validation error.
- **Response 404**: `{ "error": "User not found." }`
- **Response 409**: `{ "error": "User email already exists." }`

### DELETE /identity/users/:id

Delete a user.

- **Auth**: None.
- **Response 204**: empty body.
- **Response 404**: `{ "error": "User not found." }`

### GET /identity/organizations

List organizations.

- **Auth**: None.
- **Response 200**: `{ "organizations": [IdentityOrganization] }`

### GET /identity/organizations/:id

Get an organization by ID.

- **Auth**: None.
- **Response 200**: `{ "organization": IdentityOrganization }`
- **Response 404**: `{ "error": "Organization not found." }`

### POST /identity/organizations

Create an organization.

- **Auth**: None.
- **Body**: `{ "name": "Analytical Engines", "slug": "analytical-engines" }`
- **Response 201**: `{ "organization": IdentityOrganization }`
- **Response 400**: validation error.
- **Response 409**: `{ "error": "Organization slug already exists." }`

### PATCH /identity/organizations/:id

Update an organization.

- **Auth**: None.
- **Body**: `{ "name": "Difference Society", "slug": "difference-society" }`
- **Response 200**: `{ "organization": IdentityOrganization }`
- **Response 400**: validation error.
- **Response 404**: `{ "error": "Organization not found." }`
- **Response 409**: `{ "error": "Organization slug already exists." }`

### DELETE /identity/organizations/:id

Delete an organization.

- **Auth**: None.
- **Response 204**: empty body.
- **Response 404**: `{ "error": "Organization not found." }`

### GET /identity/memberships

List memberships.

- **Auth**: None.
- **Response 200**: `{ "memberships": [IdentityMembership] }`

### GET /identity/memberships/:id

Get a membership by ID.

- **Auth**: None.
- **Response 200**: `{ "membership": IdentityMembership }`
- **Response 404**: `{ "error": "Membership not found." }`

### POST /identity/memberships

Create a membership.

- **Auth**: None.
- **Body**:
  `{ "userId": "<uuid>", "organizationId": "<uuid>", "role": "member" }`
- **Response 201**: `{ "membership": IdentityMembership }`
- **Response 400**: validation error or missing referenced user/organization.
- **Response 409**: `{ "error": "Membership already exists." }`

### PATCH /identity/memberships/:id

Update a membership role.

- **Auth**: None.
- **Body**: `{ "role": "owner" }`
- **Response 200**: `{ "membership": IdentityMembership }`
- **Response 400**: validation error.
- **Response 404**: `{ "error": "Membership not found." }`

### DELETE /identity/memberships/:id

Delete a membership.

- **Auth**: None.
- **Response 204**: empty body.
- **Response 404**: `{ "error": "Membership not found." }`

## Error Format

All API errors return JSON.

```json
{
  "error": "Human-readable error message",
  "details": [
    {
      "message": "Validation message",
      "path": ["field"]
    }
  ]
}
```
