import { z } from "zod";

export const id = z.uuid().toLowerCase();
export const name = z.string().regex(/\S/, "Name must contain a non-whitespace character");

const organization = z.strictObject({ organizationId: id });
const database = organization.extend({ databaseId: id });
export const tablePathSchema = database.extend({ tableId: id });

export type OrganizationPath = z.infer<typeof organization>;
export type DatabasePath = z.infer<typeof database>;
export type TablePath = z.infer<typeof tablePathSchema>;

export const commandSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("CreateOrganization"), id, name }),
  z.strictObject({ type: z.literal("CreateDatabase"), id, ...organization.shape, name }),
  z.strictObject({ type: z.literal("CreateTable"), id, ...database.shape, name }),
  z.strictObject({ type: z.literal("AddRecord"), id, ...tablePathSchema.shape, name: z.string() }),
  z.strictObject({
    type: z.literal("EditCell"), id, ...tablePathSchema.shape, recordId: id, fieldId: id, value: z.string(),
    onlyIfPrivate: z.literal(true).optional(),
  }),
]);

export const querySchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ListOrganizations") }),
  z.strictObject({ type: z.literal("ListDatabases"), ...organization.shape }),
  z.strictObject({ type: z.literal("ListTables"), ...database.shape }),
  z.strictObject({ type: z.literal("OpenTable"), ...tablePathSchema.shape }),
  z.strictObject({ type: z.literal("PreviewPublication"), ...tablePathSchema.shape }),
  z.strictObject({ type: z.literal("GetPublicationStatus"), ...tablePathSchema.shape }),
]);

export type Command = z.infer<typeof commandSchema>;
export type Query = z.infer<typeof querySchema>;

export type NamedEntity = { id: string; name: string };
export type Field = { id: string; name: "Name"; type: "Text" };
export type TableView = {
  type: "OpenTable";
  table: NamedEntity;
  fields: Field[];
  records: { id: string; values: Record<string, string> }[];
};
