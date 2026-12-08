Feature: Task deletion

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
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias  | household   | name           | description     | manager    | assignee   | cookies | status    |
      | Task 1 | Household 1 | Tidy up        | Tidy the table  | Resident 1 |            |       5 | Available |
      | Task 2 | Household 1 | Clean the desk | Wipe the desk   | Resident 1 | Resident 3 |       5 | Assigned  |
      | Task 3 | Household 1 | Sweep the hall | Sweep the floor | Resident 1 | Resident 3 |       2 | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Manager cancels deleting a task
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
    When "Resident 1" clicks "Keep task"
    Then task "Task 1" exists in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"

  @TC-US6-06
  Scenario Outline: Manager deletes a TO DO task
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "<task>" exists
    And "<manager>" is signed in
    And "<manager>" selects "Household 1" in the household switcher
    When "<manager>" navigates to "/tasks"
    And "<manager>" opens task "<task>"
    And "<manager>" clicks "Delete task"
    Then message "Delete this task?" is displayed
    When "<manager>" clicks "Delete task"
    Then message "Task deleted" is displayed
    And task "<task>" does not exist in Homekeeper
    And task "<task>" is not displayed in the task list for "Household 1"

    Examples:
      | manager    | task   | comment                           |
      | Resident 1 | Task 1 | Creator deletes an available task |
      | Resident 1 | Task 2 | Creator deletes an assigned task  |
      | Resident 2 | Task 1 | Another manager deletes a task    |

  # --- Negative scenarios ---

  @TC-US6-07
  Scenario: Manager cannot delete a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 3" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 3"
    Then button "Delete task" is not displayed
    And task "Task 3" exists in Homekeeper

  @TC-US6-08
  Scenario: Housemate without the manager role cannot delete a task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    Then button "Delete task" is not displayed
    And task "Task 1" exists in Homekeeper

  Scenario: Manager sees an error when deleting a task concurrently marked as done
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
