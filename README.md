# HomeKeeper

HomeKeeper is a React application with an Express/Node.js backend and a MariaDB database. The complete local development stack runs with Docker Compose.

## Prerequisites

- Docker with Docker Compose v2 (`docker compose`)
- `make`

The local stack uses host ports `80`, `81`, and `3306`. The mocked identity provider also uses `8080`. Make sure those ports are available before starting.

Node.js does not need to be installed on the host to run the application; the Compose services build and run their own dependencies.

## Start the complete app locally

The two new Makefile startup targets are:

| Target | Purpose |
| --- | --- |
| `make start-mock-oidc` | Start the complete app with mocked OIDC authentication; no Clerk credentials required. |
| `make start-google-oidc` | Start the complete app with real Google sign-in through Clerk; requires local Clerk credentials. |

Run either target from the repository root. Both run in the foreground so that application logs remain visible. Press `Ctrl+C` to stop the attached services.

### Option 1: mocked OIDC (recommended for local development)

```bash
make start-mock-oidc
```

This starts the frontend, backend, database, and local OIDC mock. It does not require Clerk keys, a Google account, or an external identity connection.

Open <http://localhost>. Click **Continue with Google** to sign in as the default local resident. The mock issues a locally signed Clerk-compatible token, and the frontend sends that token to the real backend and database. The mock RSA keys are test-only and must not be used outside local development.

To sign in as a different resident, select the next mock identity before clicking the button:

```bash
curl -X POST http://localhost:8080/test/next-user \
  -H 'Content-Type: application/json' \
  -d '{"sub":"oidc_jane","name":"Jane Resident","email":"jane@example.test"}'
```

The mock implementation and frontend adapters live under `bdd-tests/` and are mounted only by this startup mode.

### Option 2: real Google sign-in through Clerk

The production authentication flow uses Clerk as the OAuth/OIDC broker for Google. Configure a Clerk application with Google enabled, and allow the local frontend at `http://localhost` in that Clerk application.

First, create the two git-ignored local environment files:

```bash
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env.local
```

In `frontend/.env.local`, set the public Clerk key:

```dotenv
REACT_APP_CLERK_PUBLISHABLE_KEY=pk_test_...
```

In `backend/.env.local`, set at least one backend verification key:

```dotenv
CLERK_SECRET_KEY=sk_test_...
# Or use a Clerk JWT public key instead:
# CLERK_JWT_KEY=-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----
```

Do not put a Clerk secret key in the frontend environment file, and do not commit either `.env.local` file.

Start the real Google flow with:

```bash
make start-google-oidc
```

The target checks that the local environment files contain the required keys before starting Docker Compose. Open <http://localhost> and use **Continue with Google**; this mode contacts Clerk and Google and does not start `oidc-mock`.

## Local services

| Service | URL / port | Purpose |
| --- | --- | --- |
| `sign-in` | first time the app sees a new Clerk session after Google sign-in | `POST /api/auth/sign-in` |
| `sign-out` | the resident clicks *Sign out* on the profile page (before the session ends) | `POST /api/auth/sign-out` |

Each event is written to the backend log (stdout) and to the database: `auth_log` (user, session, IP address, user agent; one row per session and event) and `history` (component `Auth`). Sessions that only expire or are revoked in Clerk are not logged as a sign-out.

## Household invitations (HK-293)

In **People → Invitations**, the household owner can choose **Invite resident** or **New code** and generate 1–10 codes at a time. Copy a different code for each person. The panel lists every active code, newest first, with its expiration date and a Copy button. Each code lasts seven days and can be used once. Creating or using a code leaves the others valid.

The [OpenAPI specification](backend/src/schema/schema.json) describes the owner-only endpoints:

- `POST /api/households/{householdId}/invitation` accepts an optional JSON body such as `{"count": 3}`. Omitting `count` creates one code. The response lists only the newly created codes in `invitations`.
- `GET /api/households/{householdId}/invitation` returns all active codes in `invitations`, or `[]` if none remain. Both endpoints retain `invitation` for older clients (the first entry or `null`).
- Preview and join still use `GET /api/invitations/{code}` and `POST /api/invitations/join`. Only a successful join consumes the code.

Apply `db/migrations/0014-multiple-invitations.sql` before starting the updated backend, then deploy the frontend. The migration preserves the invalid status of codes replaced before the upgrade.

## Database migrations

Initial database scripts live in `db/schema`. Runtime migrations live in `db/migrations` and run in filename order when the database container starts.

Runtime application database changes, including the audit-service schema, all live in `db/migrations` and are executed on each DB startup by the container command. The audit-service table is created by `db/migrations/0008-audit-service-table.sql`. Existing migrations must not be changed; add a new, ordered migration for further schema changes.

To add a migration:

1. Create an ordered, numeric SQL filename such as `db/migrations/0006-new-feature.sql`.
2. Make the migration safe to rerun, for example with `CREATE TABLE IF NOT EXISTS` or `INSERT ... ON DUPLICATE KEY UPDATE`.
3. Restart the database container:

   ```bash
   docker compose up -d --no-deps --force-recreate db
   ```

If the stack is running in mock mode, use the mock Compose override for service-management commands:

```bash
docker compose -f compose.yaml -f compose.oidc-mock.yaml up -d --no-deps --force-recreate db
```

## Linting

From the `frontend` directory:

```bash
npm run lint
npm run lint:fix
```

The first command checks `frontend/src`; the second fixes issues that ESLint can update automatically.

![HomeKeeper](./output.png)
