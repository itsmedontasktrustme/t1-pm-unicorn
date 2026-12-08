Feature: Housemate removal and leaving a household

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          | description  |
      | Household 1 | Novákovi      | Family house |
      | Household 2 | Byt Vinohrady |              |
    And the following housemates:
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | member | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias   | household   | name             | description          | manager    | assignee   | cookies | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 |       5 | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 1 |            |       5 | Available |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner removes a housemate from the household and their open tasks become available
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.name}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 3.name} was removed from {Household 1.name}" is displayed
    And housemate "Housemate 4" does not exist in Homekeeper
    And task "Task 1a" exists in Homekeeper

  Scenario: Owner cancels removing a housemate from the household
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.name}?" is displayed
    When "Resident 1" clicks "Cancel"
    Then housemate "Housemate 4" exists in Homekeeper

  Scenario: Housemate leaves a household from settings and their open tasks become available
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then "welcome" page is displayed
    And housemate "Housemate 4" does not exist in Homekeeper
    And task "Task 1a" exists in Homekeeper

  # --- Negative scenarios ---

  Scenario: Owner cannot leave a household from settings
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    Then button "Leave household" is disabled
    And message "The owner cannot leave the household. Hand over the owner role or delete the household first" is displayed

  Scenario: Non-owner housemate cannot remove another housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/people"
    Then button "Manage" is not displayed
    And housemate "Housemate 4" exists in Homekeeper

  Scenario: Error message is shown when backend fails to remove a housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when removing a housemate
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.name}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "We couldn’t remove the housemate. Please try again." is displayed
    And housemate "Housemate 4" exists in Homekeeper
