# Cells package map

Start in [application](application/README.md) to change a rule. Start in [host](host/README.md) to see how Cells runs. Both the browser and an assistant use the same application.

## How Cells handles a request

```mermaid
flowchart LR
  Tests[acceptance] -.-> UI[ui]
  Tests -.-> Client[MCP client]
  Tests -.-> App
  UI -->|HTTP request| HTTP
  Client --> MCP
  subgraph Host[host]
    HTTP[http] --> App[application]
    MCP[mcp] --> App
    App -->|StreamStore| Store[storage]
    Store --> AT[emmett-atproto]
    App -->|Approved View| Pub[publishing]
  end
  AT --> Space[Private Space]
  Store --> SQLite
  Store --> Memory
  Pub -->|Write and verify| Repo[Public repository]
```

Solid arrows show the path of a request. Dotted arrows show the three ways the acceptance tests exercise Cells. The application defines the [storage interface](application/src/store.ts). The host supplies an implementation and starts delivery when publishing is configured.

## Where to make a change

| Package | Responsibility |
| --- | --- |
| [application](application/README.md) | Decide which commands an Account can run and what it can read. |
| [ui](ui/README.md) | Display the React grid and handle editing, navigation and review. |
| [http](http/README.md) | Serve the built UI and translate browser requests into application calls. |
| [mcp](mcp/README.md) | Expose the same operations as Model Context Protocol tools. |
| [host](host/README.md) | Serve browser and HTTP MCP sessions and connect storage and delivery. |
| [storage](storage/README.md) | Store Cells events in memory, SQLite or an AT Protocol Space. |
| [emmett-atproto](emmett-atproto/README.md) | Read and append Emmett events in a Space, independently of Cells. |
| [publishing](publishing/README.md) | Write each approved View, its Lexicon and its rows and verify it through public reads. |
| [acceptance](acceptance/README.md) | Exercise shared examples and journeys across packages. |

## Where to put a test

Keep focused tests in the owning package's `tests/` directory. For example, run `npm test --workspace @cells/storage` from the repository root to check the stores.

Put shared scenarios in [features](../features) at the repository root. The [step definitions and drivers](acceptance/support) in the acceptance package run those examples directly, through MCP and in a browser.

Run `npm run verify` from the root for the [local suite](../docs/development/verification.md). The live AT Protocol and Docker checks run separately.
