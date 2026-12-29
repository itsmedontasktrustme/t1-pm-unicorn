Feature: Housemate creation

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
      | alias        | household   | resident   | roles          |
      | Housemate 1  | Household 1 | Resident 1 | owner, manager |
      | Housemate 2  | Household 2 | Resident 2 | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | manager        |
      | Housemate 3a | Household 1 | Resident 2 |                |
      | Housemate 4  | Household 1 | Resident 3 |                |
    And the following invitations:
      | alias        | household   | code       | alternative_code | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P | hk7k2m5p         |         +7d |
      | Invitation 2 | Household 1 | HK-4F9Q-2B | hk4f9q2b         |         -1d |
      | Invitation 3 | Household 1 | HK-9X3L-8M | hk9x3l8m         |         +7d |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | status |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 2 |       5 |                5 |      +1d |    20:00 | Done   |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident joins a household with a valid invitation code
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" clicks "Join with an invitation"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    And message "{Household 1.name}" is displayed
    And message "{Resident 1.nickname}" is displayed
    When "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And message "Welcome to {Household 1.name}!" is displayed
    And message "You’re now a housemate. Pick up a task to earn your first cookies." is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                     |
      | Resident 3 | invitation | update    | Used invitation code {Invitation 1.code}   |
      | Resident 3 | housemate  | create    | Joined with an invitation code             |

  Scenario: Resident can join using an invitation code in lowercase without dashes
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.alternative_code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    When "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And message "Welcome to {Household 1.name}!" is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                   |
      | Resident 3 | invitation | update    | Used invitation code {Invitation 1.code} |
      | Resident 3 | housemate  | create    | Joined with an invitation code           |

  Scenario: Resident cancels joining a household on the invitation preview screen
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    When "Resident 3" clicks "Not now"
    Then "welcome" page is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident who already belongs to a household joins a second household with an invitation code
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And invitation "Invitation 1" exists
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    Then message "You’re invited!" is displayed
    And message "{Household 1.name}" is displayed
    When "Resident 2" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 3a, Housemate 2" exist in Homekeeper
    And household switcher lists "Household 2" and "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                   |
      | Resident 2 | invitation | update    | Used invitation code {Invitation 1.code} |
      | Resident 2 | housemate  | create    | Joined with an invitation code           |

  Scenario: Former housemate rejoins the same household with a new invitation without roles and keeps earlier cookies
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And invitation "Invitation 3" exists
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/settings"
    And "Resident 2" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 2" clicks "Leave household"
    Then "welcome" page is displayed
    When "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 3.code}"
    And "Resident 2" clicks "Check code"
    And "Resident 2" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And the cookie total for "Resident 2" is "5"

  Scenario: Removed housemate rejoins the same household with a new invitation without roles and keeps earlier cookies
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And invitation "Invitation 3" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 2.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 2.nickname} was removed from {Household 1.name}" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 3.code}"
    And "Resident 2" clicks "Check code"
    And "Resident 2" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And the cookie total for "Resident 2" is "5"

  Scenario: Resident joins a household via invitation link query parameter
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join?code={Invitation 1.code}"
    Then message "You’re invited!" is displayed
    And message "{Household 1.name}" is displayed
    When "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                   |
      | Resident 3 | invitation | update    | Used invitation code {Invitation 1.code} |
      | Resident 3 | housemate  | create    | Joined with an invitation code           |

  # --- Negative scenarios ---

  Scenario: Resident cannot join with an unknown invitation code
    Given residents "Resident 3" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters invitation code "HK-0000-00"
    And "Resident 3" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed
    And message "Ask the owner for a new one." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot join with an expired invitation code
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 2" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 2.code}"
    And "Resident 3" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed
    And message "Ask the owner for a new one." is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot check an empty invitation code
    Given residents "Resident 3" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" clicks "Check code"
    Then message "Enter the code from your invitation." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Existing housemate cannot join their own household again
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And invitation "Invitation 1" exists
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    And "Resident 2" clicks "Join household"
    Then message "You are already a housemate of this household" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Invitation code cannot be reused after another resident has joined
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then "home" page is displayed
    When "Resident 3" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed
    And message "Ask the owner for a new one." is displayed
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                   |
      | Resident 3 | invitation | update    | Used invitation code {Invitation 1.code} |
      | Resident 3 | housemate  | create    | Joined with an invitation code           |

  Scenario: Error banner is shown when backend fails while joining a household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    And backend returns server error when joining a household
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then message "We couldn’t join the household" is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails while checking an invitation code
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    And backend returns server error when checking an invitation code
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "We couldn’t check the code" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Resident sees an error when an invitation is concurrently used before clicking Join household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    When invitation "Invitation 1" is concurrently used
    And "Resident 3" clicks "Join household"
    Then message "This invitation is invalid or has expired" is displayed
    And message "Ask the owner for a new one." is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper