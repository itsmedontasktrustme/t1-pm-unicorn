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
      | Housemate 4 | Household 1 | Resident 3 | member  |                |
      | Housemate 5 | Household 1 | Resident 3 | invitee |                |
    And the following invitations:
      | alias        | household   | code       | alternative_code | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P | hk7k2m5p         |         +7d |
      | Invitation 2 | Household 1 | HK-4F9Q-2B | hk4f9q2b         |         -1d |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident joins a household with a valid invitation code and waits for owner approval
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
    Then message "Pending invitation" is displayed
    And message "Waiting for the owner" is displayed
    And housemate "Housemate 5" exists in Homekeeper
    When "Resident 3" clicks "OK"
    Then "welcome" page is displayed
    And message "Pending invitation" is displayed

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
    Then message "Pending invitation" is displayed
    And housemate "Housemate 5" exists in Homekeeper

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
    And housemate "Housemate 5" does not exist in Homekeeper

  Scenario: Owner accepts a pending invitee who then becomes a housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 5"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    Then message "Waiting for your answer (1)" is displayed
    When "Resident 1" clicks "Accept" for resident "Resident 3"
    Then message "Tomáš Novák is now a housemate" is displayed
    And resident "Resident 3" is a member of "Household 1" with roles ""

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
    And housemate "Housemate 5" does not exist in Homekeeper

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

  Scenario Outline: Non-owner housemate cannot accept a pending invitee
    Given resident "Resident 1" exists
    And resident "<resident>" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, <housemate>, Housemate 5"
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can invite residents to this household" is displayed
    And button "Accept" is not displayed

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |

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
    And housemate "Housemate 5" does not exist in Homekeeper