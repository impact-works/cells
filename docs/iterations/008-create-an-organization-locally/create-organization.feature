# Proposed examples for 008. Reuse the first Organization and Database
# scenario in features/private-table.feature for the creation journey.
Feature: Creating an Organization with a private Space

  Rule: An Account can create an Organization

    Scenario Outline: An Account creates its first Organization
      Given <person> signed in with <identity> and has no Organizations
      When <person> creates an Organization by entering only "Wildflower"
      Then <person> is the first Organization administrator of "Wildflower"
      And "Wildflower" has no Databases
      When <person> signs out and signs back in with <identity>
      Then <person> can open the same "Wildflower" Organization

      Examples:
        | person | identity                            |
        | Clara  | an identity hosted on the Cells PDS |
        | Bryan  | a Bluesky identity                  |

  Rule: Creating the Group alone does not create the Organization

    Scenario: The private Space cannot be created
      Given Clara has an Account with no Organizations
      And the Group Host can create a Group but cannot create its private Space
      When Clara tries to create the Organization "Wildflower"
      Then Cells tells her it could not finish setting up "Wildflower"
      And she still has no Organizations

  Rule: A Database stays with its Organization

    Scenario: An Organization administrator opens a Database again
      Given Clara created "Wildflower" and its Database "Wildflower Ski Days"
      And Clara signed out
      And Cells has restarted
      When Clara signs back in with her email and password
      Then she can open the same "Wildflower Ski Days" Database from "Wildflower"

    Scenario: A Database is opened from the Organization’s private Space
      Given Clara created "Wildflower" and its Database "Wildflower Ski Days"
      And the original installation of Cells is offline
      And a fresh installation of Cells has no local knowledge of Wildflower or Clara
      When it receives permission to read the Group and its private Space
      Then it can open "Wildflower Ski Days" from "Wildflower"
      And the Organization and Database have their original Cells IDs
      And the Database history identifies Clara’s original Account as the one that created it
      And Wildflower’s private history links that Account to the identity Clara used

  Rule: Only Accounts with Permission can open a private Database

    Scenario: A System administrator without Permission
      Given Clara created "Wildflower" and its Database "Wildflower Ski Days"
      And Matt is a System administrator with his own Account and no Organizations
      When Matt tries to open "Wildflower Ski Days" directly
      Then the Database is unavailable to him
      And "Wildflower" is absent from his Organizations
