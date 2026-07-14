import React from "react";
import { Button, Card, Select, Input, Space, Tag, Switch, InputNumber, Collapse } from "antd";
import {
  DeleteOutlined,
  FilterOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import ExcelTree from "./ExcelTree";
import ExcludeConditionCard from "./ExcludeConditionCard";
import { getColumnUniqueValues, type ExcelFileData } from "../utils/xlsxParser";
import type { RuleItem, ExcludeCondition } from "../types";

const { Panel } = Collapse;
const { Option } = Select;

interface RuleCardProps {
  rule: RuleItem;
  index: number;
  filesData: Map<string, ExcelFileData>;
  usedSheets: Set<string>;
  /** 更新规则字段 */
  onUpdateField: (field: keyof RuleItem, value: unknown) => void;
  /** 设置工作表（fileId + sheetName 一起更新） */
  onSetSheet: (fileId: string, sheetName: string) => void;
  onRemove: () => void;
  /** 添加筛选条件 */
  onAddExcludeCondition: () => void;
  /** 删除筛选条件 */
  onRemoveExcludeCondition: (condKey: string) => void;
  /** 更新筛选条件字段 */
  onUpdateExcludeCondition: (
    condKey: string,
    patch: Partial<ExcludeCondition>
  ) => void;
}

/**
 * 单条规则卡片
 * 从 RuleBuilder 拆分，负责规则 UI + 筛选条件列表渲染
 */
const RuleCard: React.FC<RuleCardProps> = ({
  rule,
  index,
  filesData,
  usedSheets,
  onUpdateField,
  onSetSheet,
  onRemove,
  onAddExcludeCondition,
  onRemoveExcludeCondition,
  onUpdateExcludeCondition,
}) => {
  // 仅 column 类型支持筛选
  const excludeDisabled = !rule.fileId || !rule.sheetName || rule.type !== "column";

  return (
    <Card
      size="small"
      title={
        <Space>
          {index > 0 && (
            <Select
              value={rule.logic}
              onChange={(v) => onUpdateField("logic", v)}
              size="small"
              style={{ width: 74 }}
            >
              <Option value="AND">AND</Option>
              <Option value="OR">OR</Option>
            </Select>
          )}
          <Tag color="blue">主规则 {index + 1}</Tag>
        </Space>
      }
      extra={
        <Button
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={onRemove}
        />
      }
    >
      <Space orientation="vertical" style={{ width: "100%" }} size="middle">
        {/* 主规则区域 */}
        <Space wrap>
          {/* AND 规则继承上一规则的工作表，不显示选择器 */}
          {index === 0 || rule.logic === "OR" ? (
            <ExcelTree
              filesData={filesData}
              value={
                rule.fileId && rule.sheetName
                  ? `${rule.fileId}|${rule.sheetName}`
                  : undefined
              }
              onChange={(v) => {
                const [fileId, sheetName] = v.split("|");
                onSetSheet(fileId, sheetName);
              }}
              placeholder="选择工作表"
              usedSheets={usedSheets}
            />
          ) : (
            <Tag color="purple" style={{ padding: "4px 12px" }}>
              继续处理上一规则的数据
            </Tag>
          )}

          {/* 规则类型选择 */}
          <Select
            value={rule.type}
            onChange={(v) => onUpdateField("type", v)}
            style={{ width: 120 }}
          >
            <Option value="cell">单元格</Option>
            <Option value="row">整行</Option>
            <Option value="column">整列（范围）</Option>
            <Option value="custom">自定义值</Option>
          </Select>

          {/* 引用输入 */}
          {rule.type !== "custom" ? (
            <Input
              placeholder={
                rule.type === "cell" ? "A1" : rule.type === "row" ? "5" : "B"
              }
              value={rule.ref}
              onChange={(e) =>
                onUpdateField("ref", e.target.value.toUpperCase())
              }
              style={{ width: 100 }}
            />
          ) : (
            <Space>
              <Input
                placeholder="说明（如：固定费用）"
                value={rule.description}
                onChange={(e) =>
                  onUpdateField("description", e.target.value)
                }
              />
              <InputNumber
                value={rule.value}
                onChange={(v) => onUpdateField("value", v as number)}
              />
            </Space>
          )}

          {/* 列范围：起始/结束行 */}
          {rule.type === "column" && (
            <Space>
              <InputNumber
                min={1}
                placeholder="起始行"
                value={rule.startRow}
                onChange={(v) => onUpdateField("startRow", v as number)}
              />
              <span>~</span>
              <InputNumber
                min={1}
                placeholder="结束行（留空=最后）"
                title="留空=最后"
                value={rule.endRow}
                onChange={(v) => onUpdateField("endRow", v as number)}
              />
            </Space>
          )}
        </Space>

        {/* 筛选规则折叠面板 */}
        <Collapse ghost activeKey={rule.enableExclude ? "exclude" : ""}>
          <Panel
            header={
              <Space>
                <Switch
                  checkedChildren="已启用筛选"
                  unCheckedChildren="点击启用筛选/排除"
                  checked={rule.enableExclude}
                  disabled={excludeDisabled}
                  onChange={(v) => onUpdateField("enableExclude", v)}
                />
                <FilterOutlined
                  style={{ color: rule.enableExclude ? "#1890ff" : "#aaa" }}
                />
                <span
                  style={{
                    color: rule.enableExclude ? "#1890ff" : "#999",
                  }}
                >
                  {excludeDisabled && rule.type !== "column"
                    ? "仅列范围类型支持筛选"
 : !rule.fileId || !rule.sheetName
                      ? "请先选择工作表"
                      : rule.enableExclude
                        ? `已启用 ${rule.excludeConditions.length} 条筛选条件`
                        : "添加筛选条件（如排除“测试”行）"}
                </span>
              </Space>
            }
            key="exclude"
            showArrow={false}
          >
            <Space
              orientation="vertical"
              style={{ width: "100%", marginTop: 8 }}
              size="small"
            >
              {rule.excludeConditions.map((cond, i) => {
                const columnValues =
                  cond.filterType === "columnValue"
                    ? getColumnUniqueValues(
                        filesData.get(rule.fileId),
                        rule.sheetName,
                        cond.column
                      )
                    : [];

                return (
                  <ExcludeConditionCard
                    key={cond.key}
                    condition={cond}
                    index={i}
                    isLast={i === rule.excludeConditions.length - 1}
                    columnValues={columnValues}
                    onUpdate={(patch) =>
                      onUpdateExcludeCondition(cond.key, patch)
                    }
                    onRemove={() => onRemoveExcludeCondition(cond.key)}
                  />
                );
              })}
              <Button
                type="dashed"
                size="small"
                block
                icon={<PlusOutlined />}
                onClick={onAddExcludeCondition}
              >
                添加筛选条件
              </Button>
            </Space>
          </Panel>
        </Collapse>
      </Space>
    </Card>
  );
};

export default RuleCard;
