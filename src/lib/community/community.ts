export type CommunityMember = Readonly<{
  handle: string;
  checkin_days: number;
  is_online: boolean;
}>;

export type CommunityProfile = Readonly<{
  user_id: string;
  handle: string;
  time_zone: string;
  is_listed: boolean;
  show_online: boolean;
}>;

export function normalizeCommunityHandle(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export function isValidCommunityHandle(value: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(normalizeCommunityHandle(value));
}

export function getRecentCommunityDays(
  timeZone: string,
  count = 7,
  now = new Date(),
): string[] {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  }
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const today = new Date(
    Date.UTC(value("year"), value("month") - 1, value("day")),
  );
  return Array.from({ length: Math.max(0, count) }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - index);
    return date.toISOString().slice(0, 10);
  });
}

export function getBrowserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}
