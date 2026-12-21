# Share one application package across the UI and MCP

## Status

accepted

## Context

Someone working in Cells and an assistant acting for them need to see the same permitted data and make the same changes. In the [606 example](../story-maps/from-source-to-shared-data.md#example-slices), either might publish the Rooms View. Separate implementations could disagree about which tenant details may leave the Organization.

## Decision

Keep the application in a package separate from the user interface. The UI and Model Context Protocol (MCP) server are peers. Every application capability available through the UI must be available through MCP. Both use the same command layer for changes and the same application queries for reads.

The application applies the same rules for equivalent authority. An assistant with a narrower grant may be able to preview a View while only the person can publish it. Email sign-up starts before authentication. Both paths must honour the same verification rules. How a person completes sign-up through MCP remains open.

Parity covers outcomes such as previewing and publishing a View. Focus, scrolling and other presentation details belong to the UI. The application has no dependency on either interface. This leaves transport and deployment open.

## Consequences

**Easier**

- A change to a publication rule applies to both interfaces in one place.
- We can exercise a use case [directly or through either adapter](0005-share-cucumber-features.md).

**Harder**

- Each new UI capability needs an MCP representation, including relevant failures and any confirmation the application requires.
- Each interface must establish who is acting and translate requests and results across its own boundary.
