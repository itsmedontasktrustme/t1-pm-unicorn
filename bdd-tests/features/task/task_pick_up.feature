Feature: Task pick up and give it back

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
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | member | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias   | household   | name             | description          | manager    | assignee   | cookies | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 1 |            |       5 | Available |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 |       5 | Assigned  |
      | Task 1b | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 2 |       5 | Assigned  |
      | Task 1c | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 1 |       5 | Assigned  |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 3 |       3 | Assigned  |
      | Task 2a | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 |            |       3 | Available |
      | Task 2b | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 2 |       3 | Assigned  |
      | Task 3  | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 | Resident 3 |       2 | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  @TC-F-US8-01 @TC-F-US8-02 @TC-US8-05 @TC-F-US8-03
  Scenario Outline: Resident picks up an available task from the task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/tasks"
    And "<resident>" clicks "Pick up" for task "Task 1"
    Then message "You picked up “Water the plants”" is displayed
    And task "<task>" exists in Homekeeper
    And task "<task>" is displayed in the task list for "Household 1"

    Examples:
      | resident   | task    | comment            |
      | Resident 3 | Task 1a | Ordinary housemate |
      | Resident 2 | Task 1b | Manager housemate  |
      | Resident 1 | Task 1c | Household owner    |

  Scenario: Resident picks up an available task from the task detail view
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    Then message "You picked up “Water the plants”" is displayed
    And task "Task 1a" exists in Homekeeper
    And task "Task 1a" is displayed in the task list for "Household 1"

  Scenario: Picked-up task moves from Available filter to Mine filter
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=available"
    And "Resident 3" clicks "Pick up" for task "Task 1"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 3" navigates to "/tasks?filter=mine"
    Then task "Task 1a" is displayed in the task list for "Household 1"

  Scenario: Confirmation dialog is displayed when assignee clicks Give back
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    And "Resident 3" clicks "Give back"
    Then message "Give this task back?" is displayed
    And message "“{Task 2.name}” becomes Available again. Anyone can pick it up, or the responsible manager can assign it." is displayed
    And button "Keep it" is displayed
    And button "Give back" is displayed

  Scenario: Assignee gives an assigned task back
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    And "Resident 3" clicks "Give back"
    And "Resident 3" confirms giving the task back
    Then message "Task given back" is displayed
    And task "Task 2a" exists in Homekeeper
    And task "Task 2a" is displayed in the task list for "Household 1"

  Scenario: Assignee cancels giving an assigned task back
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    And "Resident 3" clicks "Give back"
    Then message "Give this task back?" is displayed
    When "Resident 3" clicks "Keep it"
    Then task "Task 2" exists in Homekeeper
    And task "Task 2" is displayed in the task list for "Household 1"

  Scenario: Another housemate picks up a task after it was given back
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    And "Resident 3" clicks "Give back"
    And "Resident 3" confirms giving the task back
    And "Resident 3" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks"
    And "Resident 2" clicks "Pick up" for task "Task 2a"
    Then message "You picked up “Clean the table”" is displayed
    And task "Task 2b" exists in Homekeeper
    And task "Task 2b" is displayed in the task list for "Household 1"

  # --- Negative scenarios ---

  Scenario: Housemate cannot pick up or give back a task assigned to another housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 2"
    Then button "Pick up task" is not displayed
    And button "Give back" is not displayed
    And task "Task 2" exists in Homekeeper

  Scenario: Responsible manager cannot give back a task assigned to another housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    Then button "Give back" is not displayed
    And task "Task 2" exists in Homekeeper

  Scenario: Assignee cannot pick up or give back a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 3" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=done"
    And "Resident 3" opens task "Task 3"
    Then button "Pick up task" is not displayed
    And button "Give back" is not displayed
    And task "Task 3" exists in Homekeeper

  Scenario: Housemate sees an error when trying to pick up a task already taken by someone else
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And task "Task 1" is concurrently assigned to "Resident 2"
    And "Resident 3" clicks "Pick up" for task "Task 1"
    Then message "This task already has an assignee" is displayed
    And task "Task 1b" exists in Homekeeper
