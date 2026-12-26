import { z } from "zod";
import { filters } from "../menu";
import { diets } from "../profile";

const evidence = z.string().min(1).max(160);
const numberChange = z.strictObject({
  value: z.int().positive().nullable(),
  evidence: evidence.nullable(),
});
const spend = numberChange.extend({ comparison: z.enum(["lt", "lte"]).nullable() });
const paired = (a: unknown, b: unknown) => (a === null) === (b === null);
export const restrictionsV1 = z
  .strictObject({
    spend,
    minutes: numberChange,
    diet: z.enum(diets).nullable(),
    dietEvidence: evidence.nullable(),
    allergens: z.array(z.strictObject({ name: z.string().min(1).max(80), evidence })).max(64),
    unresolved: z.array(evidence).max(12),
    overrideEvidence: evidence.nullable(),
  })
  .refine(
    (r) =>
      paired(r.spend.value, r.spend.evidence) &&
      paired(r.spend.value, r.spend.comparison) &&
      paired(r.minutes.value, r.minutes.evidence) &&
      paired(r.diet, r.dietEvidence),
  );
const shape = filters.omit({ open: true }).shape;
export const searchFiltersV1 = z.strictObject(
  Object.fromEntries(Object.entries(shape).map(([key, s]) => [key, s.unwrap().nullable()])) as {
    [K in keyof typeof shape]: z.ZodNullable<ReturnType<(typeof shape)[K]["unwrap"]>>;
  },
);
const label = z.string().trim().min(1).max(100).nullable();
export const cravings = z.array(z.enum(["warm", "cold", "light", "sweet", "filling", "spicy", "tangy", "drink"])).max(8);
export const actionV1 = z.strictObject({
  cravings,
  another: z.boolean(),
  action: z.enum([
    "suggest",
    "list",
    "add",
    "set",
    "remove",
    "swap",
    "preview",
    "track",
    "cancel",
    "limits",
    "clarify",
    "refuse",
    "cart",
  ]),
  hinglish: z.boolean(),
  quantity: z.int().positive().max(1000).nullable(),
  source: label,
  restaurantName: label,
  destination: z.string().trim().min(1).max(500).nullable(),
  filters: searchFiltersV1,
  requestPreview: z.boolean(),
});
export type Action = z.infer<typeof actionV1>;
export type Extraction = z.infer<typeof restrictionsV1>;
const recommend = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  question: z.string().trim().min(1).max(140),
});
export const operations = {
  extract_restrictions_v1: restrictionsV1, plan_action_v1: actionV1, recommend_v1: recommend,
};
export type Role = keyof typeof operations;

export function parameters(role: Role) {
  const schema = z.toJSONSchema(operations[role], { io: "input" });
  // Keep bounds and patterns in local validation for providers with a limited strict subset.
  return JSON.parse(
    JSON.stringify(schema, (key, value) =>
      [
        "$schema",
        "minimum",
        "maximum",
        "exclusiveMinimum",
        "minLength",
        "maxLength",
        "pattern",
        "maxItems",
      ].includes(key)
        ? undefined
        : value,
    ),
  );
}
export function compact<T extends object>(input: T) {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v != null));
}
