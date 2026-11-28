import { toBase64 } from "@/api/care/lab-reports.api";
import { apiRequest } from "@/api/client";
import { z } from "zod";

/** Paper register import (AI add-on): a photo of the register page is read into rows the desk checks. */
const rowSchema = z.object({
  index: z.number(),
  name: z.string(),
  phone: z.string(),
  phoneValid: z.boolean(),
  age: z.number().nullable(),
  gender: z.enum(["male", "female", "other"]).nullable(),
  lastVisit: z.string().nullable(),
  note: z.string().nullable(),
  existing: z.object({ id: z.string(), name: z.string() }).nullable(),
  issues: z.array(z.string()),
});
export type RegisterRow = z.infer<typeof rowSchema>;

export const REGISTER_FILE_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];
export const MAX_REGISTER_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 100;

export async function readRegisterPage(file: File) {
  return apiRequest(
    {
      url: "/patients/import/read",
      method: "POST",
      data: { mimeType: file.type, dataBase64: await toBase64(file) },
      timeout: 120_000,
    },
    z.object({ rows: z.array(rowSchema) }),
  );
}

export type ImportRow = {
  name: string;
  phone: string;
  age?: number | null;
  gender?: "male" | "female" | "other" | null;
  guardianName?: string | null;
};

export function saveRegisterRows(rows: ImportRow[]) {
  return apiRequest(
    {
      url: "/patients/import",
      method: "POST",
      data: { rows },
      timeout: 120_000,
    },
    z.object({
      ok: z.literal(true),
      created: z.number(),
      existing: z.number(),
      failed: z.array(
        z.object({ index: z.number(), name: z.string(), error: z.string() }),
      ),
    }),
  );
}
