import React, { useRef, useState } from 'react';
import { CloudUpload, Download, HardDriveUpload, RefreshCw, RotateCcw } from 'lucide-react';
import type { LegalDocumentId } from '../../data/legalDocuments';
import { useSocket } from '../../context/SocketContext';
import { appToast } from '../../utils/appDialogs';
import { authFetch } from '../../utils/authFetch';
import {
  applyPortableUserSettings,
  collectPortableUserSettings,
  resetSettingsCategoryDefaults,
  validateSettingsProfileImport,
} from '../../utils/settingsProfileBackup';
import { WorkspaceCard } from '../ui/WorkspaceShell';
import { SettingsAboutTab } from './SettingsAboutTab';

export interface SettingsAboutAndBackupTabProps {
  appVersion: string;
  isCheckingUpdate: boolean;
  onCheckUpdate: () => void;
  updateStatusMsg: string | null;
  updateProgress: { percent: number; downloadedMb: string; totalMb: string } | null;
  currentServerHost: string;
  preferredCodec: string;
  onOpenLegalDoc: (docId: LegalDocumentId) => void;
  highlightCardId?: string | null;
}

export const SettingsAboutAndBackupTab: React.FC<SettingsAboutAndBackupTabProps> = ({
  appVersion,
  isCheckingUpdate,
  onCheckUpdate,
  updateStatusMsg,
  updateProgress,
  currentServerHost,
  preferredCodec,
  onOpenLegalDoc,
  highlightCardId,
}) => {
  const { currentUser, isAuthenticated } = useSocket();
  const importRef = useRef<HTMLInputElement>(null);
  const [cloudBusy, setCloudBusy] = useState(false);

  const handleExportJson = () => {
    const backup = collectPortableUserSettings(window.localStorage, appVersion);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cakma-ayarlar-${currentUser?.username || 'profil'}-v${appVersion}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    appToast(`${Object.keys(backup.entries).length} ayar dışa aktarıldı.`, 'success');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const checked = validateSettingsProfileImport(parsed);
      if (!checked.ok) {
        appToast(checked.error, 'error');
        return;
      }
      const applied = applyPortableUserSettings(checked.backup, window.localStorage);
      appToast(`${applied} ayar içe aktarıldı! Değişikliklerin tam uygulanması için sayfa yenileniyor...`, 'success');
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      appToast('Yedek dosyası geçerli bir JSON değil.', 'error');
    }
  };

  const handleCloudPush = async () => {
    if (!currentUser?.username || !isAuthenticated) {
      appToast('Bulut senkronizasyonu için oturum açmalısınız.', 'warning');
      return;
    }
    setCloudBusy(true);
    try {
      const backup = collectPortableUserSettings(window.localStorage, appVersion);
      const resp = await authFetch(
        currentServerHost,
        `/api/user-prefs/${encodeURIComponent(currentUser.username)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ settingsSnapshot: backup }),
        }
      );
      if (!resp.ok) {
        appToast('Bulut ayar yedeği kaydedilemedi.', 'error');
        return;
      }
      appToast(`Ayar profiliniz (${Object.keys(backup.entries).length} anahtar) buluta eşitlendi.`, 'success');
    } catch {
      appToast('Sunucuya bağlanılamadı.', 'error');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudPull = async () => {
    if (!currentUser?.username || !isAuthenticated) {
      appToast('Bulut senkronizasyonu için oturum açmalısınız.', 'warning');
      return;
    }
    setCloudBusy(true);
    try {
      const resp = await authFetch(
        currentServerHost,
        `/api/user-prefs/${encodeURIComponent(currentUser.username)}`
      );
      const data = await resp.json().catch(() => null);
      const rawSnapshot = data?.prefs?.settingsSnapshot;
      const checked = validateSettingsProfileImport(rawSnapshot);
      if (!checked.ok) {
        appToast('Bulutta kayıtlı geçerli bir ayar profili bulunamadı.', 'warning');
        return;
      }
      const applied = applyPortableUserSettings(checked.backup, window.localStorage);
      appToast(`Buluttan ${applied} ayar indirildi. Sayfa yenileniyor...`, 'success');
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      appToast('Buluttan ayar alınamadı.', 'error');
    } finally {
      setCloudBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <WorkspaceCard
        cardId="settings-backup"
        highlighted={highlightCardId === 'settings-backup'}
        title="Taşınabilir Ayar Profili & Bulut Yedeği"
        subtitle="Tema, erişilebilirlik, ses/DSP, kısayollar ve bildirim tercihlerinizi JSON olarak yedekleyin veya hesabınıza eşitleyin (token ve gizli anahtarlar dahil edilmez)."
        icon={<CloudUpload className="w-4 h-4 text-sky-400" />}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ayarları Dışa Aktar (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition"
          >
            <HardDriveUpload className="w-3.5 h-3.5" />
            <span>JSON&apos;dan İçe Aktar</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleImportJson(f);
            }}
          />

          <button
            type="button"
            disabled={cloudBusy}
            onClick={() => void handleCloudPush()}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>Buluta Kaydet</span>
          </button>

          <button
            type="button"
            disabled={cloudBusy}
            onClick={() => void handleCloudPull()}
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-xs font-semibold text-sky-200 flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
            <span>Buluttan Geri Yükle</span>
          </button>

          <button
            type="button"
            onClick={() => {
              resetSettingsCategoryDefaults('appearance', window.localStorage);
              resetSettingsCategoryDefaults('audio', window.localStorage);
              resetSettingsCategoryDefaults('video', window.localStorage);
              resetSettingsCategoryDefaults('gaming', window.localStorage);
              resetSettingsCategoryDefaults('comms', window.localStorage);
              appToast('Tüm tercihler varsayılana sıfırlandı. Yenileniyor...', 'success');
              window.setTimeout(() => window.location.reload(), 800);
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition ml-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tüm Ayarları Sıfırla</span>
          </button>
        </div>
      </WorkspaceCard>

      <SettingsAboutTab
        appVersion={appVersion}
        isCheckingUpdate={isCheckingUpdate}
        onCheckUpdate={onCheckUpdate}
        updateStatusMsg={updateStatusMsg}
        updateProgress={updateProgress}
        currentServerHost={currentServerHost}
        preferredCodec={preferredCodec}
        onOpenLegalDoc={onOpenLegalDoc}
      />
    </div>
  );
};
