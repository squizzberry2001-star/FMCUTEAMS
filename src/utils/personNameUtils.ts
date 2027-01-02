/**
 * Lightweight zero-dependency person-name matching helpers.
 * Extracted from masterStoresData.ts so components/services that only compare
 * personnel names do not need to import the 17,000-line store catalog.
 */

export function normalizePersonName(name?: string | null): string {
  return String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTokenInitialOrAbbrevMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length <= 4 && b.startsWith(a)) return true;
  if (b.length <= 4 && a.startsWith(b)) return true;
  return false;
}

export function isSamePersonName(nameA?: string | null, nameB?: string | null): boolean {
  const normA = normalizePersonName(nameA);
  const normB = normalizePersonName(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.includes(normB) || normB.includes(normA)) return true;

  const allTokensA = normA.split(' ').filter(Boolean);
  const allTokensB = normB.split(' ').filter(Boolean);

  const tokensA = allTokensA.filter((t) => t.length >= 3);
  const tokensB = allTokensB.filter((t) => t.length >= 3);
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    if (tokensA[0] === tokensB[0] && tokensA[1] === tokensB[1]) return true;
    if (tokensA[0] === tokensB[0]) {
      let matches = 0;
      for (const t of tokensA) {
        if (tokensB.includes(t)) matches++;
      }
      if (matches >= 2) return true;
    }
  }

  if (allTokensA.length >= 2 && allTokensB.length >= 2) {
    const firstMatch = isTokenInitialOrAbbrevMatch(allTokensA[0], allTokensB[0]);
    if (firstMatch) {
      const restA = allTokensA.slice(1);
      const restB = allTokensB.slice(1);
      const hasStrongRestMatch = restA.some((ta) =>
        restB.some((tb) => ta === tb && ta.length >= 4)
      );
      if (hasStrongRestMatch) return true;

      if (allTokensA[0] === allTokensB[0] && allTokensA[0].length >= 4) {
        const hasInitialSecond = restA.some((ta) =>
          restB.some((tb) => isTokenInitialOrAbbrevMatch(ta, tb))
        );
        if (hasInitialSecond) return true;
      }
    }
  }

  return false;
}
