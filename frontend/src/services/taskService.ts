import { http } from './httpClient';
import { 
  PodcastTask, 
  ProgressResponse, 
  TaskStatus,
  ApiResponse 
} from '../types';

// API端点
const API_ENDPOINTS = {
  upload: '/api/upload',
  tasks: '/api/tasks',
  progress: (taskId: string) => `/api/tasks/${taskId}/progress`,
  result: (taskId: string) => `/api/tasks/${taskId}/result`,
  script: (taskId: string) => `/api/tasks/${taskId}/script`,
  cancel: (taskId: string) => `/api/tasks/${taskId}/cancel`,
  retry: (taskId: string) => `/api/tasks/${taskId}/retry`,
};

// 后端任务对象字段与前端类型映射
const normalizeTask = (raw: any): PodcastTask => {
  if (!raw) throw new Error('任务数据为空');
  return {
    id: raw.id,
    filename: raw.filename || raw.fileName,
    originalFilename: raw.original_filename || raw.originalFilename,
    status: raw.status as TaskStatus,
    progress: typeof raw.progress === 'number' ? raw.progress : 0,
    message: raw.message,
    audioUrl: raw.audio_url || raw.audioUrl,
    duration: raw.duration,
    createdAt: raw.created_at || raw.createdAt,
    updatedAt: raw.updated_at || raw.updatedAt,
    startedAt: raw.started_at || raw.startedAt,
    completedAt: raw.completed_at || raw.completedAt,
    error: raw.error,
  };
};

export const taskService = {
  // 上传文件
  uploadFile: async (
    file: File,
    onProgress?: (progress: number) => void,
    options?: { voiceType?: string; hostVoiceType?: string; guestVoiceType?: string; promptTemplateId?: string; customPrompt?: string }
  ): Promise<ApiResponse<{ task: PodcastTask }>> => {
    const response = await http.upload<{ task: any }>(
      '/api/upload',
      file,
      onProgress,
      options
    );
    if (!response.success) return response as any;
    const task = normalizeTask((response.data as any)?.task);
    return { success: true, data: { task }, message: response.message };
  },

  /**
   * 获取任务列表
   */
  getTasks: async (): Promise<PodcastTask[]> => {
    const response = await http.get<{ tasks: any[]; total: number }>(API_ENDPOINTS.tasks);
    if (!response.success) {
      throw new Error(response.message || '获取任务列表失败');
    }
    const list = (response.data?.tasks || []).map(normalizeTask);
    return list;
  },

  /**
   * 获取单个任务详情
   */
  async getTask(taskId: string): Promise<ApiResponse<PodcastTask>> {
    try {
      const response = await http.get<{ task: any }>(`${API_ENDPOINTS.tasks}/${taskId}`);
      if (!response.success) {
        return { success: false, message: response.message, error: response.error };
      }
      const task = normalizeTask(response.data?.task);
      return { success: true, data: task, message: response.message };
    } catch (error: any) {
      console.error('获取任务状态失败:', error);
      return {
        success: false,
        error: error.response?.data?.error || '获取任务状态失败',
        message: error.response?.data?.message || error.message
      };
    }
  },

  /**
   * 获取任务进度
   */
  getTaskProgress: async (taskId: string): Promise<ProgressResponse> => {
    const response = await http.get<ProgressResponse>(API_ENDPOINTS.progress(taskId));
    
    if (!response.success) {
      throw new Error(response.message || '获取任务进度失败');
    }
    
    return response.data!;
  },

  /**
   * 获取任务结果
   */
  getTaskResult: async (taskId: string): Promise<{ audioUrl: string; duration: number; format?: string; contentType?: string; isSilent?: boolean }> => {
    const response = await http.get<{ audioUrl: string; duration: number; format?: string; contentType?: string; isSilent?: boolean }>(API_ENDPOINTS.result(taskId));
    
    if (!response.success) {
      throw new Error(response.message || '获取任务结果失败');
    }
    
    return response.data!;
  },

  /**
   * 获取任务脚本内容
   */
  getTaskScript: async (taskId: string): Promise<any> => {
    const response = await http.get<any>(API_ENDPOINTS.script(taskId));
    if (!response.success) {
      throw new Error(response.message || '获取脚本失败');
    }
    return response.data!;
  },

  /**
   * 取消任务
   */
  cancelTask: async (taskId: string): Promise<void> => {
    const response = await http.post<null>(API_ENDPOINTS.cancel(taskId));
    
    if (!response.success) {
      throw new Error(response.message || '取消任务失败');
    }
  },

  /**
   * 重试任务
   */
  retryTask: async (taskId: string): Promise<ApiResponse<PodcastTask>> => {
    const response = await http.post<any>(API_ENDPOINTS.retry(taskId));
    
    if (!response.success) {
      throw new Error(response.message || '重试任务失败');
    }
    
    return { success: true, data: normalizeTask(response.data), message: response.message };
  },

  /**
   * 删除任务
   */
  deleteTask: async (taskId: string): Promise<ApiResponse<void>> => {
    try {
      const response = await http.delete<null>(`${API_ENDPOINTS.tasks}/${taskId}`);
      return {
        success: response.success,
        data: undefined,
        message: response.message
      };
    } catch (error: any) {
      console.error('删除任务失败:', error);
      return {
        success: false,
        error: error.response?.data?.error || '删除任务失败',
        message: error.response?.data?.message || error.message
      };
    }
  },

  /**
   * 批量获取任务进度（用于历史记录页面）
   */
  getBatchTaskProgress: async (taskIds: string[]): Promise<ProgressResponse[]> => {
    const promises = taskIds.map(taskId => 
      taskService.getTaskProgress(taskId).catch(error => ({
        taskId,
        progress: 0,
        status: TaskStatus.FAILED,
        currentStep: '获取进度失败',
        message: error.message
      }))
    );
    
    return Promise.all(promises);
  },

  /**
   * 轮询任务进度
   */
  pollTaskProgress: (
    taskId: string, 
    onProgress: (progress: ProgressResponse) => void,
    onComplete: (result: { audioUrl: string; duration: number; format?: string; contentType?: string; isSilent?: boolean }) => void,
    onError: (error: string) => void,
    interval: number = 1000
  ): (() => void) => {
    let polling = true;
    let timeoutId: NodeJS.Timeout | null = null;
    
    const stopPolling = () => {
      polling = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const poll = async () => {
      if (!polling) return;
      
      try {
        const progress = await taskService.getTaskProgress(taskId);
        onProgress(progress);

        if (progress.status === TaskStatus.COMPLETED) {
          // 获取最终结果
          const result = await taskService.getTaskResult(taskId);
          onComplete(result);
          stopPolling();
          return;
        }

        if (progress.status === TaskStatus.FAILED) {
          onError(progress.message || '任务处理失败');
          stopPolling();
          return;
        }

        // 继续轮询
        if (polling) {
          timeoutId = setTimeout(poll, interval);
        }
      } catch (error) {
        console.error('Poll progress error:', error);
        onError(error instanceof Error ? error.message : '轮询进度失败');
        stopPolling();
      }
    };

    // 开始轮询
    poll();
    
    // 返回停止轮询的方法
    return stopPolling;
  },
};

export default taskService;