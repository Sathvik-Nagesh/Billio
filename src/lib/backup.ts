/**
 * Backup & Restore engine for Billio.
 *
 * Backup format: Billio_Backup_YYYY-MM-DD.zip
 * Contents:
 *   backup_manifest.json  — version, metadata, counts
 *   db.json               — active tenant localStorage DB dump
 *   tenants_db.json       — all tenant localStorage DB dumps (multi-tenant safe)
 *   settings.json         — all persisted Zustand & auth/tenant stores
 */

import { db } from './db';

const BASE_DB_KEY = 'billio_db';
const ACTIVE_TENANT_KEY = 'billio_active_tenant_id';
const SETTINGS_KEYS = [
  'billio-theme',
  'billio-app-settings',
  'billio-app-state',
  'billio-auth-storage',
  'billio-tour-storage',
  'billio_active_tenant_id',
  'billio_convex_last_sync',
];

const BACKUP_VERSION = 2;
const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.27';

function getActiveDbKey(): string {
  const tenantId = db.getTenantId();
  if (!tenantId || tenantId === 'default' || tenantId === 'tenant_default') {
    return BASE_DB_KEY;
  }
  return `${BASE_DB_KEY}_${tenantId}`;
}

function getElectronIpc() {
  try {
    if (typeof window !== 'undefined' && typeof (window as any).require === 'function') {
      const { ipcRenderer } = (window as any).require('electron');
      return ipcRenderer;
    }
  } catch {
    // Not in Electron
  }
  return null;
}

export interface BackupManifest {
  version: number;
  appVersion: string;
  createdAt: string;
  reason?: string;
  activeTenantId?: string;
  businessCount: number;
  invoiceCount: number;
  customerCount: number;
  bookCount: number;
}

export interface RestorePreview {
  manifest: BackupManifest;
  businessCount: number;
  invoiceCount: number;
  customerCount: number;
  bookCount: number;
  createdAt: string;
}

async function buildBackupArchive(reason?: string): Promise<{
  zipBytes: Uint8Array;
  blob: Blob;
  manifest: BackupManifest;
}> {
  // Flush any pending 50ms batched writes to localStorage first
  db.flush();

  const activeDbKey = getActiveDbKey();
  const rawActiveDb = localStorage.getItem(activeDbKey);
  const activeDbData = rawActiveDb ? JSON.parse(rawActiveDb) : {};

  // Collect all tenant DB keys in localStorage
  const allDatabases: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k === BASE_DB_KEY || k.startsWith(`${BASE_DB_KEY}_`))) {
      const val = localStorage.getItem(k);
      if (val) {
        try {
          allDatabases[k] = JSON.parse(val);
        } catch {
          // skip corrupt entry
        }
      }
    }
  }

  // Aggregate counts across all tenant databases (or active if only one)
  let businessCount = Array.isArray(activeDbData.businesses) ? activeDbData.businesses.length : 0;
  let invoiceCount = Array.isArray(activeDbData.invoices) ? activeDbData.invoices.length : 0;
  let customerCount = Array.isArray(activeDbData.customers) ? activeDbData.customers.length : 0;
  let bookCount = Array.isArray(activeDbData.books) ? activeDbData.books.length : 0;

  if (businessCount === 0 && invoiceCount === 0) {
    for (const tenantDb of Object.values(allDatabases) as any[]) {
      businessCount += Array.isArray(tenantDb?.businesses) ? tenantDb.businesses.length : 0;
      invoiceCount += Array.isArray(tenantDb?.invoices) ? tenantDb.invoices.length : 0;
      customerCount += Array.isArray(tenantDb?.customers) ? tenantDb.customers.length : 0;
      bookCount += Array.isArray(tenantDb?.books) ? tenantDb.books.length : 0;
    }
  }

  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    ...(reason ? { reason } : {}),
    activeTenantId: db.getTenantId(),
    businessCount,
    invoiceCount,
    customerCount,
    bookCount,
  };

  // Read all settings & auth/tenant keys
  const settings: Record<string, string> = {};
  for (const key of SETTINGS_KEYS) {
    const val = localStorage.getItem(key);
    if (val !== null) settings[key] = val;
  }

  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  zip.file('backup_manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('db.json', JSON.stringify(activeDbData, null, 2));
  zip.file('tenants_db.json', JSON.stringify(allDatabases, null, 2));
  zip.file('settings.json', JSON.stringify(settings, null, 2));

  const zipBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const blob = new Blob([zipBytes.slice().buffer], { type: 'application/zip' });

  return { zipBytes, blob, manifest };
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ─── Create Backup (Manual Download) ──────────────────────────────────────────

export async function createBackup(): Promise<{ success: boolean; filename?: string; error?: string }> {
  try {
    const { blob } = await buildBackupArchive('manual');
    const today = new Date().toISOString().split('T')[0];
    const filename = `Billio_Backup_${today}.zip`;
    triggerBrowserDownload(blob, filename);
    return { success: true, filename };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Unknown error during backup.' };
  }
}

// ─── Create Pre-Update / Pre-Restore Automatic Safety Backup ──────────────────

export async function createAutoBackup(
  reason: 'pre-download' | 'pre-install' | 'pre-restore' = 'pre-download'
): Promise<{ success: boolean; filename?: string; savedPath?: string; error?: string }> {
  try {
    const { zipBytes, blob } = await buildBackupArchive(reason);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `Billio_AutoBackup_${reason}_${stamp}.zip`;

    const ipc = getElectronIpc();
    if (ipc) {
      const res = await ipc.invoke('save-auto-backup', {
        filename,
        data: Array.from(zipBytes),
      });
      if (res?.success) {
        return {
          success: true,
          filename,
          savedPath: res.downloadsPath || res.userDataPath,
        };
      }
    }

    // Fallback for Browser / Android / PWA (or if IPC failed)
    triggerBrowserDownload(blob, filename);
    return { success: true, filename };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Unknown error during auto-backup.' };
  }
}

// ─── Parse & Validate Backup (ZIP or JSON) ──────────────────────────────────

export async function parseBackup(file: File): Promise<
  { success: true; preview: RestorePreview; dbData: any; settings: any; tenantsDb?: Record<string, any> } |
  { success: false; error: string }
> {
  try {
    const isJson = file.name.endsWith('.json') || file.type === 'application/json';

    if (isJson) {
      const text = await file.text();
      const parsed = JSON.parse(text);

      let dbData: any = {};
      let settings: any = {};

      if (parsed.db && typeof parsed.db === 'object') {
        dbData = parsed.db;
        settings = parsed.settings || {};
      } else if (parsed.businesses || parsed.invoices || parsed.books || parsed.customers) {
        dbData = parsed;
      } else if (Array.isArray(parsed)) {
        dbData = { books: parsed };
      } else {
        dbData = parsed;
      }

      const manifest: BackupManifest = {
        version: parsed.version || BACKUP_VERSION,
        appVersion: parsed.appVersion || APP_VERSION,
        createdAt: parsed.createdAt || new Date().toISOString(),
        businessCount: Array.isArray(dbData.businesses) ? dbData.businesses.length : 0,
        invoiceCount: Array.isArray(dbData.invoices) ? dbData.invoices.length : 0,
        customerCount: Array.isArray(dbData.customers) ? dbData.customers.length : 0,
        bookCount: Array.isArray(dbData.books) ? dbData.books.length : 0,
      };

      const preview: RestorePreview = {
        manifest,
        businessCount: manifest.businessCount,
        invoiceCount: manifest.invoiceCount,
        customerCount: manifest.customerCount,
        bookCount: manifest.bookCount,
        createdAt: manifest.createdAt,
      };

      return { success: true, preview, dbData, settings };
    }

    // Otherwise load as ZIP
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(file);

    const manifestFile = zip.file('backup_manifest.json');
    if (!manifestFile) {
      const dbFile = zip.file('db.json');
      if (dbFile) {
        const raw = await dbFile.async('string');
        const dbData = JSON.parse(raw);
        const settingsFile = zip.file('settings.json');
        const settings = settingsFile ? JSON.parse(await settingsFile.async('string')) : {};
        const tenantsFile = zip.file('tenants_db.json');
        const tenantsDb = tenantsFile ? JSON.parse(await tenantsFile.async('string')) : undefined;
        const manifest: BackupManifest = {
          version: BACKUP_VERSION,
          appVersion: APP_VERSION,
          createdAt: new Date().toISOString(),
          businessCount: Array.isArray(dbData.businesses) ? dbData.businesses.length : 0,
          invoiceCount: Array.isArray(dbData.invoices) ? dbData.invoices.length : 0,
          customerCount: Array.isArray(dbData.customers) ? dbData.customers.length : 0,
          bookCount: Array.isArray(dbData.books) ? dbData.books.length : 0,
        };
        const preview: RestorePreview = {
          manifest,
          businessCount: manifest.businessCount,
          invoiceCount: manifest.invoiceCount,
          customerCount: manifest.customerCount,
          bookCount: manifest.bookCount,
          createdAt: manifest.createdAt,
        };
        return { success: true, preview, dbData, settings, tenantsDb };
      }
      return { success: false, error: 'Invalid backup file: missing manifest or database.' };
    }

    const manifest: BackupManifest = JSON.parse(await manifestFile.async('string'));

    if (manifest.version > BACKUP_VERSION) {
      return {
        success: false,
        error: `This backup was created with a newer version of Billio (v${manifest.appVersion}). Please update the app first.`,
      };
    }

    const dbFile = zip.file('db.json');
    const settingsFile = zip.file('settings.json');
    const tenantsFile = zip.file('tenants_db.json');

    const dbData = dbFile ? JSON.parse(await dbFile.async('string')) : {};
    const settings = settingsFile ? JSON.parse(await settingsFile.async('string')) : {};
    const tenantsDb = tenantsFile ? JSON.parse(await tenantsFile.async('string')) : undefined;

    const preview: RestorePreview = {
      manifest,
      businessCount: manifest.businessCount,
      invoiceCount: manifest.invoiceCount,
      customerCount: manifest.customerCount,
      bookCount: manifest.bookCount,
      createdAt: manifest.createdAt,
    };

    return { success: true, preview, dbData, settings, tenantsDb };
  } catch (err: any) {
    return { success: false, error: `Failed to read backup file: ${err?.message ?? 'Unknown error'}` };
  }
}

// ─── Restore Backup ───────────────────────────────────────────────────────────

export async function restoreBackup(
  dbData: any,
  settings: any,
  autoBackupFirst = true,
  tenantsDb?: Record<string, any>
): Promise<{ success: boolean; error?: string }> {
  try {
    if (autoBackupFirst) {
      await createAutoBackup('pre-restore');
    }

    // Sync books into IndexedDB if available
    if (dbData && Array.isArray(dbData.books) && dbData.books.length > 0) {
      try {
        const { syncBooksToIndexedDB } = await import('./db/indexedDB');
        await syncBooksToIndexedDB(dbData.books);
      } catch (idxErr) {
        console.warn('Could not sync restored books to IndexedDB:', idxErr);
      }
    }

    // Restore settings stores first (including active tenant id if present)
    for (const [key, value] of Object.entries(settings || {})) {
      if (typeof value === 'string') {
        localStorage.setItem(key, value);
      } else if (value !== undefined && value !== null) {
        localStorage.setItem(key, JSON.stringify(value));
      }
    }

    const restoredTenantId = settings?.[ACTIVE_TENANT_KEY] || db.getTenantId();
    const targetDbKey =
      !restoredTenantId || restoredTenantId === 'default' || restoredTenantId === 'tenant_default'
        ? BASE_DB_KEY
        : `${BASE_DB_KEY}_${restoredTenantId}`;

    // Restore all tenant DBs if present, plus active dbData
    if (tenantsDb && typeof tenantsDb === 'object') {
      for (const [k, v] of Object.entries(tenantsDb)) {
        if (k === BASE_DB_KEY || k.startsWith(`${BASE_DB_KEY}_`)) {
          localStorage.setItem(k, JSON.stringify(v));
        }
      }
    }
    if (dbData && Object.keys(dbData).length > 0) {
      localStorage.setItem(targetDbKey, JSON.stringify(dbData));
    }

    window.location.reload();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Unknown error during restore.' };
  }
}
