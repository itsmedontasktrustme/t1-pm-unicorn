Feature: Task editing and responsibility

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
      | alias  | household   | name           | description     | manager    | assignee   | cookies | status |
      | Task 1 | Household 1 | Tidy up        | Tidy the table  | Resident 1 |            | 5       | todo   |
      | Task 2 | Household 1 | Wash the floor | Sweep first     | Resident 1 | Resident 3 | 5       | todo   |
      | Task 3 | Household 1 | Wash the mugs  | Rinse and dry   | Resident 1 | Resident 3 | 5       | done   |
      | Task 4 | Household 1 | Sort recycling | Sort the paper  | Resident 2 | Resident 3 | 5       | todo   |
    And resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And user is on the sign-in page

  # TC-F-US6-07, TC-F-US6-08 and TC-F-US6-09 expect changes to DONE tasks.
  # TC-US6-05 and the current application reject those edits.
  # TC-F-US6-12 expects no cookie reward; the current application defaults a blank reward to 1.
  # Confirm these requirements before adding the four conflicting expectations.

  @TC-F-US6-01
  Scenario: Responsible manager changes the task name
    Given a task "Task 1" exists
    And the original details of task "Task 1" are recorded
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task name to "Clean the kitchen"
    And "Resident 1" saves changes to "Task 1"
    Then "Clean the kitchen" is displayed in the task list for "Household 1"
    And the other details of task "Task 1" match their values before the edit

  @TC-F-US6-02
  Scenario: Responsible manager changes the task description
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task description to "Clean the worktop and sink"
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" displays the description "Clean the worktop and sink"

  @TC-F-US6-03
  Scenario: Responsible manager changes the due date to a future date
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task due date to "tomorrow"
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" displays the due date entered for tomorrow

  @TC-F-US6-04
  Scenario: Changing the reward of an available task preserves housemate cookie totals
    Given a task "Task 1" exists
    And the cookie totals for all housemates in "Household 1" are recorded
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task cookies to "8"
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" displays 8 cookies
    And the cookie totals for all housemates match their values before the edit

  @TC-F-US6-05
  Scenario: Responsible manager edits an available task
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task name to "Tidy the living room"
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" displays the name "Tidy the living room"
    And task "Task 1" is displayed with status "Available"
    And task "Task 1" has no assignee

  @TC-F-US6-06
  Scenario: Responsible manager edits an assigned task
    Given a task "Task 2" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 2"
    And "Resident 1" sets the task name to "Wash the hallway floor"
    And "Resident 1" saves changes to "Task 2"
    Then task "Task 2" displays the name "Wash the hallway floor"
    And task "Task 2" is displayed with status "Assigned"
    And task "Task 2" is assigned to "Resident 3"

  @TC-F-US6-10
  Scenario: Responsible manager clears the task description
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" clears the task description
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" has an empty description

  @TC-F-US6-11
  Scenario: Responsible manager clears the due date of an available task
    Given a task "Task 1" exists
    And task "Task 1" has a due date of tomorrow
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" clears the task due date
    And "Resident 1" saves changes to "Task 1"
    Then task "Task 1" has no due date
    And task "Task 1" is displayed with status "Available"

  @TC-F-US6-13
  Scenario: Housemate sees the updated details of an assigned task
    Given a task "Task 2" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 2"
    And "Resident 1" sets the task name to "Clean the hallway"
    And "Resident 1" sets the task description to "Sweep and wash the floor"
    And "Resident 1" sets the task due date to "tomorrow"
    And "Resident 1" sets the task cookies to "8"
    And "Resident 1" saves changes to "Task 2"
    And "Resident 3" opens task "Task 2" in a separate signed-in session
    Then task "Task 2" displays the name "Clean the hallway"
    And task "Task 2" displays the description "Sweep and wash the floor"
    And task "Task 2" displays the due date entered for tomorrow
    And task "Task 2" displays 8 cookies
    And task "Task 2" is displayed with status "Assigned"
    And task "Task 2" is assigned to "Resident 3"

  @TC-US6-01
  Scenario: Responsible manager cannot save a task with an empty name
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" clears the task name
    And "Resident 1" saves changes to "Task 1"
    Then a required-name error is displayed
    And task "Task 1" retains its original name

  @TC-US6-02
  Scenario Outline: Responsible manager cannot save an out-of-range cookie reward
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task cookies to "<cookies>"
    And "Resident 1" saves changes to "Task 1"
    Then message "The number of cookies must be a whole number from 1 to 100" is displayed
    And task "Task 1" still has 5 cookies

    Examples:
      | cookies |
      | 0       |
      | 101     |

  @TC-US6-03
  Scenario: Responsible manager cannot change the due date to yesterday
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens the edit form for "Task 1"
    And "Resident 1" sets the task due date to "yesterday"
    And "Resident 1" saves changes to "Task 1"
    Then message "Due date can’t be in the past." is displayed
    And task "Task 1" still has its original due date

  @TC-US6-04
  Scenario: Another manager cannot edit the task
    Given a task "Task 1" exists
    And "Resident 2" is signed in
    When "Resident 2" submits an edit request for "Task 1"
    Then the request is rejected with "Only the responsible manager can edit this task"
    And task "Task 1" retains its original name

  @TC-US6-05
  Scenario: Responsible manager cannot edit a completed task
    Given a task "Task 3" exists
    And "Resident 1" is signed in
    When "Resident 1" submits an edit request for "Task 3"
    Then the request is rejected with "A task with the status DONE cannot be edited"
    And task "Task 3" retains its original name
    And task "Task 3" is displayed with status "Done"

  @TC-US6-06
  Scenario: Responsible manager deletes a TO DO task
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" opens task "Task 1"
    And "Resident 1" confirms deletion of task "Task 1"
    Then task "Task 1" is absent from the task list for "Household 1"

  @TC-US6-07
  Scenario: Responsible manager cannot delete a completed task
    Given a task "Task 3" exists
    And "Resident 1" is signed in
    When "Resident 1" submits a delete request for "Task 3"
    Then the request is rejected with "A task with the status DONE cannot be deleted"
    And task "Task 3" still exists

  @TC-US6-08
  Scenario: Housemate without the manager role cannot edit or delete a task
    Given a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" opens task "Task 1"
    Then the edit and delete controls are absent
    When "Resident 3" submits an edit request for "Task 1"
    Then the request is rejected
    When "Resident 3" submits a delete request for "Task 1"
    Then the request is rejected
    And task "Task 1" retains its original name

  @TC-US6-09
  Scenario: Responsibility cannot be handed over to a housemate without the manager role
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" requests to hand over task "Task 1" to "Resident 3"
    Then the request is rejected with "Responsibility can only be handed over to a manager of this household"
    And task "Task 1" is managed by "Resident 1"

  @TC-US6-10
  Scenario: Responsible manager hands a task over to another manager
    Given a task "Task 1" exists
    And "Resident 1" is signed in
    When "Resident 1" hands over task "Task 1" to "Resident 2"
    Then task "Task 1" is managed by "Resident 2"
    When "Resident 1" submits an edit request for "Task 1"
    Then the request is rejected with "Only the responsible manager can edit this task"

  @TC-US6-11
  Scenario: Owner becomes responsible when the current manager loses the manager role
    Given a task "Task 4" exists
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Change role" for "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then resident "Resident 2" is a member of "Household 1" with roles ""
    And task "Task 4" is managed by "Resident 1" and assigned to "Resident 3"
