Feature: Resident profile and nickname management

  Background:
    Given the following Google accounts:
      | alias       | name          | nickname             | email                      |
      | Resident 1  | Petr Novák    | Petr                 | peter.newman@homekeeper.ci |
      | Resident 1a | Petr Novák    | Péťa                 | peter.newman@homekeeper.ci |
      | Resident 1b | Petr Novák    | Chaloupka na venkově | peter.newman@homekeeper.ci |
      | Resident 2  | Jana Nováková | Jana                 | jane.newman@homekeeper.ci  |
      | Resident 2a | Jana Nováková | Petr                 | jane.newman@homekeeper.ci  |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 1 | manager        |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | status   |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 | Assigned |
    And the following constants:
      | name            | value                 |
      | tooLongNickname | Dům s dloouhým názvem |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident changes their nickname in their profile
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1a.nickname}"
    And "Resident 1" clicks "Save"
    Then message "{Resident 1a.nickname}" is displayed
    And residents "Resident 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action               |
      | Resident 1 | resident  | update    | Changed the nickname |

  Scenario: Leading and trailing whitespace in resident nickname is trimmed
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "  Péťa  "
    And "Resident 1" clicks "Save"
    Then message "{Resident 1a.nickname}" is displayed
    And residents "Resident 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action               |
      | Resident 1 | resident  | update    | Changed the nickname |

  Scenario: Resident sets a nickname with maximum allowed length (20 characters)
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1b.nickname}"
    And "Resident 1" clicks "Save"
    Then message "{Resident 1b.nickname}" is displayed
    And residents "Resident 1b" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action               |
      | Resident 1 | resident  | update    | Changed the nickname |

  Scenario: Two residents can have the same nickname
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/profile"
    And "Resident 2" clicks "Edit nickname"
    And "Resident 2" sets resident attribute "nickname" value to "{Resident 2a.nickname}"
    And "Resident 2" clicks "Save"
    Then residents "Resident 1, Resident 2a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action               |
      | Resident 2 | resident  | update    | Changed the nickname |

  Scenario: Other housemates see only the resident's updated nickname and never their full name or email
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1a.nickname}"
    And "Resident 1" clicks "Save"
    Then message "{Resident 1a.nickname}" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/home"
    Then message "{Resident 1a.nickname}" is displayed
    And message "{Resident 1.name}" is not displayed
    And message "{Resident 1.email}" is not displayed
    When "Resident 2" navigates to "/people"
    Then message "{Resident 1a.nickname}" is displayed
    And message "{Resident 1.name}" is not displayed
    And message "{Resident 1.email}" is not displayed
    When "Resident 2" navigates to "/tasks"
    Then message "{Resident 1a.nickname}" is displayed
    And message "{Resident 1.name}" is not displayed
    And message "{Resident 1.email}" is not displayed

  Scenario: Resident views their own full name, email, and household memberships on their profile
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    Then "profile" page is displayed for resident "Resident 1"
    And message "{Resident 1.email}" is displayed
    And message "Name and email come from your Google account. Only you see them." is displayed
    And message "Your households (2)" is displayed
    And household display name "{Household 1.name}" on the "profile" page
    And household display name "{Household 2.name}" on the "profile" page
    And message "Owner" is displayed
    And message "Manager" is displayed
    When "Resident 1" clicks "Open {Household 2.name}"
    Then "home" page is displayed
    And details of household "Household 2" are displayed
    And no domain audit records exist in Homekeeper

  Scenario: Saving an unchanged resident nickname produces no audit record
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1.nickname}"
    And "Resident 1" clicks "Save"
    Then button "Edit nickname" is displayed
    And message "{Resident 1.nickname}" is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cancels editing their nickname
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1a.nickname}"
    And "Resident 1" clicks "Cancel"
    Then message "{Resident 1.nickname}" is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario Outline: Resident cannot save an invalid nickname
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "<value>"
    And "Resident 1" clicks "Save"
    Then message "Please enter a nickname (max 20 characters)" is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | value             | comment            |
      |                   | Empty nickname     |
      | {tooLongNickname} | Over 20 characters |

  Scenario: Resident cannot save a whitespace-only nickname
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "   "
    And "Resident 1" clicks "Save"
    Then message "Please enter a nickname (max 20 characters)" is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails to update resident nickname
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And backend returns server error when updating resident nickname
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Edit nickname"
    And "Resident 1" sets resident attribute "nickname" value to "{Resident 1a.nickname}"
    And "Resident 1" clicks "Save"
    Then message "Something went wrong on our side. Please try again." is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper
