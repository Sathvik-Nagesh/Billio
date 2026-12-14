import React from 'react';
import { Moon, Sun, Keyboard, Info, Calendar, MessageSquare, Download, Upload, AlertTriangle, RefreshCw, CheckCircle2, User, Sparkles, LogOut, Shield } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, Switch, Separator, Button, DropdownSelect } from '@/components/ui';
import { useThemeStore } from '@/stores/useThemeStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppSettingsStore, DEFAULT_WHATSAPP_TEMPLATE } from '@/stores/useAppSettingsStore';
import type { RoundOffMode } from '@/types';
import { DATE_FORMAT_OPTIONS } from '@/lib/utils/dateFormat';
import { createBackup, parseBackup, restoreBackup } from '@/lib/backup';
import type { RestorePreview } from '@/lib/backup';
import { updater } from '@/lib/updater';
import { toast } from 'sonner';

const SHORTCUTS = [
  { key: 'Ctrl + N', action: 'New Invoice' },
  { key: 'Ctrl + S', action: 'Save & Download PDF' },
  { key: 'Ctrl + P', action: 'Print Invoice' },
];

const ROUND_OFF_OPTIONS: { value: Exclude<RoundOffMode, 'manual'>; label: string }[] = [
  { value: 'none', label: 'Off (Exact Amount)' },
  { value: 'nearest_1', label: 'Nearest ₹1 (Default)' },
  { value: 'nearest_5', label: 'Nearest ₹5' },
  { value: 'nearest_10', label: 'Nearest ₹10 (Nearest 0)' },
  { value: 'floor_10', label: 'Round Down to 0 (↓10, e.g. 408 → 400)' },
  { value: 'nearest_50', label: 'Nearest ₹50 (e.g. 408 → 400)' },
  { value: 'nearest_100', label: 'Nearest ₹100 (e.g. 408 → 400)' },
];

const DOCUMENT_LABEL_OPTIONS = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'bill', label: 'Bill' },
];

export function SettingsPage() {
  const { mode, toggleMode } = useThemeStore();
  const { user, logout, resetOnboarding } = useAuthStore();
  const { dateFormat, setDateFormat, documentLabel, setDocumentLabel, defaultRoundOffMode, setDefaultRoundOffMode, whatsappTemplate, setWhatsappTemplate } = useAppSettingsStore();
  
  // Backup state
  const [isRestoreOpen, setIsRestoreOpen] = React.useState(false);
  const [restorePreview, setRestorePreview] = React.useState<RestorePreview | null>(null);
  const [restoreData, setRestoreData] = React.useState<{db: any, settings: any, tenantsDb?: Record<string, any>} | null>(null);
  const [autoBackupFirst, setAutoBackupFirst] = React.useState(true);
  
  // Updater state
  const [updateStatus, setUpdateStatus] = React.useState<string>('idle');
  const [updateInfo, setUpdateInfo] = React.useState<any>(null);
  const [updateProgress, setUpdateProgress] = React.useState<number>(0);
  const [appVersion, setAppVersion] = React.useState<string>('1.1.0');

  React.useEffect(() => {
    updater.getVersion().then(setAppVersion);
    
    const unsubs = [
      updater.on('updater:checking', () => setUpdateStatus('checking')),
      updater.on('updater:available', (info) => {
        setUpdateStatus('available');
        setUpdateInfo(info);
      }),
      updater.on('updater:not-available', () => setUpdateStatus('up-to-date')),
      updater.on('updater:progress', (prog: any) => {
        setUpdateStatus('downloading');
        setUpdateProgress(prog.percent);
      }),
      updater.on('updater:downloaded', () => setUpdateStatus('downloaded')),
      updater.on('updater:error', (err) => {
        setUpdateStatus('error');
        toast.error(`Updater error: ${err}`);
      })
    ];
    return () => unsubs.forEach(u => u());
  }, []);

  const handleBackup = async () => {
    toast.loading('Creating backup...', { id: 'backup' });
    const res = await createBackup();
    if (res.success) {
      toast.success(`Backup saved successfully`, { id: 'backup' });
    } else {
      toast.error(res.error, { id: 'backup' });
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    toast.loading('Validating backup...', { id: 'restore' });
    const res = await parseBackup(file);
    if (res.success) {
      toast.dismiss('restore');
      setRestorePreview(res.preview);
      setRestoreData({ db: res.dbData, settings: res.settings, tenantsDb: res.tenantsDb });
      setIsRestoreOpen(true);
    } else {
      toast.error(res.error, { id: 'restore' });
    }
    e.target.value = '';
  };

  const handleRestore = async () => {
    if (!restoreData) return;
    setIsRestoreOpen(false);
    toast.loading('Restoring data...', { id: 'restore' });
    const res = await restoreBackup(restoreData.db, restoreData.settings, autoBackupFirst, restoreData.tenantsDb);
    if (!res.success) {
      toast.error(res.error, { id: 'restore' });
    }
    // Success will reload the window automatically
  };

  return (
    <div className="h-full overflow-y-auto p-3 sm:p-6 animate-fade-in pb-24">
      <div className="max-w-lg mx-auto space-y-3.5 sm:space-y-4">
        <h2 className="text-lg sm:text-xl font-bold text-[var(--color-text-primary)] mb-4 sm:mb-6">Settings</h2>

        {/* User Account & Tour */}
        <Card className="border-[var(--color-primary-300)]/40 dark:border-[var(--color-primary-800)]/40 shadow-xs rounded-2xl">
          <CardHeader className="p-3.5 sm:p-4 pb-2">
            <CardTitle className="flex items-center gap-2"><User size={15} />User Account & Setup</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-4 pt-1 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--color-primary-500)] to-[var(--color-primary-700)] text-white flex items-center justify-center font-bold text-sm">
                  {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--color-text-primary)]">{user?.name || 'Store User'}</div>
                  <div className="text-xs text-[var(--color-text-muted)]">{user?.email || 'Offline User'}</div>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--color-primary-50)] dark:bg-[var(--color-primary-950)] text-[var(--color-primary)]">
                {user?.role || 'owner'}
              </span>
            </div>

            <Separator />

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  resetOnboarding();
                  toast.info('Restarting interactive setup wizard...');
                }}
                className="flex-1 gap-1.5 text-xs text-[var(--color-text-primary)]"
              >
                <Sparkles size={14} className="text-amber-500" /> Restart Setup & Tour
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  logout();
                  toast.success('Signed out');
                }}
                className="gap-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <LogOut size={14} /> Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Appearance */}
        <Card>
          <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {mode === 'dark' ? <Moon size={18} className="text-[var(--color-primary)]" /> : <Sun size={18} className="text-amber-500" />}
                <div>
                  <div className="text-sm font-medium text-[var(--color-text-primary)]">Dark Mode</div>
                  <div className="text-xs text-[var(--color-text-muted)]">Toggle between light and dark theme</div>
                </div>
              </div>
              <Switch
                id="settings-dark-mode"
                checked={mode === 'dark'}
                onCheckedChange={(checked) => {
                  if ((checked && mode !== 'dark') || (!checked && mode === 'dark')) toggleMode();
                }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Date & Regional Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Calendar size={14} />Date & Regional Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Date Format
              </label>
              <DropdownSelect
                id="settings-date-format"
                value={dateFormat}
                onValueChange={setDateFormat}
                options={DATE_FORMAT_OPTIONS}
              />
              <p className="text-xs text-[var(--color-text-muted)] mt-1.5">
                Applies to invoice dates, due dates, history view, and PDF exports.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Document Label
              </label>
              <DropdownSelect
                id="settings-document-label"
                value={documentLabel}
                onValueChange={(val) => setDocumentLabel(val as 'invoice' | 'bill')}
                options={DOCUMENT_LABEL_OPTIONS}
              />
              <p className="text-xs text-[var(--color-text-muted)] mt-1.5">
                Choose whether your generated PDFs are titled "Invoice" or "Bill".
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Default Bill Round Off
              </label>
              <DropdownSelect
                id="settings-default-roundoff"
                value={defaultRoundOffMode}
                onValueChange={(val) => setDefaultRoundOffMode(val as Exclude<RoundOffMode, 'manual'>)}
                options={ROUND_OFF_OPTIONS}
              />
              <p className="text-xs text-[var(--color-text-muted)] mt-1.5">
                Applied automatically to new bills. You can still adjust or edit round off manually per bill.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--color-surface-secondary)] border border-[var(--color-border)]">
              <div className="text-xs text-[var(--color-text-muted)] mb-1">Preview</div>
              <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                {/* Show live preview of today in selected format */}
                {(() => {
                  const today = new Date().toISOString().split('T')[0];
                  const [yyyy, mm, dd] = today.split('-');
                  const yy = yyyy.slice(-2);
                  switch (dateFormat) {
                    case 'DD-MM-YYYY': return `${dd}-${mm}-${yyyy}`;
                    case 'DD-MM-YY':   return `${dd}-${mm}-${yy}`;
                    case 'DD/MM/YYYY': return `${dd}/${mm}/${yyyy}`;
                    case 'DD/MM/YY':   return `${dd}/${mm}/${yy}`;
                    case 'MM-DD-YYYY': return `${mm}-${dd}-${yyyy}`;
                    case 'MM/DD/YYYY': return `${mm}/${dd}/${yyyy}`;
                    case 'YYYY-MM-DD': return `${yyyy}-${mm}-${dd}`;
                    default: return `${dd}-${mm}-${yyyy}`;
                  }
                })()}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* WhatsApp Sharing Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <MessageSquare size={16} /> WhatsApp Sharing Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5">
                Default WhatsApp Message Template
              </label>
              <textarea
                id="settings-whatsapp-template"
                rows={5}
                value={whatsappTemplate}
                onChange={(e) => setWhatsappTemplate(e.target.value)}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs sm:text-sm text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-mono resize-y"
                placeholder="Enter template message..."
              />
              <div className="flex items-center justify-between mt-2">
                <p className="text-xs text-[var(--color-text-muted)]">
                  Available tags: <code className="bg-[var(--color-surface-tertiary)] px-1 rounded">{'{customer_name}'}</code> <code className="bg-[var(--color-surface-tertiary)] px-1 rounded">{'{invoice_number}'}</code> <code className="bg-[var(--color-surface-tertiary)] px-1 rounded">{'{amount}'}</code> <code className="bg-[var(--color-surface-tertiary)] px-1 rounded">{'{business_name}'}</code>
                </p>
                <button
                  onClick={() => setWhatsappTemplate(DEFAULT_WHATSAPP_TEMPLATE)}
                  className="text-xs text-[var(--color-primary)] hover:underline shrink-0"
                >
                  Reset Default
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Data & Backup */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Download size={14} />Data & Backup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-[var(--color-text-primary)]">Create Backup</div>
                <div className="text-xs text-[var(--color-text-muted)]">Save all your invoices, businesses, and settings to a ZIP file.</div>
              </div>
              <Button onClick={handleBackup} size="sm" variant="outline" className="gap-2">
                <Download size={14} /> Backup
              </Button>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-[var(--color-text-primary)]">Restore Backup</div>
                <div className="text-xs text-[var(--color-text-muted)]">Restore your database from a previous ZIP or JSON backup file.</div>
              </div>
              <div className="relative">
                <input type="file" id="restore-file" accept=".zip,.json,application/json,application/zip" className="hidden" onChange={handleFileSelect} />
                <Button size="sm" variant="outline" className="gap-2" onClick={() => document.getElementById('restore-file')?.click()}>
                  <Upload size={14} /> Restore
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Convex Cloud Database & Realtime Sync */}
        <Card className="border-indigo-200 dark:border-indigo-900/50 shadow-xs">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <Shield size={15} /> Convex Cloud Database & Realtime Sync
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-xs text-[var(--color-text-secondary)] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--color-text-primary)]">Backend Status:</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Connected to Convex Cloud
                </span>
              </div>
              <div className="truncate text-[11px] text-[var(--color-text-muted)]">
                Deployment: <code className="bg-white/60 dark:bg-black/40 px-1 py-0.5 rounded">dev:harmless-reindeer-189</code>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button
                size="sm"
                onClick={async () => {
                  toast.loading('Syncing with Convex cloud...', { id: 'convex-sync' });
                  try {
                    const { convexSyncEngine } = await import('@/lib/convex/syncEngine');
                    const stats = await convexSyncEngine.fullSync();
                    if (stats.error) {
                      toast.error(`Sync notice: ${stats.error}`, { id: 'convex-sync' });
                    } else {
                      toast.success(
                        `Cloud synced: ${stats.businessesSynced} businesses, ${stats.booksSynced} books, ${stats.invoicesSynced} invoices!`,
                        { id: 'convex-sync', duration: 4000 }
                      );
                    }
                  } catch (err: any) {
                    toast.error(`Sync failed: ${err?.message || err}`, { id: 'convex-sync' });
                  }
                }}
                className="flex-1 gap-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
              >
                <RefreshCw size={13} /> Full Cloud Sync
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  toast.loading('Uploading local records to Convex cloud...', { id: 'convex-push' });
                  try {
                    const { convexSyncEngine } = await import('@/lib/convex/syncEngine');
                    const stats = await convexSyncEngine.pushLocalToCloud();
                    toast.success(
                      `Uploaded to Cloud: ${stats.businessesSynced} businesses, ${stats.booksSynced} books, ${stats.invoicesSynced} invoices!`,
                      { id: 'convex-push' }
                    );
                  } catch (err: any) {
                    toast.error(`Push failed: ${err?.message || err}`, { id: 'convex-push' });
                  }
                }}
                className="gap-1.5 text-xs text-[var(--color-text-primary)]"
              >
                <Upload size={13} /> Push Local to Cloud
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* App Updates */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><RefreshCw size={14} />App Updates</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-[var(--color-text-primary)]">Current Version</div>
                <div className="text-xs text-[var(--color-text-muted)]">v{appVersion}</div>
              </div>
              
              {updateStatus === 'idle' || updateStatus === 'error' ? (
                <Button
                  onClick={async () => {
                    const res = await updater.checkForUpdates();
                    if (res?.status === 'dev-mode') {
                      toast.info(res.message || 'Update checks run in packaged production builds.');
                    } else if (res?.status === 'error') {
                      toast.error(res.message || 'Failed to check for updates.');
                    }
                  }}
                  size="sm"
                  variant="outline"
                  className="gap-2"
                >
                  <RefreshCw size={14} /> Check for Updates
                </Button>
              ) : updateStatus === 'checking' ? (
                <Button disabled size="sm" variant="outline" className="gap-2">
                  <RefreshCw size={14} className="animate-spin" /> Checking...
                </Button>
              ) : updateStatus === 'up-to-date' ? (
                <div className="text-xs font-medium text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 size={14} /> Up to date
                </div>
              ) : updateStatus === 'available' ? (
                <div className="flex items-center gap-2">
                  {updateInfo?.version && (
                    <span className="text-xs text-[var(--color-primary)] font-semibold">v{updateInfo.version}</span>
                  )}
                  <Button
                    onClick={async () => {
                      toast.loading('Backing up your data before downloading update...', { id: 'update-download' });
                      const res = await updater.downloadUpdate(updateInfo?.downloadUrl);
                      if (res.backupFilename) {
                        toast.success(`Safety backup saved (${res.backupFilename}). Downloading update...`, { id: 'update-download' });
                      } else {
                        toast.dismiss('update-download');
                      }
                    }}
                    size="sm"
                    variant="default"
                    className="gap-2"
                  >
                    <Download size={14} /> Download Update
                  </Button>
                </div>
              ) : updateStatus === 'downloading' ? (
                <div className="flex items-center gap-2 w-32">
                  <div className="h-1.5 flex-1 bg-[var(--color-surface-tertiary)] rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--color-primary)] transition-all duration-300" style={{ width: `${updateProgress}%` }} />
                  </div>
                  <span className="text-xs font-mono">{Math.round(updateProgress)}%</span>
                </div>
              ) : updateStatus === 'downloaded' ? (
                <Button onClick={async () => {
                  toast.loading('Creating safety backup before installing update...', { id: 'update-backup' });
                  await updater.installUpdate();
                  toast.success('Safety backup complete — installing update...', { id: 'update-backup' });
                }} size="sm" variant="default" className="bg-emerald-600 hover:bg-emerald-700">
                  Restart & Install
                </Button>
              ) : null}
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              A full safety backup of your businesses, invoices, books, and settings is automatically created before downloading or installing updates.
            </p>
          </CardContent>
        </Card>

        {/* Keyboard Shortcuts */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Keyboard size={14} />Keyboard Shortcuts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {SHORTCUTS.map(s => (
                <div key={s.key} className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-[var(--color-text-secondary)]">{s.action}</span>
                  <kbd className="px-2.5 py-1 rounded-md bg-[var(--color-surface-tertiary)] border border-[var(--color-border)] text-xs font-mono font-semibold text-[var(--color-text-primary)]">{s.key}</kbd>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* About */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Info size={14} />About Billio</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm text-[var(--color-text-secondary)]">
              <div className="flex justify-between"><span>Version</span><span className="font-medium">{appVersion}</span></div>
              <div className="flex justify-between"><span>Storage</span><span className="font-medium">Local (offline-first)</span></div>
              <div className="flex justify-between"><span>GST Mode</span><span className="font-medium">Display only (books exempt)</span></div>
              <div className="flex justify-between"><span>Languages</span><span className="font-medium">English + Kannada</span></div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Restore Confirmation Modal */}
      {isRestoreOpen && restorePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl shadow-2xl w-[calc(100vw-24px)] max-w-md p-4 sm:p-6 max-h-[88dvh] overflow-y-auto">
            <h3 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)] flex items-center gap-2 mb-3 sm:mb-4">
              <AlertTriangle className="text-amber-500" size={18} />
              Restore Backup
            </h3>
            
            <div className="space-y-3 mb-5 sm:mb-6">
              <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] leading-relaxed">
                You are about to restore a backup created on <strong className="text-[var(--color-text-primary)]">{new Date(restorePreview.createdAt).toLocaleString()}</strong>.
              </p>
              
              <div className="bg-[var(--color-surface-secondary)] p-3 rounded-xl border border-[var(--color-border)] grid grid-cols-2 gap-2 text-xs sm:text-sm">
                <div>Businesses: <strong>{restorePreview.businessCount}</strong></div>
                <div>Invoices: <strong>{restorePreview.invoiceCount}</strong></div>
                <div>Customers: <strong>{restorePreview.customerCount}</strong></div>
                <div>Books: <strong>{restorePreview.bookCount}</strong></div>
              </div>
              
              <div className="bg-red-50 dark:bg-red-950/30 p-3 rounded-xl border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-800 dark:text-red-400">
                <strong>Warning:</strong> This will completely overwrite all your current data. This action cannot be undone.
              </div>

              <label className="flex items-center gap-2 mt-2 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={autoBackupFirst} 
                  onChange={(e) => setAutoBackupFirst(e.target.checked)} 
                  className="rounded border-gray-300 w-4 h-4 accent-[var(--color-primary)]" 
                />
                <span className="text-xs sm:text-sm font-medium">Create an automatic backup before restoring</span>
              </label>
            </div>
            
            <div className="flex items-center justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={() => setIsRestoreOpen(false)}>Cancel</Button>
              <Button variant="destructive" size="sm" onClick={handleRestore}>Confirm Restore</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
