/**
 * Regression guards for "Perfil does nothing after logout" (D1).
 * The real navigation flow was validated in a headless browser; these contract tests keep the
 * pieces of the fix in place because the project has no React/browser test runner.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const provider = read("components/auth-provider.tsx");
const shell = read("components/client-shell.tsx");
const auth = read("lib/auth.ts");
const home = read("app/page.tsx");

describe("logout state is closed after the logout navigation", () => {
  test("isLoggingOut is reset once the logout request settled and the user is on a public route", () => {
    const effect = provider.match(/useEffect\(\(\) => \{\s*if \(!isLoggingOut \|\| !logoutSettled \|\| isAuthRequiredPath\(pathname\)\)[\s\S]*?\}, \[isLoggingOut, logoutSettled, pathname\]\);/);
    assert.ok(effect, "reset effect must exist");
    assert.match(effect[0], /clearManualLogoutMarker\(\)/);
    assert.match(effect[0], /setIsLoggingOut\(false\)/);
  });

  test("logout marks the request as settled only after /api/auth/logout finished", () => {
    const logout = provider.slice(provider.indexOf("logout: () => {"), provider.indexOf("refreshProfile,\n  };"));
    assert.match(logout, /setLogoutSettled\(false\)/);
    assert.match(logout, /setEndedByLogout\(true\)/);
    assert.match(logout, /\.finally\(\(\) => \{\s*setLogoutSettled\(true\)/);
  });

  test("login clears every logout flag", () => {
    const login = provider.slice(provider.indexOf("login: () => {"), provider.indexOf("logout: () => {"));
    for (const call of ["clearManualLogoutMarker()", "clearEndedByLogout()", "setIsLoggingOut(false)", "setEndedByLogout(false)"]) {
      assert.ok(login.includes(call), `login() must call ${call}`);
    }
  });
});

describe("protected route without session: voluntary logout vs expired session", () => {
  const target = /router\.replace\(endedByLogout \? `\/login\?redirect=\$\{encodeURIComponent\(pathname \|\| "\/"\)\}` : "\/login\?expired=true"\)/;

  test("ClientShell and AuthProvider guards use the same destination (no competing redirects)", () => {
    assert.match(shell, target);
    assert.match(provider, target);
  });

  test("neither guard falls back to an unconditional expired redirect any more", () => {
    assert.doesNotMatch(shell, /router\.replace\("\/login\?expired=true"\);\s*\}, \[isLoggingOut, isReady, needsAuth, token, router\]\)/);
    assert.doesNotMatch(provider, /router\.replace\("\/login\?expired=true"\);\s*\}\s*\}, \[isAuthenticated, isLoggingOut, isReady, pathname, router\]\)/);
  });

  test("a voluntary logout is persisted for the tab and suppresses 'session expired' handling", () => {
    assert.match(auth, /export function beginManualLogout\(\)[\s\S]*?ENDED_BY_LOGOUT_KEY, "1"/);
    assert.match(auth, /isManualLogoutInProgress\(\) \|\| hasEndedByLogout\(\)\) \{\s*return;/);
  });

  test("a successfully loaded profile (local or Google login) clears the voluntary-logout flag", () => {
    assert.match(auth, /if \(profile\) \{[\s\S]*?clearEndedByLogout\(\);[\s\S]*?\}\s*return profile;/);
  });
});

describe("home hero", () => {
  test("does not show the 'Plataforma líder de importação em Moçambique' badge", () => {
    assert.doesNotMatch(home, /Plataforma l[ií]der/i);
  });

  test("keeps the loading and unavailable states of the badge", () => {
    assert.match(home, /\{isLoadingBanners \|\| !hasBanners \? \(/);
    assert.match(home, /A carregar destaques/);
    assert.match(home, /Destaques indisponíveis/);
  });
});
