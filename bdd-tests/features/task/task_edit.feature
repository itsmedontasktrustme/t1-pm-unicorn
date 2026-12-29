Feature: Task editing

  Background:
    Given the following constants:
      | name            | value                                                                                                 |
      | tooLongTaskName | Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa |
    And the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name     |
      | Household 1 | Novákovi |
    And the following housemates:
      | alias        | household   | resident   | roles          |
      | Housemate 1  | Household 1 | Resident 1 | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | manager        |
      | Housemate 3a | Household 1 | Resident 2 |                |
      | Housemate 4  | Household 1 | Resident 3 |                |
    And the following tasks:
      | alias   | household   | name              | description                | assignee   | due date | due time | cookies | status    |
      | Task 1  | Household 1 | Tidy up           | Tidy the table             |            |          |          |       5 | Available |
      | Task 1a | Household 1 | Clean the kitchen | Tidy the table             |            |          |          |       5 | Available |
      | Task 1b | Household 1 | Tidy up           | Clean the worktop and sink |            |          |          |       5 | Available |
      | Task 1c | Household 1 | Tidy up           |                            |            |          |          |       5 | Available |
      | Task 1d | Household 1 | Tidy up           | Tidy the table             |            |      +1d |    20:00 |       5 | Available |
      | Task 1e | Household 1 | Tidy up           | Tidy the table             |            |          |          |       1 | Available |
      | Task 1f | Household 1 | Tidy up           | Tidy the table             |            |          |          |     100 | Available |
      | Task 2  | Household 1 | Tidy up           | Tidy the table             | Resident 3 |          |          |       5 | Assigned  |
      | Task 2a | Household 1 | Clean the kitchen | Tidy the table             | Resident 3 |          |          |       5 | Assigned  |
      | Task 2b | Household 1 | Tidy up           | Clean the worktop and sink | Resident 3 |          |          |       5 | Assigned  |
      | Task 2c | Household 1 | Tidy up           |                            | Resident 3 |          |          |       5 | Assigned  |
      | Task 2d | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +1d |    20:00 |       5 | Assigned  |
      | Task 2e | Household 1 | Tidy up           | Tidy the table             | Resident 3 |          |          |       1 | Assigned  |
      | Task 2f | Household 1 | Tidy up           | Tidy the table             | Resident 3 |          |          |     100 | Assigned  |
      | Task 3  | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3a | Household 1 | Clean the kitchen | Tidy the table             | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3b | Household 1 | Tidy up           | Clean the worktop and sink | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3c | Household 1 | Tidy up           |                            | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3d | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +1d |    18:00 |       5 | Assigned  |
      | Task 3e | Household 1 | Tidy up           | Tidy the table             | Resident 3 |    +365d |    18:00 |       5 | Assigned  |
      | Task 3f | Household 1 | Tidy up           | Tidy the table             | Resident 3 |          |          |       5 | Assigned  |
      | Task 3g | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +5d |    23:59 |       5 | Assigned  |
      | Task 3h | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +5d |    00:00 |       5 | Assigned  |
      | Task 3i | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +5d |    18:00 |       1 | Assigned  |
      | Task 3j | Household 1 | Tidy up           | Tidy the table             | Resident 3 |      +5d |    18:00 |     100 | Assigned  |
      | Task 4  | Household 1 | Sort recycling    | Sort the paper             | Resident 2 |          |          |       5 | Assigned  |
      | Task 5  | Household 1 | Sweep the hall    | Sweep the floor            | Resident 3 |          |          |       2 | Done      |
      | Task 6  | Household 1 | Overdue chore     | Old description            | Resident 3 |      -1d |    08:00 |       5 | Assigned  |
      | Task 6a | Household 1 | Overdue chore     | Updated description        | Resident 3 |      -1d |    08:00 |       5 | Assigned  |
    And user is on the sign-in page

  # --- Positive scenarios ---

  @TC-F-US6-01
  Scenario Outline: Manager changes the task values
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "<task before>" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "<task before>"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "<attribute>" value to "<value>"
    And "Resident 1" clicks "Save changes"
    Then message "Saved" is displayed
    And tasks "<task after>" exist in Homekeeper
    And task "<task after>" is displayed in the task list for "Household 1"
    And task "<task after>" is displayed in the task detail view for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                             |
      | Resident 1 | task      | update    | Edited task "{<task after>.name}"  |

    Examples:
      | task before | task after | attribute   | value                      |
      | Task 1      | Task 1a    | name        | Clean the kitchen          |
      | Task 1      | Task 1b    | description | Clean the worktop and sink |
      | Task 1      | Task 1c    | description |                            |
      | Task 1      | Task 1d    | due date    | +1d                        |
      | Task 1      | Task 1e    | cookies     | 1                          |
      | Task 1      | Task 1f    | cookies     | 100                        |
      | Task 2      | Task 2a    | name        | Clean the kitchen          |
      | Task 2      | Task 2b    | description | Clean the worktop and sink |
      | Task 2      | Task 2c    | description |                            |
      | Task 2      | Task 2d    | due date    | +1d                        |
      | Task 2      | Task 2e    | cookies     | 1                          |
      | Task 2      | Task 2f    | cookies     | 100                        |
      | Task 3      | Task 3a    | name        | Clean the kitchen          |
      | Task 3      | Task 3b    | description | Clean the worktop and sink |
      | Task 3      | Task 3c    | description |                            |
      | Task 3      | Task 3d    | due date    | +1d                        |
      | Task 3      | Task 3e    | due date    | +365d                      |
      | Task 3      | Task 3f    | due date    |                            |
      | Task 3      | Task 3g    | due time    | 23:59                      |
      | Task 3      | Task 3h    | due time    | 00:00                      |
      | Task 3      | Task 3i    | cookies     | 1                          |
      | Task 3      | Task 3j    | cookies     | 100                        |

  Scenario: Manager cancels editing a task
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 1a.name}"
    And "Resident 1" clicks "Cancel"
    Then tasks "Task 1" exist in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario: Another manager edits a task created by someone else
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Edit task"
    And "Resident 2" sets task attribute "name" value to "{Task 1a.name}"
    And "Resident 2" clicks "Save changes"
    Then message "Saved" is displayed
    And tasks "Task 1a" exist in Homekeeper
    And task "Task 1a" is displayed in the task detail view for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                       |
      | Resident 2 | task      | update    | Edited task "{Task 1a.name}" |

  @TC-US6-11
  Scenario: Removing the manager role leaves tasks unchanged
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 2.nickname} is no longer a manager" is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And tasks "Task 4" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Removed the manager role |

  Scenario: Manager edits another attribute of an overdue task while keeping its past due date unchanged
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 6" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 6"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "description" value to "{Task 6a.description}"
    And "Resident 1" clicks "Save changes"
    Then message "Saved" is displayed
    And tasks "Task 6a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                       |
      | Resident 1 | task      | update    | Edited task "{Task 6a.name}" |

  # --- Negative scenarios ---

  @TC-US6-01 @TC-US6-02 @TC-US6-03
  Scenario Outline: Manager cannot save a task with invalid values
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "<attribute>" value to "<value>"
    And "Resident 1" clicks "Save changes"
    Then message "<error>" is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | attribute   | value             | error                                                       |
      | name        |                   | Please enter a task name (max 100 characters)               |
      | name        | {tooLongTaskName} | Please enter a task name (max 100 characters)               |
      | description | {repeat:2001:a}   | The description can have at most 2000 characters            |
      | cookies     | 0                 | The number of cookies must be a whole number from 1 to 100  |
      | cookies     | -1                | The number of cookies must be a whole number from 1 to 100  |
      | cookies     | 101               | The number of cookies must be a whole number from 1 to 100  |
      | cookies     | 2.5               | The number of cookies must be a whole number from 1 to 100  |
      | due date    | -1d               | The due date can’t be in the past                           |

  Scenario: Manager cannot save a task with whitespace-only name
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "   "
    And "Resident 1" clicks "Save changes"
    Then message "Please enter a task name (max 100 characters)" is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  @TC-US6-05
  Scenario: Manager cannot edit a completed task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 5"
    Then message "A task with the status DONE cannot be edited" is displayed
    And button "Edit task" is not displayed
    And tasks "Task 5" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  @TC-US6-08
  Scenario: Housemate without the manager role cannot edit a task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    Then button "Edit task" is not displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when saving edits to a task concurrently marked as done
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 2a.name}"
    And task "Task 2" is concurrently marked as done
    And "Resident 1" clicks "Save changes"
    Then message "A task with the status DONE cannot be edited" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Housemate without the manager role cannot open the task edit form directly
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to edit page of task "Task 1"
    Then message "Only a manager can create and edit tasks" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when saving edits to a concurrently deleted task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 2a.name}"
    And task "Task 2" is concurrently deleted
    And "Resident 1" clicks "Save changes"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager navigating directly to edit URL of a completed task sees DONE error
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to edit page of task "Task 5"
    Then message "A task with the status DONE cannot be edited" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Navigating to a non-existent task URL displays not-found message
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks/999999"
    Then message "This task no longer exists." is displayed
    When "Resident 1" navigates to "/tasks/999999/edit"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Former manager sees an error when saving task edits after concurrently losing the manager role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Edit task"
    And "Resident 2" sets task attribute "name" value to "{Task 1a.name}"
    And "Resident 2" concurrently loses the manager role in "Household 1"
    And "Resident 2" clicks "Save changes"
    Then message "Only a manager can edit this task" is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails while saving task edits
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when saving a task
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 1a.name}"
    And "Resident 1" clicks "Save changes"
    Then message "Something went wrong on our side. Please try again." is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper
