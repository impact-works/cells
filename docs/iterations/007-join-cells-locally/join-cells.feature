Feature: Joining Cells by Invitation

  Rule: People can return to their Account without another Invitation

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
