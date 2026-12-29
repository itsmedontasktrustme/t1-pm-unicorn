Feature: Housemate profile view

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
      | alias        | household   | resident   | roles          |
      | Housemate 1  | Household 1 | Resident 1 | owner, manager |
      | Housemate 2  | Household 2 | Resident 2 | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 | manager        |
      | Housemate 4  | Household 1 | Resident 3 |                |
      | Housemate 4a | Household 1 | Resident 3 | manager        |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | status   |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 |                  |      +1d |    20:00 | Assigned |
      | Task 2 | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       8 |                8 |      +1d |    20:00 | Done     |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Housemate views another housemate's profile without seeing their full name or email
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/people"
    And "Resident 2" clicks "{Resident 3.nickname}"
    Then message "{Resident 3.nickname}" is displayed
    And message "{Task 1.name}" is displayed
    And message "{Task 2.name}" is displayed
    And message "{Resident 3.name}" is not displayed
    And message "{Resident 3.email}" is not displayed
    And button "Manage" is not displayed
    And no domain audit records exist in Homekeeper

  Scenario: Owner can manage roles and remove a housemate directly from their profile
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "{Resident 3.nickname}"
    Then button "Manage" is displayed
    When "Resident 1" clicks "Manage"
    And "Resident 1" clicks "Grant manager role"
    Then message "{Resident 3.nickname} is now a manager" is displayed
    And housemates "Housemate 4a" exist in Homekeeper
    When "Resident 1" clicks "Manage"
    And "Resident 1" clicks "Remove from household"
    Then message "Remove {Resident 3.nickname}?" is displayed
    When "Resident 1" clicks "Remove"
    Then message "Housemates of {Household 1.name} and their roles." is displayed
    And housemates "Housemate 4" do not exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                  |
      | Resident 1 | housemate | update    | Granted the manager role                |
      | Resident 1 | housemate | delete    | Removed from the household by the owner |

  Scenario: Housemate profile displays empty states when the housemate has no tasks
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "{Resident 3.nickname}"
    Then message "Nothing assigned yet" is displayed
    And message "No completed tasks yet — cookies will show up here." is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Navigating to own member profile URL redirects to own profile page
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to profile of resident "Resident 1"
    Then "profile" page is displayed for resident "Resident 1"
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Resident cannot view profile of a resident who is not a housemate of the household
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to profile of resident "Resident 2"
    Then message "This housemate isn’t here" is displayed
    And no domain audit records exist in Homekeeper

  Scenario: Server error state is shown when backend fails to load a housemate profile and recovers on retry
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And backend returns server error when loading housemate profile
    When "Resident 1" navigates to profile of resident "Resident 3"
    Then message "Something went wrong on our side. Please try again in a moment." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then message "{Resident 3.nickname}" is displayed
    And no domain audit records exist in Homekeeper
