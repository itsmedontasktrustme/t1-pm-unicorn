Feature: Personal history across households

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
      | alias        | household   | resident   | nickname   | roles          |
      | Housemate 1  | Household 1 | Resident 1 |            | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home    | owner, manager |
      | Housemate 2  | Household 2 | Resident 1 |            | owner, manager |
      | Housemate 2a | Household 2 | Resident 1 | City Flat  | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 |            | manager        |
      | Housemate 4  | Household 1 | Resident 3 |            |                |
      | Housemate 5  | Household 2 | Resident 3 |            | owner, manager |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | completed date | status   |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 |                5 |      +1d |    20:00 |             0d | Done     |
      | Task 2 | Household 2 | Vacuum the floor | Vacuum living room   | Resident 1 |       8 |                8 |      +1d |    20:00 |            -1d | Done     |
      | Task 3 | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |      10 |               10 |      +1d |    20:00 |             0d | Done     |
      | Task 4 | Household 1 | Clean the table  | Wipe after dinner    | Resident 1 |       5 |                0 |      -4d |    08:00 |            -3d | Done     |
      | Task 5 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 1 |       4 |                  |      +1d |    20:00 |                | Assigned |
      | Task 6 | Household 1 | Wipe the counter | Wipe kitchen counter | Resident 1 |       1 |                1 |      +1d |    20:00 |             0d | Done     |
      | Task 7 | Household 2 | Mop the balcony  | Mop balcony tiles    | Resident 3 |       8 |                8 |      +1d |    20:00 |            -1d | Done     |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident views their completed tasks and total cookies across multiple households
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And tasks "Task 1, Task 2, Task 3, Task 4, Task 5" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/history"
    And "Resident 1" clicks "Mine"
    Then message "Your completed tasks and cookies across all your households." is displayed
    And personal history displays total "13" cookies
    And personal history displays per-household cookie split:
      | household   | cookies |
      | Household 1 | 5       |
      | Household 2 | 8       |
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 1 | Household 1 | 5       |
      | Task 2 | Household 2 | 8       |
      | Task 4 | Household 1 | 0       |
    And no domain audit records exist in Homekeeper

  Scenario: Selected Mine view persists in URL after page reload
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history"
    And "Resident 1" clicks "Mine"
    And reloads the page
    Then message "Your completed tasks and cookies across all your households." is displayed
    And personal history displays total "5" cookies
    And no domain audit records exist in Homekeeper

  Scenario: Personal history uses singular cookie label when total is 1 cookie
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history?view=mine"
    Then message "cookie in total" is displayed
    And message "cookies in total" is not displayed
    And personal history displays total "1" cookies
    And no domain audit records exist in Homekeeper

  Scenario: Personal history shows private household nicknames in split and task tags
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1a, Housemate 2a" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history?view=mine"
    Then personal history displays per-household cookie split:
      | household               | cookies |
      | {Housemate 1a.nickname} | 5       |
      | {Housemate 2a.nickname} | 8       |
    And personal history lists completed tasks:
      | task   | household               | cookies |
      | Task 1 | {Housemate 1a.nickname} | 5       |
      | Task 2 | {Housemate 2a.nickname} | 8       |
    And no domain audit records exist in Homekeeper

  Scenario: Personal history displays empty state when resident has not completed any tasks
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 3, Task 5" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/history?view=mine"
    Then personal history displays total "0" cookies
    And message "You haven’t completed any tasks yet" is displayed
    And message "Pick up an available task to earn your first cookies." is displayed
    And button "Go to Task board" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Personal history excludes households the resident has left
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 3" exist
    And "Resident 3" is signed in
    And "Resident 3" selects "Household 1" in the household switcher
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Leave household"
    Then message "Leave {Household 1.name}?" is displayed
    When "Resident 3" clicks "Leave household"
    Then "welcome" page is displayed
    When "Resident 3" navigates to "/history?view=mine"
    Then personal history displays total "0" cookies
    And message "You haven’t completed any tasks yet" is displayed

  Scenario: Personal history excludes a household the resident was removed from
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 5" exist
    And tasks "Task 3, Task 7" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "{Resident 3.nickname} was removed from {Household 1.name}" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/history?view=mine"
    Then personal history displays total "8" cookies
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 7 | Household 2 | 8       |

  Scenario: Personal history excludes completed tasks and cookies of a deleted household
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    And "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then message "{Household 1.name} was deleted" is displayed
    When "Resident 1" navigates to "/history?view=mine"
    Then personal history displays total "8" cookies
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 2 | Household 2 | 8       |

  Scenario: Returned task disappears from personal history and total cookies
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1, Task 6" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 1"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    When "Resident 1" navigates to "/history?view=mine"
    Then personal history displays total "1" cookies
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 6 | Household 1 | 1       |

  # --- Negative scenarios ---

  Scenario: Error state is shown when backend is unreachable while loading personal history and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And backend is unreachable when loading personal history
    When "Resident 1" navigates to "/history?view=mine"
    Then message "We couldn’t load your history. Check your connection and try again." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then personal history displays total "5" cookies
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 1 | Household 1 | 5       |
    And no domain audit records exist in Homekeeper

  Scenario: Server error state is shown when backend returns HTTP 500 while loading personal history and recovers on retry
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And backend returns server error when loading personal history
    When "Resident 1" navigates to "/history?view=mine"
    Then message "Something went wrong on our side. Please try again in a moment." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then personal history displays total "5" cookies
    And personal history lists completed tasks:
      | task   | household   | cookies |
      | Task 1 | Household 1 | 5       |
    And no domain audit records exist in Homekeeper
