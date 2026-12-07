import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  worker: {
    format: 'es',
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/downloads': 'http://127.0.0.1:4000',
    },
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.endsWith('/src/utils/i18n.ts') || norm.endsWith('/src/utils/i18n/tr.ts')) {
            return 'i18n-tr';
          }
          if (norm.includes('/src/data/legalDocuments.ts')) {
            return 'legal-docs';
          }
          if (
            norm.includes('/src/utils/e2ee.ts') ||
            norm.includes('/src/utils/groupE2ee.ts') ||
            norm.includes('/src/utils/voiceMediaE2ee.ts')
          ) {
            return 'e2ee-crypto';
          }
          if (
            norm.includes('/src/utils/cameraBlur.ts') ||
            norm.includes('/src/utils/voiceFxChain.ts') ||
            norm.includes('/src/utils/streamThumbnailCapture.ts') ||
            norm.includes('/src/utils/audioLoudnessNormalizer.ts') ||
            norm.includes('/src/utils/spatialAudioEngine.ts') ||
            norm.includes('/src/utils/tsSoundEffects.ts') ||
            norm.includes('/src/utils/soundEffects.ts') ||
            norm.includes('/src/utils/noiseDspProfiles.ts')
          ) {
            return 'audio-media-utils';
          }
          if (!norm.includes('/node_modules/')) return undefined;
          if (
            norm.includes('/node_modules/react/') ||
            norm.includes('/node_modules/react-dom/') ||
            norm.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (norm.includes('/node_modules/lucide-react/')) {
            return 'icons';
          }
          if (
            norm.includes('/node_modules/socket.io-client/') ||
            norm.includes('/node_modules/engine.io-client/') ||
            norm.includes('/node_modules/@socket.io/')
          ) {
            return 'realtime';
          }
          if (
            norm.includes('/node_modules/@tauri-apps/')
          ) {
            return 'tauri';
          }
          if (norm.includes('/node_modules/@capacitor/')) {
            return 'capacitor-native';
          }
          if (
            norm.includes('/node_modules/simple-peer/') ||
            norm.includes('/node_modules/readable-stream/') ||
            norm.includes('/node_modules/safe-buffer/')
          ) {
            return 'webrtc-p2p';
          }
          return undefined;
        },
      },
    },
  },
});
