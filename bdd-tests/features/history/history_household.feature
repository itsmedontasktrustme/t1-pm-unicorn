Feature: Household history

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
      | alias        | household   | resident   | nickname | roles          |
      | Housemate 1  | Household 1 | Resident 1 |          | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home  | owner, manager |
      | Housemate 2  | Household 2 | Resident 1 |          | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 |          | manager        |
      | Housemate 4  | Household 1 | Resident 3 |          |                |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | completed date | status    |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 |                5 |      +1d |    20:00 |             0d | Done      |
      | Task 2 | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |      10 |               10 |      +1d |    20:00 |            -1d | Done      |
      | Task 3 | Household 1 | Clean the table  | Wipe after dinner    | Resident 3 |       5 |                0 |      -4d |    08:00 |            -3d | Done      |
      | Task 4 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 2 |       4 |                  |      +1d |    20:00 |                | Assigned  |
      | Task 5 | Household 1 | Wash the dishes  | Wash all dishes      |            |       3 |                  |          |          |                | Available |
      | Task 6 | Household 2 | Vacuum the floor | Vacuum living room   | Resident 1 |       8 |                8 |      +1d |    20:00 |             0d | Done      |
      | Task 7 | Household 1 | Mop the kitchen  | Mop the tile floor   | Resident 1 |       4 |                4 |      +1d |    20:00 |            -3d | Done      |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P |         +7d |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Housemate views completed tasks and cookie totals in household history
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1, Task 2, Task 3, Task 4, Task 5" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/history"
    Then message "Completed tasks and cookies in {Household 1.name}." is displayed
    And message "Cookies by housemate" is displayed
    And message "Completed tasks" is displayed
    And household history cookie totals are displayed in order:
      | resident   | cookies |
      | Resident 3 | 10      |
      | Resident 1 | 5       |
      | Resident 2 | 0       |
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |
      | Task 2 | Resident 3 | Resident 3 | 10      |
      | Task 3 | Resident 3 | Resident 3 | 0       |
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | comment            |
      | Resident 1 | Household owner    |
      | Resident 2 | Manager housemate  |
      | Resident 3 | Ordinary housemate |

  Scenario: Completed tasks in household history are grouped by completion day
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1, Task 2, Task 3, Task 7" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/history"
    Then household history displays groups:
      | group     | tasks          |
      | Today     | Task 1         |
      | Yesterday | Task 2         |
      | -3d       | Task 3, Task 7 |
    And no domain audit records exist in Homekeeper

  Scenario: Household history displays empty state when no tasks have been completed yet
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 4, Task 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/history"
    Then message "There are no completed tasks in this household yet" is displayed
    And message "When housemates finish tasks, you’ll see who did what, who marked it done and the cookies they earned." is displayed
    And button "Go to Task board" is displayed
    When "Resident 1" clicks "Go to Task board"
    Then "tasks" page is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Switching household updates the household history view
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And tasks "Task 1, Task 2, Task 6" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/history"
    Then message "Completed tasks and cookies in {Household 1.name}." is displayed
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |
      | Task 2 | Resident 3 | Resident 3 | 10      |
    When "Resident 1" selects "Household 2" in the household switcher
    Then message "Completed tasks and cookies in {Household 2.name}." is displayed
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 6 | Resident 1 | Resident 1 | 8       |
    And no domain audit records exist in Homekeeper

  Scenario: Household history shows the housemate's private household nickname
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history"
    Then message "Completed tasks and cookies in {Housemate 1a.nickname}." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Returned task disappears from household history and its cookies stop counting
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    When "Resident 1" navigates to "/history"
    Then household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |
    And household history cookie totals are displayed in order:
      | resident   | cookies |
      | Resident 1 | 5       |
      | Resident 3 | 0       |

  Scenario: Former housemate who left the household stays in household history under their nickname
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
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
    And "Resident 1" navigates to "/history"
    Then household history cookie totals are displayed in order:
      | resident   | cookies |
      | Resident 3 | 10      |
      | Resident 1 | 5       |
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 2 | Resident 3 | Resident 3 | 10      |
      | Task 1 | Resident 1 | Resident 1 | 5       |

  Scenario: Deleted resident account stays in household history under their nickname
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    When "Resident 1" signs in with Google
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/history"
    Then household history cookie totals are displayed in order:
      | resident   | cookies |
      | Resident 3 | 10      |
      | Resident 1 | 5       |
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 2 | Resident 3 | Resident 3 | 10      |
      | Task 1 | Resident 1 | Resident 1 | 5       |

  Scenario: Removed housemate's completed tasks and cookies remain visible under their nickname
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 3.nickname} was removed from {Household 1.name}" is displayed
    When "Resident 1" navigates to "/history"
    Then household history cookie totals are displayed in order:
      | resident   | cookies |
      | Resident 3 | 10      |
      | Resident 1 | 5       |
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 2 | Resident 3 | Resident 3 | 10      |
      | Task 1 | Resident 1 | Resident 1 | 5       |

  Scenario: Newly joined housemate sees tasks completed before they joined
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    And "Resident 3" clicks "Join household"
    Then "home" page is displayed
    When "Resident 3" navigates to "/history"
    Then household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |

  # --- Negative scenarios ---

  Scenario: Error state is shown when backend is unreachable while loading household history and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend is unreachable when loading household history
    When "Resident 1" navigates to "/history"
    Then message "We couldn’t load the history. Check your connection and try again." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then message "Cookies by housemate" is displayed
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |
    And no domain audit records exist in Homekeeper

  Scenario: Server error state is shown when backend returns HTTP 500 while loading household history and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when loading household history
    When "Resident 1" navigates to "/history"
    Then message "Something went wrong on our side. Please try again in a moment." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then message "Cookies by housemate" is displayed
    And household history lists completed tasks:
      | task   | assignee   | marked by  | cookies |
      | Task 1 | Resident 1 | Resident 1 | 5       |
    And no domain audit records exist in Homekeeper
