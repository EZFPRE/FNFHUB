"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('modHub', {
    backendUrl: electron_1.ipcRenderer.sendSync('backend:get-url'),
    getBackendHealth: () => electron_1.ipcRenderer.invoke('backend:health'),
    selectVSliceExecutable: () => electron_1.ipcRenderer.invoke('dialog:select-vslice-exe'),
    selectPsychFolder: () => electron_1.ipcRenderer.invoke('dialog:select-psych-folder'),
    selectPsychArchive: () => electron_1.ipcRenderer.invoke('dialog:select-psych-archive'),
    selectVSliceArchive: () => electron_1.ipcRenderer.invoke('dialog:select-vslice-archive'),
    selectVSliceFolder: () => electron_1.ipcRenderer.invoke('dialog:select-vslice-folder'),
    launchGame: (exePath) => electron_1.ipcRenderer.invoke('game:launch', exePath),
    revealPath: (targetPath) => electron_1.ipcRenderer.invoke('shell:reveal-path', targetPath),
    getAppVersion: () => electron_1.ipcRenderer.invoke('app:version'),
    getIsPackaged: () => electron_1.ipcRenderer.invoke('app:is-packaged'),
    getUpdaterStatus: () => electron_1.ipcRenderer.invoke('updater:get-status'),
    getEloRuntimeStatus: () => electron_1.ipcRenderer.invoke('elo:get-runtime-status'),
    getEloIntegrationEnabled: () => electron_1.ipcRenderer.invoke('elo:get-integration-enabled'),
    setEloIntegrationEnabled: (enabled) => electron_1.ipcRenderer.invoke('elo:set-integration-enabled', enabled),
    onEloRuntimeStatus: (callback) => {
        const listener = (_event, status) => callback(status);
        electron_1.ipcRenderer.on('elo:runtime-status', listener);
        return () => electron_1.ipcRenderer.removeListener('elo:runtime-status', listener);
    },
    checkForUpdates: () => electron_1.ipcRenderer.invoke('updater:check'),
    installUpdate: () => electron_1.ipcRenderer.invoke('updater:install'),
    onUpdaterStatus: (callback) => {
        const listener = (_event, status) => callback(status);
        electron_1.ipcRenderer.on('updater:status', listener);
        return () => electron_1.ipcRenderer.removeListener('updater:status', listener);
    },
});
