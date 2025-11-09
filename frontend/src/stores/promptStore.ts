import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PromptTemplate } from '../types';
import { STORAGE_KEYS } from '../constants';

interface PromptStore {
  templates: PromptTemplate[];
  defaultTemplateId: string | null;
  isLoading: boolean;
  error: string | null;
  
  // 操作函数
  setTemplates: (templates: PromptTemplate[]) => void;
  addTemplate: (template: PromptTemplate) => void;
  updateTemplate: (templateId: string, updates: Partial<PromptTemplate>) => void;
  deleteTemplate: (templateId: string) => void;
  setDefaultTemplate: (templateId: string) => void;
  duplicateTemplate: (templateId: string, newName: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  
  // 获取函数
  getTemplateById: (templateId: string) => PromptTemplate | undefined;
  getDefaultTemplate: () => PromptTemplate | undefined;
  getSystemTemplates: () => PromptTemplate[];
  getCustomTemplates: () => PromptTemplate[];
  getTemplatesByCategory: (category: string) => PromptTemplate[];
  getTemplatesByLanguage: (language: string) => PromptTemplate[];
  
  // 模板渲染函数
  renderTemplate: (templateId: string, variables: Record<string, string>) => string;
  validateTemplate: (content: string) => { valid: boolean; variables: string[] };
}

// 预设提示词模板
const DEFAULT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'default-general-1',
    name: '通用播客',
    description: '适用于大多数文档的标准播客模板',
    content: `请根据以下文档内容生成一段播客脚本：

文档标题：{title}
文档内容：{content}

要求：
1. 将文档内容转换为口语化的播客脚本
2. 保持内容的准确性和完整性
3. 使用自然的过渡和连接词
4. 适当添加背景介绍和总结
5. 控制时长在5-10分钟之间

请直接输出播客脚本内容。`,
    category: 'general',
    language: 'zh-CN',
    variables: ['title', 'content'],
    isDefault: true,
    isSystem: true,
    usageCount: 0,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-education-1',
    name: '教育讲解',
    description: '适用于教育内容的详细讲解模板',
    content: `请根据以下教育文档生成一段教学播客脚本：

课程标题：{title}
教学内容：{content}

要求：
1. 采用教师讲解的口吻，温和亲切
2. 将复杂概念分解为易于理解的要点
3. 适当添加例子和类比
4. 在重要知识点处添加强调
5. 结尾处添加总结和思考问题
6. 控制时长在8-15分钟之间

请输出结构清晰、适合收听的播客脚本。`,
    category: 'education',
    language: 'zh-CN',
    variables: ['title', 'content'],
    isDefault: false,
    isSystem: true,
    usageCount: 0,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-business-1',
    name: '商业分析',
    description: '适用于商业文档的专业分析模板',
    content: `请根据以下商业文档生成一段专业的商业播客：

报告标题：{title}
分析内容：{content}

要求：
1. 采用专业的商业分析语调
2. 突出关键数据和趋势
3. 提供清晰的观点和建议
4. 使用商业术语但要确保听众理解
5. 保持客观中立的立场
6. 控制时长在6-12分钟之间

请输出专业、有深度的商业播客脚本。`,
    category: 'business',
    language: 'zh-CN',
    variables: ['title', 'content'],
    isDefault: false,
    isSystem: true,
    usageCount: 0,
    createdAt: new Date().toISOString()
  },
  {
    id: 'default-entertainment-1',
    name: '轻松娱乐',
    description: '适用于娱乐内容的轻松活泼模板',
    content: `请根据以下文档内容生成一段轻松有趣的播客脚本：

内容标题：{title}
文档内容：{content}

要求：
1. 采用轻松活泼的语调
2. 添加幽默元素和有趣的表达
3. 使用生动的描述和比喻
4. 与听众建立互动感
5. 保持内容的趣味性
6. 控制时长在5-10分钟之间

请输出有趣、易懂的播客脚本。`,
    category: 'entertainment',
    language: 'zh-CN',
    variables: ['title', 'content'],
    isDefault: false,
    isSystem: true,
    usageCount: 0,
    createdAt: new Date().toISOString()
  }
];

export const usePromptStore = create<PromptStore>()(
  persist(
    (set, get) => ({
      templates: DEFAULT_TEMPLATES,
      defaultTemplateId: 'default-general-1',
      isLoading: false,
      error: null,
      
      setTemplates: (templates) => set({ templates }),
      
      addTemplate: (template) => set((state) => ({
        templates: [...state.templates, template]
      })),
      
      updateTemplate: (templateId, updates) => set((state) => ({
        templates: state.templates.map(template =>
          template.id === templateId ? { ...template, ...updates } : template
        )
      })),
      
      deleteTemplate: (templateId) => set((state) => {
        const newTemplates = state.templates.filter(template => template.id !== templateId);
        const newDefaultId = state.defaultTemplateId === templateId 
          ? newTemplates.find(t => t.isDefault)?.id || newTemplates[0]?.id || null
          : state.defaultTemplateId;
        
        return {
          templates: newTemplates,
          defaultTemplateId: newDefaultId
        };
      }),
      
      setDefaultTemplate: (templateId) => set((state) => ({
        defaultTemplateId: templateId,
        templates: state.templates.map(template => ({
          ...template,
          isDefault: template.id === templateId
        }))
      })),
      
      duplicateTemplate: (templateId, newName) => {
        const template = get().getTemplateById(templateId);
        if (!template) return;
        
        const newTemplate: PromptTemplate = {
          ...template,
          id: `custom-${Date.now()}`,
          name: newName,
          isSystem: false,
          isDefault: false,
          usageCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        
        set((state) => ({
          templates: [...state.templates, newTemplate]
        }));
      },
      
      setLoading: (loading) => set({ isLoading: loading }),
      
      setError: (error) => set({ error }),
      
      clearError: () => set({ error: null }),
      
      getTemplateById: (templateId) => {
        const state = get();
        return state.templates.find(template => template.id === templateId);
      },
      
      getDefaultTemplate: () => {
        const state = get();
        return state.templates.find(template => template.id === state.defaultTemplateId);
      },
      
      getSystemTemplates: () => {
        const state = get();
        return state.templates.filter(template => template.isSystem);
      },
      
      getCustomTemplates: () => {
        const state = get();
        return state.templates.filter(template => !template.isSystem);
      },
      
      getTemplatesByCategory: (category) => {
        const state = get();
        return state.templates.filter(template => template.category === category);
      },
      
      getTemplatesByLanguage: (language) => {
        const state = get();
        return state.templates.filter(template => template.language === language);
      },
      
      renderTemplate: (templateId, variables) => {
        const template = get().getTemplateById(templateId);
        if (!template) {
          throw new Error('模板不存在');
        }
        
        let content = template.content;
        Object.entries(variables).forEach(([key, value]) => {
          const regex = new RegExp(`\\{${key}\\}`, 'g');
          content = content.replace(regex, value);
        });
        
        return content;
      },
      
      validateTemplate: (content) => {
        const variableRegex = /\\{([^}]+)\\}/g;
        const variables: string[] = [];
        let match;
        
        while ((match = variableRegex.exec(content)) !== null) {
          variables.push(match[1]);
        }
        
        return {
          valid: variables.length > 0,
          variables: [...new Set(variables)] // 去重
        };
      }
    }),
    {
      name: STORAGE_KEYS.PROMPT_TEMPLATES,
      partialize: (state) => ({
        templates: state.templates,
        defaultTemplateId: state.defaultTemplateId
      })
    }
  )
);