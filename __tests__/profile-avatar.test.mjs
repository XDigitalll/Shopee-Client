import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const shell = readFileSync(new URL("../components/client-shell.tsx", import.meta.url), "utf8");
const profile = readFileSync(new URL("../app/(client)/profile/page.tsx", import.meta.url), "utf8");

describe("profile avatar upload", () => {
  test("uses apiFetch (CSRF header + session refresh) instead of a raw fetch to the proxy", () => {
    assert.match(profile, /apiFetch<CustomerProfile>\("users\/me\/avatar",\s*\{\s*method: "POST",\s*body: formData/);
    assert.doesNotMatch(profile, /fetch\("\/api\/xdigital\/users\/me\/avatar"/);
  });

  test("refreshes the shared auth profile after upload so the navbar updates without re-login", () => {
    const handler = profile.slice(profile.indexOf("const handleAvatarFileChange"), profile.indexOf("const handleCancelPersonal"));
    assert.match(handler, /setProfile\(updated\)/);
    assert.match(handler, /await refreshProfile\(\)/);
  });

  test("only offers the formats accepted by the backend", () => {
    assert.match(profile, /accept="image\/jpeg,image\/png,image\/webp"/);
  });
});

describe("mobile bottom navigation avatar", () => {
  const nav = shell.slice(shell.indexOf('aria-label="Navegação principal mobile"'));
  const glyph = shell.slice(shell.indexOf("function BottomNavProfileGlyph"), shell.indexOf("const REQUIRES_AUTH"));

  test("profile tab renders the avatar glyph from the shared auth state and still links to /profile", () => {
    assert.match(nav, /href="\/profile"[\s\S]*?<BottomNavProfileGlyph/);
    assert.match(nav, /avatarUrl=\{token \? userAvatarUrl : ""\}/);
    assert.match(nav, /key=\{token \? userAvatarUrl : "anonymous"\}/, "remounts when the photo URL changes");
  });

  test("shows a discreet placeholder while auth is loading", () => {
    assert.match(glyph, /if \(!isReady\)[\s\S]*?animate-pulse/);
  });

  test("falls back to the original profile icon without photo or when the image fails", () => {
    assert.match(glyph, /if \(!avatarUrl \|\| failed\)\s*\{\s*return <ProfileGlyphIcon \/>/);
    assert.match(nav, /onError=\{\(\) => setAvatarFailed\(true\)\}/);
  });

  test("photo is circular, has an alt text and a loading placeholder", () => {
    assert.match(glyph, /rounded-full/);
    assert.match(glyph, /alt=\{`Foto de perfil de \$\{label\}`\}/);
    assert.match(glyph, /onLoad=\{\(\) => setLoaded\(true\)\}/);
  });
});
