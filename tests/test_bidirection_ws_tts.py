import os
import unittest
import tempfile
import shutil

from typing import List, Dict

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

from backend.core.voice_synthesizer import VoiceSynthesizer


class TestBidirectionWSTTS(unittest.TestCase):
    """
    验证双向WebSocket TTS流程是否可用：
    - 使用环境变量 `VOLC_APP_ID` 与 `VOLC_TTS_ACCESS_TOKEN`
    - 按官方示例逐字符发送文本，检查是否返回音频
    - 与本地实现的HTTP单向回退保持独立，专测双向链路
    """

    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp_dir)

    def test_bidirection_ws_basic(self):
        # 优先使用官方变量 VOLC_TTS_APP_ID
        appid = os.getenv("VOLC_TTS_APP_ID") or os.getenv("VOLC_APP_ID")
        access_token = os.getenv("VOLC_TTS_ACCESS_TOKEN")

        self.assertTrue(appid, "缺少 VOLC_TTS_APP_ID/VOLC_APP_ID 环境变量")
        self.assertTrue(access_token, "缺少 VOLC_TTS_ACCESS_TOKEN 环境变量")

        # 构造最小脚本，确保逐字符发送可工作
        script: List[Dict[str, str]] = [
            {"speaker": "主持人", "text": "这是一个双向TTS测试用例。"},
        ]

        synth = VoiceSynthesizer()
        # 指定voice_type，匹配官方资源映射规则
        synth.set_voice_config("主持人", os.getenv("VOICE_TYPE_SHUANGKUAISISI", "BV700_v2_streaming"))

        # 强制走双向实现：直接调用内部双向实现方法，绕过HTTP回退
        # 注意：内部方法返回的是合并后的文件路径，若片段为空应返回None
        output = synth._synthesize_podcast_via_bidirection(script, self.tmp_dir)

        self.assertIsNotNone(output, "双向TTS未返回输出文件路径")
        self.assertTrue(os.path.exists(output), "双向TTS输出文件不存在")
        self.assertGreater(os.path.getsize(output), 1000, "双向TTS输出文件过小，可能生成失败")


if __name__ == "__main__":
    unittest.main()