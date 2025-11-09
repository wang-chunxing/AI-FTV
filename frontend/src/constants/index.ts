// API基础配置
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001';

// WebSocket配置（Socket.IO建议使用http(s)基础URL）
export const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL || 'http://localhost:5001';

// 文件上传配置
export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
export const SUPPORTED_FILE_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown'
];

// 支持的文件扩展名
export const SUPPORTED_FILE_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md'];

// 音频播放器配置
export const DEFAULT_VOLUME = 0.8;
export const DEFAULT_PLAYBACK_RATE = 1.0;
export const PLAYBACK_RATES = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

// 进度更新间隔（毫秒）
export const PROGRESS_UPDATE_INTERVAL = 1000;

// 错误消息
export const ERROR_MESSAGES = {
  FILE_TOO_LARGE: '文件大小超过限制（最大50MB）',
  UNSUPPORTED_FILE_TYPE: '不支持的文件类型',
  UPLOAD_FAILED: '文件上传失败',
  PROCESSING_FAILED: '文档处理失败',
  NETWORK_ERROR: '网络连接错误',
  SERVER_ERROR: '服务器错误'
};

// 成功消息
export const SUCCESS_MESSAGES = {
  UPLOAD_SUCCESS: '文件上传成功',
  PROCESSING_COMPLETE: '文档处理完成',
  TASK_CREATED: '任务创建成功'
};

// 页面路由
export const ROUTES = {
  HOME: '/',
  UPLOAD: '/upload',
  PROCESSING: '/processing/:taskId',
  PLAYER: '/player/:taskId',
  HISTORY: '/history',
  CONFIG_CENTER: '/config',
  VOICE_CONFIG: '/config/voices',
  PROMPT_CONFIG: '/config/prompts',
  MODEL_CONFIG: '/config/models',
  SYSTEM_CONFIG: '/config/system'
};

// 本地存储键名
export const STORAGE_KEYS = {
  TASK_HISTORY: 'ai_ftv_task_history',
  PLAYER_SETTINGS: 'ai_ftv_player_settings',
  USER_PREFERENCES: 'ai_ftv_user_preferences',
  VOICE_CONFIGS: 'ai_ftv_voice_configs',
  PROMPT_TEMPLATES: 'ai_ftv_prompt_templates',
  MODEL_CONFIGS: 'ai_ftv_model_configs',
  SYSTEM_CONFIG: 'ai_ftv_system_config',
  QUICK_CONFIG: 'ai_ftv_quick_config',
  PODCAST_SCRIPTS: 'ai_ftv_podcast_scripts',
  CONFIG_VERSIONS: 'ai_ftv_config_versions',
  PERMISSION_CONFIGS: 'ai_ftv_permission_configs'
};

// 文件类型枚举
export enum FileType {
  PDF = 'pdf',
  DOCX = 'docx',
  TXT = 'txt',
  MD = 'md'
}