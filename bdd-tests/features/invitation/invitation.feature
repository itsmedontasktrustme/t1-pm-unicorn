Feature: Invitation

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
      | Housemate 5 | Household 2 | Resident 1 | owner, manager |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P |         +7d |
      | Invitation 2 | Household 1 | HK-4F9Q-2B |         -1d |
      | Invitation 3 | Household 2 | HK-9X3L-8M |         +7d |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner creates an invitation with default validity (7 days)
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And message "Expires on" is displayed
    And button "Copy code" is displayed
    And invitations "Invitation 1" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                   |
      | Resident 1 | invitation | create    | Created invitation code *, valid 7 days  |

  Scenario: Creating a new invitation keeps the previous code valid
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "New code"
    Then message "Existing codes stay valid." is displayed
    When "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And "Household 1" has a new valid invitation code and invitation "Invitation 1" is still valid
    When "Resident 1" clicks "Done"
    Then message "{Invitation 1.code}" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                    |
      | Resident 1 | invitation | create    | Created invitation code *, valid 7 days   |
      | Resident 3 | invitation | update    | Used invitation code {Invitation 1.code}  |
      | Resident 3 | housemate  | create    | Joined with an invitation code            |

  Scenario: Owner creates a new invitation when the previous one has expired
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And invitation "Invitation 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    Then message "No valid invitation code." is displayed
    When "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And invitations "Invitation 1" exist in Homekeeper
    And expired invitation "Invitation 2" still exists in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                  |
      | Resident 1 | invitation | create    | Created invitation code *, valid 7 days |

  Scenario: Owner of two households creates independent invitations for each household
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And invitations "Invitation 1" exist in Homekeeper
    When "Resident 1" clicks "Done"
    And "Resident 1" selects "Household 2" in the household switcher
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "Invitation ready" is displayed
    And invitations "Invitation 1, Invitation 3" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component  | operation | action                                  |
      | Resident 1 | invitation | create    | Created invitation code *, valid 7 days |
      | Resident 1 | invitation | create    | Created invitation code *, valid 7 days |

  Scenario: Owner cancels invitation creation
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Cancel"
    Then no invitation exists for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario: Valid invitation created by previous owner remains valid after owner role is handed over
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And invitation "Invitation 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Hand over owner role"
    And "Resident 1" clicks "Hand over"
    Then message "Only the owner can invite residents to this household" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/people"
    Then message "{Invitation 1.code}" is displayed
    When "Resident 2" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then "home" page is displayed
    And housemates "Housemate 4" exist in Homekeeper

  # --- Negative scenarios ---

  Scenario Outline: Non-owner housemate cannot create an invitation
    Given residents "Resident 1, <resident>" exist
    And households "Household 1" exist
    And housemates "Housemate 1, <housemate>" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can invite residents to this household" is displayed
    And button "Invite resident" is not displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |
      | Resident 3 | Housemate 4 |

  Scenario: Error banner is shown when backend fails to create an invitation
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when creating an invitation
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" clicks "Create invitation"
    Then message "We couldn’t create the invitation. Please try again." is displayed
    And no invitation exists for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario: Former owner sees an error when creating an invitation after concurrently losing the owner role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Invite resident"
    And "Resident 1" concurrently loses the owner role in "Household 1" to "Resident 2"
    And "Resident 1" clicks "Create invitation"
    Then message "Only the owner can invite residents to this household" is displayed
    And no invitation exists for "Household 1"
    And no domain audit records exist in Homekeeper
