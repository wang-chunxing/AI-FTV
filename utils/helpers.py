import os
import re
import logging
from typing import Dict, List, Any, Optional
import time
import uuid
import json

# 配置日志
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def validate_file_path(file_path: str, supported_formats: List[str]) -> bool:
    """
    验证文件路径是否有效
    
    Args:
        file_path: 文件路径
        supported_formats: 支持的文件格式列表
    
    Returns:
        文件是否有效
    """
    if not os.path.exists(file_path):
        logger.error(f"文件不存在: {file_path}")
        return False
    
    if not os.path.isfile(file_path):
        logger.error(f"路径不是文件: {file_path}")
        return False
    
    _, ext = os.path.splitext(file_path)
    if ext.lower() not in supported_formats:
        logger.error(f"不支持的文件格式: {ext}")
        return False
    
    return True

def validate_file_size(file_path: str, max_size: int) -> bool:
    """
    验证文件大小是否在限制范围内
    
    Args:
        file_path: 文件路径
        max_size: 最大文件大小（字节）
    
    Returns:
        文件大小是否有效
    """
    file_size = os.path.getsize(file_path)
    if file_size > max_size:
        logger.error(f"文件大小超过限制: {file_size/1024/1024:.2f}MB > {max_size/1024/1024:.2f}MB")
        return False
    
    return True

def clean_text(text: str) -> str:
    """
    清理文本内容
    
    Args:
        text: 原始文本
    
    Returns:
        清理后的文本
    """
    # 移除多余的空白字符
    text = re.sub(r'\s+', ' ', text)
    
    # 移除控制字符（除了换行和回车）
    text = re.sub(r'[\x00-\x09\x0b-\x1f\x7f-\x9f]', '', text)
    
    # 清理特殊字符
    text = text.strip()
    
    return text

def split_text_by_length(text: str, max_length: int) -> List[str]:
    """
    将文本按长度分割
    
    Args:
        text: 原始文本
        max_length: 最大长度
    
    Returns:
        分割后的文本列表
    """
    chunks = []
    start = 0
    
    while start < len(text):
        end = start + max_length
        if end >= len(text):
            chunks.append(text[start:])
            break
        
        # 尝试在句子结束处分割
        end_punctuation = text[start:end].rfind('.')
        if end_punctuation > max_length * 0.7:  # 确保至少分割70%的内容
            end = end_punctuation + 1
        else:
            # 尝试在空格处分割
            space_pos = text[start:end].rfind(' ')
            if space_pos > max_length * 0.7:
                end = space_pos + 1
        
        chunks.append(text[start:end])
        start = end
    
    return chunks

def ensure_directory(directory: str) -> None:
    """
    确保目录存在，如果不存在则创建
    
    Args:
        directory: 目录路径
    """
    if not os.path.exists(directory):
        os.makedirs(directory)
        logger.info(f"创建目录: {directory}")

def generate_unique_filename(prefix: str = "", suffix: str = "") -> str:
    """
    生成唯一文件名
    
    Args:
        prefix: 文件名前缀
        suffix: 文件名后缀
    
    Returns:
        唯一文件名
    """
    timestamp = time.strftime("%Y%m%d_%H%M%S")
    unique_id = str(uuid.uuid4())[:8]
    
    filename = f"{prefix}{timestamp}_{unique_id}{suffix}"
    return filename

def format_time(seconds: float) -> str:
    """
    格式化时间
    
    Args:
        seconds: 秒数
    
    Returns:
        格式化的时间字符串
    """
    if seconds < 1:
        return f"{seconds*1000:.0f}ms"
    elif seconds < 60:
        return f"{seconds:.2f}s"
    else:
        minutes = int(seconds // 60)
        remaining_seconds = seconds % 60
        return f"{minutes}m {remaining_seconds:.0f}s"

def save_json(data: Dict[str, Any], file_path: str) -> bool:
    """
    保存JSON数据
    
    Args:
        data: 要保存的数据
        file_path: 文件路径
    
    Returns:
        是否保存成功
    """
    try:
        # 确保目录存在
        ensure_directory(os.path.dirname(file_path))
        
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        
        logger.info(f"JSON数据已保存到: {file_path}")
        return True
    except Exception as e:
        logger.error(f"保存JSON数据失败: {str(e)}")
        return False

def load_json(file_path: str) -> Optional[Dict[str, Any]]:
    """
    加载JSON数据
    
    Args:
        file_path: 文件路径
    
    Returns:
        加载的数据，如果失败则返回None
    """
    try:
        if not os.path.exists(file_path):
            logger.error(f"文件不存在: {file_path}")
            return None
        
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        return data
    except Exception as e:
        logger.error(f"加载JSON数据失败: {str(e)}")
        return None

def extract_audio_segments(podcast_script: str) -> List[Dict[str, str]]:
    """
    从播客脚本中提取音频片段
    
    Args:
        podcast_script: 播客脚本
    
    Returns:
        音频片段列表
    """
    segments = []
    
    # 匹配主持人和嘉宾的对话
    pattern = r'(主持人|嘉宾):\s*(.*?)\n(?=(?:主持人|嘉宾):|$)'
    matches = re.finditer(pattern, podcast_script, re.DOTALL)
    
    for match in matches:
        speaker = match.group(1)
        content = match.group(2).strip()
        
        if speaker and content:
            segments.append({
                'speaker': speaker,
                'content': content
            })
    
    # 如果没有匹配到，尝试简单的分割
    if not segments:
        lines = podcast_script.strip().split('\n')
        for line in lines:
            line = line.strip()
            if ': ' in line or '：' in line:
                parts = re.split(r'[:：]\s*', line, 1)
                if len(parts) == 2:
                    segments.append({
                        'speaker': parts[0].strip(),
                        'content': parts[1].strip()
                    })
    
    return segments