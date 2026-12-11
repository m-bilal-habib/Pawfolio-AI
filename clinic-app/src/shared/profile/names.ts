/** Lower-case, accent-free, punctuation-free, single-spaced. Urdu letters are kept. */
export const normName = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9؀-ۿ ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 1 means the same name after normalising; 0 means nothing in common. Tolerates spelling slips ("Bruno" and "Bruna"). */
export function nameSimilarity(a: string, b: string): number {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

export type SpeciesGuess = "dog" | "cat" | "bird" | "rabbit" | "other";

/** Maps what was said ("puppy", "kitty", "parrot") to a species. Unknown words give "other". */
export function guessSpecies(text?: string | null): SpeciesGuess | undefined {
  const t = (text ?? "").toLowerCase();
  if (!t.trim()) return undefined;
  if (/\b(dog|puppy|pup|canine|labrador|german shepherd|husky|pug|beagle|rottweiler|bulldog)\b/.test(t)) return "dog";
  if (/\b(cat|kitten|kitty|feline|persian|siamese|tabby)\b/.test(t)) return "cat";
  if (/\b(bird|parrot|budgie|cockatiel|pigeon|hen|chicken|macaw)\b/.test(t)) return "bird";
  if (/\b(rabbit|bunny|hare)\b/.test(t)) return "rabbit";
  return "other";
}
