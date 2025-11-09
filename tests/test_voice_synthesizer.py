import unittest
from unittest.mock import patch, MagicMock
import os
import tempfile
import shutil

# 导入被测试的模块
from backend.core.voice_synthesizer import VoiceSynthesizer
from utils.helpers import extract_audio_segments

class TestVoiceSynthesizer(unittest.TestCase):
    
    def setUp(self):
        # 创建临时目录用于测试
        self.test_dir = tempfile.mkdtemp()
        # 创建VoiceSynthesizer实例用于测试
        self.synthesizer = VoiceSynthesizer(
            api_key="test_api_key",
            voice_configs={
                "主持人": {"voice_id": "test_voice_1", "speed": 1.0, "pitch": 0.0},
                "嘉宾": {"voice_id": "test_voice_2", "speed": 1.0, "pitch": 0.0}
            }
        )
    
    def tearDown(self):
        # 清理临时目录
        shutil.rmtree(self.test_dir)
    
    def test_extract_audio_segments(self):
        """
        测试从播客脚本中提取音频片段
        """
        podcast_script = """主持人: 今天我们讨论文档内容。
嘉宾: 好的，这个文档主要讲述了AI技术的发展。
主持人: 能详细说说吗？
嘉宾: 当然可以，首先..."""
        
        segments = extract_audio_segments(podcast_script)
        
        # 验证结果
        self.assertEqual(len(segments), 4)
        self.assertEqual(segments[0]["speaker"], "主持人")
        self.assertEqual(segments[0]["content"], "今天我们讨论文档内容。")
        self.assertEqual(segments[1]["speaker"], "嘉宾")
        self.assertEqual(segments[1]["content"], "好的，这个文档主要讲述了AI技术的发展。")
    
    @patch('backend.core.voice_synthesizer.requests')
    def test_synthesize_speech(self, mock_requests):
        """
        测试语音合成功能
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = b"mock_audio_data"
        mock_requests.post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.synthesizer._synthesize_speech("测试文本", "test_voice", 1.0, 0.0)
        
        # 验证结果
        self.assertEqual(result, b"mock_audio_data")
        mock_requests.post.assert_called_once()
    
    @patch('backend.core.voice_synthesizer.requests')
    def test_synthesize_speech_api_error(self, mock_requests):
        """
        测试语音合成API错误情况
        """
        # 设置模拟响应
        mock_response = MagicMock()
        mock_response.status_code = 500
        mock_requests.post.return_value = mock_response
        
        # 调用被测试的方法
        result = self.synthesizer._synthesize_speech("测试文本", "test_voice", 1.0, 0.0)
        
        # 验证结果（应该返回模拟音频数据）
        self.assertIsInstance(result, bytes)
    
    def test_generate_mock_audio(self):
        """
        测试生成模拟音频数据
        """
        audio_data = self.synthesizer._generate_mock_audio()
        
        # 验证结果
        self.assertIsInstance(audio_data, bytes)
        self.assertTrue(len(audio_data) > 0)
    
    @patch('backend.core.voice_synthesizer.pydub.AudioSegment')
    def test_combine_audio_segments(self, mock_audio_segment):
        """
        测试合并音频片段
        """
        # 设置模拟的AudioSegment
        mock_segment1 = MagicMock()
        mock_segment2 = MagicMock()
        mock_combined = MagicMock()
        
        mock_audio_segment.from_file.side_effect = [mock_segment1, mock_segment2]
        mock_segment1.__add__.return_value = mock_combined
        mock_combined.export.return_value = None
        
        # 创建测试音频文件
        audio_file1 = os.path.join(self.test_dir, "audio1.wav")
        audio_file2 = os.path.join(self.test_dir, "audio2.wav")
        
        with open(audio_file1, "wb") as f:
            f.write(b"test audio 1")
        
        with open(audio_file2, "wb") as f:
            f.write(b"test audio 2")
        
        # 调用被测试的方法
        output_file = os.path.join(self.test_dir, "output.wav")
        self.synthesizer._combine_audio_segments([audio_file1, audio_file2], output_file)
        
        # 验证结果
        mock_combined.export.assert_called_once_with(output_file, format="wav")
    
    @patch('backend.core.voice_synthesizer.VoiceSynthesizer._synthesize_speech')
    @patch('backend.core.voice_synthesizer.VoiceSynthesizer._combine_audio_segments')
    @patch('utils.helpers.ensure_directory')
    @patch('utils.helpers.generate_unique_filename')
    def test_synthesize_podcast(
        self, 
        mock_generate_filename, 
        mock_ensure_directory,
        mock_combine_segments,
        mock_synthesize_speech
    ):
        """
        测试完整的播客合成流程
        """
        # 设置模拟返回值
        mock_generate_filename.return_value = "test_output"
        mock_synthesize_speech.return_value = b"mock_audio_data"
        
        # 测试播客脚本
        podcast_script = """主持人: 测试主持人文本。
嘉宾: 测试嘉宾文本。"""
        
        # 调用被测试的方法
        output_dir = self.test_dir
        result = self.synthesizer.synthesize_podcast(podcast_script, output_dir)
        
        # 验证结果
        expected_output = os.path.join(output_dir, "test_output.wav")
        self.assertEqual(result, expected_output)
        self.assertEqual(mock_synthesize_speech.call_count, 2)
        mock_combine_segments.assert_called_once()

if __name__ == '__main__':
    unittest.main()
