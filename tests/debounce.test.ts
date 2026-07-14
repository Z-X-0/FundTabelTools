import { test } from "node:test";
import assert from "node:assert/strict";
import { debounce } from "../src/renderer/utils/debounce.ts";

// 等待工具：用真实定时器，wait 设短便于测试
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("debounce: 连续多次调用只在 trailing 触发一次", async () => {
  let calls = 0;
  const fn = debounce(() => {
    calls++;
  }, 20);
  fn();
  fn();
  fn();
  assert.equal(calls, 0); // 等待期内不触发
  await wait(50);
  assert.equal(calls, 1); // 只触发一次
});

test("debounce: cancel 取消尚未触发的调用", async () => {
  let calls = 0;
  const fn = debounce(() => {
    calls++;
  }, 20);
  fn();
  fn.cancel();
  await wait(50);
  assert.equal(calls, 0);
});

test("debounce: 等待期过后正常触发", async () => {
  let calls = 0;
  const fn = debounce(() => {
    calls++;
  }, 20);
  fn();
  await wait(50);
  assert.equal(calls, 1);
});

test("debounce: cancel 后可继续使用", async () => {
  let calls = 0;
  const fn = debounce(() => {
    calls++;
  }, 20);
  fn();
  fn.cancel();
  await wait(30);
  fn(); // cancel 后再次调用应正常工作
  await wait(50);
  assert.equal(calls, 1);
});
