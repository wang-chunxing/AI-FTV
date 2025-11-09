import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { VoiceConfig } from '../types';
import { STORAGE_KEYS } from '../constants';

interface VoiceStore {
  voices: VoiceConfig[];
  defaultVoiceId: string | null;
  isLoading: boolean;
  error: string | null;
  
  // 操作函数
  setVoices: (voices: VoiceConfig[]) => void;
  addVoice: (voice: VoiceConfig) => void;
  updateVoice: (voiceId: string, updates: Partial<VoiceConfig>) => void;
  deleteVoice: (voiceId: string) => void;
  setDefaultVoice: (voiceId: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  
  // 获取函数
  getVoiceById: (voiceId: string) => VoiceConfig | undefined;
  getDefaultVoice: () => VoiceConfig | undefined;
  getSystemVoices: () => VoiceConfig[];
  getCustomVoices: () => VoiceConfig[];
  getVoicesByProvider: (provider: string) => VoiceConfig[];
  
  // 预览函数
  previewVoice: (voiceId: string) => Promise<void>;
  // 迁移/校验：确保官方音色集存在
  hydrateVoices: () => void;
}

// 火山引擎官方音色配置（用户提供的核心数据）
const VOLCANO_OFFICIAL_VOICES: VoiceConfig[] = [
  {
    id: 'volc-zh-female-wanqudashu-moon',
    name: '湾区大叔',
    description: '中文女声，湾区大叔风格，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_female_wanqudashu_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/wanqudashu'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-daimengchuanmei-moon',
    name: '呆萌川妹',
    description: '中文女声，呆萌川妹风格，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_female_daimengchuanmei_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/daimengchuanmei'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-guozhoudege-moon',
    name: '广州德哥',
    description: '中文男声，广州德哥风格，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_male_guozhoudege_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/guozhoudege'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-beijingxiaoye-moon',
    name: '北京小爷',
    description: '中文男声，北京小爷风格，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_male_beijingxiaoye_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/beijingxiaoye'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-shaonianzixin-moon',
    name: '少年梓辛 / Brayan',
    description: '中文男声，少年梓辛风格，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_male_shaonianzixin_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/shaonianzixin'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-meilinvyou-moon',
    name: '魅力女友',
    description: '中文女声，魅力女友风格，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_female_meilinvyou_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/meilinvyou'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-shenyeboke-moon',
    name: '深夜播客',
    description: '中文男声，深夜播客风格，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_male_shenyeboke_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/shenyeboke'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-sajiaonvyou-moon',
    name: '柔美女友',
    description: '中文女声，柔美女友风格，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_female_sajiaonvyou_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/sajiaonvyou'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-yuanqinvyou-moon',
    name: '撒娇学妹',
    description: '中文女声，撒娇学妹风格，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_female_yuanqinvyou_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/yuanqinvyou'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-haoyuxiaoge-moon',
    name: '浩宇小哥',
    description: '中文男声，浩宇小哥风格，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'custom',
    voiceId: 'zh_male_haoyuxiaoge_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: {
      resourceId: 'volc.service_type.10048',
      serviceType: 'BigTTS',
      demoLink: 'https://example.com/demo/haoyuxiaoge'
    },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  }
];

// 豆包音色配置（原有）
const DOUBAO_VOICES: VoiceConfig[] = [
  {
    id: 'default-female-1',
    name: '标准女声',
    description: '清晰自然的女性声音',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'doubao',
    voiceId: 'zh_female_qingxin',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    isDefault: true,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-male-1',
    name: '标准男声',
    description: '沉稳自然的男性声音',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'doubao',
    voiceId: 'zh_male_zhixin',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-neutral-1',
    name: '中性声音',
    description: '温和中性的声音',
    voiceType: 'neutral',
    language: 'zh-CN',
    provider: 'doubao',
    voiceId: 'zh_neutral_yunxi',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  }
];

// 仅使用火山引擎官方音色（移除不存在的标准女声/男声/中性）
const DEFAULT_VOICES: VoiceConfig[] = [
  ...VOLCANO_OFFICIAL_VOICES,
  // 补充缺失的官方音色（根据用户提供的列表）
  {
    id: 'volc-zh-female-wanqudashu-moon',
    name: '湾区大叔',
    description: '湾区风格，大叔音色，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_female_wanqudashu_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-daimengchuanmei-moon',
    name: '呆萌川妹',
    description: '川妹子风格，呆萌可爱，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_female_daimengchuanmei_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-guozhoudege-moon',
    name: '广州德哥',
    description: '广州风格，德哥音色，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_male_guozhoudege_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-beijingxiaoye-moon',
    name: '北京小爷',
    description: '北京风格，小爷音色，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_male_beijingxiaoye_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-shaonianzixin-moon',
    name: '少年梓辛/Brayan',
    description: '少年风格，梓辛/Brayan音色，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_male_shaonianzixin_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-female-yuanqinvyou-moon',
    name: '撒娇学妹',
    description: '元气学妹风格，撒娇可爱，月光场景',
    voiceType: 'female',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_female_yuanqinvyou_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'volc-zh-male-haoyuxiaoge-moon',
    name: '好雨小哥',
    description: '清新自然风格，小哥音色，月光场景',
    voiceType: 'male',
    language: 'zh-CN',
    provider: 'volcano',
    voiceId: 'zh_male_haoyuxiaoge_moon_bigtts',
    speed: 1.0,
    pitch: 0,
    volume: 80,
    customParams: { resourceId: 'volc.service_type.10048', serviceType: 'BigTTS' },
    isDefault: false,
    isSystem: true,
    createdAt: new Date().toISOString()
  }
];

export const useVoiceStore = create<VoiceStore>()(
  persist(
    (set, get) => ({
      voices: DEFAULT_VOICES,
      // 设置默认为火山官方音色（可按需调整）
      defaultVoiceId: 'volc-zh-female-meilinvyou-moon',
      isLoading: false,
      error: null,
      
      setVoices: (voices) => set({ voices }),
      
      addVoice: (voice) => set((state) => ({
        voices: [...state.voices, voice]
      })),
      
      updateVoice: (voiceId, updates) => set((state) => ({
        voices: state.voices.map(voice =>
          voice.id === voiceId ? { ...voice, ...updates } : voice
        )
      })),
      
      deleteVoice: (voiceId) => set((state) => {
        const newVoices = state.voices.filter(voice => voice.id !== voiceId);
        const newDefaultId = state.defaultVoiceId === voiceId 
          ? newVoices.find(v => v.isDefault)?.id || newVoices[0]?.id || null
          : state.defaultVoiceId;
        
        return {
          voices: newVoices,
          defaultVoiceId: newDefaultId
        };
      }),
      
      setDefaultVoice: (voiceId) => set((state) => ({
        defaultVoiceId: voiceId,
        voices: state.voices.map(voice => ({
          ...voice,
          isDefault: voice.id === voiceId
        }))
      })),
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      setError: (error) => set({ error }),
      
      clearError: () => set({ error: null }),
      
      getVoiceById: (voiceId) => {
        const state = get();
        return state.voices.find(voice => voice.id === voiceId);
      },
      
      getDefaultVoice: () => {
        const state = get();
        return state.voices.find(voice => voice.id === state.defaultVoiceId);
      },
      
      getSystemVoices: () => {
        const state = get();
        return state.voices.filter(voice => voice.isSystem);
      },
      
      getCustomVoices: () => {
        const state = get();
        return state.voices.filter(voice => !voice.isSystem);
      },
      
      getVoicesByProvider: (provider) => {
        const state = get();
        return state.voices.filter(voice => voice.provider === provider);
      },
      
      previewVoice: async (voiceId) => {
        const voice = get().getVoiceById(voiceId);
        if (!voice) {
          throw new Error('音色不存在');
        }
        
        // TODO: 集成实际的语音预览API
        console.log(`预览音色: ${voice.name}`);
        
        // 模拟预览延迟
        await new Promise(resolve => setTimeout(resolve, 1000));
      },

  // 确保用户提供的官方音色集已加载（处理持久化导致的缺失）
  hydrateVoices: () => {
        const state = get();
        // 1) 过滤掉不可用的 Doubao 音色以及用户反馈要移除的名称
        const filtered = state.voices.filter(v => {
          const removeByProvider = v.provider === 'doubao';
          const removeByName = ['标准女声', '标准男声', '中性声音'].includes(v.name);
          return !(removeByProvider || removeByName);
        });

        // 2) 注入官方音色（避免持久化导致缺失）
        const existingVoiceIds = new Set(filtered.map(v => v.voiceId));
        const requiredVoiceIds = new Set([
          'zh_female_wanqudashu_moon_bigtts',
          'zh_female_daimengchuanmei_moon_bigtts',
          'zh_male_guozhoudege_moon_bigtts',
          'zh_male_beijingxiaoye_moon_bigtts',
          'zh_male_shaonianzixin_moon_bigtts',
          'zh_female_meilinvyou_moon_bigtts',
          'zh_male_shenyeboke_moon_bigtts',
          'zh_female_sajiaonvyou_moon_bigtts',
          'zh_female_yuanqinvyou_moon_bigtts',
          'zh_male_haoyuxiaoge_moon_bigtts'
        ]);
        const missing = VOLCANO_OFFICIAL_VOICES.filter(v => requiredVoiceIds.has(v.voiceId) && !existingVoiceIds.has(v.voiceId));

        // 3) 去重合并（以 voiceId 作为唯一键）
        const mergedMap = new Map<string, typeof filtered[number]>();
        [...filtered, ...missing].forEach(v => {
          if (!mergedMap.has(v.voiceId!)) {
            mergedMap.set(v.voiceId!, v);
          }
        });

        // 4) 若默认音色已不存在或被移除，设置为火山官方默认
        let newDefaultId = state.defaultVoiceId;
        const hasDefault = newDefaultId && Array.from(mergedMap.values()).some(v => v.id === newDefaultId);
        if (!hasDefault) {
          newDefaultId = 'volc-zh-female-meilinvyou-moon';
        }

        set({ voices: Array.from(mergedMap.values()), defaultVoiceId: newDefaultId });
      }
    }),
    {
      name: STORAGE_KEYS.VOICE_CONFIGS,
      partialize: (state) => ({
        voices: state.voices,
        defaultVoiceId: state.defaultVoiceId
      })
    }
  )
);