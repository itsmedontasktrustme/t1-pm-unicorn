# Porovnání funkční specifikace (Confluence) s BDD testovacími scénáři

> **Analyzovaná sada BDD testů:** všech **23 `.feature` souborů** v `bdd-tests/features/` (**374 scénářů**, **6 791 kroků**, 0 undefined / 0 ambiguous) + křížová kontrola všech step definitions (`bdd-tests/steps/*.js`) proti frontendu a backendu  
> **Analyzovaná dokumentace:** všech **19 souborů** funkční specifikace z `Confluence/` (z uloženého snímku dokumentace)  
> **Stav:** finální revize po dokončení všech 4 vln, doplnění koše č. 1 a vyčištění všech zjištěných chyb a race conditions v testech — **připraveno ke spuštění proti aplikaci**.

---

## 1. Shrnutí finálního stavu

- **Pokrytí specifikace:** pokryty jsou všechny funkční oblasti, **45/45 buněk `Permission Matrix.md`** (21 úkolových + 24 ne-úkolových) a **všech 33 specifikovaných chybových hlášek**.
- **Technická čistota testů:** všechny `.feature` soubory i step definitions jsou bez známých testovacích chyb a race conditions; `node --check` i `cucumber-js --dry-run` procházejí bez jediné chyby.

Zbývající rozdíly tvoří pouze **3 záměrně oddělené kategorie**:

1. **Záměrné rozpory mezi specifikací (a BDD testy) vs. aktuálním kódem aplikace (PR #24 / #25 / #27)**
   - Následující testy věrně drží dokumentaci `Confluence/` a proti aktuálnímu kódu **záměrně spadnou** jako nálezy odchylky aplikace od specifikace:
     - odstranění `household.description` a tooltipů (PR #24 — `household_create`, `household_view`, `household_update`),
     - odstranění obrazovky `/history` (PR #24 — `history_household`, `history_personal`, `history_audit`, kroky `/history` v `housemate_household_nickname`),
     - více současně aktivních pozvánek místo přepisu jediné pozvánky (PR #27 — `invitation.feature`),
     - `404 Not Found` místo `403 Forbidden` u cizí domácnosti (`BR-HH-04` — `household_access.feature`),
     - odlišný text chyb při přejmenování domácnosti (`BR-HH-11` / `BR-HH-15` — `household_update.feature`),
     - chybějící `audit()` v `households.setNickname()` (`BR-AUD-01` — `housemate_household_nickname.feature`),
     - chybějící `"Leave household"` v seznamu členů na `/people` (`US11 2a` — `housemate_delete.feature`).

2. **Procesní a UX rozdíly mezi staršími `US0–US13` a aktuální aplikací (kterou BDD testy kopírují)**
   - Popisky tlačítek (`Continue with Google`, `Create a household`, `Assign`/`Reassign`, `Pick up`, `Keep task`, `Rename household`, `/people`), 3 UI štítky stavu úkolu (`Available` / `Assigned` / `Done`) místo 2 (`TO DO` / `DONE`), chybějící potvrzovací dialog pro udělení/odebrání role manažera (`US4`), kontrola stávajícího členství až po `"Join household"` místo před náhledem (`US3`), refresh/zkrácení Google jména a e-mailu (`BR-RES-04`) a spouštění části scénářů `Leave`/`Delete account` ze `/settings`.

3. **Zbývající nepokryté okrajové a technické požadavky (nižší priorita / vhodnější pro unit & integrační testy)**
   - Technická a nefunkční pravidla auditu (`BR-AUD-02/03/04/08/09`, `BR-HIST-02`, striktní kontrola počtu bez duplicit v `BR-AUD-01`), přímé API 403 testy pro ne-vlastnické role / sebedegradaci vlastníka a souběžná ztráta role manažera u create/edit/assign, prázdné/loading/5xx stavy na `/tasks` (`A11`), seskupování/řazení úkolů (`A7`), ořezání mezer a `due time` při tvorbě úkolu (`BR-TASK-02`), zachování dat po `sign-out` (`BR-RES-03`), a přehled otevřených úkolů na `/home` (`A6`).

---

## 2. Přehled stavu podle jednotlivých souborů dokumentace

### 2.1 `Confluence/Household service.md`
- **Stav:** ✅ Pokryto (`household_*.feature`, `housemate_*.feature`, `household_access.feature` včetně `401` a `403` pro čtení i zápis cizí domácnosti). *(Proti kódu `requireMembership` vrací `404` místo `403`.)*

---

### 2.2 `Confluence/MVP Scope & Accepted scope.md`
| Oblast v dokumentu | Finální stav pokrytí |
| --- | --- |
| **A1 Google sign-in** | ✅ Plně pokryto včetně `401 Unauthorized` přes API (`household_access.feature`). |
| **A2 Roles and permissions** | ✅ Všech 45/45 buněk `Permission Matrix` pokryto v UI + `403` pro cizí domácnost (čtení i zápis) a `BR-HH-39`. Zbývají jen přímé API 403 testy pro ne-vlastnické role / sebedegradaci vlastníka a souběžná ztráta role manažera u create/edit/assign. |
| **A3 Create or join households** | ✅ Plně pokryto včetně popisu domácnosti, tooltipu, editace a kolizí názvů. |
| **A4 Invite housemates** | ✅ Pokryto včetně zamítnutí přepsaného kódu (`BR-INV-06`), kódu smazané domácnosti (`US12`) a `BR-INV-12`. Zbývá jen `Copy code`, `BR-INV-16` a kontrola expirace na kartě `/people` po návratu. |
| **A5 Profiles** | ✅ Pokryto vlastní `/profile` (jméno, e-mail, domácnosti, role, přezdívka) i `/people/:id`. Zbývá jen tooltip popisu přímo na `/profile` a prázdný/chybový stav na `/people/:id`. |
| **A6 Household dashboard** | ✅ Detail domácnosti, popis, cookies i retry na `/home` pokryty; zbývá kontrola přehledu otevřených úkolů na `/home`. |
| **A7–A9 Tasks & rewards** | ✅ Kompletní pokrytí životního cyklu úkolů, všech rolí, cookies i souběžných stavů. Zbývají drobné okraje (`Overdue and today` seskupování, `due time` při tvorbě, ořezání mezer, max hranice a `-1` na editaci). |
| **A10 Activity history** | ✅ Pokryty všechny 3 pohledy (`Household`, `Mine`, `Audit`) včetně odebraného člena a zachování auditu (`BR-AUD-07`). Zbývají technická pravidla `BR-AUD-02/03/04/08/09` a řazení od nejnovějšího v `history_audit.feature`. |
| **A11 Shared UI states** | ⚠️ Loading stavy netestovány (nevhodné pro E2E); prázdné a 5xx chybové stavy chybí v `task/*.feature` a u ukládání v profile/settings. |
| **A16 Deletion of Household** | ✅ Plně pokryto včetně zneplatnění aktivní pozvánky, souběžné ztráty role vlastníka, chyby backendu a zachování auditu (`BR-HH-65`). |

---

### 2.3 `Confluence/Permission Matrix.md`
- **Úkolové řádky (21 / 21 buněk):** ✅ všechny 3 role (`HOUSEMATE`, `MANAGER`, `OWNER`) pokryty v `task_*.feature`.
- **Ne-úkolové řádky (24 / 24 buněk):** ✅ všechny 3 role pokryty (včetně poznámky pod čarou ² u mazání účtu vlastníka i scénáře pro ne-vlastníka `Manager`).

---

### 2.4 `Confluence/Membership, tasks, cookies and history.md`
- **§1 Access, residents, households, invitations, roles, removal, deletion:** pokryty téměř všechny `BR-HH-*`, `BR-RES-*` a `BR-INV-*`. Zbývající drobnosti: `BR-RES-03` (zachování dat po `sign-out`), `BR-RES-04` (explicitní read-only kontrola jména/e-mailu), `BR-RES-05` (e-mail prefix > 20 znaků), `BR-RES-06` (PII kontrola na `/history`), `BR-HH-25` (dedikovaný test všech rolí na `/people`), `BR-HH-34` (handover nečlenovi přes API), `BR-HH-41` (zachování *vytvořených* úkolů degradovaného manažera), `BR-HH-59` (rejoin kontrola přímo na `/history`), `BR-INV-04/15/16` (expirace po návratu na `/people`, nový kód od nového vlastníka, nemožnost editace/mazání pozvánky).
- **§2 Task lifecycle & §3 Cookies:** pokryty všechny klíčové `BR-TASK-*` a `BR-CK-*`. Zbývající drobnosti: `BR-TASK-02` (ořezání mezer, `due time` při tvorbě, max hranice a `-1` na editaci), `BR-TASK-03` (backend 403 u create/edit/assign/unassign), `BR-TASK-20` (souběžný pick-up již `DONE` úkolu), `BR-TASK-31` (`+0d -1m`), `BR-TASK-34` (smazaný úkol při unassign/return), `BR-TASK-37` (explicitní absence `manager`), `BR-CK-02` (přesná shoda `completed_dt == due_dt`).
- **§4 History & §5 Audit log:** pokryty `BR-HIST-01`, `03..07`, `BR-AUD-01`, `05`, `06` (kromě řazení od nejnovějšího), `07`. Nepokryta zůstávají technická/backendová pravidla `BR-HIST-02`, `BR-AUD-02` (ostatní metadata + SHA-256 hash), `BR-AUD-03`, `BR-AUD-04` (`http` záznamy a neduplicita), `BR-AUD-08`, `BR-AUD-09`.

---

### 2.5 `Confluence/User Stories Doc.md` a `US0–US13`
| User Story | Finální stav | Poznámka |
| --- | --- | --- |
| **US0** | ✅ Pokryto | Popisek `"Continue with Google"`; refresh/zkrácení Google `name` nad rámec specifikace; zbývá `BR-RES-03` kontrola dat po odhlášení. |
| **US1** | ✅ Pokryto | Popisky `"Create a household"` / `"Rename household"`; `description` záměrně padá proti PR #24, chybové hlášky rename proti kódu. |
| **US2** | ✅ Pokryto | Route `/people`; model jediné pozvánky záměrně padá proti PR #27. |
| **US3** | ✅ Pokryto | Procesní rozdíl: Error `3a` až po `"Join household"` místo před náhledem. |
| **US4** | ✅ Pokryto | Procesní rozdíl: grant/revoke manager bez potvrzovacího kroku; zbývá handover nečlenovi přes API. |
| **US5** | ✅ Pokryto | Popisek `"+ Create task"`; zbývají drobnosti (`due time`, ořezání mezer, backend 403 u create). |
| **US6** | ✅ Pokryto | Cancel mazání `"Keep task"`; zbývají drobnosti (ořezání mezer, max hranice a `-1` u editace, backend 403 u editace). |
| **US7** | ✅ Pokryto | Popisky `"Assign"`/`"Reassign"`; zbývá backend 403 a smazaný úkol při unassign. |
| **US8** | ✅ Pokryto | Popisek `"Pick up"` v seznamu; zbývá souběžný pick-up již `DONE` úkolu. |
| **US9** | ✅ Pokryto | Zbývá jen přesná hranice `== due_dt` a smazaný úkol při return. |
| **US10** | ✅ Pokryto | Záměrně padá proti PR #24 (obrazovka `/history` odstraněna); zbývá PII kontrola na `/history` a řazení v `Audit`. |
| **US11** | ✅ Pokryto | Většina odchodů ze `/settings`; scénář odchodu z `/people` záměrně padá proti kódu. |
| **US12** | ✅ Pokryto | Plně pokryto včetně aktivní pozvánky, zachování auditu a chyby backendu. |
| **US13** | ✅ Pokryto | Pokryto z `/profile` i `/settings` včetně role `Manager`, znovupřihlášení (`BR-RES-12`) a zachování auditu (`BR-AUD-07`). |
