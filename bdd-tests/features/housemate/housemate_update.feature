Feature: Housemate role management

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
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following tasks:
      | alias  | household   | name           | manager    | assignee   |
      | Task 1 | Household 1 | Vynést odpadky | Resident 2 | Resident 3 |
    And user is on the sign-in page
  # --- Positive scenarios ---

  Scenario: Owner grants the manager role to a housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "Tomáš Novák is now a manager" is displayed
    And resident "Resident 3" is a member of "Household 1" with roles "manager"

  Scenario: Owner removes the manager role from a housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "Jana Nováková is no longer a manager" is displayed
    And resident "Resident 2" is a member of "Household 1" with roles ""

  Scenario: Removing the manager role leaves their tasks unchanged
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "Jana Nováková is no longer a manager" is displayed
    And resident "Resident 2" is a member of "Household 1" with roles ""
    And task "Task 1" is managed by "Resident 2" and assigned to "Resident 3"

  Scenario: Owner hands over the owner role to another housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "Tomáš Novák is now the owner" is displayed
    And resident "Resident 3" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 1" is a member of "Household 1" with roles "manager"
    And message "Only the owner can change roles." is displayed

  Scenario: Owner cancels handing over the owner role
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Cancel"
    Then resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 3" is a member of "Household 1" with roles ""
  # --- Negative scenarios ---

  Scenario: Owner cannot remove manager role or give up owner role from themselves
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 1"
    Then button "Remove manager role" is disabled
    And message "The owner must always be a manager" is displayed
    And button "Give up owner role" is disabled
    And message "Hand over the owner role to another housemate first" is displayed
    And button "Leave household" is disabled
    And message "The owner cannot leave the household. Hand over the owner role or delete the household first" is displayed

  Scenario Outline: Non-owner housemate cannot change roles
    Given resident "Resident 1" exists
    And resident "<resident>" exists
    And household "Household 1" exists with housemates "Housemate 1, <housemate>"
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can change roles." is displayed
    And button "Manage" is not displayed

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |
      | Resident 3 | Housemate 4 |

  Scenario: Error banner is shown when backend fails to change a housemate role
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when changing a housemate role
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "We couldn’t change the role. Please try again." is displayed
    And resident "Resident 3" is a member of "Household 1" with roles ""
