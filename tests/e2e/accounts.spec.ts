import { expect, test, type Page } from "@playwright/test";

async function chooseMoneyOption(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function chooseFirstMoneyOption(page: Page, label: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option").first().click();
}

async function openBalanceUpdate(page: Page, accountName: string) {
  await page.getByLabel(`More actions for ${accountName}`).click();
  await page
    .getByRole("dialog", { name: `${accountName} account` })
    .getByRole("button", { name: "Correct balance" })
    .click();
}

test("adds manual assets and liabilities and derives the home totals", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await expect(page.getByLabel("Account nickname")).toBeHidden();
  await page.getByLabel("Bank name").fill("Example Bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Bank name")).toBeHidden();
  await page.getByText("Add a nickname (optional)").click();
  await page.getByLabel("Account nickname").fill("Everyday chequing");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("1420.25");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Account saved locally.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /accounts for Example Bank/ }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Everyday chequing", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("$1,420.25").first()).toBeVisible();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("420.25");
  await page.getByLabel("Required payment amount").fill("35.00");
  await page.getByLabel("How often?").selectOption("biweekly");
  await page.getByLabel("Next payment date (optional)").fill("2099-10-18");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("−$420.25")).toHaveCount(0);
  await expect(page.getByText("$420.25").first()).toBeVisible();
  await expect(
    page.getByText("$35.00 every 2 weeks · next Oct 18, 2099"),
  ).toBeVisible();

  await page.goto("/");
  await expect(page.getByText("Your money today")).toBeVisible();
  await expect(page.getByText("$1,420.25").first()).toBeVisible();
  await expect(page.getByText("$420.25").first()).toBeVisible();
  await expect(page.getByText("$1,000.00")).toBeVisible();
});

test("keeps investments out of spendable cash", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page
    .getByLabel("What are you adding?")
    .selectOption("investment-platform");
  await page.getByLabel("Investment platform name").fill("Investment platform");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Account type", { exact: true }).selectOption("tfsa");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("5000");
  await page.getByLabel("Available to spend?").selectOption("non-cash");
  await page.getByRole("button", { name: "Save account" }).click();
  await page.getByText("More totals").click();
  await expect(page.getByText("$5,000.00").first()).toBeVisible();
  await expect(page.getByText("$0.00").first()).toBeVisible();
});

test("records a transfer to an owned account that is not tracked", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Personal bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("101");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  const activity = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Another account I own (not tracked)");
  await activity.getByLabel("Amount").fill("35");
  await activity.getByText("Add a note").click();
  await activity.getByLabel("Note").fill("Business bank");
  await activity.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.getByText("$35.00 moved from Chequing to another account you own."),
  ).toBeVisible();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$66.00");
  const transactions = page.getByRole("region", {
    name: "Recent transactions",
  });
  await expect(transactions.getByText(/^Transfer/)).toBeVisible();
  await expect(transactions.getByText("Business bank")).toBeVisible();

  await transactions
    .getByRole("button", {
      name: "More actions for Transfer to untracked account transaction",
    })
    .click();
  await transactions.getByRole("menuitem", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit transaction" });
  await expect(
    editDialog.getByRole("combobox", { name: "Account or card" }),
  ).toBeVisible();
  await expect(editDialog.getByLabel("What happened?")).toHaveCount(0);
  await expect(editDialog.getByLabel("Category")).toHaveCount(0);
});

test("distinguishes duplicate account names by provider", async ({ page }) => {
  await page.goto("/accounts");
  for (const [bank, balance] of [
    ["BMO", "76"],
    ["PC Finance", "428.20"],
  ] as const) {
    await page.getByRole("button", { name: "+ Add provider" }).click();
    await page.getByLabel("Bank name").fill(bank);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Current value").fill(balance);
    await page.getByRole("button", { name: "Save account" }).click();
  }

  await page.getByRole("button", { name: "Record expense" }).click();
  const account = page
    .getByRole("dialog", { name: "Record expense" })
    .getByRole("combobox", { name: "Account or card" });
  await account.click();
  await expect(
    page.getByRole("option", { name: "BMO · Chequing · $76.00" }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "PC Finance · Chequing · $428.20" }),
  ).toBeVisible();
});

test("requires explicit accounts, keeps account effects accurate, and orders same-day activity newest first", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("BMO");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("0");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Add income" }).click();
  let dialog = page.getByRole("dialog", { name: "Add income" });
  await expect(dialog.getByRole("combobox", { name: "Add to" })).toContainText(
    "Select an account",
  );
  await dialog.getByLabel("Amount").fill("5");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Select an account.");
  await chooseMoneyOption(page, "Add to", "Chequing · $100.00");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("$5.00 added to Chequing.")).toBeVisible();

  await page.getByRole("button", { name: "Record expense" }).click();
  dialog = page.getByRole("dialog", { name: "Record expense" });
  await expect(
    dialog.getByRole("combobox", { name: "Account or card" }),
  ).toContainText("Select an account");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await dialog.getByLabel("Amount").fill("1");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Select an account.");
  await chooseMoneyOption(
    page,
    "Account or card",
    "Credit card · no balance owed",
  );
  await chooseMoneyOption(page, "Expense type", "Send money to someone");
  await expect(
    dialog.getByRole("combobox", { name: "Account or card" }),
  ).toContainText("Select an account");
  await dialog.getByRole("button", { name: "Close" }).click();

  for (const [amount, owed] of [
    ["8.44", "$0.00"],
    ["16.10", "$8.44"],
  ] as const) {
    await page.getByRole("button", { name: "Record expense" }).click();
    dialog = page.getByRole("dialog", { name: "Record expense" });
    await chooseMoneyOption(
      page,
      "Account or card",
      owed === "$0.00"
        ? "Credit card · no balance owed"
        : `Credit card · owed ${owed}`,
    );
    await chooseMoneyOption(page, "Expense type", "Purchase");
    await chooseMoneyOption(
      page,
      "What was it for?",
      "Restaurants / eating out",
    );
    await dialog.getByLabel("Amount").fill(amount);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText(
        `${amount === "8.44" ? "$8.44" : "$16.10"} spending recorded from Credit card.`,
      ),
    ).toBeVisible();
  }

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$105.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $24.54");
  const history = page.getByRole("region", { name: "Recent transactions" });
  await expect(
    history.locator(".transaction-history-amount").nth(0),
  ).toHaveText("$16.10");
  await expect(
    history.locator(".transaction-history-amount").nth(1),
  ).toHaveText("$8.44");

  await page.getByRole("button", { name: "Move money" }).click();
  dialog = page.getByRole("dialog", { name: "Move money" });
  await expect(dialog.getByRole("combobox", { name: "From" })).toContainText(
    "Select source account",
  );
  await expect(dialog.getByRole("combobox", { name: "To" })).toContainText(
    "Select destination account",
  );
  await dialog.getByLabel("Amount").fill("10");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Select a source account.",
  );
  await chooseMoneyOption(page, "From", "Chequing · $105.00");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Select a destination account.",
  );
  await dialog.getByRole("combobox", { name: "To" }).click();
  await expect(
    page.getByRole("option", { name: "Chequing · $105.00", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("option", {
      name: "Credit card · owed $24.54",
      exact: true,
    })
    .click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$95.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $14.54");
  const payment = history
    .getByRole("listitem")
    .filter({ hasText: "Card payment" });
  await expect(payment).toContainText("$10.00");
  await expect(payment).toContainText("BMO · Chequing → BMO · Credit card");

  await page.reload();
  const refreshedHistory = page.getByRole("region", {
    name: "Recent transactions",
  });
  await expect(
    refreshedHistory.getByRole("listitem").filter({ hasText: "Card payment" }),
  ).toContainText("$10.00");
  await chooseMoneyOption(page, "Filter by account", "BMO · Credit card");
  await expect(refreshedHistory.getByRole("listitem")).toHaveCount(3);
});

test("keeps money dialogs consistent and shows only relevant activity fields", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Dialog bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("250");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("savings");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("75");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Add income" }).click();
  const addMoney = page.getByRole("dialog", { name: "Add income" });
  const addMoneyBox = await addMoney.boundingBox();
  await expect(
    addMoney.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
  await addMoney.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  const activity = page.getByRole("dialog", { name: "Record expense" });
  const activityBox = await activity.boundingBox();
  if (!addMoneyBox || !activityBox)
    throw new Error("Money dialog bounds are unavailable");
  expect(Math.abs(addMoneyBox.width - activityBox.width)).toBeLessThan(1);
  await expect(
    activity.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();

  const typeSelector = activity.getByRole("combobox", {
    name: "Expense type",
  });
  await expect(typeSelector).toContainText("Select expense type");
  await expect(
    activity.getByRole("combobox", { name: "What was it for?" }),
  ).toHaveCount(0);
  await typeSelector.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(4);
  const menuBox = await page.getByRole("listbox").boundingBox();
  const typeBox = await typeSelector.boundingBox();
  if (!menuBox) throw new Error("Activity selector bounds are unavailable");
  if (!typeBox) throw new Error("Activity trigger bounds are unavailable");
  expect(menuBox.width).toBeLessThanOrEqual(activityBox.width);
  expect(Math.abs(menuBox.width - typeBox.width)).toBeLessThan(1);
  expect(menuBox.y).toBeGreaterThanOrEqual(typeBox.y + typeBox.height - 1);
  await page.keyboard.press("Escape");
  for (let opening = 0; opening < 3; opening += 1) {
    await typeSelector.click();
    const repeatedBox = await page.getByRole("listbox").boundingBox();
    if (!repeatedBox)
      throw new Error("Repeated selector bounds are unavailable");
    expect(Math.abs(repeatedBox.x - menuBox.x)).toBeLessThan(1);
    expect(Math.abs(repeatedBox.y - menuBox.y)).toBeLessThan(1);
    await page.keyboard.press("Escape");
  }
  await chooseMoneyOption(page, "Account or card", "Chequing · $250.00");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await activity.getByLabel("Amount").fill("47.25");
  await chooseMoneyOption(page, "Account or card", "Savings · $75.00");
  await expect(activity.getByLabel("Amount")).toHaveValue("47.25");
  await chooseMoneyOption(page, "Expense type", "Pay a bill");
  await chooseMoneyOption(page, "Bill type", "Record a one-time bill");
  await activity.getByLabel("Bill name").fill("Temporary bill");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await expect(activity.getByLabel("Bill name")).toHaveCount(0);
  await expect(activity.getByLabel("Amount")).toHaveValue("47.25");
  await expect(
    activity.getByRole("combobox", { name: "What was it for?" }),
  ).toContainText("Groceries");
  await expect(
    activity.getByRole("combobox", { name: "Saved bill" }),
  ).toHaveCount(0);
  await chooseMoneyOption(page, "Expense type", "Pay a bill");
  await chooseMoneyOption(page, "Bill type", "Record a one-time bill");
  await expect(activity.getByLabel("Bill name")).toHaveValue("Temporary bill");
  await expect(activity.getByLabel("Amount")).toHaveValue("47.25");
  await typeSelector.click();
  await page.getByRole("option", { name: "Refund", exact: true }).click();
  await expect(activity.getByLabel("Amount")).toHaveValue("47.25");
  await expect(
    activity.getByRole("combobox", { name: "What was refunded?" }),
  ).toBeVisible();
  const originalViewport = page.viewportSize();
  if (!originalViewport) throw new Error("Viewport size is unavailable");
  await page.setViewportSize({ width: originalViewport.width, height: 480 });
  const categorySelector = activity.getByRole("combobox", {
    name: "What was refunded?",
  });
  await categorySelector.click();
  await expect(
    page.getByRole("option", { name: "Education", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("option", { name: "Savings & goals", exact: true }),
  ).toHaveCount(0);
  const upwardMenu = await page.getByRole("listbox").boundingBox();
  const categoryBox = await categorySelector.boundingBox();
  if (!upwardMenu || !categoryBox)
    throw new Error("Upward selector bounds are unavailable");
  expect(upwardMenu.y + upwardMenu.height).toBeLessThanOrEqual(
    categoryBox.y + 1,
  );
  await page.keyboard.press("Escape");
  await page.setViewportSize(originalViewport);

  await expect(activity.getByLabel("Note (optional)")).toBeHidden();
  await activity.getByText("Add a note").click();
  await expect(activity.getByLabel("Note (optional)")).toBeVisible();
  await activity.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  const moveDialog = page.getByRole("dialog", { name: "Move money" });
  const moveBox = await moveDialog.boundingBox();
  if (!moveBox) throw new Error("Move dialog bounds are unavailable");
  expect(Math.abs(addMoneyBox.width - moveBox.width)).toBeLessThan(1);
  await expect(
    moveDialog.getByRole("combobox", { name: "From" }),
  ).toBeVisible();
  await expect(moveDialog.getByRole("combobox", { name: "To" })).toBeVisible();
  await expect(
    moveDialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
  await expect(
    moveDialog.getByRole("combobox", { name: "Expense type" }),
  ).toHaveCount(0);
  await moveDialog.getByRole("button", { name: "Close" }).click();

  await openBalanceUpdate(page, "Chequing");
  const balanceDialog = page.getByRole("dialog", { name: "Correct balance" });
  const balanceBox = await balanceDialog.boundingBox();
  if (!balanceBox) throw new Error("Balance dialog bounds are unavailable");
  expect(Math.abs(addMoneyBox.width - balanceBox.width)).toBeLessThan(1);
  await expect(
    balanceDialog.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
});

test("records education purchases and refunds as consumption", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Education bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("500");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  let dialog = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(page, "Account or card", "Chequing · $500.00");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Education");
  await dialog.getByLabel("Amount").fill("100");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  dialog = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(page, "Account or card", "Chequing · $400.00");
  await chooseMoneyOption(page, "Expense type", "Refund");
  await chooseMoneyOption(page, "What was refunded?", "Education");
  await dialog.getByLabel("Amount").fill("25");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$425.00");
  const history = page.getByRole("region", { name: "Recent transactions" });
  await expect(history.getByText("Education", { exact: true })).toBeVisible();
  await expect(history.getByText("Refund · Education")).toBeVisible();

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Your money limits 🔋" }),
  ).toContainText("$75.00");
});

test("records drinks separately from restaurants", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Drinks bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(page, "Account or card", "Chequing · $100.00");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Drinks & coffee");
  await dialog.getByLabel("Amount").fill("6");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  const history = page.getByRole("region", { name: "Recent transactions" });
  await expect(
    history.getByText("Drinks & coffee", { exact: true }),
  ).toBeVisible();
  await expect(history.getByText("$6.00")).toBeVisible();
});

test("records a one-time tuition bill without creating a commitment", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Tuition bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("300");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Record expense" });
  await expect(
    dialog.getByRole("combobox", { name: "Expense type" }),
  ).toContainText("Select expense type");
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Pay a bill");
  await chooseMoneyOption(page, "Bill type", "Record a one-time bill");
  await dialog.getByLabel("Bill name").fill("Tuition lab fee");
  await chooseMoneyOption(page, "Bill category", "Education");
  await dialog.getByLabel("Amount").fill("125");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$175.00");
  const history = page.getByRole("region", { name: "Recent transactions" });
  const payment = history
    .getByRole("listitem")
    .filter({ hasText: "Tuition lab fee" });
  await expect(payment).toContainText("Bill payment");
  await expect(payment).toContainText("$125.00");
  await expect(
    page
      .getByRole("region", { name: "Bills & commitments" })
      .getByText("Tuition lab fee"),
  ).toHaveCount(0);

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Your money limits 🔋" }),
  ).toContainText("$125.00");
});

test("updates an investment for dividends, losses, and missed changes", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page
    .getByLabel("What are you adding?")
    .selectOption("investment-platform");
  await page.getByLabel("Investment platform name").fill("Wealthsimple");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("1000");
  await page.getByLabel("Available to spend?").selectOption("non-cash");
  await page.getByRole("button", { name: "Save account" }).click();

  await openBalanceUpdate(page, "TFSA");
  await chooseMoneyOption(page, "What changed?", "Interest or dividend");
  await page.getByLabel("Amount").fill("25.50");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("TFSA updated to $1,025.50 · Interest or dividend."),
  ).toBeVisible();

  await openBalanceUpdate(page, "TFSA");
  await chooseMoneyOption(page, "What changed?", "Investment or crypto loss");
  await page.getByLabel("Amount").fill("100");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("TFSA updated to $925.50 · Investment or crypto loss."),
  ).toBeVisible();

  await openBalanceUpdate(page, "TFSA");
  await page.getByLabel("New current balance").fill("1500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("TFSA updated to $1,500.00 · Set current balance."),
  ).toBeVisible();
});

test("adds cash without asking for a place or account name", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("What are you adding?").selectOption("cash");

  await expect(page.getByLabel("Provider or place name")).toHaveCount(0);
  await expect(
    page.getByText("No name needed. Cash will appear as its own place."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Current value")).toBeVisible();
  await expect(page.getByLabel("Account type", { exact: true })).toHaveCount(0);

  await page.getByLabel("Current value").fill("60.50");
  await page.getByRole("button", { name: "Save account" }).click();

  await expect(page.getByText("Account saved locally.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cash" })).toBeVisible();
  await expect(page.getByText("$60.50").first()).toBeVisible();
});

test("adds a flexible debt without inventing a monthly payment", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("What are you adding?").selectOption("other");
  await page.getByLabel("Provider or place name").fill("Student loans");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("student-loan");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("3000");
  await page.getByLabel("Payment schedule").selectOption("flexible");

  await expect(page.getByLabel("Required payment amount")).toHaveCount(0);
  await expect(
    page.getByText("You choose when and how much to pay."),
  ).toBeVisible();

  await page
    .locator("summary")
    .filter({ hasText: "Add a payoff goal" })
    .click();
  await page.getByLabel("Target payoff date").fill("2099-10-31");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Target Oct 31, 2099")).toBeVisible();
  await expect(page.getByText("Monthly payment missing")).toHaveCount(0);

  await page.goto("/plan");
  await expect(
    page.getByText("How much would you like to put toward flexible debt?"),
  ).toHaveCount(0);
  await expect(page.getByText("Step 1 of 15")).toBeVisible();
});

test("allows a past flexible-debt payoff goal to be saved as history", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("What are you adding?").selectOption("other");
  await page.getByLabel("Provider or place name").fill("Past Goal Loans");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("student-loan");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("130");
  await page.getByLabel("Payment schedule").selectOption("flexible");
  await page
    .locator("summary")
    .filter({ hasText: "Add a payoff goal" })
    .click();
  await page.getByLabel("Target payoff date").fill("2020-11-06");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Account saved locally.")).toBeVisible();
  await expect(page.getByText("Past payoff goal Nov 6, 2020")).toBeVisible();
});

test("saves a paid-off credit card without inventing debt or a payment", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Example Bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("0");

  await expect(page.getByLabel("Required payment amount")).toHaveCount(0);
  await expect(page.getByText("Nothing is due while")).toBeVisible();
  await expect(page.getByText("Your credit limit is not money")).toBeVisible();

  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Account saved locally.")).toBeVisible();
  await expect(page.getByText("No balance owed")).toBeVisible();

  await page.getByRole("button", { name: "Record expense" }).click();
  const spendingDialog = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(
    page,
    "Account or card",
    "Credit card · no balance owed",
  );
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Subscriptions");
  await spendingDialog.getByLabel("Amount").fill("10");
  await spendingDialog
    .getByRole("button", { name: "Save", exact: true })
    .click();

  await expect(
    page.getByText("$10.00 spending recorded from Credit card."),
  ).toBeVisible();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $10.00");
  await expect(page.getByText("No payment due recorded")).toBeVisible();

  await page.getByLabel("More actions for Credit card").click();
  await page.getByRole("button", { name: "Update debt details" }).click();
  const debtDialog = page.getByRole("dialog", { name: "Update debt details" });
  await expect(debtDialog.getByLabel("Payment status")).toHaveValue("flexible");
  await expect(
    debtDialog.getByText("No statement payment is recorded yet"),
  ).toBeVisible();
  await expect(debtDialog.getByLabel("Required payment amount")).toHaveCount(0);
  await debtDialog.getByLabel("Payment status").selectOption("required");
  await debtDialog.getByLabel("Required payment amount").fill("1000");
  await debtDialog.getByRole("button", { name: "Save account" }).click();
  await expect(
    page.getByText(
      "Debt updated to $10.00. The required payment was adjusted to the remaining balance.",
    ),
  ).toBeVisible();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("$10.00 every month");

  await page.goto("/plan");
  await expect(
    page.getByRole("heading", { name: "Finish your debt setup" }),
  ).toHaveCount(0);
});

test("corrects a debt balance without inventing spending and keeps the correction", async ({
  page,
}, testInfo) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Card bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("0");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("27.67");
  await page.getByLabel("Required payment amount").fill("20");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Add income" }).click();
  const addMoneyDialog = page.getByRole("dialog", { name: "Add income" });
  const addMoneyBox = await addMoneyDialog.boundingBox();
  await addMoneyDialog.getByRole("button", { name: "Close" }).click();

  await page.getByLabel("More actions for Credit card").click();
  await page.getByRole("button", { name: "Update debt details" }).click();
  const debtDialog = page.getByRole("dialog", { name: "Update debt details" });
  await expect(debtDialog).toBeVisible();
  const debtDialogBox = await debtDialog.boundingBox();
  if (!addMoneyBox || !debtDialogBox)
    throw new Error("Debt dialog comparison bounds are unavailable");
  expect(Math.abs(addMoneyBox.width - debtDialogBox.width)).toBeLessThan(1);

  if (testInfo.project.name === "mobile-chromium") {
    const box = await debtDialog.boundingBox();
    const viewport = page.viewportSize();
    if (!box || !viewport)
      throw new Error("Debt dialog bounds are unavailable");
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.y).toBeGreaterThanOrEqual(15);
    expect(viewport.width - box.x - box.width).toBeGreaterThanOrEqual(15);
    expect(viewport.height - box.y - box.height).toBeGreaterThanOrEqual(15);
  }

  await debtDialog.getByLabel("Current amount owed").fill("13.23");
  await debtDialog.getByRole("button", { name: "Save account" }).click();

  await expect(page.getByText("Debt updated to $13.23.")).toBeVisible();
  const creditCard = page
    .locator(".account-list > li")
    .filter({ hasText: "Credit card" });
  await expect(creditCard).toContainText("Owed $13.23");
  await expect(creditCard).toContainText("$13.23 every month");
  const correctionHistory = page.getByRole("region", {
    name: "Recent transactions",
  });
  await expect(correctionHistory).toContainText("Balance correction");
  await expect(correctionHistory).toContainText("Card bank · Credit card");
  await expect(correctionHistory).toContainText("$27.67 → $13.23");
  await expect(correctionHistory).toContainText("−$14.44");
  await expect(correctionHistory).toContainText("Not income or spending");

  await page.getByText("More totals").click();
  await expect(page.getByText("−$13.23")).toBeVisible();

  await page.goto("/");
  await expect(page.getByText("$13.23").first()).toBeVisible();
  await expect(page.getByText("−$13.23")).toBeVisible();
  await expect(
    page.getByText(
      "No recorded activity yet. Add something when you’re ready.",
    ),
  ).toBeVisible();

  await page.goto("/accounts");
  await page.reload();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $13.23");

  await page.getByRole("button", { name: "Record expense" }).click();
  const activity = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(page, "Account or card", "Credit card · owed $13.23");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Groceries");
  await activity.getByLabel("Amount").fill("2");
  await activity.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $15.23");
  await expect(
    page
      .getByRole("region", { name: "Recent transactions" })
      .getByRole("listitem"),
  ).toHaveCount(2);

  await page.reload();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $15.23");
});

test("offers a clear university or college debt path", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page
    .getByLabel("What are you adding?")
    .selectOption("education-provider");
  await page
    .getByLabel("Name of university or college")
    .fill("Example University");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("button", { name: "Money I owe" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Account type", { exact: true })).toHaveValue(
    "student-loan",
  );
  await expect(page.getByText("borrowed education funds")).toBeVisible();

  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("tuition-balance");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("1250");
  await page.getByLabel("Payment schedule").selectOption("flexible");
  await page.getByRole("button", { name: "Save account" }).click();

  await expect(page.getByText("Account saved locally.")).toBeVisible();
  await expect(
    page.getByText("Tuition owed to a school").first(),
  ).toBeVisible();
});

test("adds and completely removes a crypto provider", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("What are you adding?").selectOption("crypto-platform");
  await expect(
    page.getByText("Add the exchange or wallet first"),
  ).toBeVisible();
  await page.getByLabel("Crypto exchange or wallet name").fill("MEXC");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("button", { name: "Money I have" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Account type", { exact: true })).toHaveValue(
    "crypto",
  );
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("144.47");
  await page.getByRole("button", { name: "Save account" }).click();

  await expect(page.getByRole("heading", { name: "MEXC" })).toBeVisible();
  await expect(page.getByText("Crypto exchange or wallet")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Account totals" }),
  ).toContainText("$0.00");
  await page.getByText("More totals").click();
  await expect(
    page.getByRole("region", { name: "More account totals" }),
  ).toContainText("$144.47");
  const cryptoMenu = page.getByLabel("More actions for Crypto");
  await cryptoMenu.click();
  await expect(
    page.getByRole("dialog", { name: "Crypto account" }),
  ).toBeVisible();
  await page.locator(".action-sheet-backdrop").click({
    position: { x: 5, y: 5 },
  });
  await expect(
    page.getByRole("dialog", { name: "Crypto account" }),
  ).toHaveCount(0);
  await cryptoMenu.click();
  await page.getByRole("button", { name: "Remove account" }).click();
  await expect(page.getByText("No accounts here yet.")).toBeVisible();
  await page.getByLabel("More provider actions for MEXC").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "MEXC" })).toHaveCount(0);
  await page.getByLabel("More provider actions for MEXC").click();
  await page.getByRole("button", { name: "Remove provider" }).click();

  await expect(page.getByRole("heading", { name: "MEXC" })).toHaveCount(0);
  await expect(page.getByText("MEXC removed.")).toBeVisible();
});

test("records received income once and optionally schedules future paydays", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Income bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Add income" }).click();
  const dialog = page.getByRole("dialog", { name: "Add income" });
  await chooseFirstMoneyOption(page, "Add to");
  await expect(dialog).toContainText(
    "amount that actually reached your account",
  );
  await dialog.getByLabel("Amount").fill("500");
  await dialog.getByText("Future paydays").click();
  await dialog.getByLabel("Save a recurring payday schedule").check();
  await chooseMoneyOption(page, "How often?", "Every month");
  const nextPayday = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return `${date.getFullYear().toString()}-${(date.getMonth() + 1).toString().padStart(2, "0")}-${date.getDate().toString().padStart(2, "0")}`;
  });
  await dialog.getByLabel("Next expected payday").fill(nextPayday);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText("$500.00 added to Chequing.")).toBeVisible();
  await expect(page.getByText("$600.00").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("$600.00").first()).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Financial outlook" }),
  ).toContainText("$500.00");
  await page.goto("/accounts");
  await page.getByText("Expected income").click();
  await page.getByRole("button", { name: "Remove schedule" }).click();
  await expect(
    page.getByText("Paycheque future schedule removed."),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText("Expected income")).toHaveCount(0);
  await expect(page.getByText("$600.00").first()).toBeVisible();
});

test("records money in and money out against an existing account", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Daily bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Add income" }).click();
  const incomeDialog = page.getByRole("dialog", { name: "Add income" });
  await chooseFirstMoneyOption(page, "Add to");
  await chooseMoneyOption(page, "Income type", "Gift");
  await incomeDialog.getByLabel("Amount").fill("50.25");
  await incomeDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("$50.25 added to Chequing.")).toBeVisible();
  await expect(page.getByText("$150.25").first()).toBeVisible();

  await page.getByRole("button", { name: "Record expense" }).click();
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Groceries");
  await page.getByLabel("Amount").fill("20.25");
  await page.getByText("Add a note").click();
  await page.getByLabel("Note (optional)").fill("Weekly supermarket trip");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("$20.25 spending recorded from Chequing."),
  ).toBeVisible();
  await expect(page.getByText("$130.00").first()).toBeVisible();
  await expect(page.getByText("Weekly supermarket trip")).toBeVisible();

  for (const amount of ["2", "3"]) {
    await page.getByRole("button", { name: "Record expense" }).click();
    await chooseFirstMoneyOption(page, "Account or card");
    await chooseMoneyOption(page, "Expense type", "Purchase");
    await chooseMoneyOption(page, "What was it for?", "Subscriptions");
    await page.getByLabel("Amount").fill(amount);
    await page.getByRole("button", { name: "Save", exact: true }).click();
  }
  const history = page.getByRole("region", { name: "Recent transactions" });
  await expect(history.getByRole("listitem")).toHaveCount(4);
  await expect(history.getByText("Weekly supermarket trip")).toBeVisible();

  await page.goto("/");
  const spendingChart = page.getByRole("region", {
    name: "Your money limits 🔋",
  });
  await expect(spendingChart).toContainText("$25.25");
  await expect(spendingChart).toContainText("Groceries");
  await expect(spendingChart).toContainText("Subscriptions");
  const nextSteps = page.getByRole("region", { name: "Money Buddy" });
  await expect(nextSteps).toBeVisible();
  await expect(nextSteps).toContainText("$20.25");
  await expect(nextSteps).toContainText("recorded");
  const outlook = page.getByRole("region", { name: "Financial outlook" });
  await expect(outlook).toBeVisible();
  await expect(outlook).toContainText("Everyday spending isn’t estimated yet.");
  await expect(outlook).toContainText("Available now");
  await outlook.getByText("Forecast details").click();
  await expect(
    outlook.getByRole("button", { name: "30 days" }),
  ).toHaveAttribute("aria-pressed", "true");
  await outlook.getByRole("button", { name: "90 days" }).click();
  await expect(
    outlook.getByRole("button", { name: "90 days" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("records credit-card purchases once and applies payments to both balances", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Card bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("1000");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("420");
  await page.getByLabel("Required payment amount").fill("35");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  let spendingDialog = page.getByRole("dialog", { name: "Record expense" });
  await chooseMoneyOption(
    page,
    "Account or card",
    "Credit card · owed $420.00",
  );
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Groceries");
  await spendingDialog.getByLabel("Amount").fill("50");
  await spendingDialog
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("$470.00");

  await page.getByRole("button", { name: "Move money" }).click();
  spendingDialog = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Credit card · owed $470.00");
  await spendingDialog.getByLabel("Amount").fill("500");
  await expect(spendingDialog.getByRole("status")).toContainText(
    "This payment will leave $30.00 as available credit.",
  );
  await spendingDialog
    .getByRole("button", { name: "Save", exact: true })
    .click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$500.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Credit $30.00");
  await page.reload();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$500.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Credit $30.00");
  await page.getByRole("button", { name: "Move money" }).click();
  spendingDialog = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Credit card · credit $30.00");
  await spendingDialog.getByLabel("Amount").fill("10");
  await expect(spendingDialog.getByRole("status")).toContainText(
    "This payment will leave $40.00 as available credit.",
  );
  await spendingDialog
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$490.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Credit $40.00");
  await page.reload();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Credit $40.00");
  const transactions = page.getByRole("region", {
    name: "Recent transactions",
  });
  await expect(transactions.getByText("Groceries")).toBeVisible();
  await expect(
    transactions.getByText("Card payment", { exact: true }),
  ).toHaveCount(2);
});

test("moves money between tracked accounts and into savings without changing spending", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Transfer bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("500");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("savings");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  const move = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Savings · $100.00");
  await move.getByLabel("Amount").fill("75");
  await move.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$425.00");
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByText("Savings", { exact: true }) }),
  ).toContainText("$175.00");
  await expect(
    page.getByRole("region", { name: "Recent transactions" }),
  ).toContainText("Transfer");
  await page.reload();
  const refreshedHistory = page.getByRole("region", {
    name: "Recent transactions",
  });
  const transferRow = refreshedHistory
    .getByRole("listitem")
    .filter({ hasText: "Transfer" });
  await expect(transferRow).toContainText(
    "Transfer bank · Chequing → Transfer bank · Savings",
  );
  await transferRow.getByText("Full details", { exact: true }).click();
  await expect(transferRow).toContainText("From: Transfer bank · Chequing");
  await expect(transferRow).toContainText("To: Transfer bank · Savings");
  await chooseMoneyOption(page, "Filter by account", "Transfer bank · Savings");
  await expect(refreshedHistory.getByRole("listitem")).toHaveCount(1);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your money limits 🔋" }),
  ).toBeVisible();
  await expect(
    page.getByText("Set a monthly plan to give every category a clear limit."),
  ).toBeVisible();
});

test("reduces cash and tracked loan debt with one simple payment", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Loan bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("500");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("personal-loan");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("1000");
  await page.getByLabel("Required payment amount").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  let move = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Personal loan · owed $1,000.00");
  await move.getByLabel("Amount").fill("100");
  await expect(move).toContainText(
    "manually reduces both cash and the tracked debt",
  );
  await move.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Personal loan" }),
  ).toContainText("Owed $900.00");

  await page.getByRole("button", { name: "Move money" }).click();
  move = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Personal loan · owed $900.00");
  await move.getByLabel("Amount").fill("50");
  await move.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Personal loan" }),
  ).toContainText("Owed $850.00");

  const unknownPayment = page
    .getByRole("region", { name: "Recent transactions" })
    .getByRole("listitem")
    .filter({ hasText: "$50.00" });
  await expect(unknownPayment).toContainText(
    "Loan bank · Chequing → Loan bank · Personal loan",
  );
  await unknownPayment
    .getByRole("button", {
      name: "More actions for Card or loan payment transaction",
    })
    .click();
  await unknownPayment.getByRole("menuitem", { name: "Edit" }).click();
  const editPayment = page.getByRole("dialog", { name: "Edit transaction" });
  await editPayment.getByLabel("Amount").fill("40");
  await editPayment.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$360.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Personal loan" }),
  ).toContainText("Owed $860.00");
});

test("home spending and outlook stay readable from 320px through desktop", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Responsive bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("500");
  await page.getByRole("button", { name: "Save account" }).click();
  await page.getByRole("button", { name: "Record expense" }).click();
  const expense = page.getByRole("dialog", { name: "Record expense" });
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Purchase");
  await chooseMoneyOption(page, "What was it for?", "Restaurants / eating out");
  await expense.getByLabel("Amount").fill("25");
  await expense.getByRole("button", { name: "Save", exact: true }).click();
  await expect(expense).toBeHidden();
  await page.goto("/");

  for (const width of [320, 360, 375, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const limits = page.locator(".home-limit-list");
    await expect(limits.getByText(/Restaurants \/ eating out/)).toBeVisible();
    await expect(
      limits.getByText("$25.00 recorded", { exact: true }),
    ).toBeVisible();
    const forecastDetails = page.locator(".home-outlook-details");
    if ((await forecastDetails.getAttribute("open")) === null) {
      await forecastDetails.locator("summary").click();
    }
    await expect(
      page.getByText("None scheduled", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});

test("Home quick actions open the existing money dialogs", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Home actions bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("500");
  await page.getByRole("button", { name: "Save account" }).click();
  await expect(page.getByText("Account saved locally.")).toBeVisible();

  await page.goto("/");
  for (const [label, dialogName] of [
    ["Add income", "Add income"],
    ["Expense", "Record expense"],
    ["Transfer", "Move money"],
  ] as const) {
    await page.getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("dialog", { name: dialogName })).toBeVisible();
    await page
      .getByRole("dialog", { name: dialogName })
      .getByLabel("Close")
      .click();
    await page.goto("/");
  }
});

test("adds and prioritizes a recurring household bill", async ({ page }) => {
  const longPaymentName =
    "Family transportation loan with an unusually long account name";
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("Bills bank");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("1000");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Add bill" }).click();
  await page.getByLabel("Bill name").fill(longPaymentName);
  await page.getByLabel("Amount").fill("425");
  await expect(
    page.getByRole("combobox", { name: "Payment priority" }),
  ).toContainText("Flexible");
  await chooseMoneyOption(page, "Category", "Transportation");
  await chooseMoneyOption(page, "Payment priority", "Required — must be paid");
  await page.getByLabel("Due day each month", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText(longPaymentName)).toBeVisible();
  await expect(page.getByText("$425.00")).toBeVisible();
  await expect(page.getByText("Monthly · day 12")).toBeVisible();
  await expect(page.getByText("required", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("dialog", { name: "Edit bill" })).toBeVisible();
  await page.getByLabel("Amount").fill("400");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("$400.00")).toBeVisible();

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("paused", { exact: true })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(longPaymentName)).toHaveCount(0);
  await page.goto("/accounts#bills-commitments");
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(`${longPaymentName} removed.`)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(longPaymentName)).toBeVisible();

  await page.getByRole("button", { name: "Record expense" }).click();
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Pay a bill");
  await chooseMoneyOption(page, "Bill type", "Choose a saved bill");
  await page.getByRole("combobox", { name: "Saved bill" }).click();
  const firstBillOccurrence = page.getByRole("option").first();
  await expect(firstBillOccurrence).toContainText(longPaymentName);
  await expect(firstBillOccurrence).toContainText("$400.00 remaining");
  await firstBillOccurrence.click();
  await page.getByLabel("Amount").fill("401");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Record expense" }).getByRole("alert"),
  ).toContainText("Enter no more than the $400.00 still due.");
  await page.getByLabel("Amount").fill("100");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("$100.00 bill payment recorded from Chequing."),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Recent transactions" })
      .getByText("Bill payment", { exact: false }),
  ).toBeVisible();

  await page.goto("/");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("region", { name: "Financial outlook" }),
  ).toContainText("$300.00");

  await page.goto("/plan");
  await expect(
    page.getByRole("heading", { name: "Your monthly plan" }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Transportation" }),
  ).toContainText("Saved bills: $400.00");
  await expect(page.getByText(/Your plan is .* too high\./)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save plan" })).toHaveCount(0);

  await page.goto("/accounts");
  await page.getByRole("button", { name: "Record expense" }).click();
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Pay a bill");
  await chooseMoneyOption(page, "Bill type", "Choose a saved bill");
  await page.getByRole("combobox", { name: "Saved bill" }).click();
  const remainingBillOccurrence = page.getByRole("option").first();
  await expect(remainingBillOccurrence).toContainText(longPaymentName);
  await expect(remainingBillOccurrence).toContainText("$300.00 remaining");
  await remainingBillOccurrence.click();
  await page.getByLabel("Amount").fill("300");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Record expense" }),
  ).toBeHidden();
  await page.goto("/");
  await expect(page.getByText(longPaymentName)).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Your money limits 🔋" }),
  ).toContainText("$400.00");

  await page.goto("/accounts#bills-commitments");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("cancelled", { exact: true })).toBeVisible();
  await page.goto("/plan");
  await expect(page.getByText("Saved bills: $400.00")).toHaveCount(0);
});

test("uses the selected weekday for weekly bills", async ({ page }) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add bill" }).click();
  await page.getByLabel("Bill name").fill("Friday membership");
  await page.getByLabel("Amount").fill("25");
  await chooseMoneyOption(page, "How often?", "Every week");
  await chooseMoneyOption(page, "Payment day", "Friday");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Friday membership" }),
  ).toContainText("Friday");
  await page.reload();
  await expect(page.getByText("Friday membership")).toBeVisible();
});

test("account form is usable without a pointer", async ({ page }) => {
  await page.goto("/accounts");
  const add = page.getByRole("button", { name: "+ Add provider" });
  await add.focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Bank name").focus();
  await page.keyboard.type("Wallet");
  await page.getByRole("button", { name: "Continue" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Account type", { exact: true }).selectOption("cash");
  await page.getByRole("button", { name: "Continue" }).focus();
  await page.keyboard.press("Enter");
  await page.getByLabel("Current value").focus();
  await page.keyboard.type("60.50");
  await page.getByRole("button", { name: "Save account" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Account saved locally.")).toBeVisible();
});

test("records, edits, and safely reverses money sent to someone", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("BMO");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("100");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Record expense" }).click();
  const expense = page.getByRole("dialog", { name: "Record expense" });
  await chooseFirstMoneyOption(page, "Account or card");
  await chooseMoneyOption(page, "Expense type", "Send money to someone");
  await chooseMoneyOption(page, "Purpose", "Gift");
  await chooseMoneyOption(page, "What was it for?", "Other");
  await expense.getByLabel("Amount").fill("25");
  await expense.getByText("Add a note").click();
  await expense.getByLabel("Note (optional)").fill("Alex birthday");
  await expense.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$75.00");
  const history = page.getByRole("region", { name: "Recent transactions" });
  const row = history
    .getByRole("listitem")
    .filter({ hasText: "Alex birthday" });
  await expect(row).toContainText("BMO · Chequing");
  await row
    .getByRole("button", { name: "More actions for Gift sent transaction" })
    .click();
  await row.getByRole("menuitem", { name: "Edit" }).click();

  const edit = page.getByRole("dialog", { name: "Edit transaction" });
  await edit.getByLabel("Amount").fill("15");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$85.00");

  await row
    .getByRole("button", { name: "More actions for Gift sent transaction" })
    .click();
  await row.getByRole("menuitem", { name: "Delete" }).click();
  const remove = page.getByRole("alertdialog", { name: "Delete transaction?" });
  await remove
    .getByRole("button", { name: "Undo transaction and restore balances" })
    .click();
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$100.00");
  await expect(history.getByText("Gift sent")).toHaveCount(0);
});

test("edits an older loan payment after normal same-day activity but protects a later correction", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("Bank name").fill("BMO");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current value").fill("3000");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Account" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("credit-card");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("200");
  await page.getByLabel("Required payment amount").fill("25");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "+ Add provider" }).click();
  await page.getByLabel("What are you adding?").selectOption("other");
  await page.getByLabel("Provider or place name").fill("UW");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Money I owe" }).click();
  await page
    .getByLabel("Account type", { exact: true })
    .selectOption("student-loan");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Current amount owed").fill("2093.14");
  await page.getByLabel("Payment schedule").selectOption("flexible");
  await page.getByRole("button", { name: "Save account" }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  let move = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Student loan · owed $2,093.14");
  await move.getByLabel("Amount").fill("750");
  await move.getByRole("button", { name: "Save", exact: true }).click();

  await page.getByRole("button", { name: "Move money" }).click();
  move = page.getByRole("dialog", { name: "Move money" });
  await chooseFirstMoneyOption(page, "From");
  await chooseMoneyOption(page, "To", "Credit card · owed $200.00");
  await move.getByLabel("Amount").fill("90");
  await move.getByRole("button", { name: "Save", exact: true }).click();

  const history = page.getByRole("region", { name: "Recent transactions" });
  const loanPayment = history
    .getByRole("listitem")
    .filter({ hasText: "BMO → UW" });
  await loanPayment
    .getByRole("button", {
      name: "More actions for Card or loan payment transaction",
    })
    .click();
  await loanPayment.getByRole("menuitem", { name: "Edit" }).click();
  let edit = page.getByRole("dialog", { name: "Edit transaction" });
  await expect(edit.getByRole("button", { name: "Save" })).toBeEnabled();
  await edit.getByLabel("Amount").fill("700");
  await edit.getByRole("button", { name: "Save", exact: true }).click();

  await expect(
    page.locator(".account-list > li").filter({ hasText: "Chequing" }),
  ).toContainText("$2,210.00");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Student loan" }),
  ).toContainText("Owed $1,393.14");
  await expect(
    page.locator(".account-list > li").filter({ hasText: "Credit card" }),
  ).toContainText("Owed $110.00");

  await openBalanceUpdate(page, "Chequing");
  const correction = page.getByRole("dialog", { name: "Correct balance" });
  await correction.getByLabel("New current balance").fill("2200");
  await correction.getByRole("button", { name: "Save", exact: true }).click();
  await expect(correction).toBeHidden();

  await history
    .getByRole("listitem")
    .filter({ hasText: "BMO → UW" })
    .getByRole("button", {
      name: "More actions for Card or loan payment transaction",
    })
    .click();
  await history
    .getByRole("listitem")
    .filter({ hasText: "BMO → UW" })
    .getByRole("menuitem", { name: "Edit" })
    .click();
  edit = page.getByRole("dialog", { name: "Edit transaction" });
  await expect(edit).toContainText(
    "This account was corrected after this transaction",
  );
  await expect(edit.getByRole("button", { name: "Save" })).toBeDisabled();
});
