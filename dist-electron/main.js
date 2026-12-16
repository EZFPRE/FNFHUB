"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const node_child_process_1 = require("node:child_process");
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_net_1 = __importDefault(require("node:net"));
const electron_updater_1 = require("electron-updater");
let BACKEND_PORT = 8765;
let BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
async function findAvailablePort(start = 8765, end = 8795) {
    for (let port = start; port <= end; port++) {
        const available = await new Promise((resolve) => {
            const server = node_net_1.default.createServer();
            server.once('error', () => resolve(false));
            server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
        });
        if (available)
            return port;
    }
    throw new Error('Не найден свободный локальный порт для Python-сервиса Just FNF (8765–8795).');
}
let backendProcess = null;
let eloIntegrationEnabled = true;
function getEloSettingsPath() { return node_path_1.default.join(electron_1.app.getPath('userData'), 'elo-settings.json'); }
function loadEloSettings() {
    try {
        const parsed = JSON.parse(node_fs_1.default.readFileSync(getEloSettingsPath(), 'utf8'));
        eloIntegrationEnabled = parsed.enabled !== false;
    }
    catch {
        eloIntegrationEnabled = true;
    }
}
function saveEloSettings() {
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(getEloSettingsPath()), { recursive: true });
        node_fs_1.default.writeFileSync(getEloSettingsPath(), JSON.stringify({ enabled: eloIntegrationEnabled }, null, 2), 'utf8');
    }
    catch (error) {
        console.error('[Just FNF Elo] Не удалось сохранить настройки:', error);
    }
}
let backendReused = false;
let mainWindow = null;
let lastUpdaterStatus = { status: 'idle' };
let eloRuntimeStatus = {
    state: 'not-running',
    message: 'Игра не запущена. Запусти V-Slice через Just FNF.',
    updated_at: Date.now(),
};
function publishEloRuntimeStatus(status) {
    eloRuntimeStatus = { ...status, updated_at: Date.now() };
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('elo:runtime-status', eloRuntimeStatus);
    }
}
function publishUpdaterStatus(status) {
    lastUpdaterStatus = status;
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('updater:status', status);
    }
}
function configureAutoUpdater() {
    electron_updater_1.autoUpdater.autoDownload = true;
    electron_updater_1.autoUpdater.autoInstallOnAppQuit = true;
    electron_updater_1.autoUpdater.allowDowngrade = false;
    electron_updater_1.autoUpdater.on('checking-for-update', () => publishUpdaterStatus({ status: 'checking', message: 'Проверяю GitHub Releases…' }));
    electron_updater_1.autoUpdater.on('update-available', (info) => publishUpdaterStatus({ status: 'available', version: info.version, message: `Найдена версия ${info.version}. Начинаю загрузку.` }));
    electron_updater_1.autoUpdater.on('update-not-available', (info) => publishUpdaterStatus({ status: 'not-available', version: info.version, message: 'Установлена последняя версия.' }));
    electron_updater_1.autoUpdater.on('download-progress', (progress) => publishUpdaterStatus({ status: 'downloading', percent: progress.percent, transferred: progress.transferred, total: progress.total, message: 'Скачиваю обновление…' }));
    electron_updater_1.autoUpdater.on('update-downloaded', (info) => publishUpdaterStatus({ status: 'downloaded', version: info.version, message: `Версия ${info.version} скачана и готова к установке.` }));
    electron_updater_1.autoUpdater.on('error', (error) => publishUpdaterStatus({ status: 'error', message: error.message || 'Ошибка автообновления.' }));
}
function getBackendDirectory() {
    return electron_1.app.isPackaged
        ? node_path_1.default.join(process.resourcesPath, 'python_backend')
        : node_path_1.default.join(electron_1.app.getAppPath(), 'python_backend');
}
function getPythonExecutable() {
    const localVenvPython = node_path_1.default.join(getBackendDirectory(), '.venv', 'Scripts', 'python.exe');
    if (node_fs_1.default.existsSync(localVenvPython)) {
        return { command: localVenvPython, args: [] };
    }
    const configuredPython = process.env.FNF_HUB_PYTHON;
    if (configuredPython && node_fs_1.default.existsSync(configuredPython)) {
        return { command: configuredPython, args: [] };
    }
    // Windows Python Launcher fallback. Set FNF_HUB_PYTHON if your setup differs.
    return { command: 'py', args: ['-3.11'] };
}
async function startBackend() {
    // Reuse our own backend if present; never collide with an unrelated service.
    try {
        const probe = await fetch(`${BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(900) });
        if (probe.ok) {
            const health = await probe.json();
            if (health.service === 'just-fnf-python') {
                backendReused = true;
                console.log(`[Just FNF] Использую уже работающий backend на ${BACKEND_URL}.`);
                return;
            }
        }
    }
    catch { /* No compatible backend on the default port. */ }
    BACKEND_PORT = await findAvailablePort(8765, 8795);
    BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
    console.log(`[Just FNF] Python backend будет запущен на ${BACKEND_URL}.`);
    const backendDirectory = getBackendDirectory();
    // In the installed app, run the bundled PyInstaller executable.
    // During development, keep using the local Python environment.
    let command;
    let args;
    if (electron_1.app.isPackaged) {
        command = node_path_1.default.join(backendDirectory, 'fnf-hub-backend.exe');
        args = [];
        if (!node_fs_1.default.existsSync(command)) {
            const message = `Не найден встроенный backend:\n${command}\n\nПересобери приложение командой npm run dist:win.`;
            console.error(message);
            electron_1.dialog.showErrorBox('Just FNF — ошибка запуска', message);
            return;
        }
    }
    else {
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
    backendProcess = (0, node_child_process_1.spawn)(command, args, {
        cwd: backendDirectory,
        windowsHide: true,
        stdio: 'pipe',
        env: { ...process.env, PYTHONUNBUFFERED: '1', JUST_FNF_BACKEND_PORT: String(BACKEND_PORT) },
    });
    backendProcess.stdout?.on('data', (chunk) => {
        console.log(`[Backend] ${chunk.toString().trimEnd()}`);
    });
    backendProcess.stderr?.on('data', (chunk) => {
        console.error(`[Backend] ${chunk.toString().trimEnd()}`);
    });
    backendProcess.on('error', (error) => {
        console.error('Не удалось запустить backend:', error.message);
        if (electron_1.app.isPackaged) {
            electron_1.dialog.showErrorBox('Just FNF — ошибка запуска', `Не удалось запустить встроенный backend:\n${error.message}`);
        }
    });
    backendProcess.on('exit', (code) => {
        console.log(`Backend завершился (код ${code ?? 'unknown'}).`);
        backendProcess = null;
    });
}
async function stopBackend() {
    if (backendReused)
        return;
    if (!backendProcess)
        return;
    const child = backendProcess;
    backendProcess = null;
    child.kill();
}
const receivedEloReportIds = new Set();
async function submitCapturedEloReport(report) {
    if (!eloIntegrationEnabled) {
        publishEloRuntimeStatus({ state: 'disabled', message: 'Связь с Just FNF отключена в настройках приложения. Результат не отправлен.' });
        return;
    }
    const resultId = typeof report.result_id === 'string' ? report.result_id : '';
    if (!resultId || receivedEloReportIds.has(resultId))
        return;
    receivedEloReportIds.add(resultId);
    try {
        let lastError = null;
        for (let attempt = 0; attempt < 4; attempt++) {
            try {
                const response = await fetch(`${BACKEND_URL}/api/elo/result`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(report),
                    signal: AbortSignal.timeout(7000),
                });
                const payload = await response.json().catch(() => ({}));
                if (!response.ok)
                    throw new Error(payload.detail || `HTTP ${response.status}`);
                console.log(`[Just FNF Elo] ${String(report.song_id ?? 'Песня')}: ${payload.result?.grade ?? '—'}, +${payload.result?.elo_delta ?? 0} Elo, итого ${payload.result?.elo_total ?? 0}`);
                const saved = payload.result;
                if (saved?.anti_bot_suspected) {
                    publishEloRuntimeStatus({ state: 'rejected', message: 'Отчёт отклонён: нажатия не подтверждены физическим вводом. Эло не начислено.' });
                }
                else if (saved?.failed) {
                    publishEloRuntimeStatus({ state: 'failed', message: 'Песня не пройдена. Результат сохранён без Эло.' });
                }
                else if (Number(saved?.elo_delta ?? 0) > 0) {
                    publishEloRuntimeStatus({ state: 'credited', message: `Результат принят: ${saved?.grade}-ранг, +${saved?.elo_delta} Эло. Всего ${saved?.elo_total}.` });
                }
                else {
                    publishEloRuntimeStatus({ state: 'no-points', message: 'Результат обработан, но Эло не начислено: недостаточная точность или неполный результат.' });
                }
                if (mainWindow && !mainWindow.isDestroyed())
                    mainWindow.webContents.send('elo:report-received', saved ?? null);
                return;
            }
            catch (error) {
                lastError = error;
                if (attempt < 3)
                    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
            }
        }
        throw lastError instanceof Error ? lastError : new Error('Не удалось отправить игровой отчёт.');
    }
    catch (error) {
        receivedEloReportIds.delete(resultId);
        const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
        publishEloRuntimeStatus({ state: 'error', message: `Не удалось сохранить результат: ${message}` });
        console.error('[Just FNF Elo] Не удалось сохранить результат:', message);
    }
}
function captureGameOutput(streamName, chunk, state) {
    state[streamName] += chunk.toString('utf8');
    if (state[streamName].length > 1024 * 1024)
        state[streamName] = state[streamName].slice(-256 * 1024);
    const lines = state[streamName].split(/\r?\n/);
    state[streamName] = lines.pop() ?? '';
    for (const line of lines) {
        const statusMarker = line.indexOf('JUSTFNF_ELO_STATUS:');
        if (statusMarker >= 0) {
            const statusText = line.slice(statusMarker + 'JUSTFNF_ELO_STATUS:'.length).trim();
            try {
                const status = JSON.parse(statusText);
                const stateMap = {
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
            }
            catch (error) {
                console.warn('[Just FNF Elo] Повреждённый статус мода:', error instanceof Error ? error.message : error);
            }
        }
        const markerIndex = line.indexOf('JUSTFNF_ELO_REPORT:');
        if (markerIndex < 0)
            continue;
        const jsonText = line.slice(markerIndex + 'JUSTFNF_ELO_REPORT:'.length).trim();
        try {
            const parsed = JSON.parse(jsonText);
            if (typeof parsed.result_id === 'string' && typeof parsed.song_id === 'string') {
                void submitCapturedEloReport(parsed);
            }
        }
        catch (error) {
            console.warn('[Just FNF Elo] Повреждённая строка отчёта игры:', error instanceof Error ? error.message : error);
            publishEloRuntimeStatus({ state: 'error', message: 'Не удалось прочитать игровой отчёт Just FNF Elo.' });
        }
    }
}
function registerIpcHandlers() {
    electron_1.ipcMain.handle('dialog:select-psych-folder', async () => {
        const result = mainWindow
            ? await electron_1.dialog.showOpenDialog(mainWindow, { title: 'Выбери папку Psych Engine', properties: ['openDirectory'] })
            : await electron_1.dialog.showOpenDialog({ title: 'Выбери папку Psych Engine', properties: ['openDirectory'] });
        return result.canceled ? null : result.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('dialog:select-psych-archive', async () => {
        const result = mainWindow
            ? await electron_1.dialog.showOpenDialog(mainWindow, { title: 'Выбери ZIP-архив Psych Engine', properties: ['openFile'], filters: [{ name: 'ZIP archive', extensions: ['zip'] }] })
            : await electron_1.dialog.showOpenDialog({ title: 'Выбери ZIP-архив Psych Engine', properties: ['openFile'], filters: [{ name: 'ZIP archive', extensions: ['zip'] }] });
        return result.canceled ? null : result.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('dialog:select-vslice-exe', async () => {
        const result = mainWindow
            ? await electron_1.dialog.showOpenDialog(mainWindow, {
                title: 'Выбери funkin.exe',
                properties: ['openFile'],
                filters: [{ name: 'Friday Night Funkin executable', extensions: ['exe'] }],
            })
            : await electron_1.dialog.showOpenDialog({
                title: 'Выбери funkin.exe',
                properties: ['openFile'],
                filters: [{ name: 'Friday Night Funkin executable', extensions: ['exe'] }],
            });
        return result.canceled ? null : result.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('dialog:select-vslice-archive', async () => {
        const result = mainWindow
            ? await electron_1.dialog.showOpenDialog(mainWindow, {
                title: 'Выбери архив V-Slice-мода',
                properties: ['openFile'],
                filters: [{ name: 'V-Slice mod archive', extensions: ['zip', 'fnfmod'] }],
            })
            : await electron_1.dialog.showOpenDialog({
                title: 'Выбери архив V-Slice-мода',
                properties: ['openFile'],
                filters: [{ name: 'V-Slice mod archive', extensions: ['zip', 'fnfmod'] }],
            });
        return result.canceled ? null : result.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('dialog:select-vslice-folder', async () => {
        const result = mainWindow
            ? await electron_1.dialog.showOpenDialog(mainWindow, {
                title: 'Выбери распакованную папку V-Slice-мода',
                properties: ['openDirectory'],
            })
            : await electron_1.dialog.showOpenDialog({
                title: 'Выбери распакованную папку V-Slice-мода',
                properties: ['openDirectory'],
            });
        return result.canceled ? null : result.filePaths[0] ?? null;
    });
    electron_1.ipcMain.handle('game:launch', async (_event, exePath) => {
        if (typeof exePath !== 'string' || !node_path_1.default.isAbsolute(exePath) || node_path_1.default.extname(exePath).toLowerCase() !== '.exe' || !node_fs_1.default.existsSync(exePath)) {
            return { ok: false, error: 'Исполняемый файл игры не найден.' };
        }
        try {
            const child = (0, node_child_process_1.spawn)(exePath, [], {
                cwd: node_path_1.default.dirname(exePath),
                detached: false,
                stdio: ['ignore', 'pipe', 'pipe'],
                windowsHide: false,
            });
            const outputState = { stdout: '', stderr: '' };
            publishEloRuntimeStatus({ state: 'waiting', message: 'Игра запущена. Ожидаю подтверждение Just FNF Elo из меню Mods…' });
            child.stdout?.on('data', (chunk) => captureGameOutput('stdout', chunk, outputState));
            child.stderr?.on('data', (chunk) => captureGameOutput('stderr', chunk, outputState));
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
        }
        catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : 'Не удалось запустить игру.' };
        }
    });
    electron_1.ipcMain.handle('shell:reveal-path', async (_event, targetPath) => {
        if (typeof targetPath !== 'string' || !node_path_1.default.isAbsolute(targetPath) || !node_fs_1.default.existsSync(targetPath))
            return;
        electron_1.shell.showItemInFolder(targetPath);
    });
    electron_1.ipcMain.handle('app:version', () => electron_1.app.getVersion());
    electron_1.ipcMain.handle('app:is-packaged', () => electron_1.app.isPackaged);
    electron_1.ipcMain.handle('updater:get-status', () => lastUpdaterStatus);
    electron_1.ipcMain.handle('elo:get-runtime-status', () => eloRuntimeStatus);
    electron_1.ipcMain.handle('elo:get-integration-enabled', () => eloIntegrationEnabled);
    electron_1.ipcMain.handle('elo:set-integration-enabled', (_event, enabled) => {
        eloIntegrationEnabled = enabled === true;
        saveEloSettings();
        publishEloRuntimeStatus({ state: eloIntegrationEnabled ? 'waiting' : 'disabled', message: eloIntegrationEnabled ? 'Связь разрешена. Запусти V-Slice через Just FNF и включи Enable ELO Mode в меню паузы (ESC).' : 'Связь с Just FNF отключена в настройках приложения.' });
        return eloIntegrationEnabled;
    });
    electron_1.ipcMain.handle('updater:check', async () => {
        if (!electron_1.app.isPackaged)
            return { ok: false, error: 'Автообновление доступно только в установленной версии приложения.' };
        try {
            await electron_updater_1.autoUpdater.checkForUpdates();
            return { ok: true };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Не удалось проверить обновления.';
            publishUpdaterStatus({ status: 'error', message });
            return { ok: false, error: message };
        }
    });
    electron_1.ipcMain.handle('updater:install', () => {
        if (!electron_1.app.isPackaged)
            return { ok: false, error: 'Установить обновление можно только в установленной версии.' };
        if (lastUpdaterStatus.status !== 'downloaded')
            return { ok: false, error: 'Обновление ещё не скачано.' };
        electron_updater_1.autoUpdater.quitAndInstall();
        return { ok: true };
    });
    electron_1.ipcMain.on('backend:get-url', (event) => { event.returnValue = BACKEND_URL; });
    electron_1.ipcMain.handle('backend:health', async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/api/health`, {
                signal: AbortSignal.timeout(2500),
            });
            if (!response.ok)
                return { online: false };
            return await response.json();
        }
        catch {
            return { online: false };
        }
    });
}
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1050,
        minHeight: 680,
        backgroundColor: '#101014',
        title: 'Just FNF',
        icon: node_path_1.default.join(electron_1.app.isPackaged ? process.resourcesPath : electron_1.app.getAppPath(), 'assets', 'icon.png'),
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    if (process.env.VITE_DEV_SERVER_URL) {
        void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    }
    else if (!electron_1.app.isPackaged) {
        void mainWindow.loadURL('http://127.0.0.1:5173');
    }
    else {
        void mainWindow.loadFile(node_path_1.default.join(electron_1.app.getAppPath(), 'dist', 'index.html'));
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
electron_1.app.whenReady().then(async () => {
    loadEloSettings();
    registerIpcHandlers();
    configureAutoUpdater();
    await startBackend();
    createWindow();
    if (electron_1.app.isPackaged) {
        setTimeout(() => {
            void electron_updater_1.autoUpdater.checkForUpdates().catch((error) => {
                const message = error instanceof Error ? error.message : 'Не удалось проверить обновления.';
                publishUpdaterStatus({ status: 'error', message });
            });
        }, 7000);
    }
    else {
        publishUpdaterStatus({ status: 'idle', message: 'Режим разработки: автообновление будет работать в установленной сборке.' });
    }
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on('before-quit', () => {
    void stopBackend();
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin')
        electron_1.app.quit();
});
