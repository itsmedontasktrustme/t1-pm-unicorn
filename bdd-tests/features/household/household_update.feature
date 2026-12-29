Feature: Household editing

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias        | name                 |
      | Household 1  | Novákovi             |
      | Household 1a | Dvořákovi            |
      | Household 1b | Chaloupka na venkově |
      | Household 2  | Byt Vinohrady        |
    And the following housemates:
      | alias        | household   | resident   | nickname | roles          |
      | Housemate 1  | Household 1 | Resident 1 |          | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home  | owner, manager |
      | Housemate 2  | Household 2 | Resident 1 |          | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | My Flat  | manager        |
      | Housemate 3a | Household 1 | Resident 2 |          | manager        |
      | Housemate 4  | Household 1 | Resident 3 |          |                |
    And the following constants:
      | name        | value                 |
      | tooLongName | Dům s dloouhým názvem |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner edits the household name
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" clicks "Save"
    Then households "Household 1a" exist in Homekeeper
    And household display name "{Household 1a.name}" on the "settings" page
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                     |
      | Resident 1 | household | update    | Renamed household to "{Household 1a.name}" |

  Scenario: Leading and trailing whitespace in edited household name is trimmed
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "  Dvořákovi  "
    And "Resident 1" clicks "Save"
    Then households "Household 1a" exist in Homekeeper

  Scenario: Owner edits household name to maximum allowed length
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1b.name}"
    And "Resident 1" clicks "Save"
    Then households "Household 1b" exist in Homekeeper

  Scenario: Editing the shared household name does not overwrite a housemate's private household nickname
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" clicks "Save"
    Then households "Household 1a" exist in Homekeeper
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/home"
    Then household display name "My Flat" in the menu
    And household display name "My Flat" on the "home" page
    When "Resident 2" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/home"
    Then household display name "{Household 1a.name}" in the menu
    And household display name "{Household 1a.name}" on the "home" page

  Scenario: Owner with a private household nickname sees the shared name on settings and can rename it
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    Then household display name "My Home" on the "settings" page
    And message "Shared name: {Household 1.name}" is displayed
    When "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" clicks "Save"
    Then message "Household renamed to {Household 1a.name}" is displayed
    And message "Shared name: {Household 1a.name}" is displayed
    And household display name "My Home" on the "settings" page
    And households "Household 1a" exist in Homekeeper

  Scenario: Owner cancels editing the household
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" clicks "Cancel"
    Then households "Household 1" exist in Homekeeper
    And household display name "{Household 1.name}" on the "settings" page
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario Outline: Owner cannot save invalid household name
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "<attribute>" value to "<value>"
    And "Resident 1" clicks "Save"
    Then message "<error>" is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | attribute | value         | error                                            | comment            |
      | name      |               | Please enter a household name (max 20 characters) | Empty name         |
      | name      | {tooLongName} | Please enter a household name (max 20 characters) | Name over 20 chars |

  Scenario: Owner cannot save a whitespace-only household name
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "   "
    And "Resident 1" clicks "Save"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario Outline: Owner cannot rename a household to a name they already own
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "<name>"
    And "Resident 1" clicks "Save"
    Then message "You already own a household with this name" is displayed
    And households "Household 1, Household 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | name          | comment          |
      | Byt Vinohrady | Exact duplicate  |
      | byt vinohrady | Different casing |

  Scenario: Owner cannot rename a household to a duplicate name with surrounding spaces
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "  Byt Vinohrady  "
    And "Resident 1" clicks "Save"
    Then message "You already own a household with this name" is displayed
    And households "Household 1, Household 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario Outline: Non-owner housemate cannot edit household name
    Given residents "Resident 1, <resident>" exist
    And households "Household 1" exist
    And housemates "Housemate 1, <housemate>" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/settings"
    Then button "Leave household" is displayed
    And button "Rename household" is not displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate    | comment            |
      | Resident 2 | Housemate 3a | Manager housemate  |
      | Resident 3 | Housemate 4  | Ordinary housemate |

  Scenario: Former owner sees an error when renaming a household after concurrently losing the owner role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" concurrently loses the owner role in "Household 1" to "Resident 2"
    And "Resident 1" clicks "Save"
    Then message "Only the owner can edit this household" is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails to rename a household
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And backend returns server error when renaming a household
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Rename household"
    And "Resident 1" sets household attribute "name" value to "{Household 1a.name}"
    And "Resident 1" clicks "Save"
    Then message "Something went wrong on our side. Please try again." is displayed
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper
