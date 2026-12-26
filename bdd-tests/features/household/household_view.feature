Feature: Household view

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          | description      |
      | Household 1 | Novákovi      |                  |
      | Household 2 | Byt Vinohrady |                  |
      | Household 3 | Novákovi      | Family house     |
      | Household 4 | Byt Vinohrady | Shared apartment |
    And the following housemates:
      | alias        | household   | resident   | roles          |
      | Housemate 1  | Household 1 | Resident 1 | owner, manager |
      | Housemate 2  | Household 2 | Resident 1 | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | owner, manager |
      | Housemate 4  | Household 2 | Resident 2 | owner, manager |
      | Housemate 5  | Household 1 | Resident 1 |                |
      | Housemate 6  | Household 2 | Resident 1 |                |
      | Housemate 8  | Household 3 | Resident 1 | owner, manager |
      | Housemate 9  | Household 4 | Resident 1 | owner, manager |
      | Housemate 10 | Household 3 | Resident 2 | owner, manager |
      | Housemate 11 | Household 3 | Resident 1 |                |
      | Housemate 12 | Household 3 | Resident 3 | manager        |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner of one household views its details on the home page
    Given residents "Resident 1" exist
    And households "Household 3" exist
    And housemates "Housemate 8" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "home" page is displayed
    And details of household "Household 3" are displayed
    And button "Invite housemates" is displayed

  Scenario: Housemate of one household views its details on the home page
    Given residents "Resident 1, Resident 2" exist
    And households "Household 3" exist
    And housemates "Housemate 10, Housemate 11" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "home" page is displayed
    And details of household "Household 3" are displayed
    And message "{Resident 2.nickname}" is displayed
    And button "Invite housemates" is not displayed

  Scenario: Manager (non-owner) of one household views its details on the home page
    Given residents "Resident 1, Resident 3" exist
    And households "Household 3" exist
    And housemates "Housemate 8, Housemate 12" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/home"
    Then "home" page is displayed
    And details of household "Household 3" are displayed
    And message "{Resident 1.nickname}" is displayed
    And button "Invite housemates" is not displayed

  Scenario: Household description is shown as a tooltip when choosing a household
    Given residents "Resident 1" exist
    And households "Household 3, Household 4" exist
    And housemates "Housemate 8, Housemate 9" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household "Household 3" displays description tooltip "{Household 3.description}"
    And household "Household 4" displays description tooltip "{Household 4.description}"

  Scenario: Owner of two households switches from the first household to the second
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is displayed

  Scenario: Owner of two households switches to the second household and back to the first
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is displayed

  Scenario: Owner of one household and housemate of another switches to the second household
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    And button "Invite housemates" is displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Owner of one household and housemate of another switches to the second household and back to the first
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is displayed

  Scenario: Housemate of two households switches from the first household to the second
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 3, Housemate 5, Housemate 4, Housemate 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    And button "Invite housemates" is not displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Housemate of two households switches to the second household and back to the first
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 3, Housemate 5, Housemate 4, Housemate 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Selected household persists after page reload
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    And reloads the page
    Then details of household "Household 2" are displayed

  # --- Negative scenarios ---

  Scenario: Resident without any household is redirected from home to welcome page
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "welcome" page is displayed

  Scenario: Error state is shown when backend fails to load household details and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And backend returns server error when loading household details
    When "Resident 1" navigates to "/home"
    Then message "We couldn’t load this household. Check your connection and try again." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then details of household "Household 1" are displayed
