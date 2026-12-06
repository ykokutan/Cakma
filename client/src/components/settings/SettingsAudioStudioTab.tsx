import React from 'react';
import { Mic, RotateCcw, Sparkles } from 'lucide-react';
import type { AppLanguage } from '../../utils/i18n';
import { AudioDevicesAndDspSection, type AudioDevicesAndDspSectionProps } from './AudioDevicesAndDspSection';
import { WorkspaceSectionHeader, WorkspaceSegmentedTabs } from '../ui/WorkspaceShell';

export type AudioStudioSubTab = 'audio' | 'voice_processing';

export interface SettingsAudioStudioTabProps
  extends Omit<AudioDevicesAndDspSectionProps, 'activeTab' | 'language'> {
  subTab: AudioStudioSubTab;
  onChangeSubTab: (t: AudioStudioSubTab) => void;
  language: AppLanguage;
  onResetAudioDefaults: () => void;
}

export const SettingsAudioStudioTab: React.FC<SettingsAudioStudioTabProps> = ({
  subTab,
  onChangeSubTab,
  language,
  onResetAudioDefaults,
  ...rest
}) => {
  return (
    <div className="space-y-5">
      <WorkspaceSectionHeader
        title="Ses & Stüdyo DSP"
        description="Giriş/çıkış aygıtları, mikrofon testi, özel soundboard, stüdyo DSP ve konuşma geçit eşiği ayarları."
        rightSlot={
          <button
            type="button"
            onClick={onResetAudioDefaults}
            className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/75 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>
        }
      />

      <WorkspaceSegmentedTabs
        activeTab={subTab}
        onChange={(id) => onChangeSubTab(id as AudioStudioSubTab)}
        tabs={[
          { id: 'audio', label: 'Cihazlar & Soundboard', icon: Mic },
          { id: 'voice_processing', label: 'DSP & Ses İşleme', icon: Sparkles },
        ]}
      />

      <AudioDevicesAndDspSection
        activeTab={subTab}
        language={language}
        {...rest}
      />
    </div>
  );
};
