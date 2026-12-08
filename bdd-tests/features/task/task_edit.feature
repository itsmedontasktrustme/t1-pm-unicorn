Feature: Task editing and responsibility

  Background:
    Given the following constants:
      | name            | value                                                                                                 |
      | tooLongTaskName | Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa |
    And the following Google accounts:
      | alias      | name          | target | email                      |
      | Resident 1 | Petr Novák    | Petr   | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana   | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš  | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name     | description  |
      | Household 1 | Novákovi | Family house |
    And the following housemates:
      | alias        | household   | resident   | status | roles          |
      | Housemate 1  | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | member | manager        |
      | Housemate 3a | Household 1 | Resident 2 | member |                |
      | Housemate 4  | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias   | household   | name              | description                | manager    | assignee   | due date | due time | cookies | status    |
      | Task 1  | Household 1 | Tidy up           | Tidy the table             | Resident 1 |            |          |          |       5 | Available |
      | Task 1a | Household 1 | Clean the kitchen | Tidy the table             | Resident 1 |            |          |          |       5 | Available |
      | Task 1b | Household 1 | Tidy up           | Clean the worktop and sink | Resident 1 |            |          |          |       5 | Available |
      | Task 1c | Household 1 | Tidy up           |                            | Resident 1 |            |          |          |       5 | Available |
      | Task 1d | Household 1 | Tidy up           | Tidy the table             | Resident 1 |            |      +1d |    20:00 |       5 | Available |
      | Task 1e | Household 1 | Tidy up           | Tidy the table             | Resident 1 |            |          |          |       1 | Available |
      | Task 1f | Household 1 | Tidy up           | Tidy the table             | Resident 1 |            |          |          |     100 | Available |
      | Task 1g | Household 1 | Tidy up           | Tidy the table             | Resident 2 |            |          |          |       5 | Available |
      | Task 2  | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |          |          |       5 | Assigned  |
      | Task 2a | Household 1 | Clean the kitchen | Tidy the table             | Resident 1 | Resident 3 |          |          |       5 | Assigned  |
      | Task 2b | Household 1 | Tidy up           | Clean the worktop and sink | Resident 1 | Resident 3 |          |          |       5 | Assigned  |
      | Task 2c | Household 1 | Tidy up           |                            | Resident 1 | Resident 3 |          |          |       5 | Assigned  |
      | Task 2d | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +1d |    20:00 |       5 | Assigned  |
      | Task 2e | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |          |          |       1 | Assigned  |
      | Task 2f | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |          |          |     100 | Assigned  |
      | Task 3  | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3a | Household 1 | Clean the kitchen | Tidy the table             | Resident 1 | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3b | Household 1 | Tidy up           | Clean the worktop and sink | Resident 1 | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3c | Household 1 | Tidy up           |                            | Resident 1 | Resident 3 |      +5d |    18:00 |       5 | Assigned  |
      | Task 3d | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +1d |    18:00 |       5 | Assigned  |
      | Task 3e | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |    +365d |    18:00 |       5 | Assigned  |
      | Task 3f | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |          |          |       5 | Assigned  |
      | Task 3g | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +5d |    23:59 |       5 | Assigned  |
      | Task 3h | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +5d |    00:00 |       5 | Assigned  |
      | Task 3i | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +5d |    18:00 |       1 | Assigned  |
      | Task 3j | Household 1 | Tidy up           | Tidy the table             | Resident 1 | Resident 3 |      +5d |    18:00 |     100 | Assigned  |
      | Task 4  | Household 1 | Sort recycling    | Sort the paper             | Resident 2 | Resident 3 |          |          |       5 | Assigned  |
      | Task 5  | Household 1 | Sweep the hall    | Sweep the floor            | Resident 1 | Resident 3 |          |          |       2 | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  @TC-F-US6-01
  Scenario Outline: Manager changes the task values
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "<task before>" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "<task before>"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "<attribute>" value to "<value>"
    And "Resident 1" clicks "Save changes"
    Then message "Saved" is displayed
    And task "<task after>" exists in Homekeeper
    And task "<task after>" is displayed in the task list for "Household 1"
    And task "<task after>" is displayed in the task detail view for "Household 1"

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

  Scenario: Responsible manager cancels editing a task
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 1a.name}"
    And "Resident 1" clicks "Cancel"
    Then task "Task 1" exists in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"

  Scenario: Delete confirmation dialog is displayed when responsible manager clicks Delete task
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Delete task"
    Then message "Delete this task?" is displayed
    And message "“{Task 1.name}” disappears for everyone in {Household 1.name}. This cannot be undone." is displayed
    And button "Keep task" is displayed
    And button "Delete task" is displayed

  @TC-US6-06
  Scenario: Responsible manager deletes a TO DO task
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Delete task"
    Then message "Delete this task?" is displayed
    When "Resident 1" clicks "Delete task"
    Then message "Task deleted" is displayed
    And task "Task 1" does not exist in Homekeeper
    And task "Task 1" is not displayed in the task list for "Household 1"

  Scenario: Responsible manager cancels deleting a task
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Delete task"
    Then message "Delete this task?" is displayed
    When "Resident 1" clicks "Keep task"
    Then task "Task 1" exists in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"

  @TC-US6-09
  Scenario: Hand over dialog is displayed and lists only other managers
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Hand over responsibility"
    Then message "Hand over responsibility" is displayed
    And message "They will edit, assign and return this task instead of you." is displayed
    And message "{Resident 2.name}" is displayed
    And message "{Resident 3.name}" is not displayed
    And button "Cancel" is displayed
    And button "Hand over" is disabled

  @TC-US6-10
  Scenario: Responsible manager hands a task over to another manager
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Hand over responsibility"
    And "Resident 1" selects "Resident 2" as responsible manager
    And "Resident 1" clicks "Hand over to {Resident 2.target}"
    Then message "{Resident 2.name} is now responsible for this task" is displayed
    And task "Task 1g" exists in Homekeeper
    And button "Edit task" is not displayed
    And button "Delete task" is not displayed
    And button "Hand over responsibility" is not displayed

  Scenario: Hand over responsibility is not displayed when there is no other manager
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    Then button "Edit task" is displayed
    And button "Delete task" is displayed
    And button "Hand over responsibility" is not displayed

  @TC-US6-11
  Scenario: Owner becomes responsible when the current manager loses the manager role
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 4" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Change role" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then housemate "Housemate 3a" exists in Homekeeper
    And task "Task 4" is managed by "Resident 1" and assigned to "Resident 3"

  # --- Negative scenarios ---

  @TC-US6-01 @TC-US6-02 @TC-US6-03
  Scenario Outline: Responsible manager cannot save a task with invalid values
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 1" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "<attribute>" value to "<value>"
    And "Resident 1" clicks "Save changes"
    Then message "<error>" is displayed
    And task "Task 1" exists in Homekeeper

    Examples:
      | attribute | value             | error                                                       |
      | name      |                   | Please enter a task name (max 100 characters)               |
      | name      | {tooLongTaskName} | Please enter a task name (max 100 characters)               |
      | cookies   | 0                 | The number of cookies must be a whole number from 1 to 100  |
      | cookies   | 101               | The number of cookies must be a whole number from 1 to 100  |
      | cookies   | 2.5               | The number of cookies must be a whole number from 1 to 100  |
      | due date  | -1d               | Due date can’t be in the past.                              |

  @TC-US6-05 @TC-US6-07
  Scenario: Responsible manager cannot edit or delete a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 5" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 5"
    Then message "A task with the status DONE cannot be edited. Return it first to make changes." is displayed
    And button "Edit task" is not displayed
    And button "Delete task" is not displayed
    And button "Hand over responsibility" is not displayed
    And task "Task 5" exists in Homekeeper

  @TC-US6-04 @TC-US6-08
  Scenario Outline: Non-responsible housemate cannot edit, delete, or hand over a task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/tasks"
    And "<resident>" opens task "Task 1"
    Then button "Edit task" is not displayed
    And button "Delete task" is not displayed
    And button "Hand over responsibility" is not displayed
    And task "Task 1" exists in Homekeeper

    Examples:
      | resident   | comment                                 |
      | Resident 2 | Another manager, not responsible        |
      | Resident 3 | Ordinary housemate without manager role |

  Scenario: Responsible manager sees an error when saving edits to a task concurrently marked as done
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "name" value to "{Task 2a.name}"
    And task "Task 2" is concurrently marked as done
    And "Resident 1" clicks "Save changes"
    Then message "A task with the status DONE cannot be edited" is displayed

  Scenario: Responsible manager sees an error when deleting a task concurrently marked as done
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Delete task"
    Then message "Delete this task?" is displayed
    When task "Task 2" is concurrently marked as done
    And "Resident 1" clicks "Delete task"
    Then message "A task with the status DONE cannot be deleted" is displayed
