COMPOSE := docker compose
MOCK_COMPOSE := $(COMPOSE) -f compose.yaml -f compose.oidc-mock.yaml

.PHONY: start-mock-oidc start-google-oidc browser-tests

# Start the complete local stack with the local identity provider. No Clerk keys needed.
start-mock-oidc:
	$(MOCK_COMPOSE) up --build --remove-orphans

# Start the complete local stack with Google sign-in through Clerk.
start-google-oidc:
	@test -f frontend/.env.local || { echo "Missing frontend/.env.local; copy frontend/.env.example and set the Clerk publishable key."; exit 1; }
	@test -f backend/.env.local || { echo "Missing backend/.env.local; copy backend/.env.example and set a Clerk verification key."; exit 1; }
	@grep -Eq '^(REACT_APP_CLERK_PUBLISHABLE_KEY|VITE_CLERK_PUBLISHABLE_KEY)=[^[:space:]]+' frontend/.env.local || { echo "Set REACT_APP_CLERK_PUBLISHABLE_KEY in frontend/.env.local."; exit 1; }
	@grep -Eq '^(CLERK_SECRET_KEY|CLERK_JWT_KEY)=[^[:space:]]+' backend/.env.local || { echo "Set CLERK_SECRET_KEY or CLERK_JWT_KEY in backend/.env.local."; exit 1; }
	$(COMPOSE) -f compose.yaml up --build --remove-orphans

# Start the mocked local Docker stack and run the Cucumber/Playwright browser tests.
browser-tests:
	$(MOCK_COMPOSE) up -d --build --remove-orphans
	@i=0; until curl --silent --fail http://localhost/sign-in >/dev/null; do \
		i=$$((i + 1)); \
		if [ $$i -ge 120 ]; then $(MOCK_COMPOSE) ps; exit 1; fi; \
		sleep 1; \
	done
	cd bdd-tests && npm ci && npx playwright install chromium && npm test
