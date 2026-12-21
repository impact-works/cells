# Reusable React components for Cells

**Research and recommendation.** [React and reusable components are decided](adrs/0006-use-react.md). The libraries and interaction examples below are proposals for the [first iteration](story-maps/from-source-to-shared-data.md#example-slices).

## Start with one editor in two Tables

Try the same linked-record picker for a Kid’s Seasons and a Room’s Tenants. It needs an accessible label, the permitted choices, the selected record IDs and a way to report a selection. Keep IDs distinct from display names. Two records may have the same name. Every Linked record Field supports multiple selections in the first iteration.

Use [React’s component hierarchy](https://react.dev/learn/thinking-in-react) to separate the responsibilities. The grid owns cell navigation. The picker owns its search text and highlighted option. The surrounding editor holds a pending selection until the application confirms or rejects it. Derive the saved selection from the application’s result. This gives [each piece of state one owner](https://react.dev/learn/sharing-state-between-components).

Compose small controls with labels, error messages and field-specific content through [props and children](https://react.dev/learn/passing-props-to-a-component). Keep the components in the front end while that is their only consumer. A separate design-system package would introduce another public contract before we know what needs to stay stable.

## Choose the smallest useful foundation

Use labelled native controls for straightforward values. For a searchable Link, start with [React Aria ComboBox](https://react-aria.adobe.com/ComboBox), which supports both single and multiple selection. Evaluate it inside [React Aria Table](https://react-aria.adobe.com/Table). Try the Table’s Tab navigation option for embedded editors so the picker can use arrow keys. This gives us control over styling and composition while reusing keyboard and focus behaviour. We still own how editing starts, ends and recovers from failure.

If most of our work turns out to be spreadsheet navigation and editing, compare [AG Grid’s cell editors](https://www.ag-grid.com/react-data-grid/cell-editing/) on the same examples. Its [read-only edit mode](https://www.ag-grid.com/react-data-grid/value-setters/) can emit edit requests for the application to handle. This offers more editing behaviour up front and ties custom editors to the grid’s lifecycle. Either way, the application remains responsible for accepting changes through the same commands as MCP.

## What would convince us

Use [Storybook stories](https://storybook.js.org/docs/writing-stories) for the empty, selected, no matches, pending and rejected states. Exercise these interactions with [interaction tests](https://storybook.js.org/docs/writing-tests/interaction-testing) and [accessibility checks](https://storybook.js.org/docs/writing-tests/accessibility-testing). Check keyboard and screen reader behaviour manually as well. The [W3C grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) explains the conflict between navigation keys and embedded controls.

- With the grid focused, arrow keys move between cells. Open a picker and use those keys to move among choices while the active cell stays put. Cancel and check that focus returns to the cell with its previous value.
- Choose a Season and check that the existing selection survives when another Season is added. Use the same picker for the Room example without any code that recognises a particular Table name.
- Search for a missing Season and dismiss the picker. Check that nothing was created. Repeat the search and choose **Create**. Verify that the new Season is selected alongside the original one and is available to pick for another Kid.
- Simulate a rejected change. The saved value stays intact, the error is announced and the user can recover without losing their place.

Keep the business outcome in [shared Cucumber features](adrs/0005-share-cucumber-features.md). A driver can check that Sam appears in the Season from either side of the Link. Only the browser needs to know how the picker receives focus.
