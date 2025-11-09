import os
import sys
import json

# 确保可以导入项目根目录下的 src 包
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

"""
最小TTS冒烟测试：合成一句话并保存到输出目录。
运行方法：
  python scripts/tts_smoke_test.py
需要环境：
  - VOLC_TTS_ACCESS_TOKEN（推荐）或后端可自动获取token
  - 正确的 VOLC_TTS_HTTP_ENDPOINT（若未设置，使用默认HTTPS单向端点）
"""

def main():
    from backend.core.voice_synthesizer import VoiceSynthesizer
    vs = VoiceSynthesizer()
    print(f"[INFO] 使用HTTP端点: {getattr(vs, 'tts_http_url', 'N/A')}")
    print(f"[INFO] 使用WSS端点: {getattr(vs, 'tts_wss_url', 'N/A')}")
    os.makedirs('output', exist_ok=True)
    script = [
        {"speaker": "主持人", "text": "这是一次最小的语音合成冒烟测试。"}
    ]
    out = vs.synthesize_podcast(script, 'output')
    if out and os.path.exists(out) and os.path.getsize(out) > 1024:
        print(f"[OK] 生成音频成功: {out}")
        sys.exit(0)
    else:
        print("[ERROR] 未生成有效音频，请检查配置与日志")
        sys.exit(1)

if __name__ == '__main__':
    # 自动加载 .env
    try:
        from dotenv import load_dotenv
        load_dotenv()
    except Exception:
        pass
    main()