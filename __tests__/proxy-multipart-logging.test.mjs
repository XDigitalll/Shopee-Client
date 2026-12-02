import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import proxyLog from "../lib/server/proxy-log.js";

const { summarizeMultipartParts, requestSizeBytes, mediaType } = proxyLog;
const routeSource = readFileSync(new URL("../app/api/xdigital/[...path]/route.ts", import.meta.url), "utf8");

function sensitiveForm() {
  const form = new FormData();
  form.append("phone", "+258841234567");
  form.append("token", "eyJhbGciOiJIUzI1NiJ9.secret-token");
  form.append("notes", "Rua X, casa 12");
  form.append("file", new File([Buffer.from("SECRET-IMAGE-BYTES")], "bilhete-joao-silva.png", { type: "image/png" }));
  return form;
}

describe("multipart proxy logging — summary never exposes content", () => {
  test("file bytes, file names and field values are not in the summary", () => {
    const serialized = JSON.stringify(summarizeMultipartParts(sensitiveForm()));

    for (const secret of [
      "SECRET-IMAGE-BYTES",
      Buffer.from("SECRET-IMAGE-BYTES").toString("base64"),
      "bilhete-joao-silva",
      "+258841234567",
      "841234567",
      "eyJhbGciOiJIUzI1NiJ9",
      "Rua X",
    ]) {
      assert.equal(serialized.includes(secret), false, `summary must not contain ${secret}`);
    }
  });

  test("keeps useful diagnostics: part names, field lengths, file size and type", () => {
    assert.deepEqual(summarizeMultipartParts(sensitiveForm()), [
      { name: "phone", type: "field", length: 13 },
      { name: "token", type: "field", length: "eyJhbGciOiJIUzI1NiJ9.secret-token".length },
      { name: "notes", type: "field", length: 14 },
      { name: "file", type: "file", size: 18, contentType: "image/png" },
    ]);
  });

  test("request size comes from Content-Length and media type drops the boundary", () => {
    assert.equal(requestSizeBytes(new Headers({ "content-length": "2048" })), 2048);
    assert.equal(requestSizeBytes(new Headers()), null);
    assert.equal(mediaType("multipart/form-data; boundary=----abc123"), "multipart/form-data");
  });
});

describe("multipart proxy logging — route.ts contract", () => {
  test("no longer dumps raw FormData entries", () => {
    assert.doesNotMatch(routeSource, /console\.\w+\([^)]*\.entries\(\)/);
    assert.doesNotMatch(routeSource, /multipart:incoming|multipart:outgoing/);
    assert.doesNotMatch(routeSource, /filename:/);
  });

  test("never logs the full backend URL (host + query string)", () => {
    assert.doesNotMatch(routeSource, /console\.\w+\([^;]*backendUrl\.toString\(\)/s);
  });

  test("tokens, cookies and CSRF values only appear as booleans in logs", () => {
    const logBlocks = [...routeSource.matchAll(/console\.\w+\)?\(("[^"]*"),\s*\{([\s\S]*?)\}\);/g)].map((m) => m[2]);
    assert.ok(logBlocks.length >= 3, "expected structured log calls");
    for (const block of logBlocks) {
      // Fields named exactly authorization/cookie(s)/headers would carry raw values (hasAuthCookie is a boolean).
      assert.doesNotMatch(block, /(^|[\s{,])(authorization|cookies?|headers)\s*[:,]/im);
      for (const name of ["cookieToken", "xsrfToken", "xsrfCookieValue", "idempotencyKey"]) {
        const uses = block.match(new RegExp(`[^\\n]*\\b${name}\\b[^\\n]*`, "g")) || [];
        for (const use of uses) {
          assert.match(use, /Boolean\(|\.slice\(0, 8\)/, `${name} must not be logged in clear: ${use}`);
        }
      }
    }
  });

  test("multipart completion log keeps method, route, status, duration, size and type", () => {
    const block = routeSource.match(/"\[proxy:xdigital:multipart\]",\s*\{([\s\S]*?)\}\);/);
    assert.ok(block, "multipart completion log must exist");
    for (const key of ["method", "endpoint", "status", "durationMs", "requestBytes", "contentType", "parts"]) {
      assert.match(block[1], new RegExp(`\\b${key}\\b`), `missing ${key}`);
    }
  });
});
