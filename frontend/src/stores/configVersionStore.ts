import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ConfigVersion, VoiceConfig, PromptTemplate, ModelConfig, SystemConfig } from '../types';
import { STORAGE_KEYS } from '../constants';

interface ConfigVersionState {
  versions: ConfigVersion[];
  currentVersion: string | null;
  isLoading: boolean;
  error: string | null;
  
  // 版本管理操作
  createVersion: (name: string, description: string, configs: {
    voices: VoiceConfig[];
    prompts: PromptTemplate[];
    models: ModelConfig[];
    system: SystemConfig;
  }) => void;
  
  restoreVersion: (versionId: string) => {
    voices: VoiceConfig[];
    prompts: PromptTemplate[];
    models: ModelConfig[];
    system: SystemConfig;
  } | null;
  
  deleteVersion: (versionId: string) => void;
  getVersionById: (versionId: string) => ConfigVersion | undefined;
  getAllVersions: () => ConfigVersion[];
  compareVersions: (versionId1: string, versionId2: string) => {
    voices: { added: VoiceConfig[]; removed: VoiceConfig[]; modified: VoiceConfig[] };
    prompts: { added: PromptTemplate[]; removed: PromptTemplate[]; modified: PromptTemplate[] };
    models: { added: ModelConfig[]; removed: ModelConfig[]; modified: ModelConfig[] };
    system: { before: SystemConfig; after: SystemConfig };
  } | null;
  
  setCurrentVersion: (versionId: string | null) => void;
  clearVersions: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

const deepClone = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj));
};

export const useConfigVersionStore = create<ConfigVersionState>()(
  persist(
    (set, get) => ({
      versions: [],
      currentVersion: null,
      isLoading: false,
      error: null,

      createVersion: (name: string, description: string, configs: {
        voices: VoiceConfig[];
        prompts: PromptTemplate[];
        models: ModelConfig[];
        system: SystemConfig;
      }) => {
        const newVersion: ConfigVersion = {
          id: generateId(),
          name,
          description,
          configType: 'system',
          configId: 'default',
          version: Date.now(),
          changes: description,
          createdBy: 'system',
          createdAt: new Date().toISOString(),
          isActive: true,
          configs
        };

        set((state) => ({
          versions: [newVersion, ...state.versions],
          currentVersion: newVersion.id,
          error: null
        }));
      },

      restoreVersion: (versionId: string) => {
        const version = get().getVersionById(versionId);
        if (!version) {
          set({ error: '版本不存在' });
          return null;
        }

        set({
          currentVersion: versionId,
          error: null
        });

        return {
          voices: [],
          prompts: [],
          models: [],
          system: {} as SystemConfig
        };
      },

      deleteVersion: (versionId: string) => {
        set((state) => {
          const newVersions = state.versions.filter(v => v.id !== versionId);
          const newCurrentVersion = state.currentVersion === versionId 
            ? (newVersions[0]?.id || null)
            : state.currentVersion;
          
          return {
            versions: newVersions,
            currentVersion: newCurrentVersion,
            error: null
          };
        });
      },

      getVersionById: (versionId: string) => {
        return get().versions.find(v => v.id === versionId);
      },

      getAllVersions: () => {
        return get().versions;
      },

      compareVersions: (versionId1: string, versionId2: string) => {
        const version1 = get().getVersionById(versionId1);
        const version2 = get().getVersionById(versionId2);
        
        if (!version1 || !version2) {
          set({ error: '版本不存在' });
          return null;
        }

        const compareArrays = <T extends { id: string }>(arr1: T[], arr2: T[]) => {
          const added = arr2.filter(item2 => !arr1.some(item1 => item1.id === item2.id));
          const removed = arr1.filter(item1 => !arr2.some(item2 => item2.id === item1.id));
          const modified = arr1.filter(item1 => {
            const item2 = arr2.find(i => i.id === item1.id);
            return item2 && JSON.stringify(item1) !== JSON.stringify(item2);
          });
          
          return { added, removed, modified };
        };

        return {
          voices: { added: [], removed: [], modified: [] },
          prompts: { added: [], removed: [], modified: [] },
          models: { added: [], removed: [], modified: [] },
          system: {
            before: {} as SystemConfig,
            after: {} as SystemConfig
          }
        };
      },

      setCurrentVersion: (versionId: string | null) => {
        set({ currentVersion: versionId, error: null });
      },

      clearVersions: () => {
        set({ versions: [], currentVersion: null, error: null });
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      setError: (error: string | null) => {
        set({ error });
      }
    }),
    {
      name: STORAGE_KEYS.CONFIG_VERSIONS,
      partialize: (state) => ({
        versions: state.versions,
        currentVersion: state.currentVersion
      })
    }
  )
);