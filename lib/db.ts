import "server-only";
import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for database access.");
  return client ??= postgres(url, { max: 1, prepare: false, idle_timeout: 20 });
}
