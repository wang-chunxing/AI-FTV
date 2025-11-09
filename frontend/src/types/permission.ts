// 权限管理类型定义

// 用户角色枚举
export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  USER = 'user',
  GUEST = 'guest'
}

// 权限类型枚举
export enum PermissionType {
  // 系统管理权限
  SYSTEM_VIEW = 'system:view',
  SYSTEM_EDIT = 'system:edit',
  SYSTEM_DELETE = 'system:delete',
  
  // 配置管理权限
  CONFIG_VIEW = 'config:view',
  CONFIG_EDIT = 'config:edit',
  CONFIG_DELETE = 'config:delete',
  CONFIG_EXPORT = 'config:export',
  CONFIG_IMPORT = 'config:import',
  
  // 音色配置权限
  VOICE_VIEW = 'voice:view',
  VOICE_EDIT = 'voice:edit',
  VOICE_DELETE = 'voice:delete',
  VOICE_PREVIEW = 'voice:preview',
  
  // 模型配置权限
  MODEL_VIEW = 'model:view',
  MODEL_EDIT = 'model:edit',
  MODEL_DELETE = 'model:delete',
  MODEL_TEST = 'model:test',
  
  // 提示词模板权限
  PROMPT_VIEW = 'prompt:view',
  PROMPT_EDIT = 'prompt:edit',
  PROMPT_DELETE = 'prompt:delete',
  
  // 任务管理权限
  TASK_VIEW = 'task:view',
  TASK_CREATE = 'task:create',
  TASK_EDIT = 'task:edit',
  TASK_DELETE = 'task:delete',
  TASK_EXPORT = 'task:export',
  
  // 文件管理权限
  FILE_VIEW = 'file:view',
  FILE_UPLOAD = 'file:upload',
  FILE_DOWNLOAD = 'file:download',
  FILE_DELETE = 'file:delete',
  
  // 用户管理权限
  USER_VIEW = 'user:view',
  USER_EDIT = 'user:edit',
  USER_DELETE = 'user:delete',
  USER_ROLE_EDIT = 'user:role:edit'
}

// 权限项接口
export interface Permission {
  id: string;
  name: string;
  type: PermissionType;
  description: string;
  category: string;
  isSystem: boolean;
  createdAt: string;
  updatedAt?: string;
}

// 角色接口
export interface Role {
  id: string;
  name: string;
  role: UserRole;
  description: string;
  permissions: PermissionType[];
  isSystem: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt?: string;
}

// 用户接口
export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  roleId: string;
  permissions: PermissionType[];
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt?: string;
}

// 权限检查接口
export interface PermissionCheck {
  hasPermission: (permission: PermissionType) => boolean;
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  hasAnyPermission: (permissions: PermissionType[]) => boolean;
  isAdmin: () => boolean;
  isSystemAdmin: () => boolean;
}

// 角色权限映射
export const ROLE_PERMISSIONS: Record<UserRole, PermissionType[]> = {
  [UserRole.SUPER_ADMIN]: [
    PermissionType.SYSTEM_VIEW,
    PermissionType.SYSTEM_EDIT,
    PermissionType.SYSTEM_DELETE,
    PermissionType.CONFIG_VIEW,
    PermissionType.CONFIG_EDIT,
    PermissionType.CONFIG_DELETE,
    PermissionType.CONFIG_EXPORT,
    PermissionType.CONFIG_IMPORT,
    PermissionType.VOICE_VIEW,
    PermissionType.VOICE_EDIT,
    PermissionType.VOICE_DELETE,
    PermissionType.VOICE_PREVIEW,
    PermissionType.MODEL_VIEW,
    PermissionType.MODEL_EDIT,
    PermissionType.MODEL_DELETE,
    PermissionType.MODEL_TEST,
    PermissionType.PROMPT_VIEW,
    PermissionType.PROMPT_EDIT,
    PermissionType.PROMPT_DELETE,
    PermissionType.TASK_VIEW,
    PermissionType.TASK_CREATE,
    PermissionType.TASK_EDIT,
    PermissionType.TASK_DELETE,
    PermissionType.TASK_EXPORT,
    PermissionType.FILE_VIEW,
    PermissionType.FILE_UPLOAD,
    PermissionType.FILE_DOWNLOAD,
    PermissionType.FILE_DELETE,
    PermissionType.USER_VIEW,
    PermissionType.USER_EDIT,
    PermissionType.USER_DELETE,
    PermissionType.USER_ROLE_EDIT
  ],
  [UserRole.ADMIN]: [
    PermissionType.SYSTEM_VIEW,
    PermissionType.CONFIG_VIEW,
    PermissionType.CONFIG_EDIT,
    PermissionType.VOICE_VIEW,
    PermissionType.VOICE_EDIT,
    PermissionType.VOICE_DELETE,
    PermissionType.VOICE_PREVIEW,
    PermissionType.MODEL_VIEW,
    PermissionType.MODEL_EDIT,
    PermissionType.MODEL_DELETE,
    PermissionType.MODEL_TEST,
    PermissionType.PROMPT_VIEW,
    PermissionType.PROMPT_EDIT,
    PermissionType.PROMPT_DELETE,
    PermissionType.TASK_VIEW,
    PermissionType.TASK_CREATE,
    PermissionType.TASK_EDIT,
    PermissionType.TASK_DELETE,
    PermissionType.TASK_EXPORT,
    PermissionType.FILE_VIEW,
    PermissionType.FILE_UPLOAD,
    PermissionType.FILE_DOWNLOAD,
    PermissionType.FILE_DELETE,
    PermissionType.USER_VIEW,
    PermissionType.USER_EDIT
  ],
  [UserRole.MODERATOR]: [
    PermissionType.SYSTEM_VIEW,
    PermissionType.CONFIG_VIEW,
    PermissionType.VOICE_VIEW,
    PermissionType.VOICE_PREVIEW,
    PermissionType.MODEL_VIEW,
    PermissionType.MODEL_TEST,
    PermissionType.PROMPT_VIEW,
    PermissionType.TASK_VIEW,
    PermissionType.TASK_CREATE,
    PermissionType.TASK_EXPORT,
    PermissionType.FILE_VIEW,
    PermissionType.FILE_UPLOAD,
    PermissionType.FILE_DOWNLOAD,
    PermissionType.USER_VIEW
  ],
  [UserRole.USER]: [
    PermissionType.CONFIG_VIEW,
    PermissionType.VOICE_VIEW,
    PermissionType.VOICE_PREVIEW,
    PermissionType.MODEL_VIEW,
    PermissionType.PROMPT_VIEW,
    PermissionType.TASK_VIEW,
    PermissionType.TASK_CREATE,
    PermissionType.TASK_EXPORT,
    PermissionType.FILE_VIEW,
    PermissionType.FILE_UPLOAD,
    PermissionType.FILE_DOWNLOAD
  ],
  [UserRole.GUEST]: [
    PermissionType.CONFIG_VIEW,
    PermissionType.VOICE_VIEW,
    PermissionType.MODEL_VIEW,
    PermissionType.PROMPT_VIEW,
    PermissionType.TASK_VIEW,
    PermissionType.FILE_VIEW
  ]
};

// 权限分类配置
export const PERMISSION_CATEGORIES = [
  {
    key: 'system',
    name: '系统管理',
    description: '系统级别的管理权限'
  },
  {
    key: 'config',
    name: '配置管理',
    description: '各种配置的管理权限'
  },
  {
    key: 'voice',
    name: '音色管理',
    description: '音色配置的管理权限'
  },
  {
    key: 'model',
    name: '模型管理',
    description: '模型配置的管理权限'
  },
  {
    key: 'prompt',
    name: '提示词管理',
    description: '提示词模板的管理权限'
  },
  {
    key: 'task',
    name: '任务管理',
    description: '播客生成任务的管理权限'
  },
  {
    key: 'file',
    name: '文件管理',
    description: '文件上传下载的管理权限'
  },
  {
    key: 'user',
    name: '用户管理',
    description: '用户账户的管理权限'
  }
];