import React, { useEffect, useState } from 'react';
import { Check, HardDrive, History, Mail, Radio, Search, Shield, Sliders, X } from 'lucide-react';
import type { AdminDashboardData, RequestAdminDialogFn } from './adminTypes';

export type MailConfigInput = {
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  mailRelayUrl?: string;
  mailRelaySecret?: string;
};

export type MailSendResult = { ok: boolean; message: string };
import type { AdminSystemFormController, SystemConfigUpdatePayload } from './useAdminSystemForm';
import {
  WorkspaceFloatingSaveBar,
  WorkspaceSectionHeader,
  WorkspaceSegmentedTabs,
} from '../ui/WorkspaceShell';
import { SystemBackupAndIntegrationsSection } from './system/SystemBackupAndIntegrationsSection';
import { SystemEmailSection } from './system/SystemEmailSection';
import { SystemGeneralSection } from './system/SystemGeneralSection';
import { SystemMediaSection } from './system/SystemMediaSection';
import { SystemRevisionsSection } from './system/SystemRevisionsSection';
import { SystemSecuritySection } from './system/SystemSecuritySection';

export type SystemSectionId =
  | 'all'
  | 'general'
  | 'security'
  | 'email'
  | 'media'
  | 'backup'
  | 'revisions';

export interface SystemFocusRequest {
  section: SystemSectionId;
  query?: string;
  nonce: number;
}

interface AdminSystemTabProps {
  adminData: AdminDashboardData | null;
  currentServerHost: string;
  form: AdminSystemFormController;
  autoRefreshSec: number;
  setAutoRefreshSec: (sec: number) => void;
  canEditSystem?: boolean;
  canManageBackups?: boolean;
  fetchAdminData: () => void;
  onSaveSystemConfig: (payload: SystemConfigUpdatePayload) => void;
  onCreateRegInvite: (maxUses?: number, expiresHours?: number) => void;
  onDeleteRegInvite: (code: string) => void;
  onBanIp: (ip: string, reason?: string, durationMinutes?: number) => void;
  onUnbanIp: (ip: string) => void;
  onExportFullBackup: () => void;
  onRestoreFullBackup: (bundle: unknown) => void;
  onTriggerBackupNow: () => void;
  onRestoreScheduledBackup: (filename: string) => void;
  onDeleteScheduledBackup: (filename: string) => void;
  onTestWebhook: () => void;
  onTestSmtp: (toEmail?: string, smtpConfig?: MailConfigInput) => Promise<MailSendResult>;
  onRequestDialog: RequestAdminDialogFn;
  onNotify: (type: 'success' | 'error', message: string) => void;
  focusRequest?: SystemFocusRequest | null;
}

export const AdminSystemTab: React.FC<AdminSystemTabProps> = ({
  adminData,
  currentServerHost,
  form,
  autoRefreshSec,
  setAutoRefreshSec,
  canEditSystem = true,
  canManageBackups = true,
  fetchAdminData,
  onSaveSystemConfig,
  onCreateRegInvite,
  onDeleteRegInvite,
  onBanIp,
  onUnbanIp,
  onExportFullBackup,
  onRestoreFullBackup,
  onTriggerBackupNow,
  onRestoreScheduledBackup,
  onDeleteScheduledBackup,
  onTestWebhook,
  onTestSmtp,
  onRequestDialog,
  onNotify,
  focusRequest,
}) => {
  const [section, setSection] = useState<SystemSectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!focusRequest) return;
    setSection(focusRequest.section);
    setSearchQuery(focusRequest.query || '');
  }, [focusRequest]);

  const { isSystemDirty, setIsSystemDirty, discardChanges, buildPayload, getConfigDiff } = form;
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const configDiff = getConfigDiff();

  const matchesKeywords = (sec: Exclude<SystemSectionId, 'all'>, kw: string) => {
    if (normalizedSearch) return kw.toLowerCase().includes(normalizedSearch);
    return section === 'all' || section === sec;
  };

  const handleSave = () => {
    if (!canEditSystem) {
      onNotify('error', 'Sistem yapılandırmasını kaydetmek için Süper Admin yetkisi gereklidir.');
      return;
    }
    onSaveSystemConfig(buildPayload());
    setIsSystemDirty(false);
  };

  return (
    <div className="space-y-5 w-full pb-12">
      <WorkspaceSectionHeader
        title="Sistem Yapılandırma & Güvenlik Politikası"
        description="Kayıt politikası, 2FA/IP engelleme, SMTP, LiveKit SFU/TURN, S3 yedekleme ve revizyon geçmişini yönetin."
        rightSlot={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ayarlarda ara (smtp, turn, ip...)"
              className="pl-8 pr-7 py-1.5 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-amber-400 w-56"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        }
      />

      <WorkspaceSegmentedTabs
        accent="amber"
        activeTab={normalizedSearch ? 'all' : section}
        onChange={(id: string) => {
          setSection(id as SystemSectionId);
          setSearchQuery('');
        }}
        tabs={[
          { id: 'general', label: 'Genel & Kayıt', icon: Sliders },
          { id: 'security', label: 'Güvenlik & IP', icon: Shield },
          { id: 'email', label: 'E-posta / SMTP', icon: Mail },
          { id: 'media', label: 'LiveKit & Medya', icon: Radio },
          { id: 'backup', label: 'Yedek & Webhook', icon: HardDrive },
          { id: 'revisions', label: 'Revizyonlar', icon: History },
          { id: 'all', label: 'Tümü' },
        ]}
      />

      {matchesKeywords(
        'general',
        'erişim kayıt davet bakiye cüzdan bakım slowmode mesaj upload giphy ai yenileme'
      ) && (
        <SystemGeneralSection
          adminData={adminData}
          form={form}
          autoRefreshSec={autoRefreshSec}
          setAutoRefreshSec={setAutoRefreshSec}
          fetchAdminData={fetchAdminData}
          onCreateRegInvite={onCreateRegInvite}
          onDeleteRegInvite={onDeleteRegInvite}
        />
      )}

      {matchesKeywords(
        'security',
        'güvenlik denetim skor brute force kilit harici link yasaklı kelime oauth steam github google ip ban'
      ) && (
        <SystemSecuritySection
          adminData={adminData}
          form={form}
          fetchAdminData={fetchAdminData}
          onBanIp={onBanIp}
          onUnbanIp={onUnbanIp}
        />
      )}

      {matchesKeywords('email', 'eposta e-posta doğrulama otp smtp port ssl mail relay test') && (
        <SystemEmailSection form={form} onTestSmtp={onTestSmtp} />
      )}

      {matchesKeywords('media', 'livekit sfu turn stun medya s3 r2 cdn offload test') && (
        <SystemMediaSection
          adminData={adminData}
          currentServerHost={currentServerHost}
          form={form}
          onNotify={onNotify}
        />
      )}

      {matchesKeywords(
        'backup',
        'otomatik yedek backup s3 r2 minio webhook bakım sqlite özet json geri yükle'
      ) && (
        <SystemBackupAndIntegrationsSection
          adminData={adminData}
          currentServerHost={currentServerHost}
          form={form}
          canManageBackups={canManageBackups}
          onExportFullBackup={onExportFullBackup}
          onRestoreFullBackup={onRestoreFullBackup}
          onTriggerBackupNow={onTriggerBackupNow}
          onRestoreScheduledBackup={onRestoreScheduledBackup}
          onDeleteScheduledBackup={onDeleteScheduledBackup}
          onTestWebhook={onTestWebhook}
          onRequestDialog={onRequestDialog}
          onNotify={onNotify}
        />
      )}

      {matchesKeywords('revisions', 'revizyon rollback geri al geçmiş diff') && (
        <SystemRevisionsSection
          currentServerHost={currentServerHost}
          canRollback={canEditSystem}
          onAfterRollback={fetchAdminData}
          onRequestDialog={onRequestDialog}
          onNotify={onNotify}
        />
      )}

      {canEditSystem && section !== 'revisions' && (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-teal-500 hover:brightness-110 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/20 transition flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Sistem Ayarlarını Kaydet</span>
          </button>
        </div>
      )}

      <WorkspaceFloatingSaveBar
        visible={isSystemDirty || configDiff.count > 0}
        changeCount={configDiff.count}
        diffs={configDiff.items}
        title="Kaydedilmemiş sistem değişiklikleri var"
        onReset={discardChanges}
        onSave={handleSave}
        saveLabel="Sistem Ayarlarını Kaydet"
        resetLabel="Vazgeç"
        readOnlyWarning={
          canEditSystem
            ? undefined
            : 'Salt-okunur yetki seviyesi: Sistem yapılandırmasını sadece Süper Admin kaydedebilir.'
        }
      />
    </div>
  );
};
