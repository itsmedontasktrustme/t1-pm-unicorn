Feature: Picking up a task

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
      | Task 2 | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 3 | 3       | todo   |
      | Task 3 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 | Resident 3 | 2       | done   |
    And resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And user is on the sign-in page

  @TC-F-US8-01
  Scenario: Ordinary housemate picks up an available task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 3" as its only assignee

  @TC-F-US8-02 @TC-US8-05
  Scenario: Manager picks up an available task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 2" is signed in
    When "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Pick up task"
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 2" as its only assignee

  @TC-F-US8-03
  Scenario: Household owner picks up an available task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Pick up task"
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 1" as its only assignee

  @TC-F-US8-04
  Scenario: Picked-up task appears in the housemate's assigned task list
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    And "Resident 3" opens their assigned task list
    Then task "Task 1" is displayed in the assigned task list for "Resident 3"
    And task "Task 1" is displayed with status "Assigned"

  @TC-F-US8-05
  Scenario: Another housemate sees who picked up the task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    And "Resident 2" opens the task list for "Household 1" in their own signed-in session
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 3" as its only assignee

  @TC-F-US8-06
  Scenario: Picking up a task preserves its details
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And task "Task 1" has a due date of tomorrow
    And the due date of task "Task 1" is recorded
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    And "Resident 3" reopens task "Task 1"
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 3" as its only assignee
    And task "Task 1" displays the name "Water the plants"
    And task "Task 1" displays the description "Water all the plants"
    And task "Task 1" displays the original due date
    And task "Task 1" displays 5 cookies

  @TC-F-US8-07
  Scenario: Picking up a task does not award cookies before completion
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And the cookie total for "Resident 3" is recorded
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    Then task "Task 1" is displayed with status "Assigned"
    And task "Task 1" has "Resident 3" as its only assignee
    And the cookie total for "Resident 3" matches the recorded total

  @TC-US8-01
  Scenario: Housemate cannot pick up a TO DO task assigned to someone else
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 2" is signed in
    When "Resident 2" submits a pick-up request for task "Task 2"
    Then the pick-up request is rejected with "This task already has an assignee"
    And task "Task 2" has "Resident 3" as its only assignee

  @TC-US8-02
  Scenario: Housemate cannot pick up a completed task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 3" exists
    And "Resident 2" is signed in
    When "Resident 2" submits a pick-up request for task "Task 3"
    Then the pick-up request is rejected with "This task already has an assignee"
    And task "Task 3" has "Resident 3" as its only assignee
    And task "Task 3" is displayed with status "Done"

  @TC-US8-03
  Scenario: Only one housemate can pick up the same task concurrently
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" has a separate signed-in session
    And "Resident 2" is signed in
    When "Resident 2" and "Resident 3" submit concurrent pick-up requests for task "Task 1"
    Then exactly one pick-up request succeeds
    And the other request is rejected with "This task already has an assignee"
    And the resident whose request succeeded is the only assignee of task "Task 1"

  @TC-US8-04
  Scenario: Resident from another household cannot pick up the task
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 2" is signed in
    When "Resident 2" submits a pick-up request for task "Task 1"
    Then the pick-up request is rejected
    And task "Task 1" has no assignee

  @TC-US8-06
  Scenario: Assignee gives back a task and another housemate can pick it up
    Given household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    When "Resident 3" gives back task "Task 2"
    Then task "Task 2" has status "TO DO"
    And task "Task 2" is displayed with status "Available"
    And task "Task 2" has no assignee
    When "Resident 2" opens task "Task 2" in their own signed-in session
    And "Resident 2" clicks "Pick up task"
    Then task "Task 2" is displayed with status "Assigned"
    And task "Task 2" has "Resident 2" as its only assignee
