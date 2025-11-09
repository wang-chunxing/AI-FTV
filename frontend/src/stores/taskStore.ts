import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PodcastTask, TaskStatus } from '../types';
import { STORAGE_KEYS } from '../constants';

interface TaskStore {
  tasks: PodcastTask[];
  currentTask: PodcastTask | null;
  isLoading: boolean;
  error: string | null;
  
  // 操作函数
  setTasks: (tasks: PodcastTask[]) => void;
  addTask: (task: PodcastTask) => void;
  updateTask: (taskId: string, updates: Partial<PodcastTask>) => void;
  setCurrentTask: (task: PodcastTask | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  removeTask: (taskId: string) => void;
  clearError: () => void;
  
  // 获取函数
  getTaskById: (taskId: string) => PodcastTask | undefined;
  getTask: (taskId: string) => PodcastTask | undefined;
  getCompletedTasks: () => PodcastTask[];
  getPendingTasks: () => PodcastTask[];
}

export const useTaskStore = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],
      currentTask: null,
      isLoading: false,
      error: null,
      
      setTasks: (tasks) => set({ tasks }),
      
      addTask: (task) => set((state) => ({
        tasks: [task, ...state.tasks]
      })),
      
      updateTask: (taskId, updates) => set((state) => ({
        tasks: state.tasks.map(task =>
          task.id === taskId ? { ...task, ...updates } : task
        ),
        currentTask: state.currentTask?.id === taskId 
          ? { ...state.currentTask, ...updates } 
          : state.currentTask
      })),
      
      setCurrentTask: (task) => set({ currentTask: task }),
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      setError: (error) => set({ error }),
      
      removeTask: (taskId) => set((state) => ({
        tasks: state.tasks.filter(task => task.id !== taskId),
        currentTask: state.currentTask?.id === taskId ? null : state.currentTask
      })),
      
      clearError: () => set({ error: null }),
      
      getTaskById: (taskId) => {
        const state = get();
        return state.tasks.find(task => task.id === taskId);
      },
      getTask: (taskId) => {
        const state = get();
        return state.tasks.find(task => task.id === taskId);
      },
      
      getCompletedTasks: () => {
        const state = get();
        return state.tasks.filter(task => task.status === TaskStatus.COMPLETED);
      },
      
      getPendingTasks: () => {
        const state = get();
        return state.tasks.filter(task => 
          task.status === TaskStatus.PENDING || task.status === TaskStatus.PROCESSING
        );
      }
    }),
    {
      name: STORAGE_KEYS.TASK_HISTORY,
      partialize: (state) => ({
        tasks: state.tasks
      })
    }
  )
);