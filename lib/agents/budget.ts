import type { Sql } from "postgres";
export async function reservePair(sql: Sql, cap: number, extract: number, plan: number) {
  const total = extract + plan;
  if (!Number.isSafeInteger(total) || total <= 0 || total > cap) return false;
  const held = await sql`UPDATE genie_spend SET micros=micros+${total}
 WHERE micros<=${cap - total} RETURNING singleton`;
  return held.length === 1;
}
