Feature: Publishing a Default View
  An administrator can preview what anyone will be able to read and copy.
  Once the View is public, other applications can follow additions and edits
  without the administrator having to publish it again.

  Background:
    Given Matt administers NCLT’s "606 Arts Space" Database
    And it has an empty "Rooms" Table with the Text Field "Name"

  Rule: You can preview what would be public
    Scenario: Someone previews a View with records
      Given the Rooms are "Metal studio", "Wood studio" and "Gallery"
      When Matt previews publication of the Rooms Default View
      Then the summary shows 3 records in Rooms and the Name Field
      And it explains that anyone can copy the Names and future additions will be public

    Scenario: Someone previews an empty View
      When Matt previews publication of the Rooms Default View
      Then the summary shows 0 records in Rooms and the Name Field
      And it explains that anyone can copy the Names and future additions will be public

  Rule: Previewing a View does not publish it
    Scenario: Someone previews a View but does not publish it
      Given the Rooms Table contains "Gallery"
      When Matt previews publication of the Rooms Default View
      Then the Rooms Default View stays private
      When Matt decides not to publish it
      Then the Rooms Default View stays private and no Rooms or Rooms Lexicon are public

  Rule: You must preview the current View before publishing it
    Scenario: Someone is about to publish a View when a new record is created
      Given the Rooms Table contains "Gallery"
      When Matt previews publication of the Rooms Default View
      And a record for "Pottery studio" is created in Rooms before he confirms
      And Matt tries to publish the Rooms Default View using the original summary
      Then the Rooms Default View stays private
      And Matt gets a new summary covering 2 Rooms before he can publish

  Rule: Only Accounts with Permission can preview or publish a View
    Scenario: Someone tries to publish another Organization’s View
      Given Clara administers only Wildflower
      When Clara tries to publish NCLT’s Rooms Default View
      Then she cannot preview or publish the View
      And the Rooms Default View stays private

  Rule: Publishing a Default View does not publish records from other Tables
    Scenario: Someone publishes one of two Default Views
      Given the Rooms are "Metal studio", "Wood studio" and "Gallery"
      And the Tenants Table contains "Example Arts Society"
      When Matt reviews the summary and publishes the Rooms Default View
      Then the Rooms Default View is made public
      And Cells eventually records a completed Publication for the three Rooms
      And Matt sees Rooms as Public and Published
      And anyone can read the Rooms Lexicon and exactly those three Room Names
      And the Tenants and private history remain inaccessible to the public

  Rule: A View is public even while its first Publication is pending
    Scenario: Someone publishes a View while public records cannot be created
      Given the Rooms Table contains "Gallery"
      And public writes are temporarily unavailable
      When Matt reviews the summary and publishes the Rooms Default View
      Then Matt sees Rooms as Public and Publishing
      And no Publication has completed
      When public writes recover
      Then Cells eventually records a completed Publication for "Gallery"
      And Matt sees Rooms as Public and Published

  Rule: Publishing an empty View still publishes its Lexicon
    Scenario: Someone publishes a View before creating its first record
      When Matt reviews the summary and publishes the empty Rooms Default View
      Then anyone can eventually read the Rooms Lexicon with no Rooms
      And the website script produces an empty list

  Rule: Trying to publish a View again does not create duplicate public records
    Scenario: Someone is unsure whether the View was published and tries again
      Given the Rooms Table contains "Gallery"
      When Matt reviews the summary and publishes the Rooms Default View
      And he repeats the same request after losing the reply
      Then the Rooms Default View has been made public only once
      And the public list eventually contains "Gallery" exactly once

  Rule: New records in a public Default View are published automatically
    Scenario: Someone creates a record after the first Publication
      Given the Rooms Default View is public
      And the first Publication has completed for "Metal studio", "Wood studio" and "Gallery"
      When Matt adds the record "Pottery studio" to Rooms
      Then Cells eventually records a completed Publication for all four Rooms
      And the website script lists all four Rooms exactly once
      And the original three Rooms retain their IDs

    Scenario: Someone creates a record in a private Table in the same Database
      Given "Gallery" is the only published Room
      And the Tenants Table is empty
      When Matt adds the record "Example Arts Society" to Tenants
      Then Rooms remains Published with the same public records
      And no further Publication has completed for Rooms
      And the Tenant remains private

  Rule: New records are published automatically when Publication is available again
    Scenario: Someone creates a record while Publication is unavailable
      Given "Gallery" is the only published Room
      And public writes are temporarily unavailable
      When Matt adds the record "Pottery studio" to Rooms
      Then Matt sees the saved Room and the View marked Public with Update pending
      When Cells restarts and public writes recover
      Then the public list eventually contains "Gallery" and "Pottery studio" once each
      And Matt sees Rooms as Public and Published

  Rule: Published records are still distinct when the Database is unavailable
    Scenario: Someone publishes two identically named records
      Given two different Rooms named "Studio" are published
      When the website script reads the public View twice while Cells is stopped
      Then both YAML files are identical
      And each contains only two entries named "Studio" with different stable IDs

  Rule: Your latest edit to a Cell is published in the same public record
    Scenario: Someone edits a published record so its Primary field is blank
      Given "Gallery" is the only published Room
      When Matt clears its Name Cell
      Then Rooms still contains one record with a blank Name
      And the website script eventually lists the same public ID once with an empty Name

    Scenario: Someone edits the same Cell twice while Publication is pending
      Given "Metal studio" is the only published Room
      And public writes are temporarily unavailable
      When Matt edits its Name Cell to "Metal workshop" and then to "Metal fabrication"
      Then Matt sees "Metal fabrication" and Public with Update pending
      When public writes recover
      Then the website script eventually lists only "Metal fabrication" under the original public ID
      And Matt sees Rooms as Public and Published
