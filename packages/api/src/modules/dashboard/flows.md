# Dashboard Flow

```mermaid
flowchart LR
  Actor["Normalized product actor"] --> Auth["Dashboard API authorization"]
  Auth --> Workspaces["WorkspacesService.getWorkspaceSummaryEffect"]
  Auth --> Audit["AuditService.listAuditEventsEffect"]
  Workspaces --> Model["Organization-scoped dashboard model"]
  Audit --> Model
  Model --> App["Authenticated application dashboard"]
```

The actor's organization is the only tenant selector. The route accepts no
caller-provided organization id, the workspace service retains its own action
authorization, and the audit query uses the same normalized organization id.
