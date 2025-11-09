import { create } from 'zustand';
import { message } from 'antd';

interface UIStore {
  // 加载状态
  isLoading: boolean;
  loadingMessage: string;
  
  // 错误状态
  error: string | null;
  errorDetails: string | null;
  
  // 通知状态
  notification: {
    type: 'success' | 'error' | 'warning' | 'info' | null;
    message: string;
    description?: string;
  };
  
  // 模态框状态
  modals: {
    settings: boolean;
    about: boolean;
    help: boolean;
  };
  
  // 操作函数
  setLoading: (loading: boolean, message?: string) => void;
  setError: (error: string, details?: string) => void;
  clearError: () => void;
  showNotification: (type: 'success' | 'error' | 'warning' | 'info', message: string, description?: string) => void;
  clearNotification: () => void;
  setModalVisible: (modal: keyof UIStore['modals'], visible: boolean) => void;
  
  // 消息函数
  showSuccess: (msg: string) => void;
  showError: (msg: string) => void;
  showWarning: (msg: string) => void;
  showInfo: (msg: string) => void;
}

export const useUIStore = create<UIStore>()((set, get) => ({
  isLoading: false,
  loadingMessage: '',
  error: null,
  errorDetails: null,
  notification: {
    type: null,
    message: '',
    description: undefined
  },
  modals: {
    settings: false,
    about: false,
    help: false
  },
  
  setLoading: (loading, message = '') => set({ 
    isLoading: loading, 
    loadingMessage: message 
  }),
  
  setError: (error, details) => set({ 
    error, 
    errorDetails: details 
  }),
  
  clearError: () => set({ 
    error: null, 
    errorDetails: null 
  }),
  
  showNotification: (type, msg, description) => {
    set({
      notification: { type, message: msg, description }
    });
    
    // 使用 Ant Design 的消息组件
    switch (type) {
      case 'success':
        message.success(msg);
        break;
      case 'error':
        message.error(msg);
        break;
      case 'warning':
        message.warning(msg);
        break;
      case 'info':
        message.info(msg);
        break;
    }
  },
  
  clearNotification: () => set({
    notification: {
      type: null,
      message: '',
      description: undefined
    }
  }),
  
  setModalVisible: (modal, visible) => set((state) => ({
    modals: {
      ...state.modals,
      [modal]: visible
    }
  })),
  
  showSuccess: (msg) => {
    message.success(msg);
  },
  
  showError: (msg) => {
    message.error(msg);
  },
  
  showWarning: (msg) => {
    message.warning(msg);
  },
  
  showInfo: (msg) => {
    message.info(msg);
  }
}));