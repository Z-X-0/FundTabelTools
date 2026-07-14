import type { CellValue } from "../types";

/**
 * 将单元格值解析为 number
 *
 * 支持的格式：
 *   - 数字：直接返回
 *   - 财务括号负数：(123.45) → -123.45
 *   - 带负号字符串："-123.45" → -123.45
 *   - 千分位逗号："1,234.56" → 1234.56
 *   - 货币符号："¥123" / "$123" → 123
 *   - 百分号："3.5%" → 0.035（百分比换算为小数，避免被当作 3.5 多算 100 倍）
 *   - 空值/null → 0
 *   - 布尔值：返回 NaN（Excel 勾选列不计入金额累加；NaN 在 decimalSum 中被过滤）
 *   - 多个小数点：只保留第一个
 *
 * 该模块刻意与 xlsxParser/antd 解耦（零运行时依赖），便于在 Node 环境下直接单测。
 */
export const parseNumber = (val: CellValue): number => {
  if (val == null || val === "") return 0;
  if (typeof val === "number") return val;
  // 布尔单元格（如勾选列）不计入金额累加，返回 NaN 由 decimalSum 过滤跳过
  if (typeof val === "boolean") return NaN;

  let str = String(val).trim();
  if (str === "") return 0;

  // 财务括号负数：(123.45) → -123.45
  let isNegative = false;
  if (/^\(.*\)$/.test(str)) {
    isNegative = true;
    str = str.slice(1, -1);
  } else if (str.startsWith("-")) {
    isNegative = true;
    str = str.slice(1);
  }

  // 百分号检测：先剥离并标记，parseFloat 后做 /100 换算（需在清洗非数字字符之前）
  const hasPercent = str.includes("%");
  if (hasPercent) {
    str = str.replace(/%/g, "");
  }

  // 移除非数值字符（保留数字和小数点）
  str = str.replace(/[^0-9.]/g, "");
  if (str === "" || str === ".") return 0;

  // 多个小数点时只保留第一个
  const dotIndex = str.indexOf(".");
  if (dotIndex !== -1) {
    const intPart = str.slice(0, dotIndex);
    const decPart = str.slice(dotIndex + 1).replace(/\./g, "");
    str = intPart + "." + decPart;
  }

  const num = parseFloat(str);
  if (isNaN(num)) return 0;

  // 百分比换算为小数：3.5% → 0.035
  const result = hasPercent ? num / 100 : num;

  return isNegative ? -result : result;
};
