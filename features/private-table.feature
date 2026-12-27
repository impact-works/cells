Feature: Keeping a private Table
  An administrator edits a Cell (EditCell → CellEdited).

  Rule: The creator can find the Databases in their Organization
    Scenario: Clara sets up Wildflower
      Given Clara has an Account with no Organizations
      When Clara creates the Organization "Wildflower"
      And she creates the Database "Wildflower Ski Days" in "Wildflower"
      Then she can open "Wildflower Ski Days" from "Wildflower"

  Rule: A new Table starts with a Text Primary field
    Scenario: Clara starts the roster
      Given Clara administers Wildflower’s "Wildflower Ski Days" Database
      When she creates the Table "Kids"
      Then "Kids" is empty and has a single Text Field called "Name"

  Rule: A saved record is still there when the creator returns
    Scenario: Clara comes back to the roster
      Given Clara has an empty "Kids" Table in Wildflower’s "Wildflower Ski Days" Database
      When she adds a Kid named "Sam"
      And she returns to "Kids" through "Wildflower" and "Wildflower Ski Days"
      Then she sees exactly one record with the Name "Sam"

  Rule: Other Accounts have no access by default
    Scenario: A different Account tries to open the roster
      Given Clara has added "Sam" to Wildflower’s "Kids" Table
      When Matt tries to open "Kids" from an unrelated Account
      Then he cannot see the Table or its records

  Rule: An edit changes only the selected Cell
    Scenario: Clara distinguishes two children called Sam
      Given Clara administers a private Kids Table with two records named "Sam"
      When Clara edits the second child's Name Cell to "Sammy"
      Then on reopening Kids she sees "Sam" and "Sammy" in that order
      And both records keep their original IDs
      And Kids stays private
