Feature: Household creation

  Background:
    Given the following Google accounts:
      | alias      | name          | alternative name | email                      |
      | Resident 1 | Petr Novák    |                  | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková |                  | jane.newman@homekeeper.ci  |
    And the following households:
      | alias        | name                  | description                                                                                                                                                                                                                                                      |
      | Household 1  | Novákovi              | Family house                                                                                                                                                                                                                                                     |
      | Household 2  | Byt Vinohrady         |                                                                                                                                                                                                                                                                  |
      | Household 3  | ' Dvořákovi '         | ' Holobyt edition '                                                                                                                                                                                                                                              |
      | Household 4  | Chaloupka na venkově  |                                                                                                                                                                                                                                                                  |
      | Household 5  | Chatrč v lese         | Útulná dřevěná chatrč na okraji hlubokého smrkového lesa, kde není slyšet ruch města. V létě tu voní smůla a borůvky, v zimě praská oheň v kachlových kamnech. Ideální místo pro klidné víkendy, dlouhé procházky po lesních stezkách a večerní čtení u svíčky.  |
      | Household 6  | Dům s dloouhým názvem |                                                                                                                                                                                                                                                                  |
      | Household 7  | Dům s dlhým popisem   | Dům s krátkým názvem, ale s velmi dlouhým popisem, který má více než dvě stě padesát pět znaků, aby se otestovalo chování aplikace při zadávání příliš dlouhého popisu domácnosti a ověřila se správná validace formuláře i backendu pro povolenou délku popisu. |
      | Household 8  |                       |                                                                                                                                                                                                                                                                  |
      | Household 9  | '   '                 |                                                                                                                                                                                                                                                                  |
      | Household 10 | Byt Vinohrady         |                                                                                                                                                                                                                                                                  |
      | Household 11 | byt vinohrady         |                                                                                                                                                                                                                                                                  |
      | Household 12 | ' Byt Vinohrady '     |                                                                                                                                                                                                                                                                  |
    And the following housemates:
      | alias       | household    | resident   | roles          |
      | Housemate 1 | Household 1  | Resident 1 | owner, manager |
      | Housemate 2 | Household 2  | Resident 1 | owner, manager |
      | Housemate 3 | Household 3  | Resident 1 | owner, manager |
      | Housemate 4 | Household 4  | Resident 1 | owner, manager |
      | Housemate 5 | Household 5  | Resident 1 | owner, manager |
      | Housemate 6 | Household 10 | Resident 2 | owner, manager |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident creates their first household with name and description
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" clicks "Create a household"
    And "Resident 1" creates household "Household 1"
    Then "home" page is displayed
    And message "{Household 1.name} is ready!" is displayed
    And message "You’re the owner and a manager. Invite the people you live with to get started." is displayed
    And households "Household 1" exist in Homekeeper
    And housemates "Housemate 1" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                 |
      | Resident 1 | household | create    | Created household "{Household 1.name}" |
      | Resident 1 | housemate | create    | Joined as the owner and a manager      |

  Scenario: Resident creates a household without description
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 2"
    Then "home" page is displayed
    And message "{Household 2.name} is ready!" is displayed
    And message "You’re the owner and a manager. Invite the people you live with to get started." is displayed
    And households "Household 2" exist in Homekeeper
    And housemates "Housemate 2" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                 |
      | Resident 1 | household | create    | Created household "{Household 2.name}" |
      | Resident 1 | housemate | create    | Joined as the owner and a manager      |

  Scenario: Leading and trailing whitespace in household name and description is trimmed
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 3"
    Then "home" page is displayed
    And households "Household 3" exist in Homekeeper
    And housemates "Housemate 3" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                            |
      | Resident 1 | household | create    | Created household "Dvořákovi"     |
      | Resident 1 | housemate | create    | Joined as the owner and a manager |

  Scenario: Resident creates a household with maximum allowed name length
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 4"
    Then "home" page is displayed
    And households "Household 4" exist in Homekeeper
    And housemates "Housemate 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                 |
      | Resident 1 | household | create    | Created household "{Household 4.name}" |
      | Resident 1 | housemate | create    | Joined as the owner and a manager      |

  Scenario: Resident creates a household with maximum allowed description length
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 5"
    Then "home" page is displayed
    And households "Household 5" exist in Homekeeper
    And housemates "Housemate 5" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                 |
      | Resident 1 | household | create    | Created household "{Household 5.name}" |
      | Resident 1 | housemate | create    | Joined as the owner and a manager      |

  Scenario: Resident who already belongs to a household creates a second household
    Given residents "Resident 1" exist
    And households "Household 4" exist
    And housemates "Housemate 4" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "+ Create or join another household"
    And "Resident 1" creates household "Household 2"
    Then "home" page is displayed
    And message "{Household 2.name} is ready!" is displayed
    And message "You’re the owner and a manager. Invite the people you live with to get started." is displayed
    And households "Household 4, Household 2" exist in Homekeeper
    And housemates "Housemate 2" exist in Homekeeper
    And household switcher lists "Household 4" and "Household 2"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                 |
      | Resident 1 | household | create    | Created household "{Household 2.name}" |
      | Resident 1 | housemate | create    | Joined as the owner and a manager      |

  Scenario: Another resident can create a household with a name owned by someone else
    Given residents "Resident 1, Resident 2" exist
    And households "Household 2" exist
    And housemates "Housemate 2" exist
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/household/new"
    And "Resident 2" creates household "Household 10"
    Then households "Household 10" exist in Homekeeper
    And housemates "Housemate 6" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                  |
      | Resident 2 | household | create    | Created household "{Household 10.name}" |
      | Resident 2 | housemate | create    | Joined as the owner and a manager       |

  # --- Negative scenarios ---

  Scenario: Resident cannot create a household with too long name
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 6"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And households "Household 6" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot create a household with too long description
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 7"
    Then message "The description can have at most 255 characters" is displayed
    And households "Household 7" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot create a household with empty name
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 8"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And households "Household 8" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident cannot create a household with whitespace-only name
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 9"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And households "Household 9" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario Outline: Owner cannot create a second household with a name they already own
    Given residents "Resident 1" exist
    And households "Household 2" exist
    And housemates "Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" submits household "<duplicate>"
    Then message "You already own a household with this name" is displayed
    And households "Household 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | duplicate    | comment            |
      | Household 10 | Exact duplicate    |
      | Household 11 | Different casing   |
      | Household 12 | Surrounding spaces |

  Scenario: Error banner is shown when backend fails to create a household
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And backend returns server error when creating a household
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" submits household "Household 2"
    Then message "We couldn’t create the household" is displayed
    And households "Household 2" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper