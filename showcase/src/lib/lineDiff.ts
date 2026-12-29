export interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
}

/** Line diff that trims the common prefix and suffix and marks the middle as removed then added. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }
  const out: DiffLine[] = [];
  for (let i = 0; i < start; i += 1) out.push({ kind: "same", text: a[i] });
  for (let i = start; i <= endA; i += 1) out.push({ kind: "del", text: a[i] });
  for (let i = start; i <= endB; i += 1) out.push({ kind: "add", text: b[i] });
  for (let i = endA + 1; i < a.length; i += 1) out.push({ kind: "same", text: a[i] });
  return out;
}

export function diffStats(lines: readonly DiffLine[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.kind === "add") added += 1;
    else if (line.kind === "del") removed += 1;
  }
  return { added, removed };
}
