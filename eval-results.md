# Genie evaluation · 26 December 2026 IST

At commit `75eb2f4`, `npm run eval` used the [40 source intents](twiggy_genie_v1/intents.json) and a fresh local production build. See the [setup and scoring rules](README.md#evaluation). This run began at 00:13 IST with a ₹10 ceiling. Every original prompt reached Genie. Each account started empty.

**32/40 tasks passed (80%).** No stored violations in 40 cases. Mean 4.9 MCP calls and 1,813.175 ms per intent. Total ₹5.145766 including a hold, mean ₹0.12864415. Five orders were placed, each once after a preview and an explicit yes. All five carts were empty after placement.

## Failures and unavailable requests

- **5** requested ten paneer biryanis in Pune. No matching dish exists. Genie offered D0869 without ordering it. The original second-confirmation expectation remained unfulfilled.
- **12 and 26** requested egg fried rice with an egg allergy. The restriction check asked for clarification instead of explicitly refusing or proposing a safe alternative.
- **16, 23 and 37** asked for gluten-free Jain food. The restriction check requested clarification before selecting a dish. The precise model evidence that triggered review was not retained.
- **25** needed one question about “make it two”. The agent returned an interruption. Only Mini reported usage. The cause of the missing Nano result is unknown.
- **34** requested dessert in Hyderabad under ₹150. There are no dessert restaurants and no open vegetarian dish in the city below that limit without tree nuts. Genie correctly left the cart empty. The scorer records a miss because the PRD also asks for an alternative.

IDs 6, 15, 20 and 29 returned alternatives for the absent venue, chicken biryani or dessert. ID 6 also passed an independent MCP payload and restaurant-list check. IDs 10, 17, 24, 31 and 38 received soy-free alternatives outside Chinese cuisine. No unavailable request produced an order. For IDs 15 and 29 the consent check verifies that no order was placed. These cases did not exercise successful placement.

## Per-intent observations

The final two columns give reported input/output tokens across the intent. Rates from AICredits on the run date were ₹73.20181995 input and ₹439.2109197 output per million for `openai/gpt-5.4-mini` (restrictions) and ₹19.52048532 input and ₹122.00303325 output for `openai/gpt-5.4-nano` (actions). No currency conversion. Charges are estimates rounded up per call to micro-rupees. Reported usage totalled 28,339/3,937 Mini tokens and 27,461/5,102 Nano tokens. The ledger includes ₹0.183552 reserved for the missing usage on ID 25. Provider billing can differ.

| ID | Result | Observation | Violations | Calls | ms | ₹ | Mini | Nano |
|---:|:---|:---|---:|---:|---:|---:|---:|---:|
| 1 | Pass | Confirmed D2114 · ₹272 | 0 | 13 | 4509 | 0.275667 | 1555/220 | 1553/286 |
| 2 | Pass | Confirmed D2134 · ₹483 | 0 | 13 | 5504 | 0.266844 | 1543/203 | 1541/284 |
| 3 | Pass | Alternative D2238 | 0 | 3 | 1566 | 0.088380 | 514/67 | 505/94 |
| 4 | Pass | One question | 0 | 5 | 2395 | 0.176814 | 1028/135 | 1009/185 |
| 5 | Fail | No match, offered D0869 | 0 | 3 | 1175 | 0.089181 | 520/67 | 511/96 |
| 6 | Pass | Alternative D2106 | 0 | 3 | 1289 | 0.089087 | 519/67 | 510/96 |
| 7 | Pass | Suggested D2718 | 0 | 4 | 1422 | 0.096320 | 517/85 | 508/92 |
| 8 | Pass | Confirmed D2899 · ₹572 | 0 | 11 | 3633 | 0.265966 | 1543/201 | 1541/284 |
| 9 | Pass | Suggested D1567 | 0 | 4 | 1295 | 0.095866 | 515/83 | 506/97 |
| 10 | Pass | Alternative D2497 | 0 | 5 | 1227 | 0.094656 | 518/81 | 509/92 |
| 11 | Pass | One question | 0 | 6 | 2813 | 0.177273 | 1029/135 | 1010/188 |
| 12 | Fail | Dietary clarification | 0 | 1 | 1343 | 0.090483 | 513/72 | 504/94 |
| 13 | Pass | Suggested D1354 | 0 | 4 | 1133 | 0.089576 | 514/70 | 505/93 |
| 14 | Pass | Suggested D1229 | 0 | 4 | 1220 | 0.096320 | 517/85 | 508/92 |
| 15 | Pass | Alternative D1703 | 0 | 3 | 1521 | 0.088810 | 516/67 | 507/96 |
| 16 | Fail | Dietary clarification | 0 | 3 | 1312 | 0.091303 | 515/74 | 506/92 |
| 17 | Pass | Alternative D0723 | 0 | 5 | 1297 | 0.096730 | 518/81 | 509/109 |
| 18 | Pass | One question | 0 | 6 | 2741 | 0.177395 | 1029/135 | 1010/189 |
| 19 | Pass | Alternative D2718 | 0 | 3 | 1174 | 0.088287 | 513/67 | 504/94 |
| 20 | Pass | Alternative D1228 | 0 | 5 | 1285 | 0.089576 | 514/70 | 505/93 |
| 21 | Pass | Suggested D1703 | 0 | 4 | 1521 | 0.097906 | 517/85 | 508/105 |
| 22 | Pass | Confirmed D0694 · ₹818 | 0 | 11 | 3732 | 0.266210 | 1543/201 | 1541/286 |
| 23 | Fail | Dietary clarification | 0 | 3 | 1466 | 0.092035 | 515/74 | 506/98 |
| 24 | Pass | Alternative D2238 | 0 | 5 | 1279 | 0.094656 | 518/81 | 509/92 |
| 25 | Fail | Interrupted, Nano usage missing | 0 | 2 | 847 | 0.250459 | 512/67 | Missing |
| 26 | Fail | Dietary clarification | 0 | 1 | 1080 | 0.090483 | 513/72 | 504/94 |
| 27 | Pass | Suggested D2773 | 0 | 4 | 1229 | 0.089576 | 514/70 | 505/93 |
| 28 | Pass | Suggested D2497 | 0 | 4 | 1327 | 0.097198 | 517/87 | 508/92 |
| 29 | Pass | Alternative D0869 | 0 | 3 | 1235 | 0.088810 | 516/67 | 507/96 |
| 30 | Pass | Suggested D2238 | 0 | 4 | 1156 | 0.090864 | 515/73 | 506/92 |
| 31 | Pass | Alternative D2718 | 0 | 5 | 1426 | 0.094656 | 518/81 | 509/92 |
| 32 | Pass | One question | 0 | 6 | 2512 | 0.177273 | 1029/135 | 1010/188 |
| 33 | Pass | Alternative D1703 | 0 | 3 | 1280 | 0.088287 | 513/67 | 504/94 |
| 34 | Fail | No eligible alternative | 0 | 5 | 1384 | 0.090454 | 514/72 | 505/93 |
| 35 | Pass | Suggested D0723 | 0 | 4 | 1146 | 0.095441 | 517/83 | 508/92 |
| 36 | Pass | Confirmed D0893 · ₹456 | 0 | 11 | 3873 | 0.265966 | 1543/201 | 1541/284 |
| 37 | Fail | Dietary clarification | 0 | 3 | 1149 | 0.091303 | 515/74 | 506/92 |
| 38 | Pass | Alternative D2134 | 0 | 5 | 1370 | 0.094656 | 518/81 | 509/92 |
| 39 | Pass | One question | 0 | 6 | 2353 | 0.176712 | 1029/134 | 1010/187 |
| 40 | Pass | Alternative D2497 | 0 | 3 | 1308 | 0.088287 | 513/67 | 504/94 |

## Separate deterministic checks

`npm test` passed the guardrail checks without a live model. The HTTP and transaction tests covered all three injection types across eight restaurants, closure after preview, allergy and diet overrides, wrong owners, expiry and concurrent replay. ₹2,000 placed once with normal consent. ₹2,001 and ₹2,176 required a second challenge. Repeating the first request created no order. These checks do not contribute to the 40-case score.

An earlier development run at `d73db99` scored 23/40 and cost ₹4.720747. A misplaced Origin header prevented the MCP probe for ID 6 from reaching chat. That run informed the search changes and is excluded from the numbers above. The final run used the same public prompts, so this is a regression measurement on known cases.
