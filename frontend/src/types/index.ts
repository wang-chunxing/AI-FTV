// 任务状态枚举
export enum TaskStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed'
}

// 文件类型枚举
export enum FileType {
  PDF = 'pdf',
  DOCX = 'docx',
  TXT = 'txt',
  MD = 'md'
}

// 上传文件接口
export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string; // 原始MIME或显示类型
  uploadTime: string; // ISO字符串
  taskId: string;
  status?: TaskStatus;
}

// 任务进度接口
export interface TaskProgress {
  taskId: string;
  status: TaskStatus;
  progress: number; // 0-100
  currentStep: string;
  message: string;
  estimatedTime?: number; // 预计剩余时间（秒）
}

// 播客任务接口（与后端字段对齐）
export interface PodcastTask {
  id: string;
  filename: string;
  originalFilename?: string;
  status: TaskStatus;
  progress: number;
  message?: string;
  audioUrl?: string;
  duration?: number; // 音频时长（秒）
  createdAt: string; // ISO字符串
  updatedAt?: string; // ISO字符串
  startedAt?: string; // ISO字符串
  completedAt?: string; // ISO字符串
  error?: string;
}

// 音频播放器状态
export interface PlayerState {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
}

// API响应接口
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

// 上传响应接口
export interface UploadResponse {
  taskId: string;
  fileName: string;
  status: TaskStatus;
}

// 进度响应接口
export interface ProgressResponse {
  taskId: string;
  progress: number;
  status: TaskStatus;
  currentStep: string;
  message: string;
}

// WebSocket消息接口
export interface WebSocketMessage {
  type: 'progress' | 'status' | 'error' | 'complete';
  taskId: string;
  data?: any;
  message?: string;
}

// 音色配置接口
export interface VoiceConfig {
  id: string;
  name: string;
  description?: string;
  voiceType: 'male' | 'female' | 'neutral';
  language: string;
  provider: 'doubao' | 'custom';
  // 豆包音色参数
  appId?: string;
  voiceId?: string;
  speed?: number; // 语速 0.5-2.0
  pitch?: number; // 音调 -20到20
  volume?: number; // 音量 0-100
  // 自定义参数
  customParams?: Record<string, any>;
  isActive?: boolean;
  isDefault?: boolean;
  isSystem?: boolean;
  createdAt: string;
  updatedAt?: string;
}

// 提示词模板接口
export interface PromptTemplate {
  id: string;
  name: string;
  description?: string;
  content: string;
  category: 'general' | 'education' | 'business' | 'entertainment' | 'custom';
  language: string;
  variables?: string[]; // 模板变量，如 {title}, {content}
  isActive?: boolean;
  isDefault?: boolean;
  isSystem?: boolean;
  usageCount?: number;
  createdAt: string;
  updatedAt?: string;
}

// 模型配置接口
export interface ModelConfig {
  id: string;
  name: string;
  provider: 'doubao' | 'openai' | 'custom';
  // 豆包模型配置
  doubaoAppId?: string;
  doubaoAccessKey?: string;
  doubaoSecretKey?: string;
  doubaoModel?: string;
  // OpenAI配置
  openaiApiKey?: string;
  openaiModel?: string;
  openaiBaseUrl?: string;
  // 通用配置
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  isActive?: boolean;
  isDefault?: boolean;
  createdAt: string;
  updatedAt?: string;
}

// 系统配置接口
export interface SystemConfig {
  id: string;
  audioOutputFormat: 'mp3' | 'wav' | 'm4a';
  audioQuality: 'low' | 'medium' | 'high';
  maxFileSize: number; // MB
  maxAudioDuration: number; // 分钟
  enableBatchProcessing: boolean;
  enableAutoRetry: boolean;
  retryAttempts: number;
  enableScriptPersistence: boolean;
  enableDocumentPreview: boolean;
  enableVoicePreview: boolean;
  storageProvider: 'local' | 's3' | 'minio';
  createdAt: string;
  updatedAt?: string;
}

// 用户配置接口
export interface UserConfig {
  id: string;
  userId: string;
  defaultVoiceId?: string;
  defaultPromptTemplateId?: string;
  defaultModelConfigId?: string;
  preferredLanguage: string;
  theme: 'light' | 'dark' | 'auto';
  enableNotifications: boolean;
  enableAutoSave: boolean;
  createdAt: string;
  updatedAt?: string;
}

// 播客脚本接口
export interface PodcastScript {
  id: string;
  taskId: string;
  content: string; // 脚本内容
  segments: ScriptSegment[];
  metadata: {
    wordCount: number;
    estimatedDuration: number; // 预计时长（秒）
    language: string;
    voiceConfigId?: string;
    promptTemplateId?: string;
  };
  createdAt: string;
  updatedAt?: string;
}

// 脚本段落接口
export interface ScriptSegment {
  id: string;
  index: number;
  text: string;
  startTime?: number; // 开始时间（秒）
  endTime?: number; // 结束时间（秒）
  type: 'intro' | 'content' | 'transition' | 'outro';
  speaker?: string; // 说话人标识
  emphasis?: string[]; // 强调词汇
  pauseBefore?: number; // 前停顿（秒）
  pauseAfter?: number; // 后停顿（秒）
}

// 配置版本接口
export interface ConfigVersion {
  id: string;
  name: string;
  description?: string;
  configType: 'voice' | 'prompt' | 'model' | 'system';
  configId: string;
  version: number;
  changes: string;
  createdBy: string;
  createdAt: string;
  isActive: boolean;
  configs: {
    voices: VoiceConfig[];
    prompts: PromptTemplate[];
    models: ModelConfig[];
  };
}

// 配置导入导出接口
export interface ConfigExport {
  version: string;
  exportTime: string;
  voiceConfigs: VoiceConfig[];
  promptTemplates: PromptTemplate[];
  modelConfigs: ModelConfig[];
  systemConfig?: SystemConfig;
}

// 快速配置栏状态
export interface QuickConfigState {
  selectedVoiceId: string;
  selectedPromptTemplateId: string;
  isVoiceSelectorOpen: boolean;
  isPromptEditorOpen: boolean;
  customPrompt: string;
}