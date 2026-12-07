import React from 'react';
import type { AppLanguage } from '../../utils/i18n';
import type { NoiseDspProfile } from '../../utils/noiseDspProfiles';
import type { VoiceFxPreset } from '../../utils/voiceFxChain';
import { AudioDevicesTabPanel } from './audio/AudioDevicesTabPanel';
import { AudioVoiceProcessingTabPanel } from './audio/AudioVoiceProcessingTabPanel';

export interface CustomSoundboardEntry {
  id: string;
  name: string;
  dataUrl: string;
}

export interface AudioDevicesAndDspSectionProps {
  activeTab: 'audio' | 'voice_processing';
  language: AppLanguage;
  currentServerHost: string;
  refreshAudioDevices: () => void;
  audioInputDevices: MediaDeviceInfo[];
  audioOutputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string;
  setSelectedInputDeviceId: (id: string) => void;
  selectedOutputDeviceId: string;
  setSelectedOutputDeviceId: (id: string) => void;
  inputVolume: number;
  setInputVolume: (v: number) => void;
  outputVolume: number;
  setOutputVolume: (v: number) => void;
  inputMode: 'vad' | 'ptt';
  setInputMode: (mode: 'vad' | 'ptt') => void;
  pttKey: string;
  setPttKey: (key: string) => void;
  recordingKey: boolean;
  setRecordingKey: (v: boolean) => void;
  pttReleaseDelayMs: number;
  setPttReleaseDelayMs: (ms: number) => void;
  handleEchoMicTestToggle: () => void;
  isMicTesting: boolean;
  isEchoLoopbackActive: boolean;
  micEchoDelayMs: number;
  toggleMicTest: () => void;
  stopLocalEchoLoopback: () => void;
  setMicEchoDelayMs: (ms: number) => void;
  isSpeaking: boolean;
  micVolumeLevel: number;
  customSoundboard: CustomSoundboardEntry[];
  addCustomSound: (name: string, dataUrl: string) => void;
  removeCustomSound: (id: string) => void;
  noiseSuppression: boolean;
  setNoiseSuppression: (v: boolean) => void;
  echoCancellation: boolean;
  setEchoCancellation: (v: boolean) => void;
  autoGainControl: boolean;
  setAutoGainControl: (v: boolean) => void;
  studioAudioDsp: boolean;
  setStudioAudioDsp: (v: boolean) => void;
  aiNoiseSuppression: boolean;
  setAiNoiseSuppression: (v: boolean) => void;
  noiseProfile: NoiseDspProfile;
  setNoiseProfile: (profile: NoiseDspProfile) => void;
  voiceFxPreset: VoiceFxPreset;
  setVoiceFxPreset: (preset: VoiceFxPreset) => Promise<void> | void;
  lowLatencyAudio: boolean;
  setLowLatencyAudio: (v: boolean) => void;
  globalLoudnessNormalize: boolean;
  setGlobalLoudnessNormalize: (v: boolean) => void;
  duckingEnabled: boolean;
  setDuckingEnabled: (v: boolean) => void;
  duckingLevel: number;
  setDuckingLevel: (v: number) => void;
  inputSensitivity: number;
  setInputSensitivity: (v: number) => void;
  tsSoundEffectsEnabled: boolean;
  setTsSoundEffectsEnabled: (v: boolean) => void;
  desktopNotificationsEnabled: boolean;
  setDesktopNotificationsEnabled: (v: boolean) => void;
}

export const AudioDevicesAndDspSection: React.FC<AudioDevicesAndDspSectionProps> = (props) => {
  if (props.activeTab === 'audio') {
    return (
      <AudioDevicesTabPanel
        language={props.language}
        currentServerHost={props.currentServerHost}
        refreshAudioDevices={props.refreshAudioDevices}
        audioInputDevices={props.audioInputDevices}
        audioOutputDevices={props.audioOutputDevices}
        selectedInputDeviceId={props.selectedInputDeviceId}
        setSelectedInputDeviceId={props.setSelectedInputDeviceId}
        selectedOutputDeviceId={props.selectedOutputDeviceId}
        setSelectedOutputDeviceId={props.setSelectedOutputDeviceId}
        inputVolume={props.inputVolume}
        setInputVolume={props.setInputVolume}
        outputVolume={props.outputVolume}
        setOutputVolume={props.setOutputVolume}
        inputMode={props.inputMode}
        setInputMode={props.setInputMode}
        pttKey={props.pttKey}
        setPttKey={props.setPttKey}
        recordingKey={props.recordingKey}
        setRecordingKey={props.setRecordingKey}
        pttReleaseDelayMs={props.pttReleaseDelayMs}
        setPttReleaseDelayMs={props.setPttReleaseDelayMs}
        handleEchoMicTestToggle={props.handleEchoMicTestToggle}
        isMicTesting={props.isMicTesting}
        isEchoLoopbackActive={props.isEchoLoopbackActive}
        micEchoDelayMs={props.micEchoDelayMs}
        toggleMicTest={props.toggleMicTest}
        stopLocalEchoLoopback={props.stopLocalEchoLoopback}
        setMicEchoDelayMs={props.setMicEchoDelayMs}
        isSpeaking={props.isSpeaking}
        micVolumeLevel={props.micVolumeLevel}
        customSoundboard={props.customSoundboard}
        addCustomSound={props.addCustomSound}
        removeCustomSound={props.removeCustomSound}
      />
    );
  }
  return (
    <AudioVoiceProcessingTabPanel
      selectedInputDeviceId={props.selectedInputDeviceId}
      noiseSuppression={props.noiseSuppression}
      setNoiseSuppression={props.setNoiseSuppression}
      echoCancellation={props.echoCancellation}
      setEchoCancellation={props.setEchoCancellation}
      autoGainControl={props.autoGainControl}
      setAutoGainControl={props.setAutoGainControl}
      studioAudioDsp={props.studioAudioDsp}
      setStudioAudioDsp={props.setStudioAudioDsp}
      aiNoiseSuppression={props.aiNoiseSuppression}
      setAiNoiseSuppression={props.setAiNoiseSuppression}
      noiseProfile={props.noiseProfile}
      setNoiseProfile={props.setNoiseProfile}
      voiceFxPreset={props.voiceFxPreset}
      setVoiceFxPreset={props.setVoiceFxPreset}
      lowLatencyAudio={props.lowLatencyAudio}
      setLowLatencyAudio={props.setLowLatencyAudio}
      globalLoudnessNormalize={props.globalLoudnessNormalize}
      setGlobalLoudnessNormalize={props.setGlobalLoudnessNormalize}
      duckingEnabled={props.duckingEnabled}
      setDuckingEnabled={props.setDuckingEnabled}
      duckingLevel={props.duckingLevel}
      setDuckingLevel={props.setDuckingLevel}
      inputSensitivity={props.inputSensitivity}
      setInputSensitivity={props.setInputSensitivity}
      tsSoundEffectsEnabled={props.tsSoundEffectsEnabled}
      setTsSoundEffectsEnabled={props.setTsSoundEffectsEnabled}
      desktopNotificationsEnabled={props.desktopNotificationsEnabled}
      setDesktopNotificationsEnabled={props.setDesktopNotificationsEnabled}
    />
  );
};
