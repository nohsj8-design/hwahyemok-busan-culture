// In-memory activity counts: one page visit, including character changes.
export function createVisit() {
  const counts = { drawings: 0, recordings: 0, wishes: 0, laps: 0 };
  const seen = { drawings: new Set(), recordings: new Set() };
  return {
    add(kind, id) {
      if (!Object.hasOwn(counts, kind)) return;
      if (seen[kind] && id != null) {
        if (seen[kind].has(id)) return;
        seen[kind].add(id);
      }
      counts[kind]++;
    },
    summary: () => ({ ...counts }),
  };
}
export function josa(word, pair = '을/를') {
  const [withBatchim, withoutBatchim] = pair.split('/');
  const code = String(word).trim().charCodeAt(String(word).trim().length - 1);
  return word + (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0 ? withBatchim : withoutBatchim);
}
