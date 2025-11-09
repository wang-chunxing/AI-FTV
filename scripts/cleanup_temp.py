import os
import sys

"""
清理临时文件脚本：
- 删除 output/ 与 uploads/ 目录下的历史临时文件
- 保留测试相关文件（例如 *.json 脚本与 *.py 测试文件不删除）

用法：
  python scripts/cleanup_temp.py
"""

def safe_unlink(path: str):
    try:
        os.remove(path)
        print(f"[DEL] {path}")
    except Exception:
        pass


def cleanup_dir(root: str):
    if not os.path.isdir(root):
        return
    for name in os.listdir(root):
        p = os.path.join(root, name)
        # 保留脚本 JSON 和 Python 文件
        if os.path.isdir(p):
            continue
        ext = os.path.splitext(name)[1].lower()
        if ext in ('.py', '.json'):
            continue
        safe_unlink(p)


def main():
    base = os.getcwd()
    output = os.path.join(base, 'output')
    uploads = os.path.join(base, 'uploads')
    print(f"[INFO] 清理目录: {output}")
    cleanup_dir(output)
    print(f"[INFO] 清理目录: {uploads}")
    cleanup_dir(uploads)
    print('[SUCCESS] 清理完成')


if __name__ == '__main__':
    main()