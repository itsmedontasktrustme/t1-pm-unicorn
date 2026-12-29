Feature: Task completion

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
      | Resident 4 | Karel Dvořák  | Karel    | karel.dvorak@homekeeper.ci |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 3 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
      | Housemate 5 | Household 1 | Resident 4 |                |
    And the following tasks:
      | alias   | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 |                  |      +1d |    20:00 | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 3 |       5 |                  |      -1d |    08:00 | Assigned  |
      | Task 2a | Household 1 | Clean the table  | Wipe after dinner    | Resident 3 |       5 |                0 |      -1d |    08:00 | Done      |
      | Task 3  | Household 1 | Sweep the hall   | Sweep the floor      |            |       5 |                  |          |          | Available |
      | Task 4  | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 4a | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       5 |                0 |      +1d |    20:00 | Assigned  |
      | Task 4b | Household 1 | Take out rubbish | Empty the bins       |            |       5 |                0 |      +1d |    20:00 | Available |
      | Task 4c | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       8 |                8 |      +1d |    20:00 | Done      |
      | Task 5  | Household 1 | Vacuum the floor | Vacuum living room   | Resident 3 |      10 |               10 |      +1d |    20:00 | Done      |
      | Task 6  | Household 2 | Wipe the counter | Wipe kitchen counter | Resident 3 |       1 |                  |          |          | Assigned  |
      | Task 6a | Household 2 | Wipe the counter | Wipe kitchen counter | Resident 3 |       1 |                1 |          |          | Done      |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Resident completes a task
    Given the following tasks:
      | alias     | household   | name             | description          | assignee   | cookies | credited cookies | due date  | due time  | status   |
      | Task 100  | Household 1 | Water the plants | Water all the plants | <assignee> |       5 |                  | <dueDate> | <dueTime> | Assigned |
      | Task 100a | Household 1 | Water the plants | Water all the plants | <assignee> |       5 | <credited>       | <dueDate> | <dueTime> | Done     |
    And residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 100" exist
    And "<assignee>" is signed in
    And "<assignee>" selects "Household 1" in the household switcher
    When "<assignee>" navigates to "/tasks"
    And "<assignee>" clicks "Mark as done" for task "Task 100"
    Then message "<toast>" is displayed
    And tasks "Task 100a" exist in Homekeeper
    When "<assignee>" navigates to "/tasks?filter=done"
    Then task "Task 100a" is displayed in the task list for "Household 1"
    And task "Task 100a" is displayed in the task detail view for "Household 1"
    When "<assignee>" navigates to "/home"
    Then the cookie total for "<assignee>" is "<credited>"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action        |
      | <assignee> | task      | update    | <auditAction> |

    Examples:
      | assignee   | dueDate | dueTime | credited | toast                                    | auditAction                                                                   | comment                    |
      | Resident 3 |         |         | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | No due date                |
      | Resident 3 | +0d     | +5m     | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Due today, still on time   |
      | Resident 3 | +365d   |         | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Due in a year              |
      | Resident 3 | +365d   | 00:00   | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Due in a year at midnight  |
      | Resident 3 | +0d     | -1m     | 0        | Marked as done. No cookies for this one. | Marked task "{Task 100.name}" as done (after the due date, no cookies)        | Overdue today              |
      | Resident 3 | -1d     | 08:00   | 0        | Marked as done. No cookies for this one. | Marked task "{Task 100.name}" as done (after the due date, no cookies)        | Overdue yesterday          |
      | Resident 3 | -365d   |         | 0        | Marked as done. No cookies for this one. | Marked task "{Task 100.name}" as done (after the due date, no cookies)        | Overdue a year ago         |
      | Resident 1 |         |         | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Owner completes on time    |
      | Resident 1 | +0d     | +5m     | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Owner completes before due |
      | Resident 1 | +0d     | -1m     | 0        | Marked as done. No cookies for this one. | Marked task "{Task 100.name}" as done (after the due date, no cookies)        | Owner completes overdue    |
      | Resident 2 | +0d     | +5m     | 5        | Nice work! +5 cookies for you            | Marked task "{Task 100.name}" as done (5 cookies credited)                    | Manager completes on time  |
      | Resident 2 | +0d     | -1m     | 0        | Marked as done. No cookies for this one. | Marked task "{Task 100.name}" as done (after the due date, no cookies)        | Manager completes overdue  |

  Scenario: Assignee completes a task from the task detail view
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And "Resident 3" clicks "Mark as done"
    Then message "Nice work! +5 cookies for you" is displayed
    And tasks "Task 1a" exist in Homekeeper
    And task "Task 1a" is displayed in the task detail view for "Household 1"
    And the header cookie total is "5"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                  |
      | Resident 3 | task      | update    | Marked task "{Task 1.name}" as done (5 cookies credited) |

  Scenario: Overdue task detail warns assignee that no cookies will be awarded
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    Then message "It can still be marked as done, but you get no cookies for it." is displayed
    When "Resident 3" clicks "Mark as done"
    Then message "Marked as done. No cookies for this one." is displayed
    And tasks "Task 2a" exist in Homekeeper
    And task "Task 2a" is displayed in the task detail view for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                               |
      | Resident 3 | task      | update    | Marked task "{Task 2.name}" as done (after the due date, no cookies) |

  Scenario: Completed task moves from Mine filter to Done filter and preserves its details after reload
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=mine"
    And "Resident 3" clicks "Mark as done" for task "Task 1"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 3" navigates to "/tasks?filter=done"
    And reloads the page
    Then task "Task 1a" is displayed in the task list for "Household 1"
    And task "Task 1a" is displayed in the task detail view for "Household 1"
    And the header cookie total is "5"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                   |
      | Resident 3 | task      | update    | Marked task "{Task 1.name}" as done (5 cookies credited) |

  Scenario: Manager cancels returning a completed task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    And message "“{Task 4.name}” goes back to TO DO and stays with {Resident 3.nickname}. Its cookies are no longer counted." is displayed
    And button "Cancel" is displayed
    And button "Return task" is displayed
    When "Resident 1" clicks "Cancel"
    Then tasks "Task 4" exist in Homekeeper
    And task "Task 4" is displayed in the task detail view for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario Outline: Manager returns a completed task and its cookies stop counting
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 4" exist
    And "<manager>" is signed in
    And "<manager>" selects "Household 1" in the household switcher
    When "<manager>" navigates to "/tasks?filter=done"
    And "<manager>" opens task "Task 4"
    And "<manager>" clicks "Return task"
    Then message "Return this task?" is displayed
    When "<manager>" clicks "Return task"
    Then message "Task returned" is displayed
    And tasks "Task 4a" exist in Homekeeper
    And task "Task 4a" is displayed in the task detail view for "Household 1"
    When "<manager>" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "0"
    And the following audit records exist in Homekeeper:
      | actor     | component | operation | action                               |
      | <manager> | task      | update    | Returned task "{Task 4.name}" to TO DO |

    Examples:
      | manager    | comment                      |
      | Resident 1 | Task creator / owner         |
      | Resident 2 | Another manager in household |

  Scenario Outline: Only the latest completion determines the cookie award
    Given the following tasks:
      | alias     | household   | name             | description    | assignee   | cookies | credited cookies | due date  | due time  | status |
      | Task 200  | Household 1 | Take out rubbish | Empty the bins | Resident 3 |       5 |                5 | <dueDate> | <dueTime> | Done   |
      | Task 200a | Household 1 | Take out rubbish | Empty the bins | Resident 3 |       5 | <credited>       | <dueDate> | <dueTime> | Done   |
    And residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 5, Task 200" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 200"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    And "Resident 3" clicks "Mark as done" for task "Task 200"
    Then message "<toast>" is displayed
    And tasks "Task 200a" exist in Homekeeper
    When "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "<total>"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                   |
      | Resident 1 | task      | update    | Returned task "{Task 200.name}" to TO DO |
      | Resident 3 | task      | update    | <auditAction>                            |

    Examples:
      | dueDate | dueTime | credited | total | toast                                    | auditAction                                                            | comment                    |
      | +1d     | 20:00   | 5        | 15    | Nice work! +5 cookies for you            | Marked task "{Task 200.name}" as done (5 cookies credited)             | Completed again before due |
      | -1d     | 08:00   | 0        | 10    | Marked as done. No cookies for this one. | Marked task "{Task 200.name}" as done (after the due date, no cookies) | Completed again after due  |

  Scenario: Returning a DONE task whose assignee left the household makes it Available without an assignee
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then "welcome" page is displayed
    When "Resident 3" signs out
    And "Resident 1" signs in with Google
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    And message "“{Task 4.name}” goes back to TO DO. Its cookies are no longer counted." is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    And tasks "Task 4b" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                 |
      | Resident 3 | housemate | delete    | Left the household                                                     |
      | Resident 1 | task      | update    | Returned task "{Task 4.name}" to TO DO, unassigned (the assignee left) |

  Scenario: Returning a completed task allows editing its cookies and awards the updated amount on completion
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    When "Resident 1" clicks "Edit task"
    And "Resident 1" sets task attribute "cookies" value to "8"
    And "Resident 1" clicks "Save changes"
    Then message "Saved" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    And "Resident 3" clicks "Mark as done" for task "Task 4c"
    Then message "Nice work! +8 cookies for you" is displayed
    And tasks "Task 4c" exist in Homekeeper
    When "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "8"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                   |
      | Resident 1 | task      | update    | Returned task "{Task 4.name}" to TO DO                   |
      | Resident 1 | task      | update    | Edited task "{Task 4.name}"                              |
      | Resident 3 | task      | update    | Marked task "{Task 4.name}" as done (8 cookies credited) |

  Scenario: Cookies are calculated per household independently including a 1-cookie task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And tasks "Task 4, Task 6" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 2" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" clicks "Mark as done" for task "Task 6"
    Then message "Nice work! +1 cookies for you" is displayed
    And tasks "Task 6a" exist in Homekeeper
    When "Resident 3" navigates to "/home"
    Then the cookie total for "Resident 3" is "1"
    When "Resident 3" selects "Household 1" in the household switcher
    Then the cookie total for "Resident 3" is "5"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                  |
      | Resident 3 | task      | update    | Marked task "{Task 6.name}" as done (1 cookies credited) |

  # --- Negative scenarios ---

  Scenario Outline: Non-assignee cannot mark an assigned task as done
    Given residents "Resident 1, Resident 2, Resident 3, Resident 4" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4, Housemate 5" exist
    And tasks "Task 1" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/tasks"
    And "<resident>" opens task "Task 1"
    Then button "Mark as done" is not displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | comment                                 |
      | Resident 1 | Owner and manager, not assignee         |
      | Resident 2 | Manager, not assignee                   |
      | Resident 4 | Ordinary housemate, not assignee        |

  Scenario: Unassigned task cannot be marked as done
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 3"
    Then button "Mark as done" is not displayed
    And tasks "Task 3" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate without the manager role cannot return a completed task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks?filter=done"
    And "Resident 3" opens task "Task 4"
    Then button "Return task" is not displayed
    And tasks "Task 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Assignee sees an error when marking a task concurrently reassigned to someone else as done
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently assigned to "Resident 2"
    And "Resident 3" clicks "Mark as done"
    Then message "Only the assignee can mark this task as done" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Assignee sees an error when marking a task concurrently marked as done
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently marked as done
    And "Resident 3" clicks "Mark as done"
    Then message "This task is already done." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Assignee sees an error when marking a concurrently unassigned task as done
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently unassigned
    And "Resident 3" clicks "Mark as done"
    Then message "Assign the task before marking it as done" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Former manager sees an error when returning a completed task after concurrently losing the manager role
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks?filter=done"
    And "Resident 2" opens task "Task 4"
    And "Resident 2" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 2" concurrently loses the manager role in "Household 1"
    And "Resident 2" clicks "Return task"
    Then message "Only a manager can return a completed task" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Assignee sees an error when marking a concurrently deleted task as done
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    And task "Task 1" is concurrently deleted
    And "Resident 3" clicks "Mark as done"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when returning a concurrently deleted task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When task "Task 4" is concurrently deleted
    And "Resident 1" clicks "Return task"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper
