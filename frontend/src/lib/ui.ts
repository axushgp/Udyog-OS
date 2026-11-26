import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export type Tone = "broken" | "kept" | "amber" | "unknown";

export const possessive = (name: string) => name + (name.endsWith("s") ? "'" : "'s");

export const toneText: Record<Tone, string> = {
  broken: "text-broken",
  kept: "text-kept",
  amber: "text-amber",
  unknown: "text-unknown",
};
export const toneBg: Record<Tone, string> = {
  broken: "bg-broken",
  kept: "bg-kept",
  amber: "bg-amber",
  unknown: "bg-unknown",
};
export const toneSoft: Record<Tone, string> = {
  broken: "bg-broken-soft text-broken",
  kept: "bg-kept-soft text-kept",
  amber: "bg-amber-soft text-amber",
  unknown: "bg-unknown-soft text-muted",
};

/** Only http(s), tel: and mailto: links leave the app. */
export const safeUrl = (url?: string | null) => (url && /^(https?:\/\/|tel:|mailto:)/.test(url) ? url : undefined);

/** Split text around marks so they can be highlighted; never inserts HTML. */
export function splitMarks(text: string, marks: string[]): { text: string; mark: boolean }[] {
  const words = [...new Set(marks.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!words.length) return [{ text, mark: false }];
  const re = new RegExp("(" + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
  return text.split(re).filter((p) => p !== "").map((p) => ({ text: p, mark: words.some((w) => w.toLowerCase() === p.toLowerCase()) }));
}

export function excerpt(text: string, evidence = "", limit = 320): string {
  if (text.length <= limit) return text;
  const at = Math.max(0, text.toLowerCase().indexOf(evidence.toLowerCase()));
  const start = Math.max(0, Math.min(at - limit / 3, text.length - limit));
  return (start ? "…" : "") + text.slice(start, start + limit).trim() + (start + limit < text.length ? "…" : "");
}
