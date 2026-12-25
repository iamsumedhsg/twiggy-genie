import { database } from "../../../../lib/db";
import { evalProfile, normalize } from "../../../../lib/profile";
import { digest, json, secret } from "../../../../lib/session";

export async function POST(request: Request) {
  const parsed = evalProfile.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid profile." }, 400);
  const profile = normalize({ ...parsed.data, location: null });
  const token = secret();
  try {
    await database().begin(async tx => {
      const [user] = await tx`INSERT INTO users DEFAULT VALUES RETURNING id`;
      await tx`INSERT INTO profiles ${tx({ owner: user.id, ...profile })}`;
      await tx`INSERT INTO credentials (owner, digest) VALUES (${user.id}, ${digest(token)})`;
    });
    const response = json({ token });
    if (profile.unsupported.length) {
      response.headers.set("X-Twiggy-Warning", "Twiggy cannot check one or more supplied allergens.");
    }
    return response;
  } catch {
    return json({ error: "Cannot create account. Retry later." }, 503);
  }
}
