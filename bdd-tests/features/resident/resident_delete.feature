Feature: Resident deletion

  Background:
    Given the following Google accounts:
      | alias      | name          | email                      |
      | Resident 1 | Petr Novák    | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | tom.newman@homekeeper.ci   |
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
      | Housemate 5 | Household 2 | Resident 1 | owner, manager |
      | Housemate 6 | Household 2 | Resident 2 |                |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 2 | HK-7K2M-5P |         +7d |
    And the following tasks:
      | alias   | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | status    |
      | Task 1  | Household 1 | Water the plants | Water all the plants | Resident 3 |       5 |                  |          |          | Assigned  |
      | Task 1a | Household 1 | Water the plants | Water all the plants |            |       5 |                  |          |          | Available |
      | Task 2  | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       5 |                5 |      +1d |    20:00 | Done      |
      | Task 2a | Household 1 | Take out rubbish | Empty the bins       |            |       5 |                0 |      +1d |    20:00 | Available |
      | Task 3  | Household 2 | Sweep the hall   | Sweep the floor      | Resident 3 |       3 |                  |          |          | Assigned  |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Resident cancels deleting their account
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Deleted with your account — you are the only housemate" is displayed
    And message "{Household 2.name}" is displayed
    And message "You’ll leave" is displayed
    And message "{Household 1.name}" is displayed
    And message "Tasks assigned to you there become Available again." is displayed
    And message "Your completed tasks and cookies stay in those households under your nickname." is displayed
    And message "Your name and e-mail are deleted." is displayed
    And message "This can’t be undone." is displayed
    And button "Cancel" is displayed
    And button "Delete account" is displayed
    When "Resident 3" clicks "Cancel"
    Then residents "Resident 3" exist in Homekeeper
    And households "Household 1, Household 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Resident deletes their account, sole-member household is deleted, and open tasks become available
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 2" exist
    And tasks "Task 1" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/settings"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 3" is anonymized in Homekeeper
    And households "Household 1" exist in Homekeeper
    And households "Household 2" do not exist in Homekeeper
    And housemates "Housemate 4" do not exist in Homekeeper
    And tasks "Task 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                               |
      | Resident 3 | housemate | delete    | Household deleted                                                                    |
      | Resident 3 | household | delete    | Deleted household "{Household 2.name}" with 0 tasks                                  |
      | Resident 3 | task      | update    | Unassigned task "{Task 1.name}" (the assignee is no longer a housemate)              |
      | Resident 3 | housemate | delete    | Left the household (account deleted)                                                 |
      | Resident 3 | resident  | delete    | Deleted the account; name and e-mail removed, the nickname stays in the history      |

  Scenario: Returning a DONE task whose assignee deleted their account makes it Available without an assignee
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And tasks "Task 2" exist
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
    And tasks "Task 2a" exist in Homekeeper
    And task "Task 2a" is displayed in the task detail view for "Household 1"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                          |
      | Resident 3 | housemate | delete    | Left the household (account deleted)                                            |
      | Resident 3 | resident  | delete    | Deleted the account; name and e-mail removed, the nickname stays in the history |
      | Resident 1 | task      | update    | Returned task "{Task 2.name}" to TO DO, unassigned (the assignee left)          |

  Scenario: Resident deletes their account from their profile and signing in again creates a new empty account
    Given residents "Resident 3" exist
    And households "Household 2" exist
    And housemates "Housemate 2" exist
    And invitation "Invitation 1" exists
    And tasks "Task 3" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/profile"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Deleted with your account — you are the only housemate" is displayed
    And message "{Household 2.name}" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 3" is anonymized in Homekeeper
    And households "Household 2" do not exist in Homekeeper
    And tasks "Task 3" do not exist in Homekeeper
    And no invitation exists for "Household 2"
    When "Resident 3" signs in with Google
    Then resident "Resident 3" gets a new resident ID
    And "welcome" page is displayed for resident "Resident 3"
    And options "Create a household, Join with an invitation" are displayed
    And options "Go to my household" are not displayed
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                          |
      | Resident 3 | housemate | delete    | Household deleted                                                               |
      | Resident 3 | household | delete    | Deleted household "{Household 2.name}" with 1 tasks                             |
      | Resident 3 | resident  | delete    | Deleted the account; name and e-mail removed, the nickname stays in the history |
      | Resident 3 | resident  | create    | Created on the first sign-in                                                    |

  Scenario: Resident without any household deletes their account from their profile
    Given residents "Resident 3" exist
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/profile"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 3" is anonymized in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                          |
      | Resident 3 | resident  | delete    | Deleted the account; name and e-mail removed, the nickname stays in the history |

  Scenario: Manager deletes their account from their profile and earlier audit records are retained
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And tasks "Task 1" exist
    And "Resident 2" is signed in
    And "Resident 2" selects "Household 1" in the household switcher
    When "Resident 2" navigates to "/tasks"
    And "Resident 2" opens task "Task 1"
    And "Resident 2" clicks "Edit task"
    And "Resident 2" sets task attribute "cookies" value to "8"
    And "Resident 2" clicks "Save changes"
    Then message "Saved" is displayed
    When "Resident 2" navigates to "/profile"
    And "Resident 2" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 2" clicks "Delete account"
    Then "sign-in" page is displayed
    And resident "Resident 2" is anonymized in Homekeeper
    And housemates "Housemate 3" do not exist in Homekeeper
    And households "Household 1" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                                                          |
      | Resident 2 | task      | update    | Edited task "{Task 1.name}"                                                     |
      | Resident 2 | housemate | delete    | Left the household (account deleted)                                            |
      | Resident 2 | resident  | delete    | Deleted the account; name and e-mail removed, the nickname stays in the history |

  # --- Negative scenarios ---

  Scenario: Owner of multiple households with other housemates sees all blocking households when deleting account
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1, Housemate 4, Housemate 5, Housemate 6" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/profile"
    And "Resident 1" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Hand over the owner role in your households first" is displayed
    And message "{Household 1.name}" is displayed
    And message "{Household 2.name}" is displayed
    And button "Close" is displayed
    And button "Delete account" is not displayed
    When "Resident 1" clicks "Close"
    Then residents "Resident 1" exist in Homekeeper
    And households "Household 1, Household 2" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Error banner is shown when backend fails to delete account
    Given residents "Resident 3" exist
    And "Resident 3" is signed in
    And backend returns server error when deleting account
    When "Resident 3" navigates to "/profile"
    And "Resident 3" clicks "Delete account"
    Then message "Delete your account?" is displayed
    When "Resident 3" clicks "Delete account"
    Then message "Something went wrong on our side. Please try again." is displayed
    And residents "Resident 3" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Owner of a household with other housemates cannot delete their account
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete account"
    Then message "Delete your account?" is displayed
    And message "Hand over the owner role in your households first" is displayed
    And message "{Household 1.name}" is displayed
    And button "Close" is displayed
    And button "Delete account" is not displayed
    When "Resident 1" clicks "Close"
    Then residents "Resident 1" exist in Homekeeper
    And households "Household 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper
