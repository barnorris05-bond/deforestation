export interface SnapshotItem { key: string; value: string }

export function diffSnapshots(base: SnapshotItem[], head: SnapshotItem[]) {
  const before = new Map(base.map((i) => [i.key, i.value]));
  const after = new Map(head.map((i) => [i.key, i.value]));
  return {
    added: [...after].filter(([k]) => !before.has(k)).map(([key, value]) => ({ key, value })),
    removed: [...before].filter(([k]) => !after.has(k)).map(([key, value]) => ({ key, value })),
    changed: [...after]
      .filter(([k, v]) => before.has(k) && before.get(k) !== v)
      .map(([key, value]) => ({ key, value, previous: before.get(key)! })),
  };
}
