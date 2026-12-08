Feature: Task creation

  Background:
    Given the following constants:
      | name            | value                                                                                                 |
      | tooLongTaskName | Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa |
    And the following Google accounts:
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
    And the following tasks:
      | alias  | household   | name                  | description                | due date | cookies | status    | assignee   |
      | Task 1 | Household 1 | Take out the rubbish  |                            |          |       1 | Available |            |
      | Task 2 | Household 1 | Clean the kitchen     | Clean the worktop and sink |      +1d |       5 | Available |            |
      | Task 3 | Household 1 | Water the plants      |                            |          |         | Assigned  | Resident 2 |
      | Task 4 | Household 1 | Vacuum the hallway    |                            |          |         | Assigned  | Resident 1 |
      | Task 5 | Household 1 | Clean the bathroom    |                            |          |         | Assigned  | Resident 2 |
      | Task 6 | Household 1 | Mop the kitchen floor |                            |          |         | Assigned  | Resident 1 |
      | Task 7 | Household 1 | Wipe the dining table |                            |          |         | Available |            |
      | Task 8 | Household 1 | Clean the windows     |                            |          |         | Assigned  | Resident 2 |
      | Task 9 | Household 1 | Clean the balcony     | Sweep the balcony floor    |      +1d |       5 | Assigned  | Resident 2 |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Manager creates a task with only a name
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    And "<resident>" navigates to "/tasks"
    When "<resident>" clicks "+ Create task"
    And "<resident>" creates task "Task 1"
    Then message "Saved" is displayed
    And task "Task 1" exists in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"

    Examples:
      | resident   |
      | Resident 1 |
      | Resident 2 |

  Scenario: Manager creates a task with a description, due date, and cookies
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 2"
    Then message "Saved" is displayed
    And task "Task 2" exists in Homekeeper
    And task "Task 2" is displayed in the task list for "Household 1"

  Scenario: Manager creates a task assigned to another housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 3"
    Then message "Saved" is displayed
    And task "Task 3" exists in Homekeeper
    And task "Task 3" is displayed in the task list for "Household 1"

  Scenario: Manager creates a task assigned to themselves
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 4"
    Then message "Saved" is displayed
    And task "Task 4" exists in Homekeeper
    And task "Task 4" is displayed in the task list for "Household 1"

  Scenario: Housemate sees a newly assigned task in their assigned task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 5"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 5" is displayed in the task list for "Household 1"

  Scenario: Manager sees a self-assigned task in their assigned task list
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 6"
    When "Resident 1" navigates to "/tasks?filter=mine"
    Then task "Task 6" is displayed in the task list for "Household 1"

  Scenario: Housemate sees an unassigned task in the household task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 7"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks"
    Then task "Task 7" is displayed in the task list for "Household 1"

  Scenario: Housemate sees an assigned task in the household task list
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 8"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks"
    Then task "Task 8" is displayed in the task list for "Household 1"

  Scenario: Manager creates a task with all details and assigns it to a housemate
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 9"
    Then message "Saved" is displayed
    And task "Task 9" exists in Homekeeper
    And task "Task 9" is displayed in the task list for "Household 1"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 9" is displayed in the task list for "Household 1"

  # --- Negative scenarios ---

  Scenario: Housemate without the manager role does not see the Create task button
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    Then button "+ Create task" is not displayed

  Scenario: Housemate without the manager role cannot open the task creation form directly
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks/new"
    Then message "Only a manager can create and edit tasks" is displayed

  Scenario Outline: Manager cannot create a task with invalid values
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "<name>"
    And "Resident 1" sets task attribute "cookies" value to "<cookies>"
    And "Resident 1" sets task attribute "due date" value to "<dueDate>"
    And "Resident 1" clicks "Create task"
    Then message "<error>" is displayed
    And message "The task was not saved." is displayed

    Examples:
      | name              | cookies | dueDate | error                                                      | comment             |
      |                   | 1       |         | Please enter a task name (max 100 characters)              | Empty task name     |
      | {tooLongTaskName} | 1       |         | Please enter a task name (max 100 characters)              | Name over 100 chars |
      | Valid task        | 0       |         | The number of cookies must be a whole number from 1 to 100 | Cookies below 1     |
      | Valid task        | 101     |         | The number of cookies must be a whole number from 1 to 100 | Cookies above 100   |
      | Valid task        | 2.5     |         | The number of cookies must be a whole number from 1 to 100 | Non-integer cookies |
      | Valid task        | 1       | -1d     | The due date can’t be in the past                          | Due date in past    |

  Scenario: Manager cancels creating a task
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "{Task 1.name}"
    And "Resident 1" clicks "Cancel"
    Then task "Task 1" does not exist in Homekeeper
