export const COMMUNITY_ANIMALS = [
  { id: "fox", label: "Fox", emoji: "🦊" },
  { id: "cat", label: "Cat", emoji: "🐱" },
  { id: "dog", label: "Dog", emoji: "🐶" },
  { id: "owl", label: "Owl", emoji: "🦉" },
  { id: "bear", label: "Bear", emoji: "🐻" },
  { id: "rabbit", label: "Rabbit", emoji: "🐰" },
  { id: "turtle", label: "Turtle", emoji: "🐢" },
  { id: "penguin", label: "Penguin", emoji: "🐧" },
  { id: "lion", label: "Lion", emoji: "🦁" },
  { id: "tiger", label: "Tiger", emoji: "🐯" },
  { id: "elephant", label: "Elephant", emoji: "🐘" },
  { id: "giraffe", label: "Giraffe", emoji: "🦒" },
  { id: "monkey", label: "Monkey", emoji: "🐵" },
  { id: "panda", label: "Panda", emoji: "🐼" },
  { id: "koala", label: "Koala", emoji: "🐨" },
  { id: "deer", label: "Deer", emoji: "🦌" },
  { id: "wolf", label: "Wolf", emoji: "🐺" },
  { id: "frog", label: "Frog", emoji: "🐸" },
  { id: "dolphin", label: "Dolphin", emoji: "🐬" },
  { id: "whale", label: "Whale", emoji: "🐳" },
  { id: "hedgehog", label: "Hedgehog", emoji: "🦔" },
  { id: "raccoon", label: "Raccoon", emoji: "🦝" },
  { id: "otter", label: "Otter", emoji: "🦦" },
  { id: "parrot", label: "Parrot", emoji: "🦜" },
] as const;

export type CommunityAnimal = (typeof COMMUNITY_ANIMALS)[number]["id"];

export function isCommunityAnimal(value: unknown): value is CommunityAnimal {
  return COMMUNITY_ANIMALS.some((animal) => animal.id === value);
}

export function getCommunityAnimal(value: string) {
  return (
    COMMUNITY_ANIMALS.find((animal) => animal.id === value) ??
    COMMUNITY_ANIMALS[0]
  );
}

export type CommunityMember = Readonly<{
  handle: string;
  avatar_animal: CommunityAnimal;
  engaged_days: number;
  active_days: number;
  plan_days: number;
  recorded_days: number;
  presence_shared: boolean;
  is_online: boolean;
}>;

export type CommunityProfile = Readonly<{
  user_id: string;
  handle: string;
  avatar_animal: CommunityAnimal;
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
