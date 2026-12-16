/// <reference types="vite/client" />

interface Window {
  modHub: {
    backendUrl: string;
    getBackendHealth: () => Promise<{ online: boolean; service?: string; version?: string }>;
    selectVSliceExecutable: () => Promise<string | null>;
    selectPsychFolder: () => Promise<string | null>;
    selectPsychArchive: () => Promise<string | null>;
    selectVSliceArchive: () => Promise<string | null>;
    selectVSliceFolder: () => Promise<string | null>;
    launchGame: (exePath: string) => Promise<{ ok: boolean; error?: string }>;
    revealPath: (targetPath: string) => Promise<void>;
    getAppVersion: () => Promise<string>;
    getIsPackaged: () => Promise<boolean>;
    getUpdaterStatus: () => Promise<any>;
    getEloRuntimeStatus: () => Promise<{ state: string; message: string; updated_at: number }>;
    getEloIntegrationEnabled: () => Promise<boolean>;
    setEloIntegrationEnabled: (enabled: boolean) => Promise<boolean>;
    onEloRuntimeStatus: (callback: (status: { state: string; message: string; updated_at: number }) => void) => () => void;
    checkForUpdates: () => Promise<{ ok: boolean; error?: string }>;
    installUpdate: () => Promise<{ ok: boolean; error?: string }>;
    onUpdaterStatus: (callback: (status: any) => void) => () => void;
  };
}
