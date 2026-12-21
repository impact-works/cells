Feature: Keeping a private Table
  Rule: The creator can find the Databases in their Organization
    Scenario: Colleen sets up Wildflower
      Given Colleen has an Account with no Organizations
      When Colleen creates the Organization "Wildflower"
      And she creates the Database "Wildflower Ski Days" in "Wildflower"
      Then she can open "Wildflower Ski Days" from "Wildflower"

  Rule: A new Table starts with a Text Primary field
    Scenario: Colleen starts the roster
      Given Colleen administers Wildflower’s "Wildflower Ski Days" Database
      When she creates the Table "Kids"
      Then "Kids" is empty and has a single Text Field called "Name"

  Rule: A saved record is still there when the creator returns
    Scenario: Colleen comes back to the roster
      Given Colleen has an empty "Kids" Table in Wildflower’s "Wildflower Ski Days" Database
      When she adds a Kid named "Sam"
      And she returns to "Kids" through "Wildflower" and "Wildflower Ski Days"
      Then she sees exactly one record with the Name "Sam"

  Rule: Other Accounts have no access by default
    Scenario: A different Account tries to open the roster
      Given Colleen has added "Sam" to Wildflower’s "Kids" Table
      When Matt tries to open "Kids" from an unrelated Account
      Then he cannot see the Table or its records
