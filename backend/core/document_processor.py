import os
import re
import PyPDF2
import docx
import logging
from typing import Optional, Dict, Any

class DocumentProcessor:
    """
    文档处理器，支持PDF、TXT、DOCX格式的内容提取
    """
    
    def __init__(self):
        """初始化文档处理器"""
        self.logger = logging.getLogger(__name__)
    
    def process_document(self, file_path: str) -> Optional[str]:
        """
        根据文件扩展名调用相应的处理方法
        
        Args:
            file_path: 文件路径
            
        Returns:
            提取的文本内容，如果处理失败返回None
        """
        if not os.path.exists(file_path):
            self.logger.error(f"文件不存在: {file_path}")
            return None
        
        file_extension = os.path.splitext(file_path)[1].lower()
        
        try:
            if file_extension == ".pdf":
                return self._process_pdf(file_path)
            elif file_extension == ".txt":
                return self._process_txt(file_path)
            elif file_extension == ".docx":
                return self._process_docx(file_path)
            elif file_extension == ".md":
                return self._process_md(file_path)
            else:
                self.logger.error(f"不支持的文件格式: {file_extension}")
                return None
        except Exception as e:
            self.logger.error(f"处理文件时出错: {str(e)}")
            return None
    
    def _process_pdf(self, file_path: str) -> str:
        """
        处理PDF文件
        
        Args:
            file_path: PDF文件路径
            
        Returns:
            提取的文本内容
        """
        text = ""
        try:
            with open(file_path, 'rb') as file:
                reader = PyPDF2.PdfReader(file)
                for page_num in range(len(reader.pages)):
                    page = reader.pages[page_num]
                    page_text = page.extract_text()
                    if page_text:
                        text += page_text + "\n"
            self.logger.info(f"成功处理PDF文件: {file_path}")
        except Exception as e:
            self.logger.error(f"处理PDF文件时出错: {str(e)}")
            raise
        return text.strip()
    
    def _process_txt(self, file_path: str) -> str:
        """
        处理TXT文件
        
        Args:
            file_path: TXT文件路径
            
        Returns:
            提取的文本内容
        """
        try:
            # 尝试不同的编码
            encodings = ['utf-8', 'gbk', 'gb2312', 'iso-8859-1']
            text = ""
            
            for encoding in encodings:
                try:
                    with open(file_path, 'r', encoding=encoding) as file:
                        text = file.read()
                    self.logger.info(f"使用编码 {encoding} 成功处理TXT文件: {file_path}")
                    break
                except UnicodeDecodeError:
                    continue
            
            if not text:
                raise UnicodeDecodeError("无法识别文件编码")
                
            return text.strip()
        except Exception as e:
            self.logger.error(f"处理TXT文件时出错: {str(e)}")
            raise
    
    def _process_docx(self, file_path: str) -> str:
        """
        处理DOCX文件
        
        Args:
            file_path: DOCX文件路径
            
        Returns:
            提取的文本内容
        """
        text = ""
        try:
            doc = docx.Document(file_path)
            for paragraph in doc.paragraphs:
                if paragraph.text.strip():
                    text += paragraph.text + "\n"
            self.logger.info(f"成功处理DOCX文件: {file_path}")
        except Exception as e:
            self.logger.error(f"处理DOCX文件时出错: {str(e)}")
            raise
        return text.strip()

    def _process_md(self, file_path: str) -> str:
        """
        处理Markdown文件

        Args:
            file_path: MD文件路径

        Returns:
            提取的纯文本内容
        """
        try:
            # 与TXT相同的编码尝试
            encodings = ['utf-8', 'gbk', 'gb2312', 'iso-8859-1']
            content = ""
            for encoding in encodings:
                try:
                    with open(file_path, 'r', encoding=encoding) as f:
                        content = f.read()
                    self.logger.info(f"使用编码 {encoding} 成功处理MD文件: {file_path}")
                    break
                except UnicodeDecodeError:
                    continue

            if not content:
                raise UnicodeDecodeError("无法识别文件编码")

            # 基础Markdown到文本的清理
            text = self._markdown_to_text(content)
            return text.strip()
        except Exception as e:
            self.logger.error(f"处理MD文件时出错: {str(e)}")
            raise

    def _markdown_to_text(self, md: str) -> str:
        """
        将Markdown内容转换为可读的纯文本。
        轻量清理：移除代码块/行内代码、链接URL保留文本、图片只保留alt、去掉标题井号、强调符号等。
        """
        text = md
        # 去掉YAML frontmatter
        text = re.sub(r"^---[\s\S]*?---\s*", "", text, flags=re.MULTILINE)
        # 去掉代码块
        text = re.sub(r"```[\s\S]*?```", "", text)
        # 去掉行内代码
        text = re.sub(r"`([^`]*)`", r"\1", text)
        # 图片只保留alt文字
        text = re.sub(r"!\[([^\]]*)\]\([^\)]*\)", r"\1", text)
        # 链接保留可见文本
        text = re.sub(r"\[([^\]]+)\]\([^\)]*\)", r"\1", text)
        # 标题符号去掉（保留内容）
        text = re.sub(r"^\s*#+\s*", "", text, flags=re.MULTILINE)
        # 强调符号去掉
        text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
        text = re.sub(r"\*([^*]+)\*", r"\1", text)
        text = re.sub(r"_([^_]+)_", r"\1", text)
        # 列表项前缀规范化
        text = re.sub(r"^[\s>*-]+\s*", "", text, flags=re.MULTILINE)
        # 表格分隔线移除
        text = re.sub(r"^\s*\|?(\s*-+\s*\|)+\s*$", "", text, flags=re.MULTILINE)
        # 多余空行压缩
        lines = [line.rstrip() for line in text.splitlines()]
        lines = [line for line in lines if line.strip() != ""]
        return "\n".join(lines)
    
    def clean_text(self, text: str) -> str:
        """
        清理提取的文本，移除多余的空白和特殊字符
        
        Args:
            text: 原始文本
            
        Returns:
            清理后的文本
        """
        # 移除多余的空行
        lines = [line.strip() for line in text.split('\n') if line.strip()]
        clean_text = '\n'.join(lines)
        
        # 移除多余的空格
        clean_text = ' '.join(clean_text.split())
        
        return clean_text