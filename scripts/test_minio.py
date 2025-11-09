import os
import sys
import time

# 加载 .env 配置
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

def main():
    try:
        from minio import Minio
    except Exception:
        print("[ERROR] 未安装 minio 包，请先安装：pip install minio")
        sys.exit(1)

    endpoint = os.getenv("MINIO_ENDPOINT")
    access_key = os.getenv("MINIO_ACCESS_KEY")
    secret_key = os.getenv("MINIO_SECRET_KEY")
    secure = os.getenv("MINIO_SECURE", "true").lower() == "true"
    bucket = os.getenv("MINIO_BUCKET", "aiftv")
    public_base = os.getenv("MINIO_PUBLIC_BASE_URL")

    if not endpoint or not access_key or not secret_key:
        print("[ERROR] 请在 .env 中配置 MINIO_ENDPOINT / MINIO_ACCESS_KEY / MINIO_SECRET_KEY")
        sys.exit(1)

    print(f"[INFO] 连接 MinIO: endpoint={endpoint}, secure={secure}, bucket={bucket}")
    client = Minio(endpoint, access_key=access_key, secret_key=secret_key, secure=secure)

    # 确保桶存在
    if not client.bucket_exists(bucket):
        client.make_bucket(bucket)
        print(f"[INFO] 已创建桶: {bucket}")
    else:
        print(f"[INFO] 桶已存在: {bucket}")

    # 创建一个测试文件
    test_dir = os.path.join(os.getcwd(), "output")
    os.makedirs(test_dir, exist_ok=True)
    test_file = os.path.join(test_dir, f"minio_test_{int(time.time())}.txt")
    with open(test_file, "w", encoding="utf-8") as f:
        f.write("MinIO 测试文件：连接与上传验证通过。\n")

    object_name = os.path.basename(test_file)
    client.fput_object(bucket, object_name, test_file, content_type="text/plain")
    print(f"[INFO] 测试文件已上传: {bucket}/{object_name}")

    if public_base:
        if public_base.endswith('/'):
            public_base = public_base[:-1]
        url = f"{public_base}/{bucket}/{object_name}"
        print(f"[INFO] 公网URL: {url}")
    else:
        url = client.get_presigned_url("GET", bucket, object_name)
        print(f"[INFO] 预签名URL: {url}")

    print("[SUCCESS] MinIO 连接与上传验证完成！")

if __name__ == "__main__":
    main()