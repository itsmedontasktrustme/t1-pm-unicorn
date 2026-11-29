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
The compose file defines an application plus a local OIDC test identity service. The `oidc-mock` service supplies selected Google-like profiles and locally signed session tokens, so local Docker sign-in never contacts Google or Clerk. It is only enabled by `REACT_APP_ENABLE_MOCK_AUTH=true` in the development compose file.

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

## Local browser tests

Run the complete local browser test setup from the repository root:

```bash
make browser-tests
```

The Makefile target builds and starts the Docker Compose stack, waits for the frontend, installs the BDD dependencies and Playwright Chromium, and runs the scenarios.

`When "Resident 1" signs in with Google`, they still clicks the real HomeKeeper button, but the click is completed by the local identity provider instead of accounts.google.com. The committed fake RSA key pair under `bdd-tests/oidc-mock/` is test-only and must never be used outside local development. Mock frontend adapters are kept under `bdd-tests/test-assets/` and mounted only by the development Compose service; application source contains no mock implementation. Set `REACT_APP_ENABLE_MOCK_AUTH` to anything other than `true` and remove the mock backend key to use real Clerk authentication.

## Authentication (Google sign-in)

Residents sign in with Google through [Clerk](https://clerk.com). Google is enabled as the SSO connection in the Clerk Dashboard; the app renders its own "Continue with Google" button (`frontend/src/pages/auth/SignInPage.jsx`).

- **Frontend** — `REACT_APP_CLERK_PUBLISHABLE_KEY` (in `frontend/.env.local` as `VITE_CLERK_PUBLISHABLE_KEY` for compose). Every API call sends the Clerk session token as `Authorization: Bearer <token>`.
- **Backend** — verifies the token's signature, expiry and authorized party with `@clerk/backend` (`backend/src/logic/auth.js`). Copy `backend/.env.example` to `backend/.env.local` and set `CLERK_SECRET_KEY` (or `CLERK_JWT_KEY`). Without a key every protected endpoint answers `401`.
- **Authorization** — `requireAuth` lets only signed-in residents through; `requireSelf` limits personal data (e.g. the activity log) to its owner.

### Sign-in / sign-out log

| Event | When | Endpoint |
| --- | --- | --- |
| `sign-in` | first time the app sees a new Clerk session after Google sign-in | `POST /api/auth/sign-in` |
| `sign-out` | the resident clicks *Sign out* on the profile page (before the session ends) | `POST /api/auth/sign-out` |

Each event is written to the backend log (stdout) and to the database: `auth_log` (user, session, IP address, user agent; one row per session and event) and `history` (component `Auth`, shown in the resident's activity log). Sessions that only expire or are revoked in Clerk are not logged as a sign-out.

## Database migrations

Database setup scripts live in `db/schema` and are loaded once during the initial database creation.

Runtime database changes live in `db/migrations` and are executed on each DB startup by the container command.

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
