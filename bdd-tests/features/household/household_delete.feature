Feature: Household deletion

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
      | Housemate 2 | Household 2 | Resident 1 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P |         +7d |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | status   |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 | Assigned |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner cancels deleting a household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    Then message "Delete {Household 1.name}?" is displayed
    And message "This can’t be undone." is displayed
    And message "Its tasks and invitation code are deleted for everyone." is displayed
    And message "1 other housemate loses access. They keep their other households." is displayed
    And message "Its completed tasks and cookies disappear from everyone’s history." is displayed
    And button "Cancel" is displayed
    And button "Delete household" is displayed
    When "Resident 1" clicks "Cancel"
    Then households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Owner deletes their only household and is redirected to welcome page
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And invitation "Invitation 1" exists
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then "welcome" page is displayed
    And households "Household 1" do not exist in Homekeeper
    And tasks "Task 1" do not exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                              |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | household | delete    | Deleted household "{Household 1.name}" with 1 tasks |

  Scenario: Owner of two households deletes one household and stays in the app
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then message "{Household 1.name} was deleted" is displayed
    And households "Household 1" do not exist in Homekeeper
    And households "Household 2" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                              |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | household | delete    | Deleted household "{Household 1.name}" with 0 tasks |

  # --- Negative scenarios ---

  Scenario Outline: Owner cannot delete a household when the confirmation name does not match
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "<name>"
    And "Resident 1" clicks "Delete household"
    Then message "The household name does not match" is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | name       | comment         |
      |            | Empty name      |
      | Wrong name | Different name  |
      | novákovi   | Wrong casing    |

  Scenario Outline: Non-owner housemate cannot delete a household
    Given residents "Resident 1, <resident>" exist
    And households "Household 1" exist
    And housemates "Housemate 1, <housemate>" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/settings"
    Then button "Delete household" is not displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate   | comment            |
      | Resident 2 | Housemate 3 | Manager housemate  |
      | Resident 3 | Housemate 4 | Ordinary housemate |
