import React, { useState } from "react";
import {
  Layout,
  Tabs,
  theme,
  message,
  Typography,
  Divider,
  Tag,
  Flex,
  type TabsProps,
} from "antd";
import FilePool from "./components/FilePool";
import RuleBuilder from "./components/RuleBuilder";
import { ExcelFileData } from "./utils/xlsxParser";
import { createRoot } from "react-dom/client";
import emptyIcon from "../assets/empty.svg";
import ResultPanel from "./components/ResultPanel";
import HistoryPanel from "./components/HistoryPanel";
import { addHistory } from "./utils/history";
import { HistoryProvider } from "./contexts/HistoryContext";
import ErrorBoundary from "./components/ErrorBoundary";

const { Header, Content, Sider } = Layout;
const { Title, Text } = Typography;

interface CalcTab {
  key: string;
  label: string;
  fileId: string;
  result: number;
  sheetName: string | undefined;
}

const App: React.FC = () => {
  const [files, setFiles] = useState<Map<string, ExcelFileData>>(new Map());
  const [activeTabs, setActiveTabs] = useState<CalcTab[]>([]);
  const [activeKey, setActiveKey] = useState<string>("");
  const [historyCollapsed, setHistoryCollapsed] = useState(false);

  const {
    token: { colorBgContainer },
  } = theme.useToken();

  const handleFilesLoaded = (newFiles: ExcelFileData[]) => {
    const map = new Map(files);
    newFiles.forEach((f) => map.set(f.id, f));
    setFiles(map);
    message.success(`成功加载 ${newFiles.length} 个文件`);
  };

  const handleRemoveFile = (fileId: string) => {
    const map = new Map(files);
    map.delete(fileId);
    setFiles(map);

    const remainingTabs = activeTabs.filter((t) => t.fileId !== fileId);
    setActiveTabs(remainingTabs);
    if (activeKey === fileId && remainingTabs.length > 0) {
      setActiveKey(remainingTabs[0].key);
    }
  };

  const handleClearAllFiles = () => {
    setFiles(new Map());
    setActiveTabs([]);
    setActiveKey("");
  };

  const openFileTab = (file: ExcelFileData) => {
    const existing = activeTabs.find((t) => t.fileId === file.id);
    if (existing) {
      setActiveKey(existing.key);
      return;
    }

    const newTab: CalcTab = {
      key: file.id,
      label: file.name,
      fileId: file.id,
      result: 0,
      sheetName: undefined,
    };

    setActiveTabs([...activeTabs, newTab]);
    setActiveKey(file.id);
  };

  const onTabChange = (key: string) => setActiveKey(key);

  const onTabEdit: TabsProps["onEdit"] = (targetKey, action) => {
    if (action === "remove") {
      let newActiveKey = activeKey;
      const newTabs = activeTabs.filter((t) => t.key !== targetKey);
      if (activeKey === targetKey && newTabs.length > 0) {
        newActiveKey = newTabs[newTabs.length - 1].key;
      }
      setActiveTabs(newTabs);
      setActiveKey(newActiveKey);
    }
  };

  const updateTabResult = (
    fileId: string,
    result: number,
    sheetName: string | undefined
  ) => {
    // 比较前后结果，避免重复计算时写入重复历史
    const prevTab = activeTabs.find((t) => t.fileId === fileId);
    const prevResult = prevTab?.result;

    setActiveTabs((tabs) =>
      tabs.map((t) => (t.fileId === fileId ? { ...t, result, sheetName } : t))
    );

    // 结果变化时才记录历史（0 也是合法财务结果）
    if (result !== prevResult) {
      const file = files.get(fileId);
      if (file) {
        addHistory({
          fileName: file.name,
          sheetName,
          result,
        });
      }
    }
  };

  const handleResultNameChange = (fileId: string, newName: string) => {
    setActiveTabs((prevTabs) =>
      prevTabs.map((tab) => {
        if (tab.fileId === fileId) {
          return { ...tab, sheetName: newName };
        }
        return tab;
      })
    );
  };

  return (
    <Layout style={{ height: "100vh" }}>
      <Header
        style={{
          background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
          color: "white",
          fontSize: 22,
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          fontWeight: "bold",
          boxShadow: "0 4px 20px rgba(102, 126, 234, 0.3)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <span style={{ position: "relative", zIndex: 1 }}>指指点点</span>
        {/* 添加装饰性元素增强未来感 */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            right: "10%",
            width: "100px",
            height: "100px",
            background: "rgba(255, 255, 255, 0.1)",
            borderRadius: "50%",
            transform: "translateY(-50%)",
            filter: "blur(20px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "20%",
            right: "20%",
            width: "50px",
            height: "50px",
            background: "rgba(255, 255, 255, 0.08)",
            borderRadius: "50%",
            filter: "blur(15px)",
          }}
        />
      </Header>

      <Layout>
        <Sider
          width="25%"
          style={{ background: colorBgContainer, padding: 12 }}
        >
          <FilePool
            files={Array.from(files.values())}
            onFilesLoaded={handleFilesLoaded}
            onRemoveFile={handleRemoveFile}
            onFileClick={openFileTab}
            onClearAll={handleClearAllFiles}
          />
        </Sider>

        <Content
          style={{
            background: colorBgContainer,
            padding: "12px 12px 12px 0",
            display: "flex",
            flexDirection: "column",
            overflow: "visible",
          }}
        >
          <Flex style={{ position: "relative", overflow: "visible" }}>
            {activeTabs.length === 0 ? (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "column",
                  color: "#aaa",
                }}
              >
                <div>
                  <img src={emptyIcon} alt="empty" />
                </div>
                <Title level={3} type="secondary">
                  从左侧文件列表点击开始计算
                </Title>
                <Text type="secondary">
                  支持多文件并行计算 + 高级筛选 + 自定义值
                </Text>
              </div>
            ) : (
              <Tabs
                type="editable-card"
                hideAdd
                activeKey={activeKey}
                onChange={onTabChange}
                onEdit={onTabEdit}
                tabBarGutter={8}
                style={{ 
                  width: historyCollapsed ? "100%" : "65%",
                  transition: "width 0.3s ease",
                }}
                items={activeTabs.map((tab) => {
                  const file = files.get(tab.fileId);
                  const result = tab.result;

                  return {
                    key: tab.key,
                    label: (
                      <span>
                        <Text ellipsis={{ tooltip: file?.name }} style={{ maxWidth: 220 }}>
                          {file?.name || "加载中..."}
                        </Text>
                        {result !== 0 && (
                          <Tag color="green" style={{ marginLeft: 8 }}>
                            {result.toLocaleString()}
                          </Tag>
                        )}
                      </span>
                    ),
                    children: (
                      <div
                        style={{
                          height: "100%",
                          display: "flex",
                          flexDirection: "column",
                        }}
                      >
                        {/* 规则构建区 */}
                        {file && (
                          <RuleBuilder
                            filesData={files}
                            currentFileId={file.id}
                            onCalculate={(res) =>
                              updateTabResult(file.id, res, tab.sheetName)
                            }
                          />
                        )}

                        {/* 超大结果展示区（固定在底部） */}
                        <Divider style={{ margin: "16px 0" }} />
                        {/* 结果展示区 */}
                        <ResultPanel
                          result={result}
                          initialResultName={tab.sheetName}
                          onNameChange={(newName) =>
                            handleResultNameChange(file.id, newName)
                          }
                        />
                      </div>
                    ),
                  };
                })}
              />
            )}

            {/* 历史记录侧边抽屉 */}
            <div
              style={{
                width: historyCollapsed ? "40px" : "35%",
                marginLeft: historyCollapsed ? 0 : 12,
                transition: "all 0.3s ease",
                position: "relative",
                height: 'calc(100vh - 90px)',
                overflow: "visible",
              }}
            >
              <HistoryPanel 
                collapsed={historyCollapsed}
                onToggle={() => setHistoryCollapsed(!historyCollapsed)}
              />
            </div>
          </Flex>
        </Content>
      </Layout>
    </Layout>
  );
};

const root = createRoot(document.body);
root.render(
  <HistoryProvider>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </HistoryProvider>
);
