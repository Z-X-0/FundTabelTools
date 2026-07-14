import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Tray,
  Menu,
  nativeImage,
} from "electron";
import path, { dirname } from "node:path";
import fs from "node:fs";
import started from "electron-squirrel-startup";
import { fileURLToPath } from "node:url";

// Vite 插件注入的全局变量
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

let tray: Tray | null = null;
let mainWindow: BrowserWindow | null = null;

const __filename = fileURLToPath(import.meta.url);
const __dirname2 = dirname(__filename);

// ─── 图标加载（统一入口） ────────────────────────────────────

/**
 * 尝试从多个路径加载图标，返回 nativeImage
 *
 * 按顺序尝试：
 *   1. createFromPath
 *   2. 读取 Buffer 再 createFromBuffer
 *   3. 如果是 .icns，尝试同名 .png 后备
 */
function loadIconFromPaths(paths: string[]): Electron.NativeImage | null {
  for (const iconPath of paths) {
    if (!fs.existsSync(iconPath)) continue;

    let image = nativeImage.createFromPath(iconPath);
    if (!image.isEmpty()) return image;

    // createFromPath 失败时尝试 Buffer
    try {
      const buffer = fs.readFileSync(iconPath);
      image = nativeImage.createFromBuffer(buffer);
      if (!image.isEmpty()) return image;
    } catch {
      // 继续尝试下一个路径
    }

    // ICNS 失败时尝试同名 PNG
    if (iconPath.endsWith(".icns")) {
      const pngPath = iconPath.replace(/\.icns$/, ".png");
      if (fs.existsSync(pngPath)) {
        image = nativeImage.createFromPath(pngPath);
        if (!image.isEmpty()) return image;
        try {
          const buffer = fs.readFileSync(pngPath);
          image = nativeImage.createFromBuffer(buffer);
          if (!image.isEmpty()) return image;
        } catch {
          // 继续尝试
        }
      }
    }
  }
  return null;
}

/** 获取图标可能存在的路径列表（区分开发/生产、平台） */
function getIconPaths(): string[] {
  const isDev = !app.isPackaged;
  const ext =
    process.platform === "win32"
      ? "icon.ico"
      : process.platform === "darwin"
        ? "icon.icns"
        : "icon.png";

  if (isDev) {
    return [path.join(process.cwd(), "public", "icons", ext)];
  }

  // 生产环境：尝试多个可能的位置
  const paths: string[] = [];

  if (process.platform === "darwin") {
    paths.push(path.join(process.resourcesPath, "icon.icns"));
    paths.push(path.join(process.resourcesPath, "icons", "icon.icns"));
    paths.push(path.join(app.getAppPath(), "..", "icon.icns"));
    paths.push(path.join(process.resourcesPath, "..", "icon.icns"));
  } else if (process.platform === "win32") {
    paths.push(path.join(process.resourcesPath, "icon.ico"));
  } else {
    paths.push(path.join(process.resourcesPath, "icon.png"));
  }

  return paths;
}

/** 获取窗口图标路径 */
function getWindowIcon(): string {
  const isDev = !app.isPackaged;

  if (process.platform === "win32") {
    if (isDev) {
      return path.join(process.cwd(), "public", "icons", "icon.ico");
    }
    return path.join(process.resourcesPath, "icon.ico");
  }

  // 其他平台返回第一个存在的路径
  const paths = getIconPaths();
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return paths[0] || "";
}

// ─── 窗口创建 ────────────────────────────────────────────────

const createWindow = () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  const windowOptions: Electron.BrowserWindowConstructorOptions = {
    icon: getWindowIcon(),
    width: 1350,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname2, "preload.js"),
    },
  };

  mainWindow = new BrowserWindow(windowOptions);

  // 生产环境完全隐藏菜单栏
  if (app.isPackaged) {
    mainWindow.setMenuBarVisibility(false);
  }

  mainWindow.on("close", (event) => {
    const isQuitting = (app as unknown as { isQuitting?: boolean }).isQuitting;
    if (!isQuitting) {
      event.preventDefault();
      mainWindow!.hide();
    } else {
      mainWindow = null;
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow!.show());

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname2, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
    );
  }

  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
};

// ─── 托盘 ────────────────────────────────────────────────────

function createTray() {
  const iconPaths = getIconPaths();
  let icon = loadIconFromPaths(iconPaths);

  if (!icon || icon.isEmpty()) {
    console.error("无法加载托盘图标，使用空图标作为后备");
    icon = nativeImage.createEmpty();
  }

  // 平台适配尺寸
  const size = process.platform === "win32" ? 32 : 22;
  tray = new Tray(icon.resize({ width: size, height: size }));

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "显示主窗口",
      click: () => {
        const win = BrowserWindow.getAllWindows()[0];
        if (win) {
          if (win.isMinimized()) win.restore();
          win.focus();
        }
      },
    },
    { type: "separator" },
    {
      label: "退出应用",
      click: () => {
        (app as unknown as { isQuitting: boolean }).isQuitting = true;
        BrowserWindow.getAllWindows().forEach((win) => win.destroy());
        if (tray) {
          tray.destroy();
          tray = null;
        }
        // macOS 上用 exit 确保真正退出
        if (process.platform === "darwin") {
          app.exit(0);
        } else {
          app.quit();
        }
      },
    },
  ]);

  tray.setToolTip("指指点点 - 让统计更简单");
  tray.setContextMenu(contextMenu);

  tray.on("click", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isVisible()) win.focus();
      else win.show();
    }
  });
}

// ─── macOS Dock 图标 ─────────────────────────────────────────

function setDockIcon() {
  if (process.platform !== "darwin") return;
  if (!app.dock) return;

  const iconPaths = getIconPaths();
  const icon = loadIconFromPaths(iconPaths);

  if (!icon || icon.isEmpty()) {
    console.error("无法加载 Dock 图标");
    return;
  }

  app.dock.setIcon(icon);
}

// ─── 生命周期 ────────────────────────────────────────────────

app.on("before-quit", () => {
  (app as unknown as { isQuitting: boolean }).isQuitting = true;
});

app.on("ready", () => {
  (app as unknown as { isQuitting: boolean }).isQuitting = false;
  setDockIcon();
  createWindow();
  createTray();
});

// 打开文件对话框
ipcMain.handle("dialog:openFile", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Excel Files", extensions: ["xlsx", "xls"] }],
  });
  if (canceled) return [];
  return filePaths;
});

// 读取文件内容
ipcMain.handle("file:readFile", async (_event, filePath: string) =>
  fs.promises.readFile(filePath, "utf-8")
);

// 写入文件内容
ipcMain.handle(
  "file:writeFile",
  async (_event, filePath: string, data: string) =>
    fs.promises.writeFile(filePath, data)
);

// 检查文件是否存在
ipcMain.handle("file:fileExists", async (_event, filePath: string) =>
  fs.promises
    .access(filePath)
    .then(() => true)
    .catch(() => false)
);

// 提供用户数据路径
ipcMain.handle("app:getUserDataPath", () => app.getPath("userData"));

app.on("window-all-closed", () => {
  // 托盘应用：不退出
});

app.on("activate", () => {
  const windows = BrowserWindow.getAllWindows();
  if (windows.length === 0) {
    createWindow();
  } else {
    windows.forEach((win) => {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    });
  }
});
