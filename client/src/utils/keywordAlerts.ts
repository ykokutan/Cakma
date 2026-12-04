export function normalizeKeywordAlerts(keywords: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of keywords) {
    const clean = String(raw || '').trim().slice(0, 48);
    if (clean.length < 2) continue;
    const key = clean.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 30) break;
  }
  return result;
}

export function findMatchedKeywords(content: string | undefined, keywords: string[]): string[] {
  const text = String(content || '').trim();
  if (!text || !Array.isArray(keywords) || keywords.length === 0) return [];
  const lower = text.toLocaleLowerCase('tr-TR');
  const matched: string[] = [];
  for (const kw of keywords) {
    const clean = String(kw || '').trim();
    if (clean.length < 2) continue;
    if (lower.includes(clean.toLocaleLowerCase('tr-TR'))) {
      matched.push(clean);
    }
  }
  return matched;
}
