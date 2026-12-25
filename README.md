## Compose sample application
### React application with a NodeJS backend and a MySQL database

Project structure:
```
.
├── backend
│   ├── Dockerfile
│   ...
├── db
│   └── password.txt
├── compose.yaml
├── frontend
│   ├── ...
│   └── Dockerfile
└── README.md
```

[_compose.yaml_](compose.yaml)
```
services:
  backend:
    build: backend
    ports:
      - 80:80
      - 9229:9229
      - 9230:9230
    ...
  db:
    # We use a mariadb image which supports both amd64 & arm64 architecture
    image: mariadb:10.6.4-focal
    # If you really want to use MySQL, uncomment the following line
    #image: mysql:8.0.27
    ...
  frontend:
    build: frontend
    ports:
    - 3000:3000
    ...
```
The compose file defines an application with three services `frontend`, `backend` and `db`.
When deploying the application, docker compose maps port 3000 of the frontend service container to port 3000 of the host as specified in the file.
Make sure port 3000 on the host is not already being in use.

> ℹ️ **_INFO_**  
> For compatibility purpose between `AMD64` and `ARM64` architecture, we use a MariaDB as database instead of MySQL.  
> You still can use the MySQL image by uncommenting the following line in the Compose file   
> `#image: mysql:8.0.27`

## Deploy with docker compose

```
$ docker compose up -d
```

## Authentication (Google sign-in)

Residents sign in with Google through [Clerk](https://clerk.com). Google is enabled as the SSO connection in the Clerk Dashboard; the app renders its own "Continue with Google" button (`frontend/src/pages/auth/SignInPage.jsx`).

- **Frontend** — `REACT_APP_CLERK_PUBLISHABLE_KEY` (in `frontend/.env.local` as `VITE_CLERK_PUBLISHABLE_KEY` for compose). Every API call sends the Clerk session token as `Authorization: Bearer <token>`.
- **Backend** — verifies the token's signature, expiry and authorized party with `@clerk/backend` (`backend/src/logic/auth.js`). Copy `backend/.env.example` to `backend/.env.local` and set `CLERK_SECRET_KEY` (or `CLERK_JWT_KEY`). Without a key every protected endpoint answers `401`.
- **Authorization** — `requireAuth` lets only signed-in residents through; `requireSelf` limits personal data (e.g. the activity log) to its owner.

## Audit service environment

Audit records are stored exclusively by the separate `audit` service in the `audit` table. The main backend sends authenticated application actions to that service, including domain create/update/delete operations and HTTP loads not already represented by a domain audit event. It does not access the `audit` table directly. Migration `0009-remove-audit-record-table.sql` removes the obsolete `audit_record` table so there is only one audit store. The audit service must use the **same MariaDB/MySQL instance and database** as the application (`homekeeper` by default); service isolation is at the application and table-ownership level, not through a second database. In Docker Compose, all three application services use the same `db` container, while the audit service is available only on the private Compose networks at `http://audit:82` and is not published to the host.

1. Copy `audit/.env.example` to `audit/.env.local`, or simply copy the current `backend/.env.local` file to `audit/.env.local`. Their authentication variables are intentionally identical; the audit service ignores backend-only `AUDIT_SERVICE_URL` when present. `compose.yaml` loads the resulting file only for the audit service.
2. Configure the same Clerk instance in both `backend/.env.local` and `audit/.env.local`. Both services independently verify the bearer token.
3. Set at least one Clerk key in each service:
   - `CLERK_SECRET_KEY` — Clerk secret key, used to download signing keys.
   - `CLERK_JWT_KEY` — optional PEM JWT public key; use `\n` escapes on one line.
4. Set `CLERK_AUTHORIZED_PARTIES` to the comma-separated frontend origins accepted in the JWT `azp` claim, for example `http://localhost,http://localhost:3000`.
5. No audit-specific database variables are required. Compose supplies the audit service with the same `DATABASE_HOST=db`, `DATABASE_DB=homekeeper`, credentials, and password secret as the backend. For local non-container runs, if the backend has custom database variables in its env file, those can be copied unchanged to the audit env file; both services accept the same variable names.
6. `PORT` controls the audit service listener and defaults to `82`.
7. `AUDIT_SERVICE_URL` belongs to the main backend and defaults to `http://audit:82`. For non-Compose development, set it to the reachable audit service URL (for example, `http://localhost:82`).

Production provides the Clerk variables to Compose through the shell environment used by `docker compose`:

```bash
export CLERK_SECRET_KEY='sk_...'
# Alternatively provide CLERK_JWT_KEY.
export CLERK_AUTHORIZED_PARTIES='https://t1-pm-unicorn.cloud'
docker compose -f compose.prod.yaml up -d --build
```

Never commit `backend/.env.local`, `audit/.env.local`, Clerk secrets, or database credentials. The committed `.env.example` files are templates only.

### Sign-in / sign-out log

| Event | When | Endpoint |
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

Database setup scripts live in `db/schema` and are loaded once during the initial database creation.

Runtime application database changes, including the audit-service schema, all live in `db/migrations` and are executed on each DB startup by the container command. The audit-service table is created by `db/migrations/0008-audit-service-table.sql`. Existing migrations must not be changed; add a new, ordered migration for further schema changes.

To add a new migration:

1. Create a new SQL file in `db/migrations` using a numeric prefix, for example:
   ```bash
   db/migrations/0002_add_users_table.sql
   ```
2. Keep the file name ordered alphabetically so it runs in sequence.
3. Make the SQL safe to re-run, for example with `CREATE TABLE IF NOT EXISTS` or `INSERT ... ON DUPLICATE KEY UPDATE`.
4. Restart the database container:
   ```bash
   docker compose up -d --no-deps --force-recreate db
   ```

The migration runner executes all `.sql` files in `db/migrations` in alphabetical order after MariaDB is ready.

```
Creating network "react-express-mysql_default" with the default driver
Building backend
Step 1/16 : FROM node:10
 ---> aa6432763c11
...
Successfully tagged react-express-mysql_frontend:latest
WARNING: Image for service frontend was built because it did not already exist. To rebuild this image you must use `docker-compose build` or `docker-compose up --build`.
Creating react-express-mysql_db_1 ... done
Creating react-express-mysql_backend_1 ... done
Creating react-express-mysql_frontend_1 ... done
```

## Expected result

Listing containers must show containers running and the port mapping as below:
```
$ docker ps
CONTAINER ID        IMAGE                          COMMAND                  CREATED             STATUS                   PORTS                                                  NAMES
f3e1183e709e        react-express-mysql_frontend   "docker-entrypoint.s…"   8 minutes ago       Up 8 minutes             0.0.0.0:3000->3000/tcp                                 react-express-mysql_frontend_1
9422da53da76        react-express-mysql_backend    "docker-entrypoint.s…"   8 minutes ago       Up 8 minutes (healthy)   0.0.0.0:80->80/tcp, 0.0.0.0:9229-9230->9229-9230/tcp   react-express-mysql_backend_1
a434bce6d2be        mysql:8.0.19                   "docker-entrypoint.s…"   8 minutes ago       Up 8 minutes             3306/tcp, 33060/tcp                                    react-express-mysql_db_1
```

After the application starts, open `http://localhost` in your web browser. In Docker Compose, the frontend is exposed on port 80, not 3000.

If you run the React app directly with `npm start` in the `frontend` directory, it will still default to `http://localhost:3000`.

![page](./output.png)


The backend service container has the port 80 mapped to 80 on the host.
```
$ curl localhost:80
{"message":"Hello from MySQL 8.0.19"}
```

Stop and remove the containers
```
$ docker compose down
Stopping react-express-mysql_frontend_1 ... done
Stopping react-express-mysql_backend_1  ... done
Stopping react-express-mysql_db_1       ... done
Removing react-express-mysql_frontend_1 ... done
Removing react-express-mysql_backend_1  ... done
Removing react-express-mysql_db_1       ... done
Removing network react-express-mysql_default

```

## Linting

The frontend project includes a basic ESLint setup for the React app.

From the `frontend` directory, run:

```bash
npm run lint
```

To auto-fix simple issues:

```bash
npm run lint:fix
```

This checks the app source under `frontend/src` and helps catch common code-quality issues before committing.
