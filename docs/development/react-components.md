# Reusable React components for Cells

[React and reusable components are decided](../adrs/0006-use-react.md). The libraries and interactions below are ideas for the [editing journey proposed for the first release](../story-map.yaml).

## Start with one editor in two Tables

Try one linked-record picker for a Kid’s Seasons and a Room’s Tenants. Pass an accessible label, permitted choices, selected IDs and a selection callback. Names can repeat. Every Linked record Field in the proposed release supports multiple selections.

Give [each piece of state one owner](https://react.dev/learn/sharing-state-between-components) in the [component hierarchy](https://react.dev/learn/thinking-in-react).

| Owner | Responsibility |
| --- | --- |
| Grid | Cell navigation |
| Picker | Search text and highlighted option |
| Editor | Pending selection until the application responds |
| Application | Saved selection and the same commands used by MCP |

Compose labels, errors and Field controls with [props and children](https://react.dev/learn/passing-props-to-a-component). Keep them in the front end until another consumer needs a stable contract.

## Choose the smallest useful foundation

Use labelled native controls for simple values. For searchable Links, try [React Aria ComboBox](https://react-aria.adobe.com/ComboBox) with multiple selection in [React Aria Table](https://react-aria.adobe.com/Table). Test Tab navigation so arrow keys work inside the picker. React Aria handles focus and keyboard behaviour. Cells controls styling, composition, starting and ending edits, and recovery.

If spreadsheet navigation and editing dominate the work, compare [AG Grid cell editors](https://www.ag-grid.com/react-data-grid/cell-editing/) on the same examples. Its [read-only edit mode](https://www.ag-grid.com/react-data-grid/value-setters/) emits requests for Cells to handle. It supplies more editing behaviour and couples editors to the grid lifecycle.

## What would convince us

Cover empty, selected, no matches, pending and rejected states in [Storybook](https://storybook.js.org/docs/writing-stories). Run [interaction](https://storybook.js.org/docs/writing-tests/interaction-testing) and [accessibility](https://storybook.js.org/docs/writing-tests/accessibility-testing) checks. Test manually with a keyboard and screen reader using the [W3C grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/).

- Arrow keys move between cells. In the picker they move between choices while the active cell stays put. Cancel returns focus and preserves the previous value.
- Adding another Season keeps the first. The Room example works without Table-specific code.
- Dismissing a search for a missing Season creates nothing. **Create** adds it alongside the existing selection and makes it available for another Kid.
- Rejection preserves the saved value, announces the error and lets the user recover in place.

Keep outcomes such as finding Sam from either end of a Link in [shared Cucumber features](../adrs/0005-share-cucumber-features.md). Check focus in the browser.
