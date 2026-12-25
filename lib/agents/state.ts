import { z } from "zod";
const dishId = z.string().regex(/^D\d{4}$/);
const version = z.int().nonnegative();
const stateSchema = z.strictObject({
  roles: z.tuple([z.literal("extract_restrictions_v1"), z.literal("plan_action_v1")]),
  selected: z.array(dishId).max(5).optional(),
  last: dishId.optional(),
  version: version.optional(),
  price: z.strictObject({ value: z.int().positive(), comparison: z.enum(["lt", "lte"]) }).optional(),
  pending: z.strictObject({ confirmation: z.uuid(), challenge: z.uuid().optional(), version }).optional(),
  question: z.enum(["diet", "amount", "time"]).optional(),
  retry: z
    .strictObject({
      version,
      owner: z.uuid(),
      action: z.enum(["set", "swap", "add"]),
      id: dishId,
      source: dishId.optional(),
      quantity: z.int().positive().max(1000),
      checkout: z.boolean(),
    })
    .optional(),
});
export type State = z.infer<typeof stateSchema>;
export function readState(value: unknown): State {
  const parsed = stateSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return { roles: ["extract_restrictions_v1", "plan_action_v1"] };
}
