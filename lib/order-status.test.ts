import { test } from "node:test";
import assert from "node:assert/strict";
import { canTransition, stockDelta, isEditableStatus } from "./order-status";

test("stock leaves on confirmation and comes back on cancel", () => {
  assert.equal(stockDelta("NEW", "CONFIRMED"), -1);
  assert.equal(stockDelta("CONFIRMED", "SHIPPED"), 0);
  assert.equal(stockDelta("SHIPPED", "DELIVERED"), 0);
  assert.equal(stockDelta("SHIPPED", "FAILED_DELIVERY"), 1);
  assert.equal(stockDelta("CONFIRMED", "CANCELED"), 1);
  assert.equal(stockDelta("NEW", "CANCELED"), 0);
  assert.equal(stockDelta("NEW", "DELIVERED"), -1);
});

test("delivered and canceled orders are locked except for admins", () => {
  assert.equal(canTransition("DELIVERED", "NEW", "STAFF"), false);
  assert.equal(canTransition("DELIVERED", "NEW", "DELIVERY"), false);
  assert.equal(canTransition("CANCELED", "CONFIRMED", "STAFF"), false);
  assert.equal(canTransition("DELIVERED", "CONFIRMED", "ADMIN"), true);
  assert.equal(canTransition("SHIPPED", "DELIVERED", "DELIVERY"), true);
});

test("items are editable only before confirmation", () => {
  assert.equal(isEditableStatus("NEW"), true);
  assert.equal(isEditableStatus("CONFIRMED"), false);
});
