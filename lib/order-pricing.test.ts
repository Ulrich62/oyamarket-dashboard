import { test } from "node:test";
import assert from "node:assert/strict";
import { priceOrderItem, type PricableProduct } from "./order-pricing";

const base: PricableProduct = {
  id: "p1",
  name: "Aspirateur",
  price: 12500,
  packs: [],
  landingData: null,
};

const withRelationalPacks: PricableProduct = {
  ...base,
  packs: [
    { id: "pk1", name: "1x Aspirateur", quantity: 1, price: 12500 },
    { id: "pk3", name: "3x Aspirateurs", quantity: 3, price: 29900 },
  ],
};

const withJsonPacks: PricableProduct = {
  ...base,
  landingData: {
    packs: [
      { quantity: 1, label: "1x Filtre", price: 9900 },
      { quantity: 3, label: "3x Filtres", price: 19900 },
      { quantity: "x", price: 1 }, // malformed, ignored
    ],
  },
};

test("client price is ignored when it matches no pack", () => {
  const r = priceOrderItem(base, { productId: "p1", quantity: 1, price: 0 });
  assert.ok(!("error" in r));
  assert.equal(r.unitPrice, 12500);
  assert.equal(r.totalPrice, 12500);
  assert.equal(r.unitsCount, 1);
});

test("relational pack by id uses DB price and units", () => {
  const r = priceOrderItem(withRelationalPacks, { productId: "p1", packId: "pk3", quantity: 2, price: 1 });
  assert.ok(!("error" in r));
  assert.equal(r.unitPrice, 29900);
  assert.equal(r.totalPrice, 59800);
  assert.equal(r.unitsCount, 6);
  assert.equal(r.packId, "pk3");
});

test("unknown packId is rejected instead of falling back to client price", () => {
  const r = priceOrderItem(withRelationalPacks, { productId: "p1", packId: "nope", quantity: 1, price: 0 });
  assert.ok("error" in r);
});

test("JSON pack is identified by price and gets correct units", () => {
  const r = priceOrderItem(withJsonPacks, { productId: "p1", quantity: 1, price: 19900 });
  assert.ok(!("error" in r));
  assert.equal(r.unitPrice, 19900);
  assert.equal(r.unitsCount, 3);
  assert.equal(r.packName, "3x Filtres");
  assert.equal(r.packId, null);
});

test("tampered price on JSON-pack product falls back to product price", () => {
  const r = priceOrderItem(withJsonPacks, { productId: "p1", quantity: 1, price: 100 });
  assert.ok(!("error" in r));
  assert.equal(r.unitPrice, 12500);
  assert.equal(r.unitsCount, 1);
});
