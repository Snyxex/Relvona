import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  DASHBOARD_TABS,
  WORKSPACE_PATHS,
  workspacePathForTab,
  workspaceTabForPath,
} from "@relvona/contracts/navigation";

test("shared navigation contract maps every workspace tab to an App Router page", () => {
  for (const tab of DASHBOARD_TABS) {
    const pathname = workspacePathForTab(tab);
    assert.ok(pathname.startsWith("/"), `missing leading slash for ${tab}`);
    assert.equal(workspaceTabForPath(pathname), tab);

    const routePage =
      pathname === "/"
        ? new URL("../src/app/page.tsx", import.meta.url)
        : new URL(`../src/app${pathname}/page.tsx`, import.meta.url);
    assert.ok(
      existsSync(routePage),
      `missing App Router page for ${tab}: ${pathname}`,
    );
  }
});

test("navigation resolver handles trailing slashes and legacy aliases", () => {
  assert.equal(workspaceTabForPath("/inbox/"), "conversations");
  assert.equal(workspaceTabForPath("/conversations"), "conversations");
  assert.equal(workspaceTabForPath("/crawler"), "websites");
  assert.equal(workspaceTabForPath("/unknown-route"), null);
  assert.equal(WORKSPACE_PATHS.tickets, "/tickets");
});
