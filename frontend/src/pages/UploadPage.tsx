import React, { useState, useCallback, useEffect } from 'react';
import { Card, Typography, Space, Button, Alert, message, Upload, Progress, Input } from 'antd';
import { UploadOutlined, ArrowLeftOutlined, InboxOutlined, FileTextOutlined, LoadingOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { taskService } from '../services';
import { useTaskStore, useUIStore } from '../stores';
import { useVoiceStore } from '../stores/voiceStore';
import { usePromptStore } from '../stores/promptStore';
import { UploadedFile } from '../types';
import { ROUTES } from '../constants';
import { validateFile, formatFileSize, formatFileType, getFileType } from '../utils';

const { Title, Paragraph } = Typography;

const UploadPage: React.FC = () => {
  const navigate = useNavigate();
  const { addTask, setCurrentTask } = useTaskStore();
  const { setLoading, setError } = useUIStore();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<UploadedFile | null>(null);
  const [error, setErrorState] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInfo, setFileInfo] = useState<{name: string; size: string; type: string} | null>(null);
  const { defaultVoiceId, getVoiceById, hydrateVoices } = useVoiceStore();
  const { defaultTemplateId, getTemplateById } = usePromptStore();
  // 双角色音色
  const [selectedHostVoiceId, setSelectedHostVoiceId] = useState<string>('');
  const [selectedGuestVoiceId, setSelectedGuestVoiceId] = useState<string>('');
  // 提示词模板
  const [selectedPromptId, setSelectedPromptId] = useState<string>('');
  const [customPrompt, setCustomPrompt] = useState<string>('');

  // 初始化：确保默认模板内容加载到自定义提示词（用户可编辑）
  useEffect(() => {
    const defaultTpl = getTemplateById(defaultTemplateId || '');
    if (!customPrompt && defaultTpl) {
      setSelectedPromptId(defaultTemplateId || '');
      setCustomPrompt(defaultTpl.content || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultTemplateId]);

  const handleFileUpload = async () => {
    if (!selectedFile) {
      message.warning('请先选择文件');
      return;
    }
    
    setErrorState('');
    setIsUploading(true);
    setLoading(true);

    try {
      // 调用上传API
      const response = await taskService.uploadFile(
        selectedFile,
        (progress) => {
          setUploadProgress(progress);
        },
        {
          // 传递真实音色类型，支持双角色
          hostVoiceType: (getVoiceById(selectedHostVoiceId || defaultVoiceId || '')?.voiceId) || undefined,
          guestVoiceType: (getVoiceById(selectedGuestVoiceId || defaultVoiceId || '')?.voiceId) || undefined,
          // 保持兼容：voiceType 沿用主持人音色
          voiceType: (getVoiceById(selectedHostVoiceId || defaultVoiceId || '')?.voiceId) || undefined,
          promptTemplateId: selectedPromptId || defaultTemplateId || undefined,
          customPrompt: customPrompt || undefined
        }
      );

      if (response.success && response.data) {
        const { task } = response.data;
        
        // 创建上传文件信息
        const uploadedFileInfo: UploadedFile = {
          id: task.id,
          name: selectedFile.name,
          size: selectedFile.size,
          type: selectedFile.type,
          uploadTime: new Date().toISOString(),
          taskId: task.id
        };

        setUploadedFile(uploadedFileInfo);
        addTask(task);
        setCurrentTask(task);
        
        message.success('文件上传成功，开始处理文档');
        
        // 跳转到处理进度页面（修复路由参数使用）
        navigate(ROUTES.PROCESSING.replace(':taskId', task.id));
      } else {
        throw new Error(response.message || '上传失败');
      }
    } catch (error) {
      console.error('Upload error:', error);
      const errorMessage = error instanceof Error ? error.message : '文件上传失败';
      setErrorState(errorMessage);
      setError(errorMessage);
      message.error(`上传失败: ${errorMessage}`);
    } finally {
      setIsUploading(false);
      setLoading(false);
      setUploadProgress(0);
      setSelectedFile(null);
      setFileInfo(null);
    }
  };

  const handleFileSelect = useCallback((file: File) => {
    const validation = validateFile(file);
    if (!validation.valid) {
      setErrorState(validation.error || '文件验证失败');
      message.error(validation.error || '文件验证失败');
      return false;
    }
    
    setSelectedFile(file);
    setFileInfo({
      name: file.name,
      size: formatFileSize(file.size),
      type: formatFileType(getFileType(file))
    });
    setErrorState('');
    return true;
  }, []);

  const handleBackToHome = () => {
    navigate(ROUTES.HOME);
  };

  // 在初次挂载时进行一次性音色和模板注入，避免在渲染期间触发状态变更
  useEffect(() => {
    hydrateVoices();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 渲染快速配置（迁移自首页，仅对本次上传生效）
  const renderQuickConfig = () => {
    // 仅读取当前状态，避免在渲染阶段触发更新
    const voices = useVoiceStore.getState().voices;
    const templates = usePromptStore.getState().templates;
    return (
      <Card className="mb-6" size="small" title="本次任务快速配置">
        <Space direction="vertical" className="w-full" size="large">
          <Space direction="vertical" className="w-full">
            <Typography.Text strong>主持人音色</Typography.Text>
            <select
              className="w-full border rounded p-2"
              value={selectedHostVoiceId || defaultVoiceId || ''}
              onChange={(e) => setSelectedHostVoiceId(e.target.value)}
            >
              <option value="">使用默认音色（{getVoiceById(defaultVoiceId || '')?.name || '默认音色'}）</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
            {selectedHostVoiceId && (
              <Typography.Text type="secondary" className="text-xs">
                {(getVoiceById(selectedHostVoiceId)?.description) || ''}
              </Typography.Text>
            )}
          </Space>
          <Space direction="vertical" className="w-full">
            <Typography.Text strong>嘉宾音色</Typography.Text>
            <select
              className="w-full border rounded p-2"
              value={selectedGuestVoiceId || defaultVoiceId || ''}
              onChange={(e) => setSelectedGuestVoiceId(e.target.value)}
            >
              <option value="">使用默认音色（{getVoiceById(defaultVoiceId || '')?.name || '默认音色'}）</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
            {selectedGuestVoiceId && (
              <Typography.Text type="secondary" className="text-xs">
                {(getVoiceById(selectedGuestVoiceId)?.description) || ''}
              </Typography.Text>
            )}
          </Space>
          <Space direction="vertical" className="w-full">
            <Typography.Text strong>提示词模板</Typography.Text>
            <select
              className="w-full border rounded p-2"
              value={selectedPromptId || defaultTemplateId || ''}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedPromptId(id);
                const tpl = getTemplateById(id);
                setCustomPrompt(tpl?.content || '');
              }}
            >
              <option value="">使用默认模板（{getTemplateById(defaultTemplateId || '')?.name || '通用播客'}）</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Space>
          <Space direction="vertical" className="w-full">
            <Typography.Text strong>自定义提示词（当前任务）</Typography.Text>
            <Input.TextArea
              rows={4}
              placeholder="可选：覆盖模板内容，仅对本次上传生效"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
            />
          </Space>
        </Space>
      </Card>
    );
  };

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6">
      {/* 页面头部 */}
      <div className="mb-6">
        <Button 
          icon={<ArrowLeftOutlined />} 
          onClick={handleBackToHome}
          className="mb-4"
        >
          返回首页
        </Button>
        <Title level={2} className="mb-2 text-xl sm:text-2xl">
          上传文档
        </Title>
        <Paragraph type="secondary" className="text-sm sm:text-base">
          选择要转换为音频的文档文件，支持PDF、Word、TXT、Markdown格式
        </Paragraph>
      </div>

      {/* 错误提示 */}
      {error && (
        <Alert
          message="上传失败"
          description={error}
          type="error"
          showIcon
          closable
          onClose={() => setErrorState('')}
          className="mb-6"
        />
      )}

      {/* 本次任务快速配置 */}
      {renderQuickConfig()}

      {/* 文件上传区域 */}
      <Card className="mb-6">
        <div className="text-center mb-6">
          <Upload.Dragger
            name="file"
            multiple={false}
            beforeUpload={(file) => {
              handleFileSelect(file);
              return false;
            }}
            className="bg-gray-50 border-2 border-dashed border-gray-300 hover:border-blue-400 transition-colors"
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined className="text-blue-500 text-4xl" />
            </p>
            <p className="ant-upload-text text-lg font-medium text-gray-700">
              点击或拖拽文件到此处上传
            </p>
            <p className="ant-upload-hint text-gray-500">
              支持 PDF、Word、TXT、Markdown 格式，文件大小不超过 50MB
            </p>
          </Upload.Dragger>
        </div>
        
        {fileInfo && (
          <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <div className="flex items-center mb-2">
              <FileTextOutlined className="text-blue-500 mr-2" />
              <span className="font-medium text-blue-900">{fileInfo.name}</span>
            </div>
            <div className="text-sm text-blue-700">
              <span className="mr-4">类型: {fileInfo.type}</span>
              <span>大小: {fileInfo.size}</span>
            </div>
          </div>
        )}
        
        {error && (
          <Alert
            message="上传失败"
            description={error}
            type="error"
            closable
            onClose={() => setErrorState('')}
            className="mb-4"
          />
        )}
        
        {uploadProgress > 0 && (
          <div className="mb-4">
            <div className="flex justify-between text-sm text-gray-600 mb-2">
              <span>上传进度</span>
              <span>{uploadProgress}%</span>
            </div>
            <Progress 
              percent={uploadProgress} 
              status={isUploading ? 'active' : 'success'}
              strokeColor={isUploading ? '#1890ff' : '#52c41a'}
            />
          </div>
        )}
        
        <div className="flex flex-col sm:flex-row justify-between gap-3">
          <Button 
            icon={<ArrowLeftOutlined />}
            onClick={handleBackToHome}
            loading={isUploading}
            className="w-full sm:w-auto"
          >
            返回首页
          </Button>
          
          <Button
            type="primary"
            size="large"
            icon={isUploading ? <LoadingOutlined /> : <UploadOutlined />}
            onClick={handleFileUpload}
            loading={isUploading}
            disabled={!selectedFile || isUploading}
            className="w-full sm:w-auto px-6"
          >
            {isUploading ? '上传中...' : '开始上传'}
          </Button>
        </div>
      </Card>

      {/* 支持格式说明 */}
      <Card className="mt-6" size="small">
        <Paragraph type="secondary" className="m-0 text-sm">
          <strong>支持的文件格式：</strong>
          PDF (.pdf)、Word (.docx)、文本 (.txt)、Markdown (.md)
        </Paragraph>
        <Paragraph type="secondary" className="m-0 mt-2 text-sm">
          <strong>文件大小限制：</strong>
          最大50MB
        </Paragraph>
        <Paragraph type="secondary" className="m-0 mt-2 text-sm">
          <strong>处理时间：</strong>
          根据文档大小和复杂度，通常需要几分钟时间
        </Paragraph>
      </Card>

      {/* 上传历史 */}
      {uploadedFile && (
        <Card className="mt-6" title="最近上传">
          <Space direction="vertical" className="w-full">
            <div className="truncate">
              <strong>文件名：</strong> {uploadedFile.name}
            </div>
            <div>
              <strong>文件大小：</strong> {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB
            </div>
            <div className="text-sm sm:text-base">
              <strong>上传时间：</strong> {new Date(uploadedFile.uploadTime).toLocaleString()}
            </div>
            <Button 
              type="link" 
              onClick={() => navigate(ROUTES.PROCESSING.replace(':taskId', uploadedFile.taskId))}
            >
              查看处理进度
            </Button>
          </Space>
        </Card>
      )}
    </div>
  );
};

export default UploadPage;