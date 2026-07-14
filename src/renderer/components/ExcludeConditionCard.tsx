import React from "react";
import { Card, Select, Input, Space, Button } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import type { ExcludeCondition } from "../types";

const { Option } = Select;

interface ExcludeConditionCardProps {
  condition: ExcludeCondition;
  index: number;
  isLast: boolean;
  /** 当前列可选值（filterType 为 columnValue 时使用） */
  columnValues: string[];
  /** 更新条件字段 */
  onUpdate: (patch: Partial<ExcludeCondition>) => void;
  onRemove: () => void;
}

/**
 * 单条筛选/排除条件卡片
 * 从 RuleBuilder 拆分，负责条件 UI 渲染与字段更新回调
 */
const ExcludeConditionCard: React.FC<ExcludeConditionCardProps> = ({
  condition,
  index,
  isLast,
  columnValues,
  onUpdate,
  onRemove,
}) => {
  return (
    <Card size="small" style={{ background: "#f9f9f9" }}>
      <Space wrap>
        <span style={{ fontWeight: 500 }}>{index + 1}.</span>

        {/* 筛选模式：排除 / 仅保留 */}
        <Select
          value={condition.mode}
          onChange={(v) => onUpdate({ mode: v })}
          style={{ width: 120 }}
        >
          <Option value="exclude">排除包含</Option>
          <Option value="include">仅保留包含</Option>
        </Select>

        {/* 筛选类型：关键字 / 列值 */}
        <Select
          value={condition.filterType}
          onChange={(v) =>
            onUpdate({
              filterType: v,
              // 切换类型时重置对应字段
              selectedValues: v === "columnValue" ? [] : undefined,
              keyword: v === "keyword" ? condition.keyword : "",
            })
          }
          style={{ width: 100 }}
        >
          <Option value="keyword">关键字</Option>
          <Option value="columnValue">列值</Option>
        </Select>

        {/* 列名输入 */}
        <Input
          placeholder="列（如 A）"
          value={condition.column}
          onChange={(e) =>
            onUpdate({
              column: e.target.value.toUpperCase(),
              // 列改变时重置选中的值
              selectedValues:
                condition.filterType === "columnValue" ? [] : condition.selectedValues,
            })
          }
          style={{ width: 80 }}
        />

        {/* 根据筛选类型显示不同输入控件 */}
        {condition.filterType === "keyword" ? (
          <Input
            placeholder="关键字"
            value={condition.keyword}
            onChange={(e) => onUpdate({ keyword: e.target.value })}
            style={{ width: 150 }}
          />
        ) : (
          <Select
            mode="multiple"
            placeholder="选择列值"
            value={condition.selectedValues || []}
            onChange={(values) => onUpdate({ selectedValues: values })}
            style={{ width: 200 }}
            maxTagTextLength={2}
            maxTagCount="responsive"
            disabled={!condition.column || columnValues.length === 0}
            notFoundContent={!condition.column ? "请先输入列名" : "无数据"}
          >
            {columnValues.map((val) => (
              <Option key={val} value={val}>
                {val}
              </Option>
            ))}
          </Select>
        )}

        {/* 逻辑关系选择器（最后一个条件不显示） */}
        {!isLast && (
          <Select
            value={condition.logic}
            onChange={(v) => onUpdate({ logic: v })}
            style={{ width: 60 }}
          >
            <Option value="AND">且</Option>
            <Option value="OR">或</Option>
          </Select>
        )}

        <Button
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={onRemove}
        />
      </Space>
    </Card>
  );
};

export default ExcludeConditionCard;
