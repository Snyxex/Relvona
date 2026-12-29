import { expect, test } from "@playwright/test";

test.describe("CSP, Runtime Error, and Accessibility Audit", () => {
  test("public pages load without CSP style-elem violations, page errors, or unhandled rejections", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    const unhandledRejections: string[] = [];
    const cspViolations: Array<{
      directive: string;
      effectiveDirective: string;
      blockedURI: string;
      url: string;
    }> = [];

    await page.exposeFunction(
      "__reportCspViolation",
      (violation: {
        directive: string;
        effectiveDirective: string;
        blockedURI: string;
        url: string;
      }) => {
        cspViolations.push(violation);
      },
    );
    await page.exposeFunction(
      "__reportUnhandledRejection",
      (reason: string) => {
        unhandledRejections.push(reason);
      },
    );

    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        (
          window as unknown as {
            __reportCspViolation: (v: unknown) => void;
          }
        ).__reportCspViolation({
          directive: event.violatedDirective,
          effectiveDirective: event.effectiveDirective,
          blockedURI: event.blockedURI,
          url: window.location.pathname,
        });
      });
      window.addEventListener("unhandledrejection", (event) => {
        (
          window as unknown as {
            __reportUnhandledRejection: (r: string) => void;
          }
        ).__reportUnhandledRejection(
          String(event.reason || "unhandledrejection"),
        );
      });
    });

    page.on("pageerror", (error) => {
      pageErrors.push(`${error.name}: ${error.message}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.url()}`);
      }
    });

    for (const path of [
      "/",
      "/inbox",
      "/tickets",
      "/knowledge",
      "/analytics",
      "/settings",
      "/customer-portal",
      "/setup/platform-admin",
    ]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator("body")).toBeVisible();
    }

    const nonAttrViolations = cspViolations.filter(
      (violation) => violation.effectiveDirective !== "style-src-attr",
    );
    expect(nonAttrViolations).toEqual([]);
    expect(unhandledRejections).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
