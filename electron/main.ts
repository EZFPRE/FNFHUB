import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { autoUpdater } from 'electron-updater';

let BACKEND_PORT = 8765;
let BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

async function findAvailablePort(start = 8765, end = 8795): Promise<number> {
  for (let port = start; port <= end; port++) {
    const available = await new Promise<boolean>((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(false));
      server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
    });
    if (available) return port;
  }
  throw new Error('Не найден свободный локальный порт для Python-сервиса Just FNF (8765–8795).');
}
let backendProcess: ChildProcess | null = null;
let eloIntegrationEnabled = true;
function getEloSettingsPath(): string { return path.join(app.getPath('userData'), 'elo-settings.json'); }
function loadEloSettings(): void {
  try { const parsed = JSON.parse(fs.readFileSync(getEloSettingsPath(), 'utf8')); eloIntegrationEnabled = parsed.enabled !== false; }
  catch { eloIntegrationEnabled = true; }
}
function saveEloSettings(): void {
  try { fs.mkdirSync(path.dirname(getEloSettingsPath()), { recursive: true }); fs.writeFileSync(getEloSettingsPath(), JSON.stringify({ enabled: eloIntegrationEnabled }, null, 2), 'utf8'); }
  catch (error) { console.error('[Just FNF Elo] Не удалось сохранить настройки:', error); }
}

let backendReused = false;
let mainWindow: BrowserWindow | null = null;
let lastUpdaterStatus: Record<string, unknown> = { status: 'idle' };
let eloRuntimeStatus: Record<string, unknown> = {
  state: 'not-running',
  message: 'Игра не запущена. Запусти V-Slice через Just FNF.',
  updated_at: Date.now(),
};

function publishEloRuntimeStatus(status: Record<string, unknown>): void {
  eloRuntimeStatus = { ...status, updated_at: Date.now() };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('elo:runtime-status', eloRuntimeStatus);
  }
}


function publishUpdaterStatus(status: Record<string, unknown>): void {
  lastUpdaterStatus = status;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', status);
  }
}

function configureAutoUpdater(): void {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;

  autoUpdater.on('checking-for-update', () => publishUpdaterStatus({ status: 'checking', message: 'Проверяю GitHub Releases…' }));
  autoUpdater.on('update-available', (info) => publishUpdaterStatus({ status: 'available', version: info.version, message: `Найдена версия ${info.version}. Начинаю загрузку.` }));
  autoUpdater.on('update-not-available', (info) => publishUpdaterStatus({ status: 'not-available', version: info.version, message: 'Установлена последняя версия.' }));
  autoUpdater.on('download-progress', (progress) => publishUpdaterStatus({ status: 'downloading', percent: progress.percent, transferred: progress.transferred, total: progress.total, message: 'Скачиваю обновление…' }));
  autoUpdater.on('update-downloaded', (info) => publishUpdaterStatus({ status: 'downloaded', version: info.version, message: `Версия ${info.version} скачана и готова к установке.` }));
  autoUpdater.on('error', (error) => publishUpdaterStatus({ status: 'error', message: error.message || 'Ошибка автообновления.' }));
}

function getBackendDirectory(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'python_backend')
    : path.join(app.getAppPath(), 'python_backend');
}

function getPythonExecutable(): { command: string; args: string[] } {
  const localVenvPython = path.join(
    getBackendDirectory(),
    '.venv',
    'Scripts',
    'python.exe',
  );

  if (fs.existsSync(localVenvPython)) {
    return { command: localVenvPython, args: [] };
  }

  const configuredPython = process.env.FNF_HUB_PYTHON;
  if (configuredPython && fs.existsSync(configuredPython)) {
    return { command: configuredPython, args: [] };
  }

  // Windows Python Launcher fallback. Set FNF_HUB_PYTHON if your setup differs.
  return { command: 'py', args: ['-3.11'] };
}

async function startBackend(): Promise<void> {
  // Reuse our own backend if present; never collide with an unrelated service.
  try {
    const probe = await fetch(`${BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(900) });
    if (probe.ok) {
      const health = await probe.json() as { service?: string };
      if (health.service === 'just-fnf-python') {
        backendReused = true;
        console.log(`[Just FNF] Использую уже работающий backend на ${BACKEND_URL}.`);
        return;
      }
    }
  } catch { /* No compatible backend on the default port. */ }

  BACKEND_PORT = await findAvailablePort(8765, 8795);
  BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
  console.log(`[Just FNF] Python backend будет запущен на ${BACKEND_URL}.`);

  const backendDirectory = getBackendDirectory();

  // In the installed app, run the bundled PyInstaller executable.
  // During development, keep using the local Python environment.
  let command: string;
  let args: string[];

  if (app.isPackaged) {
    command = path.join(backendDirectory, 'fnf-hub-backend.exe');
    args = [];

    if (!fs.existsSync(command)) {
      const message = `Не найден встроенный backend:\n${command}\n\nПересобери приложение командой npm run dist:win.`;
      console.error(message);
      dialog.showErrorBox('Just FNF — ошибка запуска', message);
      return;
    }
  } else {
    const python = getPythonExecutable();
    command = python.command;
    args = [
      ...python.args,
      '-m',
      'uvicorn',
      'main:app',
      '--host',
      '127.0.0.1',
      '--port',
      String(BACKEND_PORT),
    ];
  }

  backendProcess = spawn(command, args, {
    cwd: backendDirectory,
    windowsHide: true,
    stdio: 'pipe',
    env: { ...process.env, PYTHONUNBUFFERED: '1', JUST_FNF_BACKEND_PORT: String(BACKEND_PORT) },
  });

  backendProcess.stdout?.on('data', (chunk: Buffer) => {
    console.log(`[Backend] ${chunk.toString().trimEnd()}`);
  });
  backendProcess.stderr?.on('data', (chunk: Buffer) => {
    console.error(`[Backend] ${chunk.toString().trimEnd()}`);
  });
  backendProcess.on('error', (error) => {
    console.error('Не удалось запустить backend:', error.message);
    if (app.isPackaged) {
      dialog.showErrorBox(
        'Just FNF — ошибка запуска',
        `Не удалось запустить встроенный backend:\n${error.message}`,
      );
    }
  });
  backendProcess.on('exit', (code) => {
    console.log(`Backend завершился (код ${code ?? 'unknown'}).`);
    backendProcess = null;
  });
}
async function stopBackend(): Promise<void> {
  if (backendReused) return;
  if (!backendProcess) return;
  const child = backendProcess;
  backendProcess = null;
  child.kill();
}

const receivedEloReportIds = new Set<string>();

async function submitCapturedEloReport(report: Record<string, unknown>): Promise<void> {
  if (!eloIntegrationEnabled) { publishEloRuntimeStatus({ state: 'disabled', message: 'Связь с Just FNF отключена в настройках приложения. Результат не отправлен.' }); return; }
  const resultId = typeof report.result_id === 'string' ? report.result_id : '';
  if (!resultId || receivedEloReportIds.has(resultId)) return;
  receivedEloReportIds.add(resultId);
  try {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const response = await fetch(`${BACKEND_URL}/api/elo/result`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(report),
          signal: AbortSignal.timeout(7000),
        });
        const payload = await response.json().catch(() => ({})) as { result?: { grade?: string; elo_delta?: number; elo_total?: number; anti_bot_suspected?: boolean; failed?: boolean }; detail?: string };
        if (!response.ok) throw new Error(payload.detail || `HTTP ${response.status}`);
        console.log(`[Just FNF Elo] ${String(report.song_id ?? 'Песня')}: ${payload.result?.grade ?? '—'}, +${payload.result?.elo_delta ?? 0} Elo, итого ${payload.result?.elo_total ?? 0}`);
        const saved = payload.result;
        if (saved?.anti_bot_suspected) {
          publishEloRuntimeStatus({ state: 'rejected', message: 'Отчёт отклонён: нажатия не подтверждены физическим вводом. Эло не начислено.' });
        } else if (saved?.failed) {
          publishEloRuntimeStatus({ state: 'failed', message: 'Песня не пройдена. Результат сохранён без Эло.' });
        } else if (Number(saved?.elo_delta ?? 0) > 0) {
          publishEloRuntimeStatus({ state: 'credited', message: `Результат принят: ${saved?.grade}-ранг, +${saved?.elo_delta} Эло. Всего ${saved?.elo_total}.` });
        } else {
          publishEloRuntimeStatus({ state: 'no-points', message: 'Результат обработан, но Эло не начислено: недостаточная точность или неполный результат.' });
        }
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('elo:report-received', saved ?? null);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Не удалось отправить игровой отчёт.');
  } catch (error) {
    receivedEloReportIds.delete(resultId);
    const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
    publishEloRuntimeStatus({ state: 'error', message: `Не удалось сохранить результат: ${message}` });
    console.error('[Just FNF Elo] Не удалось сохранить результат:', message);
  }
}

function captureGameOutput(streamName: 'stdout' | 'stderr', chunk: Buffer, state: { stdout: string; stderr: string }): void {
  state[streamName] += chunk.toString('utf8');
  if (state[streamName].length > 1024 * 1024) state[streamName] = state[streamName].slice(-256 * 1024);
  const lines = state[streamName].split(/\r?\n/);
  state[streamName] = lines.pop() ?? '';
  for (const line of lines) {
    const statusMarker = line.indexOf('JUSTFNF_ELO_STATUS:');
    if (statusMarker >= 0) {
      const statusText = line.slice(statusMarker + 'JUSTFNF_ELO_STATUS:'.length).trim();
      try {
        const status = JSON.parse(statusText) as { code?: string; message?: string };
        const stateMap: Record<string, string> = {
          MOD_READY: 'mod-ready', COLLECTION_ON: 'enabled', COLLECTION_OFF: 'disabled',
          START_BEFORE_SONG: 'warning', RECORDING: 'recording', REPORT_PENDING: 'processing',
          NO_RESULT: 'no-points', FAILED_SONG: 'failed', COLLECTION_IDLE: 'idle',
        };
        publishEloRuntimeStatus({
          state: stateMap[status.code || ''] || 'unknown',
          code: status.code || 'UNKNOWN',
          message: status.code === 'COLLECTION_ON' && eloIntegrationEnabled
            ? 'Just и FNF связаны. Измерение Эло включено в игре.'
            : status.message || 'Мод передал обновление состояния.',
        });
      } catch (error) {
        console.warn('[Just FNF Elo] Повреждённый статус мода:', error instanceof Error ? error.message : error);
      }
    }

    const markerIndex = line.indexOf('JUSTFNF_ELO_REPORT:');
    if (markerIndex < 0) continue;
    const jsonText = line.slice(markerIndex + 'JUSTFNF_ELO_REPORT:'.length).trim();
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (typeof parsed.result_id === 'string' && typeof parsed.song_id === 'string') {
        void submitCapturedEloReport(parsed);
      }
    } catch (error) {
      console.warn('[Just FNF Elo] Повреждённая строка отчёта игры:', error instanceof Error ? error.message : error);
      publishEloRuntimeStatus({ state: 'error', message: 'Не удалось прочитать игровой отчёт Just FNF Elo.' });
    }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('dialog:select-psych-folder', async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { title: 'Выбери папку Psych Engine', properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ title: 'Выбери папку Psych Engine', properties: ['openDirectory'] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle('dialog:select-psych-archive', async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, { title: 'Выбери ZIP-архив Psych Engine', properties: ['openFile'], filters: [{ name: 'ZIP archive', extensions: ['zip'] }] })
      : await dialog.showOpenDialog({ title: 'Выбери ZIP-архив Psych Engine', properties: ['openFile'], filters: [{ name: 'ZIP archive', extensions: ['zip'] }] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle('dialog:select-vslice-exe', async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
          title: 'Выбери funkin.exe',
          properties: ['openFile'],
          filters: [{ name: 'Friday Night Funkin executable', extensions: ['exe'] }],
        })
      : await dialog.showOpenDialog({
          title: 'Выбери funkin.exe',
          properties: ['openFile'],
          filters: [{ name: 'Friday Night Funkin executable', extensions: ['exe'] }],
        });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle('dialog:select-vslice-archive', async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
          title: 'Выбери архив V-Slice-мода',
          properties: ['openFile'],
          filters: [{ name: 'V-Slice mod archive', extensions: ['zip', 'fnfmod'] }],
        })
      : await dialog.showOpenDialog({
          title: 'Выбери архив V-Slice-мода',
          properties: ['openFile'],
          filters: [{ name: 'V-Slice mod archive', extensions: ['zip', 'fnfmod'] }],
        });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle('dialog:select-vslice-folder', async () => {
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, {
          title: 'Выбери распакованную папку V-Slice-мода',
          properties: ['openDirectory'],
        })
      : await dialog.showOpenDialog({
          title: 'Выбери распакованную папку V-Slice-мода',
          properties: ['openDirectory'],
        });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle('game:launch', async (_event, exePath: unknown) => {
    if (typeof exePath !== 'string' || !path.isAbsolute(exePath) || path.extname(exePath).toLowerCase() !== '.exe' || !fs.existsSync(exePath)) {
      return { ok: false, error: 'Исполняемый файл игры не найден.' };
    }
    try {
      const child = spawn(exePath, [], {
        cwd: path.dirname(exePath),
        detached: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: false,
      });
      const outputState = { stdout: '', stderr: '' };
      publishEloRuntimeStatus({ state: 'waiting', message: 'Игра запущена. Ожидаю подтверждение Just FNF Elo из меню Mods…' });
      child.stdout?.on('data', (chunk: Buffer) => captureGameOutput('stdout', chunk, outputState));
      child.stderr?.on('data', (chunk: Buffer) => captureGameOutput('stderr', chunk, outputState));
      child.on('error', (error) => {
        publishEloRuntimeStatus({ state: 'error', message: `Не удалось запустить игру: ${error.message}` });
        console.error('[Just FNF] Ошибка процесса игры:', error.message);
      });
      child.on('close', (code) => {
        // Flush a final trace line even if the game did not terminate it with a newline.
        captureGameOutput('stdout', Buffer.from('\n'), outputState);
        captureGameOutput('stderr', Buffer.from('\n'), outputState);
        publishEloRuntimeStatus({ state: 'not-running', message: 'V-Slice закрыта. Эло-профиль сохранён.' });
        console.log(`[Just FNF] V-Slice завершился (код ${code ?? 'unknown'}).`);
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Не удалось запустить игру.' };
    }
  });

  ipcMain.handle('shell:reveal-path', async (_event, targetPath: unknown) => {
    if (typeof targetPath !== 'string' || !path.isAbsolute(targetPath) || !fs.existsSync(targetPath)) return;
    shell.showItemInFolder(targetPath);
  });

  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('app:is-packaged', () => app.isPackaged);
  ipcMain.handle('updater:get-status', () => lastUpdaterStatus);
  ipcMain.handle('elo:get-runtime-status', () => eloRuntimeStatus);
  ipcMain.handle('elo:get-integration-enabled', () => eloIntegrationEnabled);
  ipcMain.handle('elo:set-integration-enabled', (_event, enabled: unknown) => {
    eloIntegrationEnabled = enabled === true; saveEloSettings();
    publishEloRuntimeStatus({ state: eloIntegrationEnabled ? 'waiting' : 'disabled', message: eloIntegrationEnabled ? 'Связь разрешена. Запусти V-Slice через Just FNF и включи Enable ELO Mode в меню паузы (ESC).' : 'Связь с Just FNF отключена в настройках приложения.' });
    return eloIntegrationEnabled;
  });
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) return { ok: false, error: 'Автообновление доступно только в установленной версии приложения.' };
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось проверить обновления.';
      publishUpdaterStatus({ status: 'error', message });
      return { ok: false, error: message };
    }
  });
  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged) return { ok: false, error: 'Установить обновление можно только в установленной версии.' };
    if (lastUpdaterStatus.status !== 'downloaded') return { ok: false, error: 'Обновление ещё не скачано.' };
    autoUpdater.quitAndInstall();
    return { ok: true };
  });

  ipcMain.on('backend:get-url', (event) => { event.returnValue = BACKEND_URL; });

  ipcMain.handle('backend:health', async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/health`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) return { online: false };
      return await response.json();
    } catch {
      return { online: false };
    }
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1050,
    minHeight: 680,
    backgroundColor: '#101014',
    title: 'Just FNF',
    icon: path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (!app.isPackaged) {
    void mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  mainWindow.on('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', lastUpdaterStatus);
    mainWindow.webContents.send('elo:runtime-status', eloRuntimeStatus);
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  loadEloSettings();
  registerIpcHandlers();
  configureAutoUpdater();
  await startBackend();
  createWindow();
  if (app.isPackaged) {
    setTimeout(() => {
      void autoUpdater.checkForUpdates().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Не удалось проверить обновления.';
        publishUpdaterStatus({ status: 'error', message });
      });
    }, 7000);
  } else {
    publishUpdaterStatus({ status: 'idle', message: 'Режим разработки: автообновление будет работать в установленной сборке.' });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  void stopBackend();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
