from setuptools import setup, find_packages

with open("README.md", "r", encoding="utf-8") as f:
    long_description = f.read()

with open("requirements.txt", "r", encoding="utf-8") as f:
    requirements = [line.strip() for line in f if line.strip()]

setup(
    name="ai-ftv",
    version="0.1.0",
    author="Your Name",
    author_email="your.email@example.com",
    description="文档处理与播客生成系统",
    long_description=long_description,
    long_description_content_type="text/markdown",
    url="https://github.com/your-username/AI-FTV",
    packages=find_packages(),
    install_requires=requirements,
    classifiers=[
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
        "License :: OSI Approved :: Apache Software License",
        "Operating System :: OS Independent",
    ],
    python_requires='>=3.10',
    entry_points={
        'console_scripts': [
            'ai-ftv=src.cli:main',
        ],
    },
)