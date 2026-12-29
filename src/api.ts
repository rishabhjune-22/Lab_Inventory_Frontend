const BASE = "/api/portal/v1/";
let csrf = "";
export function setCsrf(value: string) {
  csrf = value;
}
export function messages(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(messages);
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if ("message" in obj) return messages(obj.message);
    return Object.entries(obj)
      .filter(([k, v]) => !(k === "code" && typeof v === "string"))
      .flatMap(([k, v]) =>
        messages(v).map((m) =>
          k === "detail" || k === "errors" || k === "__all__"
            ? m
            : `${k}: ${m}`,
        ),
      );
  }
  return [String(value)];
}
export class ApiError extends Error {
  constructor(
    public status: number,
    public payload: unknown,
  ) {
    super(messages(payload).join(" ") || "The request failed.");
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(method === "GET" ? {} : { "X-CSRFToken": csrf }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, {
      detail:
        "Connection lost. The outcome is uncertain. Check history before retrying; the original action token will be retained.",
    });
  }
  if (response.status === 204) return undefined as T;
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (response.ok)
      throw new ApiError(method === "GET" ? 502 : 0, {
        detail:
          "Unexpected server response. Check history before retrying; the original action token will be retained.",
      });
    data = { detail: "Unexpected server response." };
  }
  if (!response.ok) {
    if (
      typeof window !== "undefined" &&
      typeof data === "object" &&
      data !== null &&
      (data as { code?: string }).code === "not_authenticated"
    )
      window.dispatchEvent(new Event("portal-session-expired"));
    throw new ApiError(response.status, data);
  }
  return data as T;
}
export function token(): string {
  // getRandomValues works on HTTP LAN pilots as well as secure contexts.
  const a = crypto.getRandomValues(new Uint8Array(16));
  a[6] = (a[6] & 15) | 64;
  a[8] = (a[8] & 63) | 128;
  const s = Array.from(a, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
export function addScan(codes: string, scan: string): string {
  const code = scan.trim().toUpperCase();
  if (!/^TYP-\d{6,12}$/.test(code))
    throw new Error("Scan a shared TYP barcode.");
  return [codes.trim(), code].filter(Boolean).join("\n");
}
export function quantityValid(value: number, available: number) {
  return (
    Number.isInteger(value) &&
    value >= 1 &&
    value <= Math.min(available, 1000000)
  );
}

import type { ExistingComponentDefaults, Values } from "./types";

export function resolveReceiveSelection(
  name: string,
  department: Values[string] | undefined,
  existingComponents: ExistingComponentDefaults[],
  defaults: Values,
  itemTypeStockType?: string,
): Values {
  const normalized = name.trim().toLowerCase();
  const dept = String(department ?? "");
  const match = normalized
    ? existingComponents.find(
        (c) =>
          c.name.trim().toLowerCase() === normalized &&
          String(c.department) === dept,
      )
    : undefined;
  if (match) {
    return {
      category: match.category,
      sub_category: match.sub_category ?? "",
      stock_type: match.stock_type,
      unit: match.unit,
      location: match.location,
    };
  }
  return {
    category: defaults.category ?? "",
    sub_category: defaults.sub_category ?? "",
    stock_type: itemTypeStockType || defaults.stock_type || "reusable",
    unit: defaults.unit ?? "pcs",
    location: defaults.location ?? "Lab store",
  };
}

export function mergeScanIntoCodes(
  existingCodes: string,
  scan: string,
): { codes: string; code: string; itemTotal: number; grandTotal: number } {
  const totals = new Map<string, number>();
  for (const line of existingCodes.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = line
      .trim()
      .toUpperCase()
      .match(/^(TYP-\d{6,12})(?:\s*[X×*]\s*(\d+))?$/);
    if (!m) {
      throw new Error(
        "Correct the existing barcode list before adding a scan.",
      );
    }
    totals.set(m[1], (totals.get(m[1]) || 0) + Number(m[2] || 1));
  }
  const code = scan.trim().toUpperCase();
  addScan("", code);
  totals.set(code, (totals.get(code) || 0) + 1);
  return {
    codes: Array.from(totals, ([id, n]) => `${id} x ${n}`).join("\n"),
    code,
    itemTotal: totals.get(code) || 1,
    grandTotal: Array.from(totals.values()).reduce((a, b) => a + b, 0),
  };
}

export async function apiForm<T>(
  path: string,
  method: "POST" | "PATCH",
  formData: FormData,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "X-CSRFToken": csrf,
      },
      body: formData,
    });
  } catch {
    throw new ApiError(0, {
      detail: "Connection lost while uploading image. Refresh and verify before retrying.",
    });
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = { detail: "Unexpected server response." };
  }
  if (!response.ok) {
    if (
      typeof window !== "undefined" &&
      typeof data === "object" &&
      data !== null &&
      (data as { code?: string }).code === "not_authenticated"
    )
      window.dispatchEvent(new Event("portal-session-expired"));
    throw new ApiError(response.status, data);
  }
  return data as T;
}

export const INSTITUTE_EMAIL_DOMAIN = "iitbhilai.ac.in";

export function isInstituteEmail(raw: string): boolean {
  const email = raw.trim().toLowerCase();
  const parts = email.split("@");
  return parts.length === 2 && parts[0].length > 0 && parts[1] === INSTITUTE_EMAIL_DOMAIN;
}
