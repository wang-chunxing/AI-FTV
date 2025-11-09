import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { InboxOutlined, FilePdfOutlined, FileTextOutlined, FileWordOutlined, FileMarkdownOutlined, LoadingOutlined } from '@ant-design/icons';
import { Card, Upload, Progress, Typography, Space, Tag, Button } from 'antd';
import { UploadFile } from 'antd/es/upload';
import { FileType, MAX_FILE_SIZE, SUPPORTED_FILE_EXTENSIONS, ERROR_MESSAGES } from '../constants';
import { UploadedFile } from '../types';

const { Dragger } = Upload;
const { Text, Title } = Typography;

interface FileUploadProps {
  onFileUpload: (file: File) => Promise<void>;
  uploading?: boolean;
  uploadProgress?: number;
  currentFile?: UploadedFile | null;
}

const FileUpload: React.FC<FileUploadProps> = ({
  onFileUpload,
  uploading = false,
  uploadProgress = 0,
  currentFile = null
}) => {
  const [file, setFile] = useState<File | null>(null);

  const getFileIcon = (fileName: string) => {
    const extension = fileName.toLowerCase().split('.').pop();
    switch (extension) {
      case 'pdf':
        return <FilePdfOutlined className="text-red-500" />;
      case 'docx':
        return <FileWordOutlined className="text-blue-500" />;
      case 'txt':
        return <FileTextOutlined className="text-gray-500" />;
      case 'md':
        return <FileMarkdownOutlined className="text-blue-600" />;
      default:
        return <FileTextOutlined className="text-gray-500" />;
    }
  };

  const getFileType = (fileName: string): FileType => {
    const extension = fileName.toLowerCase().split('.').pop();
    switch (extension) {
      case 'pdf':
        return FileType.PDF;
      case 'docx':
        return FileType.DOCX;
      case 'txt':
        return FileType.TXT;
      case 'md':
        return FileType.MD;
      default:
        return FileType.TXT;
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const validateFile = (file: File): boolean => {
    // 检查文件大小
    if (file.size > MAX_FILE_SIZE) {
      return false;
    }

    // 检查文件类型
    const extension = '.' + file.name.toLowerCase().split('.').pop();
    if (!SUPPORTED_FILE_EXTENSIONS.includes(extension)) {
      return false;
    }

    return true;
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const selectedFile = acceptedFiles[0];
      setFile(selectedFile);
      
      try {
        await onFileUpload(selectedFile);
      } catch (error) {
        console.error('文件上传失败:', error);
      }
    }
  }, [onFileUpload]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'text/markdown': ['.md']
    },
    maxFiles: 1,
    validator: (file) => {
      if (!validateFile(file as File)) {
        return {
          code: 'file-too-large',
          message: ERROR_MESSAGES.FILE_TOO_LARGE
        };
      }
      return null;
    }
  });

  const uploadProps = {
    name: 'file',
    multiple: false,
    showUploadList: false,
    beforeUpload: (file: File) => {
      if (!validateFile(file)) {
        return false;
      }
      setFile(file);
      onFileUpload(file);
      return false; // 阻止自动上传
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-2 sm:px-0">
      <Card className="shadow-lg">
        <div className="text-center mb-4 sm:mb-6">
          <Title level={3} className="text-gray-800 mb-2 text-lg sm:text-xl">
            上传文档文件
          </Title>
          <Text type="secondary" className="text-sm sm:text-base">
            支持 PDF、Word、文本和 Markdown 格式，最大 50MB
          </Text>
        </div>

        {!file && !uploading && (
          <Dragger {...uploadProps}>
            <div className="p-4 sm:p-6 lg:p-8">
              <p className="ant-upload-drag-icon">
                <InboxOutlined style={{ fontSize: '48px', color: '#1890ff' }} />
              </p>
              <p className="ant-upload-text text-base sm:text-lg font-medium mb-2">
                点击或拖拽文件到此区域上传
              </p>
              <p className="ant-upload-hint text-gray-500 text-sm sm:text-base">
                支持 PDF、DOCX、TXT、MD 格式，单个文件不超过 50MB
              </p>
            </div>
          </Dragger>
        )}

        {file && (
          <div className="space-y-4">
            <Card size="small" className="bg-gray-50">
              <div className="flex items-center justify-between">
                <Space className="flex-1">
                  {getFileIcon(file.name)}
                  <div className="flex-1">
                    <Text strong className="block">{file.name}</Text>
                    <Text type="secondary" className="text-sm">
                      {formatFileSize(file.size)} • {getFileType(file.name).toUpperCase()}
                    </Text>
                  </div>
                </Space>
                <Tag color="processing">准备上传</Tag>
              </div>
            </Card>

            {uploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <Text type="secondary">上传进度</Text>
                  <Text type="secondary">{uploadProgress}%</Text>
                </div>
                <Progress 
                  percent={uploadProgress} 
                  status="active"
                  strokeColor={{ 
                    '0%': '#108ee9',
                    '100%': '#87d068',
                  }}
                />
              </div>
            )}

            <div className="flex justify-center space-x-4">
              <Button
                type="primary"
                loading={uploading}
                disabled={uploading}
                onClick={() => file && onFileUpload(file)}
                icon={uploading ? <LoadingOutlined /> : null}
              >
                {uploading ? '上传中...' : '开始上传'}
              </Button>
              <Button
                onClick={() => setFile(null)}
                disabled={uploading}
                className="hidden sm:inline-block"
              >
                重新选择
              </Button>
              <Button
                onClick={() => setFile(null)}
                disabled={uploading}
                className="sm:hidden"
                size="small"
              >
                重选
              </Button>
            </div>
          </div>
        )}

        {currentFile && (
          <div className="mt-6 p-4 bg-green-50 rounded-lg border border-green-200">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <Text strong className="text-green-800">文件上传成功！</Text>
                <Text type="secondary" className="block text-sm">
                  {currentFile.name} - {formatFileSize(currentFile.size)}
                </Text>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default FileUpload;
