import { createHash } from "node:crypto";
import type postgres from "postgres";

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function bearerOwner(sql: postgres.Sql, token: string): Promise<string | undefined> {
  const [row] = await sql`SELECT owner FROM credentials WHERE digest = ${digest(token)}`;
  return row?.owner;
}
