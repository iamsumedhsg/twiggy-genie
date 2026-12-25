import { z } from "zod";
import { database } from "../../../lib/db";
import { currentUser, json } from "../../../lib/session";
import { respond } from "../../../lib/genie";
import { readState, type State } from "../../../lib/agents/state";
import { Refusal } from "../../../lib/commerce";

export const maxDuration = 60;
const input = z.strictObject({
  id: z.uuid(),
  message: z
    .string()
    .trim()
    .min(1)
    .max(800)
    .regex(/^[^\x00]+$/),
  shown: z.uuid().optional(),
});
const recovery = "Genie was interrupted. Check your cart and recent orders before retrying.";

export async function GET() {
  const owner = await currentUser();
  if (!owner) return json({}, 401);
  const rows =
    await database()`SELECT id,request,response,state,started < now()-interval '65 seconds' AS expired
    FROM genie_turns WHERE owner=${owner} ORDER BY seq DESC LIMIT 30`;
  return json(
    rows.reverse().map(({ id, request, response, state, expired }) => ({
      id,
      request,
      price: readState(state).price,
      ...(response ?? { steps: [], text: expired ? recovery : "Working…" }),
    })),
  );
}

export async function POST(req: Request) {
  const host = req.headers.get("host");
  const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "") ? "http" : "https";
  if (!host || req.headers.get("origin") !== protocol + "://" + host) return json({}, 403);
  const owner = await currentUser();
  if (!owner) return json({}, 401);
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({}, 400);
  const { id, message, shown } = parsed.data;
  const sql = database();
  const claim = await sql.begin(async (tx) => {
    await tx`SELECT owner FROM profiles WHERE owner=${owner} FOR UPDATE`;
    const [last] = await tx`SELECT state,response,started>now()-interval '65 seconds' AS active
      FROM genie_turns WHERE owner=${owner} ORDER BY seq DESC LIMIT 1`;
    if (last?.active && !last.response) return;
    const rows = await tx`INSERT INTO genie_turns(owner,id,request) VALUES(${owner},${id},${message})
      ON CONFLICT DO NOTHING RETURNING seq`;
    if (rows.length) return { previous: readState(last?.state) };
  });
  if (!claim) return json({ error: "Turn already submitted or in progress." }, 409);
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(40000)]);
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => {
        if (!signal.aborted) controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
      };
      const steps: string[] = [];
      const state: State = {
        roles: claim.previous.roles,
        question: claim.previous.question,
        selected: claim.previous.selected,
        last: claim.previous.last,
      };
      let text: string;
      try {
        text = await respond(owner, message, shown, claim.previous, state, signal, (step) => {
          steps.push(step);
          send({ step });
        });
      } catch (error) {
        delete state.pending;
        text = error instanceof Refusal ? error.message : recovery;
      }
      const next = state.pending?.challenge ?? state.pending?.confirmation;
      const response = { steps, text, shown: next };
      await sql`UPDATE genie_turns SET response=${sql.json(response)},state=${sql.json(JSON.parse(JSON.stringify(state)))}
        WHERE owner=${owner} AND id=${id}`;
      for (const part of text.match(/.{1,32}(?:\s|$)|\S+\s*|\s+/g) ?? [text]) send({ part });
      send({ done: true, shown: next, price: state.price });
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
