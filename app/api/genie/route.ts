import { compoundRequest, type QuotedBasket } from "../../../lib/agents/compound";
import { interruption } from "../../../lib/agents/provider-error";
import { z } from "zod";
import type { ChatCard } from "../../../lib/agents/cards";
import { dishAnswer, type MenuRows } from "../../../lib/agents/dish-answers";
import { database } from "../../../lib/db";
import { commerce, Refusal } from "../../../lib/commerce";
import { currentSession, json } from "../../../lib/session";
import { no, quantityRequest, respond, yes } from "../../../lib/genie";
import { basketRequest } from "../../../lib/agents/basket-request";
import { addGroup } from "../../../lib/agents/group";
import { checkoutLanguage, rememberTurn, resolveAnswer, socialAnswer } from "../../../lib/agents/dialogue";
import { optionRequest, relativeQuantity } from "../../../lib/agents/followups";
import { cartAdvice } from "../../../lib/agents/advice";
import { converse } from "../../../lib/intent";
import { routeChat } from "../../../lib/agents/router";
import { casualReply, conversationContext } from "../../../lib/agents/casual";
import { readState, type State } from "../../../lib/agents/state";
import { recall, type Exchange } from "../../../lib/agents/receipt";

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
  const session = await currentSession();
  if (!session) return json({}, 401);
  const { owner, login } = session;
  const rows = await database()`SELECT id,request,response,state,started + interval '30 minutes' AS until,
      started < now()-interval '65 seconds' AS expired, started <= now()-interval '30 minutes' AS idle
    FROM genie_turns WHERE owner=${owner} AND login_digest=${login} ORDER BY seq DESC LIMIT 30`;
  if (rows[0]?.idle) return json([]);
  return json(
    rows.reverse().map(({ id, request, response, state, expired, until }) => ({
      id,
      request,
      until,
      draft: readState(state).draft,
      price: readState(state).price,
      ...(response ?? { steps: [], text: expired ? recovery : "Working…" }),
    })),
  );
}

export async function POST(req: Request) {
  const started = performance.now();
  const host = req.headers.get("host");
  const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "") ? "http" : "https";
  if (!host || req.headers.get("origin") !== protocol + "://" + host) return json({}, 403);
  const session = await currentSession();
  if (!session) return json({}, 401);
  const { owner, login } = session;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({}, 400);
  const { id, message, shown } = parsed.data;
  const sql = database();
  const claim = await sql.begin(async (tx) => {
    const [profile] = await tx`SELECT budget FROM profiles WHERE owner=${owner} FOR UPDATE`;
    if (!profile) return;
    const [last] = await tx`SELECT response,started>now()-interval '65 seconds' AS active
      FROM genie_turns WHERE owner=${owner} ORDER BY seq DESC LIMIT 1`;
    if (last?.active && !last.response) return;
    const [prior] = await tx`SELECT state,started<=now()-interval '30 minutes' AS idle
      FROM genie_turns WHERE owner=${owner} AND login_digest=${login} ORDER BY seq DESC LIMIT 1`;
    const [row] = await tx`INSERT INTO genie_turns(owner,id,request,login_digest)
      VALUES(${owner},${id},${message},${login}) ON CONFLICT DO NOTHING
      RETURNING started + interval '30 minutes' AS until`;
    if (!row) return;
    if (prior?.idle)
      await tx`DELETE FROM genie_turns WHERE owner=${owner} AND login_digest=${login} AND id<>${id}`;
    const history = await tx<(Exchange & { dishes: MenuRows | null; quote: QuotedBasket | null })[]>`WITH completed AS NOT MATERIALIZED (
      SELECT seq, request AS "user", response->>'text' AS genie, state->>'question' AS question,
        state->>'intent' AS intent, response->'card'->'dishes' AS dishes,
        CASE WHEN response->'card' ? 'proposal' THEN response->'card'->'basket' END AS quote
      FROM genie_turns WHERE owner=${owner} AND login_digest=${login} AND response IS NOT NULL
    )
    (SELECT * FROM completed ORDER BY seq DESC LIMIT 60)
    UNION
    (SELECT * FROM completed WHERE intent IN ('food','shopping') ORDER BY seq LIMIT 1)
    ORDER BY seq`;
    return {
      budget: Number(profile.budget),
      previous: readState(prior?.idle ? null : prior?.state),
      quote: history.at(-1)?.quote ?? undefined,
      menu: history.findLast(turn => turn.dishes?.length)?.dishes ?? [],
      history: recall(history, message),
      until: row.until,
      reset: !prior || prior.idle,
    };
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
        language: claim.previous.language,
        people: claim.previous.people,
        tone: claim.previous.tone,
        likes: claim.previous.likes,
        recommendation: claim.previous.recommendation,
        roles: claim.previous.roles,
        question: claim.previous.question,
        selected: claim.previous.selected,
        last: claim.previous.last,
        draft: claim.previous.draft,
        version: claim.previous.version,
      };
      let text: string;
      let card: ChatCard | undefined;
      let streamed = false;
      try {
        const direct = yes.test(message) || no.test(message) ||
          (!!claim.previous.proposal?.portions && addGroup.test(message));
        const checkout = checkoutLanguage(message);
        const basket = basketRequest(message, claim.menu, claim.budget);
        const advice = cartAdvice(message);
        const compound = compoundRequest(message);
        const social = socialAnswer(message);
        const answer = dishAnswer(message, claim.menu, claim.previous.dialogue?.expecting === "explanation", claim.quote);
        const shopping = basket ?? compound;
        const decision = social ? { intent: "casual" as const, language: social.language, resolution: "normal" as const }
          : shopping ? { intent: "shopping" as const, language: shopping.language, resolution: "normal" as const }
          : answer ? { intent: "food" as const, language: answer.language, resolution: "normal" as const }
          : direct || checkout || advice || quantityRequest(message) || relativeQuantity(message) || optionRequest(message)
          ? { intent: "shopping" as const, language: checkout ?? (advice?.hindi ? "Hinglish" as const : claim.previous.language ?? "English"),
              resolution: resolveAnswer(claim.previous, direct ? (yes.test(message) ? "accept" : "decline") : "other") }
          : await routeChat(message, claim.previous, claim.history, signal,
              await conversationContext(owner, claim.history, claim.previous));
        if ("people" in decision && decision.people) state.people = decision.people;
        if ("likes" in decision && decision.likes) state.likes = decision.likes;
        if ("tone" in decision && decision.tone) state.tone = decision.tone;
        const another = "another" in decision && !!decision.another;
        if ("hint" in decision && decision.hint) state.hint = decision.hint;
        state.language = decision.language;
        state.intent = decision.intent;
        if (decision.resolution === "dismiss" || decision.resolution === "specify" || decision.intent !== "shopping") {
          // Keep the same selection and constraints across small talk. Never
          // carry checkout consent or a suggested address into a later turn.
          state.price = claim.previous.price;
          state.version = claim.previous.version;
          state.retry = claim.previous.retry;
          if (state.draft) {
            delete state.draft.suggestedCentre;
            if (state.draft.stage === "preview") state.draft.stage = "cart";
          }
          const hi = state.language === "Hinglish";
          const hindi = state.language === "Hindi";
          if (social) {
            text = social.text;
          } else if (answer) {
            text = answer.text;
          } else if (decision.resolution === "dismiss") {
            text = hindi ? "ठीक है।" : hi ? "Theek hai." : "No problem.";
          } else if (decision.resolution === "specify") {
            text = hindi ? (claim.previous.pending ? "ऑर्डर नहीं दिया गया। पहले नया प्रीव्यू माँगें।" : "कौन सा विकल्प चाहिए?")
              : claim.previous.pending
              ? (hi ? "Order place nahi hua. Naya preview maango, phir “yes” bolo."
                : "No order placed. Request a fresh preview and reply “yes” to confirm.")
              : (claim.previous.dialogue?.expecting === "choice" || (state.selected?.length ?? 0) > 1)
              ? (hi ? "Kaunsa option chahiye?" : "Which option would you like?")
              : (hi ? "Cart mein daalne ke liye “add it” bol sakte ho." : "Say “add it” to put that suggestion in your cart.");
          } else if (decision.intent === "casual") {
            text = await casualReply(owner, message, claim.history, state.language, signal, part => {
              streamed = true;
              send({ part });
            }, state);
          } else if (decision.intent === "food" || decision.intent === "ambiguous") {
            const reply = await converse(owner, message, claim.history, decision.intent, state.language, signal, state);
            state.offeredSearch = reply.offeredSearch;
            state.drink = reply.drink && reply.offeredSearch;
            text = reply.reply;
          } else throw Error("Unexpected dialogue state");
        } else text = await respond(
          owner,
          message,
          shown,
          claim.previous,
          state,
          signal,
          (step) => {
            steps.push(step);
            send({ step });
          },
          claim.history,
          result => { card = result; },
          decision.resolution === "search", another, basket, compound,
        );
        const topic = decision.resolution === "search" && claim.previous.offeredSearch
          ? claim.previous.dialogue?.topic ?? message : message;
        state.dialogue = rememberTurn(state, topic, text, card);
        if (answer?.clarify) state.dialogue.expecting = "explanation";
        else if (answer && claim.previous.dialogue &&
          ["choice","suggestion"].includes(claim.previous.dialogue.expecting))
          state.dialogue = claim.previous.dialogue;
        if (decision.resolution === "specify" && claim.previous.dialogue?.expecting === "choice")
          state.dialogue = { ...claim.previous.dialogue, prompt: text };
      } catch (error) {
        card = undefined;
        if (streamed) send({ discard: true });
        streamed = false;
        delete state.pending;
        delete state.proposal;
        text = error instanceof Refusal ? error.message : interruption(error, state.language) ?? recovery;
      }
      const next = state.pending?.challenge ?? state.pending?.confirmation ?? state.proposal?.token;
      const response = { steps, text, shown: next, card };
      await sql`UPDATE genie_turns SET response=${sql.json(response)},state=${sql.json(JSON.parse(JSON.stringify(state)))}
      WHERE owner=${owner} AND login_digest=${login} AND id=${id}`;
      if (process.env.GENIE_TRACE === "1") {
        const view = await commerce(sql, owner, { action: "view" }).catch(() => undefined);
        console.info(JSON.stringify({
          intent: state.intent ?? "unavailable", tools: steps.filter(step => step.endsWith(" …")).map(step => step.split(" ")[0]),
          cart: view?.items?.map(({id, quantity}) => ({id, quantity})), total: view?.total,
          latencyMs: Math.round(performance.now() - started),
        }));
      }
      if (card) send({ card, part: text });
      else if (!streamed) {
        for (const part of text.match(/.{1,32}(?:\s|$)|\S+\s*|\s+/g) ?? [text]) send({ part });
      }
      send({
        done: true,
        shown: next,
        price: state.price,
        draft: state.draft,
        until: claim.until,
        reset: claim.reset,
      });
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
