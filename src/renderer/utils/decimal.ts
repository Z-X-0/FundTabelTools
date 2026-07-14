/**
 * 高精度十进制累加器
 *
 * 财务计算中，JavaScript 原生 number 采用 IEEE 754 双精度浮点数，
 * 无法精确表示十进制小数（如 0.1 + 0.2 !== 0.3）。
 *
 * 本模块使用 BigInt 在整数域上做累加，彻底避免浮点误差：
 *   1. 将每个数值放大 10^SCALE 倍后转为整数 BigInt（大数走字符串分解，避免浮点乘误差）
 *   2. 所有加减运算在整数域完成（无精度丢失）
 *   3. 最终结果缩放回十进制 number
 *
 * 安全范围（两个独立限制）：
 *   - 单值输入：|num| <= ~9,007,199,254（约 90 亿）走浮点乘常规路径；超过则自动改用
 *     字符串分解构造 BigInt，仍保持精确。
 *   - 累加总和：需 < ~9,007,199,254（约 90 亿）才能在还原为 number 时无损；超出会
 *     console.warn 告警（精度可能有损，但不阻断计算）。
 *
 * 注：安全上限 = Number.MAX_SAFE_INTEGER / 10^SCALE ≈ 90 亿，而非早期注释误写的 9 万亿。
 */

/** 小数精度：6 位覆盖金额到分/厘 */
const SCALE = 6;
/** 放大因子：10^SCALE */
const FACTOR = Math.pow(10, SCALE);
/** BigInt 形式的放大因子（大数字符串分解路径使用） */
const FACTOR_BIGINT = BigInt(FACTOR);
/** 单值浮点乘安全上限：保证 |num| * FACTOR < Number.MAX_SAFE_INTEGER */
const SAFE_INPUT_LIMIT = Number.MAX_SAFE_INTEGER / FACTOR;

/**
 * 将 number 转为缩放后的 BigInt
 *
 * - 常规范围（|num| <= SAFE_INPUT_LIMIT）：Math.round(num * FACTOR) 消除浮点尾部的微小误差
 * - 大数范围（|num| > SAFE_INPUT_LIMIT）：num * FACTOR 会溢出 IEEE 754 精度，改用字符串
 *   分解——拆出整数/小数部分各自转 BigInt 再按位权合成，彻底规避浮点运算
 */
function toScaledBigInt(num: number): bigint {
  if (!isFinite(num)) return 0n;

  // 常规范围：浮点乘法 + round 已足够精确
  if (Math.abs(num) <= SAFE_INPUT_LIMIT) {
    return BigInt(Math.round(num * FACTOR));
  }

  // 大数路径：字符串分解，避免 num * FACTOR 浮点溢出
  const negative = num < 0;
  const str = Math.abs(num).toString();

  // 超大数（>1e21）toString 返回科学计数法，无法按字面分解，退回常规路径尽力而为
  if (str.includes("e") || str.includes("E")) {
    console.warn(`[decimal] 数值 ${num} 超出可精确分解范围，精度可能有损`);
    return BigInt(Math.round(num * FACTOR));
  }

  const dotIndex = str.indexOf(".");
  const intStr = dotIndex === -1 ? str : str.slice(0, dotIndex);
  // 小数部分截断/补齐到 SCALE 位
  let decStr = dotIndex === -1 ? "" : str.slice(dotIndex + 1);
  decStr = decStr.slice(0, SCALE).padEnd(SCALE, "0");

  const intPart = intStr === "" ? 0n : BigInt(intStr);
  const decPart = BigInt(decStr);
  const scaled = intPart * FACTOR_BIGINT + decPart;
  return negative ? -scaled : scaled;
}

/**
 * 将缩放后的 BigInt 转回 number
 * 累加总和超出安全整数范围时 console.warn 告警（保留结果，不阻断计算）
 */
function fromScaledBigInt(scaled: bigint): number {
  const asNumber = Number(scaled);
  if (!Number.isSafeInteger(asNumber)) {
    console.warn(
      `[decimal] 累加结果超出安全整数范围（${scaled.toString()}），精度可能有损`
    );
  }
  return asNumber / FACTOR;
}

/**
 * 高精度累加一组数值
 * @param values 待累加的 number 数组
 * @returns 精确的累加结果
 */
export function decimalSum(values: number[]): number {
  let acc = 0n;
  for (const v of values) {
    acc += toScaledBigInt(v);
  }
  return fromScaledBigInt(acc);
}
