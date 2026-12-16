import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  Gamepad2,
  Download,
  Settings,
  Search,
  MoreHorizontal,
  ExternalLink,
  Trash2,
  Info,
  RefreshCw,
  FolderOpen,
  Music2,
  PackageOpen,
  Sparkles,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  DownloadCloud,
  HardDrive,
  Image as ImageIcon,
  X,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  FileArchive,
  Plus,
  Play,
  Cpu,
  Pencil,
  Trophy,
  Target,
  ShieldCheck,
  TrendingUp,
  Award,
  Hand,
  Layers,
} from 'lucide-react';

type Page = 'play' | 'catalog' | 'downloads' | 'elo' | 'settings';
type Engine = 'V-Slice' | 'Psych Engine' | 'Не определён';
type GalleryImage = { src: string; alt: string; caption: string };
type ModFile = {
  id: number;
  name: string;
  size: number | null;
  size_formatted: string;
  description: string;
  scan_status: string;
  download_url: string;
};
type ModCard = {
  id: string;
  title: string;
  author: string;
  engine: Engine;
  description: string;
  fullDescription: string;
  accent: string;
  initials: string;
  version: string;
  updatedAt: string;
  downloads: string;
  size: string;
  tags: string[];
  gallery: GalleryImage[];
  features: string[];
  gameBananaUrl: string;
  thumbnail: string | null;
  files: ModFile[];
  isReal: boolean;
};
type ApiMod = {
  id: number;
  name: string;
  author: string;
  url: string;
  version: string;
  description: string;
  description_full?: string;
  thumbnail: string | null;
  images?: { url: string; caption: string }[];
  downloads: number | null;
  updated: string;
  engine: Engine;
  tags?: string[];
  files?: ModFile[];
};
type DownloadJob = {
  id: string;
  status: 'queued' | 'downloading' | 'completed' | 'error';
  progress: number | null;
  bytes_downloaded: number;
  total_bytes: number | null;
  filename: string;
  path: string | null;
  error: string | null;
  installed_mod?: { id: string; title: string; game_version: string; api_version: string } | null;
  install_error?: string | null;
  mod_title?: string;
  mod_id?: number;
  file_id?: number;
  speed_bytes_sec?: number;
  created_at?: number;
  updated_at?: number;
};
type LibraryMod = {
  id: string;
  title: string;
  description: string;
  mod_version: string;
  api_version: string;
  license: string;
  homepage: string;
  path: string;
};
type LibraryGame = {
  id: string;
  name: string;
  exe_path: string;
  root_path: string;
  version: string;
  mods: LibraryMod[];
  mods_count: number;
};
type PsychEngine = { id: string; name: string; version: string; exe_path: string; root_path: string; exists: boolean };
type LibraryResponse = { games: LibraryGame[]; psych_engines: PsychEngine[]; total_games: number; total_mods: number };
type DownloadsResponse = { items: DownloadJob[]; total: number };
type UpdateState = {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  message?: string;
};
type CatalogResponse = { items: ApiMod[]; total: number; page: number; has_more: boolean; source: string };
type PatternBreakdown = {
  stair_issues: number;
  double_issues: number;
  triple_issues: number;
  quad_issues: number;
  ghost_taps: number;
};
type EloResult = {
  song_id: string;
  difficulty: string;
  note_count: number;
  accuracy: number;
  grade: string;
  elo_delta: number;
  elo_total: number;
  rank: string;
  tier: string;
  anti_bot_suspected: boolean;
  repeated_lower_rank?: boolean;
  ghost_taps?: number;
  pattern_issues?: number;
  date: number;
};
type EloStats = {
  enabled: boolean;
  calibrated: boolean;
  calibration_songs_completed: number;
  calibration_songs_required: number;
  elo: number;
  rank: string;
  songs_played: number;
  p_rank_count: number;
  e_rank_count: number;
  avg_accuracy: number;
  total_notes: number;
  lane_misses: number[];
  pattern_stats: PatternBreakdown;
  recent_results: EloResult[];
  mod_installed: boolean;
  last_tip: string;
  updated_at: number | null;
};

const EMPTY_PATTERNS: PatternBreakdown = {
  stair_issues: 0,
  double_issues: 0,
  triple_issues: 0,
  quad_issues: 0,
  ghost_taps: 0,
};

const EMPTY_ELO: EloStats = {
  enabled: false,
  calibrated: false,
  calibration_songs_completed: 0,
  calibration_songs_required: 5,
  elo: 0,
  rank: 'N',
  songs_played: 0,
  p_rank_count: 0,
  e_rank_count: 0,
  avg_accuracy: 0,
  total_notes: 0,
  lane_misses: [0, 0, 0, 0],
  pattern_stats: EMPTY_PATTERNS,
  recent_results: [],
  mod_installed: false,
  last_tip: 'Пройди 5 песен для калибровки, чтобы получить стартовое Эло и ранг. Избегай Ghost Tapping и ошибок на лесенках и аккордах.',
  updated_at: null,
};

const ELO_RANKS = [
  { id: 'N', name: 'Не откалиброван', range: 'Калибровка (0/5)', image: '/ranks/rank-N.svg' },
  { id: 'D', name: 'D-Ранг', range: '0–199', image: '/ranks/rank-D.svg' },
  { id: 'C', name: 'C-Ранг', range: '200–499', image: '/ranks/rank-C.svg' },
  { id: 'B', name: 'B-Ранг', range: '500–999', image: '/ranks/rank-B.svg' },
  { id: 'A', name: 'A-Ранг', range: '1000–1499', image: '/ranks/rank-A.svg' },
  { id: 'S', name: 'S-Ранг', range: '1500–1999', image: '/ranks/rank-S.svg' },
  { id: 'P', name: 'P-Ранг', range: '2000+', image: '/ranks/rank-P.svg' },
];

const PAGE_ORDER: Record<Page, number> = {
  play: 0,
  catalog: 1,
  downloads: 2,
  elo: 3,
  settings: 4,
};

const API_BASE = window.modHub.backendUrl || 'http://127.0.0.1:8765';
const PAGE_SIZE = 24;

const pageTitles: Record<Page, string> = {
  play: 'Моя библиотека',
  catalog: 'Каталог модов',
  downloads: 'Загрузки',
  elo: 'Система Эло',
  settings: 'Настройки',
};

function formatCount(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('ru-RU').format(value);
}

function formatBytes(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '—';
  if (value < 1024) return `${value} Б`;
  const units = ['КБ', 'МБ', 'ГБ', 'ТБ'];
  let amount = value / 1024;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) {
    amount /= 1024;
    index += 1;
  }
  return `${amount.toFixed(1)} ${units[index]}`;
}

function formatEloDelta(delta: number): string {
  if (delta > 0) return `+${delta} Эло`;
  if (delta < 0) return `${delta} Эло`;
  return '±0 Эло';
}

function modToCard(mod: ApiMod): ModCard {
  const images = (mod.images || []).map((image) => ({
    src: image.url,
    alt: image.caption || `Изображение мода ${mod.name}`,
    caption: image.caption || 'Изображение с GameBanana',
  }));
  if (!images.length && mod.thumbnail) {
    images.push({ src: mod.thumbnail, alt: `Обложка ${mod.name}`, caption: 'Обложка мода с GameBanana' });
  }
  const title = mod.name || 'Без названия';
  return {
    id: String(mod.id),
    title,
    author: mod.author || 'Неизвестный автор',
    engine: mod.engine || 'Не определён',
    description: mod.description || 'Описание отсутствует.',
    fullDescription: mod.description_full || mod.description || 'Описание отсутствует.',
    accent: 'violet',
    initials: title.slice(0, 2).toUpperCase(),
    version: mod.version || 'Не указана',
    updatedAt: mod.updated || 'Неизвестно',
    downloads: formatCount(mod.downloads),
    size: 'Уточняется по выбранному файлу',
    tags: mod.tags || [],
    gallery: images,
    features: [],
    gameBananaUrl: mod.url || `https://gamebanana.com/mods/${mod.id}`,
    thumbnail: mod.thumbnail || images[0]?.src || null,
    files: mod.files || [],
    isReal: true,
  };
}

function App() {
  const [eloSelectOpen, setEloSelectOpen] = useState(false);
  const eloSelectRef = useRef<HTMLDivElement | null>(null);
  const [engineSelectOpen, setEngineSelectOpen] = useState(false);
  const engineSelectRef = useRef<HTMLDivElement | null>(null);

  const [page, setPage] = useState<Page>('catalog');
  const [pageSlideDir, setPageSlideDir] = useState<'up' | 'down'>('up');
  const [query, setQuery] = useState('');
  const [engineFilter, setEngineFilter] = useState<'Все' | Engine>('Все');
  const [selectedMod, setSelectedMod] = useState<ModCard | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; mod: ModCard } | null>(null);
  const [installedContextMenu, setInstalledContextMenu] = useState<{ x: number; y: number; game: LibraryGame; mod: LibraryMod } | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [catalogMods, setCatalogMods] = useState<ModCard[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [downloadJobId, setDownloadJobId] = useState<string | null>(null);
  const [downloadJob, setDownloadJob] = useState<DownloadJob | null>(null);
  const [downloadJobs, setDownloadJobs] = useState<DownloadJob[]>([]);
  const [downloadsLoading, setDownloadsLoading] = useState(false);
  const [downloadsError, setDownloadsError] = useState('');
  const [appVersion, setAppVersion] = useState('1.0.5');
  const [appPackaged, setAppPackaged] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>({ status: 'idle' });
  const [updateBusy, setUpdateBusy] = useState(false);
  const [libraryGames, setLibraryGames] = useState<LibraryGame[]>([]);
  const [psychEngines, setPsychEngines] = useState<PsychEngine[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState('');
  const [libraryError, setLibraryError] = useState('');
  const [renamingPsychId, setRenamingPsychId] = useState<string | null>(null);
  const [renamingPsychName, setRenamingPsychName] = useState('');
  const [selectedGameId, setSelectedGameId] = useState('');
  const [eloStats, setEloStats] = useState<EloStats>(EMPTY_ELO);
  const [eloLoading, setEloLoading] = useState(false);
  const [eloBusy, setEloBusy] = useState(false);
  const [eloNotice, setEloNotice] = useState('');
  const [eloError, setEloError] = useState('');

  const [eloRuntime, setEloRuntime] = useState<{ state: string; message: string; updated_at: number }>({
    state: 'not-running',
    message: 'Игра не запущена. Запусти V-Slice через Just FNF.',
    updated_at: 0,
  });
  const [eloIntegrationEnabled, setEloIntegrationEnabled] = useState(true);
  const [eloIntegrationBusy, setEloIntegrationBusy] = useState(false);

  const effectiveRankId = useMemo(() => {
    if (!eloStats.calibrated || eloStats.calibration_songs_completed < eloStats.calibration_songs_required) {
      return 'N';
    }
    return eloStats.rank || 'D';
  }, [eloStats]);

  const getRankIconSrc = (rankId: string): string => {
    const found = ELO_RANKS.find((item) => item.id === rankId);
    return found ? found.image : '/ranks/rank-N.svg';
  };

  const handleEloIntegrationToggle = async () => {
    setEloIntegrationBusy(true);
    try {
      const next = await window.modHub.setEloIntegrationEnabled(!eloIntegrationEnabled);
      setEloIntegrationEnabled(next);
    } finally {
      setEloIntegrationBusy(false);
    }
  };

  const refreshElo = async () => {
    setEloLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/elo`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось загрузить статистику Эло.');
      const merged: EloStats = {
        ...EMPTY_ELO,
        ...(payload as Partial<EloStats>),
        pattern_stats: {
          ...EMPTY_PATTERNS,
          ...((payload as Partial<EloStats>).pattern_stats || {}),
        },
      };
      if (!merged.calibrated) {
        merged.rank = 'N';
        merged.elo = 0;
      }
      setEloStats(merged);
      setEloError('');
    } catch (error) {
      setEloError(error instanceof Error ? error.message : 'Сервис Эло недоступен.');
    } finally {
      setEloLoading(false);
    }
  };

  const handleInstallElo = async () => {
    setEloNotice('');
    setEloError('');
    if (!selectedGameId) {
      setEloError('Сначала добавь V-Slice в библиотеку и выбери его установку.');
      return;
    }
    setEloBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/elo/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: selectedGameId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось установить мод Just FNF Elo.');
      setEloNotice(payload.message || 'Мод установлен. Включи его в меню Mods игры.');
      await Promise.all([refreshLibrary(), refreshElo()]);
    } catch (error) {
      setEloError(error instanceof Error ? error.message : 'Не удалось установить мод.');
    } finally {
      setEloBusy(false);
    }
  };

  const refreshLibrary = async () => {
    setLibraryLoading(true);
    setLibraryError('');
    try {
      const response = await fetch(`${API_BASE}/api/library`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось прочитать библиотеку.');
      const data = payload as LibraryResponse;
      setLibraryGames(data.games || []);
      setPsychEngines(data.psych_engines || []);
      setSelectedGameId((current) => {
        if (current && data.games.some((game) => game.id === current)) return current;
        return data.games.length === 1 ? data.games[0].id : '';
      });
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось загрузить библиотеку.');
    } finally {
      setLibraryLoading(false);
    }
  };

  const refreshDownloads = async () => {
    setDownloadsError('');
    try {
      const response = await fetch(`${API_BASE}/api/downloads`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось прочитать историю загрузок.');
      setDownloadJobs((payload as DownloadsResponse).items || []);
    } catch (error) {
      setDownloadsError(error instanceof Error ? error.message : 'Не удалось прочитать историю загрузок.');
    } finally {
      setDownloadsLoading(false);
    }
  };

  useEffect(() => {
    void refreshLibrary();
  }, [page]);

  useEffect(() => {
    if (page !== 'downloads') return;
    let active = true;
    const load = async () => {
      if (active) setDownloadsLoading(true);
      await refreshDownloads();
    };
    void load();
    const timer = window.setInterval(() => {
      if (active) void refreshDownloads();
    }, 1100);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [page]);

  useEffect(() => {
    if (page !== 'elo') return;
    let active = true;
    const load = async () => {
      if (active) await refreshElo();
    };
    void load();
    const timer = window.setInterval(() => {
      if (active) void refreshElo();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [page]);

  useEffect(() => {
    let active = true;
    const unsubscribe = window.modHub.onUpdaterStatus((state) => {
      if (active) setUpdateState(state);
    });
    const unsubscribeElo = window.modHub.onEloRuntimeStatus((status) => {
      if (active) setEloRuntime(status);
    });
    void window.modHub
      .getEloRuntimeStatus()
      .then((status) => {
        if (active) setEloRuntime(status);
      })
      .catch(() => undefined);
    void window.modHub
      .getEloIntegrationEnabled()
      .then((enabled) => {
        if (active) setEloIntegrationEnabled(enabled);
      })
      .catch(() => undefined);
    void window.modHub
      .getAppVersion()
      .then((version) => {
        if (active) setAppVersion(version);
      })
      .catch(() => undefined);
    void window.modHub
      .getIsPackaged()
      .then((value) => {
        if (active) setAppPackaged(value);
      })
      .catch(() => undefined);
    void window.modHub
      .getUpdaterStatus()
      .then((state) => {
        if (active) setUpdateState(state);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unsubscribe();
      unsubscribeElo();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const status = await window.modHub.getBackendHealth();
        if (active) setBackendOnline(Boolean(status.online));
      } catch {
        if (active) setBackendOnline(false);
      }
    };
    void check();
    const interval = window.setInterval(() => void check(), 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      setCatalogError('');
      try {
        const params = new URLSearchParams({
          query: query.trim(),
          page: String(catalogPage),
          per_page: String(PAGE_SIZE),
          sort: 'popular',
        });
        const response = await fetch(`${API_BASE}/api/catalog?${params.toString()}`);
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.detail || `Ошибка GameBanana: HTTP ${response.status}`);
        const data = payload as CatalogResponse;
        if (!active) return;
        setCatalogMods((data.items || []).map(modToCard));
        setCatalogTotal(Number(data.total || 0));
        setCatalogHasMore(Boolean(data.has_more));
      } catch (error) {
        if (!active) return;
        setCatalogMods([]);
        setCatalogTotal(0);
        setCatalogHasMore(false);
        setCatalogError(error instanceof Error ? error.message : 'Не удалось загрузить каталог.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    }, query.trim() ? 380 : 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, catalogPage, refreshToken]);

  useEffect(() => {
    const closeMenu = () => {
      setContextMenu(null);
      setInstalledContextMenu(null);
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('blur', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('blur', closeMenu);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else if (engineSelectOpen) setEngineSelectOpen(false);
        else if (eloSelectOpen) setEloSelectOpen(false);
        else if (selectedMod) closeDetails();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !selectedMod) {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('.search-box input')?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, selectedMod, engineSelectOpen, eloSelectOpen]);

  useEffect(() => {
    if (!eloSelectOpen && !engineSelectOpen) return;
    const onDocClick = (event: MouseEvent) => {
      if (eloSelectOpen && eloSelectRef.current && !eloSelectRef.current.contains(event.target as Node)) {
        setEloSelectOpen(false);
      }
      if (engineSelectOpen && engineSelectRef.current && !engineSelectRef.current.contains(event.target as Node)) {
        setEngineSelectOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [eloSelectOpen, engineSelectOpen]);

  useEffect(() => {
    if (!downloadJobId) return;
    let active = true;
    let interval: number | undefined;
    const poll = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/downloads/${downloadJobId}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'Не удалось получить статус загрузки.');
        if (!active) return;
        const job = data as DownloadJob;
        setDownloadJob(job);
        if (job.status === 'completed' || job.status === 'error') {
          if (interval) window.clearInterval(interval);
          if (job.status === 'completed' && job.installed_mod) {
            setDownloadNotice(`Мод «${job.installed_mod.title}» скачан и установлен в V-Slice ${job.installed_mod.game_version}.`);
            void refreshLibrary();
          } else if (job.status === 'completed' && job.install_error) {
            setDownloadNotice(`Архив сохранён, но не установлен: ${job.install_error}`);
          } else if (job.status === 'completed') {
            setDownloadNotice(`Файл сохранён: ${job.path || job.filename}`);
          } else {
            setDownloadNotice(job.error || 'Ошибка загрузки.');
          }
        }
      } catch (error) {
        if (!active) return;
        setDownloadNotice(error instanceof Error ? error.message : 'Потеряна связь с сервисом загрузки.');
      }
    };
    void poll();
    interval = window.setInterval(() => void poll(), 850);
    return () => {
      active = false;
      if (interval) window.clearInterval(interval);
    };
  }, [downloadJobId]);

  const filteredMods = useMemo(() => {
    if (engineFilter === 'Все') return catalogMods;
    return catalogMods.filter((mod) => mod.engine === engineFilter);
  }, [catalogMods, engineFilter]);

  const openDetails = async (mod: ModCard) => {
    setPageSlideDir('up');
    setSelectedMod(mod);
    setEngineSelectOpen(false);
    setGalleryIndex(0);
    setDownloadNotice('');
    setLightboxOpen(false);
    setDetailsLoading(true);
    setSelectedFileId(null);
    setDownloadJobId(null);
    setDownloadJob(null);
    try {
      const response = await fetch(`${API_BASE}/api/mods/${encodeURIComponent(mod.id)}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || `Не удалось загрузить страницу мода (${response.status}).`);
      const details = modToCard(payload as ApiMod);
      setSelectedMod((current) =>
        current?.id === mod.id
          ? { ...details, files: payload.files || [], fullDescription: payload.description_full || details.fullDescription }
          : current
      );
      const files: ModFile[] = payload.files || [];
      setSelectedFileId(files[0]?.id ?? null);
    } catch (error) {
      setDownloadNotice(error instanceof Error ? error.message : 'Не удалось загрузить подробности мода.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const closeDetails = () => {
    setPageSlideDir('down');
    setSelectedMod(null);
    setEngineSelectOpen(false);
    setGalleryIndex(0);
    setDownloadNotice('');
    setLightboxOpen(false);
    setSelectedFileId(null);
    setDownloadJobId(null);
    setDownloadJob(null);
  };

  const navigate = (nextPage: Page) => {
    if (nextPage !== page) {
      setPageSlideDir(PAGE_ORDER[nextPage] >= PAGE_ORDER[page] ? 'up' : 'down');
    }
    setSelectedMod(null);
    setEngineSelectOpen(false);
    setGalleryIndex(0);
    setDownloadNotice('');
    setLightboxOpen(false);
    setSelectedFileId(null);
    setDownloadJobId(null);
    setDownloadJob(null);
    setEloSelectOpen(false);
    setPage(nextPage);
  };

  const handleImportPsych = async (kind: 'folder' | 'archive') => {
    setLibraryNotice('');
    setLibraryError('');
    setLibraryBusy(true);
    try {
      const sourcePath = kind === 'folder' ? await window.modHub.selectPsychFolder() : await window.modHub.selectPsychArchive();
      if (!sourcePath) return;
      const endpoint = kind === 'archive' ? '/api/library/psych/import-archive' : '/api/library/psych';
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_path: sourcePath, exe_path: sourcePath }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось добавить Psych Engine.');
      await refreshLibrary();
      setLibraryNotice(`Добавлена сборка ${payload.name || 'Psych Engine'} в библиотеку.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось добавить Psych Engine.');
    } finally {
      setLibraryBusy(false);
    }
  };

  const handleRemovePsych = async (engine: PsychEngine) => {
    if (!window.confirm(`Убрать ${engine.name} из библиотеки? Файлы сборки останутся на диске.`)) return;
    try {
      const response = await fetch(`${API_BASE}/api/library/psych/${encodeURIComponent(engine.id)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось убрать сборку.');
      await refreshLibrary();
      setLibraryNotice(`${engine.name} убран из библиотеки.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось убрать сборку.');
    }
  };

  const handleRenamePsych = async (engine: PsychEngine, enteredName = renamingPsychName) => {
    const name = enteredName.trim();
    if (!name) {
      setLibraryError('Название сборки не может быть пустым.');
      return;
    }
    try {
      setLibraryError('');
      const response = await fetch(`${API_BASE}/api/library/psych/${encodeURIComponent(engine.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || `Ошибка переименования (${response.status}).`);
      setRenamingPsychId(null);
      setRenamingPsychName('');
      await refreshLibrary();
      setLibraryNotice(`Сборка переименована: ${payload.name || name}.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось переименовать сборку.');
    }
  };

  const handleAddVSlice = async () => {
    setLibraryNotice('');
    setLibraryError('');
    try {
      const exePath = await window.modHub.selectVSliceExecutable();
      if (!exePath) return;
      setLibraryBusy(true);
      const response = await fetch(`${API_BASE}/api/library/games`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exe_path: exePath }),
      });
      const game = await response.json();
      if (!response.ok) throw new Error(game.detail || 'Не удалось добавить V-Slice.');
      if (!game.version || game.version === 'Не определена') {
        const manualVersion = window.prompt('Не удалось прочитать версию из funkin.exe. Укажи версию V-Slice, например 0.8.4:', '0.8.4');
        if (manualVersion?.trim()) {
          const versionResponse = await fetch(`${API_BASE}/api/library/games/${encodeURIComponent(game.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ version: manualVersion.trim() }),
          });
          const versionPayload = await versionResponse.json().catch(() => ({}));
          if (!versionResponse.ok) throw new Error(versionPayload.detail || 'Не удалось сохранить версию V-Slice.');
        }
      }
      await refreshLibrary();
      setLibraryNotice('Сборка V-Slice добавлена. Теперь моды будут проверяться по api_version.');
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось добавить V-Slice.');
    } finally {
      setLibraryBusy(false);
    }
  };

  const handleEditGameVersion = async (game: LibraryGame) => {
    const version = window.prompt(
      'Укажи версию этой сборки V-Slice, например 0.8.4:',
      game.version === 'Не определена' ? '0.8.4' : game.version
    );
    if (!version?.trim()) return;
    try {
      const response = await fetch(`${API_BASE}/api/library/games/${encodeURIComponent(game.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: version.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось изменить версию.');
      await refreshLibrary();
      setLibraryNotice(`Версия сборки сохранена: V-Slice ${payload.version}.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось изменить версию.');
    }
  };

  const handleImportVSlice = async (kind: 'archive' | 'folder') => {
    setLibraryNotice('');
    setLibraryError('');
    try {
      const sourcePath = kind === 'archive' ? await window.modHub.selectVSliceArchive() : await window.modHub.selectVSliceFolder();
      if (!sourcePath) return;
      setLibraryBusy(true);
      const response = await fetch(`${API_BASE}/api/library/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_path: sourcePath, game_id: selectedGameId || null }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось импортировать V-Slice-мод.');
      await refreshLibrary();
      setLibraryNotice(`Импортирован мод «${payload.mod?.title || 'V-Slice mod'}» в V-Slice ${payload.mod?.game_version || ''}.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось импортировать мод.');
    } finally {
      setLibraryBusy(false);
    }
  };

  const handleLaunchGame = async (game: LibraryGame) => {
    try {
      const result = await window.modHub.launchGame(game.exe_path);
      if (!result?.ok) throw new Error(result?.error || 'Не удалось запустить игру.');
      setLibraryNotice(`Запущен ${game.name}. Включение модов можно проверить в меню модов самой игры.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось запустить игру.');
    }
  };

  const handleRemoveInstalledMod = async (game: LibraryGame, mod: LibraryMod) => {
    if (!window.confirm(`Удалить «${mod.title}» из V-Slice ${game.version}? Саму игру это не затронет.`)) return;
    try {
      const response = await fetch(
        `${API_BASE}/api/library/games/${encodeURIComponent(game.id)}/mods/${encodeURIComponent(mod.id)}`,
        { method: 'DELETE' }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось удалить мод.');
      await refreshLibrary();
      setLibraryNotice(`Мод «${mod.title}» удалён из библиотеки.`);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось удалить мод.');
    }
  };

  const handleUnregisterGame = async (game: LibraryGame) => {
    if (!window.confirm(`Убрать V-Slice ${game.version} из списка? Файлы игры и модов останутся на диске.`)) return;
    try {
      const response = await fetch(`${API_BASE}/api/library/games/${encodeURIComponent(game.id)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || 'Не удалось убрать игру из списка.');
      await refreshLibrary();
      setLibraryNotice('Путь удалён из библиотеки. Файлы игры не затронуты.');
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Не удалось убрать игру.');
    }
  };

  const openContextMenu = (event: ReactMouseEvent, mod: ModCard) => {
    event.preventDefault();
    setContextMenu({ x: event.clientX, y: event.clientY, mod });
  };

  const handleDownload = async () => {
    if (!selectedMod || !selectedFileId || downloadJob?.status === 'downloading' || downloadJob?.status === 'queued') return;
    if (selectedMod.engine === 'V-Slice' && libraryGames.length === 0) {
      setDownloadNotice('Сначала добавь V-Slice в разделе «Играть».');
      return;
    }
    setDownloadNotice('Подготавливаю загрузку…');
    setDownloadJob(null);
    try {
      const requestBody: { mod_id: number; file_id: number; mod_title: string; target_game_id?: string } = {
        mod_id: Number(selectedMod.id),
        file_id: selectedFileId,
        mod_title: selectedMod.title,
      };
      if (selectedMod.engine === 'V-Slice' && selectedGameId) requestBody.target_game_id = selectedGameId;
      const response = await fetch(`${API_BASE}/api/downloads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || `Не удалось начать загрузку (${response.status}).`);
      setDownloadJob(payload as DownloadJob);
      setDownloadJobId(payload.id);
      setDownloadNotice('');
    } catch (error) {
      setDownloadNotice(error instanceof Error ? error.message : 'Не удалось начать загрузку.');
    }
  };

  const shiftGallery = (direction: -1 | 1) => {
    if (!selectedMod || !selectedMod.gallery.length) return;
    setGalleryIndex((current) => (current + direction + selectedMod.gallery.length) % selectedMod.gallery.length);
  };

  const selectedFile = selectedMod?.files.find((file) => file.id === selectedFileId) || null;
  const downloadActive = downloadJob?.status === 'queued' || downloadJob?.status === 'downloading';
  const activeDownloadCount = downloadJobs.filter((job) => job.status === 'queued' || job.status === 'downloading').length;

  const handleCheckUpdates = async () => {
    setUpdateBusy(true);
    setUpdateState({ status: 'checking', message: 'Проверяю GitHub Releases…' });
    try {
      const result = await window.modHub.checkForUpdates();
      if (!result.ok) setUpdateState({ status: 'error', message: result.error || 'Не удалось проверить обновления.' });
    } catch (error) {
      setUpdateState({ status: 'error', message: error instanceof Error ? error.message : 'Ошибка проверки обновлений.' });
    } finally {
      setUpdateBusy(false);
    }
  };

  const handleInstallUpdate = async () => {
    try {
      const result = await window.modHub.installUpdate();
      if (!result.ok) setUpdateState({ status: 'error', message: result.error || 'Не удалось запустить установку.' });
    } catch (error) {
      setUpdateState({ status: 'error', message: error instanceof Error ? error.message : 'Не удалось установить обновление.' });
    }
  };

  const renderDownloadJob = (job: DownloadJob) => {
    const active = job.status === 'queued' || job.status === 'downloading';
    const statusLabel =
      job.status === 'queued'
        ? 'В очереди'
        : job.status === 'downloading'
        ? 'Скачивается'
        : job.status === 'completed'
        ? 'Завершено'
        : 'Ошибка';
    const speed = Number(job.speed_bytes_sec || 0);
    const remaining = job.total_bytes && speed > 0 ? Math.max(0, Math.ceil((job.total_bytes - job.bytes_downloaded) / speed)) : null;
    const created = job.created_at ? new Date(job.created_at * 1000).toLocaleString('ru-RU') : 'Дата неизвестна';
    return (
      <article className={`download-history-card ${active ? 'is-active' : ''}`} key={job.id}>
        <div className="download-history-icon">
          {job.status === 'completed' ? <CheckCircle2 size={19} /> : job.status === 'error' ? <AlertCircle size={19} /> : <FileArchive size={19} />}
        </div>
        <div className="download-history-body">
          <div className="download-history-title-row">
            <div>
              <strong>{job.mod_title || job.filename}</strong>
              <small>
                {job.filename} · {created}
              </small>
            </div>
            <span className={`download-state-pill ${job.status}`}>{statusLabel}</span>
          </div>
          {active && (
            <div className="download-progress-track history-progress">
              <div className={`download-progress-fill ${job.status}`} style={{ width: `${job.progress ?? (job.status === 'queued' ? 2 : 8)}%` }} />
            </div>
          )}
          <div className="download-history-meta">
            <span>{job.progress === null ? 'Прогресс неизвестен' : `${job.progress ?? 0}%`}</span>
            <span>
              {formatBytes(job.bytes_downloaded)}
              {job.total_bytes ? ` / ${formatBytes(job.total_bytes)}` : ''}
            </span>
            <span>{speed > 0 ? `${formatBytes(speed)}/с` : active ? 'Расчёт скорости…' : ''}</span>
            {remaining !== null && active && <span>Осталось ~{remaining} сек.</span>}
          </div>
          {job.status === 'completed' && (
            <div className="download-history-result">
              {job.installed_mod ? `Установлен в V-Slice ${job.installed_mod.game_version}` : 'Файл сохранён'}
              {job.path ? ` · ${job.path}` : ''}
            </div>
          )}
          {job.install_error && <div className="download-history-warning">Архив скачан, но не установлен: {job.install_error}</div>}
          {job.status === 'error' && <div className="download-history-error">{job.error || 'Загрузка завершилась ошибкой.'}</div>}
        </div>
        {job.status === 'completed' && job.path && (
          <button className="icon-action-button" title="Показать файл в папке" onClick={() => void window.modHub.revealPath(job.path!)}>
            <FolderOpen size={16} />
          </button>
        )}
      </article>
    );
  };

  const engineOptions: { value: Engine; label: string }[] = [
    { value: 'Не определён', label: 'Движок не указан' },
    { value: 'V-Slice', label: 'Это V-Slice' },
    { value: 'Psych Engine', label: 'Это Psych Engine' },
  ];

  const selectedEloGameLabel = selectedGameId
    ? (() => {
        const g = libraryGames.find((item) => item.id === selectedGameId);
        return g ? `${g.name} · ${g.version || 'версия не определена'}` : 'Выбери игру…';
      })()
    : 'Выбери игру…';

  const calibrationDone = Math.min(eloStats.calibration_songs_completed, eloStats.calibration_songs_required);
  const calibrationRequired = Math.max(1, eloStats.calibration_songs_required);
  const calibrationPercent = Math.min(100, Math.round((calibrationDone / calibrationRequired) * 100));

  return (
    <div className="app-shell" onContextMenu={(event) => event.preventDefault()}>
      <style>{`
        html, body, #root, .app-shell, .main-area, .page-content, .mod-grid, .elo-history-list {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        *::-webkit-scrollbar {
          display: none;
          width: 0;
          height: 0;
        }
        .ios-page-enter {
          animation: iosPageIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
        }
        .ios-page-enter.dir-up {
          --ios-offset-y: 16px;
        }
        .ios-page-enter.dir-down {
          --ios-offset-y: -16px;
        }
        @keyframes iosPageIn {
          from {
            opacity: 0;
            transform: translateY(var(--ios-offset-y, 16px)) scale(0.988);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .nav-button {
          transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease, color 0.18s ease;
        }
        .nav-button:active {
          transform: scale(0.97);
        }
        .custom-dd-wrap {
          position: relative;
          display: inline-flex;
          flex-direction: column;
        }
        .custom-dd-wrap.full-width {
          width: 100%;
          display: flex;
        }
        .custom-dd-trigger {
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          border: 1px solid rgba(186, 114, 255, 0.35);
          background: rgba(24, 15, 38, 0.94);
          color: #f5efff;
          font: inherit;
          cursor: pointer;
          transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
        }
        .custom-dd-trigger.engine-trigger {
          padding: 5px 11px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 600;
        }
        .custom-dd-trigger.elo-trigger {
          width: 100%;
          padding: 10px 13px;
          border-radius: 10px;
          font-size: 14px;
          text-align: left;
        }
        .custom-dd-trigger:hover,
        .custom-dd-trigger.open {
          border-color: rgba(196, 125, 255, 0.72);
          background: rgba(35, 21, 56, 0.98);
          box-shadow: 0 0 0 2px rgba(168, 85, 247, 0.18);
        }
        .custom-dd-chevron {
          transform: rotate(90deg);
          transition: transform 0.16s ease;
          flex-shrink: 0;
          opacity: 0.85;
        }
        .custom-dd-chevron.open {
          transform: rotate(-90deg);
          opacity: 1;
        }
        .custom-dd-menu {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          min-width: 100%;
          width: max-content;
          max-width: 340px;
          z-index: 60;
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: 6px;
          border-radius: 11px;
          background: #170f26;
          border: 1px solid rgba(186, 114, 255, 0.36);
          box-shadow: 0 14px 32px rgba(0, 0, 0, 0.62);
          animation: customDdReveal 0.14s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .custom-dd-wrap.full-width .custom-dd-menu {
          width: 100%;
          max-width: none;
        }
        .custom-dd-option {
          width: 100%;
          padding: 8px 11px;
          border: none;
          border-radius: 7px;
          background: transparent;
          color: #ede4ff;
          font-size: 13px;
          text-align: left;
          cursor: pointer;
          transition: background 0.12s ease, color 0.12s ease;
        }
        .custom-dd-option:hover {
          background: rgba(168, 85, 247, 0.24);
          color: #ffffff;
        }
        .custom-dd-option.selected {
          background: rgba(168, 85, 247, 0.38);
          color: #ffffff;
          font-weight: 600;
        }
        .calibration-banner {
          display: flex;
          flex-direction: column;
          gap: 8px;
          margin-top: 14px;
          padding: 12px 14px;
          border-radius: 12px;
          background: rgba(168, 85, 247, 0.12);
          border: 1px solid rgba(192, 132, 252, 0.28);
        }
        .calibration-banner-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 13px;
        }
        .calibration-track {
          width: 100%;
          height: 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          overflow: hidden;
        }
        .calibration-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #8b5cf6, #d946ef);
          transition: width 0.25s ease;
        }
        .pattern-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
          gap: 10px;
          margin-bottom: 14px;
        }
        .pattern-box {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 11px 12px;
          border-radius: 10px;
          background: rgba(20, 12, 34, 0.72);
          border: 1px solid rgba(186, 114, 255, 0.18);
        }
        .pattern-box span {
          font-size: 12px;
          opacity: 0.78;
        }
        .pattern-box strong {
          font-size: 17px;
        }
        @keyframes customDdReveal {
          from {
            opacity: 0;
            transform: translateY(-4px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Music2 size={21} />
          </div>
          <div>
            <div className="brand-name">JUST FNF</div>
            <div className="brand-caption">COMMUNITY LAUNCHER</div>
          </div>
        </div>

        <div className="nav-label">РАЗДЕЛЫ</div>
        <nav className="side-nav">
          <button className={`nav-button ${page === 'play' && !selectedMod ? 'active' : ''}`} onClick={() => navigate('play')}>
            <Gamepad2 size={19} />
            <span>Играть</span>
          </button>
          <button className={`nav-button ${page === 'catalog' ? 'active' : ''}`} onClick={() => navigate('catalog')}>
            <Download size={19} />
            <span>Каталог</span>
            <span className="nav-count">GB</span>
          </button>
          <button className={`nav-button ${page === 'downloads' ? 'active' : ''}`} onClick={() => navigate('downloads')}>
            <DownloadCloud size={19} />
            <span>Загрузки</span>
            {activeDownloadCount > 0 && <span className="nav-count download-nav-count">{activeDownloadCount}</span>}
          </button>
          <button className={`nav-button ${page === 'elo' ? 'active' : ''}`} onClick={() => navigate('elo')}>
            <Trophy size={19} />
            <span>Эло и ранги</span>
            <span className="nav-count elo-nav-count">{eloStats.calibrated ? eloStats.elo : 'N'}</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-status">
          <span className={`status-dot ${backendOnline ? 'online' : ''}`} />
          <span>{backendOnline ? 'Python-сервис активен' : 'Python-сервис недоступен'}</span>
        </div>
        <button className={`nav-button settings-button ${page === 'settings' && !selectedMod ? 'active' : ''}`} onClick={() => navigate('settings')}>
          <Settings size={19} />
          <span>Настройки</span>
        </button>
        <div className="sidebar-version">
          JUST FNF <span>{appVersion}</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>JUST FNF</span>
            <span className="crumb-slash">/</span>
            {selectedMod ? (
              <>
                <button className="breadcrumb-link" onClick={closeDetails}>
                  Каталог
                </button>
                <span className="crumb-slash">/</span>
                {selectedMod.title}
              </>
            ) : (
              pageTitles[page]
            )}
          </div>
          <div className="topbar-right">
            <span className="source-pill">
              <span className={`source-dot ${backendOnline ? 'source-online' : ''}`} />{' '}
              {page === 'downloads' ? 'DOWNLOAD MANAGER' : page === 'settings' ? 'APP SETTINGS' : 'GAMEBANANA'}
            </span>
          </div>
        </header>

        <section
          key={selectedMod ? `mod-${selectedMod.id}` : page}
          className={`page-content ios-page-enter dir-${pageSlideDir} ${selectedMod ? 'detail-content' : ''}`}
        >
          {selectedMod && (
            <div className="mod-detail-page">
              <button className="detail-back" onClick={closeDetails}>
                <ArrowLeft size={16} /> Назад в каталог
              </button>

              <section className="detail-hero">
                <div className={`detail-hero-art art-${selectedMod.accent}`}>
                  {selectedMod.thumbnail && <img className="detail-hero-image" src={selectedMod.thumbnail} alt="" />}
                  <div className="detail-hero-shade" />
                  {!selectedMod.thumbnail && <span className="detail-hero-mark">{selectedMod.initials}</span>}
                  <span className="detail-hero-caption">JUST FNF · GAMEBANANA MOD</span>
                </div>
                <div className="detail-hero-info">
                  <div className="detail-badges">
                    <span
                      className={`engine-tag ${
                        selectedMod.engine === 'V-Slice' ? 'vslice' : selectedMod.engine === 'Psych Engine' ? 'psych' : 'unknown'
                      }`}
                    >
                      {selectedMod.engine}
                    </span>
                    {selectedMod.engine === 'Не определён' && (
                      <div className="custom-dd-wrap" ref={engineSelectRef}>
                        <button
                          type="button"
                          className={`custom-dd-trigger engine-trigger ${engineSelectOpen ? 'open' : ''}`}
                          aria-expanded={engineSelectOpen}
                          aria-label="Указать движок мода"
                          onClick={() => setEngineSelectOpen((prev) => !prev)}
                        >
                          <span>{engineOptions.find((o) => o.value === selectedMod.engine)?.label || 'Движок не указан'}</span>
                          <ChevronRight size={13} className={`custom-dd-chevron ${engineSelectOpen ? 'open' : ''}`} />
                        </button>
                        {engineSelectOpen && (
                          <div className="custom-dd-menu" role="listbox">
                            {engineOptions.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={selectedMod.engine === opt.value}
                                className={`custom-dd-option ${selectedMod.engine === opt.value ? 'selected' : ''}`}
                                onClick={() => {
                                  setSelectedMod((current) => (current ? { ...current, engine: opt.value } : current));
                                  setEngineSelectOpen(false);
                                }}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <span className="live-detail-tag">GAMEBANANA</span>
                  </div>
                  <h1>{selectedMod.title}</h1>
                  <p className="detail-byline">
                    Автор: <strong>{selectedMod.author}</strong>
                  </p>
                  <p className="detail-summary">{selectedMod.description}</p>
                  <div className="detail-stat-row">
                    <div>
                      <Download size={15} />
                      <span>
                        <strong>{selectedMod.downloads}</strong>
                        <small>Загрузок</small>
                      </span>
                    </div>
                    <div>
                      <CalendarDays size={15} />
                      <span>
                        <strong>{selectedMod.updatedAt}</strong>
                        <small>Обновлено</small>
                      </span>
                    </div>
                    <div>
                      <HardDrive size={15} />
                      <span>
                        <strong>{selectedFile?.size_formatted || selectedMod.size}</strong>
                        <small>Размер файла</small>
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="detail-columns">
                <div className="detail-main-column">
                  <section className="detail-panel gallery-panel">
                    <div className="detail-section-heading">
                      <div>
                        <span className="detail-section-kicker">MEDIA</span>
                        <h2>Скриншоты и изображения</h2>
                      </div>
                      <span className="gallery-count">
                        <ImageIcon size={14} />{' '}
                        {selectedMod.gallery.length ? `${galleryIndex + 1} / ${selectedMod.gallery.length}` : 'Нет изображений'}
                      </span>
                    </div>
                    {selectedMod.gallery.length > 0 ? (
                      <>
                        <div className="gallery-stage">
                          <img
                            src={selectedMod.gallery[galleryIndex]?.src}
                            alt={selectedMod.gallery[galleryIndex]?.alt || selectedMod.title}
                            onClick={() => setLightboxOpen(true)}
                          />
                          {selectedMod.gallery.length > 1 && (
                            <>
                              <button className="gallery-arrow gallery-prev" onClick={() => shiftGallery(-1)} aria-label="Предыдущее изображение">
                                <ChevronLeft size={20} />
                              </button>
                              <button className="gallery-arrow gallery-next" onClick={() => shiftGallery(1)} aria-label="Следующее изображение">
                                <ChevronRight size={20} />
                              </button>
                            </>
                          )}
                          <button className="gallery-expand" onClick={() => setLightboxOpen(true)}>
                            Открыть <ArrowUpRight size={14} />
                          </button>
                        </div>
                        {selectedMod.gallery.length > 1 && (
                          <div className="gallery-thumbnails">
                            {selectedMod.gallery.map((image, index) => (
                              <button
                                key={`${selectedMod.id}-gallery-${index}`}
                                className={`gallery-thumb ${galleryIndex === index ? 'active' : ''}`}
                                onClick={() => setGalleryIndex(index)}
                                aria-label={`Показать изображение ${index + 1}`}
                              >
                                <img src={image.src} alt="" />
                              </button>
                            ))}
                          </div>
                        )}
                        <p className="gallery-caption">{selectedMod.gallery[galleryIndex]?.caption || 'Изображение с GameBanana.'}</p>
                      </>
                    ) : (
                      <div className="no-gallery">
                        <ImageIcon size={27} />
                        <span>Автор не добавил изображения для этого мода.</span>
                      </div>
                    )}
                  </section>

                  <section className="detail-panel description-panel">
                    <div className="detail-section-heading">
                      <div>
                        <span className="detail-section-kicker">ABOUT THIS MOD</span>
                        <h2>Описание</h2>
                      </div>
                    </div>
                    {detailsLoading ? (
                      <div className="inline-loading">
                        <LoaderCircle className="spin-icon" size={16} /> Загружаю описание с GameBanana…
                      </div>
                    ) : (
                      <p className="full-description">{selectedMod.fullDescription}</p>
                    )}
                  </section>

                  {selectedMod.tags.length > 0 && (
                    <section className="detail-panel tags-panel">
                      <div className="detail-section-heading">
                        <div>
                          <span className="detail-section-kicker">DISCOVERY</span>
                          <h2>Теги</h2>
                        </div>
                      </div>
                      <div className="detail-tags">
                        {selectedMod.tags.map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </div>
                    </section>
                  )}
                </div>

                <aside className="detail-sidebar-column">
                  <section className="download-panel">
                    <div className="download-panel-top">
                      <PackageOpen size={18} />
                      <span>ФАЙЛЫ И ЗАГРУЗКА</span>
                    </div>
                    <h2>Готов поиграть?</h2>
                    <p>Выбери файл, который автор загрузил на GameBanana.</p>
                    {selectedMod.engine === 'V-Slice' && (
                      <div className="vslice-target-picker">
                        <label htmlFor="vslice-target">Установить в сборку V-Slice</label>
                        {libraryGames.length > 0 ? (
                          <select id="vslice-target" value={selectedGameId} onChange={(event) => setSelectedGameId(event.target.value)}>
                            <option value="">Автовыбор по api_version</option>
                            {libraryGames.map((game) => (
                              <option key={game.id} value={game.id}>
                                V-Slice {game.version}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button className="inline-library-link" onClick={() => navigate('play')}>
                            Добавить V-Slice в библиотеку
                          </button>
                        )}
                        <small>По умолчанию выберется сборка с совпадающей версией API. При необходимости можешь указать её вручную.</small>
                      </div>
                    )}
                    {detailsLoading ? (
                      <div className="files-loading">
                        <LoaderCircle className="spin-icon" size={16} /> Получаю список файлов…
                      </div>
                    ) : selectedMod.files.length > 0 ? (
                      <div className="file-choice-list">
                        {selectedMod.files.map((file) => (
                          <button
                            key={file.id}
                            className={`file-choice ${selectedFileId === file.id ? 'selected' : ''}`}
                            onClick={() => {
                              setSelectedFileId(file.id);
                              setDownloadNotice('');
                              setDownloadJob(null);
                              setDownloadJobId(null);
                            }}
                          >
                            <FileArchive size={17} />
                            <span className="file-choice-text">
                              <strong>{file.name}</strong>
                              <small>
                                {file.size_formatted} · Проверка: {file.scan_status}
                              </small>
                            </span>
                            <span className="file-choice-radio" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="no-files-notice">GameBanana не предоставил файлы для скачивания.</div>
                    )}
                    <button
                      className="detail-download-button"
                      onClick={() => void handleDownload()}
                      disabled={!selectedFile || detailsLoading || downloadActive}
                    >
                      {downloadActive ? (
                        <LoaderCircle className="spin-icon" size={18} />
                      ) : downloadJob?.status === 'completed' ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <DownloadCloud size={18} />
                      )}
                      {downloadActive ? 'Скачивание…' : downloadJob?.status === 'completed' ? 'Скачать ещё раз' : 'Скачать выбранный файл'}
                    </button>
                    {downloadJob && (
                      <div className="download-progress-card" role="status">
                        <div className="download-progress-head">
                          <span>
                            {downloadJob.status === 'queued'
                              ? 'В очереди'
                              : downloadJob.status === 'downloading'
                              ? 'Загрузка файла'
                              : downloadJob.status === 'completed'
                              ? 'Загрузка завершена'
                              : 'Ошибка загрузки'}
                          </span>
                          <strong>{downloadJob.progress === null ? '…' : `${downloadJob.progress}%`}</strong>
                        </div>
                        <div className="download-progress-track">
                          <div
                            className={`download-progress-fill ${downloadJob.status}`}
                            style={{ width: `${downloadJob.progress ?? (downloadJob.status === 'queued' ? 3 : 12)}%` }}
                          />
                        </div>
                        <div className="download-progress-meta">
                          <span>
                            {formatBytes(downloadJob.bytes_downloaded)}
                            {downloadJob.total_bytes ? ` / ${formatBytes(downloadJob.total_bytes)}` : ''}
                          </span>
                          <span>{downloadJob.filename}</span>
                        </div>
                        {downloadJob.status === 'completed' && (
                          <p className="download-complete-path">
                            <CheckCircle2 size={13} /> Сохранено в «Загрузки / Just FNF»
                            {downloadJob.installed_mod ? ` и установлено в V-Slice ${downloadJob.installed_mod.game_version}` : ''}
                          </p>
                        )}
                        {downloadJob.status === 'error' && (
                          <p className="download-error">
                            <AlertCircle size={13} /> {downloadJob.error}
                          </p>
                        )}
                      </div>
                    )}
                    {downloadNotice && (
                      <div className="download-notice" role="status">
                        {downloadNotice}
                      </div>
                    )}
                    <div className="download-panel-divider" />
                    <div className="download-info-row">
                      <span>Версия</span>
                      <strong>{selectedMod.version}</strong>
                    </div>
                    <div className="download-info-row">
                      <span>Движок</span>
                      <strong>{selectedMod.engine}</strong>
                    </div>
                    <div className="download-info-row">
                      <span>Размер</span>
                      <strong>{selectedFile?.size_formatted || 'Выбери файл'}</strong>
                    </div>
                    <div className="download-info-row">
                      <span>Источник</span>
                      <strong>GameBanana</strong>
                    </div>
                    <a className="gamebanana-link" href={selectedMod.gameBananaUrl} target="_blank" rel="noreferrer">
                      Открыть GameBanana <ExternalLink size={13} />
                    </a>
                    <div className="safe-download-note">
                      {selectedMod.engine === 'V-Slice'
                        ? 'V-Slice-мод проверяется по _polymod_meta.json и устанавливается в выбранную совместимую версию игры. Если версия не совпадёт, архив останется в Загрузках.'
                        : 'Файл сохраняется в «Загрузки / Just FNF». Автоустановка сейчас предусмотрена только для V-Slice.'}
                    </div>
                  </section>

                  <section className="detail-mini-panel">
                    <div className="detail-mini-icon">
                      <Info size={17} />
                    </div>
                    <div>
                      <strong>Совместимость</strong>
                      <p>Движок отмечается только при явном упоминании в данных мода. Неопределённые моды требуют ручной проверки.</p>
                    </div>
                  </section>
                </aside>
              </div>
            </div>
          )}

          {!selectedMod && page === 'catalog' && (
            <>
              <div className="page-heading-row">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={13} /> MOD DISCOVERY
                  </div>
                  <h1>Каталог модов</h1>
                  <p className="page-subtitle">Реальный каталог Friday Night Funkin&apos; с GameBanana.</p>
                </div>
                <button className="refresh-button" title="Обновить каталог" onClick={() => setRefreshToken((value) => value + 1)} disabled={catalogLoading}>
                  <RefreshCw className={catalogLoading ? 'spin-icon' : ''} size={16} /> Обновить каталог
                </button>
              </div>

              <div className="catalog-toolbar">
                <label className="search-box">
                  <Search size={17} />
                  <input
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setCatalogPage(1);
                    }}
                    placeholder="Поиск модов на GameBanana..."
                  />
                  <kbd>CTRL K</kbd>
                </label>
                <div className="filter-group">
                  {(['Все', 'V-Slice', 'Psych Engine', 'Не определён'] as const).map((filter) => (
                    <button
                      key={filter}
                      className={`filter-chip ${engineFilter === filter ? 'selected' : ''}`}
                      onClick={() => setEngineFilter(filter)}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>

              <div className="section-caption">
                <span>{query.trim() ? 'РЕЗУЛЬТАТЫ ПОИСКА' : 'ПОПУЛЯРНЫЕ МОДЫ GAMEBANANA'}</span>
                <span className="live-catalog-label">{catalogTotal ? `${formatCount(catalogTotal)} записей` : 'LIVE CATALOG'}</span>
              </div>
              {catalogError && (
                <div className="catalog-error">
                  <AlertCircle size={17} />
                  <div>
                    <strong>Не удалось связаться с GameBanana</strong>
                    <p>{catalogError}</p>
                    <small>Проверь, что Python-сервис запущен и есть подключение к интернету.</small>
                  </div>
                </div>
              )}
              {catalogLoading && catalogMods.length === 0 && (
                <div className="catalog-loading">
                  <LoaderCircle className="spin-icon" size={26} />
                  <div>
                    <strong>Загружаю каталог GameBanana…</strong>
                    <span>Получаю обложки и описания модов.</span>
                  </div>
                </div>
              )}
              <div className="mod-grid">
                {filteredMods.map((mod) => (
                  <article
                    className="mod-card"
                    key={mod.id}
                    onClick={() => void openDetails(mod)}
                    onContextMenu={(event) => openContextMenu(event, mod)}
                  >
                    <button
                      className={`mod-art art-${mod.accent}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        void openDetails(mod);
                      }}
                      aria-label={`Подробнее: ${mod.title}`}
                    >
                      {mod.thumbnail ? (
                        <img className="mod-thumb-image" src={mod.thumbnail} alt="" loading="lazy" />
                      ) : (
                        <>
                          <span className="art-glow" />
                          <span className="art-initials">{mod.initials}</span>
                          <span className="art-watermark">FNF</span>
                        </>
                      )}
                    </button>
                    <div className="mod-card-body">
                      <div className="mod-title-line">
                        <h2>{mod.title}</h2>
                        <button
                          className="more-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openContextMenu(event, mod);
                          }}
                          aria-label="Действия"
                        >
                          <MoreHorizontal size={18} />
                        </button>
                      </div>
                      <p className="mod-author">{mod.author}</p>
                      <div className="mod-card-footer">
                        <span
                          className={`engine-tag ${
                            mod.engine === 'V-Slice' ? 'vslice' : mod.engine === 'Psych Engine' ? 'psych' : 'unknown'
                          }`}
                        >
                          {mod.engine}
                        </span>
                        <span className="card-download-count">
                          <Download size={12} /> {mod.downloads}
                        </span>
                        <button
                          className="card-details-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            void openDetails(mod);
                          }}
                        >
                          Подробнее <ArrowUpRight size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {!catalogLoading && !catalogError && filteredMods.length === 0 && (
                <div className="empty-state">
                  <Search size={25} />
                  <h3>Ничего не найдено</h3>
                  <p>Попробуй изменить запрос или фильтр движка.</p>
                </div>
              )}
              {catalogLoading && catalogMods.length > 0 && (
                <div className="catalog-loading compact">
                  <LoaderCircle className="spin-icon" size={18} /> Обновляю каталог…
                </div>
              )}
              <div className="catalog-pagination">
                <button
                  className="pagination-button"
                  disabled={catalogPage <= 1 || catalogLoading}
                  onClick={() => setCatalogPage((value) => Math.max(1, value - 1))}
                >
                  <ChevronLeft size={15} /> Назад
                </button>
                <span>Страница {catalogPage}</span>
                <button
                  className="pagination-button"
                  disabled={!catalogHasMore || catalogLoading}
                  onClick={() => setCatalogPage((value) => value + 1)}
                >
                  Далее <ChevronRight size={15} />
                </button>
              </div>
            </>
          )}

          {!selectedMod && page === 'downloads' && (
            <>
              <div className="page-heading-row downloads-heading-row">
                <div>
                  <div className="eyebrow">
                    <DownloadCloud size={13} /> DOWNLOAD MANAGER
                  </div>
                  <h1>Загрузки</h1>
                  <p className="page-subtitle">Текущие загрузки и история файлов, полученных с GameBanana.</p>
                </div>
                <button
                  className="refresh-button"
                  onClick={() => {
                    setDownloadsLoading(true);
                    void refreshDownloads();
                  }}
                  disabled={downloadsLoading}
                >
                  <RefreshCw size={15} className={downloadsLoading ? 'spin-icon' : ''} /> Обновить
                </button>
              </div>
              {downloadsError && (
                <div className="catalog-error">
                  <AlertCircle size={17} />
                  <div>
                    <strong>Не удалось получить список загрузок</strong>
                    <p>{downloadsError}</p>
                  </div>
                </div>
              )}
              {downloadsLoading && downloadJobs.length === 0 && (
                <div className="library-loading">
                  <LoaderCircle className="spin-icon" size={23} /> Загружаю историю…
                </div>
              )}
              {!downloadsLoading && downloadJobs.length === 0 && !downloadsError && (
                <div className="downloads-empty">
                  <div className="empty-icon">
                    <DownloadCloud size={28} />
                  </div>
                  <h2>Загрузок пока нет</h2>
                  <p>Когда начнёшь скачивать моды из каталога, здесь появятся их прогресс, скорость и история.</p>
                  <button className="primary-button" onClick={() => navigate('catalog')}>
                    <Search size={15} /> Открыть каталог
                  </button>
                </div>
              )}
              {downloadJobs.length > 0 && (
                <div className="downloads-content">
                  <div className="downloads-section-heading">
                    <span>В ПРОЦЕССЕ</span>
                    <span>{activeDownloadCount} активных</span>
                  </div>
                  {downloadJobs.some((job) => job.status === 'queued' || job.status === 'downloading') ? (
                    downloadJobs.filter((job) => job.status === 'queued' || job.status === 'downloading').map(renderDownloadJob)
                  ) : (
                    <div className="downloads-empty-inline">Сейчас ничего не скачивается.</div>
                  )}
                  <div className="downloads-section-heading history-heading">
                    <span>ИСТОРИЯ</span>
                    <span>{downloadJobs.filter((job) => job.status === 'completed' || job.status === 'error').length} файлов</span>
                  </div>
                  {downloadJobs.filter((job) => job.status === 'completed' || job.status === 'error').map(renderDownloadJob)}
                </div>
              )}
            </>
          )}

          {!selectedMod && page === 'play' && (
            <>
              <div className="page-heading-row library-heading-row">
                <div>
                  <div className="eyebrow">
                    <Gamepad2 size={13} /> YOUR LIBRARY
                  </div>
                  <h1>Моя библиотека</h1>
                  <p className="page-subtitle">Установки V-Slice и установленные V-Slice-моды, собранные по версиям игры.</p>
                </div>
                <div className="library-actions">
                  <button className="refresh-button" onClick={() => void refreshLibrary()} disabled={libraryLoading || libraryBusy}>
                    <RefreshCw size={15} className={libraryLoading ? 'spin-icon' : ''} /> Обновить
                  </button>
                  <button className="primary-button" onClick={() => void handleAddVSlice()} disabled={libraryBusy}>
                    <Plus size={15} /> Добавить V-Slice
                  </button>
                </div>
              </div>

              <div className="library-import-bar">
                <div>
                  <strong>Импорт собственного V-Slice-мода</strong>
                  <small>ZIP / .fnfmod или уже распакованная папка с _polymod_meta.json</small>
                </div>
                {libraryGames.length > 1 && (
                  <select value={selectedGameId} onChange={(event) => setSelectedGameId(event.target.value)} aria-label="Версия V-Slice для импорта">
                    <option value="">Автовыбор совместимой версии</option>
                    {libraryGames.map((game) => (
                      <option key={game.id} value={game.id}>
                        V-Slice {game.version}
                      </option>
                    ))}
                  </select>
                )}
                <button className="secondary-button" onClick={() => void handleImportVSlice('archive')} disabled={libraryBusy || libraryGames.length === 0}>
                  <FileArchive size={15} /> Импортировать архив
                </button>
                <button className="secondary-button" onClick={() => void handleImportVSlice('folder')} disabled={libraryBusy || libraryGames.length === 0}>
                  <FolderOpen size={15} /> Импортировать папку
                </button>
              </div>

              <section className="psych-library-section">
                <div className="psych-library-heading">
                  <div>
                    <strong>Отдельные сборки Psych Engine</strong>
                    <small>Готовые сборки хранятся отдельно и запускаются независимо от V-Slice.</small>
                  </div>
                  <div className="psych-library-actions">
                    <button className="secondary-button" onClick={() => void handleImportPsych('folder')} disabled={libraryBusy}>
                      <FolderOpen size={15} /> Импорт папки
                    </button>
                    <button className="secondary-button" onClick={() => void handleImportPsych('archive')} disabled={libraryBusy}>
                      <FileArchive size={15} /> Распаковать ZIP
                    </button>
                  </div>
                </div>
                {psychEngines.length > 0 ? (
                  <div className="psych-engine-list">
                    {psychEngines.map((engine) => (
                      <div className="psych-engine-row" key={engine.id}>
                        <div className="library-game-icon">
                          <Cpu size={20} />
                        </div>
                        <div className="library-game-title">
                          <div>
                            <span className="engine-tag psych">PSYCH ENGINE</span>
                            <span className="library-version">{engine.version}</span>
                          </div>
                          {renamingPsychId === engine.id ? (
                            <input
                              autoFocus
                              value={renamingPsychName}
                              onChange={(event) => setRenamingPsychName(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') void handleRenamePsych(engine);
                                if (event.key === 'Escape') {
                                  setRenamingPsychId(null);
                                  setRenamingPsychName('');
                                }
                              }}
                              aria-label="Новое название сборки"
                              maxLength={80}
                              style={{
                                width: 'min(100%, 360px)',
                                margin: '6px 0',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                border: '1px solid rgba(186, 114, 255, 0.45)',
                                background: 'rgba(24, 15, 38, 0.95)',
                                color: 'inherit',
                                font: 'inherit',
                              }}
                            />
                          ) : (
                            <h2>{engine.name}</h2>
                          )}
                          <p title={engine.root_path}>{engine.root_path}</p>
                        </div>
                        <div className="library-game-actions">
                          {renamingPsychId === engine.id ? (
                            <>
                              <button className="primary-button" onClick={() => void handleRenamePsych(engine)}>
                                <CheckCircle2 size={15} /> Сохранить
                              </button>
                              <button
                                className="icon-action-button"
                                title="Отмена"
                                onClick={() => {
                                  setRenamingPsychId(null);
                                  setRenamingPsychName('');
                                }}
                              >
                                <X size={16} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="primary-button"
                                disabled={!engine.exists}
                                onClick={() => void handleLaunchGame({ exe_path: engine.exe_path, name: engine.name } as LibraryGame)}
                              >
                                <Play size={15} /> Запустить
                              </button>
                              <button
                                className="icon-action-button"
                                title="Переименовать сборку"
                                onClick={() => {
                                  setLibraryError('');
                                  setRenamingPsychId(engine.id);
                                  setRenamingPsychName(engine.name);
                                }}
                              >
                                <Pencil size={16} />
                              </button>
                            </>
                          )}
                          <button className="icon-action-button" title="Открыть папку" onClick={() => void window.modHub.revealPath(engine.root_path)}>
                            <FolderOpen size={16} />
                          </button>
                          <button className="icon-action-button danger" title="Убрать из библиотеки" onClick={() => void handleRemovePsych(engine)}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="library-no-mods">Пока нет отдельных сборок Psych Engine. Импортируй папку с готовым EXE или ZIP-архив готовой сборки.</div>
                )}
              </section>

              {libraryNotice && (
                <div className="library-notice success">
                  <CheckCircle2 size={15} /> {libraryNotice}
                </div>
              )}
              {libraryError && (
                <div className="library-notice error">
                  <AlertCircle size={15} /> {libraryError}
                </div>
              )}
              {libraryLoading && libraryGames.length === 0 && (
                <div className="library-loading">
                  <LoaderCircle className="spin-icon" size={23} /> Сканирую библиотеку…
                </div>
              )}

              {libraryGames.length > 0 ? (
                <div className="library-games-list">
                  {libraryGames.map((game) => (
                    <section className="library-game-card" key={game.id}>
                      <div className="library-game-head">
                        <div className="library-game-icon">
                          <Gamepad2 size={22} />
                        </div>
                        <div className="library-game-title">
                          <div>
                            <span className="engine-tag vslice">V-SLICE</span>
                            <span className="library-version">{game.version}</span>
                          </div>
                          <h2>{game.name}</h2>
                          <p title={game.root_path}>{game.root_path}</p>
                        </div>
                        <div className="library-game-actions">
                          <button className="primary-button" onClick={() => void handleLaunchGame(game)}>
                            <Play size={15} /> Запустить игру
                          </button>
                          <button className="icon-action-button" title="Изменить версию игры" onClick={() => void handleEditGameVersion(game)}>
                            <Cpu size={16} />
                          </button>
                          <button className="icon-action-button" title="Открыть папку игры" onClick={() => void window.modHub.revealPath(game.root_path)}>
                            <FolderOpen size={16} />
                          </button>
                          <button className="icon-action-button danger" title="Убрать из библиотеки" onClick={() => void handleUnregisterGame(game)}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="library-mods-heading">
                        <span>УСТАНОВЛЕННЫЕ МОДЫ</span>
                        <span>{game.mods_count} шт.</span>
                      </div>
                      {game.mods.length > 0 ? (
                        <div className="library-mod-list">
                          {game.mods.map((mod) => (
                            <div
                              className="library-mod-row"
                              key={mod.id}
                              onContextMenu={(event) => {
                                event.preventDefault();
                                setInstalledContextMenu({ x: event.clientX, y: event.clientY, game, mod });
                              }}
                            >
                              <div className="library-mod-icon">
                                <PackageOpen size={17} />
                              </div>
                              <div className="library-mod-info">
                                <strong>{mod.title}</strong>
                                <span>
                                  Мод {mod.mod_version} · API {mod.api_version}
                                </span>
                              </div>
                              <button className="icon-action-button" title="Открыть папку мода" onClick={() => void window.modHub.revealPath(mod.path)}>
                                <FolderOpen size={15} />
                              </button>
                              <button className="icon-action-button danger" title="Удалить мод" onClick={() => void handleRemoveInstalledMod(game, mod)}>
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="library-no-mods">В этой сборке пока нет установленных модов. Импортируй свой V-Slice-мод или скачай его из каталога.</div>
                      )}
                    </section>
                  ))}
                </div>
              ) : (
                !libraryLoading && (
                  <div className="library-empty">
                    <div className="empty-icon">
                      <FolderOpen size={30} />
                    </div>
                    <h2>Сначала добавь V-Slice</h2>
                    <p>
                      Выбери файл funkin.exe. После этого Just FNF просканирует папку mods, покажет установленные моды и сможет устанавливать скачанные моды в
                      совместимую версию игры.
                    </p>
                    <button className="primary-button" onClick={() => void handleAddVSlice()} disabled={libraryBusy}>
                      <Plus size={16} /> Добавить V-Slice
                    </button>
                  </div>
                )
              )}
            </>
          )}

          {!selectedMod && page === 'elo' && (
            <>
              <div className="elo-page">
                <div className="eyebrow">
                  <Trophy size={13} /> JUST FNF COMPETITIVE
                </div>
                <div className="elo-page-heading">
                  <div>
                    <h1>Твой рейтинг</h1>
                    <p className="page-subtitle">Только V-Slice. Калибровка из 5 песен, учёт паттернов и Ghost Tapping.</p>
                  </div>
                  <button className="secondary-button" onClick={() => void refreshElo()} disabled={eloLoading}>
                    <RefreshCw size={14} className={eloLoading ? 'spin-icon' : ''} /> Обновить
                  </button>
                </div>

                <section className={`elo-runtime-card runtime-${eloRuntime.state}`} aria-live="polite">
                  <span className="elo-runtime-dot" />
                  <div>
                    <strong>
                      {(
                        {
                          'not-running': 'Игра не запущена',
                          waiting: 'Ожидание мода',
                          'mod-ready': 'Мод загружен',
                          enabled: 'Эло включено',
                          disabled: 'Эло выключено',
                          recording: 'Идёт запись песни',
                          processing: 'Обработка результата',
                          credited: 'Эло начислено',
                          rejected: 'Эло не засчитано',
                          failed: 'Песня не пройдена',
                          'no-points': 'Без начисления',
                          warning: 'Нужно вернуться в меню',
                          error: 'Ошибка системы Эло',
                          idle: 'Ожидание песни',
                        } as Record<string, string>
                      )[eloRuntime.state] || 'Состояние Just FNF Elo'}
                    </strong>
                    <p>
                      {eloRuntime.state === 'enabled' && eloIntegrationEnabled
                        ? 'Just и FNF связаны. Измерение Эло включено в игре.'
                        : eloRuntime.message}
                    </p>
                  </div>
                </section>

                <section className="elo-hero-card">
                  <div className="elo-hero-copy">
                    <span className="elo-kicker">
                      {eloStats.calibrated ? 'ТВОЁ ТЕКУЩЕЕ ЭЛО' : 'СТАТУС КАЛИБРОВКИ'}
                    </span>
                    <strong className="elo-number">
                      {eloStats.calibrated ? formatCount(eloStats.elo) : `Калибровка (${calibrationDone}/${calibrationRequired})`}
                    </strong>
                    <div className="elo-rank-line">
                      <img src={getRankIconSrc(effectiveRankId)} alt={`Ранг ${effectiveRankId}`} />
                      <span>{eloStats.calibrated ? `${effectiveRankId}-Ранг` : 'Не откалиброван (N)'}</span>
                    </div>
                    <p>
                      {eloStats.calibrated
                        ? 'Повторное прохождение той же песни не даёт Эло, если ранг не стал выше прежнего.'
                        : 'Пройди 5 песен, чтобы получить стартовое Эло и попасть в таблицу.'}
                    </p>
                    {!eloStats.calibrated && (
                      <div className="calibration-banner">
                        <div className="calibration-banner-top">
                          <span>Прогресс калибровки</span>
                          <strong>
                            {calibrationDone} / {calibrationRequired} песен
                          </strong>
                        </div>
                        <div className="calibration-track">
                          <div className="calibration-fill" style={{ width: `${calibrationPercent}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="elo-hero-emblem">
                    <img src={getRankIconSrc(effectiveRankId)} alt={`Эмблема ранга ${effectiveRankId}`} />
                  </div>
                </section>

                <div className="elo-stat-grid">
                  <article className="elo-stat-card">
                    <span>
                      <Gamepad2 size={17} /> Пройдено песен
                    </span>
                    <strong>{formatCount(eloStats.songs_played)}</strong>
                  </article>
                  <article className="elo-stat-card">
                    <span>
                      <Target size={17} /> Средняя точность
                    </span>
                    <strong>{eloStats.avg_accuracy.toFixed(1)}%</strong>
                  </article>
                  <article className="elo-stat-card">
                    <span>
                      <Award size={17} /> P-ранги
                    </span>
                    <strong>{formatCount(eloStats.p_rank_count)}</strong>
                  </article>
                  <article className="elo-stat-card">
                    <span>
                      <Hand size={17} /> Ghost Taps
                    </span>
                    <strong>{formatCount(eloStats.pattern_stats?.ghost_taps ?? 0)}</strong>
                  </article>
                </div>

                <section className="elo-panel">
                  <div className="elo-panel-heading">
                    <div>
                      <h2>Ранги Just FNF</h2>
                      <p>
                        {eloStats.calibrated
                          ? 'Ранг определяется текущим рейтингом Эло.'
                          : 'Пока не пройдена калибровка из 5 песен, отображается ранг N (не откалиброван).'}
                      </p>
                    </div>
                  </div>
                  <div className="elo-rank-grid">
                    {ELO_RANKS.map((rank) => {
                      const isCurrent = effectiveRankId === rank.id;
                      return (
                        <div className={`elo-rank-item ${isCurrent ? 'current' : ''}`} key={rank.id}>
                          <img src={rank.image} alt={rank.name} />
                          <strong>{rank.name}</strong>
                          <span>{rank.range}</span>
                          {isCurrent && <small>ТЕКУЩИЙ</small>}
                        </div>
                      );
                    })}
                  </div>
                </section>

                <div className="elo-lower-grid">
                  <section className="elo-panel elo-advice-panel">
                    <div className="elo-panel-heading">
                      <div>
                        <h2>
                          <Layers size={18} /> Паттерны и Ghost Tapping
                        </h2>
                        <p>Ошибки на лесенках, аккордах и лишние нажатия без стрелок</p>
                      </div>
                    </div>

                    <div className="pattern-grid">
                      <div className="pattern-box">
                        <span>Лесенки</span>
                        <strong>{formatCount(eloStats.pattern_stats?.stair_issues ?? 0)}</strong>
                      </div>
                      <div className="pattern-box">
                        <span>Двойные</span>
                        <strong>{formatCount(eloStats.pattern_stats?.double_issues ?? 0)}</strong>
                      </div>
                      <div className="pattern-box">
                        <span>Тройные</span>
                        <strong>{formatCount(eloStats.pattern_stats?.triple_issues ?? 0)}</strong>
                      </div>
                      <div className="pattern-box">
                        <span>Четверные</span>
                        <strong>{formatCount(eloStats.pattern_stats?.quad_issues ?? 0)}</strong>
                      </div>
                    </div>

                    <div className="lane-analysis-list">
                      {['Слева', 'Вниз', 'Вверх', 'Справа'].map((lane, index) => {
                        const count = Number(eloStats.lane_misses?.[index] || 0);
                        const max = Math.max(1, ...(eloStats.lane_misses || [0, 0, 0, 0]));
                        return (
                          <div className="lane-analysis-row" key={lane}>
                            <span>{lane}</span>
                            <div className="lane-track">
                              <i style={{ width: `${(count / max) * 100}%` }} />
                            </div>
                            <b>{count}</b>
                          </div>
                        );
                      })}
                    </div>

                    <div className="elo-tip">
                      <span className="elo-tip-icon">✦</span>
                      <div>
                        <strong>Совет и контроль привычек</strong>
                        <p>
                          {(eloStats.pattern_stats?.ghost_taps ?? 0) > 0
                            ? `Зафиксировано Ghost Tapping нажатий: ${eloStats.pattern_stats.ghost_taps}. Старайся не нажимать клавиши при пустой дорожке. `
                            : ''}
                          {eloStats.last_tip}
                        </p>
                      </div>
                    </div>
                  </section>

                  <section className="elo-panel elo-install-panel">
                    <div className="elo-panel-heading">
                      <div>
                        <h2>
                          <ShieldCheck size={18} /> Игровой мод
                        </h2>
                        <p>Мод-аналитик для V-Slice 0.8.x</p>
                      </div>
                      <span className={`setting-state ${eloStats.mod_installed ? 'good' : 'pending'}`}>
                        {eloStats.mod_installed ? 'Установлен' : 'Не установлен'}
                      </span>
                    </div>
                    <label className="elo-select-label" htmlFor="elo-game-select">
                      Установка V-Slice
                    </label>
                    <div className="custom-dd-wrap full-width" ref={eloSelectRef}>
                      <button
                        type="button"
                        id="elo-game-select"
                        className={`custom-dd-trigger elo-trigger ${eloSelectOpen ? 'open' : ''}`}
                        aria-expanded={eloSelectOpen}
                        onClick={() => setEloSelectOpen((prev) => !prev)}
                      >
                        <span>{selectedEloGameLabel}</span>
                        <ChevronRight size={15} className={`custom-dd-chevron ${eloSelectOpen ? 'open' : ''}`} />
                      </button>
                      {eloSelectOpen && (
                        <div className="custom-dd-menu" role="listbox">
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedGameId === ''}
                            className={`custom-dd-option ${selectedGameId === '' ? 'selected' : ''}`}
                            onClick={() => {
                              setSelectedGameId('');
                              setEloSelectOpen(false);
                            }}
                          >
                            Выбери игру…
                          </button>
                          {libraryGames.map((game) => {
                            const label = `${game.name} · ${game.version || 'версия не определена'}`;
                            const active = selectedGameId === game.id;
                            return (
                              <button
                                key={game.id}
                                type="button"
                                role="option"
                                aria-selected={active}
                                className={`custom-dd-option ${active ? 'selected' : ''}`}
                                onClick={() => {
                                  setSelectedGameId(game.id);
                                  setEloSelectOpen(false);
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <button className="primary-button elo-install-button" onClick={() => void handleInstallElo()} disabled={eloBusy || !selectedGameId}>
                      <Download size={15} /> {eloBusy ? 'Установка…' : eloStats.mod_installed ? 'Переустановить мод' : 'Установить Just FNF Elo'}
                    </button>
                    <div className="elo-hotkey-note">
                      <strong>Правила подсчёта Эло</strong>
                      <p>
                        Калибровка идёт по 5 песням. Повторное прохождение той же песни засчитывается только при улучшении ранга. Ранги ниже E баллов не дают, а
                        ошибки, лесенки, аккорды и Ghost Tapping влияют на итог.
                      </p>
                    </div>
                    {eloNotice && (
                      <div className="library-notice success">
                        <CheckCircle2 size={15} /> {eloNotice}
                      </div>
                    )}
                    {eloError && (
                      <div className="library-notice error">
                        <AlertCircle size={15} /> {eloError}
                      </div>
                    )}
                    {libraryGames.length === 0 && (
                      <button className="secondary-button" onClick={() => void handleAddVSlice()} disabled={libraryBusy}>
                        <Plus size={14} /> Добавить V-Slice
                      </button>
                    )}
                  </section>
                </div>

                <section className="elo-panel elo-history-panel">
                  <div className="elo-panel-heading">
                    <div>
                      <h2>Последние результаты</h2>
                      <p>История завершённых песен и статус начисления Эло</p>
                    </div>
                  </div>
                  {eloStats.recent_results.length ? (
                    <div className="elo-history-list">
                      {eloStats.recent_results.slice(0, 12).map((result, index) => (
                        <div
                          className="elo-history-row"
                          key={`${result.song_id}-${result.date}-${index}`}
                          style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}
                        >
                          <div className={`elo-grade-badge grade-${result.grade.toLowerCase()}`}>{result.grade}</div>
                          <div className="elo-history-title">
                            <strong>{result.song_id}</strong>
                            <span>
                              {result.difficulty} · {result.note_count} нот · {result.accuracy.toFixed(1)}%
                              {typeof result.ghost_taps === 'number' && result.ghost_taps > 0 ? ` · Ghost: ${result.ghost_taps}` : ''}
                            </span>
                          </div>
                          <div className="elo-history-result">
                            {result.anti_bot_suspected ? (
                              <span className="elo-invalid-result">Не засчитано · проверка ввода</span>
                            ) : result.repeated_lower_rank ? (
                              <span className="elo-invalid-result">Повтор без улучшения ранга</span>
                            ) : (
                              <b className={result.elo_delta > 0 ? 'elo-gain' : ''}>{formatEloDelta(result.elo_delta)}</b>
                            )}
                            <small>{new Date(result.date * 1000).toLocaleDateString('ru-RU')}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="elo-empty">
                      <Trophy size={28} />
                      <strong>Пока нет результатов</strong>
                      <p>Установи мод, включи его в V-Slice, включи «Enable ELO Mode» в паузе и пройди 5 песен для калибровки.</p>
                    </div>
                  )}
                </section>
                {eloError && !eloNotice && (
                  <div className="library-notice error">
                    <AlertCircle size={15} /> {eloError}
                  </div>
                )}
              </div>
            </>
          )}

          {!selectedMod && page === 'settings' && (
            <>
              <div className="eyebrow">
                <Settings size={13} /> PREFERENCES
              </div>
              <h1>Настройки</h1>
              <p className="page-subtitle">Параметры приложения и подключённых компонентов.</p>
              <div className="settings-list">
                <div className="setting-row">
                  <div>
                    <strong>Python-сервис</strong>
                    <p>Отвечает за запросы к GameBanana и загрузку файлов.</p>
                  </div>
                  <span className={`setting-state ${backendOnline ? 'good' : 'pending'}`}>
                    {backendOnline ? 'Подключён' : 'Недоступен'}
                  </span>
                </div>
                <div className="setting-row">
                  <div>
                    <strong>GameBanana API</strong>
                    <p>Каталог, подробные страницы, скриншоты и список файлов.</p>
                  </div>
                  <span className={`setting-state ${backendOnline ? 'good' : 'pending'}`}>
                    {backendOnline ? 'Подключён' : 'Ожидание'}
                  </span>
                </div>
                <div className="setting-row">
                  <div>
                    <strong>Загрузки</strong>
                    <p>Файлы сохраняются в папку Downloads / Just FNF.</p>
                  </div>
                  <span className="setting-state good">Включены</span>
                </div>
                <div className="setting-row">
                  <div>
                    <strong>Анимации</strong>
                    <p>Плавное появление страниц, карточек и состояний загрузки.</p>
                  </div>
                  <span className="setting-state good">Включены</span>
                </div>
              </div>
              <section className="elo-settings-card">
                <div className="elo-settings-head">
                  <div>
                    <strong>Система Эло и связь с V-Slice</strong>
                    <p>Разрешает Just FNF принимать игровые результаты от установленного мода.</p>
                  </div>
                  <span className={`setting-state ${eloRuntime.state === 'enabled' && eloIntegrationEnabled ? 'good' : 'pending'}`}>
                    {eloRuntime.state === 'enabled' && eloIntegrationEnabled
                      ? 'Just и FNF связаны'
                      : eloIntegrationEnabled
                      ? 'Ожидание игры'
                      : 'Связь выключена'}
                  </span>
                </div>
                <div className="elo-settings-toggle-row">
                  <div>
                    <strong>Включить интеграцию Эло</strong>
                    <p>
                      После включения запусти V-Slice через Just FNF, включи мод в меню Mods и в самой песне нажми ESC → «Enable ELO Mode». Когда мод подтвердит
                      включение, здесь появится «Just и FNF связаны».
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${eloIntegrationEnabled ? 'is-on' : ''}`}
                    role="switch"
                    aria-checked={eloIntegrationEnabled}
                    disabled={eloIntegrationBusy}
                    onClick={() => void handleEloIntegrationToggle()}
                  >
                    <span />
                  </button>
                </div>
                <div className="elo-settings-connection">
                  <span className={`connection-indicator ${eloRuntime.state === 'enabled' && eloIntegrationEnabled ? 'connected' : ''}`} />
                  {eloIntegrationEnabled
                    ? eloRuntime.state === 'enabled'
                      ? 'Just и FNF связаны — приём результатов активен.'
                      : 'Интеграция разрешена. Ожидаю подтверждение от мода в игре.'
                    : 'Интеграция отключена. Результаты игры не будут передаваться в приложение.'}
                </div>
              </section>
              <section className="update-card">
                <div className="update-card-head">
                  <div className="update-icon">
                    <RefreshCw size={19} />
                  </div>
                  <div>
                    <strong>Обновления Just FNF</strong>
                    <p>Проверка GitHub Releases · текущая версия {appVersion}</p>
                  </div>
                  <span className={`setting-state ${updateState.status === 'error' ? 'pending' : 'good'}`}>
                    {updateState.status === 'checking'
                      ? 'Проверка'
                      : updateState.status === 'available'
                      ? 'Найдено'
                      : updateState.status === 'downloading'
                      ? 'Загрузка'
                      : updateState.status === 'downloaded'
                      ? 'Готово'
                      : updateState.status === 'not-available'
                      ? 'Актуально'
                      : updateState.status === 'error'
                      ? 'Ошибка'
                      : 'Авто'}
                  </span>
                </div>
                {updateState.status === 'downloading' && (
                  <div className="update-progress">
                    <div className="download-progress-track">
                      <div
                        className="download-progress-fill"
                        style={{
                          width: `${updateState.percent ?? 0}%`,
                          transition: 'width 0.22s ease',
                        }}
                      />
                    </div>
                    <span>
                      {Math.round(updateState.percent ?? 0)}% · {formatBytes(updateState.transferred)} / {formatBytes(updateState.total)}
                    </span>
                  </div>
                )}
                {updateState.message && <p className={`update-message ${updateState.status === 'error' ? 'error' : ''}`}>{updateState.message}</p>}
                {updateState.status === 'available' && <p className="update-message">Доступна версия {updateState.version}. Приложение скачивает её в фоне.</p>}
                {updateState.status === 'downloaded' && (
                  <p className="update-message">Версия {updateState.version} скачана и готова к установке.</p>
                )}
                <div className="update-actions">
                  <button
                    className="secondary-button"
                    onClick={() => void handleCheckUpdates()}
                    disabled={updateBusy || updateState.status === 'checking'}
                  >
                    <RefreshCw size={14} className={updateBusy || updateState.status === 'checking' ? 'spin-icon' : ''} /> Проверить обновления
                  </button>
                  {updateState.status === 'downloaded' && (
                    <button className="primary-button" onClick={() => void handleInstallUpdate()}>
                      <RefreshCw size={14} /> Перезапустить и обновить
                    </button>
                  )}
                </div>
                {!appPackaged && (
                  <small className="update-dev-note">
                    Проверка обновлений работает в установленной версии приложения, собранной через установщик NSIS. В режиме разработки она отключена.
                  </small>
                )}
              </section>
            </>
          )}
        </section>
      </main>

      {lightboxOpen && selectedMod && selectedMod.gallery.length > 0 && (
        <div className="lightbox-backdrop" onClick={() => setLightboxOpen(false)}>
          <button className="lightbox-close" onClick={() => setLightboxOpen(false)} aria-label="Закрыть">
            <X size={22} />
          </button>
          {selectedMod.gallery.length > 1 && (
            <button
              className="lightbox-arrow lightbox-prev"
              onClick={(event) => {
                event.stopPropagation();
                shiftGallery(-1);
              }}
              aria-label="Предыдущее изображение"
            >
              <ChevronLeft size={28} />
            </button>
          )}
          <img
            className="lightbox-image"
            src={selectedMod.gallery[galleryIndex].src}
            alt={selectedMod.gallery[galleryIndex].alt}
            onClick={(event) => event.stopPropagation()}
          />
          {selectedMod.gallery.length > 1 && (
            <button
              className="lightbox-arrow lightbox-next"
              onClick={(event) => {
                event.stopPropagation();
                shiftGallery(1);
              }}
              aria-label="Следующее изображение"
            >
              <ChevronRight size={28} />
            </button>
          )}
          <div className="lightbox-caption">{selectedMod.gallery[galleryIndex].alt}</div>
        </div>
      )}

      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 220), top: Math.min(contextMenu.y, window.innerHeight - 170) }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            onClick={() => {
              void openDetails(contextMenu.mod);
              setContextMenu(null);
            }}
          >
            <Info size={15} /> Информация о моде
          </button>
          <button
            onClick={() => {
              window.open(contextMenu.mod.gameBananaUrl, '_blank', 'noopener,noreferrer');
              setContextMenu(null);
            }}
          >
            <ExternalLink size={15} /> Страница GameBanana
          </button>
          <button disabled>
            <Trash2 size={15} /> Удалить
          </button>
        </div>
      )}
      {installedContextMenu && (
        <div
          className="context-menu"
          style={{
            left: Math.min(installedContextMenu.x, window.innerWidth - 220),
            top: Math.min(installedContextMenu.y, window.innerHeight - 145),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            onClick={() => {
              setLibraryNotice(
                `${installedContextMenu.mod.title}: ${installedContextMenu.mod.description || 'Описание отсутствует.'} API ${
                  installedContextMenu.mod.api_version
                }, версия мода ${installedContextMenu.mod.mod_version}.`
              );
              setInstalledContextMenu(null);
            }}
          >
            <Info size={15} /> Информация о моде
          </button>
          <button
            onClick={() => {
              void window.modHub.revealPath(installedContextMenu.mod.path);
              setInstalledContextMenu(null);
            }}
          >
            <FolderOpen size={15} /> Открыть папку
          </button>
          <button
            onClick={() => {
              const selection = installedContextMenu;
              setInstalledContextMenu(null);
              void handleRemoveInstalledMod(selection.game, selection.mod);
            }}
          >
            <Trash2 size={15} /> Удалить мод
          </button>
        </div>
      )}
    </div>
  );
}

export default App;