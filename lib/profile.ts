import { z } from "zod";

export const centres = {
  Bengaluru: [12.9716, 77.5946], Chennai: [13.0827, 80.2707],
  Delhi: [28.6139, 77.209], Hyderabad: [17.385, 78.4867],
  Mumbai: [19.076, 72.8777], Pune: [18.5204, 73.8567],
};
export const diets = ["veg", "jain", "eggetarian", "nonveg"] as const;
const aliases = new Map<string, string[]>();
for (const [key, names] of Object.entries({
  dairy: ["milk", "cheese", "butter", "ghee", "paneer", "yogurt", "curd"],
  gluten: ["wheat", "barley", "rye"], soy: ["soya", "soybean", "soybeans", "tofu"],
  peanut: ["peanuts", "groundnut", "groundnuts", "nuts", "nut"],
  tree_nut: ["tree_nuts", "almond", "almonds", "cashews", "cashew", "walnut", "walnuts", "nuts", "nut"],
  egg: ["eggs"], shellfish: ["prawn", "prawns", "shrimp", "shrimps", "crab", "lobster"],
})) {
  for (const name of [key, ...names]) aliases.set(name, [...aliases.get(name) ?? [], key]);
}

export function restrictions(names: string[]) {
  const allergens = new Set<string>(), unsupported = new Set<string>();
  for (const name of names) {
    const match = aliases.get(name.trim().toLowerCase().replace(/[ -]+/g, "_"));
    if (match) match.forEach(item => allergens.add(item));
    else unsupported.add(name.trim());
  }
  return { allergens: [...allergens], unsupported: [...unsupported] };
}

export const evalProfile = z.strictObject({
  city: z.enum(Object.keys(centres) as (keyof typeof centres)[]),
  diet: z.enum(diets),
  allergens: z.array(z.string().trim().min(1).max(80).regex(/^[^,\x00]+$/)).max(64),
  budget: z.number().int().positive().max(2147483647),
});
const address = z.string().trim().min(1).max(500).regex(/^[^\x00]+$/);
export const browserProfile = evalProfile.extend({
  location: z.strictObject({ address, lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180), confirmed: z.literal(true) }).nullable(),
});
export function normalize(input: z.infer<typeof browserProfile>) {
  const { city, diet, budget, location } = input;
  const [lat, lng] = centres[city];
  return { city, diet, budget, address: location?.address ?? "",
    lat: location?.lat ?? lat, lng: location?.lng ?? lng, ...restrictions(input.allergens) };
}
export type Profile = ReturnType<typeof normalize>;
