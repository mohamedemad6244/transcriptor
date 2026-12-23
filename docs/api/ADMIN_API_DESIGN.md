# Operator dashboard API: design

Written 2026-12-23. This is a design, not code. Nothing here exists in the backend yet.
It is the API for Phase 6 "Operator area" of `docs/SAAS_PLAN.md`, and it also fixes the
data that Phases 4 (plans) and 5 (payments) need.

**Operator** means us, the Dawwin team. A workspace admin is a customer and never reaches
these endpoints.

## 1. Rules for the whole API

| Rule | Detail |
|---|---|
| Prefix | Every path starts with `/admin`. The customer app never calls it. |
| Separate accounts | Operators are in their own table, `operators`. A customer user can never become one by a role change. |
| Separate token | `POST /admin/auth/login` gives a token with `aud: "admin"`. Customer tokens are refused on `/admin`, and admin tokens are refused on the customer API. |
| Two-step sign in | Required for every operator (TOTP). No operator session without it. |
| Short sessions | 30 minutes idle, 8 hours at most. Tokens can be revoked. |
| Roles | `owner` (everything, including operators and plans), `support` (read, suspend, impersonate, extend trial), `finance` (plans, subscriptions, invoices, refunds), `readonly`. |
| Audit | Every request that changes something writes one audit row: who, what, target, before, after, IP, and the reason. |
| Reason | Dangerous actions need `reason` in the body: suspend, delete, impersonate, refund, change plan by hand, credit. |
| No secrets in answers | Keys, password hashes and tokens are never returned. A saved key shows as `{"set": true, "last4": "…"}`. |
| No customer content | Lists and details show counts and sizes, not transcripts, summaries or audio. Content is seen only through impersonation, which is logged and limited in time. |
| Lists | `limit` (default 50, most 200), `offset`, `q`, `sort`. Answer: `{items, total, limit, offset}`, the same as `GET /meetings`. |
| Errors | `{"detail": "...", "code": "..."}` with 400, 401, 403, 404, 409, 422. |
| Money | Whole numbers in the smallest unit (`amount_minor`) plus `currency`. Never floats. |
| Times | UTC, ISO 8601. |
| Optional network lock | `/admin` can be limited to a list of IP addresses in the server settings. |

## 2. New data

Only the fields the endpoints need.

| Table | Fields |
|---|---|
| `operators` | id, email, name, password_hash, role, totp_secret_enc, is_active, last_login_at, created_at |
| `workspaces` (add) | status (`active`, `trial`, `past_due`, `suspended`, `read_only`, `pending_deletion`), suspended_reason, delete_after, owner_user_id, country, notes |
| `plans` | id, code, name_ar, name_en, is_public, is_active, sort, limits (JSON), features (JSON), created_at |
| `plan_prices` | id, plan_id, currency, interval (`month`, `year`), amount_minor, provider_price_id, is_active |
| `subscriptions` | id, workspace_id, plan_id, price_id, status (`trialing`, `active`, `past_due`, `paused`, `canceled`, `expired`), trial_ends_at, current_period_start, current_period_end, cancel_at_period_end, seats, payment_method (`manual`, `card`), provider, provider_subscription_id |
| `limit_overrides` | workspace_id, key, value, expires_at, reason, operator_id |
| `invoices` | id, workspace_id, subscription_id, number, status (`draft`, `open`, `paid`, `void`, `refunded`), amount_minor, tax_minor, currency, period_start, period_end, due_at, paid_at, pdf_key |
| `payments` | id, invoice_id, amount_minor, currency, method, provider, provider_ref, status, received_at, recorded_by |
| `coupons` | id, code, percent_off or amount_minor, currency, duration_months, max_uses, used, expires_at, is_active |
| `usage_daily` | workspace_id, day, audio_seconds, llm_input_tokens, llm_output_tokens, cost_minor, storage_bytes, meetings, active_users |
| `audit_log` | id, at, actor_type (`operator`, `user`, `system`), actor_id, workspace_id, action, target_type, target_id, before, after, reason, ip |
| `impersonations` | id, operator_id, workspace_id, user_id, reason, started_at, expires_at, ended_at |
| `feature_flags` | key, description, default_on; and `workspace_flags` (workspace_id, key, on) |
| `announcements` | id, title_ar, title_en, body_ar, body_en, level, starts_at, ends_at, audience (all, plan, workspace ids) |

Plan `limits` keys: `audio_minutes_month`, `seats`, `storage_gb`, `meetings_month`,
`max_upload_minutes`, `ask_questions_month`. Plan `features` keys: `odoo`, `analysis`,
`translate`, `ask_all`, `share_links`, `connected_apps`, `own_ai_key`, `departments`.

`usage_log` and `jobs` get `workspace_id` in Phase 0 of the plan. `usage_daily` is filled from them once a day.

## 3. Endpoints

**R** is who may call: O owner, S support, F finance, V readonly. "All" means all four.

### 3.1 Operator sign in

| Method | Path | What it does | R |
|---|---|---|---|
| POST | `/admin/auth/login` | Email and password. Answers `{challenge_id}`, not a token. | public |
| POST | `/admin/auth/verify` | `challenge_id` and the 6-digit code. Answers the admin token. | public |
| POST | `/admin/auth/logout` | Ends this session. | All |
| GET | `/admin/auth/me` | Who I am and my role. | All |
| PUT | `/admin/auth/me/password` | Change my password. Ends my other sessions. | All |
| POST | `/admin/auth/me/totp/reset` | Start a new two-step setup. Needs the current code. | All |

Both public endpoints are rate limited by IP and by email, and lock after 5 wrong tries.

### 3.2 Operators

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/operators` | List. | O |
| POST | `/admin/operators` | Invite by email with a role. They set their own password and two-step. | O |
| PATCH | `/admin/operators/{id}` | Change name, role, or turn off. The last owner cannot be removed. | O |
| DELETE | `/admin/operators/{id}` | Remove. | O |
| POST | `/admin/operators/{id}/sessions/revoke` | Sign them out everywhere. | O |

### 3.3 Overview

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/overview` | Numbers for the first page: workspaces by status, new sign ups, monthly income, trials ending in 7 days, unpaid invoices, failed jobs today, AI cost today. | All |
| GET | `/admin/overview/series` | One measure over time. `metric` = `signups`, `active_workspaces`, `audio_minutes`, `ai_cost`, `mrr`, `churn`; `from`, `to`, `step` = `day`, `week`, `month`. | All |

### 3.4 Workspaces (tenants)

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/workspaces` | List. Filters: `q` (name, code, owner email), `status`, `plan`, `created_from`, `created_to`, `over_limit`, `sort`. Each row: name, code, status, plan, seats used, minutes used this month, last activity. | All |
| POST | `/admin/workspaces` | Create one for a customer by hand: name, owner email, plan, trial days. Sends the owner an invitation. | O S |
| GET | `/admin/workspaces/{id}` | Details: owner, status, plan, subscription, limits in force, counts (users, meetings, storage), last activity, flags, notes. | All |
| PATCH | `/admin/workspaces/{id}` | Change name, country, notes. | O S |
| POST | `/admin/workspaces/{id}/suspend` | Nobody can sign in. Data is kept. Needs `reason`. | O S |
| POST | `/admin/workspaces/{id}/read-only` | People can read and export, not upload. Needs `reason`. | O S F |
| POST | `/admin/workspaces/{id}/reactivate` | Back to active. | O S F |
| POST | `/admin/workspaces/{id}/owner` | Move ownership to another member. Needs `reason`. | O S |
| DELETE | `/admin/workspaces/{id}` | Mark for deletion after a waiting period (default 30 days). Needs `reason` and the workspace code typed again in `confirm`. | O |
| POST | `/admin/workspaces/{id}/restore` | Cancel a pending deletion. | O |
| POST | `/admin/workspaces/{id}/export` | Start an export of all its data for the customer. Answers a job id. | O S |
| GET | `/admin/workspaces/{id}/export/{job_id}` | Export state and, when ready, a short-lived download link. | O S |

### 3.5 Inside one workspace

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/workspaces/{id}/users` | Members: name, email, role, state, last sign in. | All |
| POST | `/admin/workspaces/{id}/users/{user_id}/hold` | Put a member on hold. Needs `reason`. | O S |
| POST | `/admin/workspaces/{id}/users/{user_id}/release` | Remove the hold. | O S |
| POST | `/admin/workspaces/{id}/users/{user_id}/password-reset` | Send the member a reset email. The operator never sees or sets the password. | O S |
| POST | `/admin/workspaces/{id}/users/{user_id}/sessions/revoke` | Sign the member out everywhere. | O S |
| GET | `/admin/workspaces/{id}/usage` | Usage by day or month: audio minutes, AI tokens and cost, storage, meetings, active users, beside each limit. `from`, `to`, `step`. | All |
| GET | `/admin/workspaces/{id}/meetings` | Rows without content: id, date, length, status, size, owner. For support. | O S |
| GET | `/admin/workspaces/{id}/jobs` | Its jobs, with errors. | O S |
| GET | `/admin/workspaces/{id}/integrations` | Odoo and connected apps: on or off, last success, last error. No keys. | O S |
| GET | `/admin/workspaces/{id}/audit` | Audit rows for this workspace. | All |
| GET | `/admin/workspaces/{id}/limits` | Limits in force: plan value, override, and which one applies. | All |
| PUT | `/admin/workspaces/{id}/limits/{key}` | Set an override: `value`, `expires_at`, `reason`. | O F |
| DELETE | `/admin/workspaces/{id}/limits/{key}` | Remove the override. | O F |
| GET | `/admin/workspaces/{id}/flags` | Feature switches for it. | All |
| PUT | `/admin/workspaces/{id}/flags/{key}` | Turn one on or off for it. | O |

### 3.6 Impersonation ("view as")

| Method | Path | What it does | R |
|---|---|---|---|
| POST | `/admin/workspaces/{id}/impersonate` | Body: `user_id`, `reason`, `minutes` (most 60). Answers a customer token marked `imp: <operator id>`. | O S |
| GET | `/admin/impersonations` | Past and running sessions. | O |
| POST | `/admin/impersonations/{id}/end` | End one now. | O S |

Rules: the workspace must have "allow support access" turned on by its admin, or the
operator records a support ticket number in `reason`. The customer app shows a fixed bar
"Dawwin support is viewing". The workspace admin sees each session in their own audit page.
An impersonation token cannot change passwords, keys, the owner or billing, and cannot send
to Odoo.

### 3.7 Users across all workspaces

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/users` | Find a person by email or name in any workspace. | O S |
| GET | `/admin/users/{id}` | Their workspaces, roles, state, last sign in, email confirmed or not. | O S |
| POST | `/admin/users/{id}/confirm-email/resend` | Send the confirmation email again. | O S |
| DELETE | `/admin/users/{id}` | Delete a person on their request, after ownership of their workspaces is moved. Needs `reason`. | O |

### 3.8 Plans

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/plans` | All plans with prices and the number of workspaces on each. | All |
| POST | `/admin/plans` | Create: code, names, limits, features, public or hidden. | O |
| GET | `/admin/plans/{id}` | One plan. | All |
| PATCH | `/admin/plans/{id}` | Change names, order, public or hidden, limits, features. Lower limits apply to current customers only at their next period, unless `apply_now` is true. | O |
| POST | `/admin/plans/{id}/archive` | No new sign ups. Current customers stay. | O |
| DELETE | `/admin/plans/{id}` | Only when no workspace ever used it. Otherwise 409. | O |
| POST | `/admin/plans/{id}/prices` | Add a price: currency, interval, amount. | O F |
| PATCH | `/admin/plans/{id}/prices/{price_id}` | Turn a price on or off. The amount of a used price never changes; add a new price. | O F |

The landing page reads public plans from one public endpoint outside `/admin`:
`GET /plans` (active and public plans, prices, limits, features).

### 3.9 Subscriptions

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/subscriptions` | List. Filters: `status`, `plan`, `renews_before`, `trial_ends_before`, `payment_method`. | All |
| GET | `/admin/workspaces/{id}/subscription` | Current one and its history. | All |
| POST | `/admin/workspaces/{id}/subscription` | Start one by hand: plan, price, seats, start, `payment_method`. | O F |
| POST | `/admin/workspaces/{id}/subscription/change-plan` | `plan_id`, `price_id`, `when` = `now` or `period_end`, `prorate`. Needs `reason`. | O F |
| POST | `/admin/workspaces/{id}/subscription/seats` | Change seats. | O F |
| POST | `/admin/workspaces/{id}/subscription/extend-trial` | `days` or `until`. Needs `reason`. | O S F |
| POST | `/admin/workspaces/{id}/subscription/pause` | Stop billing; the workspace becomes read-only. | O F |
| POST | `/admin/workspaces/{id}/subscription/resume` | Start again. | O F |
| POST | `/admin/workspaces/{id}/subscription/cancel` | `when` = `now` or `period_end`. Needs `reason`. | O F |
| POST | `/admin/workspaces/{id}/subscription/renew` | Open the next period by hand, for manual invoices. | O F |

### 3.10 Invoices and payments

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/invoices` | List. Filters: `status`, `workspace_id`, `due_before`, `from`, `to`. | O F V |
| POST | `/admin/workspaces/{id}/invoices` | Create a manual invoice: lines, tax, due date. | O F |
| GET | `/admin/invoices/{id}` | One invoice with its payments. | O F V |
| GET | `/admin/invoices/{id}/pdf` | The PDF. | O F V |
| POST | `/admin/invoices/{id}/send` | Email it to the workspace's billing address. | O F |
| POST | `/admin/invoices/{id}/mark-paid` | Record a payment received outside the system: amount, method, reference, date. | O F |
| POST | `/admin/invoices/{id}/void` | Cancel an unpaid invoice. Needs `reason`. | O F |
| POST | `/admin/invoices/{id}/refund` | Full or part. Needs `reason`. | O F |
| GET | `/admin/payments` | All payments. Filters: `status`, `method`, `from`, `to`. | O F V |
| POST | `/admin/workspaces/{id}/credits` | Give credit to use on the next invoices. Needs `reason`. | O F |

### 3.11 Coupons

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/coupons` | List with uses. | O F V |
| POST | `/admin/coupons` | Create. | O F |
| PATCH | `/admin/coupons/{id}` | Change the end date, the most uses, or turn off. The discount of a used coupon never changes. | O F |
| POST | `/admin/workspaces/{id}/coupons` | Apply a coupon to a workspace. | O F |

### 3.12 Usage and cost for all tenants

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/usage` | Totals over time: audio minutes, tokens, AI cost, storage. `from`, `to`, `step`, `group_by` = `plan`, `model`, `kind`. | All |
| GET | `/admin/usage/top` | Workspaces ordered by one measure. `metric`, `from`, `to`, `limit`. | All |
| GET | `/admin/usage/margin` | For each workspace: what it paid and what it cost us in the period. | O F |
| GET | `/admin/usage/over-limit` | Workspaces at or above 80% of a limit. | All |

### 3.13 Jobs and system state

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/jobs` | Jobs in all workspaces. Filters: `status`, `kind`, `workspace_id`, `from`, `to`. | O S |
| GET | `/admin/jobs/stats` | Queue length, running, failed today, average wait and run time. | All |
| POST | `/admin/jobs/{id}/retry` | Run a failed job again. | O S |
| POST | `/admin/jobs/{id}/cancel` | Stop a queued or running job. | O S |
| GET | `/admin/system/health` | Database, queue, storage, email and AI provider: up or down, and the delay. | All |
| GET | `/admin/system/version` | Running version and migration level. | All |

### 3.14 Server settings

These replace today's `GET/PUT /settings/app` and `GET /settings/costs`, which only
"an admin of the main workspace" can use. Workspace settings (Odoo, glossary) stay in the
customer API and become per workspace in Phase 2 of the plan.

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/settings` | All server settings. Secrets show only as set or not. | O |
| PATCH | `/admin/settings` | Change some: default models, upload size, trial length, default plan, sign up open or closed, allowed email domains, storage. | O |
| PUT | `/admin/settings/secrets/{name}` | Save a key (AI provider, email, payment). Write only. | O |
| DELETE | `/admin/settings/secrets/{name}` | Remove a key. | O |
| POST | `/admin/settings/test/{service}` | Try the connection to `ai`, `email`, `storage` or `payments`. | O |
| GET | `/admin/settings/model-prices` | Price per model, used to work out cost. | O F |
| PUT | `/admin/settings/model-prices` | Change them. | O |
| GET | `/admin/flags` | Feature switches and their default. | All |
| POST | `/admin/flags` | Add one. | O |
| PATCH | `/admin/flags/{key}` | Change the default or the description. | O |

### 3.15 Messages to customers

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/announcements` | List. | All |
| POST | `/admin/announcements` | A notice shown in the app: text in both languages, level, dates, audience. | O S |
| PATCH | `/admin/announcements/{id}` | Change. | O S |
| DELETE | `/admin/announcements/{id}` | Remove. | O S |
| POST | `/admin/workspaces/{id}/email` | Email the workspace's admins from a template (`trial_ending`, `payment_failed`, `limit_reached`, `custom`). | O S F |

The customer app reads notices from `GET /announcements` in the customer API.

### 3.16 Audit

| Method | Path | What it does | R |
|---|---|---|---|
| GET | `/admin/audit` | Every audit row. Filters: `actor_type`, `actor_id`, `workspace_id`, `action`, `from`, `to`. | O |
| GET | `/admin/audit/export` | The same as a CSV file. | O |

Audit rows cannot be changed or deleted through any endpoint.

### 3.17 Payment provider calls (not under `/admin`)

| Method | Path | What it does |
|---|---|---|
| POST | `/webhooks/payments/{provider}` | The provider tells us about a payment, a failure, a renewal or a refund. The signature is checked, each event id is handled once, and the answer is fast. |

## 4. What the customer API gains

So the workspace admin can see their own side. These are for Phases 4 and 5.

| Method | Path | What it does |
|---|---|---|
| GET | `/plans` | Public plans for the landing page and the upgrade screen. |
| GET | `/workspaces/current/subscription` | Plan, state, renewal date, trial end. |
| GET | `/workspaces/current/usage` | Usage this period beside each limit. |
| GET | `/workspaces/current/invoices` | Invoices, with a PDF link each. |
| POST | `/workspaces/current/subscription/checkout` | Start paying or upgrading. Answers the provider's payment page address. |
| POST | `/workspaces/current/subscription/cancel` | Cancel at the end of the period. |
| PUT | `/workspaces/current/support-access` | Allow or stop support "view as". |
| GET | `/workspaces/current/audit` | Their own audit rows, including support sessions. |
| GET | `/announcements` | Notices to show. |

When a limit is reached, the customer API answers `402` with
`{"code": "limit_reached", "limit": "audio_minutes_month", "used": 600, "allowed": 600}`.
When the workspace is read-only or suspended it answers `403` with
`{"code": "workspace_read_only"}` or `{"code": "workspace_suspended"}`.

## 5. Example answers

`GET /admin/workspaces/42`

```json
{
  "id": 42,
  "name": "Example Trading",
  "code": "ext-042",
  "status": "active",
  "owner": {"id": 310, "name": "Example Owner", "email": "owner@example.com"},
  "country": "EG",
  "created_at": "2026-11-02T09:14:00Z",
  "last_activity_at": "2026-12-22T16:40:00Z",
  "plan": {"id": 2, "code": "team", "name_en": "Team"},
  "subscription": {
    "status": "active",
    "current_period_end": "2027-01-02T00:00:00Z",
    "seats": 10,
    "payment_method": "manual"
  },
  "counts": {"users": 8, "meetings": 143, "storage_bytes": 5368709120},
  "usage_this_period": {"audio_minutes": 412, "ai_cost_minor": 1830, "currency": "USD"},
  "limits": {
    "audio_minutes_month": {"plan": 600, "override": null, "in_force": 600},
    "seats": {"plan": 10, "override": 12, "in_force": 12, "override_expires_at": "2027-02-01T00:00:00Z"}
  },
  "support_access": false,
  "notes": ""
}
```

`POST /admin/workspaces/42/subscription/change-plan`

```json
{"plan_id": 3, "price_id": 7, "when": "period_end", "prorate": false, "reason": "Customer asked by email"}
```

`GET /admin/plans/2`

```json
{
  "id": 2,
  "code": "team",
  "name_ar": "الفريق",
  "name_en": "Team",
  "is_public": true,
  "is_active": true,
  "limits": {"audio_minutes_month": 600, "seats": 10, "storage_gb": 50, "max_upload_minutes": 180},
  "features": {"odoo": true, "analysis": true, "ask_all": true, "own_ai_key": false},
  "prices": [
    {"id": 5, "currency": "USD", "interval": "month", "amount_minor": 4900, "is_active": true}
  ],
  "workspaces": 17
}
```

The numbers in these examples are placeholders, not proposed prices.

## 6. Build order

| Step | Endpoints | Needs |
|---|---|---|
| 1 | Operator sign in, operators, audit | Nothing else. Build the lock first. |
| 2 | Workspaces list, details, suspend, reactivate; users; jobs; system health | `workspace_id` on jobs and usage (Phase 0) |
| 3 | Server settings and secrets; remove the "main workspace admin" rule | Phase 2 |
| 4 | Plans, limits, overrides, usage for all tenants; customer usage endpoints | Phase 4 |
| 5 | Subscriptions, manual invoices, mark paid, trial extension | Phase 5, first part |
| 6 | Payment provider, webhooks, refunds, coupons, checkout | Phase 5, second part |
| 7 | Impersonation, announcements, export, deletion with a waiting period | Phases 6 and 7 |

Count: 106 operator endpoints, 1 webhook, 9 customer endpoints.

## 7. Open decisions

1. **Payment provider.** It decides the fields `provider_*` and the webhook events. The design works with manual invoices until then.
2. **Tax.** Whether invoices need VAT and a tax number, and for which countries.
3. **Seats.** Billed per seat, or a fixed number inside each plan. The design allows both.
4. **Going over a limit.** Stop at the limit (designed here), or allow extra and bill it.
5. **Support access.** Customer must allow it first (designed here), or operators may always enter with a logged reason.
6. **Where the operator dashboard lives.** A separate address such as `admin.` with its own small frontend is safer than a hidden page inside the customer app.
