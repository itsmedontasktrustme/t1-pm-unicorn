# Návrh nových BDD testovacích scénářů a úprav stávajících (soulad s dokumentací Confluence)

> **Cíl:** Uvést BDD testovací sadu (`bdd-tests/features/`) do plného souladu s funkční specifikací v `Confluence/` (`Membership, tasks, cookies and history.md`, `Permission Matrix.md`, `MVP Scope & Accepted scope.md`, `Household service.md`, `User Stories Doc.md` a `US0–US13`), a to i v místech, kde aktuální implementace aplikace od specifikace odchýlila (takové testy budou záměrně padat jako nálezy nesouladu aplikace se specifikací).  
> **Podklad:** [rozdily-specifikace-vs-bdd-testy.md](./rozdily-specifikace-vs-bdd-testy.md) a historie git commitu před odstraněním popisu domácnosti (`a6ac046^`).

---

## 1. Souhrn navrhovaných změn

- **5 nových `.feature` souborů** pro zcela nepokryté oblasti specifikace (editace přezdívky rezidenta, editace názvu a popisu domácnosti, profil spolubydlícího, záložka `History → Audit`, neoprávněný přístup / izolace domácností).
- **Rekonstrukce testů popisu domácnosti (`household.description`)** z verze před commitem `a6ac046` (PR #24) v `household_create.feature`, `household_view.feature` a `household_steps.js`.
- **Úpravy a doplnění 13 stávajících `.feature` souborů** pro pokrytí chybějících business pravidel, okrajových hodnot, souběžných stavů a opravu nekonzistencí v testovacích datech.

---

## 2. Nové `.feature` soubory

### 2.1 `bdd-tests/features/resident/resident_update.feature` *(NOVÝ — US0, BR-RES-05, BR-RES-06, BR-RES-07)*
Pokrývá správu přezdívky rezidenta a soukromí osobních údajů:
- **Pozitivní scénáře:**
  1. `Resident changes their nickname in their profile` — `/profile` → `"Edit nickname"` → nová přezdívka (1–20 znaků) → uloží se do DB, zobrazí se v profilu, zapíše se audit `resident | update | Changed the nickname`.
  2. `Leading and trailing whitespace in resident nickname is trimmed` — `"  Péťa  "` → uloží se `"Péťa"`.
  3. `Resident sets nickname with maximum allowed length (20 characters)` — hranice 20 znaků.
  4. `Two residents can have the same nickname` (`BR-RES-07`) — neunikátnost přezdívky.
  5. `Other housemates see only the resident's updated nickname and never their full name or email` (`BR-RES-06`, `BR-HH-25`) — ověření na `/home`, `/people` a v seznamu úkolů (`/tasks`), že jiný člen vidí novou přezdívku a nikde nevidí Google jméno ani e-mail.
  6. `Resident cancels editing their nickname` — `Cancel` zachová původní přezdívku bez auditu.
- **Negativní scénáře:**
  7. `Scenario Outline: Resident cannot save an invalid nickname` — prázdná, jen mezery (`"   "`), 21 znaků → `"Please enter a nickname (max 20 characters)"`, beze změny v DB, bez doménového auditu.

### 2.2 `bdd-tests/features/household/household_update.feature` *(NOVÝ — US1, BR-HH-11, BR-HH-12, BR-HH-15, Permission Matrix)*
Pokrývá editaci sdíleného názvu a popisu domácnosti vlastníkem:
- **Pozitivní scénáře:**
  1. `Owner edits the household name and description` *(⚠️ očekávaný pád u `description` proti kódu po PR #24)* — změna názvu i popisu (max. 20 / 255 znaků), uložení v DB, aktualizace UI, doménový audit `household | update`.
  2. `Leading and trailing whitespace in edited household name and description is trimmed`.
  3. `Owner edits household name and description to maximum allowed lengths (20 and 255 characters)` *(⚠️ pád u `description`)*.
  4. `Owner clears the household description` *(⚠️ pád u `description`)*.
  5. `Editing the shared household name does not overwrite a housemate's private household nickname` — člen s privátní přezdívkou stále vidí svou přezdívku, člen bez přezdívky vidí nový sdílený název.
  6. `Owner cancels editing the household` — beze změny, bez auditu.
- **Negativní scénáře:**
  7. `Scenario Outline: Owner cannot save invalid household name or description` — prázdný název, jen mezery, 21 znaků (`"Please enter a household name (max 20 characters)"`); popis 256+ znaků (`"The description can have at most 255 characters"`, *⚠️ pád proti PR #24*).
  8. `Scenario Outline: Owner cannot rename a household to a name they already own` (`BR-HH-11`) — přesná shoda, jiné písmo (`novákovi`), mezery kolem (`' Novákovi '`) → `"You already own a household with this name"` *(⚠️ kód dnes vrací `"The owner already owns a household with this name"`)*.
  9. `Scenario Outline: Non-owner housemate cannot edit household name or description` (`BR-HH-15`) — Manager i běžný člen; UI tlačítko není zobrazeno + API/souběžný pokus vrací `"Only the owner can edit this household"` *(⚠️ kód dnes vrací `"Only the owner can rename a household."`)*.

### 2.3 `bdd-tests/features/housemate/housemate_profile.feature` *(NOVÝ — MVP Scope A5, BR-RES-06, BR-HH-25)*
Pokrývá profil jiného spolubydlícího (`/people/:memberId`):
- **Pozitivní scénáře:**
  1. `Housemate views another housemate's profile` — z `/people` otevře jiného člena → vidí jeho přezdívku, role, aktuálně přiřazené úkoly, posledních 5 dokončených úkolů a celkové cookies; **nevidí** celé Google jméno ani e-mail.
  2. `Owner can manage roles directly from a housemate's profile` — akce `Manage` dostupná vlastníkovi, ne běžnému členovi.
- **Negativní scénáře:**
  3. `Resident cannot view profile of a non-member of the household` — přímá URL `/people/:memberId` pro rezidenta z jiné domácnosti zobrazí chybový/not-found stav.

### 2.4 `bdd-tests/features/history/history_audit.feature` *(NOVÝ / REKONSTRUOVANÝ — BR-AUD-01 až BR-AUD-09, BR-AUD-06)*
*(⚠️ Očekávaný pád všech UI scénářů proti kódu po PR #24, kde byla stránka `/history` zrušena.)*
- **Pozitivní scénáře:**
  1. `Resident views their recorded audit actions on the Audit tab` — `/history` → `"Audit"` → záznam `task` / `Created task "..." for 5 cookies`, `"Page 1 of 1"`, `"Previous"` a `"Next"` disabled.
  2. `Selected Audit view persists in URL after page reload` (`?view=audit`).
  3. `Resident only sees their own audit entries and not entries of another housemate` (`BR-AUD-06`).
  4. `Resident paginates through more than 20 audit entries` — 25 záznamů → `"Page 1 of 2"`, 20 položek na stránku, `Next` → `"Page 2 of 2"`, `Previous` → `"Page 1 of 2"`.
  5. `Audit history displays empty state when user has no audit entries` — `"No audit entries yet"`.
- **Negativní scénáře:**
  6. `Error state is shown when backend fails to load audit history and recovers on retry`.

### 2.5 `bdd-tests/features/household/household_access.feature` *(NOVÝ — BR-HH-04, BR-HH-22)*
Pokrývá izolaci domácností a oprávnění napříč více domácnostmi:
- **Negativní / izolační scénáře:**
  1. `Resident cannot read or modify a household they do not belong to` (`BR-HH-04`) — přímý požadavek na data/úkoly cizí domácnosti je zamítnut se statusem **`403 Forbidden`** *(⚠️ očekávaný pád — kód vrací `404 Not Found`)*.
  2. `Manager permissions apply only to the household where the resident holds the manager role` (`BR-HH-22`) — `Resident 2` je `owner, manager` v `Household 2`, ale běžný člen v `Household 1` → v `Household 1` nesmí vytvářet/upravovat/mazat/přiřazovat úkoly ani vracet `DONE` úkoly; po přepnutí na `Household 2` může.

---

## 3. Rekonstrukce testů popisu domácnosti (`household.description`)

Podle git historie (`git show a6ac046^`) a specifikace (`US1`, `BR-HH-10`, `BR-HH-12`, `BR-HH-16`, `BR-HH-23`, `BR-HH-24`):

1. **`bdd-tests/features/household/household_create.feature`** *(⚠️ očekávaný pád u scénářů pracujících s popisem proti PR #24)*:
   - Obnovit sloupec `description` v `Background` tabulce `the following households:` včetně chybějících aliasů `Household 5` (přesně 255 znaků: *„Útulná dřevěná chatrč na okraji…“*) a `Household 7` (> 255 znaků: *„Dům s krátkým názvem, ale s velmi dlouhým popisem…“*).
   - Obnovit původní scénáře z verze před `a6ac046`:
     - `Resident creates their first household with name and description` (`Household 1`)
     - `Resident creates a household without description` (`Household 2`)
     - `Leading and trailing whitespace in household name and description is trimmed` (`Household 3`: `' Dvořákovi '` / `' Holobyt edition '`)
     - `Resident creates a household with maximum allowed description length` (`Household 5`, 255 znaků)
     - `Resident cannot create a household with too long description` (`Household 7` → `"The description can have at most 255 characters"`)
2. **`bdd-tests/features/household/household_view.feature`** *(⚠️ očekávaný pád proti PR #24)*:
   - Obnovit sloupec `description` (`Family house`, `Shared apartment`) a kontrolu zobrazení popisu v detailu domácnosti (`BR-HH-16`, `BR-HH-23`).
   - Přidat scénář: `Household description is shown as a tooltip when choosing a household` (`BR-HH-16`, `BR-HH-24`) — v přepínači domácností a na `/profile` se u domácnosti zobrazuje tooltip s jejím popisem.
3. **`bdd-tests/steps/household_steps.js`**:
   - Obnovit podporu `#household-description` (včetně odebrání `maxlength` při délce > 255 znaků), ukládání a ověřování `description` v DB (`INSERT` / `SELECT`) a ověření `.hk-household__description` v kroku `details of household {string} are displayed`.

---

## 4. Navrhované úpravy a doplnění stávajících `.feature` souborů

### 4.1 `resident/resident_authenticate.feature`
- **Doplnit kontrolu výchozí přezdívky (`BR-RES-05`)**: v `residents "..." exist in Homekeeper` (nebo přidáním sloupce `nickname` do `Background`) ověřit, že `Resident 1` dostane `"Petr"`, `Resident 3` bez jména dostane `"thomas.newman"` a `Resident 4` s 60znakým jednoslovným jménem dostane přezdívku zkrácenou na **20 znaků**.
- **Rozšířit scénář refresh z Google**: ověřit refresh jak změněného `name`, tak změněného `email` (nebo přidat variantu pro změnu `email`).
- **Doplnit chráněné cesty** v obou `Scenario Outline` (`Unauthenticated` i `Signed-out`): přidat `/settings`, `/household/join`, `/tasks/new`.

### 4.2 `resident/resident_delete.feature`
- **Přidat scénář mazání z profilu (`BR-RES-08`, `US13`)**: `Resident deletes their account from their profile` (navigace na `/profile` → `"Delete account"`).
- **Přidat scénář znovupřihlášení po smazání (`BR-RES-12`, `US13`)**: `Deleted resident signing in again with the same Google account gets a new empty account` — ověří nové `resident.id`, prázdný seznam domácností, uvítací zprávu `"Your account is ready"` a audit `Created on the first sign-in`.
- **Doplnit okrajové a chybové scénáře**:
  - `Resident without any household deletes their account`
  - `Resident deletes their account and sole-member household with tasks and invitation is deleted` (`Deleted household "{Household 2.name}" with 1 tasks`)
  - `Owner of multiple households with other housemates sees all blocking households` (`US13 5a`)
  - `Error banner is shown when backend fails to delete account`

### 4.3 `household/household_create.feature`
- Kromě rekonstrukce `description` (sekce 3):
  - **Rozšířit duplicitní název na `Scenario Outline` (`BR-HH-11`)**: přidat varianty `novákovi` (jiná velikost písmen) a `' Novákovi '` (mezery kolem) → `"You already own a household with this name"`.
  - **Přesunout** pozitivní scénář `Another resident can create a household with a name owned by someone else` z `# --- Negative scenarios ---` do `# --- Positive scenarios ---`.

### 4.4 `household/household_view.feature`
- Kromě rekonstrukce `description` a tooltipu (sekce 3):
  - Ověřit zobrazení **přezdívky vlastníka** v detailu domácnosti (`BR-HH-23`).
  - Přidat variantu pro **manažera (ne-vlastníka)** na `/home` (tlačítko `"Invite housemates"` není zobrazeno).
  - Doplnit kliknutí na `"Try again"` po výpadku backendu na `/home` (analogicky k `/profile` a `/history`).

### 4.5 `household/household_delete.feature`
- V `Owner deletes their only household...` doplnit ověření, že **`Invitation 1` již neexistuje / nelze použít (`BR-HH-62`)**.
- Přidat scénář: `Other housemates immediately lose access to deleted household while keeping their other households` (`BR-HH-62`, `BR-HH-63`, `BR-HH-64`).
- Přidat scénář: `Former owner cannot delete a household after concurrently losing the owner role` (`US12 5a` → `"Only the owner can delete this household"`).
- Přidat scénář: `Error banner is shown when backend fails to delete a household`.

### 4.6 `invitation/invitation.feature`
- Ponechat model jedné platné pozvánky dle specifikace (`US2`, `BR-INV-04`, `BR-INV-10`, `BR-INV-16`) — *(⚠️ scénář nahrazení starého kódu bude záměrně padat proti PR #27)*.
- **Doplnit kontrolu zobrazení data expirace** v UI u vytvořené pozvánky (`BR-INV-04`, `US2`).
- **Přidat scénář `BR-INV-15`**: `Valid invitation remains valid after owner role is handed over` — původní vlastník vytvoří pozvánku, předá vlastnictví `Resident 2`, `Resident 2` pozvánku vidí jako platnou a `Resident 3` se s ní stále připojí; původní vlastník již novou pozvánku vytvořit nemůže.
- **Přidat scénář `US2 4a` (souběžná ztráta role vlastníka)**: otevřený dialog `Invite resident` → role vlastníka souběžně předána → klik `"Create invitation"` → `"Only the owner can invite residents to this household"`.

### 4.7 `housemate/housemate_create.feature`
- V pozitivním scénáři náhledu pozvánky ověřit také **zobrazení přezdívky vlastníka**, který pozvánku vytvořil (`BR-INV-05`, `US3`), a data expirace.
- Zpřesnit kontrolu chybové hlášky `2a` na plný text ze specifikace: `"This invitation is invalid or has expired. Ask the owner for a new one."` (`BR-INV-06`, `US3 2a`).
- **Přidat scénář**: `Resident who already belongs to a household joins a second household with an invitation code` (`BR-HH-21`, `US3`).
- **Přidat scénář (`BR-HH-56`, `BR-HH-59`)**: `Former housemate rejoins the same household with a new invitation code without roles and keeps earlier completed tasks` — odebraný/odcházející manažer se znovu připojí, získá pouze roli `housemate` (bez `manager`) a jeho dřívější `DONE` úkoly/cookies se znovu započítávají.

### 4.8 `housemate/housemate_update.feature`
- **Opravit data** ve scénáři `Removing the manager role leaves their tasks unchanged` (`BR-HH-41`): přiřadit úkol přímo degradovanému manažerovi `Resident 2` (a ověřit, že jej může nadále dokončit), nikoli `Resident 3`.
- **Odstranit 2 duplicitní scénáře** pro privátní přezdívku domácnosti (plně nahrazeny v `housemate_household_nickname.feature`).
- **Přidat scénáře:**
  - `Role changes take effect immediately` (`BR-HH-35`) — po udělení role manažera vidí `Resident 3` ihned `"+ Create task"`, po odebrání jej ihned nevidí.
  - `New owner can revoke the manager role from the previous owner` (`BR-HH-34`, `US4`).
  - `Scenario Outline: Idempotent role changes are rejected` (`BR-HH-40`) — udělení role manažera existujícímu manažerovi (`"This housemate already has this role"`), odebrání role manažera běžnému členovi (`"This housemate does not have this role"`).
  - Rozšířit `Owner cannot hand over the owner role...` o **case-insensitive** shodu názvu domácnosti (`BR-HH-42`).

### 4.9 `housemate/housemate_household_nickname.feature`
- **Upravit auditní kontrolu dle `BR-AUD-01`**: ve scénářích, kde člen nastaví, změní nebo vymaže svou privátní přezdívku domácnosti (`housemate.nickname`), nahradit `And no domain audit records exist in Homekeeper` očekávaným doménovým auditním záznamem pro `component: housemate, operation: update` *(⚠️ očekávaný pád proti aktuálnímu kódu, protože `households.setNickname()` nevolá `audit()`)*.
- V `Background` ponechat `description` v souladu s rekonstrukcí v sekci 3.

### 4.10 `housemate/housemate_delete.feature`
- **Přidat scénáře:**
  - `Housemate who belongs to two households leaves one and stays in the remaining household` (`US11 2b` — zobrazí zbývající domácnost místo `/welcome`).
  - `Manager housemate leaves a household and loses their manager role` (`BR-HH-51`, `BR-HH-53`).
  - `Owner removes a manager from the household` (`BR-HH-50`, `BR-HH-53`).
  - `Housemate cancels leaving a household`.
  - `Removed housemate immediately loses access to the household` (`BR-HH-53`, `US11`).
  - `Owner sees an error when removing a housemate who already left` (`BR-HH-57`, `US11 5a` → `"This resident is no longer a housemate of this household"` + aktualizace seznamu).
  - `Ordinary housemate cannot remove another housemate` (doplnit `Scenario Outline` pro `Manager` i `Ordinary housemate`).
  - `Non-owner housemate can leave a household from the housemate list` (`US11 2a` — *⚠️ očekávaný pád proti kódu, kde je `Leave household` jen v `/settings`*).

### 4.11 `history/history_household.feature` & `history/history_personal.feature`
*(⚠️ Oba soubory zůstávají v souladu s `US10` a záměrně padají proti kódu po PR #24.)*
- **`history_household.feature`**: přidat scénář `Newly joined housemate sees tasks completed before they joined` (`BR-HIST-07`).
- **`history_personal.feature`**:
  - přidat scénář `Personal history excludes completed tasks and cookies of a deleted household` (`BR-HH-64`, `BR-HIST-06`, `US12`),
  - přidat scénář `Returned task disappears from personal history and total cookies` (`BR-CK-05`),
  - přidat ověření seskupování po dnech i v pohledu `Mine`.

### 4.12 `task/task_create.feature`, `task_edit.feature`, `task_delete.feature`
- **`task_create.feature`**:
  - přidat do `Manager cannot create a task with invalid values`: **popis 2001 znaků** (`"The description can have at most 2000 characters"`, `US5 7d`), název složený jen z mezer (`"   "`), záporné cookies (`-1`), minulý čas dnes (`+0d -1m`),
  - přidat pozitivní hraniční scénář: `name` přesně 100 znaků, `description` přesně 2000 znaků, `cookies = 100`,
  - přidat scénář souběžně odebraného řešitele při vytváření úkolu (`US5 7b` → `"A task can only be assigned to a housemate of this household"`).
- **`task_edit.feature`**:
  - přidat do `Manager cannot save a task with invalid values`: **popis 2001 znaků**, název jen z mezer (`"   "`),
  - přidat scénář `Manager edits another attribute of an overdue task while keeping its past due date unchanged` (`BR-TASK-31`),
  - přidat scénář `Housemate without the manager role cannot open the task edit form directly` (`/tasks/:id/edit`),
  - přidat scénář `Manager sees an error when saving edits to a concurrently deleted task` (`BR-TASK-34` → `"This task no longer exists"`),
  - opravit `@TC-US6-11`: úkol v `Background` přiřadit `Resident 2` (a nastavit mu `manager_id` na `Resident 2`).
- **`task_delete.feature`**:
  - přidat scénář `Manager sees an error when deleting a concurrently deleted task` (`BR-TASK-34` → `"This task no longer exists"`),
  - přidat scénář `Former manager sees an error when deleting a task after losing the manager role`.

### 4.13 `task/task_assign.feature`, `task_pick_up.feature`, `task_complete.feature`
- **`task_assign.feature`**:
  - doplnit testy pro **`unassign` (`BR-TASK-36`)**:
    - `Manager cannot remove the assignee from a completed task` (tlačítko skryto + souběžné dokončení před klikem na `"Remove assignee"` → `"A task with the status DONE cannot be unassigned"`),
    - `Housemate without the manager role cannot remove the assignee from an assigned task`,
    - `Another manager removes the assignee and the task moves from Mine to Available`,
  - doplnit test, že běžný člen nemůže přeřadit **vlastní** přiřazený úkol (`BR-TASK-23`),
  - přidat scénář `Manager sees an error when assigning a concurrently deleted task` (`BR-TASK-34`).
- **`task_pick_up.feature`**:
  - přidat souběžné převzetí z detailu úkolu (`"Pick up task"`),
  - přidat `Housemate sees an error when picking up a concurrently deleted task` (`BR-TASK-34`) a `concurrently completed task` (`US8 5a`).
- **`task_complete.feature`**:
  - přidat scénář `Returning a DONE task whose assignee left or was removed makes it Available without an assignee` (`BR-TASK-32`),
  - přidat do `Non-assignee cannot mark an assigned task as done` i **běžného člena** (ne-manažera, ne-řešitele, `BR-TASK-22`),
  - přidat souběžné scénáře pro serverové chyby:
    - `Assignee sees an error when marking a concurrently unassigned task as done` (`BR-TASK-27` / `US9 5b` → `"Assign the task before marking it as done"`),
    - `Former manager sees an error when returning a completed task after losing the manager role` (`BR-TASK-26` / `US9 4c` → `"Only a manager can return a completed task"`),
    - `Assignee sees an error when marking a concurrently deleted task as done` (`BR-TASK-34` → `"This task no longer exists"`),
  - přidat scénář izolace cookies mezi domácnostmi (`BR-CK-03`) a dokončení úkolu za `1` cookie.

---

## 5. Přehled očekávaných pádů proti aktuálnímu kódu aplikace

Po zapracování tohoto návrhu budou následující skupiny scénářů **záměrně padat proti aktuálnímu kódu**, čímž přesně odhalí všechny rozdíly aplikace oproti dokumentaci:

| Oblast | Očekávaný důvod pádu proti aktuálnímu kódu |
| --- | --- |
| `household_create.feature`, `household_view.feature`, `household_update.feature` (`description`) | Pole `household.description` a tooltip byly odstraněny v PR #24 (`0013-remove-household-description.sql`). |
| `household_update.feature` (chybové hlášky) | Kód vrací `"Only the owner can rename a household."` a `"The owner already owns a household with this name"` místo specifikovaných hlášek `BR-HH-15` / `BR-HH-11`. |
| `history_household.feature`, `history_personal.feature`, `history_audit.feature` + kroky `/history` v `housemate_household_nickname.feature` | Celá obrazovka `/history` byla z frontendu odstraněna v PR #24. |
| `invitation.feature` (nahrazení kódu) | PR #27 zavedlo více současně aktivních pozvánek, starý kód už není zneplatněn ani nezobrazuje varování `"The household’s current code will stop working."`. |
| `housemate_household_nickname.feature` (audit) | `households.setNickname()` nevolá `audit()`, takže doménový auditní záznam dle `BR-AUD-01` nevzniká. |
| `household_access.feature` (`BR-HH-04`) | `requireMembership` vrací `404 Not Found` místo specifikovaného `403 Forbidden`. |
| `housemate_delete.feature` (`Leave household` z `/people`) | Aplikace má `Leave household` pro ne-vlastníky pouze na `/settings`, nikoli v seznamu spolubydlících na `/people` (`US11 2a`). |

---

## 6. Doporučený postup realizace

1. **Vlna 1 — Nové nepokryté oblasti + rekonstrukce `description`:** `resident_update.feature`, `household_update.feature`, `household_create.feature` & `household_view.feature` (`description`), `housemate_profile.feature`, `history_audit.feature`, `household_access.feature`.
2. **Vlna 2 — Doplnění mezer v existujících doménách:** `resident_delete.feature`, `household_delete.feature`, `invitation.feature`, `housemate_create/update/delete/household_nickname.feature`, `history_*.feature`.
3. **Vlna 3 — Doplnění okrajových a souběžných scénářů u úkolů:** `task_create/edit/delete/assign/pick_up/complete.feature`.
4. **Vlna 4 — Step definitions & validace:** doplnit nové kroky (přezdívka rezidenta, přejmenování domácnosti, rekonstruovaný `description`, profil spolubydlícího, `Audit` tab, souběžné akce `is concurrently deleted` / `concurrently loses manager role`, API `403` kontrola) a ověřit `npx cucumber-js --dry-run`.
