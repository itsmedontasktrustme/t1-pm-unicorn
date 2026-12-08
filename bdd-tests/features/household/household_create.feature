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
      | Household 6  | Dům s dloouhým názvem | Dům s dlouhým názvem, který má více než dvacet znaků, aby se otestovalo chování aplikace při zadávání příliš dlouhého názvu domácnosti.                                                                                                                          |
      | Household 7  | Dům s dlhým popisem   | Dům s krátkým názvem, ale s velmi dlouhým popisem, který má více než dvě stě padesát pět znaků, aby se otestovalo chování aplikace při zadávání příliš dlouhého popisu domácnosti a ověřila se správná validace formuláře i backendu pro povolenou délku popisu. |
      | Household 8  |                       | Dům bez názvu                                                                                                                                                                                                                                                    |
      | Household 9  | '   '                 | Dům s názvem, který obsahuje pouze mezery, aby se otestovalo chování aplikace při zadávání názvu domácnosti, který je neplatný a skládá se pouze z bílých znaků.                                                                                                 |
      | Household 10 | Novákovi              | Dům s duplicitním názvem                                                                                                                                                                                                                                         |
    And the following housemates:
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident creates their first household with name and description
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" clicks "Create a household"
    And "Resident 1" creates household "Household 1"
    Then "home" page is displayed
    And message "{Household 1.name} is ready!" is displayed
    And household "Household 1" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"

  Scenario: Resident creates a household without description
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 2"
    Then "home" page is displayed
    And message "{Household 2.name} is ready!" is displayed
    And household "Household 2" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 2" with roles "owner, manager"

  Scenario: Leading and trailing whitespace in household name and description is trimmed
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 3"
    Then "home" page is displayed
    And household "Household 3" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 3" with roles "owner, manager"

  Scenario: Resident creates a household with maximum allowed name length
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 4"
    Then "home" page is displayed
    And household "Household 4" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 4" with roles "owner, manager"

  Scenario: Resident creates a household with maximum allowed description length
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 5"
    Then "home" page is displayed
    And household "Household 5" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 5" with roles "owner, manager"

  Scenario: Resident who already belongs to a household creates a second household
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "+ Create or join another household"
    And "Resident 1" creates household "Household 2"
    Then "home" page is displayed
    And message "{Household 2.name} is ready!" is displayed
    And household "Household 1" exists in Homekeeper
    And household "Household 2" exists in Homekeeper
    And resident "Resident 1" is a member of "Household 2" with roles "owner, manager"
    And household switcher lists "Household 1" and "Household 2"

  # --- Negative scenarios ---

  Scenario: Resident cannot create a household with too long name
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 6"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And household "Household 6" does not exist in Homekeeper

  Scenario: Resident cannot create a household with too long description
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 7"
    Then message "The description can have at most 255 characters" is displayed
    And household "Household 7" does not exist in Homekeeper

  Scenario: Resident cannot create a household with empty name
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 8"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And household "Household 8" does not exist in Homekeeper

  Scenario: Resident cannot create a household with whitespace-only name
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" creates household "Household 9"
    Then message "Please enter a household name (max 20 characters)" is displayed
    And household "Household 9" does not exist in Homekeeper

  Scenario: Resident cannot create a household with a name that already exists
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 2" is signed in
    When "Resident 2" navigates to "/household/new"
    And "Resident 2" creates household "Household 10"
    Then message "A household with this name already exists" is displayed
    And household "Household 1" exists in Homekeeper

  Scenario: Error banner is shown when backend fails to create a household
    Given resident "Resident 1" exists
    And "Resident 1" is signed in
    And backend returns server error when creating a household
    When "Resident 1" navigates to "/household/new"
    And "Resident 1" submits household "Household 1"
    Then message "We couldn’t create the household" is displayed
    And household "Household 1" does not exist in Homekeeper