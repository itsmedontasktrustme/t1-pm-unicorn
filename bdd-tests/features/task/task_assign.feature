Feature: Task assignment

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
    And the following tasks:
      | alias  | household   | name             | description          | manager    | assignee   | cookies | status |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 |            | 5       | todo   |
      | Task 2 | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 2 | 5       | todo   |
      | Task 3 | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 1 | 3       | todo   |
      | Task 4 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 | Resident 3 | 2       | done   |
    And resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And user is on the sign-in page

  # TC-US7-06 has no agreed expected result for reassigning to the current assignee.

  @TC-F-US7-01
  Scenario: Responsible manager assigns an available task to a housemate
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 1"
    And "Resident 1" selects "Resident 2" as the assignee and confirms
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 2" as its only assignee

  @TC-F-US7-02
  Scenario: Responsible manager assigns an available task to themselves
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 1"
    And "Resident 1" selects "Resident 1" as the assignee and confirms
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 1" as its only assignee

  @TC-F-US7-03
  Scenario: Housemate sees a newly assigned task in their assigned task list
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 1"
    And "Resident 1" selects "Resident 2" as the assignee and confirms
    When "Resident 2" opens their assigned task list in their signed-in session
    Then task "Task 1" is displayed in the assigned task list for "Resident 2"

  @TC-F-US7-04
  Scenario: Another housemate replaces the previous assignee
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 2"
    And "Resident 1" selects "Resident 3" as the assignee and confirms
    Then task "Task 2" is displayed with status "Assigned"
    And task "Task 2" has "Resident 3" as its only assignee

  @TC-F-US7-05 @TC-US7-05
  Scenario: Reassignment moves the task between the housemates' assigned task lists
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 2"
    And "Resident 1" selects "Resident 3" as the assignee and confirms
    When "Resident 2" opens their assigned task list in their signed-in session
    Then task "Task 2" is absent from the assigned task list for "Resident 2"
    When "Resident 3" opens their assigned task list in their signed-in session
    Then task "Task 2" is displayed in the assigned task list for "Resident 3"

  @TC-F-US7-06
  Scenario: Responsible manager reassigns a housemate's task to themselves
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 2"
    And "Resident 1" selects "Resident 1" as the assignee and confirms
    Then task "Task 2" is displayed with status "Assigned"
    And task "Task 2" has "Resident 1" as its only assignee
    When "Resident 1" opens their assigned task list in their signed-in session
    Then task "Task 2" is displayed in the assigned task list for "Resident 1"
    When "Resident 2" opens their assigned task list in their signed-in session
    Then task "Task 2" is absent from the assigned task list for "Resident 2"

  @TC-F-US7-07
  Scenario: Responsible manager reassigns their own task to a housemate
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 3" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 3"
    And "Resident 1" selects "Resident 2" as the assignee and confirms
    Then task "Task 3" is displayed with status "Assigned"
    And task "Task 3" has "Resident 2" as its only assignee
    When "Resident 1" opens their assigned task list in their signed-in session
    Then task "Task 3" is absent from the assigned task list for "Resident 1"
    When "Resident 2" opens their assigned task list in their signed-in session
    Then task "Task 3" is displayed in the assigned task list for "Resident 2"

  @TC-F-US7-08
  Scenario: Reopened task details show the saved assignment and original task details
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And task "Task 2" has a due date of tomorrow
    And the name, description, due date, and cookie reward of task "Task 2" are recorded
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 2"
    And "Resident 1" selects "Resident 3" as the assignee and confirms
    And "Resident 1" reopens task "Task 2"
    Then task "Task 2" is displayed with status "Assigned"
    And task "Task 2" has "Resident 3" as its only assignee
    And the name, description, due date, and cookie reward of task "Task 2" match the recorded values

  @TC-US7-01
  Scenario: Responsible manager cannot assign a completed task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 4" exists
    And "Resident 1" is signed in
    When "Resident 1" submits an assignment request for task "Task 4" with assignee "Resident 2"
    Then the assignment request is rejected with "A task with the status DONE cannot be assigned"
    And task "Task 4" has "Resident 3" as its only assignee

  @TC-US7-02
  Scenario: Responsible manager cannot assign a task to someone from another household
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 1" is signed in
    When "Resident 1" submits an assignment request for task "Task 1" with assignee "Resident 2"
    Then the assignment request is rejected with "A task can only be assigned to a housemate of this household"
    And task "Task 1" has no assignee

  @TC-US7-03
  Scenario: Responsible manager cannot assign a task to a former housemate
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" has been removed from "Household 1"
    And "Resident 1" is signed in
    When "Resident 1" submits an assignment request for task "Task 1" with assignee "Resident 3"
    Then the assignment request is rejected with "A task can only be assigned to a housemate of this household"
    And task "Task 1" has no assignee

  @TC-US7-04
  Scenario: Another manager cannot assign the task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 2" is signed in
    When "Resident 2" submits an assignment request for task "Task 1" with assignee "Resident 3"
    Then the assignment request is rejected with "Only the responsible manager can assign this task"
    And task "Task 1" has no assignee

  @TC-US7-07
  Scenario: Housemate without the manager role cannot assign a task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    Then the assignment control is absent
    When "Resident 3" submits an assignment request for task "Task 1" with assignee "Resident 3"
    Then the assignment request is rejected with "Only the responsible manager can assign this task"
    And task "Task 1" has no assignee
