import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('modHub', {
  backendUrl: ipcRenderer.sendSync('backend:get-url') as string,
  getBackendHealth: () => ipcRenderer.invoke('backend:health'),
  selectVSliceExecutable: () => ipcRenderer.invoke('dialog:select-vslice-exe'),
  selectPsychFolder: () => ipcRenderer.invoke('dialog:select-psych-folder'),
  selectPsychArchive: () => ipcRenderer.invoke('dialog:select-psych-archive'),
  selectVSliceArchive: () => ipcRenderer.invoke('dialog:select-vslice-archive'),
  selectVSliceFolder: () => ipcRenderer.invoke('dialog:select-vslice-folder'),
  launchGame: (exePath: string) => ipcRenderer.invoke('game:launch', exePath),
  revealPath: (targetPath: string) => ipcRenderer.invoke('shell:reveal-path', targetPath),
  getAppVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  getIsPackaged: (): Promise<boolean> => ipcRenderer.invoke('app:is-packaged'),
  getUpdaterStatus: () => ipcRenderer.invoke('updater:get-status'),
  getEloRuntimeStatus: () => ipcRenderer.invoke('elo:get-runtime-status'),
  getEloIntegrationEnabled: (): Promise<boolean> => ipcRenderer.invoke('elo:get-integration-enabled'),
  setEloIntegrationEnabled: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('elo:set-integration-enabled', enabled),
  onEloRuntimeStatus: (callback: (status: any) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: any) => callback(status);
    ipcRenderer.on('elo:runtime-status', listener);
    return () => ipcRenderer.removeListener('elo:runtime-status', listener);
  },
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdaterStatus: (callback: (status: any) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: any) => callback(status);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});
