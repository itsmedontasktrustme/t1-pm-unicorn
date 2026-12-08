Feature: Housemate removal and invitee rejection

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
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner rejects a pending invitee
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 5"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    Then message "Waiting for your answer (1)" is displayed
    When "Resident 1" clicks "Reject" for resident "Resident 3"
    Then message "Tomáš Novák was rejected" is displayed
    And housemate "Housemate 5" does not exist in Homekeeper

  Scenario: Rejected resident no longer sees pending invitation on welcome page
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 5"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Reject" for resident "Resident 3"
    And "Resident 1" signs out
    And "Resident 3" signs in with Google
    Then "welcome" page is displayed for resident "Resident 3"
    And message "Pending invitation" is not displayed

  # --- Negative scenarios ---

  Scenario: Non-owner housemate cannot reject a pending invitee
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 5"
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/people"
    Then message "Only the owner can invite residents to this household" is displayed
    And button "Reject" is not displayed
    And housemate "Housemate 5" exists in Homekeeper

  Scenario: Error toast is shown when backend fails to reject a pending invitee
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 5"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when answering an invitee
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Reject" for resident "Resident 3"
    Then message "We couldn’t save your answer. Please try again." is displayed
    And housemate "Housemate 5" exists in Homekeeper
