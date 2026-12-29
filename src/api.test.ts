import { isInstituteEmail } from "./api";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  addScan,
  messages,
  quantityValid,
  api,
  setCsrf,
  token,
  ApiError,
  resolveReceiveSelection,
  mergeScanIntoCodes,
} from "./api";
afterEach(() => vi.unstubAllGlobals());
describe("shared quantity workflows", () => {
  it("repeated scans append individual units for small and big components", () => {
    expect(addScan(addScan("", "typ-000001"), " TYP-000001 ")).toBe(
      "TYP-000001\nTYP-000001",
    );
    expect(() => addScan("", "PKT-000001")).toThrow();
  });
  it("checks stock boundaries without treating ten as a maximum", () => {
    expect(quantityValid(19, 19)).toBe(true);
    expect(quantityValid(20, 19)).toBe(false);
    expect(quantityValid(1, 0)).toBe(false);
    expect(quantityValid(1.5, 10)).toBe(false);
  });
  it("generates unique RFC 4122 tokens", () => {
    const a = token();
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(token()).not.toBe(a);
  });
  it("surfaces field validation errors on fields named code while ignoring error-code strings", () => {
    expect(
      messages({
        code: [
          {
            message: "Category with this Code already exists.",
            code: "unique",
          },
        ],
      }),
    ).toEqual(["code: Category with this Code already exists."]);
    expect(
      messages({
        detail: "Sign in to continue.",
        code: "not_authenticated",
      }),
    ).toEqual(["Sign in to continue."]);
  });
  it("keeps clear approval errors from nested server validation", () => {
    expect(
      messages({
        errors: {
          __all__: [
            { message: "Your account is not approved.", code: "pending" },
          ],
        },
      }),
    ).toEqual(["Your account is not approved."]);
  });
});
describe("REST transport", () => {
  it("sends session credentials, CSRF and the original token", async () => {
    const f = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ saved: true }),
    });
    vi.stubGlobal("fetch", f);
    setCsrf("csrf-test");
    await api("stock/issue/", "POST", { token: "same-token" });
    expect(f).toHaveBeenCalledWith(
      "/api/portal/v1/stock/issue/",
      expect.objectContaining({
        credentials: "same-origin",
        headers: expect.objectContaining({ "X-CSRFToken": "csrf-test" }),
        body: '{"token":"same-token"}',
      }),
    );
  });
  it("keeps a lost network response distinguishable from validation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(api("stock/issue/", "POST", {})).rejects.toMatchObject({
      status: 0,
    });
  });
  it("surfaces permission failures instead of treating HTML as success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ detail: "Denied" }),
      }),
    );
    await expect(api("staff/")).rejects.toBeInstanceOf(ApiError);
  });
  it("does not accept an HTML success response as confirmation of a mutation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError("HTML");
        },
      }),
    );
    await expect(api("stock/issue/", "POST", {})).rejects.toMatchObject({
      status: 0,
    });
  });
});

describe("receive stock item type selection", () => {
  const existing = [
    {
      item_type_id: 2,
      name: "Keyboard",
      department: "1",
      category: "4",
      stock_type: "reusable",
      unit: "units",
      location: "Shelf B",
    },
  ];
  const defaults = {
    category: "",
    sub_category: "",
    stock_type: "reusable",
    unit: "pcs",
    location: "Lab store",
  };
  it("applies matching department component defaults when an existing item type is selected", () => {
    expect(resolveReceiveSelection("Keyboard", "1", existing, defaults)).toEqual({
      category: "4",
      sub_category: "",
      stock_type: "reusable",
      unit: "units",
      location: "Shelf B",
    });
  });
  it("falls back to form defaults when the item type does not exist in the chosen department", () => {
    expect(resolveReceiveSelection("Keyboard", "2", existing, defaults)).toEqual(
      defaults,
    );
    expect(
      resolveReceiveSelection("Batteries", "2", existing, defaults, "consumable"),
    ).toEqual({
      ...defaults,
      stock_type: "consumable",
    });
    expect(resolveReceiveSelection("", "1", existing, defaults)).toEqual(
      defaults,
    );
  });
});

describe("mobile web-scan barcode merging", () => {
  it("merges incoming mobile scans into TYP x N format", () => {
    const first = mergeScanIntoCodes("", "typ-000001");
    expect(first).toEqual({
      codes: "TYP-000001 x 1",
      code: "TYP-000001",
      itemTotal: 1,
      grandTotal: 1,
    });
    const second = mergeScanIntoCodes(first.codes, "TYP-000001");
    expect(second).toEqual({
      codes: "TYP-000001 x 2",
      code: "TYP-000001",
      itemTotal: 2,
      grandTotal: 2,
    });
    const third = mergeScanIntoCodes(second.codes, "TYP-000002");
    expect(third.codes).toBe("TYP-000001 x 2\nTYP-000002 x 1");
    expect(third.grandTotal).toBe(3);
  });
});

it("validates @iitbhilai.ac.in email addresses strictly", () => {
  expect(isInstituteEmail("abhigyats@iitbhilai.ac.in")).toBe(true);
  expect(isInstituteEmail(" ABHIGYATS@IITBHILAI.AC.IN ")).toBe(true);
  expect(isInstituteEmail("user@gmail.com")).toBe(false);
  expect(isInstituteEmail("user@fakeiitbhilai.ac.in")).toBe(false);
  expect(isInstituteEmail("user@sub.iitbhilai.ac.in")).toBe(false);
  expect(isInstituteEmail("@iitbhilai.ac.in")).toBe(false);
  expect(isInstituteEmail("abhigyats")).toBe(false);
});
