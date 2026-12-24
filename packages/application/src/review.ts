import type { PublicDestination, PublishView } from "./publishing.js";
import type { Field, TablePath } from "./schema.js";

export type PublicationPreview = {
  type: "PreviewPublication";
  path: TablePath;
  field: Field;
  revision: string;
  recordCount: number;
  organizationName: string;
  databaseName: string;
  tableName: string;
  message: string;
  destination: PublicDestination;
};

// Bind a confirmation to exactly what the administrator reviewed.
export function approval({ path, field, revision, destination }: PublicationPreview): PublishView {
  return { type: "PublishView", ...path, fieldId: field.id, revision, destination };
}
