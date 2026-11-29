# NEXUS Architecture

## Core Principle

One central multi-tenant platform with independent modules that share:

- Authentication
- Organizations / workspaces
- RBAC + resource-level permissions
- Billing & usage limits
- Notification engine
- AI gateway
- Audit logs
- Storage

## High-level layout

```
                    NEXUS
                      |
                Next.js App (Vercel)
                      |
              API / Server Actions
                      |
       +--------------+--------------+
       |              |              |
    Supabase       AI Gateway     Billing
       |              |              |
  PostgreSQL      Agent Runtime   Razorpay
  Auth            Model APIs
  Storage         Tool Registry
  Realtime        Memory / RAG
       |
  Background Jobs (workers)
       |
  Email / QR / PDF / Reports
```

## Multi-tenancy model

- Every tenant-scoped row has an explicit `organization_id`
- Users belong to organizations via `organization_members`
- Roles and permissions are organization-scoped (plus a few platform roles)
- RLS policies enforce membership and permission checks
- A user can be Owner in one org and Gate Staff in another

## QR Pass security model

1. Generate cryptographically random opaque token
2. Store only a secure hash of the token
3. QR encodes a public verification URL containing the opaque token
4. On scan: authenticate staff → verify gate assignment → lookup by hash → apply policy → atomic update under lock

Never put PII inside the QR payload.

## AI security rules

- Agents run with tool allowlists
- Sensitive tools require human approval
- Organization memory is isolated
- Rate and budget limits per organization
- Full execution logging

## Why modular monolith first

Starting with 20 microservices before product-market fit creates operational overhead without customers. Extract durable execution and heavy document/AI workers when load justifies it.
