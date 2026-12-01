  Feature: Task creation
  
  Background:
    Given the following Google accounts:
      | alias      | name          | alternative name | email                      |
      | Resident 1 | Petr Novák    |                  | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková |                  | jane.newman@homekeeper.ci  |
    And the following households:
      | alias        | name                  | description |
      | Household 1  | Novákovi              | Family house |
      | Household 2  | Byt Vinohrady         | |
      | Household 3  | ' Dvořákovi '         | ' Holobyt edition ' |
      | Household 4  | Chaloupka na venkově  | |
      | Household 5  | Chatrč v lese         | Útulná dřevěná chatrč na okraji hlubokého smrkového lesa, kde není slyšet ruch města. V létě tu voní smůla a borůvky, v zimě praská oheň v kachlových kamnech. Ideální místo pro klidné víkendy, dlouhé procházky po lesních stezkách a večerní čtení u svíčky. |
      | Household 6  | Dům s dloouhým názvem | Dům s dlouhým názvem, který má více než dvacet znaků, aby se otestovalo chování aplikace při zadávání příliš dlouhého názvu domácnosti. |
      | Household 7  | Dům s dlhým popisem   | Dům s krátkým názvem, ale s velmi dlouhým popisem, který má více než dvě stě padesát pět znaků, aby se otestovalo chování aplikace při zadávání příliš dlouhého popisu domácnosti a ověřila se správná validace formuláře i backendu pro povolenou délku popisu. |
      | Household 8  |                       | Dům bez názvu |
      | Household 9  | '   '                 | Dům s názvem, který obsahuje pouze mezery, aby se otestovalo chování aplikace při zadávání názvu domácnosti, který je neplatný a skládá se pouze z bílých znaků. |
      | Household 10 | Novákovi              | Dům s duplicitním názvem |
    And user is on the sign-in page

    Scenario: Manager creates a task with only a name
    Given resident "Resident 1" exists
    And household "Household 1" exists with owner "Resident 1"
    And "Resident 1" is signed in
    When "Resident 1" opens the task list for "Household 1"
    And creates a task named "Take out the rubbish" with default cookies and no optional details
    Then "Take out the rubbish" appears in the task list for "Household 1"
    And the task has 1 cookie
    And the task has no assignee
    And the task is displayed with status "Available"

    Scenario: Manager creates a task with a description, due date, and cookies
    Given resident "Resident 1" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And "Resident 1" is signed in
    When "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 2"
    Then task "Task 2" is displayed in the task list for "Household 1"
    And task "Task 2" has the name "Clean the kitchen"
    And task "Task 2" has the description "Clean the worktop and sink"
    And task "Task 2" has the due date specified for "Task 2"
    And task "Task 2" has 5 cookies
    And task "Task 2" has no assignee
    And task "Task 2" is displayed with status "Available"

    Scenario: Manager creates a task assigned to another housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 2" is a member of "Household 1"
    And "Resident 1" is signed in
    When "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 3"
    Then task "Task 3" is displayed in the task list for "Household 1"
    And task "Task 3" is displayed with status "Assigned"
    And task "Task 3" is assigned to "Resident 2"

    Scenario: Manager creates a task assigned to themselves
    Given resident "Resident 1" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And "Resident 1" is signed in
    When "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 4"
    Then task "Task 4" is displayed in the task list for "Household 1"
    And task "Task 4" is displayed with status "Assigned"
    And task "Task 4" is assigned to "Resident 1"

    Scenario: Housemate sees a newly assigned task in their assigned task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 2" is a member of "Household 1"
    And "Resident 1" is signed in
    And "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 5"
    When "Resident 1" signs out
    And "Resident 2" signs in
    And "Resident 2" opens their assigned task list
    Then task "Task 5" is displayed in the assigned task list for "Resident 2"

    Scenario: Manager sees a self-assigned task in their assigned task list
    Given resident "Resident 1" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And "Resident 1" is signed in
    And "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 6"
    When "Resident 1" opens their assigned task list
    Then task "Task 6" is displayed in the assigned task list for "Resident 1"

    Scenario: Housemate sees an unassigned task in the household task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 2" is a member of "Household 1"
    And "Resident 1" is signed in
    And "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 7"
    When "Resident 1" signs out
    And "Resident 2" signs in
    And "Resident 2" opens the task list for "Household 1"
    Then task "Task 7" is displayed in the task list for "Household 1"
    And task "Task 7" is displayed with status "Available"
    And task "Task 7" has no assignee

    Scenario: Housemate sees an assigned task in the household task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 2" is a member of "Household 1"
    And "Resident 1" is signed in
    And "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 8"
    When "Resident 1" signs out
    And "Resident 2" signs in
    And "Resident 2" opens the task list for "Household 1"
    Then task "Task 8" is displayed in the task list for "Household 1"
    And task "Task 8" is displayed with status "Assigned"
    And task "Task 8" is assigned to "Resident 2"


     Scenario: Manager creates a task with all details and assigns it to a housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with owner "Resident 1"
    And resident "Resident 1" is a member of "Household 1" with roles "owner, manager"
    And resident "Resident 2" is a member of "Household 1"
    And "Resident 1" is signed in
    When "Resident 1" opens the task list for "Household 1"
    And "Resident 1" creates task "Task 9"
    Then task "Task 9" is displayed in the task list for "Household 1"
    And task "Task 9" has the name "Clean the balcony"
    And task "Task 9" has the description "Sweep the balcony floor"
    And task "Task 9" has the due date specified for "Task 9"
    And task "Task 9" has 5 cookies
    And task "Task 9" is displayed with status "Assigned"
    And task "Task 9" is assigned to "Resident 2"
    When "Resident 1" signs out
    And "Resident 2" signs in
    And "Resident 2" opens their assigned task list
    Then task "Task 9" is displayed in the assigned task list for "Resident 2"
