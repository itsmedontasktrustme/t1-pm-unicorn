Feature: Task creation

  Background:
    Given the following constants:
      | name            | value                                                                                                 |
      | tooLongTaskName | Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa |
      | maxTaskName     | Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  |
    And the following Google accounts:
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
      | alias   | household   | name                  | description                | due date | cookies | status    | assignee   |
      | Task 1  | Household 1 | Take out the rubbish  |                            |          |       1 | Available |            |
      | Task 2  | Household 1 | Clean the kitchen     | Clean the worktop and sink |      +1d |       5 | Available |            |
      | Task 3  | Household 1 | Water the plants      |                            |          |         | Assigned  | Resident 2 |
      | Task 4  | Household 1 | Vacuum the hallway    |                            |          |         | Assigned  | Resident 1 |
      | Task 5  | Household 1 | Clean the bathroom    |                            |          |         | Assigned  | Resident 2 |
      | Task 6  | Household 1 | Mop the kitchen floor |                            |          |         | Assigned  | Resident 1 |
      | Task 7  | Household 1 | Wipe the dining table |                            |          |         | Available |            |
      | Task 8  | Household 1 | Clean the windows     |                            |          |         | Assigned  | Resident 2 |
      | Task 9  | Household 1 | Clean the balcony     | Sweep the balcony floor    |      +1d |       5 | Assigned  | Resident 2 |
      | Task 10 | Household 1 | {maxTaskName}         | {repeat:2000:a}            |      +1d |     100 | Available |            |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Manager creates a task with only a name
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    And "<resident>" navigates to "/tasks"
    When "<resident>" clicks "+ Create task"
    And "<resident>" creates task "Task 1"
    Then message "Saved" is displayed
    And tasks "Task 1" exist in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                      |
      | <resident> | task      | create    | Created task "{Task 1.name}" for 1 cookies  |

    Examples:
      | resident   |
      | Resident 1 |
      | Resident 2 |

  Scenario: Manager creates a task with a description, due date, and cookies
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 2"
    Then message "Saved" is displayed
    And tasks "Task 2" exist in Homekeeper
    And task "Task 2" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                      |
      | Resident 1 | task      | create    | Created task "{Task 2.name}" for 5 cookies  |

  Scenario: Manager creates a task assigned to another housemate
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 3"
    Then message "Saved" is displayed
    And tasks "Task 3" exist in Homekeeper
    And task "Task 3" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                   |
      | Resident 1 | task      | create    | Created task "{Task 3.name}" for 1 cookies, assigned to housemate {Resident 2.id} |

  Scenario: Manager creates a task assigned to themselves
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 4"
    Then message "Saved" is displayed
    And tasks "Task 4" exist in Homekeeper
    And task "Task 4" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                            |
      | Resident 1 | task      | create    | Created task "{Task 4.name}" for 1 cookies, assigned to housemate {Resident 1.id} |

  Scenario: Housemate sees a newly assigned task in their assigned task list
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 5"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 5" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                            |
      | Resident 1 | task      | create    | Created task "{Task 5.name}" for 1 cookies, assigned to housemate {Resident 2.id} |

  Scenario: Manager sees a self-assigned task in their assigned task list
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 6"
    When "Resident 1" navigates to "/tasks?filter=mine"
    Then task "Task 6" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                            |
      | Resident 1 | task      | create    | Created task "{Task 6.name}" for 1 cookies, assigned to housemate {Resident 1.id} |

  Scenario: Housemate sees an unassigned task in the household task list
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 7"
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    Then task "Task 7" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                     |
      | Resident 1 | task      | create    | Created task "{Task 7.name}" for 1 cookies |

  Scenario: Housemate sees a task assigned to another housemate in the household task list
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 8"
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    Then task "Task 8" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                            |
      | Resident 1 | task      | create    | Created task "{Task 8.name}" for 1 cookies, assigned to housemate {Resident 2.id} |

  Scenario: Manager creates a task with all details and assigns it to a housemate
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 9"
    Then message "Saved" is displayed
    And tasks "Task 9" exist in Homekeeper
    And task "Task 9" is displayed in the task list for "Household 1"
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 9" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                            |
      | Resident 1 | task      | create    | Created task "{Task 9.name}" for 5 cookies, assigned to housemate {Resident 2.id} |

  Scenario: Manager creates a task with maximum allowed name, description, and cookies
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" creates task "Task 10"
    Then message "Saved" is displayed
    And tasks "Task 10" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                          |
      | Resident 1 | task      | create    | Created task "{Task 10.name}" for 100 cookies   |

  Scenario: Manager creates a task with trimmed name, custom due time, and cookie stepper buttons
    Given the following tasks:
      | alias   | household   | name               | description      | due date | due time | cookies | status    |
      | Task 11 | Household 1 | Tidy the bookshelf | Dust all shelves | +1d      | 14:30    |       3 | Available |
    And residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks"
    When "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "  Tidy the bookshelf  "
    And "Resident 1" sets task attribute "description" value to "  Dust all shelves  "
    And "Resident 1" sets task attribute "due date" value to "+1d"
    And "Resident 1" sets task attribute "due time" value to "14:30"
    And "Resident 1" clicks "More cookies"
    And "Resident 1" clicks "More cookies"
    And "Resident 1" clicks "Create task"
    Then message "Saved" is displayed
    And tasks "Task 11" exist in Homekeeper
    And task "Task 11" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                      |
      | Resident 1 | task      | create    | Created task "{Task 11.name}" for 3 cookies |

  Scenario: Task board displays open task grouping and interactive filter tabs with empty states
    Given the following tasks:
      | alias   | household   | name        | due date | due time | cookies | status    |
      | Task 12 | Household 1 | Urgent task | -1d      | 08:00    |       2 | Available |
      | Task 13 | Household 1 | Future task | +3d      | 20:00    |       4 | Available |
    And residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 12, Task 13" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    Then message "Overdue and today" is displayed
    And message "Later" is displayed
    And task "Task 12" is displayed in the task list for "Household 1"
    And task "Task 13" is displayed in the task list for "Household 1"
    When "Resident 1" clicks "Mine 0"
    Then message "You have no assigned tasks. Pick up an Available one to earn cookies." is displayed
    When "Resident 1" clicks "Done 0"
    Then message "No completed tasks yet." is displayed
    When "Resident 1" clicks "Available 2"
    Then task "Task 12" is displayed in the task list for "Household 1"
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Housemate without the manager role does not see the Create task button
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    Then message "All clear – no tasks yet!" is displayed
    And button "+ Create task" is not displayed
    And no domain audit records exist in Homekeeper

  Scenario: Housemate without the manager role cannot open the task creation form directly
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks/new"
    Then message "Only a manager can create and edit tasks" is displayed
    And no domain audit records exist in Homekeeper

  Scenario Outline: Manager cannot create a task with invalid values
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "<name>"
    And "Resident 1" sets task attribute "description" value to "<description>"
    And "Resident 1" sets task attribute "cookies" value to "<cookies>"
    And "Resident 1" sets task attribute "due date" value to "<dueDate>"
    And "Resident 1" clicks "Create task"
    Then message "<error>" is displayed
    And message "The task was not saved." is displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | name              | description     | cookies | dueDate | error                                                      | comment                  |
      |                   |                 | 1       |         | Please enter a task name (max 100 characters)              | Empty task name          |
      | {tooLongTaskName} |                 | 1       |         | Please enter a task name (max 100 characters)              | Name over 100 chars      |
      | Valid task        | {repeat:2001:a} | 1       |         | The description can have at most 2000 characters           | Description > 2000 chars |
      | Valid task        |                 | 0       |         | The number of cookies must be a whole number from 1 to 100 | Cookies below 1          |
      | Valid task        |                 | -1      |         | The number of cookies must be a whole number from 1 to 100 | Negative cookies         |
      | Valid task        |                 | 101     |         | The number of cookies must be a whole number from 1 to 100 | Cookies above 100        |
      | Valid task        |                 | 2.5     |         | The number of cookies must be a whole number from 1 to 100 | Non-integer cookies      |
      | Valid task        |                 | 1       | -1d     | The due date can’t be in the past                          | Due date in past         |

  Scenario: Manager cannot create a task with whitespace-only name
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "   "
    And "Resident 1" clicks "Create task"
    Then message "Please enter a task name (max 100 characters)" is displayed
    And message "The task was not saved." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when creating a task assigned to a concurrently removed housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "{Task 1.name}"
    And "Resident 1" selects "Resident 3" as task form assignee
    And "Resident 3" is concurrently removed from "Household 1"
    And "Resident 1" clicks "Create task"
    Then message "A task can only be assigned to a housemate of this household" is displayed
    And tasks "Task 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Manager cancels creating a task
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "{Task 1.name}"
    And "Resident 1" clicks "Cancel"
    Then tasks "Task 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees multi-field error summary when submitting multiple invalid task fields
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to ""
    And "Resident 1" sets task attribute "cookies" value to "0"
    And "Resident 1" clicks "Create task"
    Then message "Please fix 2 fields" is displayed
    And message "Please enter a task name (max 100 characters)" is displayed
    And message "The number of cookies must be a whole number from 1 to 100" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Former manager sees an error when creating a task after concurrently losing the manager role
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" clicks "+ Create task"
    And "Resident 2" sets task attribute "name" value to "{Task 1.name}"
    And "Resident 2" concurrently loses the manager role in "Household 1"
    And "Resident 2" clicks "Create task"
    Then message "Only a manager can create tasks" is displayed
    And tasks "Task 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error state is shown when backend fails to load tasks and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend is unreachable when loading tasks
    When "Resident 1" navigates to "/tasks"
    Then message "We couldn’t load the tasks. Check your connection and try again." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then task "Task 1" is displayed in the task list for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario: Server error state is shown when backend returns HTTP 500 while loading tasks and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when loading tasks
    When "Resident 1" navigates to "/tasks"
    Then message "Something went wrong on our side. Please try again in a moment." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then task "Task 1" is displayed in the task list for "Household 1"
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails while creating a task
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when saving a task
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" clicks "+ Create task"
    And "Resident 1" sets task attribute "name" value to "{Task 1.name}"
    And "Resident 1" clicks "Create task"
    Then message "Something went wrong on our side. Please try again." is displayed
    And tasks "Task 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper
