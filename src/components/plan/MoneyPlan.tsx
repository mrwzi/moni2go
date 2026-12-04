"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatCad } from "../../domain/money";
import {
  analyzeBudget,
  suggestPaychequeSplit,
  type BudgetAllocation,
} from "../../v2/domain/budget";
import {
  BUDGET_CATEGORIES,
  getBudgetProgressLevel,
  PLAN_CATEGORY_KEYS,
  type BudgetCategoryKey,
  type PlanCategoryKey,
} from "../../v2/domain/budget-categories";
import { createCategoryBudgetGuidance } from "../../v2/domain/budget-guidance";
import {
  deriveRequiredDebtPayments,
  deriveSpendableCashCents,
} from "../../v2/domain/accounts";
import { asV2Cents, parseV2CadInput } from "../../v2/domain/money";
import type { PlanningGroup } from "../../v2/domain/planning";
import { parseCalendarDate } from "../../v2/domain/calendar";
import { calculateCategorySpendingHistory } from "../../v2/domain/spending-history";
import type { AllocationRuleId, V2Cents } from "../../v2/domain/types";
import { useFinancialWorkspace } from "../../v2/react/useFinancialWorkspace";
import { SignedInGate } from "../auth/SignedInGate";
import { LoadingState } from "../shared/LoadingState";

const QUESTION_CATEGORIES = PLAN_CATEGORY_KEYS.filter(
  (category) => category !== "debt-payments",
);

const PLAN_REVIEW_GROUPS = [
  {
    label: "Essentials",
    categories: [
      "housing",
      "utilities",
      "phone-internet",
      "insurance",
      "groceries",
      "drinks",
      "transportation",
      "health-personal-care",
      "education",
    ],
  },
  {
    label: "Flexible spending",
    categories: [
      "restaurants",
      "clothing",
      "shopping",
      "subscriptions",
      "entertainment-recreation",
    ],
  },
  {
    label: "Goals & commitments",
    categories: ["debt-payments", "savings-goals"],
  },
] as const satisfies readonly Readonly<{
  label: string;
  categories: readonly PlanCategoryKey[];
}>[];

const GROUP_BY_CATEGORY: Record<
  (typeof PLAN_CATEGORY_KEYS)[number],
  PlanningGroup
> = {
  housing: "required-obligations",
  utilities: "required-obligations",
  "phone-internet": "required-obligations",
  insurance: "required-obligations",
  groceries: "essential-flexible",
  drinks: "lifestyle-flexible",
  restaurants: "lifestyle-flexible",
  transportation: "essential-flexible",
  "health-personal-care": "essential-flexible",
  education: "essential-flexible",
  clothing: "lifestyle-flexible",
  shopping: "lifestyle-flexible",
  subscriptions: "lifestyle-flexible",
  "entertainment-recreation": "lifestyle-flexible",
  "debt-payments": "required-obligations",
  "savings-goals": "protection-reserves",
};

const CATEGORY_QUESTIONS: Record<
  (typeof PLAN_CATEGORY_KEYS)[number],
  Readonly<{ question: string; explanation: string; skip: string }>
> = {
  housing: {
    question: "How much do you pay for housing each month?",
    explanation: "Include rent or mortgage and required housing fees.",
    skip: "I do not pay housing costs",
  },
  utilities: {
    question: "How much do you pay for utilities each month?",
    explanation: "Include electricity, water, heating, and similar bills.",
    skip: "Utilities are included or not applicable",
  },
  "phone-internet": {
    question: "How much do phone and internet cost each month?",
    explanation:
      "Include mobile plans, home internet, and required service fees.",
    skip: "No phone or internet cost",
  },
  insurance: {
    question: "How much do you pay for insurance each month?",
    explanation: "Include vehicle, tenant, home, health, or life insurance.",
    skip: "No insurance amount",
  },
  groceries: {
    question: "How much do you spend on groceries each month?",
    explanation: "Use a normal monthly estimate for food bought for home.",
    skip: "I do not pay for groceries",
  },
  drinks: {
    question: "How much do you plan for drinks and coffee each month?",
    explanation:
      "Include coffee, tea, smoothies, soft drinks, and similar purchases.",
    skip: "No drinks or coffee amount",
  },
  restaurants: {
    question: "How much do you want for eating out each month?",
    explanation: "Include restaurants, delivery, and takeout.",
    skip: "No eating-out amount",
  },
  transportation: {
    question: "How much is transportation each month?",
    explanation: "Include transit, fuel, parking, or regular vehicle costs.",
    skip: "I do not have transportation costs",
  },
  "health-personal-care": {
    question: "How much is health and personal care each month?",
    explanation:
      "Include prescriptions, dental care, toiletries, and similar costs.",
    skip: "No health or personal-care amount",
  },
  education: {
    question: "How much do you plan for education each month?",
    explanation:
      "Include tuition, course fees, textbooks, supplies, and other education costs.",
    skip: "No education amount",
  },
  "debt-payments": {
    question: "How much would you like to put toward flexible debt?",
    explanation:
      "Required payments are already included. This is an optional extra amount.",
    skip: "No extra payment this time",
  },
  "savings-goals": {
    question: "How much do you want to save or invest each month?",
    explanation: "Include emergency savings, investments, and other goals.",
    skip: "Not right now",
  },
  clothing: {
    question: "How much do you plan for clothing each month?",
    explanation: "Use a monthly average, even if you buy clothes less often.",
    skip: "No clothing amount",
  },
  shopping: {
    question: "How much do you want for shopping each month?",
    explanation:
      "Include online orders, household items, gifts, and non-essential purchases.",
    skip: "No shopping amount",
  },
  subscriptions: {
    question: "How much do subscriptions and memberships cost each month?",
    explanation:
      "Include streaming, apps, software, clubs, and gym memberships.",
    skip: "No subscriptions or memberships",
  },
  "entertainment-recreation": {
    question: "How much do you want for entertainment each month?",
    explanation: "Include hobbies, outings, games, and recreation.",
    skip: "No entertainment amount",
  },
};

function categoryLabel(category: (typeof PLAN_CATEGORY_KEYS)[number]): string {
  return BUDGET_CATEGORIES[category];
}

function parseAmount(value: string): V2Cents | null {
  const parsed = parseV2CadInput(value);
  return parsed.ok ? parsed.cents : null;
}

function monthlyCommitmentCents(
  amountCents: V2Cents,
  recurrence: { kind: string },
): number {
  if (recurrence.kind === "weekly") return Math.round((amountCents * 52) / 12);
  if (recurrence.kind === "biweekly")
    return Math.round((amountCents * 26) / 12);
  if (recurrence.kind === "semimonthly") return amountCents * 2;
  return recurrence.kind === "monthly" ? amountCents : 0;
}

function localToday() {
  const date = new Date();
  return parseCalendarDate(
    `${date.getFullYear().toString().padStart(4, "0")}-${(date.getMonth() + 1).toString().padStart(2, "0")}-${date.getDate().toString().padStart(2, "0")}`,
  );
}

export function MoneyPlan() {
  return (
    <section className="section shell app-page plan-page">
      <SignedInGate variant="plan">
        <MoneyPlanContent />
      </SignedInGate>
    </section>
  );
}

function MoneyPlanContent() {
  const { workspace, loading, error, save } = useFinancialWorkspace();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [planStep, setPlanStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [editingPlan, setEditingPlan] = useState(false);
  const [editingAllPlan, setEditingAllPlan] = useState(false);
  const [focusPlanCategory, setFocusPlanCategory] =
    useState<PlanCategoryKey | null>(null);
  const restoredPlan = useRef(false);
  const savingPlan = useRef(false);
  const editSnapshot = useRef<Record<string, string> | null>(null);
  const incomeSuggestionApplied = useRef(false);
  const questionCategories = QUESTION_CATEGORIES;

  useEffect(() => {
    if (!workspace || restoredPlan.current) return;
    restoredPlan.current = true;
    const restored: Record<string, string> = {};
    for (const rule of workspace.allocationRules) {
      if (
        rule.enabled &&
        rule.category &&
        rule.strategy.kind === "fixed-amount"
      )
        if (rule.category !== "debt-payments")
          restored[rule.category] = (rule.strategy.amountCents / 100).toFixed(
            2,
          );
    }
    if (Object.keys(restored).length === 0) {
      const commitmentTotals: Record<string, number> = {};
      for (const commitment of workspace.expenseDefinitions) {
        if (commitment.status === "paused" || commitment.status === "cancelled")
          continue;
        commitmentTotals[commitment.category] =
          (commitmentTotals[commitment.category] ?? 0) +
          monthlyCommitmentCents(commitment.amountCents, commitment.recurrence);
      }
      for (const category of questionCategories) {
        const cents = commitmentTotals[category];
        if (cents !== undefined && cents > 0)
          restored[category] = (cents / 100).toFixed(2);
      }
    }
    setAmounts(restored);
    if (Object.keys(restored).length > 0) {
      setPlanStep(questionCategories.length);
      setEditingPlan(false);
    } else setEditingPlan(true);
  }, [questionCategories.length, workspace]);

  const incomeToPlanCents = useMemo(() => {
    const value = searchParams.get("income");
    if (!value) return null;
    const parsed = parseAmount(value);
    return parsed !== null && parsed > 0 ? parsed : null;
  }, [searchParams]);

  const debtPayments = deriveRequiredDebtPayments(
    workspace?.liabilityAccounts ?? [],
  );

  useEffect(() => {
    if (
      !workspace ||
      !incomeToPlanCents ||
      !restoredPlan.current ||
      incomeSuggestionApplied.current
    )
      return;
    incomeSuggestionApplied.current = true;
    const currentAllocations = questionCategories.flatMap(
      (category): BudgetAllocation[] => {
        const cents = parseAmount(amounts[category] ?? "0");
        return cents && cents > 0 ? [{ category, amountCents: cents }] : [];
      },
    );
    const suggested = suggestPaychequeSplit(
      incomeToPlanCents,
      currentAllocations,
      debtPayments.totalCents,
    );
    if (suggested.length > 0)
      setAmounts((current) => {
        const next = { ...current };
        for (const allocation of suggested) {
          if (allocation.category !== "debt-payments")
            next[allocation.category] = (allocation.amountCents / 100).toFixed(
              2,
            );
        }
        return next;
      });
    setEditingPlan(true);
    setPlanStep(0);
  }, [
    amounts,
    debtPayments.totalCents,
    incomeToPlanCents,
    questionCategories,
    workspace,
  ]);

  const spendable = workspace
    ? deriveSpendableCashCents(workspace.assetAccounts)
    : null;
  const planningAmount = incomeToPlanCents ?? spendable;
  const spendingHistory = useMemo(
    () =>
      calculateCategorySpendingHistory(
        workspace?.expenseEvents ?? [],
        localToday(),
      ),
    [workspace?.expenseEvents],
  );
  const savedBillTotals = useMemo(() => {
    const totals: Partial<Record<BudgetCategoryKey, number>> = {};
    for (const commitment of workspace?.expenseDefinitions ?? []) {
      if (commitment.status === "paused" || commitment.status === "cancelled")
        continue;
      totals[commitment.category] =
        (totals[commitment.category] ?? 0) +
        monthlyCommitmentCents(commitment.amountCents, commitment.recurrence);
    }
    return totals;
  }, [workspace?.expenseDefinitions]);
  const hasMissingDebtPayments = debtPayments.missingAccountIds.length > 0;
  const missingDebtNames = (workspace?.liabilityAccounts ?? [])
    .filter((account) => debtPayments.missingAccountIds.includes(account.id))
    .map((account) => account.name);
  const allocations = useMemo(
    () =>
      PLAN_CATEGORY_KEYS.flatMap((category): BudgetAllocation[] => {
        if (category === "debt-payments")
          return [
            {
              category,
              amountCents: debtPayments.totalCents,
            },
          ];
        const cents = parseAmount(amounts[category] ?? "0");
        return cents === null ? [] : [{ category, amountCents: cents }];
      }),
    [amounts, debtPayments.totalCents],
  );
  const invalidAllocation = PLAN_CATEGORY_KEYS.some(
    (category) =>
      category !== "debt-payments" &&
      parseAmount(amounts[category] ?? "0") === null,
  );
  const analysis =
    planningAmount !== null && planningAmount >= 0 && !invalidAllocation
      ? analyzeBudget(planningAmount, allocations, {
          hasDebt:
            debtPayments.totalCents > 0 ||
            debtPayments.missingAccountIds.length > 0,
        })
      : null;
  const spendingBudgetCents = asV2Cents(
    allocations
      .filter(
        (allocation) =>
          allocation.category !== "debt-payments" &&
          allocation.category !== "savings-goals",
      )
      .reduce((total, allocation) => total + allocation.amountCents, 0),
  );
  const savingsGoalCents =
    allocations.find((allocation) => allocation.category === "savings-goals")
      ?.amountCents ?? asV2Cents(0);
  const categoryGuidance = useMemo(
    () =>
      PLAN_CATEGORY_KEYS.map((category) => {
        const planCents =
          category === "debt-payments"
            ? debtPayments.totalCents
            : (parseAmount(amounts[category] ?? "0") ?? asV2Cents(0));
        const history = spendingHistory[category];
        return createCategoryBudgetGuidance({
          category,
          planCents,
          spentThisMonthCents: history.spentThisMonthCents,
          historicalAverageCents: history.historicalMonthlyAverageCents,
        });
      }).filter((guidance) => guidance.level !== "under"),
    [amounts, debtPayments.totalCents, spendingHistory],
  );
  useEffect(() => {
    if (editingPlan && planStep >= questionCategories.length) void savePlan();
  }, [editingPlan, planStep]);

  if (loading) return <LoadingState label="Loading your money plan…" />;
  if (error) return <p role="alert">{error}</p>;
  if (!workspace || spendable === null)
    return (
      <section className="plan-empty app-card">
        <span className="plan-empty-icon" aria-hidden="true">
          $
        </span>
        <div>
          <p className="eyebrow">Start here</p>
          <h1>Add your first account</h1>
          <p>Enter a balance so your plan starts with a real amount.</p>
        </div>
        <Link className="button button-primary" href="/accounts">
          Add account
        </Link>
      </section>
    );

  async function savePlan() {
    if (!workspace || invalidAllocation || savingPlan.current) return;
    savingPlan.current = true;
    const now = new Date().toISOString();
    const unrelatedRules = workspace.allocationRules.filter(
      (rule) => rule.category === undefined,
    );
    const allocationRules = [
      ...unrelatedRules,
      ...allocations
        .filter((allocation) => allocation.amountCents > 0)
        .map((allocation) => ({
          id: crypto.randomUUID() as AllocationRuleId,
          workspaceId: workspace.id,
          name: BUDGET_CATEGORIES[allocation.category],
          category: allocation.category,
          group:
            GROUP_BY_CATEGORY[
              allocation.category as keyof typeof GROUP_BY_CATEGORY
            ],
          provenance: "user-entered" as const,
          enabled: true,
          strategy: {
            kind: "fixed-amount" as const,
            amountCents: allocation.amountCents,
          },
          createdAt: now,
          updatedAt: now,
        })),
    ];
    try {
      await save({ ...workspace, allocationRules, updatedAt: now });
      setMessage("Plan saved — nice work.");
      editSnapshot.current = null;
      setFocusPlanCategory(null);
      setEditingPlan(false);
      setEditingAllPlan(false);
      if (incomeToPlanCents !== null) router.replace("/plan");
    } finally {
      savingPlan.current = false;
    }
  }

  const currentCategory = questionCategories[planStep];

  function continuePlan() {
    if (!currentCategory) return;
    const value = amounts[currentCategory] ?? "";
    if (value.trim() === "") {
      setStepError("Enter an amount or choose the option that does not apply.");
      return;
    }
    if (parseAmount(value) === null) {
      setStepError("Enter a CAD amount with no more than two decimal places.");
      return;
    }
    setStepError(null);
    setPlanStep((current) => Math.min(current + 1, questionCategories.length));
  }

  function skipCurrentCategory() {
    if (!currentCategory) return;
    setAmounts((current) => ({ ...current, [currentCategory]: "0.00" }));
    setStepError(null);
    setPlanStep((current) => Math.min(current + 1, questionCategories.length));
  }

  const activePlanCategories = new Set(
    PLAN_CATEGORY_KEYS.filter((category) => {
      const planned =
        category === "debt-payments"
          ? debtPayments.totalCents
          : (parseAmount(amounts[category] ?? "0") ?? 0);
      const history = spendingHistory[category];
      return (
        planned > 0 ||
        history.spentThisMonthCents > 0 ||
        history.historicalMonthlyAverageCents !== null ||
        (savedBillTotals[category] ?? 0) > 0
      );
    }),
  );

  function renderPlanCategory(category: PlanCategoryKey) {
    const displayedCents =
      category === "debt-payments"
        ? debtPayments.totalCents
        : (parseAmount(amounts[category] ?? "0") ?? 0);
    const history = spendingHistory[category];
    const savedBills = savedBillTotals[category] ?? 0;
    const isSavings = category === "savings-goals";
    const isDebt = category === "debt-payments";
    const isConsumption = !isSavings && !isDebt;
    const differenceCents = displayedCents - history.spentThisMonthCents;
    const progressLevel = isConsumption
      ? getBudgetProgressLevel(history.spentThisMonthCents, displayedCents)
      : "within";
    const progressPercent =
      isConsumption && displayedCents > 0
        ? Math.min(
            100,
            Math.max(0, (history.spentThisMonthCents / displayedCents) * 100),
          )
        : 0;
    return (
      <li key={category} data-category={category}>
        <div className="plan-category-details">
          <span>{categoryLabel(category)}</span>
          {savedBills > 0 && (
            <small>Saved bills: {formatCad(savedBills)}</small>
          )}
          {history.spentThisMonthCents > 0 && (
            <small>
              Spent this month: {formatCad(history.spentThisMonthCents)}
            </small>
          )}
          {history.historicalMonthlyAverageCents !== null &&
            (history.spentThisMonthCents > 0 || displayedCents === 0) && (
              <small>
                {history.completedMonthCount === 1
                  ? `Last month: ${formatCad(history.historicalMonthlyAverageCents)}`
                  : `Typical: ${formatCad(history.historicalMonthlyAverageCents)}`}
              </small>
            )}
          <div className="plan-category-metrics">
            <span>
              {isSavings
                ? "Planned"
                : isDebt
                  ? "Required"
                  : history.spentThisMonthCents > 0
                    ? `Spent ${formatCad(history.spentThisMonthCents)}`
                    : displayedCents > 0
                      ? "No spending yet"
                      : "No plan set"}
            </span>
            {isConsumption && history.spentThisMonthCents > 0 && (
              <span>
                {displayedCents > 0
                  ? differenceCents >= 0
                    ? `${formatCad(differenceCents)} left`
                    : `${formatCad(Math.abs(differenceCents))} over`
                  : "No plan"}
              </span>
            )}
          </div>
          {isConsumption &&
            displayedCents > 0 &&
            history.spentThisMonthCents > 0 && (
              <div
                className={`plan-category-track is-${progressLevel}`}
                aria-label={`${categoryLabel(category)} ${formatCad(history.spentThisMonthCents)} spent of ${formatCad(displayedCents)} planned`}
                role="img"
              >
                <span style={{ width: `${progressPercent.toFixed(1)}%` }} />
              </div>
            )}
          {isConsumption && displayedCents === 0 && (
            <button
              className="plan-set-limit"
              type="button"
              onClick={() => {
                const suggestedAmount =
                  history.historicalMonthlyAverageCents !== null &&
                  history.historicalMonthlyAverageCents > 0
                    ? history.historicalMonthlyAverageCents
                    : null;
                editSnapshot.current = { ...amounts };
                setAmounts((current) => ({
                  ...current,
                  [category]:
                    suggestedAmount !== null
                      ? (suggestedAmount / 100).toFixed(2)
                      : (current[category] ?? ""),
                }));
                setFocusPlanCategory(category);
                setMessage(null);
                setEditingAllPlan(true);
              }}
            >
              {history.historicalMonthlyAverageCents !== null &&
              history.historicalMonthlyAverageCents > 0
                ? `${history.completedMonthCount === 1 ? "Last month" : "Usually"}: ${formatCad(history.historicalMonthlyAverageCents)} for ${categoryLabel(category).toLowerCase()} — start there?`
                : `Tell us what you usually spend on ${categoryLabel(category).toLowerCase()}`}
            </button>
          )}
        </div>
        <strong>
          {isConsumption && displayedCents === 0
            ? "No plan"
            : formatCad(displayedCents)}
        </strong>
      </li>
    );
  }

  return (
    <div className="plan-stack">
      <header className="app-page-heading">
        <p className="eyebrow">Plan</p>
        <h1>Plan your money.</h1>
        <p>Add your real costs first, then decide what happens to the rest.</p>
      </header>

      {editingAllPlan ? (
        <section
          className="app-card plan-question plan-compact-editor"
          aria-labelledby="edit-plan-heading"
        >
          <div className="plan-edit-toolbar">
            <strong id="edit-plan-heading">
              Tell us what you usually spend
            </strong>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setAmounts(editSnapshot.current ?? amounts);
                editSnapshot.current = null;
                setFocusPlanCategory(null);
                setEditingAllPlan(false);
                setMessage(null);
              }}
            >
              Cancel
            </button>
          </div>
          <p className="plan-question-help">
            Add your usual monthly amount for each category. When we have past
            spending, we’ll suggest a starting point. Your recorded transactions
            stay as they are.
          </p>
          <div className="plan-edit-grid">
            {questionCategories.map((category) => (
              <label key={category}>
                {categoryLabel(category)}
                <span className="money-input">
                  <span>$</span>
                  <input
                    inputMode="decimal"
                    aria-label={`${BUDGET_CATEGORIES[category]} amount`}
                    value={amounts[category] ?? ""}
                    autoFocus={focusPlanCategory === category}
                    onChange={(event) => {
                      setAmounts((current) => ({
                        ...current,
                        [category]: event.target.value,
                      }));
                      setMessage(null);
                    }}
                    placeholder="0.00"
                  />
                </span>
              </label>
            ))}
          </div>
          {invalidAllocation && (
            <p className="form-error" role="alert">
              Check each amount and try again.
            </p>
          )}
          <button
            className="button button-primary"
            type="button"
            onClick={() => void savePlan()}
            disabled={invalidAllocation || savingPlan.current}
          >
            Save plan
          </button>
        </section>
      ) : editingPlan && currentCategory ? (
        <section className="app-card plan-question" aria-live="polite">
          <div className="plan-edit-toolbar">
            <strong>
              {editSnapshot.current
                ? "Change your monthly amounts"
                : "Create monthly plan"}
            </strong>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setAmounts(editSnapshot.current ?? {});
                editSnapshot.current = null;
                setStepError(null);
                setMessage(null);
                setPlanStep(questionCategories.length);
                setEditingPlan(false);
              }}
            >
              {editSnapshot.current ? "Cancel" : "Finish later"}
            </button>
          </div>
          <div className="plan-progress">
            <span>
              Step {planStep + 1} of {questionCategories.length}
            </span>
            <progress value={planStep + 1} max={questionCategories.length}>
              {planStep + 1} of {questionCategories.length}
            </progress>
          </div>
          <p className="eyebrow">{categoryLabel(currentCategory)}</p>
          <h2>{CATEGORY_QUESTIONS[currentCategory].question}</h2>
          <p className="plan-question-help">
            {CATEGORY_QUESTIONS[currentCategory].explanation}
          </p>
          <label className="plan-question-input">
            Monthly amount
            <span className="money-input">
              <span>$</span>
              <input
                inputMode="decimal"
                aria-label={`${BUDGET_CATEGORIES[currentCategory]} amount`}
                value={amounts[currentCategory] ?? ""}
                onChange={(event) => {
                  setAmounts({
                    ...amounts,
                    [currentCategory]: event.target.value,
                  });
                  setStepError(null);
                }}
                placeholder="0.00"
                autoFocus
              />
            </span>
          </label>
          {stepError && (
            <p className="form-error" role="alert">
              {stepError}
            </p>
          )}
          <div className="plan-question-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={skipCurrentCategory}
            >
              {CATEGORY_QUESTIONS[currentCategory].skip}
            </button>
            <div>
              {planStep > 0 && (
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setPlanStep((current) => Math.max(0, current - 1));
                  }}
                >
                  Back
                </button>
              )}
              <button
                className="button button-primary"
                type="button"
                onClick={continuePlan}
              >
                Continue
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section
            className="app-card plan-review"
            aria-labelledby="plan-review"
          >
            <header>
              <div>
                <p className="eyebrow">
                  {hasMissingDebtPayments ? "Action needed" : "Ready to review"}
                </p>
                <h2 id="plan-review">
                  {hasMissingDebtPayments
                    ? "Finish your debt setup"
                    : "Your monthly plan"}
                </h2>
              </div>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setMessage(null);
                  editSnapshot.current = { ...amounts };
                  setEditingAllPlan(true);
                }}
              >
                Tell us what you usually spend
              </button>
            </header>
            {hasMissingDebtPayments && (
              <aside className="plan-debt-notice" role="status">
                <div>
                  <strong>
                    Add the required monthly payment for{" "}
                    {missingDebtNames.join(", ")}.
                  </strong>
                  <span>
                    moni2go cannot calculate your plan accurately from a debt
                    balance alone.
                  </span>
                </div>
                <Link
                  className="button button-primary"
                  href="/accounts"
                  onClick={() => {
                    const firstMissingId = debtPayments.missingAccountIds[0];
                    if (firstMissingId)
                      sessionStorage.setItem(
                        "moni2go-edit-debt",
                        firstMissingId,
                      );
                  }}
                >
                  Update debt
                </Link>
              </aside>
            )}
            <div className="plan-review-groups">
              {PLAN_REVIEW_GROUPS.map((group) => {
                const categories = group.categories.filter((category) =>
                  activePlanCategories.has(category),
                );
                if (categories.length === 0) return null;
                return (
                  <section className="plan-review-group" key={group.label}>
                    <h3>{group.label}</h3>
                    <ul>{categories.map(renderPlanCategory)}</ul>
                  </section>
                );
              })}
            </div>
            {PLAN_CATEGORY_KEYS.some((category) => {
              const planned =
                category === "debt-payments"
                  ? debtPayments.totalCents
                  : (parseAmount(amounts[category] ?? "0") ?? 0);
              const history = spendingHistory[category];
              return (
                planned === 0 &&
                history.spentThisMonthCents === 0 &&
                history.historicalMonthlyAverageCents === null &&
                (savedBillTotals[category] ?? 0) === 0
              );
            }) && (
              <details className="plan-inactive-categories">
                <summary>Show unused categories</summary>
                <p>
                  Every category remains available for purchases, history, and
                  future planning.
                </p>
                <ul>
                  {PLAN_CATEGORY_KEYS.filter((category) => {
                    const planned =
                      category === "debt-payments"
                        ? debtPayments.totalCents
                        : (parseAmount(amounts[category] ?? "0") ?? 0);
                    const history = spendingHistory[category];
                    return (
                      planned === 0 &&
                      history.spentThisMonthCents === 0 &&
                      history.historicalMonthlyAverageCents === null &&
                      (savedBillTotals[category] ?? 0) === 0
                    );
                  }).map((category) => (
                    <li key={category}>
                      <span>{categoryLabel(category)}</span>
                      <strong>{formatCad(0)}</strong>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {categoryGuidance.length > 0 && (
            <section
              className="app-card budget-guidance"
              aria-labelledby="budget-guidance-heading"
            >
              <div>
                <p className="eyebrow">This month</p>
                <h2 id="budget-guidance-heading">Budget guidance</h2>
                <p>Only categories that need attention appear here.</p>
              </div>
              <ul>
                {categoryGuidance.map((guidance) => (
                  <li key={guidance.category} data-level={guidance.level}>
                    <strong>
                      {guidance.level === "over" ? "Review" : "Near plan"}
                    </strong>
                    <span>
                      {categoryLabel(guidance.category)}:{" "}
                      {formatCad(
                        spendingHistory[guidance.category].spentThisMonthCents,
                      )}{" "}
                      spent of{" "}
                      {formatCad(
                        guidance.category === "debt-payments"
                          ? debtPayments.totalCents
                          : (parseAmount(amounts[guidance.category] ?? "0") ??
                              0),
                      )}{" "}
                      planned.
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!hasMissingDebtPayments && (
            <>
              {analysis ? (
                <section
                  className="plan-summary"
                  aria-labelledby="plan-summary-heading"
                >
                  <h2 className="sr-only" id="plan-summary-heading">
                    Plan summary
                  </h2>
                  <div>
                    <span>
                      {incomeToPlanCents !== null
                        ? "Income to plan"
                        : "Available now"}
                    </span>
                    <strong>{formatCad(analysis.availableCents)}</strong>
                  </div>
                  <div>
                    <span>Spending budget</span>
                    <strong>{formatCad(spendingBudgetCents)}</strong>
                  </div>
                  {debtPayments.totalCents > 0 && (
                    <div>
                      <span>Required debt payments</span>
                      <strong>{formatCad(debtPayments.totalCents)}</strong>
                    </div>
                  )}
                  {savingsGoalCents > 0 && (
                    <div>
                      <span>Savings &amp; goals</span>
                      <strong>{formatCad(savingsGoalCents)}</strong>
                    </div>
                  )}
                  <div>
                    <span>Total allocated</span>
                    <strong>{formatCad(analysis.allocatedCents)}</strong>
                  </div>
                  <div>
                    <span>Spent this month</span>
                    <strong>
                      {formatCad(
                        PLAN_CATEGORY_KEYS.reduce(
                          (total, category) =>
                            total +
                            spendingHistory[category].spentThisMonthCents,
                          0,
                        ),
                      )}
                    </strong>
                  </div>
                </section>
              ) : (
                <p className="form-error" role="alert">
                  Enter the money you are planning before saving this plan.
                </p>
              )}

              {message && (
                <p className="save-message" role="status">
                  <span className="save-message-check" aria-hidden="true">
                    ✓
                  </span>
                  {message}
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
