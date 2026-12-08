Feature: Household selection and view

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          | description      |
      | Household 1 | Novákovi      | Family house     |
      | Household 2 | Byt Vinohrady | Shared apartment |
    And the following housemates:
      | alias       | household   | resident   | status  | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member  | owner, manager |
      | Housemate 2 | Household 2 | Resident 1 | member  | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member  | owner, manager |
      | Housemate 4 | Household 2 | Resident 2 | member  | owner, manager |
      | Housemate 5 | Household 1 | Resident 1 | member  |                |
      | Housemate 6 | Household 2 | Resident 1 | member  |                |
      | Housemate 7 | Household 1 | Resident 3 | invitee |                |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner of one household views its details on the home page
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "home" page is displayed
    And details of household "Household 1" are displayed
    And button "Invite housemates" is displayed

  Scenario: Housemate of one household views its details on the home page
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 3, Housemate 5"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "home" page is displayed
    And details of household "Household 1" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Owner of two households switches from the first household to the second
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is displayed

  Scenario: Owner of two households switches to the second household and back to the first
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is displayed

  Scenario: Owner of one household and housemate of another switches to the second household
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And household "Household 2" exists with housemates "Housemate 4, Housemate 6"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    And button "Invite housemates" is displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Owner of one household and housemate of another switches to the second household and back to the first
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And household "Household 2" exists with housemates "Housemate 4, Housemate 6"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is displayed

  Scenario: Housemate of two households switches from the first household to the second
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 3, Housemate 5"
    And household "Household 2" exists with housemates "Housemate 4, Housemate 6"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher lists "Household 1" and "Household 2"
    And details of household "Household 1" are displayed
    And button "Invite housemates" is not displayed
    When "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Housemate of two households switches to the second household and back to the first
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 3, Housemate 5"
    And household "Household 2" exists with housemates "Housemate 4, Housemate 6"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    Then details of household "Household 2" are displayed
    When "Resident 1" selects "Household 1" in the household switcher
    Then details of household "Household 1" are displayed
    And button "Invite housemates" is not displayed

  Scenario: Selected household persists after page reload
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects "Household 2" in the household switcher
    And reloads the page
    Then details of household "Household 2" are displayed

  # --- Negative scenarios ---

  Scenario: Resident without any household is redirected from home to welcome page
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then "welcome" page is displayed

  Scenario: Pending invitee cannot view household details on the home page
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 7"
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/home"
    Then "welcome" page is displayed
    And message "Pending invitation" is displayed

  Scenario: Error state is shown when backend fails to load household details
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And backend returns server error when loading household details
    When "Resident 1" navigates to "/home"
    Then message "We couldn’t load this household. Check your connection and try again." is displayed
