Feature: Joining Cells by System invitation

  Rule: Only a System operator can invite people to Cells

    Scenario: The first System invitation
      Given Matt is the configured System operator
      And nobody has joined Cells
      When Matt signs in with his AT Protocol account
      Then Matt sees his Account with no Organizations
      When Matt invites Clara to Cells
      Then Clara receives one personal System invitation in the test inbox
      And Matt sees a pending System invitation with email status "Sent"

    Scenario: An Organization administrator tries to issue a System invitation
      Given Clara administers the Wildflower Organization
      When Clara tries to invite Nina to Cells
      Then her System invitation is refused
      And Matt sees only Clara's accepted System invitation
      And the test inbox still contains only Clara's System invitation

  Rule: A System invitation grants access to Cells only

    Scenario: Someone accepts a System invitation by email
      Given Clara has a pending System invitation from Matt
      When Clara accepts with her invited email and a password
      Then Clara sees her email on her Account with no Organizations
      And Matt sees that Clara accepted the System invitation
      And the same link cannot be used again

  Rule: People can return to their Account without another System invitation

    Scenario: Someone returns after joining with email
      Given Clara joined with email and signed out
      When Clara signs in with her email and password
      Then she returns to her original Account and sees her email without a System invitation

    Scenario: Someone checks an existing AT Protocol account before joining
      Given Bryan has a pending System invitation
      When Bryan signs in with an existing AT Protocol account and cancels before accepting
      Then his System invitation is still pending
      When Bryan opens it again and accepts with his chosen account
      Then Bryan sees his Account with no Organizations
      When he signs out and signs back in with that account
      Then he returns to his original Account without a System invitation

  Rule: Only the current System invitation link works

    Scenario: A System operator replaces an expired System invitation
      Given Matt invited Bryan to Cells
      When seven days pass without Bryan accepting
      Then Matt sees that the System invitation has expired
      When Matt reissues it
      Then only the replacement link lets Bryan join

    Scenario: A System operator revokes a pending System invitation
      Given Matt invited Bryan to Cells
      When Matt revokes the System invitation
      Then Bryan cannot join with that link
      And Matt sees a revoked System invitation
