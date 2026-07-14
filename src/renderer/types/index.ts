/** 排除/筛选条件的逻辑关系（与下一个条件的关系） */
export type ConditionLogic = "AND" | "OR";

/** 筛选类型：关键字匹配 或 列值选择 */
export type FilterType = "keyword" | "columnValue";

/** 筛选模式：排除匹配项 或 仅保留匹配项 */
export type FilterMode = "exclude" | "include";

/** 规则取值类型 */
export type RuleType = "cell" | "row" | "column" | "custom";

/** 规则间逻辑关系 */
export type RuleLogic = "AND" | "OR";

/** 单条筛选/排除条件 */
export interface ExcludeCondition {
  key: string;
  column: string;
  keyword: string;
  mode: FilterMode;
  logic: ConditionLogic;
  filterType: FilterType;
  selectedValues?: string[];
}

/** 单条计算规则 */
export interface RuleItem {
  key: string;
  logic: RuleLogic;
  fileId: string;
  sheetName: string;
  type: RuleType;
  ref: string;
  startRow?: number;
  endRow?: number;
  value?: number;
  description?: string;
  enableExclude: boolean;
  excludeConditions: ExcludeCondition[];
}

/** 计算引用（传给 evaluateCellRefs） */
export interface CellRef {
  type: RuleType;
  sheetName: string;
  fileId: string;
  fileName: string;
  ref: string;
  startRow?: number;
  endRow?: number;
  value?: number;
  logic?: RuleLogic;
}

/** 排除规则（传给 evaluateCellRefs） */
export interface ExcludeRule {
  fileId: string;
  sheetName: string;
  excludeColumn: string;
  excludeKeyword: string;
  excludeMode: FilterMode;
  conditionLogic?: ConditionLogic;
  filterType?: FilterType;
  selectedValues?: string[];
  ruleIndex?: number;
  conditionIndex?: number;
}

/** Excel 单元格值类型 */
export type CellValue = number | string | boolean | null | undefined;
