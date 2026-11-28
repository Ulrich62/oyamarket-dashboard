import { test } from "node:test";
import assert from "node:assert/strict";
import { startOfBeninDay, beninDayKey } from "./benin-time";

test("00:30 Benin (23:30 UTC the day before) belongs to the Benin day", () => {
  const d = new Date("2026-11-27T23:30:00Z");
  assert.equal(beninDayKey(d), "2026-11-28");
  assert.equal(startOfBeninDay(d).toISOString(), "2026-11-27T23:00:00.000Z");
});

test("22:00 UTC is still the same Benin day", () => {
  const d = new Date("2026-11-28T22:00:00Z");
  assert.equal(beninDayKey(d), "2026-11-28");
  assert.equal(startOfBeninDay(d).toISOString(), "2026-11-27T23:00:00.000Z");
});
