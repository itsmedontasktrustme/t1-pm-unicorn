Feature: Household deletion

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 1 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
      | Housemate 5 | Household 2 | Resident 3 |                |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P |         +7d |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | status    |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 | Assigned  |
      | Task 2 | Household 1 | Clean the table  | Wipe after dinner    |            |       5 | Available |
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
    And no invitation exists for "Household 1"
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
    When "Resident 1" navigates to "/home"
    Then details of household "Household 2" are displayed
    And households "Household 1" do not exist in Homekeeper
    And households "Household 2" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                              |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | household | delete    | Deleted household "{Household 1.name}" with 0 tasks |

  Scenario: Other housemates lose access to deleted household while keeping their other households
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2, Housemate 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then message "{Household 1.name} was deleted" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/home"
    Then details of household "Household 2" are displayed
    And message "{Household 1.name}" is not displayed
    And households "Household 1" do not exist in Homekeeper
    And households "Household 2" exist in Homekeeper

  Scenario: Invitation code of a deleted household cannot be used to join and prior audit records are retained
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 2" exist
    And invitation "Invitation 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "cookies" value to "8"
    And "Resident 1" clicks "Save changes"
    Then message "Saved" is displayed
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then "welcome" page is displayed
    And households "Household 1" do not exist in Homekeeper
    And no invitation exists for "Household 1"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed
    And message "Ask the owner for a new one." is displayed
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                              |
      | Resident 1 | task      | update    | Edited task "{Task 2.name}"                         |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | household | delete    | Deleted household "{Household 1.name}" with 1 tasks |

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
    Then button "Leave household" is displayed
    And button "Delete household" is not displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate   | comment            |
      | Resident 2 | Housemate 3 | Manager housemate  |
      | Resident 3 | Housemate 4 | Ordinary housemate |

  Scenario: Former owner sees an error when deleting a household after concurrently losing the owner role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" concurrently loses the owner role in "Household 1" to "Resident 2"
    And "Resident 1" clicks "Delete household"
    Then message "Only the owner can delete this household" is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails to delete a household
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And backend returns server error when deleting a household
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then message "Something went wrong on our side. Please try again." is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper
