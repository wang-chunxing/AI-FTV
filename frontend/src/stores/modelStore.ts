import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ModelConfig } from '../types';
import { STORAGE_KEYS } from '../constants';

interface ModelStore {
  configs: ModelConfig[];
  activeConfigId: string | null;
  isLoading: boolean;
  error: string | null;
  
  // 操作函数
  setConfigs: (configs: ModelConfig[]) => void;
  addConfig: (config: ModelConfig) => void;
  updateConfig: (configId: string, updates: Partial<ModelConfig>) => void;
  deleteConfig: (configId: string) => void;
  setActiveConfig: (configId: string) => void;
  testConfig: (configId: string) => Promise<boolean>;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  
  // 获取函数
  getConfigById: (configId: string) => ModelConfig | undefined;
  getActiveConfig: () => ModelConfig | undefined;
  getSystemConfigs: () => ModelConfig[];
  getCustomConfigs: () => ModelConfig[];
  getConfigsByProvider: (provider: string) => ModelConfig[];
  
  // 验证函数
  validateDoubaoConfig: (appId: string, accessKey: string, secretKey: string) => boolean;
  validateOpenAIConfig: (apiKey: string, baseUrl?: string) => boolean;
  encryptSensitiveData: (data: string) => string;
  decryptSensitiveData: (encryptedData: string) => string;
}

// 预设模型配置
const DEFAULT_CONFIGS: ModelConfig[] = [
  {
    id: 'default-doubao-1',
    name: '豆包默认配置',
    provider: 'doubao',
    doubaoAppId: '',
    doubaoAccessKey: '',
    doubaoSecretKey: '',
    doubaoModel: 'doubao-lite-8k',
    maxTokens: 8192,
    temperature: 0.7,
    topP: 0.95,
    frequencyPenalty: 0.0,
    presencePenalty: 0.0,
    isActive: true,
    isDefault: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-openai-1',
    name: 'OpenAI默认配置',
    provider: 'openai',
    openaiApiKey: '',
    openaiModel: 'gpt-3.5-turbo',
    openaiBaseUrl: 'https://api.openai.com/v1',
    maxTokens: 4096,
    temperature: 0.7,
    topP: 0.95,
    frequencyPenalty: 0.0,
    presencePenalty: 0.0,
    isActive: false,
    isDefault: false,
    createdAt: new Date().toISOString()
  }
];

export const useModelStore = create<ModelStore>()(
  persist(
    (set, get) => ({
      configs: DEFAULT_CONFIGS,
      activeConfigId: 'default-doubao-1',
      isLoading: false,
      error: null,
      
      setConfigs: (configs) => set({ configs }),
      
      addConfig: (config) => set((state) => ({
        configs: [...state.configs, config]
      })),
      
      updateConfig: (configId, updates) => set((state) => ({
        configs: state.configs.map(config =>
          config.id === configId ? { ...config, ...updates } : config
        )
      })),
      
      deleteConfig: (configId) => set((state) => {
        const newConfigs = state.configs.filter(config => config.id !== configId);
        const newActiveId = state.activeConfigId === configId 
          ? newConfigs.find(c => c.isDefault)?.id || newConfigs[0]?.id || null
          : state.activeConfigId;
        
        return {
          configs: newConfigs,
          activeConfigId: newActiveId
        };
      }),
      
      setActiveConfig: (configId) => set((state) => ({
        activeConfigId: configId,
        configs: state.configs.map(config => ({
          ...config,
          isActive: config.id === configId
        }))
      })),
      
      testConfig: async (configId) => {
        const config = get().getConfigById(configId);
        if (!config) {
          throw new Error('配置不存在');
        }
        
        try {
          set({ isLoading: true, error: null });
          
          if (config.provider === 'doubao') {
            if (!config.doubaoAppId || !config.doubaoAccessKey || !config.doubaoSecretKey) {
              throw new Error('豆包配置信息不完整');
            }
            
            // TODO: 集成实际的豆包API测试
            console.log('测试豆包配置:', config.name);
            
            // 模拟API测试延迟
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            // 模拟测试结果
            const testResult = Math.random() > 0.2; // 80%成功率
            
            if (!testResult) {
              throw new Error('豆包API连接失败，请检查配置信息');
            }
            
          } else if (config.provider === 'openai') {
            if (!config.openaiApiKey) {
              throw new Error('OpenAI API密钥不能为空');
            }
            
            // TODO: 集成实际的OpenAI API测试
            console.log('测试OpenAI配置:', config.name);
            
            // 模拟API测试延迟
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            // 模拟测试结果
            const testResult = Math.random() > 0.2; // 80%成功率
            
            if (!testResult) {
              throw new Error('OpenAI API连接失败，请检查API密钥');
            }
          }
          
          return true;
          
        } catch (error: any) {
          set({ error: error.message });
          return false;
        } finally {
          set({ isLoading: false });
        }
      },
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      setError: (error) => set({ error }),
      
      clearError: () => set({ error: null }),
      
      getConfigById: (configId) => {
        const state = get();
        return state.configs.find(config => config.id === configId);
      },
      
      getActiveConfig: () => {
        const state = get();
        return state.configs.find(config => config.id === state.activeConfigId);
      },
      
      getSystemConfigs: () => {
        const state = get();
        return state.configs.filter(config => config.isDefault);
      },
      
      getCustomConfigs: () => {
        const state = get();
        return state.configs.filter(config => !config.isDefault);
      },
      
      getConfigsByProvider: (provider) => {
        const state = get();
        return state.configs.filter(config => config.provider === provider);
      },
      
      validateDoubaoConfig: (appId, accessKey, secretKey) => {
        if (!appId || !accessKey || !secretKey) {
          return false;
        }
        
        // 简单的格式验证
        const appIdPattern = /^\\d+$/;
        const keyPattern = /^[a-zA-Z0-9_-]+$/;
        
        return appIdPattern.test(appId) && 
               keyPattern.test(accessKey) && 
               keyPattern.test(secretKey);
      },
      
      validateOpenAIConfig: (apiKey, baseUrl) => {
        if (!apiKey) {
          return false;
        }
        
        // 简单的API密钥格式验证
        const apiKeyPattern = /^sk-[a-zA-Z0-9]+$/;
        
        if (!apiKeyPattern.test(apiKey)) {
          return false;
        }
        
        // 如果有提供baseUrl，验证URL格式
        if (baseUrl) {
          try {
            new URL(baseUrl);
          } catch {
            return false;
          }
        }
        
        return true;
      },
      
      encryptSensitiveData: (data) => {
        // TODO: 集成实际的加密算法
        // 这里使用简单的base64编码作为示例，实际项目中应该使用更强的加密
        return btoa(data);
      },
      
      decryptSensitiveData: (encryptedData) => {
        // TODO: 集成实际的解密算法
        // 这里使用简单的base64解码作为示例，实际项目中应该使用更强的加密
        try {
          return atob(encryptedData);
        } catch {
          return encryptedData;
        }
      }
    }),
    {
      name: STORAGE_KEYS.MODEL_CONFIGS,
      partialize: (state) => ({
        configs: state.configs,
        activeConfigId: state.activeConfigId
      })
    }
  )
);