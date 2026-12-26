Feature: Task pick up

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name     |
      | Household 1 | Novákovi |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following tasks:
      | alias   | household   | name             | description          | assignee   | cookies | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants |            |       5 | Available |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 | Assigned  |
      | Task 1b | Household 1 | Water the plants | Water all the plants | Resident 2 |       5 | Assigned  |
      | Task 1c | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 | Assigned  |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 3 |       3 | Assigned  |
      | Task 3  | Household 1 | Sweep the hall   | Sweep the floor      | Resident 3 |       2 | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  @TC-F-US8-01 @TC-F-US8-02 @TC-US8-05 @TC-F-US8-03
  Scenario Outline: Resident picks up an available task from the task list
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/tasks"
    And "<resident>" clicks "Pick up" for task "Task 1"
    Then message "You picked up “Water the plants”" is displayed
    And tasks "<task>" exist in Homekeeper
    And task "<task>" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | <resident> | task      | update    | Picked up task "{Task 1.name}" |

    Examples:
      | resident   | task    | comment            |
      | Resident 3 | Task 1a | Ordinary housemate |
      | Resident 2 | Task 1b | Manager housemate  |
      | Resident 1 | Task 1c | Household owner    |

  Scenario: Resident picks up an available task from the task detail view
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Pick up task"
    Then message "You picked up “Water the plants”" is displayed
    And tasks "Task 1a" exist in Homekeeper
    And task "Task 1a" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 3 | task      | update    | Picked up task "{Task 1.name}" |

  Scenario: Picked-up task moves from Available filter to Mine filter
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=available"
    And "Resident 3" clicks "Pick up" for task "Task 1"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 3" navigates to "/tasks?filter=mine"
    Then task "Task 1a" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 3 | task      | update    | Picked up task "{Task 1.name}" |

  # --- Negative scenarios ---

  Scenario: Housemate cannot pick up a task assigned to another housemate
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 2"
    Then button "Pick up task" is not displayed
    And tasks "Task 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Assignee cannot give back an assigned task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    Then button "Mark as done" is displayed
    And button "Give back" is not displayed
    And tasks "Task 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Assignee cannot pick up a completed task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 3" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=done"
    And "Resident 3" opens task "Task 3"
    Then button "Pick up task" is not displayed
    And tasks "Task 3" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate sees an error when trying to pick up a task already taken by someone else
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And task "Task 1" is concurrently assigned to "Resident 2"
    And "Resident 3" clicks "Pick up" for task "Task 1"
    Then message "This task already has an assignee" is displayed
    And tasks "Task 1b" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate sees an error when picking up a concurrently assigned task from detail view
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently assigned to "Resident 2"
    And "Resident 3" clicks "Pick up task"
    Then message "This task already has an assignee" is displayed
    And tasks "Task 1b" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate sees an error when picking up a concurrently deleted task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently deleted
    And "Resident 3" clicks "Pick up task"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper
