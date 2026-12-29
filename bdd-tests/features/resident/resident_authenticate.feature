Feature: Resident sign-in and registration

  Background:
    Given the following Google accounts:
      | alias       | name                                                         | nickname             | email                              |
      | Resident 1  | Petr Novák                                                   | Petr                 | peter.newman@homekeeper.ci         |
      | Resident 1a | Petr Novák ml.                                               | Petr                 | peter.newman.ml@homekeeper.ci      |
      | Resident 2  | Jana Nováková                                                | Jana                 | jane.newman@homekeeper.ci          |
      | Resident 3  |                                                              | thomas.newman        | thomas.newman@homekeeper.ci        |
      | Resident 3a | thomas.newman                                                | thomas.newman        | thomas.newman@homekeeper.ci        |
      | Resident 4  | Lopadotemachoselachogaleokranioleipsanodrimhypotrimmatosilph | Lopadotemachoselacho | mireceks.grandfather@homekeeper.ci |
      | Resident 4a | Lopadotemachoselachogaleokranioleipsanodrimhypotri           | Lopadotemachoselacho | mireceks.grandfather@homekeeper.ci |
    And the following constants:
      | name           | value                               |
      | emailExistsUrl | /sign-in?status=email-exists&email= |
    And the following households:
      | alias       | name          |
      | Household 1 | Novákovi      |
      | Household 2 | Byt Vinohrady |
    And the following housemates:
      | alias       | household   | resident   | roles          |
      | Housemate 1 | Household 1 | Resident 1 | owner, manager |
      | Housemate 2 | Household 2 | Resident 1 | owner, manager |
    And user is on the sign-in page

  # --- Positive scenarios ---

  Scenario: New resident signs into Homekeeper for the first time
    Given residents "Resident 1" do not exist
    When "Resident 1" signs in with Google
    Then residents "Resident 1" exist in Homekeeper
    And "welcome" page is displayed for resident "Resident 1"
    And message "Your account is ready" is displayed
    And options "Create a household, Join with an invitation" are displayed
    And options "Go to my household" are not displayed
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                       |
      | Resident 1 | resident  | create    | Created on the first sign-in |

  Scenario: Existing resident signs into Homekeeper
    Given residents "Resident 1" exist
    When "Resident 1" signs in with Google
    Then residents "Resident 1" exist in Homekeeper
    And "welcome" page is displayed for resident "Resident 1"
    And message "Where to next?" is displayed
    And options "Create a household, Join with an invitation" are displayed
    And options "Go to my household" are not displayed
    And no domain audit records exist in Homekeeper

  Scenario Outline: Existing resident who owns households signs into Homekeeper
    Given residents "Resident 1" exist
    And households "<households>" exist
    And housemates "<housemates>" exist
    When "Resident 1" signs in with Google
    Then residents "Resident 1" exist in Homekeeper
    And "welcome" page is displayed for resident "Resident 1"
    And message "Where to next?" is displayed
    And message "Pick up where you left off, or start something new." is displayed
    And options "Go to my household, Create a household, Join with an invitation" are displayed
    And no domain audit records exist in Homekeeper

    Examples:
      | households               | housemates               | comment             |
      | Household 1              | Housemate 1              | Owns one household  |
      | Household 1, Household 2 | Housemate 1, Housemate 2 | Owns two households |


  Scenario: Sign-in is logged once per session even after page reload
    Given residents "Resident 1" exist
    When "Resident 1" signs in with Google
    And reloads the page
    Then exactly one "sign-in" event is recorded for the current session

  Scenario: Already signed-in resident is redirected away from sign-in page
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When user navigates to the sign-in page
    Then "welcome" page is displayed

  Scenario: Existing resident's name and email are refreshed from Google on sign-in
    Given residents "Resident 1" exist
    And Google profile for "Resident 1" has updated name "{Resident 1a.name}"
    And Google profile for "Resident 1" has updated email "{Resident 1a.email}"
    When "Resident 1" signs in with Google
    Then resident "Resident 1" keeps the same resident ID
    And residents "Resident 1a" exist in Homekeeper
    And no duplicate resident record is created
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                                         |
      | Resident 1 | resident  | update    | Updated name or e-mail from the Google profile |

  Scenario: Another resident signs in after previous resident signs out
    Given residents "Resident 1, Resident 2" exist
    And "Resident 1" is signed in
    When "Resident 1" signs out
    And "Resident 2" signs in with Google
    Then "welcome" page is displayed for resident "Resident 2"

  Scenario: Resident signs out from the welcome page
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" signs out from the current page
    Then "sign-in" page is displayed
    And exactly one "sign-out" event is recorded for the current session

  Scenario: Resident signs out from household settings
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/settings"
    And "Resident 1" signs out from the current page
    Then "sign-in" page is displayed
    And exactly one "sign-out" event is recorded for the current session

  Scenario: New resident cancels signing into Homekeeper
    Given residents "Resident 1" do not exist
    When "Resident 1" cancels signing in with Google
    Then "sign-in" page is displayed
    And message "Sign-in with Google was cancelled" is displayed
    And residents "Resident 1" do not exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: Existing resident cancels signing into Homekeeper
    Given residents "Resident 1" exist
    When "Resident 1" cancels signing in with Google
    Then "sign-in" page is displayed
    And message "Sign-in with Google was cancelled" is displayed
    And residents "Resident 1" exist in Homekeeper
    And no domain audit records exist in Homekeeper

  Scenario: New resident without a display name gets fallback name from email
    Given residents "Resident 3" do not exist
    When "Resident 3" signs in with Google
    Then residents "Resident 3a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                       |
      | Resident 3 | resident  | create    | Created on the first sign-in |

  Scenario: New resident with name longer than 50 characters has name truncated
    Given residents "Resident 4" do not exist
    When "Resident 4" signs in with Google
    Then residents "Resident 4a" exist in Homekeeper
    And the following audit records exist in Homekeeper:
      | actor      | component | operation | action                       |
      | Resident 4 | resident  | create    | Created on the first sign-in |

  Scenario: Signed-in resident signs out
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" signs out
    Then "sign-in" page is displayed
    And exactly one "sign-out" event is recorded for the current session
    And residents "Resident 1" exist in Homekeeper

  # --- Negative scenarios ---

  Scenario: Resident sees session expired screen when backend rejects session
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And the resident's session token is expired or invalid
    When reloads the page
    Then message "Your session has expired" is displayed
    And button "Sign in again" is displayed
    When "Resident 1" clicks "Sign in again"
    Then "sign-in" page is displayed

  Scenario Outline: Unauthenticated user cannot access protected pages
    When user navigates to "<path>"
    Then "sign-in" page is displayed

    Examples:
      | path            |
      | /home           |
      | /tasks          |
      | /tasks/new      |
      | /people         |
      | /profile        |
      | /history        |
      | /settings       |
      | /welcome        |
      | /household/new  |
      | /household/join |

  Scenario Outline: Signed-out user cannot access protected pages
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    When "Resident 1" signs out
    And "Resident 1" navigates to "<path>"
    Then "sign-in" page is displayed

    Examples:
      | path            |
      | /home           |
      | /tasks          |
      | /tasks/new      |
      | /people         |
      | /profile        |
      | /history        |
      | /settings       |
      | /welcome        |
      | /household/new  |
      | /household/join |

  Scenario: Google sign-in fails to start
    Given Google OAuth provider is unavailable
    When "Resident 1" clicks "Continue with Google"
    Then "sign-in" page is displayed
    And message "We couldn’t open Google sign-in" is displayed

  Scenario: Sign-in page shows warning when email is already linked to another account
    When user navigates to "{emailExistsUrl}{Resident 1.email}"
    Then "sign-in" page is displayed
    And message "A resident with this email already exists" is displayed
    And button "Use a different Google account" is displayed

  Scenario: Error state is shown when profile memberships fail to load due to network failure
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And backend is unreachable for resident households
    When "Resident 1" navigates to "/profile"
    Then message "We couldn’t load your profile. Check your connection and try again." is displayed

  Scenario: Profile reloads via retry button after network failure recovers
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And backend is unreachable for resident households
    And "Resident 1" navigates to "/profile"
    And message "We couldn’t load your profile. Check your connection and try again." is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then "profile" page is displayed

  Scenario: Server error state is shown on profile when backend returns HTTP 500 and recovers on retry
    Given residents "Resident 1" exist
    And "Resident 1" is signed in
    And backend returns server error for resident households
    When "Resident 1" navigates to "/profile"
    Then message "Something went wrong on our side. Please try again in a moment." is displayed
    And button "Try again" is displayed
    When backend recovers
    And "Resident 1" clicks "Try again"
    Then "profile" page is displayed

  Scenario: Unknown app URL displays not-found page with a link back to home
    Given residents "Resident 1" exist
    And households "Household 1" exist
    And housemates "Housemate 1" exist
    And "Resident 1" is signed in
    When "Resident 1" navigates to "/non-existent-page"
    Then message "Huh? We can’t find this page" is displayed
    And button "Go to Home" is displayed
    When "Resident 1" clicks "Go to Home"
    Then "home" page is displayed
