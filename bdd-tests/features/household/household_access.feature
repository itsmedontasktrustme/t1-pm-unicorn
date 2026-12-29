Feature: Household access isolation and cross-household permissions

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 |                |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | status    |
      | Task 1 | Household 1 | Water the plants | Water all the plants |            |       5 | Available |
      | Task 2 | Household 2 | Clean the table  | Wipe after dinner    |            |       5 | Available |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Manager permissions apply only to the household where the resident holds the manager role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2, Housemate 3" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    Then message "{Task 1.name}" is displayed
    And button "+ Create task" is not displayed
    When "Resident 2" opens task "Task 1"
    Then button "Edit task" is not displayed
    And button "Delete task" is not displayed
    And button "Assign" is not displayed
    When "Resident 2" selects "Household 2" in the household switcher
    And "Resident 2" navigates to "/tasks"
    Then button "+ Create task" is displayed
    When "Resident 2" opens task "Task 2"
    Then button "Edit task" is displayed
    And button "Delete task" is displayed
    And button "Assign" is displayed
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Resident cannot access another household they do not belong to via API
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 2" is signed in
    When "Resident 2" requests household "Household 1" via API
    Then API response status is "403"
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot create a task in a household they do not belong to via API
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 2" is signed in
    When "Resident 2" creates task "Task 1" in "Household 1" via API
    Then API response status is "403"
    And tasks "Task 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Unauthenticated API request to a household endpoint is rejected with 401
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    When unauthenticated user requests household "Household 1" via API
    Then API response status is "401"
    And no domain audit records exist in Homekeeper

  Scenario: Requesting a non-existent household via API returns 403 without leaking existence
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" requests non-existent household via API
    Then API response status is "403"
    And no domain audit records exist in Homekeeper

  Scenario: Non-owner housemate cannot rename or delete household or manage roles/members via API
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 2" is signed in
    When "Resident 2" renames household "Household 1" to "Hacked" via API
    Then API response status is "403"
    When "Resident 2" deletes household "Household 1" via API
    Then API response status is "403"
    When "Resident 2" sends role change "grant-manager" for resident "Resident 2" in "Household 1" via API
    Then API response status is "403"
    When "Resident 2" removes resident "Resident 1" from "Household 1" via API
    Then API response status is "403"
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Owner cannot leave, remove themselves, or delete account with other housemates via API
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    When "Resident 1" leaves household "Household 1" via API
    Then API response status is "409"
    When "Resident 1" removes resident "Resident 1" from "Household 1" via API
    Then API response status is "409"
    When "Resident 1" deletes account via API
    Then API response status is "409"
    And housemates "Housemate 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot read another resident's audit history via API
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 2" is signed in
    When "Resident 2" requests audit history of "Resident 1" via API
    Then API response status is "403"
    And no domain audit records exist in Homekeeper
