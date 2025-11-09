import os
from typing import Dict, Any

# 安全导入dotenv
load_dotenv = None
try:
    from dotenv import load_dotenv
    # 全局加载.env文件
    if load_dotenv:
        load_dotenv()
except ImportError:
    # 如果没有安装python-dotenv，创建一个空的load_dotenv函数
    def load_dotenv():
        pass

class Config:
    """
    系统配置类
    """
    # 环境变量名称
    VOLC_API_KEY_ENV = "VOLC_API_KEY"
    LOG_LEVEL_ENV = "LOG_LEVEL"
    
    # 模型特定的环境变量
    VOLC_DOBAO_API_KEY_ENV = "VOLC_DOBAO_API_KEY"
    VOLC_DOBAO_ENDPOINT_ENV = "VOLC_DOBAO_ENDPOINT"
    VOLC_DOBAO_MAX_TOKENS_ENV = "VOLC_DOBAO_MAX_TOKENS"
    VOLC_DOBAO_TEMPERATURE_ENV = "VOLC_DOBAO_TEMPERATURE"
    
    VOLC_EMBED_API_KEY_ENV = "VOLC_EMBED_API_KEY"
    VOLC_EMBED_ENDPOINT_ENV = "VOLC_EMBED_ENDPOINT"
    
    # TTS服务配置
    VOLC_TTS_API_KEY_ENV = "VOLC_TTS_API_KEY"
    VOLC_TTS_ENDPOINT_ENV = "VOLC_TTS_ENDPOINT"
    VOLC_TTS_API_RESOURCE_ID_ENV = "VOLC_TTS_API_RESOURCE_ID"
    # 优先使用官方文档中的 VOLC_TTS_APP_ID，保留 VOLC_APP_ID 作为回退
    VOLC_TTS_APP_ID_ENV = "VOLC_TTS_APP_ID"
    VOLC_APP_ID_ENV = "VOLC_APP_ID"
    VOLC_TTS_TOKEN_URL_ENV = "VOLC_TTS_TOKEN_URL"
    VOLC_TTS_ACCESS_TOKEN_ENV = "VOLC_TTS_ACCESS_TOKEN"
    
    # WebSocket播客服务配置
    VOLC_PODCAST_WSS_URL_ENV = "VOLC_PODCAST_WSS_URL"
    VOLC_PODCAST_APP_KEY_ENV = "VOLC_PODCAST_APP_KEY"
    VOLC_PODCAST_API_RESOURCE_ID_ENV = "VOLC_PODCAST_API_RESOURCE_ID"
    
    # 基础配置
    APP_NAME = "AI-FTV"
    APP_VERSION = "0.1.0"
    
    # 日志配置
    DEFAULT_LOG_LEVEL = "INFO"
    LOG_FORMAT = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
    
    # 文档处理配置
    MAX_DOCUMENT_SIZE = 50 * 1024 * 1024  # 50MB
    MAX_TEXT_LENGTH = 50000  # 最大文本长度
    
    # 火山引擎 API 相关默认配置
    DEFAULT_VOLC_BASE_URL = "https://open.volcengineapi.com"
    DEFAULT_VOLC_API_VERSION = "2024-01-01"
    DEFAULT_MAX_TOKENS = 2000
    DEFAULT_TEMPERATURE = 0.7
    
    # 数据库默认配置（用于SQLite回退）
    DEFAULT_SQLITE_PATH = os.path.join(os.path.dirname(__file__), '..', 'api', 'aiftv.db')
    
    # 语音合成配置
    TTS_API_URL = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
    DEFAULT_TTS_API_RESOURCE_ID = "volc.service_type.10029"
    DEFAULT_APP_ID = "4722322392"
    DEFAULT_TTS_TOKEN_URL = "https://openspeech.bytedance.com/api/v1/sts/token"
    
    # WebSocket播客服务默认配置
    DEFAULT_PODCAST_WSS_URL = "wss://openspeech.bytedance.com/api/v3/sami/podcasttts"
    DEFAULT_PODCAST_APP_KEY = "aGjiRDfUWiX"
    DEFAULT_PODCAST_API_RESOURCE_ID = "volc.service_type.10050"
    DEFAULT_VOICE_CONFIGS = {
        "主持人": {
            "voice_id": "BV700_v2_streaming",
            "speed": 1.0,
            "pitch": 0.0
        },
        "嘉宾": {
            "voice_id": "BV601_streaming",
            "speed": 1.0,
            "pitch": 0.0
        }
    }
    
    # 输出配置
    DEFAULT_OUTPUT_FOLDER = "./output"
    
    # 支持的文件格式
    SUPPORTED_FORMATS = [".pdf", ".txt", ".docx"]
    
    # Web界面配置
    STREAMLIT_CONFIG = {
        "page_title": "AI-FTV 文档到播客转换系统",
        "page_icon": "🎙️",
        "layout": "wide",
        "initial_sidebar_state": "expanded"
    }
    
    def __init__(self):
        # 从环境变量读取配置
        self.volc_api_key = os.getenv("VOLC_API_KEY", "")
        self.log_level = os.getenv("LOG_LEVEL", self.DEFAULT_LOG_LEVEL)
        
        # 豆包模型配置 - 适配ARK API格式
        self.doubao_api_key = os.getenv("VOLC_DOBAO_API_KEY") or self.volc_api_key
        self.doubao_model_id = os.getenv("VOLC_DOBAO_MODEL_ID") or "doubao-seed-1-6-251015"  # 使用model_id而不是endpoint
        self.doubao_endpoint = self.doubao_model_id  # 保持向后兼容
        self.doubao_max_tokens = int(os.getenv("VOLC_DOBAO_MAX_TOKENS", str(self.DEFAULT_MAX_TOKENS)))
        self.doubao_temperature = float(os.getenv("VOLC_DOBAO_TEMPERATURE", str(self.DEFAULT_TEMPERATURE)))
        
        # 文本嵌入模型配置
        self.embed_api_key = os.getenv("VOLC_EMBED_API_KEY") or self.volc_api_key
        self.embed_model_id = os.getenv("VOLC_EMBED_MODEL_ID") or "text-embedding-v1"  # 使用model_id
        self.embed_endpoint = self.embed_model_id  # 保持向后兼容
        
        # 数据库配置（统一SQLAlchemy）
        raw_db_url = os.getenv("DATABASE_URL", "")
        if not raw_db_url:
            self.database_url = f"sqlite:///{os.path.abspath(self.DEFAULT_SQLITE_PATH)}"
        else:
            # 若为postgresql且未指定驱动，改用pg8000以避免本地编译依赖
            self.database_url = (
                raw_db_url.replace("postgresql://", "postgresql+pg8000://", 1)
                if raw_db_url.startswith("postgresql://") and "+" not in raw_db_url
                else raw_db_url
            )
        
        # TTS服务配置
        self.tts_api_key = os.getenv("VOLC_TTS_API_KEY") or self.volc_api_key
        self.tts_endpoint = os.getenv(self.VOLC_TTS_ENDPOINT_ENV) or self.TTS_API_URL
        self.tts_api_resource_id = os.getenv(self.VOLC_TTS_API_RESOURCE_ID_ENV) or self.DEFAULT_TTS_API_RESOURCE_ID
        # 按官方说明优先读取 VOLC_TTS_APP_ID，其次回退到 VOLC_APP_ID
        self.appid = (
            os.getenv(self.VOLC_TTS_APP_ID_ENV)
            or os.getenv(self.VOLC_APP_ID_ENV)
            or self.DEFAULT_APP_ID
        )
        self.tts_token_url = os.getenv("VOLC_TTS_TOKEN_URL") or self.DEFAULT_TTS_TOKEN_URL
        self.tts_access_token = os.getenv(self.VOLC_TTS_ACCESS_TOKEN_ENV, "")
        
        # WebSocket播客服务配置
        self.podcast_wss_url = os.getenv("VOLC_PODCAST_WSS_URL") or self.DEFAULT_PODCAST_WSS_URL
        self.podcast_app_key = os.getenv("VOLC_PODCAST_APP_KEY") or self.DEFAULT_PODCAST_APP_KEY
        self.podcast_api_resource_id = os.getenv("VOLC_PODCAST_API_RESOURCE_ID") or self.DEFAULT_PODCAST_API_RESOURCE_ID
    
    def get_model_config(self, model_name):
        """根据模型名称获取对应的配置"""
        model_configs = {
            'doubao-pro': {
                'api_key': self.doubao_api_key,
                'model_id': self.doubao_model_id,  # 添加model_id参数
                'endpoint': self.doubao_endpoint,  # 保持向后兼容
                'max_tokens': self.doubao_max_tokens,
                'temperature': self.doubao_temperature,
                'service_type': 'llm'
            },
            'text-embedding': {
                'api_key': self.embed_api_key,
                'model_id': self.embed_model_id,  # 添加model_id参数
                'endpoint': self.embed_endpoint,  # 保持向后兼容
                'service_type': 'embedding'
            },
            'tts': {
                'api_key': self.tts_api_key,
                'api_resource_id': self.tts_api_resource_id,
                'endpoint': self.tts_endpoint,
                'appid': self.appid,
                'service_type': 'tts'
            },
            'podcast': {
                'api_key': self.tts_api_key,  # 复用TTS的API密钥
                'wss_url': self.podcast_wss_url,
                'app_key': self.podcast_app_key,
                'api_resource_id': self.podcast_api_resource_id,
                'appid': self.appid,
                'service_type': 'podcast'
            }
        }
        
        return model_configs.get(model_name, None)
    
    @classmethod
    def get_config(cls):
        """获取配置单例"""
        if not hasattr(cls, '_instance'):
            cls._instance = cls()
        return cls._instance
    
    def to_dict(self) -> Dict[str, Any]:
        """
        获取完整配置
        
        Returns:
            配置字典
        """
        return {
            "app_name": self.APP_NAME,
            "app_version": self.APP_VERSION,
            "log_level": self.log_level,
            "log_format": self.LOG_FORMAT,
            "max_document_size": self.MAX_DOCUMENT_SIZE,
            "max_text_length": self.MAX_TEXT_LENGTH,
            "default_model": "doubao-pro",
            "max_tokens": self.doubao_max_tokens,
            "temperature": self.doubao_temperature,
            "volc_api_key": "******" if self.volc_api_key else "",  # 不显示完整密钥
            "volc_base_url": self.DEFAULT_VOLC_BASE_URL,
            "tts_api_url": self.TTS_API_URL,
            "tts_api_resource_id": "******" if self.tts_api_resource_id else "",
            "tts_token_url": self.tts_token_url,
            "tts_access_token": "******" if self.tts_access_token else "",
            "default_voice_configs": self.DEFAULT_VOICE_CONFIGS,
            "default_output_folder": self.DEFAULT_OUTPUT_FOLDER,
            "supported_formats": self.SUPPORTED_FORMATS,
            "streamlit_config": self.STREAMLIT_CONFIG,
            "database_url": self.database_url,
        }
    
    @classmethod
    def update_config(cls, **kwargs):
        """
        更新配置
        
        Args:
            **kwargs: 配置项
        """
        config = cls.get_config()
        for key, value in kwargs.items():
            if hasattr(config, key):
                setattr(config, key, value)
        return config

# 创建配置实例
config = Config.get_config()