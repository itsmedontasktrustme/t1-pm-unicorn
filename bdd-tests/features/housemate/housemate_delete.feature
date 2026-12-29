Feature: Housemate deletion

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
      | Housemate 5 | Household 2 | Resident 3 | owner, manager |
    And the following tasks:
      | alias   | household   | name             | description          | assignee   | cookies | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants |            |       5 | Available |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner removes a housemate from the household and their open tasks become available
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 3.nickname} was removed from {Household 1.name}" is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And tasks "Task 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                  |
      | Resident 1 | task      | update    | Unassigned task "{Task 1.name}" (the assignee is no longer a housemate) |
      | Resident 1 | housemate | delete    | Removed from the household by the owner                                 |

  Scenario: Owner cancels removing a housemate from the household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Cancel"
    Then housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate leaves a household from settings and their open tasks become available
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then "welcome" page is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And tasks "Task 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                  |
      | Resident 3 | task      | update    | Unassigned task "{Task 1.name}" (the assignee is no longer a housemate) |
      | Resident 3 | housemate | delete    | Left the household                                                      |

  Scenario: Owner removes a manager from the household
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 2.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 2.nickname} was removed from {Household 1.name}" is displayed
    And housemates "Housemate 3" do not exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                  |
      | Resident 1 | housemate | delete    | Removed from the household by the owner |

  Scenario: Removed housemate immediately loses access to the household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 3.nickname} was removed from {Household 1.name}" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/home"
    Then "welcome" page is displayed

  Scenario: Manager housemate leaves a household and stays in their remaining household
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 3, Housemate 2" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/settings"
    And "Resident 2" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 2" clicks "Leave household"
    Then message "You left {Household 1.name}" is displayed
    And housemates "Housemate 3" do not exist in Homekeeper
    And housemates "Housemate 2" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action             |
      | Resident 2 | housemate | delete    | Left the household |

  Scenario: Housemate cancels leaving a household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Cancel"
    Then housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Non-owner housemate can leave a household from the housemate list
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/people"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then "welcome" page is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action             |
      | Resident 3 | housemate | delete    | Left the household |

  Scenario: Non-owner housemate with two households leaves one from the housemate list and stays in the app
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 3, Housemate 2" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/people"
    And "Resident 2" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 2" clicks "Leave household"
    Then message "You left {Household 1.name}" is displayed
    And housemates "Housemate 3" do not exist in Homekeeper
    And housemates "Housemate 2" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action             |
      | Resident 2 | housemate | delete    | Left the household |

  # --- Negative scenarios ---

  Scenario: Owner cannot leave a household from settings
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    Then button "Leave household" is disabled
    And message "The owner cannot leave the household. Hand over the owner role or delete the household first" is displayed
    And no domain audit records exist in Homekeeper

  Scenario Outline: Non-owner housemate cannot remove another housemate
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can change roles." is displayed
    And button "Manage" is not displayed
    And housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | comment            |
      | Resident 2 | Manager housemate  |
      | Resident 3 | Ordinary housemate |

  Scenario: Owner sees an error when removing a housemate who already left
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    And "Resident 3" is concurrently removed from "Household 1"
    And "Resident 1" clicks "Remove"
    Then message "This resident is no longer a housemate of this household" is displayed
    When "Resident 1" clicks "Close"
    Then message "{Resident 3.nickname}" is not displayed
    And no domain audit records exist in Homekeeper

  Scenario: Error message is shown when backend fails to remove a housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when removing a housemate
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "Something went wrong on our side. Please try again." is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error message is shown when backend fails while leaving a household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    And backend returns server error when leaving a household
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then message "Something went wrong on our side. Please try again." is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper
