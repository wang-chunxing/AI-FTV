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

from backend.core.document_processor import DocumentProcessor
from backend.core.voice_synthesizer import VoiceSynthesizer


class TestTTSE2E(unittest.TestCase):
    """
    端到端测试：验证从文本提取到语音生成
    依赖 .env 中提供的 VOLC_APP_ID 与 VOLC_TTS_ACCESS_TOKEN。
    """

    def setUp(self):
        self.tmp_dir = tempfile.mkdtemp()
        # 构造一个简单的中文文本文件
        self.input_txt = os.path.join(self.tmp_dir, "sample.txt")
        sample_content = (
            "大家好，欢迎收听我们的节目。这是一段用于测试的文本。\n"
            "今天我们将演示从文本到语音的完整流程。"
        )
        with open(self.input_txt, "w", encoding="utf-8") as f:
            f.write(sample_content)

    def tearDown(self):
        shutil.rmtree(self.tmp_dir)

    def test_text_to_speech_end_to_end(self):
        # 环境与令牌检查
        # 优先使用官方变量 VOLC_TTS_APP_ID
        appid = os.getenv("VOLC_TTS_APP_ID") or os.getenv("VOLC_APP_ID")
        access_token = os.getenv("VOLC_TTS_ACCESS_TOKEN")
        self.assertIsNotNone(appid, "缺少 VOLC_TTS_APP_ID/VOLC_APP_ID 环境变量")
        self.assertTrue(access_token, "缺少 VOLC_TTS_ACCESS_TOKEN 环境变量")

        # 1. 文本提取
        processor = DocumentProcessor()
        text = processor.process_document(self.input_txt)
        self.assertTrue(text and len(text) > 0, "文本文档提取失败")

        # 2. 构造脚本（两位说话者，使用提供的音色）
        voice_shuangkuaisisi = os.getenv("VOICE_TYPE_SHUANGKUAISISI", "zh_female_shuangkuaisisi_moon_bigtts")
        voice_shenyeboke = os.getenv("VOICE_TYPE_SHENYEBOKE", "zh_male_shenyeboke_moon_bigtts")

        script: List[Dict[str, str]] = [
            {"speaker": "爽快思思", "text": text.split("\n")[0]},
            {"speaker": "深夜播客", "text": "下面是由深夜播客带来的补充说明。"}
        ]

        # 3. 语音合成配置与执行
        synthesizer = VoiceSynthesizer()
        synthesizer.set_voice_config("爽快思思", voice_shuangkuaisisi)
        synthesizer.set_voice_config("深夜播客", voice_shenyeboke)

        output_mp3 = synthesizer.synthesize_podcast(script, self.tmp_dir)
        self.assertIsNotNone(output_mp3, "未返回音频文件路径")
        self.assertTrue(os.path.exists(output_mp3), "音频文件未生成")
        self.assertGreater(os.path.getsize(output_mp3), 1000, "音频文件过小，可能生成失败")


if __name__ == "__main__":
    unittest.main()