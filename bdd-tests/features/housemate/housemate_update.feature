Feature: Housemate update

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
      | Household 3 | Novákovi      |
    And the following housemates:
      | alias        | household   | resident   | nickname | roles          |
      | Housemate 1  | Household 1 | Resident 1 |          | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home  | owner, manager |
      | Housemate 1b | Household 1 | Resident 1 |          | manager        |
      | Housemate 2  | Household 2 | Resident 2 |          | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 |          | manager        |
      | Housemate 3a | Household 1 | Resident 2 |          |                |
      | Housemate 4  | Household 1 | Resident 3 |          |                |
      | Housemate 4a | Household 1 | Resident 3 |          | manager        |
      | Housemate 4b | Household 1 | Resident 3 |          | owner, manager |
      | Housemate 5  | Household 3 | Resident 2 |          | owner, manager |
    And the following tasks:
      | alias  | household   | name           | assignee   |
      | Task 1 | Household 1 | Vynést odpadky | Resident 3 |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner grants the manager role to a housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "{Resident 3.nickname} is now a manager" is displayed
    And housemates "Housemate 4a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Granted the manager role |

  Scenario: Owner removes the manager role from a housemate
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 2.nickname} is no longer a manager" is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Removed the manager role |

  Scenario: Removing the manager role leaves their tasks unchanged
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 2.nickname} is no longer a manager" is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And tasks "Task 1" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Removed the manager role |

  Scenario: Owner hands over the owner role to another housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "{Resident 3.nickname} is now the owner" is displayed
    And housemates "Housemate 4b, Housemate 1b" exist in Homekeeper
    And message "Only the owner can change roles." is displayed
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                      |
      | Resident 1 | housemate | update    | Handed over the owner role, stays a manager |
      | Resident 1 | housemate | update    | Received the owner role (hand-over)         |

  Scenario: Owner cancels handing over the owner role
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Cancel"
    Then housemates "Housemate 1, Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate sets a private nickname for a household and clears it
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "{Housemate 1a.nickname}"
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1a" exist in Homekeeper
    And message "{Housemate 1a.nickname}" is displayed
    When "Resident 1" sets housemate attribute "nickname" value to ""
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1" exist in Homekeeper
    And details of household "Household 1" are displayed

  Scenario: Private household nickname is visible only to the housemate who set it
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "{Housemate 1a.nickname}"
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1a" exist in Homekeeper
    And message "{Housemate 1a.nickname}" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/home"
    Then details of household "Household 1" are displayed
    And housemates "Housemate 3" exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Owner cannot remove manager role or give up owner role from themselves
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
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
    And no domain audit records exist in Homekeeper

  Scenario Outline: Non-owner housemate cannot change roles
    Given residents "Resident 1, <resident>" exist
    And households "Household 1" exist
    And housemates "Housemate 1, <housemate>" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can change roles." is displayed
    And button "Manage" is not displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |
      | Resident 3 | Housemate 4 |

  Scenario: Error banner is shown when backend fails to change a housemate role
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when changing a housemate role
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "Something went wrong on our side. Please try again." is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Owner cannot hand over the owner role to a housemate who already owns a household with the same name
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 3" exist
    And housemates "Housemate 1, Housemate 3, Housemate 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "The new owner already owns a household with this name" is displayed
    And housemates "Housemate 1, Housemate 3" exist in Homekeeper
    And no domain audit records exist in Homekeeper
