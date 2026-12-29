import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

function key(): Buffer {
  const hex = process.env.ENCRYPTION_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex) || /^0+$/.test(hex)) throw new Error("ENCRYPTION_KEY must be 64 random hex characters");
  return Buffer.from(hex, "hex");
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(payload: string): string {
  const raw = Buffer.from(payload, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");
export const token = (prefix: string): string => `${prefix}_${randomBytes(32).toString("base64url")}`;

export function webhookSecret(workspaceId: string): string {
  const master = process.env.WEBHOOK_MASTER_SECRET;
  if (!master || master.length < 32) throw new Error("WEBHOOK_MASTER_SECRET is too short");
  return createHmac("sha256", master).update(workspaceId).digest("hex");
}
