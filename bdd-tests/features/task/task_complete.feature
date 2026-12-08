Feature: Task completion

  Background:
    Given the following Google accounts:
      | alias      | name          | target | email                      |
      | Resident 1 | Petr Novák    | Petr   | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana   | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš  | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name     | description  |
      | Household 1 | Novákovi | Family house |
    And the following housemates:
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias   | household   | name             | description          | manager    | assignee   | cookies | credited cookies | due date | due time | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 |       5 |                  |      +1d |    20:00 | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 3 |       5 |                  |      -1d |    08:00 | Assigned  |
      | Task 2a | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 | Resident 3 |       5 |                0 |      -1d |    08:00 | Done      |
      | Task 3  | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 |            |       5 |                  |          |          | Available |
      | Task 4  | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 4a | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 3 |       5 |                0 |      +1d |    20:00 | Assigned  |
      | Task 5  | Household 1 | Vacuum the floor | Vacuum living room   | Resident 1 | Resident 3 |      10 |               10 |      +1d |    20:00 | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Resident completes a task
    Given the following tasks:
      | alias     | household   | name             | description          | manager    | assignee   | cookies | credited cookies | due date  | due time  | status   |
      | Task 100  | Household 1 | Water the plants | Water all the plants | Resident 1 | <assignee> |       5 |                  | <dueDate> | <dueTime> | Assigned |
      | Task 100a | Household 1 | Water the plants | Water all the plants | Resident 1 | <assignee> |       5 | <credited>       | <dueDate> | <dueTime> | Done     |
    And resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 100" exists
    And "<assignee>" is signed in
    And "<assignee>" selects "Household 1" in the household switcher
    When "<assignee>" navigates to "/tasks"
    And "<assignee>" clicks "Mark as done" for task "Task 100"
    Then message "<toast>" is displayed
    And task "Task 100a" exists in Homekeeper
    When "<assignee>" navigates to "/tasks?filter=done"
    Then task "Task 100a" is displayed in the task list for "Household 1"
    And task "Task 100a" is displayed in the task detail view for "Household 1"
    When "<assignee>" navigates to "/home"
    Then the cookie total for "<assignee>" is "<credited>"

    Examples:
      | assignee   | dueDate | dueTime | credited | toast                                      | comment                    |
      | Resident 3 |         |         | 5        | Nice work! +5 cookies for you              | No due date                |
      | Resident 3 | +0d     | +5m     | 5        | Nice work! +5 cookies for you              | Due today, still on time   |
      | Resident 3 | +365d   |         | 5        | Nice work! +5 cookies for you              | Due in a year              |
      | Resident 3 | +365d   | 00:00   | 5        | Nice work! +5 cookies for you              | Due in a year at midnight  |
      | Resident 3 | +0d     | -1m     | 0        | Marked as done. No cookies for this one.   | Overdue today              |
      | Resident 3 | -1d     | 08:00   | 0        | Marked as done. No cookies for this one.   | Overdue yesterday          |
      | Resident 3 | -365d   |         | 0        | Marked as done. No cookies for this one.   | Overdue a year ago         |
      | Resident 1 |         |         | 5        | Nice work! +5 cookies for you              | Owner completes on time    |
      | Resident 1 | +0d     | +5m     | 5        | Nice work! +5 cookies for you              | Owner completes before due |
      | Resident 1 | +0d     | -1m     | 0        | Marked as done. No cookies for this one.   | Owner completes overdue    |

  Scenario: Assignee completes a task from the task detail view
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Mark as done"
    Then message "Nice work! +5 cookies for you" is displayed
    And task "Task 1a" exists in Homekeeper
    And task "Task 1a" is displayed in the task detail view for "Household 1"

  Scenario: Overdue task detail warns assignee that no cookies will be awarded
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    Then message "It can still be marked as done, but you get no cookies for it." is displayed
    When "Resident 3" clicks "Mark as done"
    Then message "Marked as done. No cookies for this one." is displayed
    And task "Task 2a" exists in Homekeeper
    And task "Task 2a" is displayed in the task detail view for "Household 1"

  Scenario: Completed task moves from Mine filter to Done filter and preserves its details after reload
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=mine"
    And "Resident 3" clicks "Mark as done" for task "Task 1"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 3" navigates to "/tasks?filter=done"
    And reloads the page
    Then task "Task 1a" is displayed in the task list for "Household 1"
    And task "Task 1a" is displayed in the task detail view for "Household 1"

  Scenario: Manager cancels returning a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 4" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    And message "“{Task 4.name}” goes back to TO DO and stays with {Resident 3.name}. Its cookies are no longer counted." is displayed
    And button "Cancel" is displayed
    And button "Return task" is displayed
    When "Resident 1" clicks "Cancel"
    Then task "Task 4" exists in Homekeeper
    And task "Task 4" is displayed in the task detail view for "Household 1"

  Scenario Outline: Manager returns a completed task and its cookies stop counting
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 4" exists
    And "<manager>" is signed in
    And "<manager>" selects "Household 1" in the household switcher
    When "<manager>" navigates to "/tasks?filter=done"
    And "<manager>" opens task "Task 4"
    And "<manager>" clicks "Return task"
    Then message "Return this task?" is displayed
    When "<manager>" clicks "Return task"
    Then message "Task returned" is displayed
    And task "Task 4a" exists in Homekeeper
    And task "Task 4a" is displayed in the task detail view for "Household 1"
    When "<manager>" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "0"

    Examples:
      | manager    | comment                      |
      | Resident 1 | Task creator / owner         |
      | Resident 2 | Another manager in household |

  Scenario Outline: Only the latest completion determines the cookie award
    Given the following tasks:
      | alias     | household   | name             | description    | manager    | assignee   | cookies | credited cookies | due date  | due time  | status |
      | Task 200  | Household 1 | Take out rubbish | Empty the bins | Resident 1 | Resident 3 |       5 |                5 | <dueDate> | <dueTime> | Done   |
      | Task 200a | Household 1 | Take out rubbish | Empty the bins | Resident 1 | Resident 3 |       5 | <credited>       | <dueDate> | <dueTime> | Done   |
    And resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 5" exists
    And a task "Task 200" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 200"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 1" clicks "Return task"
    And "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    And "Resident 3" clicks "Mark as done" for task "Task 200"
    Then message "<toast>" is displayed
    And task "Task 200a" exists in Homekeeper
    When "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "<total>"

    Examples:
      | dueDate | dueTime | credited | total | toast                                    | comment                    |
      | +1d     | 20:00   | 5        | 15    | Nice work! +5 cookies for you            | Completed again before due |
      | -1d     | 08:00   | 0        | 10    | Marked as done. No cookies for this one. | Completed again after due  |

  # --- Negative scenarios ---

  Scenario Outline: Non-assignee cannot mark an assigned task as done
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/tasks"
    And "<resident>" opens task "Task 1"
    Then button "Mark as done" is not displayed
    And task "Task 1" exists in Homekeeper

    Examples:
      | resident   | comment                              |
      | Resident 1 | Responsible manager, not assignee    |
      | Resident 2 | Another manager, not assignee        |

  Scenario: Unassigned task cannot be marked as done
    Given resident "Resident 1" exists
    And household "Household 1" exists with housemates "Housemate 1"
    And a task "Task 3" exists
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 3"
    Then button "Mark as done" is not displayed
    And task "Task 3" exists in Homekeeper

  Scenario: Housemate without the manager role cannot return a completed task
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 4" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=done"
    And "Resident 3" opens task "Task 4"
    Then button "Return task" is not displayed
    And task "Task 4" exists in Homekeeper

  Scenario: Assignee sees an error when marking a task concurrently reassigned to someone else as done
    Given resident "Resident 1" exists
    And resident "Resident 2" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 3, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently assigned to "Resident 2"
    And "Resident 3" clicks "Mark as done"
    Then message "Only the assignee can mark this task as done" is displayed

  Scenario: Assignee sees an error when marking a task concurrently marked as done
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently marked as done
    And "Resident 3" clicks "Mark as done"
    Then message "This task is already done." is displayed
