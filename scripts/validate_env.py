import os
import sys

"""
环境配置验证脚本：
- 使用 SQLAlchemy 检查数据库连接（支持 PostgreSQL/SQLite）
- 检查 MinIO 连接并确保 bucket 存在
- 检查关键环境变量是否配置完整

用法：
  python scripts/validate_env.py
"""

def check_env_vars():
    required = [
        # MinIO（数据库可选，允许SQLite回退）
        'MINIO_ENDPOINT', 'MINIO_ACCESS_KEY', 'MINIO_SECRET_KEY', 'MINIO_BUCKET'
    ]
    missing = [k for k in required if not os.getenv(k)]
    if missing:
        print(f"[ERROR] 缺少环境变量: {', '.join(missing)}")
        return False
    if not os.getenv('DATABASE_URL'):
        print('[INFO] 未设置 DATABASE_URL，将回退使用本地SQLite数据库')
    print("[OK] 环境变量已配置完整")
    return True


def _normalize_db_url(url: str) -> str:
    if not url:
        # 默认使用项目内SQLite文件
        base_dir = os.path.dirname(os.path.dirname(__file__))
        sqlite_path = os.path.join(base_dir, 'api', 'aiftv.db')
        return f"sqlite:///{sqlite_path}"
    # 若为postgresql且未指定驱动，改用pg8000以避免本地编译依赖
    if url.startswith("postgresql://") and "+" not in url:
        return url.replace("postgresql://", "postgresql+pg8000://", 1)
    return url


def check_database():
    try:
        from sqlalchemy import create_engine
        from sqlalchemy.sql import text
    except ImportError:
        print('[ERROR] 未安装 SQLAlchemy，请先安装：pip install SQLAlchemy')
        return False
    except Exception as e:
        print(f'[ERROR] 导入 SQLAlchemy 失败: {e}')
        return False
    raw_url = os.getenv('DATABASE_URL', '')
    url = _normalize_db_url(raw_url)
    try:
        engine = create_engine(url, pool_pre_ping=True, future=True)
        with engine.connect() as conn:
            # 简单连通性：SQLite/PG均可执行的SELECT 1
            conn.execute(text('SELECT 1'))
            dialect = engine.dialect.name
            # 如为PostgreSQL，尝试获取版本
            ver_info = None
            if dialect == 'postgresql':
                try:
                    ver_info = conn.execute(text('SELECT version();')).scalar()
                except Exception:
                    ver_info = 'postgresql (version unknown)'
            print(f"[OK] 数据库连接成功，dialect={dialect}{' | ' + ver_info if ver_info else ''}")
        return True
    except Exception as e:
        print(f"[ERROR] 数据库连接失败: {e}")
        return False


def check_minio():
    try:
        from minio import Minio
    except Exception:
        print('[ERROR] 未安装 minio 包，请先安装：pip install minio')
        return False
    endpoint = os.getenv('MINIO_ENDPOINT')
    access_key = os.getenv('MINIO_ACCESS_KEY')
    secret_key = os.getenv('MINIO_SECRET_KEY')
    bucket = os.getenv('MINIO_BUCKET', 'aiftv')
    secure = os.getenv('MINIO_SECURE', 'false').lower() == 'true'
    if not endpoint or not access_key or not secret_key:
        print('[ERROR] MinIO 环境变量未配置完整')
        return False
    try:
        client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=secure)
        if not client.bucket_exists(bucket):
            client.make_bucket(bucket)
            print(f"[OK] 已创建桶: {bucket}")
        else:
            print(f"[OK] 桶存在: {bucket}")
        # 简单上传与访问验证
        import time
        import tempfile
        with tempfile.NamedTemporaryFile('w', delete=False) as tf:
            tf.write('env validate test')
            temp_path = tf.name
        object_name = f"env_validate_{int(time.time())}.txt"
        client.fput_object(bucket, object_name, temp_path, content_type='text/plain')
        url = os.getenv('MINIO_PUBLIC_BASE_URL')
        if url:
            if url.endswith('/'):
                url = url[:-1]
            public_url = f"{url}/{bucket}/{object_name}"
            print(f"[OK] MinIO 上传成功，公网URL: {public_url}")
        else:
            presigned = client.get_presigned_url('GET', bucket, object_name)
            print(f"[OK] MinIO 上传成功，预签名URL: {presigned}")
        return True
    except Exception as e:
        print(f"[ERROR] MinIO 连接或上传失败: {e}")
        return False


def main():
    ok_env = check_env_vars()
    ok_pg = check_database()
    ok_minio = check_minio()
    if ok_env and ok_pg and ok_minio:
        print('[SUCCESS] 环境验证全部通过')
        sys.exit(0)
    else:
        print('[WARN] 环境验证未完全通过，请根据错误提示修复配置')
        sys.exit(1)


if __name__ == '__main__':
    # 自动加载 .env
    try:
        from dotenv import load_dotenv
        load_dotenv()
    except Exception:
        pass
    main()