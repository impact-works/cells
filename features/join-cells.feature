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
      When Clara accepts with her invited email and a password
      Then Clara sees her email on her Account with no Organizations
      And Matt sees that Clara accepted the Invitation
      And the same link cannot be used again

  Rule: People can return to their Account without another Invitation

    Scenario: Someone returns after joining with email
      Given Clara joined with email and signed out
      When Clara signs in with her email and password
      Then she returns to her original Account and sees her email without an Invitation

    Scenario: Someone checks an existing AT Protocol account before joining
      Given Bryan has a pending Invitation
      When Bryan signs in with an existing AT Protocol account and cancels before accepting
      Then his Invitation is still pending
      When Bryan opens it again and accepts with his chosen account
      Then Bryan sees his Account with no Organizations
      When he signs out and signs back in with that account
      Then he returns to his original Account without an Invitation

  Rule: Only the current Invitation link works

    Scenario: A System administrator replaces an expired Invitation
      Given Matt invited Bryan to Cells
      When seven days pass without Bryan accepting
      Then Matt sees that the Invitation has expired
      When Matt reissues it
      Then only the replacement link lets Bryan join

    Scenario: A System administrator revokes a pending Invitation
      Given Matt invited Bryan to Cells
      When Matt revokes the Invitation
      Then Bryan cannot join with that link
      And Matt sees a revoked Invitation
