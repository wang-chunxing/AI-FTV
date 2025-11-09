import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SystemConfig } from '@/types';
import { STORAGE_KEYS } from '../constants';

interface SystemState {
  config: SystemConfig;
  isLoading: boolean;
  error: string | null;
  updateConfig: (config: Partial<SystemConfig>) => void;
  resetConfig: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  loadConfig: () => Promise<void>;
  saveConfig: () => Promise<void>;
}

const defaultSystemConfig: SystemConfig = {
  id: 'default',
  audioOutputFormat: 'mp3',
  audioQuality: 'medium',
  maxFileSize: 100,
  maxAudioDuration: 60,
  enableBatchProcessing: true,
  enableAutoRetry: true,
  retryAttempts: 3,
  enableScriptPersistence: true,
  enableDocumentPreview: true,
  enableVoicePreview: true,
  storageProvider: 'local',
  createdAt: new Date().toISOString()
};

export const useSystemStore = create<SystemState>()(
  persist(
    (set, get) => ({
      config: defaultSystemConfig,
      isLoading: false,
      error: null,

      updateConfig: (newConfig: Partial<SystemConfig>) => {
        const currentConfig = get().config;
        const updatedConfig = {
          ...currentConfig,
          ...newConfig
        };
        set({ config: updatedConfig });
      },

      resetConfig: () => {
        set({ config: defaultSystemConfig });
      },

      getConfig: () => {
        return get().config;
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      setError: (error: string | null) => {
        set({ error });
      },

      loadConfig: async () => {
        set({ isLoading: true, error: null });
        try {
          await new Promise(resolve => setTimeout(resolve, 100));
          set({ isLoading: false });
        } catch (error) {
          set({ error: '加载配置失败', isLoading: false });
        }
      },

      saveConfig: async () => {
        set({ isLoading: true, error: null });
        try {
          await new Promise(resolve => setTimeout(resolve, 100));
          set({ isLoading: false });
        } catch (error) {
          set({ error: '保存配置失败', isLoading: false });
        }
      }
    }),
    {
      name: STORAGE_KEYS.SYSTEM_CONFIG,
      partialize: (state) => ({ 
        config: state.config,
        isLoading: state.isLoading,
        error: state.error
      })
    }
  )
);