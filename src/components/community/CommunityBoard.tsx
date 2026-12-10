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
  COMMUNITY_ANIMALS,
  getBrowserTimeZone,
  getCommunityAnimal,
  getCommunityDailyPrompt,
  getRecentCommunityDays,
  isCommunityAnimal,
  isValidCommunityHandle,
  normalizeCommunityHandle,
  type CommunityAnimal,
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
      /community_profiles|community_checkins|community_presence|avatar_animal|schema cache/i.test(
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
      /community_profiles|community_checkins|community_presence|avatar_animal|schema cache/i.test(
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
    !isCommunityAnimal(row.avatar_animal) ||
    typeof row.time_zone !== "string" ||
    typeof row.is_listed !== "boolean" ||
    typeof row.show_online !== "boolean"
  )
    return null;
  return {
    user_id: row.user_id,
    handle: row.handle,
    avatar_animal: row.avatar_animal,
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
  const [avatarAnimal, setAvatarAnimal] = useState<CommunityAnimal>("fox");
  const [isListed, setIsListed] = useState(false);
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
  const checkedInToday = myCheckins.includes(recentDays[0] ?? "");
  const dailyPrompt = getCommunityDailyPrompt(recentDays[0] ?? "");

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
          .select(
            "user_id, handle, avatar_animal, time_zone, is_listed, show_online",
          )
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
        setAvatarAnimal(nextProfile.avatar_animal);
        setIsListed(nextProfile.is_listed);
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
    setAvatarAnimal("fox");
    setIsListed(false);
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

  async function saveProfile(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedHandle =
      profile?.handle ?? normalizeCommunityHandle(handle);
    if (!profile && !isValidCommunityHandle(normalizedHandle)) {
      setError("Use 3–20 letters, numbers, or underscores for your nickname.");
      return;
    }
    if (!isCommunityAnimal(avatarAnimal)) {
      setError("Choose one of the available animal profiles.");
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
        avatar_animal: avatarAnimal,
        time_zone: getBrowserTimeZone(),
        is_listed: true,
        show_online: true,
      };
      const { error: saveError } = profile
        ? await client
            .from("community_profiles")
            .update(profileValues)
            .eq("user_id", userId)
        : await client.from("community_profiles").insert({
            user_id: userId,
            handle: normalizedHandle,
            ...profileValues,
          });
      if (saveError) throw saveError;
      const { error: presenceError } = await client.rpc(
        "touch_community_presence",
      );
      setIsListed(true);
      setNotice(profile?.is_listed ? "Settings saved." : null);
      await reload();
      if (presenceError) {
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
      setNotice("Profile hidden.");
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
      setAvatarAnimal("fox");
      setIsListed(false);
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
      setNotice(null);
      await Promise.all([refreshBoard(), refreshCheckins()]);
    } catch (checkinError) {
      setError(friendlyCommunityError(checkinError));
    } finally {
      setCheckingIn(false);
    }
  }

  function renderProfileForm() {
    return (
      <>
        <form
          onSubmit={(event) => {
            void saveProfile(event);
          }}
        >
          <label className="community-field">
            Public nickname
            {profile ? (
              <strong className="community-fixed-handle">
                @{profile.handle}
              </strong>
            ) : (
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
            )}
          </label>
          <small id="community-handle-help" className="community-field-help">
            {profile
              ? "Your nickname is fixed after joining."
              : "Choose 3–20 letters, numbers, or underscores."}
          </small>
          <fieldset className="community-animal-picker">
            <legend>Choose your animal</legend>
            <div className="community-animal-options">
              {COMMUNITY_ANIMALS.map((animal) => (
                <button
                  aria-label={animal.label}
                  aria-pressed={avatarAnimal === animal.id}
                  className="community-animal-choice"
                  key={animal.id}
                  onClick={() => {
                    setAvatarAnimal(animal.id);
                  }}
                  type="button"
                >
                  <span aria-hidden="true">{animal.emoji}</span>
                  <small>{animal.label}</small>
                </button>
              ))}
            </div>
          </fieldset>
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
                  : profile
                    ? "Rejoin board"
                    : "Join board"}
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
      </>
    );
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
          Sign in to see the weekly board. Your financial details stay private.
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

      <div className="community-main">
        {profile?.is_listed && (
          <section
            className="community-checkin-card app-card"
            aria-labelledby="community-checkin-heading"
          >
            <div className="community-checkin-content">
              <p className="eyebrow">TODAY’S MONEY MOMENT</p>
              <h2 id="community-checkin-heading">
                {checkedInToday
                  ? "Nice—you made time for your money today."
                  : "Take one minute for your plan."}
              </h2>
              <p>
                {checkedInToday
                  ? "Your check-in is saved. Money details stay private."
                  : dailyPrompt}
              </p>
            </div>
            <div className="community-checkin-actions">
              <Link className="button button-secondary" href="/plan">
                Open my plan
              </Link>
              <button
                className="button button-primary community-checkin-button"
                type="button"
                disabled={checkingIn || checkedInToday}
                onClick={() => {
                  void checkIn();
                }}
              >
                {checkingIn
                  ? "Saving…"
                  : checkedInToday
                    ? "Done for today"
                    : "I reviewed my plan"}
              </button>
            </div>
          </section>
        )}

        {!profile?.is_listed && (
          <details className="community-settings-disclosure" open>
            <summary>Join the community board</summary>
            <section
              className="community-settings app-card"
              aria-labelledby="community-profile-heading"
            >
              <h2 id="community-profile-heading">Choose a nickname</h2>
              <p className="community-section-copy">
                Your nickname, animal, and Online/Offline status appear here.
                Your money and exact dates stay private.
              </p>
              {renderProfileForm()}
            </section>
          </details>
        )}

        <section
          className="community-leaderboard app-card"
          aria-labelledby="community-board-heading"
        >
          <div className="community-card-heading">
            <h2 id="community-board-heading">This week’s board</h2>
            <span className="community-member-count">
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </div>
          <p className="community-section-copy">
            Plan reviews count—not purchases or sign-ins.
          </p>
          {members.length > 0 ? (
            <ol className="community-member-list">
              {members.map((member, index) => {
                const rank =
                  index > 0 &&
                  members[index - 1]?.checkin_days === member.checkin_days
                    ? index
                    : index + 1;
                const animal = getCommunityAnimal(member.avatar_animal);
                return (
                  <li className="community-member" key={member.handle}>
                    <span
                      className="community-rank"
                      aria-label={`Rank ${String(rank)}`}
                    >
                      {rank.toString().padStart(2, "0")}
                    </span>
                    <span
                      className="community-member-avatar"
                      role="img"
                      aria-label={`${animal.label} avatar`}
                    >
                      {animal.emoji}
                    </span>
                    <div className="community-member-main">
                      <strong>@{member.handle}</strong>
                    </div>
                    <span className="community-member-score">
                      <span
                        className={`community-online-indicator ${member.presence_shared ? (member.is_online ? "is-online" : "is-offline") : "is-hidden"}`}
                      >
                        <i aria-hidden="true" />
                        {member.presence_shared
                          ? member.is_online
                            ? "Online"
                            : "Offline"
                          : "Hidden"}
                      </span>
                      <strong>
                        {member.checkin_days}{" "}
                        {member.checkin_days === 1 ? "review" : "reviews"}
                      </strong>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="community-empty-state">
              <strong>No one’s checked in yet.</strong>
              <p>Your weekly check-ins will show up here.</p>
            </div>
          )}
        </section>

        {profile?.is_listed && (
          <details className="community-settings-disclosure">
            <summary>Sharing settings</summary>
            <section
              className="community-settings app-card"
              aria-labelledby="community-profile-heading"
            >
              <h2 id="community-profile-heading">Your profile</h2>
              <p className="community-section-copy">
                Your nickname, animal, and Online/Offline status are public.
                Money and exact dates stay private.
              </p>
              {renderProfileForm()}
            </section>
          </details>
        )}
      </div>
    </div>
  );
}
