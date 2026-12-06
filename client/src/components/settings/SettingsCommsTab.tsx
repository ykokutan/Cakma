import React from 'react';
import { Bell, MessageSquare, Radio, RotateCcw, Sparkles, Trash2, Volume2 } from 'lucide-react';
import type { User } from '../../types';
import { playCallRingtone, playTeamSpeakChime, type RingtonePack, type SoundPackType } from '../../utils/tsSoundEffects';
import { WebPushSettingsCard } from './WebPushSettingsCard';
import {
  WorkspaceCard,
  WorkspaceSectionHeader,
  WorkspaceSegmentedTabs,
} from '../ui/WorkspaceShell';

export type CommsSubTab = 'chats' | 'notifications' | 'alerts';

export interface SettingsCommsTabProps {
  subTab: CommsSubTab;
  onChangeSubTab: (t: CommsSubTab) => void;
  currentServerHost: string;
  currentUser: User | null;
  updateProfileDetails: (patch: { readReceiptsEnabled?: boolean }) => void;
  advComms: {
    enterToSend: boolean;
    autoPlayGifs: boolean;
    whisperMode: 'everyone' | 'friends' | 'disabled';
    whisperVolume: number;
    soundOnJoinLeave: boolean;
    soundOnMention: boolean;
    soundOnWhisper: boolean;
    soundOnStreamStart: boolean;
  };
  updateAdvComms: (patch: Partial<SettingsCommsTabProps['advComms']>) => void;
  showLinkPreviews: boolean;
  setShowLinkPreviews: (v: boolean) => void;
  userNotes: Record<string, string>;
  setUserNote: (uname: string, note: string) => void;
  tsSoundEffectsEnabled: boolean;
  setTsSoundEffectsEnabled: (v: boolean) => void;
  soundPack: SoundPackType;
  setSoundPack: (p: SoundPackType) => void;
  pttBeepEnabled: boolean;
  setPttBeepEnabled: (v: boolean) => void;
  desktopNotificationsEnabled: boolean;
  setDesktopNotificationsEnabled: (v: boolean) => void;
  notifPermission: NotificationPermission;
  onRequestNotifPermission: () => void;
  ringtonePack: RingtonePack;
  setRingtonePack: (p: RingtonePack) => void;
  keywordAlerts: string[];
  setKeywordAlerts: (list: string[]) => void;
  keywordInput: string;
  setKeywordInput: (v: string) => void;
  reminders: Array<{ id: string; text: string; triggerAt: number | string }>;
  removeReminder: (id: string) => void;
  onResetCommsDefaults: () => void;
  highlightCardId?: string | null;
}

export const SettingsCommsTab: React.FC<SettingsCommsTabProps> = ({
  subTab,
  onChangeSubTab,
  currentServerHost,
  currentUser,
  updateProfileDetails,
  advComms,
  updateAdvComms,
  showLinkPreviews,
  setShowLinkPreviews,
  userNotes,
  setUserNote,
  tsSoundEffectsEnabled,
  setTsSoundEffectsEnabled,
  soundPack,
  setSoundPack,
  pttBeepEnabled,
  setPttBeepEnabled,
  desktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
  notifPermission,
  onRequestNotifPermission,
  ringtonePack,
  setRingtonePack,
  keywordAlerts,
  setKeywordAlerts,
  keywordInput,
  setKeywordInput,
  reminders,
  removeReminder,
  onResetCommsDefaults,
  highlightCardId,
}) => {
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Sohbet, Bildirimler & Alarmlar"
        description="Mesajlaşma davranışı, fısıltı izinleri, Web Push, ses paketleri, anahtar kelime alarmları ve hatırlatıcılar."
        rightSlot={
          <button
            type="button"
            onClick={onResetCommsDefaults}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/75 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>
        }
      />

      <WorkspaceSegmentedTabs
        activeTab={subTab}
        onChange={(id) => onChangeSubTab(id as CommsSubTab)}
        tabs={[
          { id: 'chats', label: 'Sohbet & Fısıltı', icon: MessageSquare },
          { id: 'notifications', label: 'Bildirimler & Ses Paketi', icon: Bell },
          {
            id: 'alerts',
            label: 'Alarmlar & Notlar',
            icon: Sparkles,
            badge:
              keywordAlerts.length + reminders.length > 0
                ? String(keywordAlerts.length + reminders.length)
                : undefined,
          },
        ]}
      />

      {subTab === 'chats' && (
        <div className="space-y-5">
          <WorkspaceCard
            cardId="comms-chat"
            highlighted={highlightCardId === 'comms-chat'}
            title="Sohbet Davranışı & Fısıltı (Whisper)"
            icon={<Radio className="w-4 h-4 text-teal-400" />}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Enter ile Mesaj Gönder</div>
                  <div className="text-xs text-white/45">Kapalıysa mesaj göndermek için Ctrl+Enter kullanılır.</div>
                </div>
                <button
                  type="button"
                  onClick={() => updateAdvComms({ enterToSend: !advComms.enterToSend })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    advComms.enterToSend ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      advComms.enterToSend ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Bağlantı Önizlemeleri & GIF Otomatik Oynatma</div>
                  <div className="text-xs text-white/45">Sohbette paylaşılan medya ve bağlantıları otomatik yükler.</div>
                </div>
                <button
                  type="button"
                  onClick={() => updateAdvComms({ autoPlayGifs: !advComms.autoPlayGifs })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    advComms.autoPlayGifs ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      advComms.autoPlayGifs ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Zengin Bağlantı Önizlemeleri (YouTube & URL)</div>
                  <div className="text-xs text-white/45">Mesajlardaki web ve YouTube bağlantıları için önizleme kartı gösterir.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLinkPreviews(!showLinkPreviews)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    showLinkPreviews ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      showLinkPreviews ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Okundu Bilgisi (✓✓)</div>
                  <div className="text-xs text-white/45">
                    Kapattığınızda karşı tarafa okundu bilgisi gitmez ve siz de karşı tarafın okundu bilgisini göremezsiniz.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateProfileDetails({
                      readReceiptsEnabled: currentUser?.readReceiptsEnabled === false,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    currentUser?.readReceiptsEnabled !== false ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      currentUser?.readReceiptsEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-white/[0.06] space-y-3">
                <div className="text-xs font-semibold text-white">Fısıltı (Whisper) İzinleri</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'everyone', label: 'Herkesten' },
                      { id: 'friends', label: 'Sadece Arkadaşlar' },
                      { id: 'disabled', label: 'Fısıltıyı Kapat' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAdvComms({ whisperMode: opt.id })}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                        advComms.whisperMode === opt.id
                          ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                          : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-xs text-white/70 mb-1.5">
                    <span>Fısıltı Ses Seviyesi</span>
                    <span className="font-mono">{advComms.whisperVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={advComms.whisperVolume}
                    onChange={(e) => updateAdvComms({ whisperVolume: Number(e.target.value) })}
                    className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-white/10 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {subTab === 'notifications' && (
        <div className="space-y-5">
          <div
            data-setting-card-id="comms-webpush"
            className={
              highlightCardId === 'comms-webpush'
                ? 'rounded-2xl ring-2 ring-amber-400/80 transition-all'
                : ''
            }
          >
            <WebPushSettingsCard currentServerHost={currentServerHost} />
          </div>

          <WorkspaceCard
            cardId="comms-sounds"
            highlighted={highlightCardId === 'comms-sounds'}
            title="Bildirimler & Ses Paketleri"
            icon={<Volume2 className="w-4 h-4 text-indigo-400" />}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">TeamSpeak Ses Efektleri</div>
                  <div className="text-xs text-white/45">Bağlantı, ayrılma ve sesli uyarı efektleri.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setTsSoundEffectsEnabled(!tsSoundEffectsEnabled)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    tsSoundEffectsEnabled ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      tsSoundEffectsEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Ses Paketi (Sound Pack)</div>
                    <div className="text-xs text-white/45">Oda giriş/çıkış ve susturma tonlarını özelleştirin.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => playTeamSpeakChime('join', soundPack)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition"
                  >
                    Sesi Dene
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([
                    { id: 'modern', label: 'Modern' },
                    { id: 'classic-ts', label: 'TeamSpeak Klasik' },
                    { id: 'minimal', label: 'Minimal' },
                    { id: 'silent', label: 'Sessiz' },
                  ] as { id: SoundPackType; label: string }[]).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSoundPack(p.id);
                        if (p.id !== 'silent') playTeamSpeakChime('unmute', p.id);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border transition ${
                        soundPack === p.id
                          ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <div>
                  <div className="text-sm font-semibold text-white">Bas-Konuş (PTT) Bip Sesi</div>
                  <div className="text-xs text-white/45">PTT tuşuna basıldığında ve bırakıldığında telsiz bip sesi çalar.</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !pttBeepEnabled;
                    setPttBeepEnabled(next);
                    if (next) playTeamSpeakChime('ptt_on');
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                    pttBeepEnabled ? 'bg-emerald-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      pttBeepEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                <div>
                  <div className="text-sm font-semibold text-white">Masaüstü Bildirimleri</div>
                  <div className="text-xs text-white/45">Uygulama arka plandayken yeni mesaj ve çağrı bildirimi gösterir.</div>
                </div>
                <div className="flex items-center gap-2">
                  {notifPermission !== 'granted' && (
                    <button
                      type="button"
                      onClick={onRequestNotifPermission}
                      className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-semibold hover:bg-indigo-500/30"
                    >
                      İzin Ver
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDesktopNotificationsEnabled(!desktopNotificationsEnabled)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      desktopNotificationsEnabled ? 'bg-emerald-500' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        desktopNotificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {(
                [
                  { key: 'soundOnJoinLeave', label: 'Odaya Giriş / Çıkış Sesi' },
                  { key: 'soundOnMention', label: '@Bahsetme ve DM Bildirim Sesi' },
                  { key: 'soundOnWhisper', label: 'Fısıltı (Whisper) Sesi' },
                  { key: 'soundOnStreamStart', label: 'Ekran Yayını Başlangıç Sesi' },
                ] as const
              ).map((item) => (
                <div key={item.key} className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                  <span className="text-xs font-medium text-white/85">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => updateAdvComms({ [item.key]: !advComms[item.key] })}
                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                      advComms[item.key] ? 'bg-indigo-500' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        advComms[item.key] ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </WorkspaceCard>

          <WorkspaceCard
            title="Arama Zil Sesi Paketi"
            subtitle="1-e-1 gelen ve giden aramalarda çalacak zil sesi stili"
            headerRight={
              <button
                type="button"
                onClick={() => playCallRingtone('incoming', ringtonePack)}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Test Et</span>
              </button>
            }
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'modern', label: 'Modern' },
                { id: 'classic', label: 'Klasik' },
                { id: 'minimal', label: 'Minimal' },
                { id: 'silent', label: 'Sessiz' },
              ].map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setRingtonePack(pack.id as RingtonePack)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                    ringtonePack === pack.id
                      ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                      : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  {pack.label}
                </button>
              ))}
            </div>
          </WorkspaceCard>
        </div>
      )}

      {subTab === 'alerts' && (
        <div className="space-y-5">
          <WorkspaceCard
            cardId="comms-keywords"
            highlighted={highlightCardId === 'comms-keywords'}
            title={`Anahtar Kelime Alarmları (${keywordAlerts.length}/30)`}
            subtitle="Başkalarının mesajlarında bu kelimeler geçtiğinde anında uyarı ve sarı vurgu alın."
            tone="amber"
          >
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parts = keywordInput
                    .split(',')
                    .map((p) => p.trim())
                    .filter((p) => p.length >= 2);
                  if (parts.length === 0) return;
                  setKeywordAlerts([...keywordAlerts, ...parts]);
                  setKeywordInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  placeholder="Kelime ekle (örn: acil, turnuva, buluşma)..."
                  className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs text-white placeholder:text-white/35 outline-none focus:border-amber-400/60"
                />
                <button
                  type="submit"
                  disabled={keywordInput.trim().length < 2}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black text-xs font-bold"
                >
                  Ekle
                </button>
              </form>
              {keywordAlerts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {keywordAlerts.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-xs text-amber-200 font-medium"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => setKeywordAlerts(keywordAlerts.filter((k) => k !== kw))}
                        className="text-amber-300/70 hover:text-white"
                        title="Kaldır"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </WorkspaceCard>

          <WorkspaceCard
            cardId="comms-reminders"
            highlighted={highlightCardId === 'comms-reminders'}
            title={`Aktif Hatırlatıcılar (${reminders.length})`}
            subtitle="Sohbette /hatirlat komutuyla kurulan zamanlayıcılar"
          >
            {reminders.length === 0 ? (
              <div className="text-xs text-white/45">
                Aktif hatırlatıcı bulunmuyor. Sohbette /hatirlat 10dk Mola yazabilirsiniz.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10 gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{rem.text}</div>
                      <div className="text-[10px] text-cyan-300">
                        {new Date(rem.triggerAt).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeReminder(rem.id)}
                      className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 transition shrink-0"
                      title="Hatırlatıcıyı İptal Et"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </WorkspaceCard>

          <WorkspaceCard
            title={`Kaydedilen Kullanıcı Notları (${Object.keys(userNotes).length})`}
            subtitle="Kullanıcı profillerine eklediğiniz yalnızca size özel notlar"
          >
            {Object.keys(userNotes).length === 0 ? (
              <div className="text-xs text-white/45">Henüz kimse için özel not kaydetmediniz.</div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {Object.entries(userNotes).map(([uname, note]) => (
                  <div
                    key={uname}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-white/10 gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-300">@{uname}</div>
                      <div className="text-xs text-white/75 truncate">{note}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUserNote(uname, '')}
                      className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 transition shrink-0"
                      title="Notu Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </WorkspaceCard>
        </div>
      )}
    </div>
  );
};
