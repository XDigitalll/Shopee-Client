import assert from "node:assert/strict";
import test from "node:test";

import { isAllowedXdigitalProxyPath } from "../lib/server/xdigital-proxy-allowlist.js";

test("/api/xdigital/products passa", () => {
  assert.equal(isAllowedXdigitalProxyPath(["products"], "GET"), true);
  assert.equal(isAllowedXdigitalProxyPath(["products", "123"], "GET"), true);
});

test("/api/xdigital/cart passa autenticado", () => {
  assert.equal(isAllowedXdigitalProxyPath(["cart", "me"], "GET"), true);
  assert.equal(isAllowedXdigitalProxyPath(["cart", "add"], "POST"), true);
});

test("/api/xdigital/admin/products retorna 403", () => {
  assert.equal(isAllowedXdigitalProxyPath(["admin", "products"], "GET"), false);
});

test("/api/xdigital/admin/finance retorna 403", () => {
  assert.equal(isAllowedXdigitalProxyPath(["admin", "finance"], "GET"), false);
});

test("/api/xdigital/actuator/health retorna 403", () => {
  assert.equal(isAllowedXdigitalProxyPath(["actuator", "health"], "GET"), false);
});

test("path desconhecido retorna 403", () => {
  assert.equal(isAllowedXdigitalProxyPath(["unknown", "endpoint"], "GET"), false);
});

test("customer/orders/attention-summary passa para autenticados", () => {
  assert.equal(isAllowedXdigitalProxyPath(["customer", "orders", "attention-summary"], "GET"), true);
});

test("admin/* continua bloqueado depois do allowlist fix", () => {
  assert.equal(isAllowedXdigitalProxyPath(["admin", "orders"], "GET"), false);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "finance", "overview"], "GET"), false);
});

test("PATCH funciona apenas para paths permitidos", () => {
  assert.equal(isAllowedXdigitalProxyPath(["customer", "orders", "123", "mark-updates-seen"], "PATCH"), true);
  assert.equal(isAllowedXdigitalProxyPath(["customer", "orders", "123", "confirm-delivery"], "PATCH"), true);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "123", "status"], "PATCH"), false);
});

test("PaySuite passa apenas no endpoint de criacao de pagamento do cliente", () => {
  assert.equal(isAllowedXdigitalProxyPath(["orders", "123", "payment", "paysuite"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "123", "payment", "paysuite", "retry"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "payments", "paysuite"], "POST"), false);
});

test("esclarecimento de pedido passa apenas para o cliente", () => {
  assert.equal(isAllowedXdigitalProxyPath(["orders", "123", "clarification-request", "active"], "GET"), true);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "123", "clarification-request", "456", "answer"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "orders", "123", "clarification-request"], "POST"), false);
});

test("DELETE funciona apenas para paths permitidos", () => {
  assert.equal(isAllowedXdigitalProxyPath(["cart", "items", "123"], "DELETE"), true);
  assert.equal(isAllowedXdigitalProxyPath(["products", "123"], "DELETE"), false);
});

test("users/me/avatar aceita apenas POST exacto (upload da foto de perfil)", () => {
  assert.equal(isAllowedXdigitalProxyPath(["users", "me", "avatar"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath("users/me/avatar", "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath(["users", "me", "avatar"], "DELETE"), false);
  assert.equal(isAllowedXdigitalProxyPath(["users", "me", "avatar"], "PUT"), false);
  assert.equal(isAllowedXdigitalProxyPath(["users", "me", "avatar", "123"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["users", "42", "avatar"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "users", "me", "avatar"], "POST"), false);
});

test("D2: catalog/perfume-promotions/{slug}/order aceita apenas POST exacto", () => {
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3", "order"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath("catalog/perfume-promotions/promo-3/order", "POST"), true);
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3", "order"], method), false);
  }
});

test("D2: encomenda de promoção não aceita segmentos a mais, em falta ou caminhos admin", () => {
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3", "order", "extra"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "order"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3", "pay"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "catalog", "perfume-promotions", "promo-3", "order"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["super-admin", "catalog", "perfume-promotions", "promo-3", "order"], "POST"), false);
});

test("D2: encomenda normal de produtos e leituras de promoções continuam iguais", () => {
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "products", "perfume-x", "order"], "POST"), true);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "products", "perfume-x", "order", "extra"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions"], "GET"), true);
  assert.equal(isAllowedXdigitalProxyPath(["catalog", "perfume-promotions", "promo-3"], "GET"), true);
});

test("D3: cancelamento com motivo (PATCH) e sem motivo (PUT) passam para pedidos com id numérico", () => {
  assert.equal(isAllowedXdigitalProxyPath(["orders", "5", "cancel"], "PATCH"), true);
  assert.equal(isAllowedXdigitalProxyPath("orders/5/cancel", "PATCH"), true);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "5", "cancel"], "PUT"), true);
});

test("D3: cancelamento PATCH não aceita ids não numéricos, segmentos a mais, outros métodos nem caminhos admin", () => {
  assert.equal(isAllowedXdigitalProxyPath(["orders", "abc", "cancel"], "PATCH"), false);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "5", "cancel", "extra"], "PATCH"), false);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "cancel"], "PATCH"), false);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "5", "cancel"], "DELETE"), false);
  assert.equal(isAllowedXdigitalProxyPath(["orders", "5", "cancel"], "POST"), false);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "orders", "5", "cancel"], "PATCH"), false);
  assert.equal(isAllowedXdigitalProxyPath(["admin", "orders", "5", "cancel"], "PUT"), false);
});
