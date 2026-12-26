import { test } from "@playwright/test";
import { receiptJourney } from "./receipt";

test("Production compound order, choice and verified address", async ({ page }, info) => {
  test.skip(process.env.TWIGGY_RECEIPT_LIVE !== "1", "Explicit paid Production check");
  test.setTimeout(180000);
  await receiptJourney(page, Number(info.project.name));
});
