export interface DownloadMirror {
  label: string;
  url: string;
}

export interface SystemSpecs {
  os: string;
  processor: string;
  memory: string;
  graphics: string;
  directx: string;
  storage: string;
}

export interface DetailSource {
  url: string;
  title: string;
}

export interface GameDetails {
  description: string;
  genre: string;
  developer: string;
  publisher?: string;
  releaseYear: string;
  mode: string;
  highlights: string[];
  minSpecs: SystemSpecs;
  recSpecs: SystemSpecs;
  verifiedOnline: boolean;
  sources?: DetailSource[];
  updatedAt?: string;
}

export interface Game {
  id: number;
  page: number;
  title: string;
  size: string;
  sizeMB: number;
  build: string;
  pageUrl: string;
  imageUrl: string;
  links: DownloadMirror[];
  isCustom?: boolean;
  serial?: number;
  isBackup?: boolean;
  backedUpAt?: string;
  isPremium?: boolean;
  price?: number;
  currency?: string;
  paymentNote?: string;
  mirrorCount?: number;
}

export interface BackupGameRecord extends Game {
  serial: number;
  isBackup: true;
  description: string;
  genre: string;
  developer: string;
  publisher: string;
  releaseYear: string;
  mode: string;
  highlights: string[];
  minSpecs: SystemSpecs;
  recSpecs: SystemSpecs;
  verifiedOnline: boolean;
  sources: DetailSource[];
  backedUpAt: string;
}

export type SortOption =
  | 'latest'
  | 'oldest'
  | 'title-asc'
  | 'title-desc'
  | 'size-desc'
  | 'size-asc'
  | 'mirrors-desc';

export type SizeFilter = 'all' | 'under-2' | '2-15' | '15-50' | '50-plus';

export type ActiveTab = 'games' | 'top' | 'online' | 'collections' | 'saved' | 'request';

export interface CollectionGroup {
  id: string;
  name: string;
  keywords: string[];
  description: string;
  games: Game[];
  totalSizeGB: number;
}

export interface GameRequest {
  id: string;
  title: string;
  platform: string;
  note: string;
  createdAt: string;
}
