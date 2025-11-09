import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import { API_BASE_URL } from '../constants';
import { ApiResponse } from '../types';

// 创建axios实例
const httpClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 30秒超时
  // 注意：不要在全局设置 Content-Type 为 application/json。
  // 这样会导致 FormData 上传被错误地按 JSON 处理，从而后端拿不到 request.files。
  // 让浏览器/axios根据请求体自动设置正确的 Content-Type。
});

// 请求拦截器
httpClient.interceptors.request.use(
  (config) => {
    // 可以在这里添加认证token等
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
httpClient.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  (error: AxiosError) => {
    if (error.response) {
      // 服务器响应错误
      const { status, data } = error.response;
      console.error(`HTTP Error ${status}:`, data);
      
      // 可以根据不同的状态码进行不同的处理
      let errorMessage = '请求失败';
      switch (status) {
        case 400:
          errorMessage = '请求参数错误';
          break;
        case 401:
          errorMessage = '未授权访问';
          // 可以在这里处理登录过期
          break;
        case 403:
          errorMessage = '访问被拒绝';
          break;
        case 404:
          errorMessage = '请求的资源不存在';
          break;
        case 408:
          errorMessage = '请求超时';
          break;
        case 413:
          errorMessage = '文件过大';
          break;
        case 429:
          errorMessage = '请求过于频繁';
          break;
        case 500:
          errorMessage = '服务器内部错误';
          break;
        case 502:
          errorMessage = '网关错误';
          break;
        case 503:
          errorMessage = '服务暂时不可用';
          break;
        case 504:
          errorMessage = '网关超时';
          break;
        default:
          errorMessage = `请求失败 (${status})`;
      }
      
      // 创建新的错误对象，包含更友好的错误信息
      const enhancedError = new Error(errorMessage);
      (enhancedError as any).status = status;
      (enhancedError as any).originalError = error;
      
      return Promise.reject(enhancedError);
    } else if (error.request) {
      // 请求发出但没有收到响应
      console.error('Network Error:', error.message);
      const networkError = new Error('网络连接失败，请检查网络连接');
      (networkError as any).originalError = error;
      return Promise.reject(networkError);
    } else {
      // 请求配置错误
      console.error('Request Setup Error:', error.message);
      const setupError = new Error('请求配置错误');
      (setupError as any).originalError = error;
      return Promise.reject(setupError);
    }
  }
);

// 封装HTTP方法
export const http = {
  get: async <T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> => {
    try {
      const response = await httpClient.get(url, config);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  post: async <T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> => {
    try {
      const response = await httpClient.post(url, data, config);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  put: async <T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> => {
    try {
      const response = await httpClient.put(url, data, config);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  delete: async <T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> => {
    try {
      const response = await httpClient.delete(url, config);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // 上传文件（带进度回调）
  upload: async <T = any>(url: string, file: File, onProgress?: (progress: number) => void, extraFormFields?: Record<string, any>): Promise<ApiResponse<T>> => {
    const formData = new FormData();
    formData.append('file', file);
    // 附加额外的表单字段（如 voiceId、promptTemplateId、customPrompt）
    if (extraFormFields) {
      Object.entries(extraFormFields).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });
    }
    
    try {
      const response = await httpClient.post<ApiResponse<T>>(url, formData, {
        // 不要手动设置 Content-Type，浏览器会自动设置并附加正确的 boundary
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total && onProgress) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(progress);
          }
        },
        timeout: 300000, // 5分钟超时
      });
      
      return response.data;
    } catch (error) {
      if (axios.isCancel(error)) {
        throw new Error('上传已取消');
      }
      throw error;
    }
  },
};

export default httpClient;