import { createClient } from "../supabase/client";
import { hasSupabaseConfig } from "../supabase/config";

export type CommunityHabit = "plan_review" | "money_recorded";

export function recordCommunityHabit(habit: CommunityHabit): void {
  if (!hasSupabaseConfig()) return;
  const client = createClient();
  void client.auth
    .getSession()
    .then(({ data, error }) => {
      if (error || !data.session) return;
      return client.rpc("record_community_habit", { p_habit_type: habit });
    })
    .catch(() => {
      // Community habit tracking must never interrupt a financial workspace save.
    });
}
