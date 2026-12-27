import { z } from "zod";
import { filters } from "../menu";
import { cravings } from "./contracts";
const dishId = z.string().regex(/^D\d{4}$/);
const version = z.int().nonnegative();
const draftSchema = z.strictObject({
  version,
  dish: z.string().max(100).optional(),
  restaurant: z.string().max(100).optional(),
  quantity: z.int().positive().max(1000),
  destination: z.string().max(500).optional(),
  suggestedCentre: z.string().max(100).optional(),
  checkout: z.boolean(),
  intent: z.enum(["add", "suggest"]).optional(),
  stage: z.enum(["search", "address", "choose", "limit", "cart", "preview"]),
  options: z.array(dishId).max(5),
  optionNames: z.array(z.string().max(100)).max(5).optional(),
  filters: filters.optional(),
});
export type Draft = z.infer<typeof draftSchema>;
const stateSchema = z.strictObject({
  dialogue: z.strictObject({
    topic: z.string().max(800),
    prompt: z.string().max(480).optional(),
    expecting: z.enum(["none", "search", "choice", "suggestion", "clarification", "explanation", "checkout", "second"]),
  }).optional(),
  intent: z.enum(["casual", "food", "shopping", "ambiguous"]).optional(),
  offeredSearch: z.boolean().optional(),
  drink: z.boolean().optional(),
  tone: z.enum(["formal", "casual"]).optional(),
  people: z.int().min(1).max(1000).optional(),
  hint: z.enum(["cool", "warm", "gentle", "hungry", "party"]).optional(),
  likes: z.array(z.string().max(80)).max(8).optional(),
  language: z.enum(["English", "Hinglish", "Hindi"]).optional(),
  recommendation: z.strictObject({
    cravings, filters, rejected: z.array(z.string().max(100)).max(100),
    seen: z.array(z.string().max(100)).max(100).optional(),
    shown: z.array(z.string().max(100)).max(5).optional(),
    offered: z.string().max(100).optional(),
  }).optional(),
  draft: draftSchema.optional(),
  roles: z.tuple([z.literal("extract_restrictions_v1"), z.literal("plan_action_v1")]),
  selected: z.array(dishId).max(5).optional(),
  last: dishId.optional(),
  version: version.optional(),
  price: z.strictObject({ value: z.int().positive(), comparison: z.enum(["lt", "lte"]) }).optional(),
  pending: z.strictObject({ confirmation: z.uuid(), challenge: z.uuid().optional(), version }).optional(),
  proposal: z.strictObject({
    token: z.uuid(), version,
    portions: z.array(z.strictObject({
      id: dishId, count: z.int().positive(),
      diet: z.enum(["veg", "jain", "eggetarian", "nonveg", "vegan", "any"]),
    })).min(1).max(21).optional(),
    lines: z.array(z.strictObject({ id: dishId, quantity: z.int().positive(), price: z.int().nonnegative() })).min(1).max(100),
  }).optional(),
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
