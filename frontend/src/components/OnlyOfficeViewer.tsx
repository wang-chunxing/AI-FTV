import React, { useEffect, useRef, useState } from 'react';
import { Modal, Button, Space, message, Typography, Spin, Drawer } from 'antd';
import { EyeOutlined, DownloadOutlined, FileTextOutlined, MenuOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface OnlyOfficeViewerProps {
  visible: boolean;
  onClose: () => void;
  documentUrl?: string;
  documentTitle?: string;
  documentType?: 'docx' | 'xlsx' | 'pptx' | 'pdf' | 'txt';
  mode?: 'view' | 'edit';
  height?: number;
}

interface OnlyOfficeConfig {
  document: {
    fileType: string;
    key: string;
    title: string;
    url: string;
    permissions?: {
      edit?: boolean;
      download?: boolean;
      print?: boolean;
    };
  };
  documentType: string;
  editorConfig: {
    mode: 'view' | 'edit';
    user?: {
      id: string;
      name: string;
    };
    callbackUrl?: string;
  };
  height: string;
  width: string;
}

const OnlyOfficeViewer: React.FC<OnlyOfficeViewerProps> = ({
  visible,
  onClose,
  documentUrl,
  documentTitle = '文档预览',
  documentType = 'docx',
  mode = 'view',
  height = 600
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docServerUrl, setDocServerUrl] = useState<string>('');

  // 获取OnlyOffice服务器配置
  useEffect(() => {
    const loadDocServerConfig = async () => {
      try {
        // 这里应该从配置中获取OnlyOffice服务器地址
        // 暂时使用环境变量或默认值
        const serverUrl = import.meta.env.VITE_ONLYOFFICE_SERVER || 'http://localhost:8080';
        setDocServerUrl(serverUrl);
      } catch (error) {
        console.error('Failed to load OnlyOffice config:', error);
        setError('无法加载文档服务器配置');
      }
    };

    if (visible) {
      loadDocServerConfig();
    }
  }, [visible]);

  // 初始化OnlyOffice
  useEffect(() => {
    if (!visible || !containerRef.current || !docServerUrl || !documentUrl) {
      return;
    }

    const initOnlyOffice = async () => {
      try {
        setLoading(true);
        setError(null);

        // 动态加载OnlyOffice API脚本
        if (!(window as any).DocsAPI) {
          const script = document.createElement('script');
          script.src = `${docServerUrl}/web-apps/apps/api/documents/api.js`;
          script.async = true;
          
          await new Promise((resolve, reject) => {
            script.onload = resolve;
            script.onerror = () => reject(new Error('Failed to load OnlyOffice API'));
            document.head.appendChild(script);
          });
        }

        // 等待API加载完成
        if (!(window as any).DocsAPI) {
          throw new Error('OnlyOffice API not available');
        }

        // 清理之前的实例
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }

        // 配置文档
        const config: OnlyOfficeConfig = {
          document: {
            fileType: documentType,
            key: `${Date.now()}_${documentTitle}`,
            title: documentTitle,
            url: documentUrl,
            permissions: {
              edit: mode === 'edit',
              download: true,
              print: true
            }
          },
          documentType: getDocumentType(documentType),
          editorConfig: {
            mode: mode,
            user: {
              id: 'user_' + Date.now(),
              name: '用户'
            }
          },
          height: height.toString(),
          width: '100%'
        };

        // 创建OnlyOffice编辑器
        const editor = new (window as any).DocsAPI.DocEditor(
          containerRef.current!,
          config
        );

        setLoading(false);

      } catch (error) {
        console.error('Failed to initialize OnlyOffice:', error);
        setError((error as Error).message);
        setLoading(false);
      }
    };

    initOnlyOffice();

    return () => {
      // 清理函数
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [visible, docServerUrl, documentUrl, documentTitle, documentType, mode, height]);

  // 获取文档类型
  const getDocumentType = (type: string): string => {
    switch (type) {
      case 'docx':
      case 'doc':
      case 'txt':
        return 'word';
      case 'xlsx':
      case 'xls':
        return 'cell';
      case 'pptx':
      case 'ppt':
        return 'slide';
      case 'pdf':
        return 'pdf';
      default:
        return 'word';
    }
  };

  // 处理下载
  const handleDownload = () => {
    if (documentUrl) {
      const link = document.createElement('a');
      link.href = documentUrl;
      link.download = documentTitle;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      message.success('文档下载已开始');
    }
  };

  return (
    <Modal
      title={
        <Space>
          <FileTextOutlined />
          <span className="text-sm sm:text-base">{documentTitle}</span>
          <Text type="secondary" className="text-xs sm:text-sm">
            {mode === 'edit' ? '编辑模式' : '预览模式'}
          </Text>
        </Space>
      }
      open={visible}
      onCancel={onClose}
      width="90%"
      style={{ top: 20, maxWidth: 1200 }}
      className="onlyoffice-viewer-modal"
      footer={[
        <Button key="download" icon={<DownloadOutlined />} onClick={handleDownload} size="small" className="flex-shrink-0">
          下载
        </Button>,
        <Button key="close" onClick={onClose} size="small" className="flex-shrink-0">
          关闭
        </Button>
      ]}
      styles={{ body: { padding: 0 } }}
    >
      <div className="relative h-96 sm:h-full" style={{ height: height }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-white bg-opacity-90">
            <Spin size="large" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center z-10 bg-white">
            <div className="text-center">
              <Text type="danger" className="block mb-2">加载失败</Text>
              <Text type="secondary" className="block mb-4">{error}</Text>
              <Button onClick={() => window.location.reload()} size="small">
                重试
              </Button>
            </div>
          </div>
        )}
        <div ref={containerRef} className="w-full h-full" />
      </div>
    </Modal>
  );
};

export default OnlyOfficeViewer;