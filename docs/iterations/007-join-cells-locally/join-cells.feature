Feature: Joining Cells by Invitation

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
