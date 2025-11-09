import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PodcastScript, ScriptSegment } from '../types';
import { STORAGE_KEYS } from '../constants';

interface ScriptState {
  scripts: PodcastScript[];
  currentScript: PodcastScript | null;
  isLoading: boolean;
  error: string | null;
  
  // 操作函数
  addScript: (script: PodcastScript) => void;
  updateScript: (id: string, updates: Partial<PodcastScript>) => void;
  deleteScript: (id: string) => void;
  setCurrentScript: (script: PodcastScript | null) => void;
  getScriptById: (id: string) => PodcastScript | undefined;
  getScriptsByTaskId: (taskId: string) => PodcastScript[];
  exportScript: (id: string, format: 'txt' | 'json' | 'docx') => string;
  clearScripts: () => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

const formatScriptContent = (segments: ScriptSegment[]): string => {
  return segments
    .map((segment, index) => {
      const speaker = segment.speaker === 'host' ? '主持人' : '嘉宾';
      return `${index + 1}. [${speaker}] ${segment.text}`;
    })
    .join('\n\n');
};

export const useScriptStore = create<ScriptState>()(
  persist(
    (set, get) => ({
      scripts: [],
      currentScript: null,
      isLoading: false,
      error: null,

      addScript: (script: PodcastScript) => {
        const newScript = {
          ...script,
          id: script.id || generateId(),
          createdAt: script.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        
        set((state) => ({
          scripts: [newScript, ...state.scripts],
          currentScript: newScript,
          error: null
        }));
      },

      updateScript: (id: string, updates: Partial<PodcastScript>) => {
        set((state) => ({
          scripts: state.scripts.map(script =>
            script.id === id
              ? { ...script, ...updates, updatedAt: new Date().toISOString() }
              : script
          ),
          currentScript: state.currentScript?.id === id
            ? { ...state.currentScript, ...updates, updatedAt: new Date().toISOString() }
            : state.currentScript,
          error: null
        }));
      },

      deleteScript: (id: string) => {
        set((state) => ({
          scripts: state.scripts.filter(script => script.id !== id),
          currentScript: state.currentScript?.id === id ? null : state.currentScript,
          error: null
        }));
      },

      setCurrentScript: (script: PodcastScript | null) => {
        set({ currentScript: script, error: null });
      },

      getScriptById: (id: string) => {
        return get().scripts.find(script => script.id === id);
      },

      getScriptsByTaskId: (taskId: string) => {
        return get().scripts.filter(script => script.taskId === taskId);
      },

      exportScript: (id: string, format: 'txt' | 'json' | 'docx') => {
        const script = get().getScriptById(id);
        if (!script) {
          throw new Error('脚本不存在');
        }

        switch (format) {
          case 'txt':
            return formatScriptContent(script.segments);
          
          case 'json':
            return JSON.stringify(script, null, 2);
          
          case 'docx':
            // 这里可以生成简单的HTML格式，用于转换
            const htmlContent = `
              <!DOCTYPE html>
              <html>
              <head>
                <meta charset="UTF-8">
                <title>${script.id}</title>
                <style>
                  body { font-family: Arial, sans-serif; margin: 40px; }
                  h1 { color: #333; }
                  .segment { margin: 20px 0; padding: 10px; border-left: 3px solid #1890ff; }
                  .speaker { font-weight: bold; color: #1890ff; }
                  .text { margin-top: 5px; line-height: 1.6; }
                </style>
              </head>
              <body>
                <h1>播客脚本</h1>
                <p><strong>创建时间:</strong> ${new Date(script.createdAt).toLocaleString('zh-CN')}</p>
                <p><strong>预计时长:</strong> ${script.metadata.estimatedDuration}秒</p>
                <hr>
                ${script.segments.map((segment, index) => `
                  <div class="segment">
                    <div class="speaker">${segment.speaker === 'host' ? '主持人' : '嘉宾'}:</div>
                    <div class="text">${segment.text}</div>
                  </div>
                `).join('')}
              </body>
              </html>
            `;
            return htmlContent;
          
          default:
            throw new Error('不支持的导出格式');
        }
      },

      clearScripts: () => {
        set({ scripts: [], currentScript: null, error: null });
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      setError: (error: string | null) => {
        set({ error });
      }
    }),
    {
      name: STORAGE_KEYS.PODCAST_SCRIPTS,
      partialize: (state) => ({ 
        scripts: state.scripts,
        currentScript: state.currentScript 
      })
    }
  )
);