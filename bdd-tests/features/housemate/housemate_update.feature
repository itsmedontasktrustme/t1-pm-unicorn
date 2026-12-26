Feature: Housemate update

  Background:
    Given the following Google accounts:
      | alias      | name          | nickname | email                      |
      | Resident 1 | Petr Novák    | Petr     | peter.newman@homekeeper.ci |
      | Resident 2 | Jana Nováková | Jana     | jane.newman@homekeeper.ci  |
      | Resident 3 | Tomáš Novák   | Tomáš    | tom.newman@homekeeper.ci   |
    And the following households:
      | alias       | name          | description      |
      | Household 1 | Novákovi      | Family house     |
      | Household 2 | Byt Vinohrady | Shared apartment |
      | Household 3 | Novákovi      | Second home      |
      | Household 4 | novákovi      | Lowercase duplicate |
    And the following housemates:
      | alias        | household   | resident   | nickname | roles          |
      | Housemate 1  | Household 1 | Resident 1 |          | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home  | owner, manager |
      | Housemate 1b | Household 1 | Resident 1 |          | manager        |
      | Housemate 1c | Household 1 | Resident 1 |          |                |
      | Housemate 2  | Household 2 | Resident 2 |          | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 |          | manager        |
      | Housemate 3a | Household 1 | Resident 2 |          |                |
      | Housemate 4  | Household 1 | Resident 3 |          |                |
      | Housemate 4a | Household 1 | Resident 3 |          | manager        |
      | Housemate 4b | Household 1 | Resident 3 |          | owner, manager |
      | Housemate 5  | Household 3 | Resident 2 |          | owner, manager |
      | Housemate 6  | Household 4 | Resident 2 |          | owner, manager |
    And the following tasks:
      | alias   | household   | name           | assignee   | cookies | status   |
      | Task 1  | Household 1 | Vynést odpadky | Resident 2 |       5 | Assigned |
      | Task 1a | Household 1 | Vynést odpadky | Resident 2 |       5 | Done     |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: Owner grants the manager role to a housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "{Resident 3.nickname} is now a manager" is displayed
    And housemates "Housemate 4a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Granted the manager role |

  Scenario: Owner removes the manager role from a housemate
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 2.nickname} is no longer a manager" is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                   |
      | Resident 1 | housemate | update    | Removed the manager role |

  Scenario: Removing the manager role leaves their assigned tasks unchanged and completable
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3" exist
    And tasks "Task 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 2.nickname} is no longer a manager" is displayed
    And housemates "Housemate 3a" exist in Homekeeper
    And tasks "Task 1" exist in Homekeeper
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    And "Resident 2" selects "Household 1" in the household switcher
    And "Resident 2" navigates to "/tasks"
    And "Resident 2" clicks "Mark as done" for task "Task 1"
    Then message "Nice work! +5 cookies for you" is displayed
    And tasks "Task 1a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                               |
      | Resident 1 | housemate | update    | Removed the manager role                             |
      | Resident 2 | task      | update    | Marked task "{Task 1.name}" as done (5 cookies credited) |

  Scenario: Role changes take effect immediately
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "{Resident 3.nickname} is now a manager" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    Then button "+ Create task" is displayed
    When "Resident 3" signs out
    And "Resident 1" signs in with Google
    And "Resident 1" selects "Household 1" in the household switcher
    And "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove manager role"
    Then message "{Resident 3.nickname} is no longer a manager" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/tasks"
    Then message "All clear – no tasks yet!" is displayed
    And button "+ Create task" is not displayed

  Scenario: New owner can revoke the manager role from the previous owner
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "{Resident 3.nickname} is now the owner" is displayed
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" selects "Household 1" in the household switcher
    And "Resident 3" navigates to "/people"
    And "Resident 3" clicks "Manage" for resident "Resident 1"
    And "Resident 3" clicks "Remove manager role"
    Then message "{Resident 1.nickname} is no longer a manager" is displayed
    And housemates "Housemate 4b, Housemate 1c" exist in Homekeeper

  Scenario: Owner hands over the owner role to another housemate
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "{Resident 3.nickname} is now the owner" is displayed
    And housemates "Housemate 4b, Housemate 1b" exist in Homekeeper
    And message "Only the owner can change roles." is displayed
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                      |
      | Resident 1 | housemate | update    | Handed over the owner role, stays a manager |
      | Resident 1 | housemate | update    | Received the owner role (hand-over)         |

  Scenario: Owner cancels handing over the owner role
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Cancel"
    Then housemates "Housemate 1, Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Owner cannot remove manager role or give up owner role from themselves
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 1"
    Then button "Remove manager role" is disabled
    And message "The owner must always be a manager" is displayed
    And button "Give up owner role" is disabled
    And message "Hand over the owner role to another housemate first" is displayed
    And button "Leave household" is disabled
    And message "The owner cannot leave the household. Hand over the owner role or delete the household first" is displayed
    And no domain audit records exist in Homekeeper

  Scenario Outline: Non-owner housemate cannot change roles
    Given residents "Resident 1, <resident>" exist
    And households "Household 1" exist
    And housemates "Housemate 1, <housemate>" exist
    And "<resident>" is signed in
    And "<resident>" selects "Household 1" in the household switcher
    When "<resident>" navigates to "/people"
    Then message "Only the owner can change roles." is displayed
    And button "Manage" is not displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | resident   | housemate   |
      | Resident 2 | Housemate 3 |
      | Resident 3 | Housemate 4 |

  Scenario: Error banner is shown when backend fails to change a housemate role
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 4" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    And backend returns server error when changing a housemate role
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Grant manager role"
    Then message "Something went wrong on our side. Please try again." is displayed
    And housemates "Housemate 4" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario Outline: Owner cannot hand over the owner role to a housemate who already owns a household with the same name
    Given residents "Resident 1, Resident 2" exist
    And households "Household 1, <otherHousehold>" exist
    And housemates "Housemate 1, Housemate 3, <otherHousemate>" exist
    And "Resident 1" is signed in
    And "Resident 1" selects "Household 1" in the household switcher
    When "Resident 1" navigates to "/people"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Hand over owner role"
    Then message "Hand over ownership?" is displayed
    When "Resident 1" clicks "Hand over"
    Then message "The new owner already owns a household with this name" is displayed
    And housemates "Housemate 1, Housemate 3" exist in Homekeeper
    And no domain audit records exist in Homekeeper

    Examples:
      | otherHousehold | otherHousemate | comment               |
      | Household 3    | Housemate 5    | Exact same name       |
      | Household 4    | Housemate 6    | Different letter case |

  Scenario Outline: Idempotent role changes are rejected by the backend
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And "Resident 1" is signed in
    When "Resident 1" sends role change "<action>" for resident "<target>" in "Household 1" via API
    Then API response status is "409"
    And API response error message is "<error>"
    And no domain audit records exist in Homekeeper

    Examples:
      | action         | target     | error                                    | comment                         |
      | grant-manager  | Resident 2 | This housemate already has this role     | Already a manager               |
      | remove-manager | Resident 3 | This housemate does not have this role   | Not a manager                   |

  Scenario: Owner cannot grant the manager role to a resident who is not a housemate of the household
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" sends role change "grant-manager" for resident "Resident 3" in "Household 1" via API
    Then API response status is "404"
    And API response error message is "Housemate not found."
    And housemates "Housemate 4" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper
