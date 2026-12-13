import React, { Suspense, lazy, useRef, useState } from 'react';
import {
  Bot,
  CalendarClock as ScheduledClockIcon,
  Check,
  ClipboardList as AuditClipboardIcon,
  Crown,
  FileJson,
  Lock,
  Radio,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sparkles as OnboardingSparklesIcon,
  Trash2,
  Users,
  Webhook,
  Workflow as AutomationWorkflowIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { isUserServerOwner } from '../utils/serverIdentity';
import type { Server, ServerCategory, ServerPermission, ServerRole } from '../types';
import { isImageAvatar, processUploadedImage } from './AvatarView';
import { appConfirm, appPrompt, appToast } from '../utils/appDialogs';
import { computeServerBoostSummary } from '../utils/serverBoosts';
import { t } from '../utils/i18n';
import { computeServerOverviewDiff, extractServerBaselineSnapshot } from '../utils/serverSettingsDiff';
import { WorkspaceFloatingSaveBar, WorkspaceShell, WorkspaceStatusBadge, type WorkspaceNavGroup } from './ui/WorkspaceShell';
import { SERVER_BANNER_THEMES, ServerSettingsOverviewTab } from './server/settings/ServerSettingsOverviewTab';
import { ServerSettingsSecurityTab, ServerSettingsVoiceTab } from './server/settings/ServerSettingsVoiceAndSecurityTabs';
import { ServerSettingsRolesTab } from './server/settings/ServerSettingsRolesTab';
import {
  ServerSettingsBackupTab,
  ServerSettingsDangerTab,
  ServerSettingsMembersTab,
  ServerSettingsWelcomeTab,
} from './server/settings/ServerSettingsMembersWelcomeBackupTabs';

const WebhooksTab = lazy(() => import('./server/WebhooksTab').then((m) => ({ default: m.WebhooksTab })));
const ServerAuditAndModTab = lazy(() => import('./server/ServerAuditAndModTab').then((m) => ({ default: m.ServerAuditAndModTab })));
const ServerOnboardingTab = lazy(() => import('./server/ServerOnboardingTab').then((m) => ({ default: m.ServerOnboardingTab })));
const ScheduledMessagesTab = lazy(() => import('./server/ScheduledMessagesTab').then((m) => ({ default: m.ScheduledMessagesTab })));
const AutomationAndBotsTab = lazy(() => import('./server/AutomationAndBotsTab').then((m) => ({ default: m.AutomationAndBotsTab })));
const ServerAutomationAndSnapshotTab = lazy(() => import('./server/ServerAutomationAndSnapshotTab').then((m) => ({ default: m.ServerAutomationAndSnapshotTab })));
const ServerVipStorePanel = lazy(() => import('./ServerVipStorePanel').then((m) => ({ default: m.ServerVipStorePanel })));

interface ServerSettingsModalProps {
  server: Server;
  onClose: () => void;
}

type ServerTabId =
  | 'overview'
  | 'voice'
  | 'security'
  | 'roles'
  | 'vip_store'
  | 'members'
  | 'welcome'
  | 'webhooks'
  | 'onboarding'
  | 'scheduled'
  | 'automation'
  | 'audit_mod'
  | 'snapshot_feeds'
  | 'backup'
  | 'danger';

export const ServerSettingsModal: React.FC<ServerSettingsModalProps> = ({ server, onClose }) => {
  const { currentUser, language } = useAuth();
  const {
    updateServerSettings, restoreServerBackup, createServerRole, updateServerRole, deleteServerRole,
    toggleMemberRole, kickServerMember, deleteServer, hasServerPermission, addServerEmoji, deleteServerEmoji, boostServer,
  } = useWorkspace();
  const boostSummary = computeServerBoostSummary(server);

  const [activeTab, setActiveTab] = useState<ServerTabId>('overview');
  const [name, setName] = useState(server.name);
  const [icon, setIcon] = useState(server.icon || '💬');
  const [bannerGradient, setBannerGradient] = useState(server.bannerGradient || SERVER_BANNER_THEMES[0].class);
  const [bannerImage, setBannerImage] = useState<string>(server.bannerImage || '');
  const [description, setDescription] = useState(server.description || '');
  const [isPublic, setIsPublic] = useState<boolean>(server.isPublic !== false);
  const [category, setCategory] = useState<ServerCategory>(server.category || 'community');
  const [tagsText, setTagsText] = useState<string>((server.tags || []).join(', '));
  const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);
  const iconFileInputRef = useRef<HTMLInputElement>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);
  const [systemChannelId, setSystemChannelId] = useState<string>(server.systemChannelId || '');
  const [defaultNotification, setDefaultNotification] = useState<'all' | 'mentions'>(server.defaultNotification || 'all');
  const [vanityCode, setVanityCode] = useState(server.vanityCode || '');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [welcomeEnabled, setWelcomeEnabled] = useState<boolean>(server.welcomeEnabled ?? true);
  const [welcomeChannelId, setWelcomeChannelId] = useState<string>(server.welcomeChannelId || (server.channels.find((c) => c.type === 'text')?.id || ''));
  const [welcomeMessage, setWelcomeMessage] = useState<string>(server.welcomeMessage || '🎉 **{user}** sunucumuza katıldı! Hoş geldin! 🚀');
  const [autoRoleId, setAutoRoleId] = useState<string>(server.autoRoleId || '');

  const [bitrateKbps, setBitrateKbps] = useState<number>(server.bitrateKbps || 128);
  const [sfuMode, setSfuMode] = useState<'auto' | 'p2p' | 'sfu'>(server.sfuMode || 'auto');
  const [afkChannelId, setAfkChannelId] = useState<string>(server.afkChannelId || '');
  const [afkTimeoutMinutes, setAfkTimeoutMinutes] = useState<number>(server.afkTimeoutMinutes || 15);
  const [voiceRegion, setVoiceRegion] = useState<string>(server.voiceRegion || 'tr-istanbul');

  const [verificationLevel, setVerificationLevel] = useState<'none' | 'low' | 'medium' | 'high'>(server.verificationLevel || 'low');
  const [autoModEnabled, setAutoModEnabled] = useState<boolean>(server.autoModEnabled ?? true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [selectedRoleId, setSelectedRoleId] = useState<string>(server.roles && server.roles.length > 0 ? server.roles[0].id : '');
  const selectedRole = server.roles?.find((r) => r.id === selectedRoleId) || server.roles?.[0];
  const [roleName, setRoleName] = useState(selectedRole?.name || '');
  const [roleColor, setRoleColor] = useState(selectedRole?.color || '#3b82f6');
  const [roleIcon, setRoleIcon] = useState(selectedRole?.icon || '');
  const [rolePerms, setRolePerms] = useState<ServerPermission[]>(selectedRole?.permissions || []);

  const handleSelectRole = (r: ServerRole) => {
    setSelectedRoleId(r.id);
    setRoleName(r.name);
    setRoleColor(r.color);
    setRoleIcon(r.icon || '');
    setRolePerms(r.permissions);
  };

  const [memberSearch, setMemberSearch] = useState('');
  const [navSearch, setNavSearch] = useState('');
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [draggingRoleId, setDraggingRoleId] = useState<string | null>(null);
  const [dragOverRoleId, setDragOverRoleId] = useState<string | null>(null);

  const baselineSnapshot = extractServerBaselineSnapshot(server, SERVER_BANNER_THEMES[0].class);
  const currentSnapshot = {
    name, icon, bannerGradient, bannerImage, description, isPublic, category,
    tags: tagsText.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6),
    systemChannelId, defaultNotification, vanityCode, welcomeEnabled, welcomeChannelId,
    welcomeMessage, autoRoleId, bitrateKbps, sfuMode, afkChannelId, afkTimeoutMinutes,
    voiceRegion, verificationLevel, autoModEnabled,
  };
  const overviewDiffs = computeServerOverviewDiff(baselineSnapshot, currentSnapshot);
  const isOverviewDirty = overviewDiffs.length > 0;

  const handleDiscardOverview = () => {
    setName(baselineSnapshot.name);
    setIcon(baselineSnapshot.icon);
    setBannerGradient(baselineSnapshot.bannerGradient);
    setBannerImage(baselineSnapshot.bannerImage);
    setDescription(baselineSnapshot.description);
    setIsPublic(baselineSnapshot.isPublic);
    setCategory(baselineSnapshot.category);
    setTagsText(baselineSnapshot.tags.join(', '));
    setSystemChannelId(baselineSnapshot.systemChannelId);
    setDefaultNotification(baselineSnapshot.defaultNotification);
    setVanityCode(baselineSnapshot.vanityCode);
    setWelcomeEnabled(baselineSnapshot.welcomeEnabled);
    setWelcomeChannelId(baselineSnapshot.welcomeChannelId);
    setWelcomeMessage(baselineSnapshot.welcomeMessage);
    setAutoRoleId(baselineSnapshot.autoRoleId);
    setBitrateKbps(baselineSnapshot.bitrateKbps);
    setSfuMode(baselineSnapshot.sfuMode);
    setAfkChannelId(baselineSnapshot.afkChannelId);
    setAfkTimeoutMinutes(baselineSnapshot.afkTimeoutMinutes);
    setVoiceRegion(baselineSnapshot.voiceRegion);
    setVerificationLevel(baselineSnapshot.verificationLevel);
    setAutoModEnabled(baselineSnapshot.autoModEnabled);
    setConfirmCloseOpen(false);
  };

  const handleRequestClose = () => {
    if (isOverviewDirty) setConfirmCloseOpen(true);
    else onClose();
  };

  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, true, handleRequestClose);

  const isOwner = isUserServerOwner(currentUser, server);
  const canManageServer = hasServerPermission('manage_server');
  const canManageRoles = hasServerPermission('manage_roles');
  const canKick = hasServerPermission('kick_members');

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaUploadError(null);
    const res = await processUploadedImage(file, { maxWidth: 512, maxHeight: 512, maxGifBytes: 1.5 * 1024 * 1024 });
    if (!res.ok) { setMediaUploadError(res.error); return; }
    setIcon(res.dataUrl);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaUploadError(null);
    const res = await processUploadedImage(file, { maxWidth: 960, maxHeight: 540, maxGifBytes: 2 * 1024 * 1024 });
    if (!res.ok) { setMediaUploadError(res.error); return; }
    setBannerImage(res.dataUrl);
  };

  const handleSaveSettings = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    updateServerSettings({
      serverId: server.id, name, icon, bannerGradient, bannerImage, description, isPublic, category,
      tags: tagsText.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6),
      systemChannelId: systemChannelId || null, defaultNotification, vanityCode: vanityCode.trim() || undefined,
      bitrateKbps, sfuMode, afkChannelId: afkChannelId || null, afkTimeoutMinutes, voiceRegion,
      verificationLevel, autoModEnabled, welcomeEnabled, welcomeChannelId: welcomeChannelId || null,
      welcomeMessage, autoRoleId: autoRoleId || null,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleCopyInvite = () => {
    const inviteUrl = `https://ses.yahyakemalokutan.com/c/${vanityCode.trim() || server.id}`;
    try { void navigator.clipboard?.writeText(inviteUrl)?.catch(() => {}); } catch { /* ignore */ }
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleExportBackup = () => {
    const backup = {
      version: 2, exportedAt: new Date().toISOString(), name: server.name, icon: server.icon, bannerGradient: server.bannerGradient,
      description: server.description, category: server.category, tags: server.tags, bitrateKbps: server.bitrateKbps,
      voiceRegion: server.voiceRegion, verificationLevel: server.verificationLevel, autoModEnabled: server.autoModEnabled,
      welcomeEnabled, welcomeChannelId, welcomeMessage, autoRoleId,
      categories: (server.categories || []).map((cat) => ({ id: cat.id, name: cat.name, position: cat.position })),
      channels: (server.channels || []).map((c) => ({
        name: c.name, type: c.type, categoryId: c.categoryId ?? null, position: c.position,
        topic: c.topic, bitrateKbps: c.bitrateKbps, userLimit: c.userLimit, isTempCreatorChannel: c.isTempCreatorChannel,
      })),
      roles: (server.roles || []).map((r) => ({ name: r.name, color: r.color, permissions: r.permissions, isDefault: r.isDefault })),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sunucu-yedek-${server.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (!json || typeof json !== 'object') { appToast('Geçersiz yedek dosyası!', 'error'); return; }
        if (await appConfirm({ title: 'Sunucu Yedeğini Uygula', message: `"${json.name || 'Bilinmeyen'}" adlı sunucu şablonu/yedeği uygulansın mı? Mevcut kanallar ve ayarlar güncellenecektir.`, confirmLabel: 'Uygula' })) {
          restoreServerBackup(server.id, json);
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 3000);
        }
      } catch {
        appToast('Yedek dosyası okunamadı veya JSON formatı hatalı.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateNewRole = () => {
    createServerRole({ serverId: server.id, name: 'Yeni Rol', color: '#3b82f6', icon: '⭐', permissions: ['send_messages', 'attach_files', 'connect_voice', 'speak_voice'] });
  };

  const handleSaveRole = () => {
    if (!selectedRole) return;
    updateServerRole({ serverId: server.id, roleId: selectedRole.id, name: roleName, color: roleColor, icon: roleIcon.trim() || undefined, permissions: rolePerms });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleDeleteRole = async (rId: string) => {
    if (await appConfirm({ title: 'Rolü Sil', message: 'Bu rolü silmek istediğinize emin misiniz?', danger: true, confirmLabel: 'Sil' })) {
      deleteServerRole(server.id, rId);
      const remaining = server.roles.filter((r) => r.id !== rId);
      if (remaining.length > 0) handleSelectRole(remaining[0]);
    }
  };

  const togglePermission = (perm: ServerPermission) => {
    setRolePerms(rolePerms.includes(perm) ? rolePerms.filter((p) => p !== perm) : [...rolePerms, perm]);
  };

  const handleDeleteServerConfirm = async () => {
    const confirmName = await appPrompt({
      title: 'Sunucuyu Sil',
      message: `DİKKAT: Sunucuyu tamamen silmek üzeresiniz!\nOnaylamak için lütfen sunucu adını ("${server.name}") birebir yazın:`,
      placeholder: server.name,
      confirmLabel: 'Kalıcı Olarak Sil',
    });
    if (confirmName === server.name) { deleteServer(server.id); onClose(); }
    else if (confirmName !== null) appToast('Sunucu adı eşleşmedi, silme işlemi iptal edildi.', 'warning');
  };

  const handleRoleReorderDrop = (targetRoleId: string) => {
    if (!canManageRoles || !draggingRoleId || draggingRoleId === targetRoleId) { setDraggingRoleId(null); setDragOverRoleId(null); return; }
    const nonDefaultRoles = (server.roles || []).filter((r) => !r.isDefault && r.id !== 'role-owner').sort((a, b) => a.position - b.position);
    const fromIdx = nonDefaultRoles.findIndex((r) => r.id === draggingRoleId);
    const toIdx = nonDefaultRoles.findIndex((r) => r.id === targetRoleId);
    if (fromIdx === -1 || toIdx === -1) { setDraggingRoleId(null); setDragOverRoleId(null); return; }
    const reordered = [...nonDefaultRoles];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    reordered.forEach((role, idx) => {
      const nextPos = idx + 1;
      if (role.position !== nextPos) {
        updateServerRole({ serverId: server.id, roleId: role.id, name: role.name, color: role.color, icon: role.icon, permissions: role.permissions, position: nextPos });
      }
    });
    setDraggingRoleId(null);
    setDragOverRoleId(null);
  };

  const tabTitles: Record<ServerTabId, string> = {
    overview: 'Genel Bakış & Tema', voice: 'Ses Kalitesi & WebRTC', roles: 'Roller & Yetkiler',
    vip_store: 'VIP Roller & Gelir', members: 'Üye Yönetimi', welcome: 'Karşılama & Auto-Rol',
    onboarding: t(language, 'serverOnboarding'), security: 'Güvenlik & Anti-Raid', audit_mod: t(language, 'serverAuditLog'),
    automation: t(language, 'automationRules'), scheduled: t(language, 'scheduledMessages'), webhooks: t(language, 'tabWebhooks'),
    snapshot_feeds: 'Yedekleme, Snapshot & RSS', backup: 'Yedek & Şablon', danger: 'Tehlikeli Bölge',
  };

  const allNavGroups: Array<{ title: string; items: Array<WorkspaceNavGroup['items'][number] & { keywords: string }> }> = [
    {
      title: 'Sunucu Kimliği & Ses',
      items: [
        { id: 'overview', label: 'Genel Bakış & Tema', icon: Settings, keywords: 'genel bakış ad simge kapak banner keşfet kategori etiket davet vanity' },
        { id: 'voice', label: 'Ses Kalitesi & WebRTC', icon: Radio, badge: { text: `${bitrateKbps}k`, tone: 'emerald' }, keywords: 'ses bitrate opus sfu p2p afk bölge boost livekit' },
      ],
    },
    {
      title: 'Topluluk & Üyeler',
      items: [
        { id: 'roles', label: 'Roller & Yetkiler', icon: Shield, badge: { text: String(server.roles?.length || 0), tone: 'neutral' }, keywords: 'rol yetki izin hiyerarşi renk' },
        { id: 'vip_store', label: 'VIP Roller & Gelir', icon: Crown, keywords: 'vip ücretli rol creator payout gelir komisyon cüzdan' },
        { id: 'members', label: 'Üye Yönetimi', icon: Users, badge: { text: String(server.members?.length || 0), tone: 'neutral' }, keywords: 'üye at kick yasak rol ata davet' },
        { id: 'welcome', label: 'Karşılama & Auto-Rol', icon: Bot, keywords: 'karşılama hoş geldin otorol auto rol sistem mesajı' },
        { id: 'onboarding', label: t(language, 'serverOnboarding'), icon: OnboardingSparklesIcon, keywords: 'onboarding kurallar tarama karşılama doğrulama' },
      ],
    },
    {
      title: 'Güvenlik & Denetim',
      items: [
        { id: 'security', label: 'Güvenlik & Anti-Raid', icon: Lock, keywords: 'güvenlik anti raid moderasyon oto mod link doğrulama' },
        { id: 'audit_mod', label: t(language, 'serverAuditLog'), icon: AuditClipboardIcon, keywords: 'denetim günlüğü log mod kayıt' },
      ],
    },
    {
      title: 'Otomasyon, Yedek & Entegrasyon',
      items: [
        { id: 'automation', label: t(language, 'automationRules'), icon: AutomationWorkflowIcon, keywords: 'otomasyon kural bot tetikleyici' },
        { id: 'scheduled', label: t(language, 'scheduledMessages'), icon: ScheduledClockIcon, keywords: 'zamanlanmış mesaj hatırlatma tekrar' },
        { id: 'webhooks', label: t(language, 'tabWebhooks'), icon: Webhook, keywords: 'webhook discord github forgejo gitea entegrasyon' },
        { id: 'snapshot_feeds', label: 'Yedekleme, Snapshot & RSS', icon: FileJson, keywords: 'snapshot rss atom besleme zamanlama arşiv' },
        { id: 'backup', label: 'Yedek & Şablon', icon: FileJson, keywords: 'json yedek indir içe aktar geri yükle şablon' },
      ],
    },
  ];

  const normalizedNavQ = navSearch.trim().toLowerCase();
  const navGroups: WorkspaceNavGroup[] = allNavGroups
    .map((g) => ({
      title: g.title,
      items: normalizedNavQ ? g.items.filter((it) => it.label.toLowerCase().includes(normalizedNavQ) || it.keywords.toLowerCase().includes(normalizedNavQ)) : g.items,
    }))
    .filter((g) => g.items.length > 0);

  return (
    <WorkspaceShell
      modalRef={modalRef}
      ariaLabel={`${server.name} ${t(language, 'serverSettingsTitle')}`}
      accent="indigo"
      brandTitle={name || server.name}
      brandSubtitle={t(language, 'serverSettingsTitle')}
      brandIcon={
        <div className="w-9 h-9 rounded-2xl bg-white/10 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
          {isImageAvatar(icon) ? <img src={icon} alt={name} className="w-full h-full object-cover" /> : <span className="text-lg">{icon || '💬'}</span>}
        </div>
      }
      navGroups={navGroups}
      activeNavId={activeTab}
      onSelectNav={(id) => setActiveTab(id as ServerTabId)}
      sidebarTopSlot={
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => {
              const val = e.target.value;
              setNavSearch(val);
              const q = val.trim().toLowerCase();
              if (q) {
                const hit = allNavGroups.flatMap((g) => g.items).find((it) => it.label.toLowerCase().includes(q) || it.keywords.toLowerCase().includes(q));
                if (hit) setActiveTab(hit.id as ServerTabId);
              }
            }}
            placeholder="Sunucu ayarı ara..."
            className="w-full pl-8 pr-7 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white placeholder:text-white/35 outline-none focus:border-indigo-400"
          />
          {navSearch && (
            <button type="button" onClick={() => setNavSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white" aria-label="Aramayı temizle">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      }
      sidebarFooterSlot={
        isOwner ? (
          <button
            type="button"
            onClick={() => setActiveTab('danger')}
            className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
              activeTab === 'danger' ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/30' : 'text-rose-400 hover:text-rose-200 hover:bg-rose-500/15 border border-rose-500/20'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>Sunucuyu Sil</span>
          </button>
        ) : undefined
      }
      breadcrumbs={[t(language, 'serverSettingsTitle'), tabTitles[activeTab]]}
      headerActionsSlot={
        <div className="flex items-center gap-2">
          {boostSummary.tier > 0 && <WorkspaceStatusBadge tone="amber" text={`Boost Seviye ${boostSummary.tier}`} />}
          {isOverviewDirty && <WorkspaceStatusBadge tone="amber" text={`${overviewDiffs.length} değişiklik`} />}
        </div>
      }
      topBannerSlot={
        confirmCloseOpen ? (
          <div className="px-5 py-3 bg-[#1b1710]/95 backdrop-blur-xl border-b border-amber-400/40 flex flex-wrap items-center justify-between gap-2 animate-fade-in">
            <span className="text-xs font-semibold text-amber-200 flex items-center gap-2">
              <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Kaydedilmemiş sunucu ayarları var. Kaydetmeden çıkmak istiyor musunuz?</span>
            </span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setConfirmCloseOpen(false)} className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition">{t(language, 'cancelAction')}</button>
              <button type="button" onClick={onClose} className="px-3 py-1 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-xs font-bold text-white transition">Kaydetmeden Çık</button>
            </div>
          </div>
        ) : undefined
      }
      floatingBarSlot={
        <WorkspaceFloatingSaveBar
          visible={isOverviewDirty}
          changeCount={overviewDiffs.length}
          diffs={overviewDiffs}
          title="Kaydedilmemiş sunucu değişiklikleri var"
          onReset={handleDiscardOverview}
          onSave={() => handleSaveSettings()}
          saveLabel={t(language, 'saveChanges')}
          resetLabel="Geri Al"
        />
      }
      onClose={handleRequestClose}
    >
      <div className="space-y-6">
        {saveSuccess && (
          <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-fade-in shadow-lg">
            <Check className="w-4 h-4 shrink-0" />
            <span>Sunucu ayarları ve ses iletim parametreleri başarıyla güncellendi!</span>
          </div>
        )}

        {activeTab === 'overview' && (
          <ServerSettingsOverviewTab
            server={server}
            canManageServer={canManageServer}
            walletBalance={currentUser?.walletBalance ?? 0}
            boostSummary={boostSummary}
            name={name} setName={setName}
            icon={icon} setIcon={setIcon}
            bannerGradient={bannerGradient} setBannerGradient={setBannerGradient}
            bannerImage={bannerImage} setBannerImage={setBannerImage}
            description={description} setDescription={setDescription}
            isPublic={isPublic} setIsPublic={setIsPublic}
            category={category} setCategory={setCategory}
            tagsText={tagsText} setTagsText={setTagsText}
            mediaUploadError={mediaUploadError}
            iconFileInputRef={iconFileInputRef}
            bannerFileInputRef={bannerFileInputRef}
            onIconUpload={handleIconUpload}
            onBannerUpload={handleBannerUpload}
            vanityCode={vanityCode} setVanityCode={setVanityCode}
            copiedInvite={copiedInvite}
            onCopyInvite={handleCopyInvite}
            systemChannelId={systemChannelId} setSystemChannelId={setSystemChannelId}
            defaultNotification={defaultNotification} setDefaultNotification={setDefaultNotification}
            onSaveSettings={handleSaveSettings}
            onBoostServer={boostServer}
            onAddServerEmoji={addServerEmoji}
            onDeleteServerEmoji={deleteServerEmoji}
          />
        )}

        {activeTab === 'voice' && (
          <ServerSettingsVoiceTab
            server={server}
            canManageServer={canManageServer}
            bitrateKbps={bitrateKbps} setBitrateKbps={setBitrateKbps}
            sfuMode={sfuMode} setSfuMode={setSfuMode}
            afkChannelId={afkChannelId} setAfkChannelId={setAfkChannelId}
            afkTimeoutMinutes={afkTimeoutMinutes} setAfkTimeoutMinutes={setAfkTimeoutMinutes}
            voiceRegion={voiceRegion} setVoiceRegion={setVoiceRegion}
            onSaveSettings={() => handleSaveSettings()}
          />
        )}

        {activeTab === 'security' && (
          <ServerSettingsSecurityTab
            canManageServer={canManageServer}
            verificationLevel={verificationLevel} setVerificationLevel={setVerificationLevel}
            autoModEnabled={autoModEnabled} setAutoModEnabled={setAutoModEnabled}
            onSaveSettings={() => handleSaveSettings()}
          />
        )}

        {activeTab === 'roles' && (
          <ServerSettingsRolesTab
            server={server}
            canManageRoles={canManageRoles}
            selectedRole={selectedRole}
            selectedRoleId={selectedRoleId}
            roleName={roleName} setRoleName={setRoleName}
            roleColor={roleColor} setRoleColor={setRoleColor}
            roleIcon={roleIcon} setRoleIcon={setRoleIcon}
            rolePerms={rolePerms}
            draggingRoleId={draggingRoleId} setDraggingRoleId={setDraggingRoleId}
            dragOverRoleId={dragOverRoleId} setDragOverRoleId={setDragOverRoleId}
            onSelectRole={handleSelectRole}
            onCreateNewRole={handleCreateNewRole}
            onSaveRole={handleSaveRole}
            onDeleteRole={handleDeleteRole}
            onTogglePermission={togglePermission}
            onRoleReorderDrop={handleRoleReorderDrop}
          />
        )}

        {activeTab === 'members' && (
          <ServerSettingsMembersTab
            server={server}
            currentUser={currentUser}
            memberSearch={memberSearch} setMemberSearch={setMemberSearch}
            canManageRoles={canManageRoles}
            canKick={canKick}
            onToggleMemberRole={toggleMemberRole}
            onKickMember={kickServerMember}
          />
        )}

        {activeTab === 'welcome' && (
          <ServerSettingsWelcomeTab
            server={server}
            canManageServer={canManageServer}
            welcomeEnabled={welcomeEnabled} setWelcomeEnabled={setWelcomeEnabled}
            welcomeChannelId={welcomeChannelId} setWelcomeChannelId={setWelcomeChannelId}
            welcomeMessage={welcomeMessage} setWelcomeMessage={setWelcomeMessage}
            autoRoleId={autoRoleId} setAutoRoleId={setAutoRoleId}
            onSaveSettings={handleSaveSettings}
          />
        )}

        {activeTab === 'webhooks' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><WebhooksTab server={server} canManage={canManageServer || hasServerPermission('manage_channels')} /></Suspense>}
        {activeTab === 'onboarding' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><ServerOnboardingTab server={server} canManageServer={canManageServer} /></Suspense>}
        {activeTab === 'scheduled' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><ScheduledMessagesTab server={server} canManage={canManageServer || hasServerPermission('manage_channels')} /></Suspense>}
        {activeTab === 'automation' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><AutomationAndBotsTab server={server} canManageServer={canManageServer} /></Suspense>}
        {activeTab === 'audit_mod' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><ServerAuditAndModTab server={server} canModerate={canManageServer || hasServerPermission('kick_members') || hasServerPermission('ban_members')} /></Suspense>}
        {activeTab === 'snapshot_feeds' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><ServerAutomationAndSnapshotTab server={server} canManage={canManageServer} /></Suspense>}
        {activeTab === 'vip_store' && <Suspense fallback={<div className="text-xs text-white/40 py-8">Yükleniyor...</div>}><ServerVipStorePanel server={server} canManage={canManageServer || isOwner} /></Suspense>}

        {activeTab === 'backup' && <ServerSettingsBackupTab server={server} canManageServer={canManageServer} onExportBackup={handleExportBackup} onImportBackup={handleImportBackup} />}
        {activeTab === 'danger' && isOwner && <ServerSettingsDangerTab onDeleteServer={handleDeleteServerConfirm} />}
      </div>
    </WorkspaceShell>
  );
};
