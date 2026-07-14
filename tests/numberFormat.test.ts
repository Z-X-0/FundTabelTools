import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNumber } from "../src/renderer/utils/numberFormat.ts";

// ─── 基础类型 ──────────────────────────────────────────────

test("parseNumber: 数字直接返回", () => {
  assert.equal(parseNumber(123.45), 123.45);
  assert.equal(parseNumber(0), 0);
  assert.equal(parseNumber(-5.5), -5.5);
});

test("parseNumber: null / undefined / 空字符串 → 0", () => {
  assert.equal(parseNumber(null), 0);
  assert.equal(parseNumber(undefined), 0);
  assert.equal(parseNumber(""), 0);
});

// ─── 财务格式 ─────────────────────────────────────────────

test("parseNumber: 财务括号负数 (123.45) → -123.45", () => {
  assert.equal(parseNumber("(123.45)"), -123.45);
});

test("parseNumber: 带负号字符串 -123.45 → -123.45", () => {
  assert.equal(parseNumber("-123.45"), -123.45);
});

test("parseNumber: 千分位逗号 1,234.56 → 1234.56", () => {
  assert.equal(parseNumber("1,234.56"), 1234.56);
});

test("parseNumber: 货币符号 ¥123 / $123.45 → 123 / 123.45", () => {
  assert.equal(parseNumber("¥123"), 123);
  assert.equal(parseNumber("$123.45"), 123.45);
});

// ─── 本次修复重点：百分号 + 布尔 ─────────────────────────

test("parseNumber: 百分号换算为小数（3.5% → 0.035，不再多算 100 倍）", () => {
  assert.equal(parseNumber("3.5%"), 0.035);
  assert.equal(parseNumber("150%"), 1.5);
  assert.equal(parseNumber("(3.5%)"), -0.035);
  assert.equal(parseNumber("-3.5%"), -0.035);
});

test("parseNumber: 布尔值返回 NaN（Excel 勾选列不计入金额累加）", () => {
  assert.ok(Number.isNaN(parseNumber(true)));
  assert.ok(Number.isNaN(parseNumber(false)));
});

// ─── 容错 ─────────────────────────────────────────────────

test("parseNumber: 多个小数点只保留第一个（1.2.3 → 1.23）", () => {
  assert.equal(parseNumber("1.2.3"), 1.23);
});

test("parseNumber: 无法解析的文本 → 0", () => {
  assert.equal(parseNumber("abc"), 0);
});
