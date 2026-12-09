# moni2go Community v1

## Product boundary

Community is an optional, signed-in feature for sharing small planning habits.
It is not a social feed and it never reads or publishes financial workspace
records.

## What members see

- A public nickname chosen by the member.
- The number of days with a plan check-in in the rolling last seven days.
- A temporary “Online” indicator when the member explicitly enables it and
  keeps the Community page open.

The board does not show exact check-in dates, login counts, account names,
transactions, budgets, income, balances, goal amounts, email addresses, or real
names. It contains no chat, search, follows, or direct messages in v1.

## Participation

- Community profiles are off by default.
- A member opts in by choosing a nickname and pressing “Join community.” The
  form states that this shares only the nickname and weekly check-in count with
  signed-in community members.
- Online status is a separate optional control and is off by default.
- A member may hide their profile at any time or delete their profile and
  check-ins without affecting their financial workspace.
- A check-in is an explicit “I reviewed my plan” action, limited by the server
  to one per local calendar day. Opening the app repeatedly does not earn more
  points.
- Ranking is based only on check-in days in the last seven days. Ties share a
  score. No dollar-based comparison is used.

## Data isolation

`community_profiles`, `community_checkins`, and `community_presence` are
separate from `financial_workspaces`. Row Level Security makes profile and
check-in rows owner-only. A narrow authenticated RPC returns only nickname,
check-in-day count, and a short-lived online boolean for opted-in members. It
does not return user IDs, timestamps, or financial fields.

Presence uses one heartbeat row per member. A row is only presented as online
for 90 seconds after the last heartbeat, and the client stops heartbeats when
the sharing option is off or the page closes. Heartbeats are rate-limited and
do not create a visit history.

## Release checklist

1. Apply `supabase/migrations/202612090001_private_community.sql` after the
   existing auth/workspace migration.
2. Verify the migration with two authenticated users: each can read only their
   own profile/check-ins, and the leaderboard returns only opted-in aggregate
   fields.
3. Confirm opt-out removes a member from the board and deletion cascades only
   community data.
4. Update the public Privacy page before enabling production participation.
5. Run typecheck, lint, unit/component tests, formatting, production build,
   browser tests, and accessibility checks.
