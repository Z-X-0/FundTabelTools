import React, { useState, useMemo, useRef } from "react";
import {
  Button,
  Space,
  message,
  Popconfirm,
  ConfigProvider,
} from "antd";
import { PlusOutlined, ClearOutlined } from "@ant-design/icons";
import RuleCard from "./RuleCard";
import { evaluateCellRefs, type ExcelFileData } from "../utils/xlsxParser";
import type { RuleItem, ExcludeCondition, CellRef, ExcludeRule } from "../types";
import { createStyles } from "antd-style";

/** 按钮渐变样式 */
const useStyle = createStyles(({ prefixCls, css }) => ({
  linearGradientButton: css`
    &.${prefixCls}-btn-primary:not([disabled]):not(
        .${prefixCls}-btn-dangerous
      ) {
      > span {
        position: relative;
      }
      &::before {
        content: "";
        background: linear-gradient(135deg, #6253e1, #04befe);
        position: absolute;
        inset: -1px;
        opacity: 1;
        transition: all 0.3s;
        border-radius: inherit;
      }
      &:hover::before {
        opacity: 0;
      }
    }
  `,
}));

interface RuleBuilderProps {
  filesData: Map<string, ExcelFileData>;
  currentFileId?: string;
  onCalculate: (result: number) => void;
}

/** 生成唯一 key（避免 Date.now 同毫秒冲突） */
const genKey = (): string =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

const RuleBuilder: React.FC<RuleBuilderProps> = ({
  filesData,
  currentFileId,
  onCalculate,
}) => {
  const [rules, setRules] = useState<RuleItem[]>([]);
  const rulesContainerRef = useRef<HTMLDivElement>(null);
  const { styles } = useStyle();

  // ─── 规则 CRUD（全部使用函数式更新，避免竞态） ───────────────

  const addRule = () => {
    setRules((prev) => {
      const newRule: RuleItem = {
        key: genKey(),
        logic: "AND",
        fileId: currentFileId || "",
        sheetName: "",
        type: "cell",
        ref: "",
        enableExclude: false,
        excludeConditions: [],
      };
      // AND 规则继承上一个规则的表信息
      if (prev.length > 0) {
        const lastRule = prev[prev.length - 1];
        newRule.fileId = lastRule.fileId;
        newRule.sheetName = lastRule.sheetName;
      }
      return [...prev, newRule];
    });
    setTimeout(() => {
      if (rulesContainerRef.current) {
        rulesContainerRef.current.scrollTop =
          rulesContainerRef.current.scrollHeight;
      }
    }, 100);
  };

  const removeRule = (key: string) => {
    setRules((prev) => {
      const remaining = prev.filter((r) => r.key !== key);
      if (remaining.length === 0) {
        onCalculate(0);
      }
      return remaining;
    });
  };

  const clearRules = () => {
    setRules([]);
    onCalculate(0);
    message.success("已清空所有规则");
  };

  /** 更新规则字段（处理 logic 切换时的连带逻辑） */
  const updateRule = (key: string, field: keyof RuleItem, value: unknown) => {
    setRules((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const updated = { ...r, [field]: value } as RuleItem;

        if (field === "logic") {
          const ruleIndex = prev.findIndex((ru) => ru.key === key);
          if (value === "AND" && ruleIndex > 0) {
            const prevRule = prev[ruleIndex - 1];
            updated.fileId = prevRule.fileId;
            updated.sheetName = prevRule.sheetName;
          }
          updated.enableExclude = false;
          updated.excludeConditions = [];
        }

        return updated;
      })
    );
  };

  /** 一次性更新 fileId + sheetName */
  const setRuleSheet = (key: string, fileId: string, sheetName: string) => {
    setRules((prev) =>
      prev.map((r) => (r.key === key ? { ...r, fileId, sheetName } : r))
    );
  };

  // ─── 筛选条件 CRUD ──────────────────────────────────────────

  const addExcludeCondition = (ruleKey: string) => {
    setRules((prev) =>
      prev.map((r) => {
        if (r.key !== ruleKey) return r;
        const newCond: ExcludeCondition = {
          key: genKey(),
          column: "",
          keyword: "",
          mode: "exclude",
          logic: "AND",
          filterType: "keyword",
          selectedValues: [],
        };
        return { ...r, excludeConditions: [...r.excludeConditions, newCond] };
      })
    );
  };

  const removeExcludeCondition = (ruleKey: string, condKey: string) => {
    setRules((prev) =>
      prev.map((r) => {
        if (r.key !== ruleKey) return r;
        return {
          ...r,
          excludeConditions: r.excludeConditions.filter(
            (c) => c.key !== condKey
          ),
        };
      })
    );
  };

  /** 更新筛选条件字段（统一入口，替代原先 6+ 处重复的 map 嵌套） */
  const updateExcludeCondition = (
    ruleKey: string,
    condKey: string,
    patch: Partial<ExcludeCondition>
  ) => {
    setRules((prev) =>
      prev.map((r) => {
        if (r.key !== ruleKey) return r;
        return {
          ...r,
          excludeConditions: r.excludeConditions.map((c) =>
            c.key === condKey ? { ...c, ...patch } : c
          ),
        };
      })
    );
  };

  // ─── 派生数据 ──────────────────────────────────────────────

  const usedSheets = useMemo(() => {
    const set = new Set<string>();
    rules.forEach((rule) => {
      if (rule.fileId && rule.sheetName) {
        set.add(`${rule.fileId}|${rule.sheetName}`);
      }
    });
    return set;
  }, [rules]);

  // ─── 计算 ──────────────────────────────────────────────────

  const calculate = () => {
    if (rules.length === 0) return message.warning("请至少添加一条规则");

    const refs: CellRef[] = [];
    const excludes: ExcludeRule[] = [];

    rules.forEach((rule, index) => {
      if (!rule.sheetName) return;

      refs.push({
        type: rule.type,
        sheetName: rule.sheetName,
        fileId: rule.fileId,
        fileName: filesData.get(rule.fileId)?.name || "",
        ref: rule.type === "custom" ? "custom" : rule.ref,
        startRow: rule.startRow,
        endRow: rule.endRow,
        value: rule.value,
        logic: index === 0 ? "AND" : rule.logic,
      });

      if (rule.enableExclude && rule.excludeConditions.length > 0) {
        rule.excludeConditions.forEach((cond, condIndex) => {
          excludes.push({
            fileId: rule.fileId,
            sheetName: rule.sheetName,
            excludeColumn: cond.column,
            excludeKeyword: cond.keyword,
            excludeMode: cond.mode,
            conditionLogic: cond.logic,
            filterType: cond.filterType,
            selectedValues: cond.selectedValues,
            ruleIndex: index,
            conditionIndex: condIndex,
          });
        });
      }
    });

    const total = evaluateCellRefs(refs, filesData, excludes);
    onCalculate(total);

    const processInfo = rules
      .map((rule, index) => {
        const hasExcludes =
          rule.enableExclude && rule.excludeConditions.length > 0;
        const logicLabel = index > 0 ? `[${rule.logic}] ` : "";
        return `${logicLabel}规则${index + 1}: ${
          hasExcludes
            ? `含${rule.excludeConditions.length}个筛选条件`
            : "无筛选"
        }`;
      })
      .join(" → ");

    message.success(
      `逐层处理完成！${processInfo} → 结果：${total.toLocaleString()}`
    );
  };

  // ─── 渲染 ──────────────────────────────────────────────────

  return (
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <div
        ref={rulesContainerRef}
        style={{ overflow: "auto", width: "100%", maxHeight: "38vh" }}
      >
        <Space orientation="vertical" style={{ width: "100%" }}>
          {rules.map((rule, index) => (
            <RuleCard
              key={rule.key}
              rule={rule}
              index={index}
              filesData={filesData}
              usedSheets={usedSheets}
              onUpdateField={(field, value) =>
                updateRule(rule.key, field, value)
              }
              onSetSheet={(fileId, sheetName) =>
                setRuleSheet(rule.key, fileId, sheetName)
              }
              onRemove={() => removeRule(rule.key)}
              onAddExcludeCondition={() => addExcludeCondition(rule.key)}
              onRemoveExcludeCondition={(condKey) =>
                removeExcludeCondition(rule.key, condKey)
              }
              onUpdateExcludeCondition={(condKey, patch) =>
                updateExcludeCondition(rule.key, condKey, patch)
              }
            />
          ))}
        </Space>
      </div>

      <ConfigProvider button={{ className: styles.linearGradientButton }}>
        <Space orientation="vertical" size={20} style={{ width: "100%" }}>
          <Button
            type="dashed"
            onClick={addRule}
            block
            size="large"
            icon={<PlusOutlined />}
          >
            添加新规则
          </Button>
          <Button
            type="primary"
            size="large"
            onClick={calculate}
            block
            disabled={rules.length === 0}
          >
            计算结果
          </Button>
          <Popconfirm
            title="确定要清空所有规则吗？"
            description="此操作不可恢复"
            onConfirm={clearRules}
            okText="确定清空"
            cancelText="取消"
            okButtonProps={{ danger: true }}
          >
            <Button danger icon={<ClearOutlined />} style={{ flex: 1 }}>
              重置所有规则
            </Button>
          </Popconfirm>
        </Space>
      </ConfigProvider>
    </Space>
  );
};

export default RuleBuilder;
