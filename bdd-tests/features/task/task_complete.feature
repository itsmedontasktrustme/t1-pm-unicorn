Feature: Completing a task

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name     | description  |
      | Household 1 | Novákovi | Family house |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following tasks:
      | alias  | household   | name             | description          | manager    | assignee   | cookies | status |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 | 5       | todo   |
      | Task 2 | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 1 | 5       | todo   |
      | Task 3 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 |            | 5       | todo   |
    And resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And user is on the sign-in page

  # TC-F-US9-05, TC-F-US9-09 and TC-F-US9-10 expect the manager to
  # complete another housemate's task. TC-US9-02 expects this to be rejected.
  # TC-F-US9-07 expects the manager to complete an unassigned task.
  # TC-US9-03 expects this to be rejected.

  @TC-F-US9-01
  Scenario: Ordinary housemate earns cookies for completing a task before its due date
    Given a task "Task 1" exists
    And task "Task 1" has a due date of tomorrow
    And the cookie total for "Resident 3" is 10
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" marks task "Task 1" as done
    Then task "Task 1" is displayed with status "Done"
    And the cookie total for "Resident 3" is 15

  @TC-F-US9-02 @TC-US9-05
  Scenario: Assignee earns cookies by completing a task exactly at its due time
    Given a task "Task 1" exists
    And task "Task 1" has a due date and time equal to the current test time
    And the cookie total for "Resident 3" is recorded
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" marks task "Task 1" as done at the recorded due time
    Then task "Task 1" is displayed with status "Done"
    And the cookie total for "Resident 3" has increased by 5

  @TC-F-US9-03 @TC-US9-06
  Scenario: Assignee earns cookies for completing a task without a due date
    Given a task "Task 1" exists
    And task "Task 1" has no due date
    And the cookie total for "Resident 3" is recorded
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" marks task "Task 1" as done
    Then task "Task 1" is displayed with status "Done"
    And the cookie total for "Resident 3" has increased by 5

  @TC-F-US9-04 @TC-US9-04
  Scenario: Assignee completes a task one day late without earning cookies
    Given a task "Task 1" exists
    And task "Task 1" was due one day before the current test time
    And the cookie total for "Resident 3" is recorded
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" marks task "Task 1" as done
    Then task "Task 1" is displayed with status "Done"
    And the cookie total for "Resident 3" matches the recorded total

  @TC-F-US9-06
  Scenario: Manager earns cookies for completing their own assigned task
    Given a task "Task 2" exists
    And task "Task 2" has no due date
    And the cookie total for "Resident 1" is recorded
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 2"
    And "Resident 1" marks task "Task 2" as done
    Then task "Task 2" is displayed with status "Done"
    And the cookie total for "Resident 1" has increased by 5

  @TC-F-US9-08
  Scenario: Completed tasks overview shows the assignee, completion details, and award
    Given a task "Task 1" exists
    And task "Task 1" has a due date of tomorrow
    And "Resident 3" is signed in
    When "Resident 3" marks task "Task 1" as done
    And "Resident 3" opens the completed tasks overview
    Then task "Task 1" is displayed in the completed tasks overview
    And the overview shows "Resident 3" as the assignee of task "Task 1"
    And the overview shows "Resident 3" as the person who completed task "Task 1"
    And the overview shows 5 cookies awarded for task "Task 1"
    And the overview shows the date on which task "Task 1" was completed

  @TC-F-US9-11
  Scenario: Reopened details show the completed task and its original values
    Given a task "Task 1" exists
    And task "Task 1" has a due date of tomorrow
    And the due date of task "Task 1" is recorded
    And "Resident 3" is signed in
    When "Resident 3" marks task "Task 1" as done
    And "Resident 3" reopens task "Task 1"
    Then task "Task 1" is displayed with status "Done"
    And task "Task 1" has "Resident 3" as its only assignee
    And task "Task 1" displays the name "Water the plants"
    And task "Task 1" displays the description "Water all the plants"
    And task "Task 1" displays the original due date
    And task "Task 1" displays a configured reward of 5 cookies

  @TC-US9-01
  Scenario: A housemate who is not the assignee cannot complete the task
    Given a task "Task 1" exists
    And "Resident 2" is signed in
    When "Resident 2" submits a completion request for task "Task 1"
    Then the completion request is rejected with "Only the assignee can mark this task as done"
    And task "Task 1" is displayed with status "Assigned"

  @TC-US9-02
  Scenario: The responsible manager cannot complete a task assigned to someone else
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" submits a completion request for task "Task 1"
    Then the completion request is rejected with "Only the assignee can mark this task as done"
    And task "Task 1" is displayed with status "Assigned"

  @TC-US9-03
  Scenario: An unassigned task cannot be completed
    Given a task "Task 3" exists
    And "Resident 1" is signed in
    When "Resident 1" submits a completion request for task "Task 3"
    Then the completion request is rejected with "Assign the task before marking it as done"
    And task "Task 3" is displayed with status "Available"

  @TC-US9-07
  Scenario: Responsible manager returns a completed task and its cookies stop counting
    Given a task "Task 1" exists
    And task "Task 1" was completed on time by "Resident 3" and awarded 5 cookies
    And the cookie total for "Resident 3" is recorded
    And "Resident 1" is signed in
    When "Resident 1" returns task "Task 1" to TO DO
    Then task "Task 1" has status "TO DO"
    And task "Task 1" has "Resident 3" as its only assignee
    And the cookie total for "Resident 3" has decreased by 5

  @TC-US9-08
  Scenario: Another manager cannot return a completed task
    Given a task "Task 1" exists
    And task "Task 1" was completed on time by "Resident 3" and awarded 5 cookies
    And "Resident 2" is signed in
    When "Resident 2" submits a return request for task "Task 1"
    Then the return request is rejected with "Only the responsible manager can return a completed task"
    And task "Task 1" is displayed with status "Done"
    And task "Task 1" has "Resident 3" as its only assignee

  @TC-US9-09
  Scenario Outline: Only the latest completion determines the cookie award
    Given a task "Task 1" exists
    And the cookie total for "Resident 3" before the first completion was 10
    And task "Task 1" was completed on time by "Resident 3" and awarded 5 cookies
    And the first completion date of task "Task 1" is recorded
    And "Resident 1" is signed in
    When "Resident 1" returns task "Task 1" to TO DO
    And "Resident 3" marks task "Task 1" as done again <timing> in their own signed-in session
    Then task "Task 1" is displayed with status "Done"
    And task "Task 1" shows the latest completion date
    And the cookie total for "Resident 3" is <total>

    Examples:
      | timing                         | total |
      | before the due date and time   | 15    |
      | after the due date and time    | 10    |
