Feature: Housemate private household nickname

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
      | alias        | household   | resident   | nickname             | roles          |
      | Housemate 1  | Household 1 | Resident 1 |                      | owner, manager |
      | Housemate 1a | Household 1 | Resident 1 | My Home              | owner, manager |
      | Housemate 1b | Household 1 | Resident 1 | Sweet Home           | owner, manager |
      | Housemate 1c | Household 1 | Resident 1 | Chaloupka na venkově | owner, manager |
      | Housemate 2  | Household 2 | Resident 1 |                      | owner, manager |
      | Housemate 2a | Household 2 | Resident 1 | City Flat            | owner, manager |
      | Housemate 3  | Household 1 | Resident 2 |                      | manager        |
      | Housemate 3a | Household 1 | Resident 2 | Jana's Home          | manager        |
      | Housemate 3b | Household 1 | Resident 2 | Family Base          | manager        |
      | Housemate 4  | Household 1 | Resident 3 |                      |                |
      | Housemate 4a | Household 1 | Resident 3 | Tom's Place          |                |
      | Housemate 4b | Household 1 | Resident 3 | Shared Flat          |                |
      | Housemate 5  | Household 2 | Resident 2 |                      | owner, manager |
    And the following invitations:
      | alias        | household   | code       | valid_until |
      | Invitation 1 | Household 1 | HK-7K2M-5P |         +7d |
    And the following tasks:
      | alias  | household   | name             | description          | assignee   | cookies | credited cookies | due date | due time | status   |
      | Task 1 | Household 1 | Water the plants | Water all the plants | Resident 1 |       5 |                5 |      +1d |    20:00 | Done     |
      | Task 2 | Household 1 | Take out rubbish | Empty the bins       | Resident 3 |       5 |                  |      +1d |    20:00 | Assigned |
      | Task 3 | Household 1 | Clean the table  | Wipe after dinner    | Resident 2 |       5 |                5 |      +1d |    20:00 | Done     |
      | Task 4 | Household 1 | Sweep the hall   | Sweep the floor      | Resident 3 |       5 |                5 |      +1d |    20:00 | Done     |
    And the following constants:
      | name            | value                 |
      | tooLongNickname | Dům s dloouhým názvem |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario Outline: Housemate in any role sets, updates, and clears their private household nickname
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1, Housemate 3, Housemate 4" exist
    And "<resident>" is signed in
    When "<resident>" navigates to "/home"
    Then household display name "{Household 1.name}" in the menu
    And household display name "{Household 1.name}" on the "home" page
    When "<resident>" sets housemate attribute "nickname" value to "<firstNickname>"
    And "<resident>" clicks "Save"
    Then housemates "<afterFirst>" exist in Homekeeper
    And household display name "<firstNickname>" in the menu
    And household display name "<firstNickname>" on the "home" page
    When reloads the page
    Then household display name "<firstNickname>" in the menu
    And household display name "<firstNickname>" on the "home" page
    When "<resident>" sets housemate attribute "nickname" value to "<secondNickname>"
    And "<resident>" clicks "Save"
    Then housemates "<afterSecond>" exist in Homekeeper
    And household display name "<secondNickname>" in the menu
    And household display name "<secondNickname>" on the "home" page
    When "<resident>" sets housemate attribute "nickname" value to ""
    And "<resident>" clicks "Save"
    Then housemates "<initial>" exist in Homekeeper
    And household display name "{Household 1.name}" in the menu
    And household display name "{Household 1.name}" on the "home" page
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | <resident> | housemate | update    | Changed the household nickname |
      | <resident> | housemate | update    | Changed the household nickname |
      | <resident> | housemate | update    | Changed the household nickname |

    Examples:
      | resident   | initial     | firstNickname | afterFirst   | secondNickname | afterSecond  | comment            |
      | Resident 1 | Housemate 1 | My Home       | Housemate 1a | Sweet Home     | Housemate 1b | Owner and manager  |
      | Resident 2 | Housemate 3 | Jana's Home   | Housemate 3a | Family Base    | Housemate 3b | Manager            |
      | Resident 3 | Housemate 4 | Tom's Place   | Housemate 4a | Shared Flat    | Housemate 4b | Ordinary housemate |

  Scenario Outline: Each housemate sees only their own private nickname or the original household name
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "<hm1>, <hm2>, <hm3>" exist
    And "<viewer>" is signed in
    When "<viewer>" navigates to "/home"
    Then household display name "<expectedName>" in the menu
    And household display name "<expectedName>" on the "home" page
    And message "<hiddenName>" is not displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | hm1          | hm2          | hm3          | viewer     | expectedName       | hiddenName         | comment                                                             |
      | Housemate 1a | Housemate 3  | Housemate 4  | Resident 1 | My Home            | {Household 1.name} | Owner has nickname, others do not — owner sees own nickname         |
      | Housemate 1a | Housemate 3  | Housemate 4  | Resident 2 | {Household 1.name} | My Home            | Owner has nickname, others do not — manager sees original name      |
      | Housemate 1a | Housemate 3  | Housemate 4  | Resident 3 | {Household 1.name} | My Home            | Owner has nickname, others do not — housemate sees original name    |
      | Housemate 1  | Housemate 3a | Housemate 4  | Resident 1 | {Household 1.name} | Jana's Home        | Manager has nickname, others do not — owner sees original name      |
      | Housemate 1  | Housemate 3a | Housemate 4  | Resident 2 | Jana's Home        | {Household 1.name} | Manager has nickname, others do not — manager sees own nickname     |
      | Housemate 1  | Housemate 3a | Housemate 4  | Resident 3 | {Household 1.name} | Jana's Home        | Manager has nickname, others do not — housemate sees original name  |
      | Housemate 1  | Housemate 3  | Housemate 4a | Resident 1 | {Household 1.name} | Tom's Place        | Housemate has nickname, others do not — owner sees original name    |
      | Housemate 1  | Housemate 3  | Housemate 4a | Resident 2 | {Household 1.name} | Tom's Place        | Housemate has nickname, others do not — manager sees original name  |
      | Housemate 1  | Housemate 3  | Housemate 4a | Resident 3 | Tom's Place        | {Household 1.name} | Housemate has nickname, others do not — housemate sees own nickname |
      | Housemate 1a | Housemate 3a | Housemate 4a | Resident 1 | My Home            | Jana's Home        | All have distinct nicknames — owner sees own nickname               |
      | Housemate 1a | Housemate 3a | Housemate 4a | Resident 2 | Jana's Home        | Tom's Place        | All have distinct nicknames — manager sees own nickname             |
      | Housemate 1a | Housemate 3a | Housemate 4a | Resident 3 | Tom's Place        | My Home            | All have distinct nicknames — housemate sees own nickname           |
      | Housemate 1a | Housemate 3  | Housemate 4a | Resident 2 | {Household 1.name} | Tom's Place        | Owner and housemate have nicknames — manager sees original name     |
      | Housemate 1  | Housemate 3  | Housemate 4  | Resident 1 | {Household 1.name} | My Home            | Nobody has a nickname — owner sees original name                    |
      | Housemate 1  | Housemate 3  | Housemate 4  | Resident 2 | {Household 1.name} | Jana's Home        | Nobody has a nickname — manager sees original name                  |
      | Housemate 1  | Housemate 3  | Housemate 4  | Resident 3 | {Household 1.name} | Tom's Place        | Nobody has a nickname — housemate sees original name                |

  Scenario: Clearing one housemate's nickname does not affect another housemate's nickname
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1a, Housemate 4a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to ""
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1, Housemate 4a" exist in Homekeeper
    And household display name "{Household 1.name}" on the "home" page
    When "Resident 1" signs out
    And "Resident 3" signs in with Google
    And "Resident 3" navigates to "/home"
    Then household display name "Tom's Place" in the menu
    And household display name "Tom's Place" on the "home" page
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 1 | housemate | update    | Changed the household nickname |

  Scenario: Resident with two households sets and clears private nicknames independently per household
    Given residents "Resident 1" exist
    And households "Household 1, Household 2" exist
    And housemates "Housemate 1a, Housemate 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household switcher displays names "My Home, {Household 2.name}"
    And household display name "My Home" on the "home" page
    When "Resident 1" selects "Household 2" in the household switcher
    Then household display name "{Household 2.name}" on the "home" page
    When "Resident 1" sets housemate attribute "nickname" value to "City Flat"
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1a, Housemate 2a" exist in Homekeeper
    And household switcher displays names "My Home, City Flat"
    And household display name "City Flat" on the "home" page
    When "Resident 1" navigates to "/profile"
    Then household display name "My Home" on the "profile" page
    And household display name "City Flat" on the "profile" page
    When "Resident 1" navigates to "/home"
    And "Resident 1" selects option "My Home" in the household switcher
    And "Resident 1" sets housemate attribute "nickname" value to ""
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1, Housemate 2a" exist in Homekeeper
    And household switcher displays names "{Household 1.name}, City Flat"
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 1 | housemate | update    | Changed the household nickname |
      | Resident 1 | housemate | update    | Changed the household nickname |

  Scenario Outline: Owner sees the expected household name across all screens and dialogs
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "<ownerHousemate>, Housemate 3, Housemate 4" exist
    And tasks "Task 1, Task 2" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    Then household display name "<expectedName>" in the menu
    And household display name "<expectedName>" on the "home" page
    When "Resident 1" navigates to "/tasks/new"
    Then household display name "<expectedName>" in the menu
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Edit task"
    Then message "Changes are visible to everyone in <expectedName> right away." is displayed
    When "Resident 1" navigates to "/tasks"
    And "Resident 1" opens task "Task 2"
    And "Resident 1" clicks "Delete task"
    Then message "“{Task 2.name}” disappears for everyone in <expectedName>. This cannot be undone." is displayed
    When "Resident 1" clicks "Keep task"
    And "Resident 1" navigates to "/people"
    Then household display name "<expectedName>" on the "people" page
    When "Resident 1" clicks "Manage" for resident "Resident 3"
    And "Resident 1" clicks "Remove from household"
    Then message "{Resident 3.nickname} will no longer be a housemate of <expectedName> and loses access to it straight away." is displayed
    When "Resident 1" clicks "Cancel"
    And "Resident 1" clicks "Cancel"
    And "Resident 1" clicks "Manage" for resident "Resident 2"
    And "Resident 1" clicks "Hand over owner role"
    Then message "{Resident 2.nickname} will become the owner and a manager of <expectedName>." is displayed
    When "Resident 1" clicks "Cancel"
    And "Resident 1" navigates to "/history"
    Then household display name "<expectedName>" on the "history" page
    When "Resident 1" navigates to "/history?view=mine"
    Then household display name "<expectedName>" on the "my-history" page
    When "Resident 1" navigates to "/profile"
    Then household display name "<expectedName>" on the "profile" page
    When "Resident 1" navigates to "/settings"
    Then household display name "<expectedName>" on the "settings" page
    When "Resident 1" clicks "Delete household"
    Then message "Delete <expectedName>?" is displayed
    When "Resident 1" clicks "Cancel"
    And "Resident 1" clicks "Delete account"
    Then message "Hand over the owner role in your households first" is displayed
    And message "<expectedName>" is displayed
    When "Resident 1" clicks "Close"
    Then no domain audit records exist in Homekeeper

    Examples:
      | ownerHousemate | expectedName       | comment                           |
      | Housemate 1a   | My Home            | Owner with private nickname       |
      | Housemate 1    | {Household 1.name} | Owner without private nickname    |

  Scenario Outline: Non-owner housemate sees the expected household name across all accessible screens and dialogs
    Given residents "Resident 1, Resident 2, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1a, <managerHousemate>, <memberHousemate>" exist
    And tasks "<completedTask>, Task 2" exist
    And "<resident>" is signed in
    When "<resident>" navigates to "/home"
    Then household display name "<expectedName>" in the menu
    And household display name "<expectedName>" on the "home" page
    When "<resident>" navigates to "/people"
    Then household display name "<expectedName>" on the "people" page
    When "<resident>" navigates to "/history"
    Then household display name "<expectedName>" on the "history" page
    When "<resident>" navigates to "/history?view=mine"
    Then household display name "<expectedName>" on the "my-history" page
    When "<resident>" navigates to "/profile"
    Then household display name "<expectedName>" on the "profile" page
    When "<resident>" navigates to "/settings"
    Then household display name "<expectedName>" on the "settings" page
    When "<resident>" clicks "Leave household"
    Then message "Leave <expectedName>?" is displayed
    When "<resident>" clicks "Cancel"
    And "<resident>" clicks "Delete account"
    Then message "You’ll leave" is displayed
    And message "<expectedName>" is displayed
    When "<resident>" clicks "Cancel"
    Then no domain audit records exist in Homekeeper

    Examples:
      | resident   | managerHousemate | memberHousemate | completedTask | expectedName       | comment                                       |
      | Resident 2 | Housemate 3a     | Housemate 4     | Task 3        | Jana's Home        | Manager with private nickname                 |
      | Resident 2 | Housemate 3      | Housemate 4a    | Task 3        | {Household 1.name} | Manager without private nickname              |
      | Resident 3 | Housemate 3a     | Housemate 4a    | Task 4        | Tom's Place        | Ordinary housemate with private nickname      |
      | Resident 3 | Housemate 3a     | Housemate 4     | Task 4        | {Household 1.name} | Ordinary housemate without private nickname   |

  Scenario: Leading and trailing whitespace in household nickname is trimmed and whitespace-only clears it
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to " My Home "
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1a" exist in Homekeeper
    And household display name "My Home" in the menu
    When "Resident 1" sets housemate attribute "nickname" value to "   "
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1" exist in Homekeeper
    And household display name "{Household 1.name}" in the menu
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 1 | housemate | update    | Changed the household nickname |
      | Resident 1 | housemate | update    | Changed the household nickname |

  Scenario: Housemate sets a private household nickname with maximum allowed length (20 characters)
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "{Housemate 1c.nickname}"
    And "Resident 1" clicks "Save"
    Then housemates "Housemate 1c" exist in Homekeeper
    And household display name "{Housemate 1c.nickname}" in the menu
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                         |
      | Resident 1 | housemate | update    | Changed the household nickname |

  Scenario: Saving an unchanged private household nickname produces no audit record
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "My Home"
    And "Resident 1" clicks "Save"
    Then button "Cancel" is not displayed
    And housemates "Housemate 1a" exist in Homekeeper
    And household display name "My Home" in the menu
    And no domain audit records exist in Homekeeper

  Scenario: Housemate cancels editing their private household nickname
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "Temporary Name"
    And "Resident 1" clicks "Cancel"
    Then housemates "Housemate 1a" exist in Homekeeper
    And household display name "My Home" in the menu
    And no domain audit records exist in Homekeeper

  Scenario: Invitation preview always displays the original household name to an invited resident
    Given residents "Resident 1, Resident 3" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And invitation "Invitation 1" exists
    And "Resident 3" is signed in
    When "Resident 3" navigates to "/household/join"
    And "Resident 3" enters the invitation code "{Invitation 1.code}"
    And "Resident 3" clicks "Check code"
    Then message "You’re invited!" is displayed
    And message "{Household 1.name}" is displayed
    And message "My Home" is not displayed
    And no domain audit records exist in Homekeeper

  Scenario: Owner with a private household nickname must confirm household deletion with their private nickname
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1a" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" clicks "Delete household"
    Then message "Delete My Home?" is displayed
    When "Resident 1" enters confirmation household name "{Household 1.name}"
    And "Resident 1" clicks "Delete household"
    Then message "The household name does not match" is displayed
    And households "Household 1" exist in Homekeeper
    When "Resident 1" enters confirmation household name "My Home"
    And "Resident 1" clicks "Delete household"
    Then "welcome" page is displayed
    And households "Household 1" do not exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                              |
      | Resident 1 | housemate | delete    | Household deleted                                   |
      | Resident 1 | household | delete    | Deleted household "{Household 1.name}" with 0 tasks |

  # --- Negative scenarios ---

  Scenario: Housemate cannot save a private household nickname longer than 20 characters
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/home"
    And "Resident 1" sets housemate attribute "nickname" value to "{tooLongNickname}"
    And "Resident 1" clicks "Save"
    Then message "The nickname can have at most 20 characters" is displayed
    And housemates "Housemate 1" exist in Homekeeper
    And household display name "{Household 1.name}" in the menu
    And no domain audit records exist in Homekeeper
