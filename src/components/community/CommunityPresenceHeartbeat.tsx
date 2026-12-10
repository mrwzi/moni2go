"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuthUser } from "../../lib/supabase/use-auth-user";
import { createClient } from "../../lib/supabase/client";
import { recordCommunityHabit } from "../../lib/community/record-habit";

export function CommunityPresenceHeartbeat() {
  const auth = useAuthUser();
  const pathname = usePathname();

  useEffect(() => {
    if (auth.status !== "signed-in") return;
    let active = true;

    const touchPresence = () => {
      if (!active || document.visibilityState !== "visible") return;
      void createClient().rpc("touch_community_presence");
    };

    touchPresence();
    const timer = window.setInterval(touchPresence, 30_000);
    document.addEventListener("visibilitychange", touchPresence);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", touchPresence);
    };
  }, [auth.status]);

  useEffect(() => {
    if (auth.status !== "signed-in" || pathname !== "/plan") return;
    let timer: number | undefined;

    const startPlanViewTimer = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      if (document.visibilityState !== "visible") return;
      timer = window.setTimeout(() => {
        recordCommunityHabit("plan_review");
      }, 15_000);
    };

    startPlanViewTimer();
    document.addEventListener("visibilitychange", startPlanViewTimer);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", startPlanViewTimer);
    };
  }, [auth.status, pathname]);

  return null;
}
