import { describe, it, expect, vi, afterEach } from "vitest";
import {
  addScan,
  messages,
  quantityValid,
  api,
  setCsrf,
  token,
  ApiError,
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
