#!/usr/bin/env python3
import os
import sys
import subprocess

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass


def main():
    app_id = os.getenv("VOLC_TTS_APP_ID") or os.getenv("VOLC_APP_ID")
    access_token = os.getenv("VOLC_TTS_ACCESS_TOKEN") or os.getenv("VOLC_TTS_API_KEY")
    if not app_id or not access_token:
        print("请在 .env 中设置真实的 VOLC_TTS_APP_ID 与 VOLC_TTS_ACCESS_TOKEN")
        sys.exit(2)

    # 文本与音色：优先使用用户定义的音色，其次提供一个默认值
    text = os.getenv("SMOKE_TEXT") or "你好，我是火山引擎的语音合成服务。这是一个美好的旅程。"
    voice = (
        os.getenv("VOLC_VOICE_TYPE")
        or os.getenv("VOICE_TYPE_SHUANGKUAISISI")
        or "zh_female_shuangkuaisisi_moon_bigtts"
    )

    # 直接调用官方 demo 脚本
    script_path = os.path.join(
        os.path.dirname(__file__), "..", "volcengine_bidirection_demo", "examples", "volcengine", "bidirection.py"
    )
    cmd = [
        sys.executable,
        script_path,
        "--appid",
        str(app_id),
        "--access_token",
        str(access_token),
        "--voice_type",
        voice,
        "--text",
        text,
        "--encoding",
        "wav",
    ]

    print("执行命令:", " ".join(cmd))
    try:
        subprocess.run(cmd, check=True)
        print("官方 demo 执行成功，已生成 wav 音频。")
    except subprocess.CalledProcessError as e:
        print("官方 demo 执行失败:", e)
        sys.exit(e.returncode or 1)


if __name__ == "__main__":
    main()