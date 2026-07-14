import * as XLSX from "xlsx";
import { message } from "antd";
import { decimalSum } from "./decimal";
import { parseNumber } from "./numberFormat";
import type {
  CellRef,
  ExcludeRule,
  CellValue,
} from "../types";

// ─── 数据结构 ────────────────────────────────────────────────

export interface ExcelFileData {
  id: string;
  name: string;
  sheets: {
    name: string;
    data: CellValue[][]; // 二维数组，data[row][col]
    json: Record<string, CellValue>[]; // 对象数组（首行作为表头）
  }[];
}

// ─── Excel 解析 ──────────────────────────────────────────────

/**
 * 渲染进程直接解析 Excel 文件（支持拖拽 + 选择文件）
 */
export const parseExcelWithXLSX = (file: File): Promise<ExcelFileData> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, {
          type: "array",
          cellText: true,
          cellDates: true,
        });

        const fileId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
        const sheets = workbook.SheetNames.map((sheetName) => {
          const worksheet = workbook.Sheets[sheetName];

          // 二维数组（最快方式）
          const sheetData = XLSX.utils.sheet_to_json<CellValue[]>(worksheet, {
            header: 1,
            defval: null,
          }) as CellValue[][];

          // 对象数组（首行作为表头）
          const json = XLSX.utils.sheet_to_json<Record<string, CellValue>>(
            worksheet,
            { defval: null }
          );

          return { name: sheetName, data: sheetData, json };
        });

        resolve({ id: fileId, name: file.name, sheets });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        message.error(`解析失败：${file.name} - ${msg}`);
        reject(err);
      }
    };

    reader.onerror = () => reject(new Error("文件读取失败"));
    reader.readAsArrayBuffer(file);
  });
};

// ─── 数值解析 ────────────────────────────────────────────────

// parseNumber 已迁移至 ./numberFormat（与 antd 解耦，便于 Node 环境单测）

// ─── 列值去重 ────────────────────────────────────────────────

/**
 * 获取指定列的所有去重值，用于列值筛选下拉
 * @param fileData 文件数据
 * @param sheetName 工作表名
 * @param column 列字母（如 "A"）
 * @returns 去重排序后的值数组，"(空)" 排在最后
 */
export const getColumnUniqueValues = (
  fileData: ExcelFileData | undefined,
  sheetName: string,
  column: string
): string[] => {
  if (!fileData || !sheetName || !column) return [];
  if (!column.match(/^[A-Z]+$/i)) return [];

  const sheet = fileData.sheets.find((s) => s.name === sheetName);
  if (!sheet || !sheet.data.length) return [];

  try {
    const colIdx = XLSX.utils.decode_col(column.toUpperCase());
    if (colIdx === -1) return [];

    const values = new Set<string>();
    sheet.data.forEach((row) => {
      const cellVal = row[colIdx];
      const strVal =
        cellVal == null || cellVal === "" ? "(空)" : String(cellVal);
      values.add(strVal);
    });

    return Array.from(values).sort((a, b) => {
      if (a === "(空)") return 1;
      if (b === "(空)") return -1;
      return a.localeCompare(b, "zh-CN");
    });
  } catch (err) {
    console.error("获取列值失败:", err);
    return [];
  }
};

// ─── 核心计算引擎 ────────────────────────────────────────────

/**
 * 逐层处理规则，计算最终结果
 *
 * AND/OR 语义说明：
 *   - 第一条规则：从原始数据计算，结果累加到 total
 *   - OR 规则：独立计算（可选择不同工作表），结果累加到 total
 *   - AND 规则：继承上一规则的工作表数据，叠加筛选条件后计算，
 *     结果累加到 total。AND 链筛选条件逐层累积
 *   - 自定义值规则：直接将 value 累加到 total，不受筛选影响
 *
 * 注意：total 始终是所有规则结果的累加和。AND 的作用是让后续规则
 * 在之前筛选结果的基础上继续筛选，而非对同一批数据只求和一次。
 */
export const evaluateCellRefs = (
  refs: CellRef[],
  filesData: Map<string, ExcelFileData>,
  excludes: ExcludeRule[] = []
): number => {
  // 使用高精度累加器收集所有规则结果
  const ruleResults: number[] = [];

  // 为每个工作表维护原始数据和 AND 链处理结果
  const originalSheets = new Map<string, CellValue[][]>();
  const andChainSheets = new Map<string, CellValue[][]>();

  // 初始化：为每个使用到的工作表创建数据副本
  const initSheet = (ref: CellRef) => {
    const fileData = filesData.get(ref.fileId);
    if (!fileData) return;
    const sheet = fileData.sheets.find((s) => s.name === ref.sheetName);
    if (!sheet || !sheet.data.length) return;

    const sheetKey = `${ref.fileId}|${ref.sheetName}`;
    if (!originalSheets.has(sheetKey)) {
      originalSheets.set(sheetKey, [...sheet.data]);
      andChainSheets.set(sheetKey, [...sheet.data]);
    }
  };

  refs.forEach((ref) => {
    if (ref.type !== "custom") initSheet(ref);
  });

  // 逐层处理每个规则
  refs.forEach((ref, index) => {
    // 自定义值直接累加
    if (ref.type === "custom") {
      ruleResults.push(ref.value || 0);
      return;
    }

    const fileData = filesData.get(ref.fileId);
    if (!fileData) return;

    const sheet = fileData.sheets.find((s) => s.name === ref.sheetName);
    if (!sheet || !sheet.data.length) return;

    const sheetKey = `${ref.fileId}|${ref.sheetName}`;
    const logic = ref.logic || "AND";

    // 确保工作表数据已初始化
    initSheet(ref);

    // 获取当前规则的排除条件
    const currentRuleExcludes = excludes.filter(
      (e) =>
        e.fileId === ref.fileId &&
        e.sheetName === ref.sheetName &&
        e.ruleIndex === index
    );

    let currentData: CellValue[][];

    if (index === 0 || logic === "OR") {
      // 第一条规则或 OR 规则：从原始数据开始
      currentData = [...originalSheets.get(sheetKey)!];

      // 列范围类型：先筛选再计算
      if (ref.type === "column" && currentRuleExcludes.length > 0) {
        currentData = filterRowsByExcludesWithLogic(currentData, currentRuleExcludes);
      }

      ruleResults.push(calculateFromData(currentData, ref));

      // OR 规则：重置 AND 链为当前处理后的数据
      if (logic === "OR") {
        const dataToSave =
          ref.type === "column" && currentRuleExcludes.length > 0
            ? currentData
            : [...originalSheets.get(sheetKey)!];
        andChainSheets.set(sheetKey, dataToSave);
      }
    } else {
      // AND 规则：从上一 AND 链结果继续处理
      currentData = [...andChainSheets.get(sheetKey)!];

      // 列范围类型：应用筛选条件（逐层累积）
      if (ref.type === "column" && currentRuleExcludes.length > 0) {
        currentData = filterRowsByExcludesWithLogic(currentData, currentRuleExcludes);
        andChainSheets.set(sheetKey, currentData);
      }

      ruleResults.push(calculateFromData(currentData, ref));
    }
  });

  // 高精度累加所有规则结果
  return decimalSum(ruleResults);
};

// ─── 计算辅助函数 ────────────────────────────────────────────

/** 从数据中根据规则类型计算结果 */
const calculateFromData = (data: CellValue[][], ref: CellRef): number => {
  if (ref.type === "cell" && ref.ref.match(/^[A-Z]+\d+$/i)) {
    const decoded = XLSX.utils.decode_cell(ref.ref.toUpperCase());
    const cellValue = data[decoded.r]?.[decoded.c];
    return parseNumber(cellValue);
  }

  if (ref.type === "row" && /^\d+$/.test(ref.ref)) {
    const rowIdx = parseInt(ref.ref) - 1;
    const row = data[rowIdx];
    if (!row) return 0;
    // 高精度累加整行
    return decimalSum(row.map((v) => parseNumber(v)));
  }

  if (ref.type === "column" && ref.ref.match(/^[A-Z]+$/i)) {
    const colIdx = XLSX.utils.decode_col(ref.ref.toUpperCase());
    const start = (ref.startRow ?? 1) - 1;
    const end = ref.endRow ? ref.endRow - 1 : findLastNonEmptyRow(data, colIdx);

    // 收集列范围内的值，高精度累加
    const values: number[] = [];
    for (let r = start; r <= end; r++) {
      values.push(parseNumber(data[r]?.[colIdx]));
    }
    return decimalSum(values);
  }

  return 0;
};

/** 按规则分组，逐规则累积过滤 */
const filterRowsByExcludesWithLogic = (
  data: CellValue[][],
  excludes: ExcludeRule[]
): CellValue[][] => {
  if (excludes.length === 0) return data;

  // 按规则索引分组
  const groupedByRule = new Map<number, ExcludeRule[]>();
  excludes.forEach((ex) => {
    const ruleIdx = ex.ruleIndex ?? 0;
    if (!groupedByRule.has(ruleIdx)) groupedByRule.set(ruleIdx, []);
    groupedByRule.get(ruleIdx)!.push(ex);
  });

  // 逐规则累积过滤
  let filtered = [...data];
  const sortedRuleIndices = Array.from(groupedByRule.keys()).sort((a, b) => a - b);
  sortedRuleIndices.forEach((ruleIdx) => {
    filtered = applyConditionsToRows(filtered, groupedByRule.get(ruleIdx)!);
  });

  return filtered;
};

/** 对一组条件应用 AND/OR 逻辑，过滤行 */
const applyConditionsToRows = (
  data: CellValue[][],
  conditions: ExcludeRule[]
): CellValue[][] => {
  if (conditions.length === 0) return data;

  return data.filter((row) => {
    // 计算每个条件的匹配结果
    const results = conditions.map((cond) => {
      const colIdx = XLSX.utils.decode_col(cond.excludeColumn.toUpperCase());
      const cellVal = row[colIdx];
      const cellStr =
        cellVal == null || cellVal === "" ? "(空)" : String(cellVal);

      let matches: boolean;

      if (
        cond.filterType === "columnValue" &&
        cond.selectedValues &&
        cond.selectedValues.length > 0
      ) {
        // 列值筛选：检查是否在选中值列表中
        matches = cond.selectedValues.includes(cellStr);
      } else {
        // 关键字筛选：包含匹配
        const keyword = cond.excludeKeyword.toLowerCase();
        matches = cellStr.toLowerCase().includes(keyword);
      }

      // exclude 模式：匹配则排除；include 模式：匹配则保留
      return cond.excludeMode === "include" ? matches : !matches;
    });

    // 根据条件间的逻辑关系组合结果
    let finalResult = results[0];
    for (let i = 1; i < results.length; i++) {
      const logic = conditions[i - 1].conditionLogic || "AND";
      finalResult =
        logic === "AND" ? finalResult && results[i] : finalResult || results[i];
    }

    return finalResult;
  });
};

/** 找列最后非空行 */
const findLastNonEmptyRow = (data: CellValue[][], colIdx: number): number => {
  for (let r = data.length - 1; r >= 0; r--) {
    if (data[r]?.[colIdx] != null && data[r][colIdx] !== "") return r;
  }
  return data.length - 1;
};
