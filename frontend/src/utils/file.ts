import { FileType } from '../types';
import { MAX_FILE_SIZE, SUPPORTED_FILE_TYPES, SUPPORTED_FILE_EXTENSIONS } from '../constants';

/**
 * 获取文件扩展名
 */
export const getFileExtension = (filename: string): string => {
  const lastDot = filename.lastIndexOf('.');
  return lastDot === -1 ? '' : filename.slice(lastDot).toLowerCase();
};

/**
 * 获取文件类型
 */
export const getFileType = (file: File): FileType => {
  const extension = getFileExtension(file.name);
  
  switch (extension) {
    case '.pdf':
      return FileType.PDF;
    case '.docx':
      return FileType.DOCX;
    case '.txt':
      return FileType.TXT;
    case '.md':
      return FileType.MD;
    default:
      return FileType.PDF; // 默认返回PDF
  }
};

/**
 * 验证文件类型是否支持
 */
export const isValidFileType = (file: File): boolean => {
  // 检查MIME类型
  if (SUPPORTED_FILE_TYPES.includes(file.type)) {
    return true;
  }
  
  // 检查文件扩展名
  const extension = getFileExtension(file.name);
  return SUPPORTED_FILE_EXTENSIONS.includes(extension);
};

/**
 * 验证文件大小
 */
export const isValidFileSize = (file: File): boolean => {
  return file.size <= MAX_FILE_SIZE;
};

/**
 * 格式化文件大小
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * 格式化文件类型为显示名称
 */
export const formatFileType = (fileType: FileType): string => {
  switch (fileType) {
    case FileType.PDF:
      return 'PDF文档';
    case FileType.DOCX:
      return 'Word文档';
    case FileType.TXT:
      return '文本文件';
    case FileType.MD:
      return 'Markdown文档';
    default:
      return '未知类型';
  }
};

/**
 * 验证文件
 */
export const validateFile = (file: File): { valid: boolean; error?: string } => {
  // 检查文件大小
  if (!isValidFileSize(file)) {
    return {
      valid: false,
      error: `文件大小超过限制（最大${formatFileSize(MAX_FILE_SIZE)}）`
    };
  }
  
  // 检查文件类型
  if (!isValidFileType(file)) {
    return {
      valid: false,
      error: '不支持的文件类型'
    };
  }
  
  return { valid: true };
};

/**
 * 生成唯一文件名
 */
export const generateUniqueFilename = (originalFilename: string): string => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substr(2, 9);
  const extension = getFileExtension(originalFilename);
  const nameWithoutExt = originalFilename.slice(0, -extension.length) || 'file';
  
  return `${nameWithoutExt}_${timestamp}_${random}${extension}`;
};

/**
 * 读取文件内容为文本
 */
export const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string);
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsText(file);
  });
};

/**
 * 读取文件内容为ArrayBuffer
 */
export const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsArrayBuffer(file);
  });
};