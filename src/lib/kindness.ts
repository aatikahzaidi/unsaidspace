// Lightweight kindness filter — blocks obviously mean / slur-ish comments.
// Not perfect, but enough to nudge people. Matches whole words, case-insensitive,
// tolerates basic letter-spacing like "f u c k".

const BLOCKED = [
  // profanity / insults
  "fuck", "shit", "bitch", "bastard", "asshole", "dick", "cunt", "slut", "whore",
  "piss", "crap", "damn", "douche", "prick", "wanker",
  // mean labels
  "loser", "ugly", "stupid", "idiot", "dumb", "moron", "retard", "retarded",
  "freak", "weirdo", "trash", "worthless", "pathetic", "useless", "fat",
  // slurs (common ones)
  "nigger", "nigga", "faggot", "fag", "tranny", "kike", "chink", "spic", "dyke",
  // self-harm directed
  "kys", "kill yourself", "go die",
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const PATTERNS = BLOCKED.map((w) => {
  const spaced = w.split("").map(escape).join("\\s*[\\W_]?\\s*");
  return new RegExp(`(^|[^a-z])${spaced}([^a-z]|$)`, "i");
});

export function isMean(text: string): boolean {
  const t = text.toLowerCase();
  return PATTERNS.some((re) => re.test(t));
}
