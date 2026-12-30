Feature: Joining Cells by Invitation

  Rule: Only a System administrator can invite people to Cells

    Scenario: The first Invitation
      Given Matt is the configured System administrator
      And nobody has joined Cells
      When Matt invites Clara to Cells
      Then Clara receives one personal Invitation in the test inbox
      And Matt sees a pending Invitation with email status "Sent"

  Rule: An Invitation grants access to Cells only

    Scenario: Someone accepts an Invitation by email
      Given Clara has a pending Invitation from Matt
      When Clara chooses a password and accepts after seeing her public username
      Then Clara sees her Account with no Organizations
      And Matt sees that Clara accepted the Invitation
      And the same link cannot be used again

  Rule: People can return to their Account without another Invitation

    Scenario: Someone returns after joining with email
      Given Clara joined with email and signed out
      When Clara signs in with her email and password
      Then she returns to her original Account without an Invitation
