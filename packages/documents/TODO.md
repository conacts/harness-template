# Documents Follow-Ups

## Audit Transaction Boundary

Document lifecycle methods currently write domain state first and then write
the required audit event. Audit is fail-loud: if audit recording fails, the
service call fails and downstream composed work should stop.

The domain write and audit write are not currently wrapped in a shared database
transaction. That means a document, version, parse run, chunk, or source span
row may exist even if its required audit event failed.

This is acceptable for the current template foundation. Revisit this only when
we need stronger atomic guarantees for audit history.

Potential future approaches:

- pass a shared Drizzle transaction through both documents and audit services;
- create an audit outbox table written in the same transaction as the domain
  state;
- make package services accept an explicit unit-of-work dependency for composed
  domain + audit writes.

Do not make required document audit writes best-effort as a shortcut.
