import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBeninPhone } from "./phone";

test("accepts the 10-digit payload sent by the storefront", () => {
  assert.equal(normalizeBeninPhone("0196551628"), "0196551628");
});

test("accepts legacy 8 digits and prepends 01", () => {
  assert.equal(normalizeBeninPhone("96 55 16 28"), "0196551628");
});

test("strips the 229 country code in its various forms", () => {
  assert.equal(normalizeBeninPhone("+229 01 96 55 16 28"), "0196551628");
  assert.equal(normalizeBeninPhone("002290196551628"), "0196551628");
  assert.equal(normalizeBeninPhone("22996551628"), "0196551628");
});

test("rejects junk and wrong lengths", () => {
  assert.equal(normalizeBeninPhone("x"), null);
  assert.equal(normalizeBeninPhone("00000"), null);
  assert.equal(normalizeBeninPhone("1234567890"), null);
  assert.equal(normalizeBeninPhone("019655162812"), null);
});
