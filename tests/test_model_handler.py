import unittest
from unittest.mock import patch, MagicMock
import json

# 导入被测试的模块
from backend.core.model_handler import ModelHandler

class TestModelHandler(unittest.TestCase):
    
    def setUp(self):
        # 创建ModelHandler实例用于测试
        self.model_handler = ModelHandler(api_key="test_api_key", secret_key="test_secret_key")
    
    @patch('backend.core.model_handler.requests')
    def test_analyze_document(self, mock_requests):
        """
        测试文档分析功能
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "data": {
                "content": "这是文档的关键信息摘要。"
            }
        }
        mock_requests.post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.model_handler.analyze_document("这是测试文档内容")
        
        # 验证结果
        self.assertEqual(result, "这是文档的关键信息摘要。")
        mock_requests.post.assert_called_once()
    
    @patch('backend.core.model_handler.requests')
    def test_analyze_document_api_error(self, mock_requests):
        """
        测试文档分析API错误情况
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 500
        mock_requests.post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.model_handler.analyze_document("这是测试文档内容")
        
        # 验证结果（应该返回None）
        self.assertIsNone(result)
    
    @patch('backend.core.model_handler.requests')
    def test_generate_podcast_script(self, mock_requests):
        """
        测试播客脚本生成功能
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "data": {
                "content": "主持人: 今天我们讨论文档内容。\n嘉宾: 好的，这个文档主要讲述了..."
            }
        }
        mock_requests.post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.model_handler.generate_podcast_script("这是文档摘要")
        
        # 验证结果
        self.assertEqual(result, "主持人: 今天我们讨论文档内容。\n嘉宾: 好的，这个文档主要讲述了...")
        mock_requests.post.assert_called_once()
    
    def test_generate_podcast_script_fallback(self):
        """
        测试播客脚本生成的回退机制
        """
        # 当API调用失败时，应该使用模拟数据
        result = self.model_handler._generate_mock_podcast_script("这是测试文档摘要")
        
        # 验证结果包含预期的格式
        self.assertIn("主持人:", result)
        self.assertIn("嘉宾:", result)
    
    def test_extract_key_points(self):
        """
        测试从摘要中提取关键点
        """
        summary = "这是一个测试摘要，包含几个关键点：1. 第一点，2. 第二点，3. 第三点。"
        key_points = self.model_handler._extract_key_points(summary)
        
        # 验证结果
        self.assertGreater(len(key_points), 0)
        self.assertIsInstance(key_points, list)
    
    @patch('backend.core.model_handler.requests.post')
    def test_call_model_api(self, mock_post):
        """
        测试调用模型API的通用方法
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "data": {
                "content": "测试响应"
            }
        }
        mock_post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.model_handler._call_model_api("测试提示")
        
        # 验证结果
        self.assertEqual(result, "测试响应")
        mock_post.assert_called_once()
        
        # 检查请求参数
        args, kwargs = mock_post.call_args
        self.assertEqual(kwargs["headers"]["Content-Type"], "application/json")

if __name__ == '__main__':
    unittest.main()
