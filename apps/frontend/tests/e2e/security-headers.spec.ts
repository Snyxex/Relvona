import { expect, test } from "@playwright/test";

test.describe("Security Headers and Protected Page Guards", () => {
  test("emits hardened security headers on page responses", async ({
    request,
  }) => {
    const response = await request.get("/");
    expect(response.status()).toBeLessThan(500);
    const headers = response.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("style-src-elem 'self'");
  });

  test("unauthenticated requests to protected pages redirect without caching", async ({
    request,
  }) => {
    for (const protectedPath of ["/admin", "/admin/actions", "/profile"]) {
      const response = await request.get(protectedPath, { maxRedirects: 0 });
      expect([302, 303, 307, 308]).toContain(response.status());
      expect(response.headers()["cache-control"]).toContain("no-store");
    }
  });
});
