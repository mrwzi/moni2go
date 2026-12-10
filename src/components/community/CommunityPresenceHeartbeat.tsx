"use client";

import { useEffect } from "react";
import { useAuthUser } from "../../lib/supabase/use-auth-user";
import { createClient } from "../../lib/supabase/client";

export function CommunityPresenceHeartbeat() {
  const auth = useAuthUser();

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

  return null;
}
