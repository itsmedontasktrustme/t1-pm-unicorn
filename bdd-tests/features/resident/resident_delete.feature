Feature: Resident account deletion

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          | description  |
      | Household 1 | Novákovi      | Family house |
      | Household 2 | Byt Vinohrady |              |
    And the following housemates:
      | alias       | household   | resident   | status | roles          |
      | Housemate 1 | Household 1 | Resident 1 | member | owner, manager |
      | Housemate 2 | Household 2 | Resident 3 | member | owner, manager |
      | Housemate 3 | Household 1 | Resident 2 | member | manager        |
      | Housemate 4 | Household 1 | Resident 3 | member |                |
    And the following tasks:
      | alias   | household   | name             | description          | manager    | assignee   | cookies | credited cookies | due date | due time | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 1 | Resident 3 |       5 |                  |          |          | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants | Resident 1 |            |       5 |                  |          |          | Available |
      | Task 2  | Household 1 | Take out rubbish | Empty the bins       | Resident 1 | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 2a | Household 1 | Take out rubbish | Empty the bins       | Resident 1 |            |       5 |                0 |      +1d |    20:00 | Available |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident cancels deleting their account
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And household "Household 2" exists with housemates "Housemate 2"
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Deleted with your account — you are the only housemate" is displayed
    And message "{Household 2.name}" is displayed
    And message "You’ll leave" is displayed
    And message "{Household 1.name}" is displayed
    And message "Tasks assigned to you there go back to TO DO without an assignee." is displayed
    And message "Your completed tasks and cookies stay in their history under your nickname." is displayed
    And message "Your name and e-mail are deleted." is displayed
    And button "Cancel" is displayed
    And button "Delete account" is displayed
    When "Resident 3" clicks "Cancel"
    Then resident "Resident 3" exists in Homekeeper
    And household "Household 1" exists in Homekeeper
    And household "Household 2" exists in Homekeeper

  Scenario: Resident deletes their account, sole-member household is deleted, and open tasks become available
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And household "Household 2" exists with housemates "Housemate 2"
    And a task "Task 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 3" is anonymized in Homekeeper
    And household "Household 1" exists in Homekeeper
    And household "Household 2" does not exist in Homekeeper
    And housemate "Housemate 4" does not exist in Homekeeper
    And task "Task 1a" exists in Homekeeper

  Scenario: Returning a DONE task whose assignee deleted their account makes it Available without an assignee
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And a task "Task 2" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 3" is anonymized in Homekeeper
    When "Resident 1" signs in with Google
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/tasks?filter=done"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Return task"
    Then message "Return this task?" is displayed
    And message "“{Task 2.name}” goes back to TO DO. Its cookies are no longer counted." is displayed
    When "Resident 1" clicks "Return task"
    Then message "Task returned" is displayed
    And task "Task 2a" exists in Homekeeper
    And task "Task 2a" is displayed in the task detail view for "Household 1"

  # --- Negative scenarios ---

  Scenario: Owner of a household with other housemates cannot delete their account
    Given resident "Resident 1" exists
    And resident "Resident 3" exists
    And household "Household 1" exists with housemates "Housemate 1, Housemate 4"
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Hand over the owner role in your households first" is displayed
    And message "{Household 1.name}" is displayed
    And button "Close" is displayed
    And button "Delete account" is not displayed
    When "Resident 1" clicks "Close"
    Then resident "Resident 1" exists in Homekeeper
    And household "Household 1" exists in Homekeeper
