import os
import json
import logging
from typing import Optional, List, Dict, Any

# 安全导入dotenv，避免ImportError
dotenv_loaded = False
try:
    from dotenv import load_dotenv
    dotenv_loaded = True
except ImportError:
    # 如果没有安装python-dotenv，创建一个空的load_dotenv函数
    def load_dotenv():
        pass

# 导入requests
import requests

# 导入配置系统
from config.config import Config

class ModelHandler:
    """
    AI模型处理器，支持多个火山引擎模型和服务的配置和调用
    """
    
    def __init__(self):
        """
        初始化模型处理器，配置多个火山引擎模型和服务
        """
        self.logger = logging.getLogger(__name__)
        # 只有在dotenv加载成功时才调用load_dotenv
        if dotenv_loaded:
            load_dotenv()
        
        # 获取配置实例
        self.config = Config.get_config()
        
        # 默认使用的模型
        self.default_model = "doubao-pro"
        
        # 检查是否有可用的API密钥
        self.has_valid_api_key = self._check_valid_api_keys()
        if not self.has_valid_api_key:
            self.logger.warning("未配置任何有效的火山引擎API密钥，将使用示例模式")
    
    def _check_valid_api_keys(self) -> bool:
        """
        检查是否有有效的API密钥
        
        Returns:
            是否有有效的API密钥
        """
        # 检查所有模型的API密钥
        models = ['doubao-pro', 'text-embedding']
        for model in models:
            model_config = self.config.get_model_config(model)
            if model_config and model_config.get("api_key") and str(model_config.get("api_key")):
                return True
        return False
    
    def analyze_document(self, content: str, model_name: str = None) -> Dict[str, Any]:
        """
        分析文档内容，提取关键信息
        
        Args:
            content: 文档内容
            model_name: 要使用的模型名称，默认使用默认模型
            
        Returns:
            分析结果，包含摘要和关键信息
        """
        # 如果内容过长，进行截断
        max_content_length = 10000  # 根据模型限制调整
        if len(content) > max_content_length:
            content = content[:max_content_length] + "\n[内容过长，已截断]"
        
        prompt = f"""
请分析以下文档内容，并提取关键信息。请以JSON格式返回：
1. summary: 文档的简要摘要
2. key_points: 3-5个关键要点
3. main_topics: 主要讨论的主题列表

文档内容：
{content}
"""
        
        try:
            if self.has_valid_api_key:
                response = self._call_api(prompt, model_name=model_name)
                return self._parse_response(response)
            else:
                # 返回模拟数据
                return self._get_mock_analysis(content)
        except Exception as e:
            self.logger.error(f"分析文档时出错: {str(e)}")
            # 返回模拟数据作为备用
            return self._get_mock_analysis(content)
    
    def generate_podcast_script(self, analysis_result: Dict[str, Any], model_name: str = None) -> List[Dict[str, str]]:
        """
        根据文档分析结果生成播客脚本
        
        Args:
            analysis_result: 文档分析结果
            model_name: 要使用的模型名称，默认使用默认模型
            
        Returns:
            播客脚本，包含多个对话回合
        """
        summary = analysis_result.get("summary", "")
        key_points = analysis_result.get("key_points", [])
        
        # 构建关键要点字符串
        key_points_str = '\n'.join([f"- {point}" for point in key_points])
        
        # 构建提示词
        prompt = """
请根据以下文档分析结果，生成一个自然、流畅的播客脚本。脚本应该采用两个人对话的形式（主持人和嘉宾），
围绕文档的关键内容进行讨论。对话应该包括介绍、主要内容讨论和总结部分。

文档摘要：
"""
        prompt += summary + "\n\n"
        prompt += "关键要点：\n"
        prompt += key_points_str + "\n\n"
        prompt += """
请生成一个包含5-8个回合的对话，每个回合都有明确的说话者和内容。
格式要求：
[
  {
    "speaker": "主持人/嘉宾",
    "text": "对话内容"
  }, ...
]
"""
        
        try:
            if self.has_valid_api_key:
                response = self._call_api(prompt, model_name=model_name)
                # 尝试解析JSON响应
                try:
                    script_data = json.loads(response)
                    if isinstance(script_data, list):
                        return script_data
                except json.JSONDecodeError:
                    self.logger.warning("无法解析JSON响应，尝试提取内容")
                # 如果JSON解析失败，返回模拟数据
            return self._get_mock_podcast_script(analysis_result)
        except Exception as e:
            self.logger.error(f"生成播客脚本时出错: {str(e)}")
            return self._get_mock_podcast_script(analysis_result)
    
    def _call_api(self, prompt: str, model_name: str = None) -> str:
        """
        调用指定的火山引擎模型API，适配ARK API格式
        
        Args:
            prompt: 提示词
            model_name: 要使用的模型名称，默认使用默认模型
            
        Returns:
            API返回的文本
        """
        # 使用指定模型或默认模型
        model_name = model_name or self.default_model
        
        # 从配置中获取模型配置
        model_config = self.config.get_model_config(model_name)
        if not model_config:
            self.logger.warning(f"未找到模型配置: {model_name}，使用默认模型")
            model_name = self.default_model
            model_config = self.config.get_model_config(model_name)
            if not model_config:
                raise Exception(f"无法获取模型配置: {model_name}")
        
        # 获取必要的配置信息，确保返回字符串类型
        api_key = str(model_config.get("api_key", "")) if model_config.get("api_key") is not None else ""
        model_id = str(model_config.get("model_id", "doubao-seed-1-6-251015")) if model_config.get("model_id") is not None else "doubao-seed-1-6-251015"
        service_type = str(model_config.get("service_type", "llm")) if model_config.get("service_type") is not None else "llm"
        
        # 如果API密钥不存在，使用示例模式
        if not api_key:
            self.logger.warning(f"模型 {model_name} 未配置API密钥，使用示例模式")
            raise Exception(f"模型 {model_name} 未配置API密钥")
        
        # 使用火山引擎ARK API的标准端点
        endpoint = "https://ark.cn-beijing.volces.com/api/v3/chat/completions"
        
        # 构建请求头
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }
        
        # 根据服务类型构建不同的请求参数
        if service_type == "llm":
            # 适配火山引擎ARK API格式
            payload = {
                "model": model_id,  # 使用model_id作为模型参数
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": prompt
                            }
                        ]
                    }
                ],
                "temperature": model_config.get("temperature", 0.7),
                "max_tokens": model_config.get("max_tokens", 2000)
            }
        elif service_type == "embedding":
            # 嵌入服务使用单独的端点
            endpoint = "https://ark.cn-beijing.volces.com/api/v3/embeddings"
            payload = {
                "model": model_id,
                "input": prompt
            }
        else:
            # 默认LLM payload
            payload = {
                "model": model_id,
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": prompt
                            }
                        ]
                    }
                ],
                "temperature": model_config.get("temperature", 0.7),
                "max_tokens": model_config.get("max_tokens", 2000)
            }
        
        try:
            # 发送请求
            self.logger.info(f"调用API: {endpoint}, 模型: {model_id}")
            response = requests.post(endpoint, headers=headers, json=payload)
            response.raise_for_status()
            
            # 解析响应
            response_data = response.json()
            
            # 根据不同服务类型提取响应数据
            if service_type == "llm":
                # LLM服务返回content
                return response_data.get("choices", [{}])[0].get("message", {}).get("content", "")
            elif service_type == "embedding":
                # 嵌入服务返回embedding
                return response_data
            else:
                # 默认返回content
                return response_data.get("choices", [{}])[0].get("message", {}).get("content", "")
                
        except requests.exceptions.RequestException as e:
            self.logger.error(f"调用API失败: {str(e)}")
            # 打印响应内容以便调试
            if hasattr(e, 'response') and e.response:
                self.logger.error(f"API响应状态码: {e.response.status_code}")
                self.logger.error(f"API响应内容: {e.response.text}")
            raise
        except (json.JSONDecodeError, KeyError) as e:
            self.logger.error(f"解析API响应失败: {str(e)}")
            raise
    
    def add_model_config(self, model_name: str, config: Dict[str, Any]):
        """
        添加或更新模型配置
        
        Args:
            model_name: 模型名称
            config: 模型配置字典，包含api_key、model_id、service_type等
        """
        # 确保配置包含必要字段
        required_fields = ["api_key", "model_id", "service_type"]
        for field in required_fields:
            if field not in config:
                raise ValueError(f"模型配置缺少必要字段: {field}")
        
        # 通过配置系统更新模型配置
        self.config.update_config(**{f"volc_{model_name.replace('-', '_')}_api_key": config.get("api_key")})
        self.config.update_config(**{f"volc_{model_name.replace('-', '_')}_model_id": config.get("model_id")})
        
        # 为了向后兼容，同时更新endpoint（使用model_id）
        self.config.update_config(**{f"volc_{model_name.replace('-', '_')}_endpoint": config.get("model_id")})
        
        # 如果有其他配置参数，也一并更新
        if "temperature" in config:
            self.config.update_config(**{f"volc_{model_name.replace('-', '_')}_temperature": str(config.get("temperature"))})
        if "max_tokens" in config:
            self.config.update_config(**{f"volc_{model_name.replace('-', '_')}_max_tokens": str(config.get("max_tokens"))})
        
        self.logger.info(f"模型配置已添加/更新: {model_name}, 使用model_id: {config.get('model_id')}")
        
        # 重新检查是否有有效API密钥
        self.has_valid_api_key = self._check_valid_api_keys()
    
    def set_default_model(self, model_name: str):
        """
        设置默认使用的模型
        
        Args:
            model_name: 模型名称
        """
        # 检查模型是否在配置中
        model_config = self.config.get_model_config(model_name)
        if not model_config:
            raise ValueError(f"未找到模型配置: {model_name}")
        
        self.default_model = model_name
        self.logger.info(f"默认模型已设置为: {model_name}")
    
    def get_available_models(self) -> List[str]:
        """
        获取所有可用的模型名称
        
        Returns:
            模型名称列表
        """
        # 从配置中获取所有支持的模型
        return ['doubao-pro', 'text-embedding']
    
    def _parse_response(self, response: str) -> Dict[str, Any]:
        """
        解析API响应
        
        Args:
            response: API返回的文本
            
        Returns:
            解析后的JSON数据
        """
        try:
            return json.loads(response)
        except json.JSONDecodeError:
            # 如果JSON解析失败，尝试提取关键信息
            return {
                "summary": "文档内容的摘要",
                "key_points": ["关键点1", "关键点2", "关键点3"],
                "main_topics": ["主题1", "主题2"]
            }
    
    def _get_mock_analysis(self, content: str) -> Dict[str, Any]:
        """
        获取模拟的分析结果
        
        Args:
            content: 文档内容
            
        Returns:
            模拟的分析结果
        """
        # 根据内容生成简单的模拟分析
        sample_summary = "这是一个文档的摘要，包含了文档的主要内容和观点。"
        if content:
            # 尝试从内容中提取第一句话作为摘要开头
            first_sentence = content.split('.')[0]
            if first_sentence and len(first_sentence) > 10:
                sample_summary = first_sentence[:100] + "..."
        
        return {
            "summary": sample_summary,
            "key_points": [
                "文档讨论了一个重要主题",
                "提到了几个关键概念",
                "包含了一些有价值的信息"
            ],
            "main_topics": ["主题A", "主题B", "主题C"]
        }
    
    def _get_mock_podcast_script(self, analysis_result: Dict[str, Any]) -> List[Dict[str, str]]:
        """
        获取模拟的播客脚本
        
        Args:
            analysis_result: 文档分析结果
            
        Returns:
            模拟的播客脚本
        """
        return [
            {
                "speaker": "主持人",
                "text": "欢迎收听我们的节目！今天我们要讨论一个非常有趣的话题。"
            },
            {
                "speaker": "嘉宾",
                "text": "是的，我很高兴能和大家分享这个话题。让我先简单介绍一下。"
            },
            {
                "speaker": "主持人",
                "text": "请给我们讲讲这个主题的关键点吧。"
            },
            {
                "speaker": "嘉宾",
                "text": f"好的，主要有以下几点：{analysis_result.get('key_points', ['要点1', '要点2'])[0]}。"
            },
            {
                "speaker": "主持人",
                "text": "这很有启发性！您能深入讲解一下吗？"
            },
            {
                "speaker": "嘉宾",
                "text": f"当然可以。让我详细解释一下{analysis_result.get('main_topics', ['主题1'])[0]}..."
            },
            {
                "speaker": "主持人",
                "text": "感谢您的精彩分享！今天的节目就到这里。"
            }
        ]