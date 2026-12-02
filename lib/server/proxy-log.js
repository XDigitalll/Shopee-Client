/**
 * Safe diagnostics for the /api/xdigital proxy.
 *
 * Never logs field values, file names, file contents, tokens, cookies or CSRF values.
 * Only structural information useful for diagnosis is kept.
 */

/**
 * Summarises a multipart FormData without exposing its content.
 * Text fields → name + length. Files → name + size + content type (no file name, no bytes).
 */
function summarizeMultipartParts(form) {
  const parts = [];
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") {
      parts.push({ name, type: "field", length: value.length });
      continue;
    }
    parts.push({
      name,
      type: "file",
      size: typeof value?.size === "number" ? value.size : null,
      contentType: typeof value?.type === "string" && value.type ? value.type : null,
    });
  }
  return parts;
}

/** Request size from the Content-Length header, or null when unknown. */
function requestSizeBytes(headers) {
  const raw = headers?.get?.("content-length");
  const parsed = raw == null ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Media type only (drops parameters such as the multipart boundary). */
function mediaType(contentType) {
  if (!contentType) return null;
  return String(contentType).split(";", 1)[0].trim().toLowerCase() || null;
}

module.exports = {
  summarizeMultipartParts,
  requestSizeBytes,
  mediaType,
};
