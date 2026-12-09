"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type SyntheticEvent,
} from "react";
import { useAuthUser } from "../../lib/supabase/use-auth-user";
import { createClient } from "../../lib/supabase/client";
import {
  getBrowserTimeZone,
  getRecentCommunityDays,
  isValidCommunityHandle,
  normalizeCommunityHandle,
  type CommunityMember,
  type CommunityProfile,
} from "../../lib/community/community";
import { LoadingState } from "../shared/LoadingState";

function friendlyCommunityError(error: unknown): string {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  if (code === "23505")
    return "That nickname is already in use. Try a different one.";
  if (error && typeof error === "object" && "message" in error) {
    const message = String(error.message);
    if (
      /community_profiles|community_checkins|community_presence|schema cache/i.test(
        message,
      )
    )
      return "Community is not available on this deployment yet. Please try again shortly.";
  }
  return "We couldn’t save that right now. Please try again.";
}

function getCommunityErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = String(error.message);
    if (
      /community_profiles|community_checkins|community_presence|schema cache/i.test(
        message,
      )
    )
      return "Community setup is still finishing. Please refresh in a little while.";
  }
  return "We couldn’t load the community right now. Please try again.";
}

function parseCommunityProfile(value: unknown): CommunityProfile | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.user_id !== "string" ||
    typeof row.handle !== "string" ||
    typeof row.time_zone !== "string" ||
    typeof row.is_listed !== "boolean" ||
    typeof row.show_online !== "boolean"
  )
    return null;
  return {
    user_id: row.user_id,
    handle: row.handle,
    time_zone: row.time_zone,
    is_listed: row.is_listed,
    show_online: row.show_online,
  };
}

export function CommunityBoard() {
  const auth = useAuthUser();
  const userId = auth.status === "signed-in" ? auth.user.id : null;
  const [profile, setProfile] = useState<CommunityProfile | null>(null);
  const [handle, setHandle] = useState("");
  const [isListed, setIsListed] = useState(false);
  const [showOnline, setShowOnline] = useState(false);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [myCheckins, setMyCheckins] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const timeZone = profile?.time_zone ?? getBrowserTimeZone();
  const recentDays = useMemo(
    () => getRecentCommunityDays(timeZone),
    [timeZone],
  );
  const recentDaySet = useMemo(() => new Set(recentDays), [recentDays]);
  const recentCheckinCount = myCheckins.filter((day) =>
    recentDaySet.has(day),
  ).length;
  const checkedInToday = myCheckins.includes(recentDays[0] ?? "");

  const refreshBoard = useCallback(async () => {
    const client = createClient();
    const response = await client.rpc("get_community_leaderboard");
    if (response.error) throw response.error;
    const data = response.data as unknown as CommunityMember[] | null;
    setMembers(data ?? []);
  }, []);

  const refreshCheckins = useCallback(async () => {
    if (!userId) return;
    const client = createClient();
    const response = await client
      .from("community_checkins")
      .select("checkin_day")
      .eq("user_id", userId)
      .order("checkin_day", { ascending: false });
    if (response.error) throw response.error;
    const data = response.data as unknown as { checkin_day: string }[] | null;
    setMyCheckins((data ?? []).map((item) => item.checkin_day));
  }, [userId]);

  const reload = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      const client = createClient();
      const [profileResult] = await Promise.all([
        client
          .from("community_profiles")
          .select("user_id, handle, time_zone, is_listed, show_online")
          .eq("user_id", userId)
          .maybeSingle(),
        refreshBoard(),
        refreshCheckins(),
      ]);
      if (profileResult.error) throw profileResult.error;
      const profileData: unknown = profileResult.data;
      const nextProfile = parseCommunityProfile(profileData);
      setProfile(nextProfile);
      if (nextProfile) {
        setHandle(nextProfile.handle);
        setIsListed(nextProfile.is_listed);
        setShowOnline(nextProfile.show_online);
      }
    } catch (loadError) {
      setError(getCommunityErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [refreshBoard, refreshCheckins, userId]);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setProfile(null);
    setHandle("");
    setIsListed(false);
    setShowOnline(false);
    setMembers([]);
    setMyCheckins([]);
    void reload();
    const refreshTimer = window.setInterval(() => {
      void refreshBoard().catch(() => {
        // Preserve the last successfully loaded board during brief outages.
      });
    }, 30_000);
    return () => {
      window.clearInterval(refreshTimer);
    };
  }, [refreshBoard, reload, userId]);

  useEffect(() => {
    if (!userId || !profile?.is_listed || !profile.show_online) return;
    let active = true;
    const touchPresence = async () => {
      const { error: presenceError } = await createClient().rpc(
        "touch_community_presence",
      );
      if (active && presenceError) {
        setError(
          "Your online indicator couldn’t be updated. Your sharing settings haven’t changed.",
        );
      }
    };
    void touchPresence();
    const timer = window.setInterval(() => {
      void touchPresence();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [profile?.is_listed, profile?.show_online, userId]);

  async function saveProfile(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedHandle = normalizeCommunityHandle(handle);
    if (!isValidCommunityHandle(normalizedHandle)) {
      setError("Use 3–20 letters, numbers, or underscores for your nickname.");
      return;
    }
    if (!userId) {
      setError("Sign in before joining the community.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const client = createClient();
      const profileValues = {
        handle: normalizedHandle,
        time_zone: getBrowserTimeZone(),
        is_listed: true,
        show_online: showOnline,
      };
      const { error: saveError } = profile
        ? await client
            .from("community_profiles")
            .update(profileValues)
            .eq("user_id", userId)
        : await client.from("community_profiles").insert({
            user_id: userId,
            ...profileValues,
          });
      if (saveError) throw saveError;
      const { error: presenceError } = await client.rpc(
        "touch_community_presence",
      );
      setIsListed(true);
      setNotice(
        profile?.is_listed
          ? "Your sharing settings are saved."
          : "You’re on the community board. You can hide your profile anytime.",
      );
      await reload();
      if (presenceError && showOnline) {
        setError(
          "Your profile is saved, but online status could not start yet. You can still use the board.",
        );
      }
    } catch (saveError) {
      setError(friendlyCommunityError(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function leaveCommunity() {
    if (!userId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { error: updateError } = await createClient()
        .from("community_profiles")
        .update({ is_listed: false, show_online: false })
        .eq("user_id", userId);
      if (updateError) throw updateError;
      await createClient().rpc("touch_community_presence");
      setIsListed(false);
      setShowOnline(false);
      setNotice(
        "Your profile is hidden from the board. Your check-in history stays private to you.",
      );
      await reload();
    } catch (saveError) {
      setError(friendlyCommunityError(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function removeProfile() {
    if (!userId) return;
    if (
      !window.confirm(
        "Remove your community profile and delete your community check-ins? Your financial workspace will not be affected.",
      )
    )
      return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { error: deleteError } = await createClient()
        .from("community_profiles")
        .delete()
        .eq("user_id", userId);
      if (deleteError) throw deleteError;
      setProfile(null);
      setHandle("");
      setIsListed(false);
      setShowOnline(false);
      setMyCheckins([]);
      setNotice("Your community profile and check-ins have been deleted.");
      await refreshBoard();
    } catch (deleteError) {
      setError(friendlyCommunityError(deleteError));
    } finally {
      setSaving(false);
    }
  }

  async function checkIn() {
    if (!userId || !isListed) return;
    setCheckingIn(true);
    setError(null);
    setNotice(null);
    try {
      const client = createClient();
      const response = await client.rpc("record_community_checkin");
      if (response.error) throw response.error;
      const didCheckIn = response.data as unknown as boolean;
      setNotice(
        didCheckIn
          ? "You’re checked in for today. One day at a time adds up."
          : "You’ve already checked in today. Come back tomorrow.",
      );
      await Promise.all([refreshBoard(), refreshCheckins()]);
    } catch (checkinError) {
      setError(friendlyCommunityError(checkinError));
    } finally {
      setCheckingIn(false);
    }
  }

  if (auth.status === "loading")
    return <LoadingState label="Checking your account…" />;

  if (auth.status !== "signed-in") {
    return (
      <section className="community-signin app-card">
        <span className="community-illustration" aria-hidden="true">
          ◉
        </span>
        <p className="eyebrow">Your money journey, your choice</p>
        <h2>Join the community</h2>
        <p>
          Sign in to see weekly check-ins and choose whether to share a nickname
          or your online status. Your financial details stay private.
        </p>
        <Link className="button button-primary" href="/auth">
          Sign in or create an account
        </Link>
      </section>
    );
  }

  if (loading) return <LoadingState label="Loading your community board…" />;

  return (
    <div className="community-page-content">
      <section className="community-hero app-card">
        <div>
          <p className="eyebrow">Small steps, together</p>
          <h2>A little consistency goes a long way.</h2>
          <p>
            Check in when you review your plan. Compare habits—not balances,
            income, or how often you open the app.
          </p>
        </div>
        <div
          className="community-hero-stat"
          aria-label="Weekly check-in progress"
        >
          <strong>
            {recentCheckinCount}
            <span>/7</span>
          </strong>
          <small>days checked in</small>
          <div className="community-progress-track" aria-hidden="true">
            <span
              style={{ width: `${String((recentCheckinCount / 7) * 100)}%` }}
            />
          </div>
        </div>
      </section>

      {error && (
        <p className="community-message is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="community-message" role="status">
          {notice}
        </p>
      )}

      <div className="community-columns">
        <section
          className="community-settings app-card"
          aria-labelledby="community-profile-heading"
        >
          <p className="eyebrow">Your profile</p>
          <h2 id="community-profile-heading">
            {profile?.is_listed
              ? "Your community profile"
              : "Join the community"}
          </h2>
          <p className="community-section-copy">
            {profile?.is_listed
              ? "Your nickname and weekly check-in count appear to signed-in members. Your accounts, transactions, budgets, and dollar amounts stay private."
              : "Choose a nickname, then join to share it with your weekly check-in count. Your accounts, transactions, budgets, and dollar amounts stay private."}
          </p>
          <form
            onSubmit={(event) => {
              void saveProfile(event);
            }}
          >
            <label className="community-field">
              Public nickname
              <span className="community-handle-input">
                <span aria-hidden="true">@</span>
                <input
                  autoComplete="nickname"
                  maxLength={20}
                  value={handle}
                  onChange={(event) => {
                    setHandle(event.target.value);
                  }}
                  placeholder="your_name"
                  aria-describedby="community-handle-help"
                />
              </span>
            </label>
            <small id="community-handle-help" className="community-field-help">
              3–20 letters, numbers, or underscores. Your email and real name
              stay private.
            </small>
            <label className="community-option">
              <input
                type="checkbox"
                checked={showOnline}
                onChange={(event) => {
                  setShowOnline(event.target.checked);
                }}
              />
              <span>
                <strong>Show when I’m online</strong>
                <small>
                  Optional. Others can see “Online” while you’re active here; it
                  clears within about 90 seconds.
                </small>
              </span>
            </label>
            {!profile?.is_listed && (
              <p className="community-optin-note">
                Joining shows your nickname and how many days you reviewed your
                plan this week. It never shows your money.
              </p>
            )}
            <div className="community-form-actions">
              <button
                className="button button-primary"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Saving…"
                  : profile?.is_listed
                    ? "Save changes"
                    : "Join community"}
              </button>
              {profile?.is_listed && (
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    void leaveCommunity();
                  }}
                >
                  Hide my profile
                </button>
              )}
            </div>
          </form>
          {profile && (
            <button
              className="community-delete-link"
              type="button"
              disabled={saving}
              onClick={() => {
                void removeProfile();
              }}
            >
              Delete profile and check-ins
            </button>
          )}
        </section>

        <div className="community-board-column">
          <section
            className="community-checkin-card app-card"
            aria-labelledby="community-checkin-heading"
          >
            <div className="community-card-heading">
              <div>
                <p className="eyebrow">Today</p>
                <h2 id="community-checkin-heading">
                  Did you review your plan?
                </h2>
              </div>
              <span className="community-checkin-mark" aria-hidden="true">
                ✓
              </span>
            </div>
            {profile?.is_listed ? (
              <>
                <p>
                  Mark one check-in for today. You can check in once each day;
                  logging in more won’t add points.
                </p>
                <button
                  className="button button-primary community-checkin-button"
                  type="button"
                  disabled={checkingIn || checkedInToday}
                  onClick={() => {
                    void checkIn();
                  }}
                >
                  {checkingIn
                    ? "Saving check-in…"
                    : checkedInToday
                      ? "Checked in today"
                      : "Mark today’s check-in"}
                </button>
              </>
            ) : (
              <p>
                Choose to share your check-in days to join the weekly board.
              </p>
            )}
          </section>

          <section
            className="community-leaderboard app-card"
            aria-labelledby="community-board-heading"
          >
            <div className="community-card-heading">
              <div>
                <p className="eyebrow">The last 7 days</p>
                <h2 id="community-board-heading">Community board</h2>
              </div>
              <span className="community-member-count">
                {members.length} {members.length === 1 ? "member" : "members"}
              </span>
            </div>
            <p className="community-section-copy">
              Ranked by days checked in—not money saved. One check-in per day,
              with ties sharing the same score. Check-ins are self-reported.
            </p>
            {members.length > 0 ? (
              <ol className="community-member-list">
                {members.map((member, index) => {
                  const rank =
                    index > 0 &&
                    members[index - 1]?.checkin_days === member.checkin_days
                      ? index
                      : index + 1;
                  return (
                    <li className="community-member" key={member.handle}>
                      <span
                        className="community-rank"
                        aria-label={`Rank ${String(rank)}`}
                      >
                        {rank.toString().padStart(2, "0")}
                      </span>
                      <div className="community-member-main">
                        <strong>@{member.handle}</strong>
                        <div
                          className="community-member-progress"
                          aria-label={`${String(member.checkin_days)} of 7 days checked in`}
                        >
                          <span
                            style={{
                              width: `${String((member.checkin_days / 7) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                      <span className="community-member-score">
                        {member.is_online && (
                          <span className="community-online-indicator">
                            <i aria-hidden="true" /> Online
                          </span>
                        )}
                        <strong>{member.checkin_days}/7 days</strong>
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <div className="community-empty-state">
                <span aria-hidden="true">✦</span>
                <strong>Be the first to join.</strong>
                <p>Your name stays private until you choose to appear here.</p>
              </div>
            )}
            <p className="community-board-footnote">
              Your profile is optional. You can hide or delete it whenever you
              like.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
