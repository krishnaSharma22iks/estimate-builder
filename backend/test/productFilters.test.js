import assert from "node:assert/strict";
import { test } from "node:test";
import { filterProducts } from "../../frontend/src/utils/productFilters.js";

const attachProducts = [
  {
    id: 11,
    productType: "ATTACH",
    name: "Plasma Source 300 AMP",
    model: "PS-300",
    categoryId: 1,
    category: { id: 1, name: "CNC Plasma" },
  },
  {
    id: 12,
    productType: "ATTACH",
    name: "Laser Power Source 3KW",
    model: "LS-3K",
    categoryId: 2,
    category: { id: 2, name: "CNC Laser" },
  },
  {
    id: 13,
    productType: "MAIN",
    name: "CNC Plasma Machine",
    categoryId: 1,
    category: { id: 1, name: "CNC Plasma" },
  },
];

test("Attach Product filtering combines category and name/model search", () => {
  const plasmaSearch = filterProducts(attachProducts, {
    productType: "ATTACH",
    categoryId: "1",
    search: "PS-300",
  });
  assert.deepEqual(plasmaSearch.map((product) => product.id), [11]);

  const laserCategory = filterProducts(attachProducts, {
    productType: "ATTACH",
    categoryId: "2",
  });
  assert.deepEqual(laserCategory.map((product) => product.id), [12]);
});

test("main product filtering does not include Attach Products", () => {
  const mainProducts = filterProducts(attachProducts, {
    productType: "MAIN",
    categoryId: "1",
  });
  assert.deepEqual(mainProducts.map((product) => product.id), [13]);
});
