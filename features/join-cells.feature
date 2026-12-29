Feature: Joining Cells by Invitation

  Rule: Only a System administrator can invite people to Cells

    Scenario: The first Invitation
      Given Matt is the configured System administrator
      And nobody has joined Cells
      When Matt invites Clara to Cells
      Then Clara receives one personal Invitation in the test inbox
      And Matt sees a pending Invitation with email status "Sent"
