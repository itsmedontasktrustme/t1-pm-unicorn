Feature: Invitation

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
      | Housemate 2 | Household 2 | Resident 2 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following invitations:
      | alias        | household   | code         | valid_until |
      | Invitation 1 | Household 1 | ABCD-EFGH-IJ |         +7d |
      | Invitation 2 | Household 1 | HK-4F9Q-2B   |         -1d |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner creates an invitation with default validity (7 days)
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And button "Copy code" is displayed
    And an invitation exists for "Household 1" valid for 7 days

  Scenario Outline: Owner creates an invitation with boundary validity
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" sets invitation validity to "<days>" days
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And an invitation exists for "Household 1" valid for <days> days

    Examples:
      | days |
      |    1 |
      |   14 |

  Scenario: Creating a new invitation replaces the previous code
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "New code"
    Then message "The household’s current code will stop working." is displayed
    When "Resident 1" sets invitation validity to "3" days
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And the previous invitation code for "Household 1" is replaced by a new valid code
    And an invitation exists for "Household 1" valid for 3 days

  Scenario: Owner creates a new invitation when the previous one has expired
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And invitation "Invitation 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    Then message "No valid invitation code." is displayed
    When "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And an invitation exists for "Household 1" valid for 7 days

  Scenario: Owner cancels invitation creation
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Cancel"
    Then no invitation exists for "Household 1"

  # --- Negative scenarios ---

  Scenario Outline: Owner cannot create an invitation with invalid validity
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" sets invitation validity to "<days>" days
    And "Resident 1" clicks "Create invitation"
    Then message "An invitation must be valid for 1 to 14 days" is displayed
    And no invitation exists for "Household 1"

    Examples:
      | days |
      |      |
      |    0 |
      |   -1 |
      |   15 |
      |  2.5 |

  Scenario Outline: Non-owner housemate cannot create an invitation
    Given resident "Resident 1" exists
    And resident "<resident>" exists
    And household "Household 1" exists with housemates "Housemate 1, <housemate>"
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can invite residents to this household" is displayed
    And button "Invite resident" is not displayed

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |
      | Resident 3 | Housemate 4 |

  Scenario: Error banner is shown when backend fails to create an invitation
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when creating an invitation
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "We couldn’t create the invitation. Please try again." is displayed
    And no invitation exists for "Household 1"
