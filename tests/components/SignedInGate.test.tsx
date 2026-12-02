// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignedInGate } from "../../src/components/auth/SignedInGate";
import { useAuthUser } from "../../src/lib/supabase/use-auth-user";

vi.mock("../../src/lib/supabase/use-auth-user", () => ({
  useAuthUser: vi.fn(),
}));

const mockedUseAuthUser = vi.mocked(useAuthUser);

describe("SignedInGate", () => {
  beforeEach(() => {
    mockedUseAuthUser.mockReturnValue({ status: "signed-out", user: null });
  });

  it.each([
    [
      "home",
      "Make your money make sense.",
      "Explore the demo",
      "signed-out-card--home",
    ],
    [
      "accounts",
      "See the whole picture.",
      "View sample accounts",
      "signed-out-card--accounts",
    ],
    [
      "plan",
      "Give every dollar a direction.",
      "View sample plan",
      "signed-out-card--plan",
    ],
  ] as const)(
    "renders the %s signed-out experience",
    (variant, heading, sampleLabel, variantClass) => {
      const { container } = render(
        <SignedInGate variant={variant}>
          <p>Private content</p>
        </SignedInGate>,
      );

      expect(screen.getByRole("heading", { name: heading })).toBeVisible();
      expect(
        screen.getByRole("link", { name: "Sign in or create account" }),
      ).toHaveAttribute("href", "/auth");
      expect(screen.getByRole("link", { name: sampleLabel })).toHaveAttribute(
        "href",
        "/explore",
      );
      expect(screen.queryByText("Private content")).not.toBeInTheDocument();
      expect(container.firstElementChild).toHaveClass(variantClass);
    },
  );

  it("shows distinct examples for Accounts and Plan", () => {
    const accounts = render(
      <SignedInGate variant="accounts">Accounts</SignedInGate>,
    ).container.firstElementChild;
    const plan = render(<SignedInGate variant="plan">Plan</SignedInGate>)
      .container.firstElementChild;

    expect(accounts).toHaveTextContent("Everyday account");
    expect(accounts).not.toHaveTextContent("Monthly money to plan");
    expect(plan).toHaveTextContent("Monthly money to plan");
    expect(plan).not.toHaveTextContent("Everyday account");
  });

  it("lets signed-out visitors preview the Home flow without saving data", () => {
    render(
      <SignedInGate variant="home">
        <p>Private content</p>
      </SignedInGate>,
    );

    expect(
      screen.getByRole("region", { name: "How moni2go works" }),
    ).toHaveTextContent("See it together");
    fireEvent.click(screen.getByRole("button", { name: "Show step 3" }));
    expect(
      screen.getByRole("region", { name: "How moni2go works" }),
    ).toHaveTextContent("Know your next move");
  });

  it("shows private content after authentication", () => {
    mockedUseAuthUser.mockReturnValue({
      status: "signed-in",
      user: { id: "user-1" } as User,
    });

    render(
      <SignedInGate variant="accounts">
        <p>Private content</p>
      </SignedInGate>,
    );

    expect(screen.getByText("Private content")).toBeVisible();
  });
});
