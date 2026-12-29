import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";

export type Row = Record<string, string | number | boolean | null>;
export type Format = "csv" | "parquet" | "duckdb";

export function csvCell(value: Row[string]): string {
  let text = value === null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Row[], columns: string[]): string {
  return [columns.map(csvCell), ...rows.map((r) => columns.map((c) => csvCell(r[c] ?? null)))]
    .map((line) => line.join(","))
    .join("\r\n");
}

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

export async function writeExport(rows: Row[], columns: string[], format: Format, target: string) {
  await mkdir(path.dirname(target), { recursive: true });
  if (format === "csv") return writeFile(target, toCsv(rows, columns), "utf8");
  const source = `${target}.json`;
  await writeFile(source, JSON.stringify(rows), "utf8");
  const instance = await DuckDBInstance.create(format === "duckdb" ? target : ":memory:");
  const connection = await instance.connect();
  try {
    const select = `SELECT * FROM read_json_auto(${quote(source)}, format = 'array')`;
    await connection.run(
      format === "duckdb" ? `CREATE TABLE export AS ${select}` : `COPY (${select}) TO ${quote(target)} (FORMAT PARQUET)`,
    );
  } finally {
    connection.closeSync();
    instance.closeSync();
    await unlink(source);
  }
}
