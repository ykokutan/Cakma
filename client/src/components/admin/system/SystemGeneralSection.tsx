import React, { useState } from 'react';
import type { AdminDashboardData } from '../adminTypes';
import type { AdminSystemFormController } from '../useAdminSystemForm';
import { WorkspaceCard } from '../../ui/WorkspaceShell';

interface SystemGeneralSectionProps {
  adminData: AdminDashboardData | null;
  form: AdminSystemFormController;
  autoRefreshSec: number;
  setAutoRefreshSec: (sec: number) => void;
  fetchAdminData: () => void;
  onCreateRegInvite: (maxUses?: number, expiresHours?: number) => void;
  onDeleteRegInvite: (code: string) => void;
}

export const SystemGeneralSection: React.FC<SystemGeneralSectionProps> = ({
  adminData,
  form,
  autoRefreshSec,
  setAutoRefreshSec,
  fetchAdminData,
  onCreateRegInvite,
  onDeleteRegInvite,
}) => {
  const { fields, setIsSystemDirty } = form;
  const [newInviteMaxUses, setNewInviteMaxUses] = useState(5);
  const [newInviteHours, setNewInviteHours] = useState(24);
  const [showGiphyKey, setShowGiphyKey] = useState(false);

  return (
    <div className="space-y-5">
      <WorkspaceCard title="Erişim, Kayıt Politikası & Bakım Modu" tone="amber">
        <div className="space-y-4">
          {[
            {
              title: 'Yeni Üye Kayıtları',
              desc: 'Kapatıldığında yeni kullanıcı kayıtları engellenir.',
              checked: fields.sysRegEnabled,
              toggle: () => fields.setSysRegEnabled(!fields.sysRegEnabled),
            },
            {
              title: 'Güçlü Şifre Zorunluluğu',
              desc: 'Yeni kayıtlarda minimum şifre uzunluğunu 8 karaktere çıkarır.',
              checked: fields.sysStrongPass,
              toggle: () => fields.setSysStrongPass(!fields.sysStrongPass),
            },
            {
              title: 'Yönetici 2FA Politikası',
              desc: 'Güvenlik denetiminde 2FA kapalı admin hesaplarını kritik uyarı olarak işaretler.',
              checked: fields.sysRequireAdmin2FA,
              toggle: () => fields.setSysRequireAdmin2FA(!fields.sysRequireAdmin2FA),
            },
            {
              title: 'Yalnızca Davet Kodu ile Kayıt',
              desc: 'Açıkken yeni kayıtlar için geçerli bir kayıt davet kodu zorunlu olur.',
              checked: fields.sysInviteOnly,
              toggle: () => fields.setSysInviteOnly(!fields.sysInviteOnly),
            },
            {
              title: 'Tekil E-Posta Zorunluluğu',
              desc: 'Aynı e-posta adresi ile birden fazla hesap açılmasını engeller.',
              checked: fields.sysRequireUniqueEmail,
              toggle: () => fields.setSysRequireUniqueEmail(!fields.sysRequireUniqueEmail),
            },
          ].map((row, idx) => (
            <div
              key={row.title}
              className={`flex items-center justify-between gap-4 ${idx > 0 ? 'pt-3 border-t border-white/[0.06]' : ''}`}
            >
              <div>
                <div className="text-sm font-semibold text-white">{row.title}</div>
                <div className="text-xs text-white/45">{row.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  row.toggle();
                  setIsSystemDirty(true);
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                  row.checked ? 'bg-emerald-500' : 'bg-white/15'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    row.checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/[0.06]">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                Günlük IP Başına Max Kayıt
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={fields.sysMaxAccountsPerIp}
                onChange={(e) => {
                  fields.setSysMaxAccountsPerIp(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 uppercase mb-1">
                Yeni Üye Başlangıç Bakiyesi (₺)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={fields.sysDefaultWallet}
                onChange={(e) => {
                  fields.setSysDefaultWallet(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-white">Kayıt Davet Kodları</div>
                <div className="text-[11px] text-white/45">
                  Davetli kayıt modu açıkken kullanılacak kodları oluşturun.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newInviteMaxUses}
                  onChange={(e) => setNewInviteMaxUses(Number(e.target.value))}
                  className="w-16 px-2 py-1 rounded-lg bg-black/30 border border-white/10 text-xs text-white text-center"
                  title="Max Kullanım"
                />
                <select
                  value={newInviteHours}
                  onChange={(e) => setNewInviteHours(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-xs text-white"
                >
                  <option value={1}>1 Saat</option>
                  <option value={24}>24 Saat</option>
                  <option value={168}>7 Gün</option>
                  <option value={0}>Süresiz</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    onCreateRegInvite(newInviteMaxUses, newInviteHours);
                    setTimeout(() => fetchAdminData(), 300);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-300 text-xs font-bold transition"
                >
                  + Kod Üret
                </button>
              </div>
            </div>
            {(adminData?.systemConfig?.registrationInvites || []).length > 0 && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {(adminData?.systemConfig?.registrationInvites || []).map((inv) => (
                  <div
                    key={inv.code}
                    className="px-3 py-1.5 rounded-xl bg-black/25 border border-white/5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-amber-300">{inv.code}</span>
                      <span className="text-[11px] text-white/50">
                        Kullanım: {inv.uses}/{inv.maxUses}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRegInvite(inv.code);
                        setTimeout(() => fetchAdminData(), 300);
                      }}
                      className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
                    >
                      Sil
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
            <div>
              <div className="text-sm font-semibold text-white">Bakım Modu (Aktif Erişim Duvarı)</div>
              <div className="text-xs text-white/45">
                Açıkken admin olmayanların giriş ve kayıt işlemleri engellenir.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                fields.setSysMaintenance(!fields.sysMaintenance);
                setIsSystemDirty(true);
              }}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                fields.sysMaintenance ? 'bg-amber-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  fields.sysMaintenance ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-white/50 mb-1.5">Bakım Modu Mesajı</label>
            <input
              type="text"
              value={fields.sysMaintMsg}
              onChange={(e) => {
                fields.setSysMaintMsg(e.target.value);
                setIsSystemDirty(true);
              }}
              placeholder="Örn: Sistem planlı bakım çalışması nedeniyle kısa süreliğine kapalıdır."
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard title="Sohbet, Medya Limitleri & Panel Yenileme">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1.5">Maks. Mesaj Uzunluğu</label>
              <input
                type="number"
                min={200}
                max={8000}
                value={fields.sysMaxMsgLen}
                onChange={(e) => {
                  fields.setSysMaxMsgLen(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1.5">
                Varsayılan Yavaş Mod (sn)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={fields.sysSlowmode}
                onChange={(e) => {
                  fields.setSysSlowmode(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/50 mb-1.5">Maks. Dosya Limiti (MB)</label>
              <input
                type="number"
                min={1}
                max={25}
                value={fields.sysMaxUploadMb}
                onChange={(e) => {
                  fields.setSysMaxUploadMb(Number(e.target.value));
                  setIsSystemDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">Panel Otomatik Yenileme</div>
              <div className="text-xs text-white/45">
                Metrikleri ve logları belirli aralıklarla otomatik yeniler.
              </div>
            </div>
            <div className="flex items-center gap-2">
              {[0, 5, 15, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setAutoRefreshSec(sec)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    autoRefreshSec === sec
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  {sec === 0 ? 'Kapalı' : `${sec}sn`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard
        title="GIPHY API Anahtarı & Yapay Zeka Özetleme"
        subtitle="GIF galerisi ve 'Ben Yokken Ne Oldu?' AI özet sağlayıcısını yapılandırın."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-white">GIPHY API Anahtarı</div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  fields.sysGiphyApiKey.trim()
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-white/50'
                }`}
              >
                {fields.sysGiphyApiKey.trim() ? 'Aktif' : 'Varsayılan Galeri'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type={showGiphyKey ? 'text' : 'password'}
                value={fields.sysGiphyApiKey}
                onChange={(e) => {
                  fields.setSysGiphyApiKey(e.target.value);
                  setIsSystemDirty(true);
                }}
                placeholder="GIPHY API Key yapıştırın..."
                className="flex-1 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none focus:border-pink-400"
              />
              <button
                type="button"
                onClick={() => setShowGiphyKey((v) => !v)}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-white/75 font-semibold transition shrink-0"
              >
                {showGiphyKey ? 'Gizle' : 'Göster'}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-white">Yapay Zeka Kanal &amp; Toplantı Özetleme</div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-indigo-500/15 border-indigo-400/30 text-indigo-300 uppercase">
                {fields.sysAiProvider}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={fields.sysAiProvider}
                onChange={(e) => {
                  fields.setSysAiProvider(e.target.value as 'builtin' | 'gemini' | 'openai');
                  setIsSystemDirty(true);
                }}
                className="px-3 py-2 rounded-xl bg-black/35 border border-white/10 text-xs text-white outline-none"
              >
                <option value="builtin">Yerleşik Akıllı Motor (Ücretsiz)</option>
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI ChatGPT API</option>
              </select>
              <input
                type="text"
                value={fields.sysAiModel}
                onChange={(e) => {
                  fields.setSysAiModel(e.target.value);
                  setIsSystemDirty(true);
                }}
                disabled={fields.sysAiProvider === 'builtin'}
                placeholder={fields.sysAiProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash'}
                className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none disabled:opacity-40"
              />
              <input
                type="password"
                value={fields.sysAiApiKey}
                onChange={(e) => {
                  fields.setSysAiApiKey(e.target.value);
                  setIsSystemDirty(true);
                }}
                disabled={fields.sysAiProvider === 'builtin'}
                placeholder="API Anahtarı (İsteğe bağlı)..."
                className="px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono outline-none disabled:opacity-40"
              />
            </div>
          </div>
        </div>
      </WorkspaceCard>
    </div>
  );
};
