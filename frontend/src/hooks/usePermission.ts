import React from 'react';
import { usePermissionStore } from '../stores/permissionStore';
import { PermissionType } from '../types/permission';

interface PermissionGuardProps {
  permission: PermissionType | PermissionType[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface RoleGuardProps {
  role: string | string[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

// 权限守卫组件 - 检查单个或多个权限
export const PermissionGuard: React.FC<PermissionGuardProps> = ({ 
  permission, 
  fallback = null, 
  children 
}) => {
  const { hasPermission, hasAnyPermission } = usePermissionStore();
  
  const hasRequiredPermission = Array.isArray(permission)
    ? hasAnyPermission(permission)
    : hasPermission(permission);
  
  return hasRequiredPermission ? React.createElement(React.Fragment, null, children) : React.createElement(React.Fragment, null, fallback);
};

// 角色守卫组件 - 检查角色
export const RoleGuard: React.FC<RoleGuardProps> = ({ 
  role, 
  fallback = null, 
  children 
}) => {
  const { hasRole, hasAnyRole } = usePermissionStore();
  
  const hasRequiredRole = Array.isArray(role)
    ? hasAnyRole(role as any)
    : hasRole(role as any);
  
  return hasRequiredRole ? React.createElement(React.Fragment, null, children) : React.createElement(React.Fragment, null, fallback);
};

// 管理员守卫组件
export const AdminGuard: React.FC<{ fallback?: React.ReactNode; children: React.ReactNode }> = ({ 
  fallback = null, 
  children 
}) => {
  const { isAdmin } = usePermissionStore();
  
  return isAdmin() ? React.createElement(React.Fragment, null, children) : React.createElement(React.Fragment, null, fallback);
};

// 系统管理员守卫组件
export const SystemAdminGuard: React.FC<{ fallback?: React.ReactNode; children: React.ReactNode }> = ({ 
  fallback = null, 
  children 
}) => {
  const { isSystemAdmin } = usePermissionStore();
  
  return isSystemAdmin() ? React.createElement(React.Fragment, null, children) : React.createElement(React.Fragment, null, fallback);
};

// Hook - 权限检查
export const usePermission = () => {
  const store = usePermissionStore();
  
  return {
    hasPermission: store.hasPermission,
    hasAnyPermission: store.hasAnyPermission,
    hasRole: store.hasRole,
    hasAnyRole: store.hasAnyRole,
    isAdmin: store.isAdmin,
    isSystemAdmin: store.isSystemAdmin,
    currentUser: store.currentUser,
    permissionCheck: store.getPermissionCheck()
  };
};

// Hook - 权限守卫（返回组件）
export const usePermissionGuard = () => {
  const { hasPermission, hasAnyPermission, hasRole, hasAnyRole, isAdmin, isSystemAdmin } = usePermissionStore();
  
  return {
    // 权限检查守卫
    withPermission: (permission: PermissionType | PermissionType[], render: () => React.ReactNode, fallback?: React.ReactNode) => {
      const hasRequiredPermission = Array.isArray(permission)
        ? hasAnyPermission(permission)
        : hasPermission(permission);
      
      return hasRequiredPermission ? render() : (fallback || null);
    },
    
    // 角色检查守卫
    withRole: (role: string | string[], render: () => React.ReactNode, fallback?: React.ReactNode) => {
      const hasRequiredRole = Array.isArray(role)
        ? hasAnyRole(role as any)
        : hasRole(role as any);
      
      return hasRequiredRole ? render() : (fallback || null);
    },
    
    // 管理员检查守卫
    withAdmin: (render: () => React.ReactNode, fallback?: React.ReactNode) => {
      return isAdmin() ? render() : (fallback || null);
    },
    
    // 系统管理员检查守卫
    withSystemAdmin: (render: () => React.ReactNode, fallback?: React.ReactNode) => {
      return isSystemAdmin() ? render() : (fallback || null);
    }
  };
};