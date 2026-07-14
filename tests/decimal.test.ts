import { test } from "node:test";
import assert from "node:assert/strict";
import { decimalSum } from "../src/renderer/utils/decimal.ts";

// ─── 精度核心 ──────────────────────────────────────────────

test("decimalSum: 经典浮点 0.1 + 0.2 === 0.3", () => {
  assert.equal(decimalSum([0.1, 0.2]), 0.3);
});

test("decimalSum: 0.1 累加 10 次精确等于 1", () => {
  assert.equal(decimalSum(Array(10).fill(0.1)), 1);
});

test("decimalSum: 金额到分精度 0.01 + 0.02 + 0.03 === 0.06", () => {
  assert.equal(decimalSum([0.01, 0.02, 0.03]), 0.06);
});

// ─── 边界与异常值 ──────────────────────────────────────────

test("decimalSum: 空数组返回 0", () => {
  assert.equal(decimalSum([]), 0);
});

test("decimalSum: 正负混合累加", () => {
  assert.equal(decimalSum([100, -30, -0.1]), 69.9);
});

test("decimalSum: NaN / Infinity 被跳过（不计入累加）", () => {
  assert.equal(decimalSum([1, NaN, 2, Infinity, -Infinity, 3]), 6);
});

// ─── 大数路径 ──────────────────────────────────────────────

test("decimalSum: 中等大数（常规路径）精确", () => {
  // 1e9 * 3 = 3e9，仍在单值安全上限 ~9e9 内，走浮点乘常规路径
  assert.equal(decimalSum([1e9, 1e9, 1e9]), 3e9);
});

test("decimalSum: 大数输入触发字符串分解路径，不抛错且结果正确", () => {
  // 1e10 超过单值浮点乘安全上限 ~9e9，走字符串分解路径（注意会 warn，属预期）
  assert.equal(decimalSum([1e10]), 1e10);
});
