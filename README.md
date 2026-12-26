# LeakGuard

**Know when your company's passwords leak.**

LeakGuard searches leaked records for your accounts, works out which leaks are dangerous, and helps your security team lock them down before someone signs in.

**[Open the live demo](https://hackthon-26dec.vercel.app)**

Built for BrainWave Hackathon 2026, track TRK-02: Threat Intelligence & Credential Defense

![LeakGuard's landing page, with a dial that shows how close the worst leak is to midnight](docs/landing.png)

> **All data is made up.** The leaks, the company and the people are generated, and the lockdown actions are **simulated**. No real breach data is used and no real system is touched.

## The problem

A stolen password looks like a normal sign-in, so a leak often goes unnoticed until it is used. Checking leaked records by hand is slow. The same leak also gets reposted in many places, and teams that receive hundreds of alerts stop reading them.

## What LeakGuard does about it

The demo sends in **500 leaked records and ends up with 12 incidents**, which is 97.6% less to read. Every number on screen is calculated from the database.

| The challenge asks for | What LeakGuard does |
| --- | --- |
| Match monitored domains and accounts | Matches exact domains, true subdomains, email patterns and service accounts. The lookalike `notacme.example` never matches `acme.example`. |
| Classify severity | Scores each leak from 0 to 100 and shows how the score was reached. |
| Show privilege and service context | Shows the account's role, privilege and MFA status, and every service a thief could reach with it. |
| Remove duplicate alerts | Keeps one incident per leaked credential, however many places it appears. The database enforces it. |
| Support containment | Rotates the credential, ends sessions, enforces MFA and notifies the owner. Critical leaks need a second person's approval. |

![The dashboard: 500 leaked records drawn as dots, with the 12 that matter as shapes](docs/dashboard.png)

## Try it in a minute

Short on time? [Watch the 69-second demo](docs/demo.mp4).

1. On the [live demo](https://hackthon-26dec.vercel.app), choose **Simulate breach**. If someone has already run it, choose **Reset demo** first.
2. Choose **Fix the worst leak**. It opens the one critical incident: an admin's cloud key.
3. Choose **Try the stolen cloud key** to play the thief. You get in.
4. Locking it down takes two people, and you play both. The Analyst finds leaks and asks for the fix; the Approver, such as the head of security, says yes or no. As the Analyst, choose **Request approval for all 4**. Then choose **Continue as Approver** and **Approve and run all 4**.
5. Choose **Try again as the thief**. This time you are refused.
6. Return to the dashboard. The hand has moved back from midnight, and the **Audit log** shows who did what.

Two more things to try: choose **Simulate breach** again and see that no duplicates appear, or lock down `nadia.okafor@acme.example`, where one step fails the first time on purpose. Play the thief before the retry: the password is refused, but a session that was already open still gets in.

| Incidents, worst first | One incident |
| --- | --- |
| ![The incident list](docs/incidents.png) | ![An incident where the thief got in, next to its lockdown steps](docs/incident.png) |

## How the score works

Four questions add up to 100.

| Question | Max | Points |
| --- | --- | --- |
| Who owns the account? | 40 | admin 40, privileged 25, standard 10 |
| How important is the service? | 25 | critical 25, high 18, medium 10, low 5 |
| How recent is the leak? | 20 | up to 7 days 20, 30 days 14, 1 year 8, older 5 |
| Does it still work? | 15 | 15 if MFA is off or the credential hasn't changed since the leak, otherwise 0 |

**Critical** is 80 and up, **high** 60 to 79, **medium** 35 to 59, and **low** under 35.

For example, the admin's cloud key scores 40 + 25 + 20 + 15 = **100**: it is an admin account, on cloud production, leaked this week, with MFA off.

The hand on the dashboard's dial shows the worst open score. Nine o'clock is 0 and midnight is 100, and the slice behind the hand turns red at 80. It measures danger, not time left.

If an account isn't in the directory, LeakGuard scores it as standard privilege but assumes the credential still works. An unknown service scores as low. The incident says so in both cases.

## How it works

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

| Folder | What it holds |
| --- | --- |
| `src/lib/domain` | The rules for matching, duplicates, scoring and approval. No database or framework code, so they are easy to test. |
| `src/lib/services` | Database transactions and permission checks. |
| `src/app` | Pages and the server actions behind the buttons. |

**Built with** Next.js (App Router), React, strict TypeScript, Tailwind CSS, PostgreSQL, Drizzle ORM, Zod and Vitest.

### How a leak gets locked down

```mermaid
stateDiagram-v2
  [*] --> recommended
  recommended --> pending_approval: analyst requests
  pending_approval --> recommended: approver rejects
  pending_approval --> executing: approver or policy allows
  executing --> succeeded
  executing --> failed
  failed --> executing: retry
  failed --> pending_approval: retry, if policy no longer allows it
```

An approver can switch on automatic lockdown for new leaks that aren't critical. Critical ones always wait for a person.

### Design decisions

- **HMAC, not a plain hash.** Leaked passwords are guessable. Without the key, a stolen table of SHA-256 hashes could be reversed with a wordlist.
- **The secret never leaves the pipeline function.** Its output type has no field for it, and a test searches the stored records, incidents and audit log for every secret in the feed. Passwords glued to an account or a web address, such as `mira@acme.example:password` or `https://mira:password@site`, are cut off or refused.
- **Other people's data is dropped.** Records that match no asset keep only their domain, such as `*@globex.example`.
- **Safe to repeat.** Raw records are unique by source and record id, and incidents by dedup key. Source count and dates are recomputed from evidence, so arrival order doesn't matter.
- **Approval is enforced three times.** In the service, in the four-eyes rule, and in database CHECK constraints that refuse to run an unapproved or self-approved action.
- **Slow connectors hold no locks.** An action is claimed in one transaction, the connector runs outside it, and a second transaction records the result.
- **The audit log is append-only.** A trigger rejects UPDATE and DELETE. Only "Reset demo" clears it, using TRUNCATE.

## Run it on your computer

You need Node.js 22 or later. You don't need a database: without `DATABASE_URL`, the app uses PGlite, a small Postgres that runs inside the app. It is for development only.

```bash
git clone https://github.com/satvik8954/hackthon_26dec.git
```

```bash
cd hackthon_26dec && npm install
```

```bash
npm run dev
```

Then open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm run check` | Runs lint, type check, tests and a production build |
| `npm test` | Runs the tests on in-memory Postgres |
| `npm run db:migrate` | Creates or updates the tables in `DATABASE_URL` and adds the starting data |
| `npm run db:generate` | Creates a migration after a schema change |

The tests cover lookalike domains, normalization, duplicates, score boundaries, approval rules and masking.

## Deploy to Vercel

1. Import the repository in Vercel.
2. Add a PostgreSQL database. Neon from the Vercel Marketplace sets `DATABASE_URL` for you.
3. Add `LEAKGUARD_HMAC_KEY`, a long random value. You can make one with `openssl rand -hex 32`.
4. Deploy. The build sets up the database by itself.

If a variable is missing, the site tells you which one.

## What is simulated

- The leaked records, the company, its people and its services.
- All four lockdown actions, in [`connectors.ts`](src/lib/services/connectors.ts).
- Sign-in. Switching between Analyst and Approver is **demo authentication**, so anyone can do it. The server still checks what each role may do.

Playing the thief is simulated too. No sign-in is attempted: `src/lib/domain/thief.ts` works out the answer from which lockdown steps have really finished.

The matching, duplicate removal, scoring, approval rules, retries and audit log are real.

## Limitations

- One shared workspace. Everyone using a deployment sees the same data, and anyone can reset it.
- No rate limiting on the public demo.
- If someone's password is part of their account name, such as `mira` for `mira@acme.example`, that text is still visible in the name.
- Freshness is scored when evidence arrives and is not recalculated as days pass.
- Watchlist entries added later don't match older records, because unmatched records were redacted.
- Containment doesn't change the directory, since no real system was changed.
- Changing `LEAKGUARD_HMAC_KEY` changes every fingerprint, so old and new sightings of one secret would no longer merge.
- Imports accept reserved domains only, to keep real breach data out.
