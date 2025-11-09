import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  User, 
  Role, 
  Permission, 
  PermissionType, 
  UserRole, 
  PermissionCheck,
  ROLE_PERMISSIONS 
} from '../types/permission';
import { STORAGE_KEYS } from '../constants';

interface PermissionStore {
  // 当前用户
  currentUser: User | null;
  
  // 角色列表
  roles: Role[];
  
  // 权限列表
  permissions: Permission[];
  
  // 加载状态
  isLoading: boolean;
  error: string | null;
  
  // 用户相关操作
  setCurrentUser: (user: User | null) => void;
  updateCurrentUser: (updates: Partial<User>) => void;
  logout: () => void;
  
  // 角色管理
  addRole: (role: Role) => void;
  updateRole: (roleId: string, updates: Partial<Role>) => void;
  deleteRole: (roleId: string) => void;
  getRoleById: (roleId: string) => Role | undefined;
  getRoleByName: (roleName: UserRole) => Role | undefined;
  
  // 权限管理
  addPermission: (permission: Permission) => void;
  updatePermission: (permissionId: string, updates: Partial<Permission>) => void;
  deletePermission: (permissionId: string) => void;
  getPermissionByType: (type: PermissionType) => Permission | undefined;
  
  // 权限检查
  hasPermission: (permission: PermissionType) => boolean;
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  hasAnyPermission: (permissions: PermissionType[]) => boolean;
  isAdmin: () => boolean;
  isSystemAdmin: () => boolean;
  
  // 工具函数
  getPermissionCheck: () => PermissionCheck;
  
  // 状态管理
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
}

// 默认系统角色
const DEFAULT_ROLES: Role[] = [
  {
    id: 'role-super-admin',
    name: '超级管理员',
    role: UserRole.SUPER_ADMIN,
    description: '拥有系统的所有权限',
    permissions: ROLE_PERMISSIONS[UserRole.SUPER_ADMIN],
    isSystem: true,
    isDefault: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'role-admin',
    name: '管理员',
    role: UserRole.ADMIN,
    description: '拥有大部分管理权限',
    permissions: ROLE_PERMISSIONS[UserRole.ADMIN],
    isSystem: true,
    isDefault: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'role-moderator',
    name: '审核员',
    role: UserRole.MODERATOR,
    description: '拥有审核和内容管理权限',
    permissions: ROLE_PERMISSIONS[UserRole.MODERATOR],
    isSystem: true,
    isDefault: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'role-user',
    name: '普通用户',
    role: UserRole.USER,
    description: '拥有基本使用权限',
    permissions: ROLE_PERMISSIONS[UserRole.USER],
    isSystem: true,
    isDefault: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'role-guest',
    name: '访客',
    role: UserRole.GUEST,
    description: '仅拥有查看权限',
    permissions: ROLE_PERMISSIONS[UserRole.GUEST],
    isSystem: true,
    isDefault: false,
    createdAt: new Date().toISOString()
  }
];

// 默认权限定义
const DEFAULT_PERMISSIONS: Permission[] = [
  // 系统管理权限
  {
    id: 'perm-system-view',
    name: '查看系统信息',
    type: PermissionType.SYSTEM_VIEW,
    description: '查看系统配置和状态信息',
    category: 'system',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-system-edit',
    name: '编辑系统配置',
    type: PermissionType.SYSTEM_EDIT,
    description: '修改系统配置参数',
    category: 'system',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-system-delete',
    name: '删除系统配置',
    type: PermissionType.SYSTEM_DELETE,
    description: '删除系统配置项',
    category: 'system',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 配置管理权限
  {
    id: 'perm-config-view',
    name: '查看配置',
    type: PermissionType.CONFIG_VIEW,
    description: '查看各种配置信息',
    category: 'config',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-config-edit',
    name: '编辑配置',
    type: PermissionType.CONFIG_EDIT,
    description: '修改配置信息',
    category: 'config',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-config-delete',
    name: '删除配置',
    type: PermissionType.CONFIG_DELETE,
    description: '删除配置项',
    category: 'config',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 音色配置权限
  {
    id: 'perm-voice-view',
    name: '查看音色配置',
    type: PermissionType.VOICE_VIEW,
    description: '查看音色配置信息',
    category: 'voice',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-voice-edit',
    name: '编辑音色配置',
    type: PermissionType.VOICE_EDIT,
    description: '修改音色配置',
    category: 'voice',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-voice-delete',
    name: '删除音色配置',
    type: PermissionType.VOICE_DELETE,
    description: '删除音色配置',
    category: 'voice',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-voice-preview',
    name: '预览音色',
    type: PermissionType.VOICE_PREVIEW,
    description: '预览音色效果',
    category: 'voice',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 模型配置权限
  {
    id: 'perm-model-view',
    name: '查看模型配置',
    type: PermissionType.MODEL_VIEW,
    description: '查看模型配置信息',
    category: 'model',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-model-edit',
    name: '编辑模型配置',
    type: PermissionType.MODEL_EDIT,
    description: '修改模型配置',
    category: 'model',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-model-delete',
    name: '删除模型配置',
    type: PermissionType.MODEL_DELETE,
    description: '删除模型配置',
    category: 'model',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-model-test',
    name: '测试模型',
    type: PermissionType.MODEL_TEST,
    description: '测试模型功能',
    category: 'model',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 提示词权限
  {
    id: 'perm-prompt-view',
    name: '查看提示词模板',
    type: PermissionType.PROMPT_VIEW,
    description: '查看提示词模板',
    category: 'prompt',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-prompt-edit',
    name: '编辑提示词模板',
    type: PermissionType.PROMPT_EDIT,
    description: '修改提示词模板',
    category: 'prompt',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-prompt-delete',
    name: '删除提示词模板',
    type: PermissionType.PROMPT_DELETE,
    description: '删除提示词模板',
    category: 'prompt',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 任务权限
  {
    id: 'perm-task-view',
    name: '查看任务',
    type: PermissionType.TASK_VIEW,
    description: '查看播客生成任务',
    category: 'task',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-task-create',
    name: '创建任务',
    type: PermissionType.TASK_CREATE,
    description: '创建新的播客生成任务',
    category: 'task',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-task-edit',
    name: '编辑任务',
    type: PermissionType.TASK_EDIT,
    description: '修改任务信息',
    category: 'task',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-task-delete',
    name: '删除任务',
    type: PermissionType.TASK_DELETE,
    description: '删除任务',
    category: 'task',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-task-export',
    name: '导出任务',
    type: PermissionType.TASK_EXPORT,
    description: '导出任务结果',
    category: 'task',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 文件权限
  {
    id: 'perm-file-view',
    name: '查看文件',
    type: PermissionType.FILE_VIEW,
    description: '查看文件列表',
    category: 'file',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-file-upload',
    name: '上传文件',
    type: PermissionType.FILE_UPLOAD,
    description: '上传文件',
    category: 'file',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-file-download',
    name: '下载文件',
    type: PermissionType.FILE_DOWNLOAD,
    description: '下载文件',
    category: 'file',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-file-delete',
    name: '删除文件',
    type: PermissionType.FILE_DELETE,
    description: '删除文件',
    category: 'file',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  
  // 用户权限
  {
    id: 'perm-user-view',
    name: '查看用户',
    type: PermissionType.USER_VIEW,
    description: '查看用户信息',
    category: 'user',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-user-edit',
    name: '编辑用户',
    type: PermissionType.USER_EDIT,
    description: '修改用户信息',
    category: 'user',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-user-delete',
    name: '删除用户',
    type: PermissionType.USER_DELETE,
    description: '删除用户',
    category: 'user',
    isSystem: true,
    createdAt: new Date().toISOString()
  },
  {
    id: 'perm-user-role-edit',
    name: '编辑用户角色',
    type: PermissionType.USER_ROLE_EDIT,
    description: '修改用户角色和权限',
    category: 'user',
    isSystem: true,
    createdAt: new Date().toISOString()
  }
];

// 默认管理员用户
const DEFAULT_ADMIN_USER: User = {
  id: 'user-admin-001',
  username: 'admin',
  email: 'admin@example.com',
  role: UserRole.ADMIN,
  roleId: 'role-admin',
  permissions: ROLE_PERMISSIONS[UserRole.ADMIN],
  isActive: true,
  createdAt: new Date().toISOString()
};

export const usePermissionStore = create<PermissionStore>()(
  persist(
    (set, get) => ({
      currentUser: DEFAULT_ADMIN_USER,
      roles: DEFAULT_ROLES,
      permissions: DEFAULT_PERMISSIONS,
      isLoading: false,
      error: null,
      
      setCurrentUser: (user) => set({ currentUser: user }),
      
      updateCurrentUser: (updates) => set((state) => ({
        currentUser: state.currentUser ? { ...state.currentUser, ...updates } : null
      })),
      
      logout: () => set({ currentUser: null }),
      
      addRole: (role) => set((state) => ({
        roles: [...state.roles, role]
      })),
      
      updateRole: (roleId, updates) => set((state) => ({
        roles: state.roles.map(role =>
          role.id === roleId ? { ...role, ...updates } : role
        )
      })),
      
      deleteRole: (roleId) => set((state) => ({
        roles: state.roles.filter(role => role.id !== roleId)
      })),
      
      getRoleById: (roleId) => {
        const state = get();
        return state.roles.find(role => role.id === roleId);
      },
      
      getRoleByName: (roleName) => {
        const state = get();
        return state.roles.find(role => role.role === roleName);
      },
      
      addPermission: (permission) => set((state) => ({
        permissions: [...state.permissions, permission]
      })),
      
      updatePermission: (permissionId, updates) => set((state) => ({
        permissions: state.permissions.map(permission =>
          permission.id === permissionId ? { ...permission, ...updates } : permission
        )
      })),
      
      deletePermission: (permissionId) => set((state) => ({
        permissions: state.permissions.filter(permission => permission.id !== permissionId)
      })),
      
      getPermissionByType: (type) => {
        const state = get();
        return state.permissions.find(permission => permission.type === type);
      },
      
      hasPermission: (permission) => {
        const state = get();
        if (!state.currentUser) return false;
        
        // 超级管理员拥有所有权限
        if (state.currentUser.role === UserRole.SUPER_ADMIN) return true;
        
        return state.currentUser.permissions.includes(permission);
      },
      
      hasRole: (role) => {
        const state = get();
        if (!state.currentUser) return false;
        
        return state.currentUser.role === role;
      },
      
      hasAnyRole: (roles) => {
        const state = get();
        if (!state.currentUser) return false;
        
        return roles.includes(state.currentUser.role);
      },
      
      hasAnyPermission: (permissions) => {
        const state = get();
        if (!state.currentUser) return false;
        
        // 超级管理员拥有所有权限
        if (state.currentUser.role === UserRole.SUPER_ADMIN) return true;
        
        return permissions.some(permission => 
          state.currentUser!.permissions.includes(permission)
        );
      },
      
      isAdmin: () => {
        const state = get();
        if (!state.currentUser) return false;
        
        return [UserRole.ADMIN, UserRole.SUPER_ADMIN].includes(state.currentUser.role);
      },
      
      isSystemAdmin: () => {
        const state = get();
        if (!state.currentUser) return false;
        
        return state.currentUser.role === UserRole.SUPER_ADMIN;
      },
      
      getPermissionCheck: () => {
        const state = get();
        return {
          hasPermission: state.hasPermission,
          hasRole: state.hasRole,
          hasAnyRole: state.hasAnyRole,
          hasAnyPermission: state.hasAnyPermission,
          isAdmin: state.isAdmin,
          isSystemAdmin: state.isSystemAdmin
        };
      },
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      setError: (error) => set({ error }),
      
      clearError: () => set({ error: null })
    }),
    {
      name: STORAGE_KEYS.PERMISSION_CONFIGS,
      partialize: (state) => ({
        currentUser: state.currentUser,
        roles: state.roles,
        permissions: state.permissions
      })
    }
  )
);