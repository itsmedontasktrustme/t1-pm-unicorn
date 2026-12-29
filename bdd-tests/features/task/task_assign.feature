Feature: Task assignment

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 2 | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | manager        |
      | Housemate 4 | Household 1 | Resident 3 |                |
    And the following tasks:
      | alias   | household   | name             | description          | assignee   | cookies | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants |            |       5 | Available |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 2 |       5 | Assigned  |
      | Task 1b | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 | Assigned  |
      | Task 1c | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 | Assigned  |
      | Task 2  | Household 1 | Clean the table  | Wipe after dinner    | Resident 2 |       5 | Assigned  |
      | Task 2a | Household 1 | Clean the table  | Wipe after dinner    | Resident 3 |       5 | Assigned  |
      | Task 2b | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 |       5 | Assigned  |
      | Task 2c | Household 1 | Clean the table  | Wipe after dinner    |            |       5 | Available |
      | Task 3  | Household 1 | Take out rubbish | Empty the bins       | Resident 1 |       3 | Assigned  |
      | Task 3a | Household 1 | Take out rubbish | Empty the bins       | Resident 2 |       3 | Assigned  |
      | Task 4  | Household 1 | Sweep the hall   | Sweep the floor      | Resident 3 |       2 | Done      |
    And user is on the sign-in page
  # --- Positive scenarios ---

  Scenario: Assign dialog is displayed when a manager clicks Assign
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    And button "Cancel" is displayed
    And button "Assign" is disabled
    And no domain audit records exist in Homekeeper

  @TC-F-US7-01 @TC-F-US7-02
  Scenario Outline: Manager assigns an available task
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 1" selects "<assignee>" as assignee
    And "Resident 1" clicks "Assign to <target>"
    Then message "<toast>" is displayed
    And tasks "<result>" exist in Homekeeper
    And task "<result>" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                     |
      | Resident 1 | task      | update    | Assigned task "{Task 1.name}" to housemate {<assignee>.id} |

    Examples:
      | assignee   | target                | result  | toast                             | comment                     |
      | Resident 2 | {Resident 2.nickname} | Task 1a | Assigned to {Resident 2.nickname} | Assign to manager housemate |
      | Resident 3 | {Resident 3.nickname} | Task 1c | Assigned to {Resident 3.nickname} | Assign to ordinary housemate |
      | Resident 1 | me                    | Task 1b | Assigned to you                   | Assign to themselves        |

  @TC-F-US7-03
  Scenario: Housemate sees a newly assigned task in their Mine filter
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 1" selects "Resident 2" as assignee
    And "Resident 1" clicks "Assign to {Resident 2.nickname}"
    Then message "Assigned to {Resident 2.nickname}" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=available"
    Then task "Task 1" is not displayed in the task list for "Household 1"
    When "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 1a" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                   |
      | Resident 1 | task      | update    | Assigned task "{Task 1.name}" to housemate {Resident 2.id} |

  Scenario: Reassign dialog keeps confirm disabled for current assignee and warns when switching
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    Then message "Reassign task" is displayed
    And button "Cancel" is displayed
    And button "Assign" is disabled
    When "Resident 1" selects "Resident 3" as assignee
    Then message "{Resident 2.nickname} will no longer see this task in their list." is displayed
    And button "Assign to {Resident 3.nickname}" is displayed
    And no domain audit records exist in Homekeeper

  @TC-F-US7-04 @TC-F-US7-06 @TC-F-US7-07
  Scenario Outline: Manager reassigns an assigned task
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "<initial>" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "<initial>"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "<assignee>" as assignee
    And "Resident 1" clicks "Assign to <target>"
    Then message "<toast>" is displayed
    And tasks "<result>" exist in Homekeeper
    And task "<result>" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                        |
      | Resident 1 | task      | update    | Assigned task "{<initial>.name}" to housemate {<assignee>.id} |

    Examples:
      | initial | assignee   | target              | result  | toast                     | comment                                |
      | Task 2  | Resident 3 | {Resident 3.nickname} | Task 2a | Assigned to {Resident 3.nickname} | Reassign from one housemate to another |
      | Task 2  | Resident 1 | me                    | Task 2b | Assigned to you                   | Reassign from housemate to themselves  |
      | Task 3  | Resident 2 | {Resident 2.nickname} | Task 3a | Assigned to {Resident 2.nickname} | Reassign from themselves to housemate  |

  @TC-F-US7-05 @TC-US7-05
  Scenario: Reassignment moves the task between housemates' Mine filters
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.nickname}"
    Then message "Assigned to {Resident 3.nickname}" is displayed
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks?filter=mine"
    Then task "Task 2" is not displayed in the task list for "Household 1"
    When "Resident 2" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks?filter=mine"
    Then task "Task 2a" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                     |
      | Resident 1 | task      | update    | Assigned task "{Task 2.name}" to housemate {Resident 3.id} |

  Scenario: Manager cancels assigning a task
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    When "Resident 1" clicks "Cancel"
    Then tasks "Task 1" exist in Homekeeper
    And task "Task 1" is displayed in the task list for "Household 1"
    And no domain audit records exist in Homekeeper

  @TC-F-US7-08
  Scenario: Reassigned task keeps its saved assignment and original details after reload
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.nickname}"
    Then message "Assigned to {Resident 3.nickname}" is displayed
    When reloads the page
    Then tasks "Task 2a" exist in Homekeeper
    And task "Task 2a" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                     |
      | Resident 1 | task      | update    | Assigned task "{Task 2.name}" to housemate {Resident 3.id} |

  Scenario: Another manager assigns and reassigns a task created by someone else
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Assign"
    And "Resident 2" selects "Resident 2" as assignee
    And "Resident 2" clicks "Assign to me"
    Then message "Assigned to you" is displayed
    And tasks "Task 1a" exist in Homekeeper
    When "Resident 2" clicks "Reassign"
    And "Resident 2" selects "Resident 1" as assignee
    And "Resident 2" clicks "Assign to {Resident 1.nickname}"
    Then message "Assigned to {Resident 1.nickname}" is displayed
    And tasks "Task 1b" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                     |
      | Resident 2 | task      | update    | Assigned task "{Task 1.name}" to housemate {Resident 2.id} |
      | Resident 2 | task      | update    | Assigned task "{Task 1.name}" to housemate {Resident 1.id} |

  Scenario: Manager removes the assignee from an assigned task
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Remove {Resident 2.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    And message "“{Task 2.name}” stays TO DO without {Resident 2.nickname} and becomes Available. Anyone can pick it up." is displayed
    And button "Cancel" is displayed
    And button "Remove assignee" is displayed
    When "Resident 1" clicks "Remove assignee"
    Then message "The task is available again" is displayed
    And tasks "Task 2c" exist in Homekeeper
    And task "Task 2c" is displayed in the task detail view for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                         |
      | Resident 1 | task      | update    | Removed the assignee of task "{Task 2.name}"   |

  Scenario: Manager cancels removing the assignee from an assigned task
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Remove {Resident 2.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    When "Resident 1" clicks "Cancel"
    Then tasks "Task 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Another manager removes the assignee and the task moves from Mine to Available
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2a" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 2a"
    And "Resident 2" clicks "Remove {Resident 3.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    When "Resident 2" clicks "Remove assignee"
    Then message "The task is available again" is displayed
    And tasks "Task 2c" exist in Homekeeper
    When "Resident 2" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks?filter=mine"
    Then task "Task 2a" is not displayed in the task list for "Household 1"
    When "Resident 3" navigates to "/tasks?filter=available"
    Then task "Task 2c" is displayed in the task list for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                        |
      | Resident 2 | task      | update    | Removed the assignee of task "{Task 2a.name}" |

  # --- Negative scenarios ---

  @TC-US7-01
  Scenario: Manager cannot assign or remove assignee on a completed task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 4"
    Then button "Assign" is not displayed
    And button "Reassign" is not displayed
    And button "Remove {Resident 3.nickname} from this task" is not displayed
    And tasks "Task 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  @TC-US7-07
  Scenario: Housemate without the manager role cannot assign an available task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 1"
    Then button "Assign" is not displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Housemate without the manager role cannot reassign or remove assignee on an assigned task
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2, Task 1c" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/tasks"
    And "Resident 3" opens task "Task 2"
    Then button "Reassign" is not displayed
    And button "Remove {Resident 2.nickname} from this task" is not displayed
    When "Resident 3" navigates to "/tasks?filter=mine"
    And "Resident 3" opens task "Task 1c"
    Then button "Reassign" is not displayed
    And button "Remove {Resident 3.nickname} from this task" is not displayed
    And tasks "Task 2, Task 1c" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  @TC-US7-02
  Scenario: Resident from another household is not offered as an assignee
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    Then message "Assign task" is displayed
    And message "{Resident 2.nickname}" is not displayed
    And no domain audit records exist in Homekeeper

  @TC-US7-03
  Scenario: Manager sees an error when assigning a task to a concurrently removed housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And "Resident 3" is concurrently removed from "Household 1"
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.nickname}"
    Then message "A task can only be assigned to a housemate of this household" is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when reassigning a task concurrently marked as done
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Reassign"
    And task "Task 2" is concurrently marked as done
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.nickname}"
    Then message "A task with the status DONE cannot be assigned" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when removing assignee from a task concurrently marked as done
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Remove {Resident 2.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    When task "Task 2" is concurrently marked as done
    And "Resident 1" clicks "Remove assignee"
    Then message "A task with the status DONE cannot be unassigned" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when assigning a concurrently deleted task
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Assign"
    And task "Task 1" is concurrently deleted
    And "Resident 1" selects "Resident 3" as assignee
    And "Resident 1" clicks "Assign to {Resident 3.nickname}"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Manager sees an error when removing assignee from a concurrently deleted task
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Remove {Resident 2.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    When task "Task 2" is concurrently deleted
    And "Resident 1" clicks "Remove assignee"
    Then message "This task no longer exists" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Former manager sees an error when assigning a task after concurrently losing the manager role
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Assign"
    And "Resident 2" concurrently loses the manager role in "Household 1"
    And "Resident 2" selects "Resident 3" as assignee
    And "Resident 2" clicks "Assign to {Resident 3.nickname}"
    Then message "Only a manager can assign this task" is displayed
    And tasks "Task 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Former manager sees an error when removing assignee after concurrently losing the manager role
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 2a" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 2a"
    And "Resident 2" clicks "Remove {Resident 3.nickname} from this task"
    Then message "Remove the assignee?" is displayed
    When "Resident 2" concurrently loses the manager role in "Household 1"
    And "Resident 2" clicks "Remove assignee"
    Then message "Only a manager can remove the assignee" is displayed
    And tasks "Task 2a" exist in Homekeeper
    And no domain audit records exist in Homekeeper
