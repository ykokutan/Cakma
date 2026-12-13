import React, { Suspense, lazy, useRef } from 'react';
import {
  Info,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Palette,
  Radio,
  Search,
  Settings as SettingsIcon,
  User as UserIcon,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useVoice } from '../context/VoiceContext';
import { useSocial } from '../context/SocialContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useMicVolumeLevel } from '../context/VoiceMetricsContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useSettingsModalState } from '../hooks/useSettingsModalState';
import { appToast } from '../utils/appDialogs';
import { DEFAULT_INTERACTIVE_OVERLAY_HOTKEY } from '../utils/gameDetectionRules';
import { t } from '../utils/i18n';
import { resetSettingsCategoryDefaults } from '../utils/settingsProfileBackup';
import { DEFAULT_CUSTOM_THEME } from '../utils/themeBuilder';
import { LegalDocumentsModal } from './LegalDocumentsModal';
import type { SettingsCategoryId } from './settings/settingsSearchIndex';
import { WorkspaceFloatingSaveBar, WorkspaceShell, type WorkspaceNavGroup } from './ui/WorkspaceShell';

const SettingsProfileTab = lazy(() => import('./settings/SettingsProfileTab').then((m) => ({ default: m.SettingsProfileTab })));
const SettingsSecurityTab = lazy(() => import('./settings/SettingsSecurityTab').then((m) => ({ default: m.SettingsSecurityTab })));
const SettingsAppearanceTab = lazy(() => import('./settings/SettingsAppearanceTab').then((m) => ({ default: m.SettingsAppearanceTab })));
const SettingsAudioStudioTab = lazy(() => import('./settings/SettingsAudioStudioTab').then((m) => ({ default: m.SettingsAudioStudioTab })));
const SettingsVideoTab = lazy(() => import('./settings/SettingsVideoTab').then((m) => ({ default: m.SettingsVideoTab })));
const SettingsGamingTab = lazy(() => import('./settings/SettingsGamingTab').then((m) => ({ default: m.SettingsGamingTab })));
const SettingsCommsTab = lazy(() => import('./settings/SettingsCommsTab').then((m) => ({ default: m.SettingsCommsTab })));
const SettingsAboutAndBackupTab = lazy(() => import('./settings/SettingsAboutAndBackupTab').then((m) => ({ default: m.SettingsAboutAndBackupTab })));

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { currentUser, logout, isAuthenticated, uiTheme, setUiTheme, currentServerHost, language, setLanguage } = useAuth();
  const { chatLayout, setChatLayout } = useChat();
  const {
    inputMode, setInputMode, pttKey, setPttKey, isSpeaking, pttReleaseDelayMs, setPttReleaseDelayMs,
    autoGameDnd, setAutoGameDnd, globalMuteShortcut, setGlobalMuteShortcut, globalDeafenShortcut, setGlobalDeafenShortcut,
    soundboardShortcut, setSoundboardShortcut, interactiveOverlayShortcut, setInteractiveOverlayShortcut,
    globalLoudnessNormalize, setGlobalLoudnessNormalize, noiseProfile, setNoiseProfile, voiceFxPreset, setVoiceFxPreset,
  } = useVoice();
  const { unblockUser } = useSocial();
  const {
    audioInputDevices, audioOutputDevices, selectedInputDeviceId, setSelectedInputDeviceId, selectedOutputDeviceId, setSelectedOutputDeviceId,
    noiseSuppression, setNoiseSuppression, echoCancellation, setEchoCancellation, autoGainControl, setAutoGainControl,
    studioAudioDsp, setStudioAudioDsp, aiNoiseSuppression, setAiNoiseSuppression, lowLatencyAudio, setLowLatencyAudio,
    inputSensitivity, setInputSensitivity, inputVolume, setInputVolume, outputVolume, setOutputVolume, isMicTesting, toggleMicTest,
    refreshAudioDevices, tsSoundEffectsEnabled, setTsSoundEffectsEnabled, soundPack, setSoundPack, pttBeepEnabled, setPttBeepEnabled,
    desktopNotificationsEnabled, setDesktopNotificationsEnabled, customTheme, setCustomTheme, chatFontSize, setChatFontSize,
    glassIntensity, setGlassIntensity, messageDensity, setMessageDensity, cornerStyle, setCornerStyle, bgPattern, setBgPattern,
    reduceMotion, setReduceMotion, overlayEnabled, setOverlayEnabled, overlayCorner, setOverlayCorner, overlayOpacity, setOverlayOpacity,
    ringtonePack, setRingtonePack, showLinkPreviews, setShowLinkPreviews, customSoundboard, addCustomSound, removeCustomSound,
    userNotes, setUserNote, reminders, removeReminder, detectedGame, refreshDetectedGame, updateProfileDetails, keywordAlerts, setKeywordAlerts,
    webcamBgMode, setWebcamBgMode,
  } = useWorkspace();
  const micVolumeLevel = useMicVolumeLevel();
  const st = useSettingsModalState();
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(modalRef, true, st.legalModalDoc ? undefined : onClose);

  const navGroups: WorkspaceNavGroup[] = [
    {
      title: t(language, 'userGroup'),
      items: [
        { id: 'profile', label: t(language, 'tabProfile'), icon: UserIcon, dirty: st.isProfileDirty },
        { id: 'security', label: t(language, 'tabSecurity'), icon: Lock },
        { id: 'appearance', label: t(language, 'tabAppearance'), icon: Palette },
      ],
    },
    {
      title: t(language, 'settingsMediaGamingGroup'),
      items: [
        {
          id: 'audio_studio',
          label: t(language, 'settingsAudioDspTab'),
          icon: Mic,
          children: [
            {
              id: 'voice_processing',
              label: t(language, 'tabVoiceProcessing'),
              active: st.category === 'audio_studio' && st.audioSubTab === 'voice_processing',
              onClick: () => { st.setCategory('audio_studio'); st.setAudioSubTab('voice_processing'); },
            },
          ],
        },
        { id: 'video', label: t(language, 'tabVideo'), icon: Video },
        {
          id: 'gaming',
          label: t(language, 'settingsGamingShortcutsTab'),
          icon: Radio,
          children: [
            {
              id: 'overlay',
              label: t(language, 'tabOverlay'),
              active: st.category === 'gaming' && st.gamingSubTab === 'overlay',
              onClick: () => { st.setCategory('gaming'); st.setGamingSubTab('overlay'); },
            },
            {
              id: 'keybindings',
              label: t(language, 'tabKeybindings'),
              active: st.category === 'gaming' && st.gamingSubTab === 'keybindings',
              onClick: () => { st.setCategory('gaming'); st.setGamingSubTab('keybindings'); },
            },
          ],
        },
      ],
    },
    {
      title: t(language, 'appGroup'),
      items: [
        {
          id: 'comms',
          label: t(language, 'settingsChatNotifTab'),
          icon: MessageSquare,
          badge: keywordAlerts.length > 0 ? { text: String(keywordAlerts.length), tone: 'amber' } : undefined,
        },
        { id: 'about', label: t(language, 'tabAbout'), icon: Info, badge: { text: `v${st.appVersion}`, tone: 'indigo' } },
      ],
    },
  ];

  const categoryTitles: Record<SettingsCategoryId, string> = {
    profile: t(language, 'tabProfile'),
    security: t(language, 'tabSecurity'),
    appearance: t(language, 'tabAppearance'),
    audio_studio: st.audioSubTab === 'voice_processing' ? t(language, 'tabVoiceProcessing') : t(language, 'settingsAudioDspTab'),
    video: t(language, 'tabVideo'),
    gaming: st.gamingSubTab === 'keybindings' ? t(language, 'tabKeybindings') : t(language, 'tabOverlay'),
    comms: t(language, 'settingsChatNotifTab'),
    about: t(language, 'tabAbout'),
  };

  return (
    <>
      <WorkspaceShell
        modalRef={modalRef}
        ariaLabel={t(language, 'settings')}
        accent="indigo"
        brandTitle={t(language, 'settings')}
        brandSubtitle={currentUser ? `@${currentUser.username}` : 'Spatial Glass 2.0'}
        brandIcon={
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/35 to-sky-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
            <SettingsIcon className="w-4 h-4 text-indigo-300" />
          </div>
        }
        navGroups={navGroups}
        activeNavId={st.category}
        onSelectNav={(id) => st.setCategory(id as SettingsCategoryId)}
        contentScrollRef={st.contentScrollRef}
        sidebarTopSlot={
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={st.settingsSearch}
              onChange={(e) => st.setSettingsSearch(e.target.value)}
              placeholder="Ayar ara (Passkey, DSP, HDR...)"
              className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-white/35 outline-none focus:border-indigo-400"
            />
            {st.settingsSearch && (
              <button type="button" onClick={() => st.setSettingsSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-white/45 hover:text-white" title={t(language, 'clearBtn')} aria-label={t(language, 'clearBtn')}>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {st.normalizedSearch && (
              <div className="mt-1.5 max-h-52 overflow-y-auto rounded-xl bg-[#0e1320]/98 border border-white/15 p-1 space-y-0.5 shadow-2xl">
                {st.filteredSearchMatches.length === 0 ? (
                  <div className="px-2 py-2 text-[11px] text-white/45 text-center">Eşleşen ayar bulunamadı</div>
                ) : (
                  st.filteredSearchMatches.map((item) => (
                    <button key={item.id} type="button" onClick={() => st.jumpToSearchEntry(item)} className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 text-[11px] text-white/85 hover:text-white transition flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{item.label}</span>
                      <span className="text-[9px] text-white/45 shrink-0">{item.categoryLabel}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        }
        sidebarFooterSlot={
          <div className="space-y-2.5">
            {isAuthenticated && (
              <button type="button" onClick={() => { logout(); onClose(); }} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30 transition">
                <LogOut className="w-3.5 h-3.5" />
                <span>Hesaptan Çıkış Yap</span>
              </button>
            )}
            <div className="text-[11px] text-white/35 px-1.5 flex items-center justify-between">
              <span className="font-semibold text-white/55">Studio Pro Audio</span>
              <span className="font-mono text-[10px]">48kHz Opus</span>
            </div>
          </div>
        }
        breadcrumbs={[t(language, 'settings'), categoryTitles[st.category]]}
        onClose={onClose}
        floatingBarSlot={
          <WorkspaceFloatingSaveBar
            visible={st.category === 'profile' && st.isProfileDirty}
            title="Profilinizde kaydedilmemiş değişiklikler var"
            onReset={st.handleResetProfileChanges}
            onSave={() => st.handleSaveProfile()}
            saveLabel={t(language, 'save')}
            resetLabel={t(language, 'cancelAction')}
          />
        }
      >
        <Suspense fallback={<div className="py-12 text-center text-xs text-white/50">Ayarlar yükleniyor...</div>}>
          {st.category === 'profile' && (
            <SettingsProfileTab
              language={language}
              currentUser={currentUser}
              username={st.username}
              setUsername={st.setUsername}
              avatar={st.avatar}
              setAvatar={st.setAvatar}
              avatarUrlInput={st.avatarUrlInput}
              setAvatarUrlInput={st.setAvatarUrlInput}
              profileStatus={st.profileStatus}
              setProfileStatus={st.setProfileStatus}
              profileStatusMessage={st.profileStatusMessage}
              setProfileStatusMessage={st.setProfileStatusMessage}
              profileBio={st.profileBio}
              setProfileBio={st.setProfileBio}
              profileBannerColor={st.profileBannerColor}
              setProfileBannerColor={st.setProfileBannerColor}
              profileBannerImage={st.profileBannerImage}
              setProfileBannerImage={st.setProfileBannerImage}
              bannerUrlInput={st.bannerUrlInput}
              setBannerUrlInput={st.setBannerUrlInput}
              profileUploadErr={st.profileUploadErr}
              setProfileUploadErr={st.setProfileUploadErr}
              idCopied={st.idCopied}
              setIdCopied={st.setIdCopied}
              savedSuccess={st.savedSuccess}
              onSaveProfile={st.handleSaveProfile}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'security' && (
            <SettingsSecurityTab
              subTab={st.securitySubTab}
              onChangeSubTab={st.setSecuritySubTab}
              currentUser={currentUser}
              isAuthenticated={isAuthenticated}
              twoFaSetup={st.twoFaSetup}
              twoFaQrDataUrl={st.twoFaQrDataUrl}
              twoFaCodeInput={st.twoFaCodeInput}
              setTwoFaCodeInput={st.setTwoFaCodeInput}
              twoFaDisablePassword={st.twoFaDisablePassword}
              setTwoFaDisablePassword={st.setTwoFaDisablePassword}
              twoFaDisableCode={st.twoFaDisableCode}
              setTwoFaDisableCode={st.setTwoFaDisableCode}
              twoFaBackupCodes={st.twoFaBackupCodes}
              twoFaStatusMsg={st.twoFaStatusMsg}
              twoFaLoading={st.twoFaLoading}
              onInit2fa={st.handleInit2fa}
              onVerifyEnable2fa={st.handleVerifyEnable2fa}
              onDisable2fa={st.handleDisable2fa}
              onCancel2faSetup={() => { st.setTwoFaSetup(null); st.setTwoFaQrDataUrl(null); }}
              qrApproveCode={st.qrApproveCode}
              setQrApproveCode={st.setQrApproveCode}
              qrApproveLoading={st.qrApproveLoading}
              qrApproveMsg={st.qrApproveMsg}
              onApproveQrDevice={st.handleApproveQrDevice}
              onUnblockUser={unblockUser}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'appearance' && (
            <SettingsAppearanceTab
              language={language}
              setLanguage={setLanguage}
              currentUser={currentUser}
              uiTheme={uiTheme}
              setUiTheme={setUiTheme}
              customTheme={customTheme}
              setCustomTheme={setCustomTheme}
              chatFontSize={chatFontSize}
              setChatFontSize={setChatFontSize}
              messageDensity={messageDensity}
              setMessageDensity={setMessageDensity}
              chatLayout={chatLayout}
              setChatLayout={setChatLayout}
              glassIntensity={glassIntensity}
              setGlassIntensity={setGlassIntensity}
              cornerStyle={cornerStyle}
              setCornerStyle={setCornerStyle}
              bgPattern={bgPattern}
              setBgPattern={setBgPattern}
              reduceMotion={reduceMotion}
              setReduceMotion={setReduceMotion}
              autostartEnabled={st.autostartEnabled}
              onToggleAutostart={st.handleToggleAutostart}
              closeToTrayEnabled={st.closeToTrayEnabled}
              onToggleCloseToTray={st.handleToggleCloseToTray}
              notifPermission={st.notifPermission}
              onRequestNotifPermission={st.requestNotificationPermission}
              pushRegStatus={st.pushRegStatus}
              onRegisterWebPush={st.handleRegisterWebPush}
              onResetAppearanceDefaults={() => {
                resetSettingsCategoryDefaults('appearance', window.localStorage);
                setUiTheme('vision-dark');
                setCustomTheme(DEFAULT_CUSTOM_THEME);
                setChatFontSize('base');
                setMessageDensity('cozy');
                setChatLayout('auto');
                setGlassIntensity('normal');
                setCornerStyle('rounded');
                setBgPattern('grid');
                setReduceMotion(false);
                appToast('Görünüm tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'audio_studio' && (
            <SettingsAudioStudioTab
              subTab={st.audioSubTab}
              onChangeSubTab={st.setAudioSubTab}
              language={language}
              currentServerHost={currentServerHost}
              refreshAudioDevices={refreshAudioDevices}
              audioInputDevices={audioInputDevices}
              audioOutputDevices={audioOutputDevices}
              selectedInputDeviceId={selectedInputDeviceId}
              setSelectedInputDeviceId={setSelectedInputDeviceId}
              selectedOutputDeviceId={selectedOutputDeviceId}
              setSelectedOutputDeviceId={setSelectedOutputDeviceId}
              inputVolume={inputVolume}
              setInputVolume={setInputVolume}
              outputVolume={outputVolume}
              setOutputVolume={setOutputVolume}
              inputMode={inputMode}
              setInputMode={setInputMode}
              pttKey={pttKey}
              setPttKey={setPttKey}
              recordingKey={st.recordingKey}
              setRecordingKey={st.setRecordingKey}
              pttReleaseDelayMs={pttReleaseDelayMs}
              setPttReleaseDelayMs={setPttReleaseDelayMs}
              handleEchoMicTestToggle={st.handleEchoMicTestToggle}
              isMicTesting={isMicTesting}
              isEchoLoopbackActive={st.isEchoLoopbackActive}
              micEchoDelayMs={st.micEchoDelayMs}
              toggleMicTest={toggleMicTest}
              stopLocalEchoLoopback={st.stopLocalEchoLoopback}
              setMicEchoDelayMs={st.setMicEchoDelayMs}
              isSpeaking={isSpeaking}
              micVolumeLevel={micVolumeLevel}
              customSoundboard={customSoundboard}
              addCustomSound={addCustomSound}
              removeCustomSound={removeCustomSound}
              noiseSuppression={noiseSuppression}
              setNoiseSuppression={setNoiseSuppression}
              echoCancellation={echoCancellation}
              setEchoCancellation={setEchoCancellation}
              autoGainControl={autoGainControl}
              setAutoGainControl={setAutoGainControl}
              studioAudioDsp={studioAudioDsp}
              setStudioAudioDsp={setStudioAudioDsp}
              aiNoiseSuppression={aiNoiseSuppression}
              setAiNoiseSuppression={setAiNoiseSuppression}
              noiseProfile={noiseProfile}
              setNoiseProfile={setNoiseProfile}
              voiceFxPreset={voiceFxPreset}
              setVoiceFxPreset={setVoiceFxPreset}
              lowLatencyAudio={lowLatencyAudio}
              setLowLatencyAudio={setLowLatencyAudio}
              globalLoudnessNormalize={globalLoudnessNormalize}
              setGlobalLoudnessNormalize={setGlobalLoudnessNormalize}
              duckingEnabled={st.duckingEnabled}
              setDuckingEnabled={st.setDuckingEnabled}
              duckingLevel={st.duckingLevel}
              setDuckingLevel={st.setDuckingLevel}
              inputSensitivity={inputSensitivity}
              setInputSensitivity={setInputSensitivity}
              tsSoundEffectsEnabled={tsSoundEffectsEnabled}
              setTsSoundEffectsEnabled={setTsSoundEffectsEnabled}
              desktopNotificationsEnabled={desktopNotificationsEnabled}
              setDesktopNotificationsEnabled={setDesktopNotificationsEnabled}
              onResetAudioDefaults={() => {
                resetSettingsCategoryDefaults('audio', window.localStorage);
                setInputVolume(100);
                setOutputVolume(100);
                setInputMode('vad');
                setNoiseSuppression(true);
                setEchoCancellation(true);
                setAutoGainControl(true);
                setStudioAudioDsp(true);
                setNoiseProfile('balanced');
                setVoiceFxPreset('none');
                appToast('Ses ve DSP ayarları varsayılana döndürüldü.', 'success');
              }}
            />
          )}

          {st.category === 'video' && (
            <SettingsVideoTab
              advSettings={st.advSettings}
              updateAdv={st.updateAdv}
              defaultStreamHdr={st.defaultStreamHdr}
              onToggleDefaultStreamHdr={() => {
                const next = !st.defaultStreamHdr;
                st.setDefaultStreamHdr(next);
                try { localStorage.setItem('cakma_default_stream_hdr', String(next)); } catch { /* ignore */ }
              }}
              defaultViewerQuality={st.defaultViewerQuality}
              onChangeDefaultViewerQuality={(q) => {
                st.setDefaultViewerQuality(q);
                try { localStorage.setItem('cakma_default_viewer_quality', q); } catch { /* ignore */ }
              }}
              defaultStreamVolume={st.defaultStreamVolume}
              onChangeDefaultStreamVolume={(v) => {
                st.setDefaultStreamVolume(v);
                try { localStorage.setItem('cakma_default_stream_volume', String(v)); } catch { /* ignore */ }
              }}
              isCameraTesting={st.isCameraTesting}
              onToggleCameraTest={st.toggleCameraTest}
              cameraVideoRef={st.cameraVideoRef}
              webcamBgMode={webcamBgMode}
              onChangeWebcamBgMode={setWebcamBgMode}
              onResetVideoDefaults={() => {
                resetSettingsCategoryDefaults('video', window.localStorage);
                st.setDefaultStreamHdr(false);
                st.setDefaultViewerQuality('auto');
                st.setDefaultStreamVolume(80);
                st.updateAdv({ useOpenH264: true, hardwareAcceleration: true, preferredCodec: 'auto', cameraResolution: '720p', cameraFps: 30 });
                appToast('Video tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'gaming' && (
            <SettingsGamingTab
              subTab={st.gamingSubTab}
              onChangeSubTab={st.setGamingSubTab}
              language={language}
              currentUser={currentUser}
              overlayEnabled={overlayEnabled}
              setOverlayEnabled={setOverlayEnabled}
              detectedGame={detectedGame}
              refreshDetectedGame={refreshDetectedGame}
              autoGameDnd={autoGameDnd}
              setAutoGameDnd={setAutoGameDnd}
              overlayCorner={overlayCorner}
              onOverlayCornerChange={st.handleOverlayCornerChange}
              overlayOpacity={overlayOpacity}
              setOverlayOpacity={setOverlayOpacity}
              overlayConfig={st.overlayConfig}
              onUpdateOverlayConfig={st.updateOverlayConfig}
              overlayLocked={st.overlayLocked}
              onToggleOverlayLock={st.toggleOverlayLockSetting}
              customGameRules={st.customGameRules}
              setCustomGameRules={st.setCustomGameRules}
              customGameExeInput={st.customGameExeInput}
              setCustomGameExeInput={st.setCustomGameExeInput}
              customGameNameInput={st.customGameNameInput}
              setCustomGameNameInput={st.setCustomGameNameInput}
              customGameInputMode={st.customGameInputMode}
              setCustomGameInputMode={st.setCustomGameInputMode}
              customGameDspProfile={st.customGameDspProfile}
              setCustomGameDspProfile={st.setCustomGameDspProfile}
              customGameAutoOverlay={st.customGameAutoOverlay}
              setCustomGameAutoOverlay={st.setCustomGameAutoOverlay}
              runningProcesses={st.runningProcesses}
              setRunningProcesses={st.setRunningProcesses}
              loadingProcesses={st.loadingProcesses}
              setLoadingProcesses={st.setLoadingProcesses}
              pttKey={pttKey}
              setPttKey={setPttKey}
              recordingKey={st.recordingKey}
              setRecordingKey={st.setRecordingKey}
              pttReleaseDelayMs={pttReleaseDelayMs}
              setPttReleaseDelayMs={setPttReleaseDelayMs}
              advShortcuts={{ muteShortcut: st.advSettings.muteShortcut, deafenShortcut: st.advSettings.deafenShortcut, screenShareShortcut: st.advSettings.screenShareShortcut }}
              updateAdvShortcuts={(patch) => st.updateAdv(patch)}
              recordingShortcutFor={st.recordingShortcutFor}
              setRecordingShortcutFor={st.setRecordingShortcutFor}
              globalMuteShortcut={globalMuteShortcut}
              setGlobalMuteShortcut={setGlobalMuteShortcut}
              globalDeafenShortcut={globalDeafenShortcut}
              setGlobalDeafenShortcut={setGlobalDeafenShortcut}
              soundboardShortcut={soundboardShortcut}
              setSoundboardShortcut={setSoundboardShortcut}
              interactiveOverlayShortcut={interactiveOverlayShortcut}
              setInteractiveOverlayShortcut={setInteractiveOverlayShortcut}
              recordingGlobalFor={st.recordingGlobalFor}
              setRecordingGlobalFor={st.setRecordingGlobalFor}
              onResetGamingDefaults={() => {
                resetSettingsCategoryDefaults('gaming', window.localStorage);
                setOverlayEnabled(false);
                setOverlayCorner('top-right');
                setOverlayOpacity(90);
                setAutoGameDnd(false);
                setGlobalMuteShortcut('Ctrl+Shift+M');
                setGlobalDeafenShortcut('Ctrl+Shift+D');
                setSoundboardShortcut('Ctrl+Shift+B');
                setInteractiveOverlayShortcut(DEFAULT_INTERACTIVE_OVERLAY_HOTKEY);
                appToast('Oyun ve kısayol ayarları varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'comms' && (
            <SettingsCommsTab
              subTab={st.commsSubTab}
              onChangeSubTab={st.setCommsSubTab}
              currentServerHost={currentServerHost}
              currentUser={currentUser}
              updateProfileDetails={updateProfileDetails}
              advComms={{
                enterToSend: st.advSettings.enterToSend,
                autoPlayGifs: st.advSettings.autoPlayGifs,
                whisperMode: st.advSettings.whisperMode,
                whisperVolume: st.advSettings.whisperVolume,
                soundOnJoinLeave: st.advSettings.soundOnJoinLeave,
                soundOnMention: st.advSettings.soundOnMention,
                soundOnWhisper: st.advSettings.soundOnWhisper,
                soundOnStreamStart: st.advSettings.soundOnStreamStart,
              }}
              updateAdvComms={(patch) => st.updateAdv(patch)}
              showLinkPreviews={showLinkPreviews}
              setShowLinkPreviews={setShowLinkPreviews}
              userNotes={userNotes}
              setUserNote={setUserNote}
              tsSoundEffectsEnabled={tsSoundEffectsEnabled}
              setTsSoundEffectsEnabled={setTsSoundEffectsEnabled}
              soundPack={soundPack}
              setSoundPack={setSoundPack}
              pttBeepEnabled={pttBeepEnabled}
              setPttBeepEnabled={setPttBeepEnabled}
              desktopNotificationsEnabled={desktopNotificationsEnabled}
              setDesktopNotificationsEnabled={setDesktopNotificationsEnabled}
              notifPermission={st.notifPermission}
              onRequestNotifPermission={st.requestNotificationPermission}
              ringtonePack={ringtonePack}
              setRingtonePack={setRingtonePack}
              keywordAlerts={keywordAlerts}
              setKeywordAlerts={setKeywordAlerts}
              keywordInput={st.keywordInput}
              setKeywordInput={st.setKeywordInput}
              reminders={reminders}
              removeReminder={removeReminder}
              onResetCommsDefaults={() => {
                resetSettingsCategoryDefaults('comms', window.localStorage);
                setTsSoundEffectsEnabled(true);
                setSoundPack('modern');
                setRingtonePack('modern');
                setShowLinkPreviews(true);
                st.updateAdv({ enterToSend: true, autoPlayGifs: true, whisperMode: 'everyone', whisperVolume: 100 });
                appToast('Sohbet ve bildirim tercihleri varsayılana döndürüldü.', 'success');
              }}
              highlightCardId={st.highlightCardId}
            />
          )}

          {st.category === 'about' && (
            <SettingsAboutAndBackupTab
              appVersion={st.appVersion}
              isCheckingUpdate={st.isCheckingUpdate}
              onCheckUpdate={st.handleManualUpdateCheck}
              updateStatusMsg={st.updateStatusMsg}
              updateProgress={st.updateProgress}
              currentServerHost={currentServerHost}
              preferredCodec={st.advSettings.preferredCodec}
              onOpenLegalDoc={(docId) => st.setLegalModalDoc(docId)}
              highlightCardId={st.highlightCardId}
            />
          )}
        </Suspense>
      </WorkspaceShell>

      <LegalDocumentsModal
        isOpen={Boolean(st.legalModalDoc)}
        initialDocId={st.legalModalDoc || 'terms'}
        onClose={() => st.setLegalModalDoc(null)}
      />
    </>
  );
};
