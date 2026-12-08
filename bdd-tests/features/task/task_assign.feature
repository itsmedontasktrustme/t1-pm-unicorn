Feature: Task assignment

  Background:
    Given the following Google accounts:
      | alias      | name          | target | email                      |
      | Resident 1 | Petr Novák    | Petr   | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana   | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš  | tom.newman@homekeeper.ci   |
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
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 2 |       5 | Assigned  |
      | Task 1b | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 1 |       5 | Assigned  |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 2 |       5 | Assigned  |
      | Task 2a | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 3 |       5 | Assigned  |
      | Task 2b | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 1 |       5 | Assigned  |
      | Task 3  | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 1 |       3 | Assigned  |
      | Task 3a | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 2 |       3 | Assigned  |
      | Task 4  | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 | Resident 3 |       2 | Done      |
    And user is on the sign-in page
  # --- Positive scenarios ---

  Scenario: Assign dialog is displayed when a manager clicks Assign
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    And button "Cancel" is displayed
    And button "Assign" is disabled

  @TC-F-US7-01 @TC-F-US7-02
  Scenario Outline: Manager assigns an available task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 1" selects "<assignee>" as assignee
    And "Resident 1" clicks "Assign to <target>"
    Then message "<toast>" is displayed
    And task "<result>" exists in Homekeeper
    And task "<result>" is displayed in the task list for "Household 1"

    Examples:
      | assignee   | target              | result  | toast                     | comment              |
      | Resident 2 | {Resident 2.target} | Task 1a | Assigned to Jana Nováková | Assign to housemate  |
      | Resident 1 | me                  | Task 1b | Assigned to you           | Assign to themselves |

  @TC-F-US7-03
  Scenario: Housemate sees a newly assigned task in their Mine filter
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 1" selects "Resident 2" as assignee
    And "Resident 1" clicks "Assign to {Resident 2.target}"
    And "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=available"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 1a" is displayed in the task list for "Household 1"

  Scenario: Reassign dialog keeps confirm disabled for current assignee and warns when switching
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    Then message "Reassign task" is displayed
    And button "Cancel" is displayed
    And button "Assign" is disabled
    When "Resident 1" selects "Resident 3" as assignee
    Then message "{Resident 2.name} will no longer see this task in their list." is displayed
    And button "Assign to {Resident 3.target}" is displayed

  @TC-F-US7-04 @TC-F-US7-06 @TC-F-US7-07
  Scenario Outline: Manager reassigns an assigned task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "<initial>" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "<initial>"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "<assignee>" as assignee
    And "Resident 1" clicks "Assign to <target>"
    Then message "<toast>" is displayed
    And task "<result>" exists in Homekeeper
    And task "<result>" is displayed in the task list for "Household 1"

    Examples:
      | initial | assignee   | target              | result  | toast                     | comment                                |
      | Task 2  | Resident 3 | {Resident 3.target} | Task 2a | Assigned to Tomáš Novák   | Reassign from one housemate to another |
      | Task 2  | Resident 1 | me                  | Task 2b | Assigned to you           | Reassign from housemate to themselves  |
      | Task 3  | Resident 2 | {Resident 2.target} | Task 3a | Assigned to Jana Nováková | Reassign from themselves to housemate  |

  @TC-F-US7-05 @TC-US7-05
  Scenario: Reassignment moves the task between housemates' Mine filters
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.target}"
    And "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 2" is not displayed in the task list for "Household 1"
    When "Resident 2" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks?filter=mine"
    Then task "Task 2a" is displayed in the task list for "Household 1"

  Scenario: Manager cancels assigning a task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    When "Resident 1" clicks "Cancel"
    Then task "Task 1" exists in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"

  @TC-F-US7-08
  Scenario: Reassigned task keeps its saved assignment and original details after reload
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.target}"
    And reloads the page
    Then task "Task 2a" exists in Homekeeper
    And task "Task 2a" is displayed in the task list for "Household 1"
  Scenario: Another manager assigns and reassigns a task created by someone else
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Assign"
    And "Resident 2" selects "Resident 2" as assignee
    And "Resident 2" clicks "Assign to me"
    Then message "Assigned to you" is displayed
    And task "Task 1a" exists in Homekeeper
    When "Resident 2" clicks "Reassign"
    And "Resident 2" selects "Resident 1" as assignee
    And "Resident 2" clicks "Assign to {Resident 1.target}"
    Then message "Assigned to Petr Novák" is displayed
    And task "Task 1b" exists in Homekeeper

  # --- Negative scenarios ---

  @TC-US7-01
  Scenario: Manager cannot assign a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 4" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    Then button "Assign" is not displayed
    And button "Reassign" is not displayed
    And task "Task 4" exists in Homekeeper

  @TC-US7-07
  Scenario: Housemate without the manager role cannot assign an available task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    Then button "Assign" is not displayed
    And task "Task 1" exists in Homekeeper

  Scenario: Housemate without the manager role cannot reassign an assigned task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    Then button "Reassign" is not displayed
    And task "Task 2" exists in Homekeeper

  @TC-US7-02
  Scenario: Resident from another household is not offered as an assignee
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And household "Household 2" exists with housemates "Housemate 2"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    And message "{Resident 2.name}" is not displayed

  @TC-US7-03
  Scenario: Manager sees an error when assigning a task to a concurrently removed housemate
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 3" is concurrently removed from "Household 1"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.target}"
    Then message "A task can only be assigned to a housemate of this household" is displayed
    And task "Task 1" exists in Homekeeper

  Scenario: Manager sees an error when reassigning a task concurrently marked as done
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And task "Task 2" is concurrently marked as done
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.target}"
    Then message "A task with the status DONE cannot be assigned" is displayed
