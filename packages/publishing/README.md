# Publishing

The [application](../application/src/publishing.ts) decides what a person has approved. The [delivery worker](src/delivery.ts) reads committed history, writes the Rooms schema and records to the [public repository](src/public-repo.ts), then verifies what an anonymous reader can see. After an interrupted write it checks the public records before trying again.

The [Rooms demo](../../README.md#publish-the-rooms-view-on-your-laptop) shows how another tool reads the published Names.
