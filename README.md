# LeakGuard

**Know when your company's passwords leak.** Stolen logins are traded on the dark web long before the company finds out. LeakGuard searches those leaks for your accounts, ranks the dangerous ones and helps your security team lock them.

**Live demo:** https://hackthon-26dec.vercel.app

Built for BrainWave Hackathon 2026, track TRK-02 (Threat Intelligence & Credential Defense).

![Dashboard with the clock at midnight](docs/dashboard.png)

> **Everything here is synthetic.** The feed is generated, the company is fictional, the domains are reserved (`.example`, `.test`) and every secret says it is fake. Containment uses **simulated** connectors that contact no real system.

## The problem

A leaked credential lets an attacker sign in before anyone notices. Checking feeds by hand is slow, and the same leak reposted across many sources produces so many alerts that people stop reading them.

## What it does

| Need | How LeakGuard handles it |
| --- | --- |
| Match monitored assets | Exact domains and true subdomains, email patterns, service identifiers. `notacme.example` never matches `acme.example`. |
| Classify severity | A 0 to 100 score from four factors, stored with its reasons. |
| Show privilege and service context | Role, privilege, MFA state, and the blast radius: every service the account can reach. |
| Remove duplicates | One incident per leaked credential, enforced by a unique database constraint. |
| Support containment | Rotate, invalidate sessions, enforce MFA, notify owner. Critical incidents need a second person to approve. Dismissing a leak needs a written reason. |

The demo feed turns **500 raw records into 12 incidents (97.6% less noise)**. Every number on screen is calculated from the database, and a test asserts these ones.

The dashboard borrows the Doomsday Clock. Each open leak sits on the last quarter hour at its score, and the hand rests on the worst. Closer to midnight means more dangerous, not less time. Lock the leak down and the hand moves back.

### Try it in a minute

1. **Simulate breach** sends 500 fake leaked records through the pipeline.
2. **Fix the worst leak** opens the one critical incident: an admin's cloud key.
3. **Request approval for all 4** as the Analyst.
4. **Continue as Approver**, then **Approve and run all 4**.
5. **See where the clock is now**, then read what happened in the **Audit log**.

![Incident detail](docs/incident.png)

![A failed action that can be retried](docs/containment.png)

## Architecture

```mermaid
flowchart LR
  subgraph Input
    F[Synthetic feed]
    C[CSV import]
  end
  subgraph Domain["Pure functions, src/lib/domain"]
    V[Validate] --> N[Normalise] --> H[Mask and HMAC] --> M[Match] --> E[Enrich] --> D[Dedup key]
    S[Score]
    R[Recommend containment]
  end
  subgraph Services["Transactions and permissions, src/lib/services"]
    I[Ingest]
    K[Containment]
  end
  F --> I
  C --> I
  I --> V
  D --> I
  I --> S --> R
  I --> DB[(PostgreSQL)]
  UI[Next.js pages and Server Actions] --> I
  UI --> K
  K --> X[Simulated connectors]
  K --> DB
  DB --> UI
```

- **`src/lib/domain`** has no database, clock or framework imports, so the rules can be tested and explained on their own.
- **`src/lib/services`** owns transactions and permission checks.
- **`src/app`** renders pages and turns form posts into service calls.

### Decisions worth knowing

- **HMAC, not a plain hash.** Leaked passwords are guessable. Without the key, a stolen table of SHA-256 hashes could be reversed with a wordlist.
- **The secret never leaves the pipeline function.** Its output type has no field for it, and a test searches the stored records, incidents and audit log for every secret in the feed.
- **Other people's data is dropped.** Records that match no asset keep only their domain, such as `*@globex.example`.
- **Safe to repeat.** Raw records are unique by source and record id, and incidents by dedup key. Source count and dates are recomputed from evidence, so arrival order doesn't matter.
- **Approval is enforced three times.** In the service, in the four-eyes rule, and in database CHECK constraints that refuse to run an unapproved or self-approved action.
- **Slow connectors hold no locks.** An action is claimed in one transaction, the connector runs outside it, and a second transaction records the result.
- **The audit log is append-only.** A trigger rejects UPDATE and DELETE. Only "Reset demo" clears it, using TRUNCATE.

## Scoring

| Factor | Max | Points |
| --- | --- | --- |
| Privilege | 40 | admin 40, privileged 25, standard 10 |
| Service criticality | 25 | critical 25, high 18, medium 10, low 5 |
| Freshness | 20 | 7 days or less 20, 30 days 14, 1 year 8, older 5 |
| Still usable | 15 | 15 if MFA is off or the credential is unchanged since the leak, otherwise 0 |

Severity: critical 80 and up, high 60 to 79, medium 35 to 59, low under 35.

An account that isn't in the directory scores as standard privilege, but is assumed usable. An unrecognised service scores as low. Both reasons appear in the breakdown.

## Containment

```mermaid
stateDiagram-v2
  [*] --> recommended
  recommended --> pending_approval: analyst requests
  pending_approval --> recommended: approver rejects
  pending_approval --> executing: approver or policy allows
  executing --> succeeded
  executing --> failed
  failed --> executing: retry
```

With automatic containment on, new non-critical incidents run without waiting. Critical ones always need a person. Sessions on the VPN fail to close on the first attempt **on purpose**, so the failure and retry path can be shown.

## Run it locally

You need Node.js 22 or later. No database is required: without `DATABASE_URL` the app uses embedded PGlite, for development only.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000 and choose **Simulate breach**.

| Command | Purpose |
| --- | --- |
| `npm run check` | Lint, type check, tests and production build |
| `npm test` | Tests on in-memory Postgres |
| `npm run db:migrate` | Apply migrations and seed `DATABASE_URL` |
| `npm run db:generate` | Create a migration after changing the schema |

## Deploy to Vercel

1. Import the repository in Vercel.
2. Add a PostgreSQL database. Neon from the Vercel Marketplace sets `DATABASE_URL` for you.
3. Add `LEAKGUARD_HMAC_KEY`. Generate one with `openssl rand -hex 32`.
4. Deploy. The `vercel-build` script migrates and seeds the database, then builds.

If either variable is missing, the site says which one instead of failing.

## What is simulated

- The breach feed, company, people and services
- All four containment connectors ([`connectors.ts`](src/lib/services/connectors.ts))
- Sign-in. The Analyst and Approver switch is **demo authentication**: anyone can change it. Permissions are still checked on the server.

## Limitations

- One shared workspace. Everyone using a deployment sees the same data, and anyone can reset it.
- No rate limiting on the public demo.
- Freshness is scored when evidence arrives and is not recalculated as days pass.
- Watchlist entries added later don't match older records, because unmatched records were redacted.
- Containment doesn't change the directory, since no real system was changed.
- Changing `LEAKGUARD_HMAC_KEY` changes every fingerprint, so old and new sightings of one secret would no longer merge.
- Imports accept reserved domains only, to keep real breach data out.
