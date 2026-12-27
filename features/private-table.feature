Feature: Private Tables
  An administrator edits a Cell (EditCell → CellEdited).

  Rule: A Database you create is available from its Organization
    Scenario: Someone creates their first Organization and Database
      Given Clara has an Account with no Organizations
      When Clara creates the Organization "Wildflower"
      And she creates the Database "Wildflower Ski Days" in "Wildflower"
      Then she can open "Wildflower Ski Days" from "Wildflower"

  Rule: A new Table is created with one Primary field and no records
    Scenario: Someone creates the first Table in a Database
      Given Clara administers Wildflower’s "Wildflower Ski Days" Database
      When she creates the Table "Kids"
      Then "Kids" is empty and has a single Text Field called "Name"

  Rule: Records are still in a Table when you open it again
    Scenario: Someone opens a Table again after creating its first record
      Given Clara has an empty "Kids" Table in Wildflower’s "Wildflower Ski Days" Database
      When she adds a Kid named "Sam"
      And she returns to "Kids" through "Wildflower" and "Wildflower Ski Days"
      Then she sees exactly one record with the Name "Sam"

  Rule: Only Accounts with Permission can open a private Table
    Scenario: Someone tries to open a private Table from an unrelated Account
      Given Clara has added "Sam" to Wildflower’s "Kids" Table
      When Matt tries to open "Kids" from an unrelated Account
      Then he cannot see the Table or its records

  Rule: When you edit a Cell, all other Cells remain unchanged
    Scenario: Someone edits a Cell in the second of two identically named records
      Given Clara administers a private Kids Table with two records named "Sam"
      When Clara edits the second child's Name Cell to "Sammy"
      Then on reopening Kids she sees "Sam" and "Sammy" in that order
      And both records keep their original IDs
      And Kids stays private
