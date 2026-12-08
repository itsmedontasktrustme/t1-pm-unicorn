Feature: Housemate creation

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
      | alias       | household   | resident   | status  | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member  | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | member  | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member  | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following invitations:
      | alias        | household   | code       | alternative_code | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P | hk7k2m5p         |         +7d |
      | Invitation 2 | Household 1 | HK-4F9Q-2B | hk4f9q2b         |         -1d |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident joins a household with a valid invitation code
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" clicks "Join with an invitation"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    And message "{Household 1.name}" is displayed
    When "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And message "Welcome to {Household 1.name}!" is displayed
    And message "You’re now a housemate. Pick up a task to earn your first cookies." is displayed
    And housemate "Housemate 4" exists in Homekeeper

  Scenario: Resident can join using an invitation code in lowercase without dashes
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.alternative_code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    When "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And message "Welcome to {Household 1.name}!" is displayed
    And housemate "Housemate 4" exists in Homekeeper

  Scenario: Resident cancels joining a household on the invitation preview screen
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    When "Resident 3" clicks "Not now"
    Then "welcome" page is displayed
    And housemate "Housemate 4" does not exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Resident cannot join with an unknown invitation code
    Given resident "Resident 3" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters invitation code "HK-0000-00"
    And "Resident 3" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed

  Scenario: Resident cannot join with an expired invitation code
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 2" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 2.code}"
    And "Resident 3" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed
    And housemate "Housemate 4" does not exist in Homekeeper

  Scenario: Resident cannot check an empty invitation code
    Given resident "Resident 3" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" clicks "Check code"
    Then message "Enter the code from your invitation." is displayed

  Scenario: Existing housemate cannot join their own household again
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And invitation "Invitation 1" exists
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    And "Resident 2" clicks "Join household"
    Then message "You are already a housemate of this household" is displayed

  Scenario: Invitation code cannot be reused after another resident has joined
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    And "Resident 3" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" navigates to "/household/join"
    And "Resident 2" enters the invitation code "{Invitation 1.code}"
    And "Resident 2" clicks "Check code"
    Then message "This invitation is invalid or has expired" is displayed

  Scenario: Error banner is shown when backend fails while joining a household
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    And backend returns server error when joining a household
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then message "We couldn’t join the household" is displayed
    And housemate "Housemate 4" does not exist in Homekeeper