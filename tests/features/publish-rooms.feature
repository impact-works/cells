Feature: Keeping the 606 Rooms View public
  Matt publishes the View once (PublishView → ViewMadePublic).
  Adding a Room changes the View (AddRecord → RecordAdded).
  Editing a Name changes the same Room (EditCell → CellEdited).
  After verifying each delivery, Cells records the completed Publication
  for that revision (RecordPublication → PublicationCompleted).

  Background:
    Given Matt administers NCLT’s "606 Arts Space" Database
    And it has an empty "Rooms" Table with the Text Field "Name"

  Rule: An administrator sees what will become public before deciding
    Scenario: Matt changes his mind
      Given the Rooms are "Metal studio", "Wood studio" and "Gallery"
      When Matt previews publication of the Rooms Default View
      Then the summary names Rooms, its 3 records and the Name Field
      And it explains that anyone can copy the Names and future additions will be public
      When Matt cancels
      Then the Rooms Default View stays private and no Rooms or Rooms Lexicon are public

    Scenario: A Room is added while Matt reviews the summary
      Given Matt is reviewing a summary for "Gallery" alone
      And "Pottery studio" has since been added to Rooms
      When Matt tries to publish the Rooms Default View using the original summary
      Then the Rooms Default View stays private
      And Matt must review a new summary for 2 Rooms before publishing

    Scenario: Colleen has no role at NCLT
      Given Colleen administers only Wildflower
      When Colleen tries to publish NCLT’s Rooms Default View
      Then she cannot see the summary or publish the View
      And the Rooms Default View stays private

  Rule: Publishing a View makes it public once
    Scenario: Matt publishes the Rooms Default View and keeps Tenants private
      Given the Rooms are "Metal studio", "Wood studio" and "Gallery"
      And the Tenants Table contains "Example Arts Society"
      When Matt reviews the summary and publishes the Rooms Default View
      Then the Rooms Default View is made public
      And Cells eventually records a completed Publication for the three Rooms
      And Matt sees Rooms as Public and Published
      And anyone can read the Rooms Lexicon and exactly those three Room Names
      And the Tenants and private history remain inaccessible to the public

    Scenario: The View is public while the first Publication is pending
      Given the Rooms Table contains "Gallery"
      And public writes are temporarily unavailable
      When Matt reviews the summary and publishes the Rooms Default View
      Then Matt sees Rooms as Public and Publishing
      And no Publication has completed
      When public writes recover
      Then Cells eventually records a completed Publication for "Gallery"
      And Matt sees Rooms as Public and Published

    Scenario: Matt publishes before the first Room exists
      When Matt reviews the summary and publishes the empty Rooms Default View
      Then anyone can eventually read the Rooms Lexicon with no Rooms
      And the website script produces an empty list

    Scenario: Matt retries publishing after losing the reply
      Given the Rooms Table contains "Gallery"
      When Matt reviews the summary and publishes the Rooms Default View
      And he repeats the same request after losing the reply
      Then the Rooms Default View has been made public only once
      And the public list eventually contains "Gallery" exactly once

  Rule: Adding a Room to a public View triggers another Publication automatically
    Scenario: The fourth Room appears under its own ID
      Given the Rooms Default View is public
      And the first Publication has completed for "Metal studio", "Wood studio" and "Gallery"
      When Matt adds the record "Pottery studio" to Rooms
      Then Cells eventually records a completed Publication for all four Rooms
      And the website script lists all four Rooms exactly once
      And the original three Rooms retain their IDs

    Scenario: A change to Tenants has no effect on Rooms
      Given "Gallery" is the only published Room
      When Matt adds the record "Example Arts Society" to Tenants
      Then Rooms remains Published with the same public records
      And no further Publication has completed for Rooms
      And the Tenant remains private

  Rule: Cells keeps a saved Room while it retries a public update
    Scenario: Cells restarts with an update outstanding
      Given "Gallery" is the only published Room
      And public writes are temporarily unavailable
      When Matt adds the record "Pottery studio" to Rooms
      Then Matt sees the saved Room and the View marked Public with Update pending
      When Cells restarts and public writes recover
      Then the public list eventually contains "Gallery" and "Pottery studio" once each
      And Matt sees Rooms as Public and Published

  Rule: The website can identify each Room independently of Cells
    Scenario: Two Rooms share a Name
      Given two different Rooms named "Studio" are published
      When the website script reads the public View twice while Cells is stopped
      Then both YAML files are identical
      And each contains only two entries named "Studio" with different stable IDs

  Rule: A public View follows edits under the same public IDs
    Scenario: Clearing a Name keeps the Room
      Given "Gallery" is the only published Room
      When Matt clears its Name Cell
      Then Rooms still contains one record with a blank Name
      And the website script eventually lists the same public ID once with an empty Name

    Scenario: Public writes recover after two corrections
      Given "Metal studio" is the only published Room
      And public writes are temporarily unavailable
      When Matt edits its Name Cell to "Metal workshop" and then to "Metal fabrication"
      Then Matt sees "Metal fabrication" and Public with Update pending
      When public writes recover
      Then the website script eventually lists only "Metal fabrication" under the original public ID
      And Matt sees Rooms as Public and Published
