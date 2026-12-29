Feature: Audit history

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
    And the following households:
      | alias       | name     |
      | Household 1 | Novákovi |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
    And the following tasks:
      | alias  | household   | name                  | description              | assignee | cookies | status    |
      | Task 1 | Household 1 | Polish the brass lamp | Polish lamp in the study |          |       5 | Available |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident views their recorded audit actions on the Audit tab
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 1"
    And "Resident 1" navigates to "/history"
    And "Resident 1" clicks "Audit"
    Then audit history displays entry with component "task" and action "Created task \"{Task 1.name}\" for 5 cookies"
    And message "Page 1 of" is displayed
    And button "Previous" is disabled

  Scenario: Selected Audit view persists in URL after page reload
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history"
    And "Resident 1" clicks "Audit"
    And reloads the page
    Then audit history list is displayed

  Scenario: Resident only sees their own audit entries and not entries of another housemate
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 1"
    And "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/history?view=audit"
    Then audit history does not display action "Created task \"{Task 1.name}\" for 5 cookies"

  Scenario: Resident paginates through more than 20 audit entries
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" has "25" audit entries in Homekeeper
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history?view=audit"
    Then message "Page 1 of" is displayed
    And audit history displays "20" entries on the current page
    And button "Previous" is disabled
    And button "Next" is displayed
    When "Resident 1" clicks "Next"
    Then message "Page 2 of" is displayed
    And button "Previous" is displayed
    When "Resident 1" clicks "Previous"
    Then message "Page 1 of" is displayed
    When "Resident 1" clicks "2"
    Then message "Page 2 of" is displayed

  Scenario: Audit history displays empty state when user has no audit entries
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And backend returns empty audit history
    When "Resident 1" navigates to "/history?view=audit"
    Then message "No audit entries yet" is displayed
    And message "When you complete or update tasks, the activity log will appear here." is displayed

  # --- Negative scenarios ---

  Scenario: Error state is shown when backend fails to load audit history and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And backend returns server error when loading audit history
    When "Resident 1" navigates to "/history?view=audit"
    Then message "Unable to load audit history." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then audit history list is displayed
