import os
import argparse
import logging
from typing import Optional
from backend.core.main import AIFTVSystem

def setup_logging():
    """
    设置日志配置
    """
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s - %(levelname)s - %(message)s',
        handlers=[
            logging.StreamHandler()
        ]
    )

def validate_file_path(file_path: str) -> bool:
    """
    验证文件路径是否有效
    
    Args:
        file_path: 文件路径
        
    Returns:
        是否有效
    """
    if not os.path.exists(file_path):
        print(f"错误: 文件不存在 - {file_path}")
        return False
    
    # 检查文件扩展名
    file_extension = os.path.splitext(file_path)[1].lower()
    supported_formats = [".pdf", ".txt", ".docx"]
    
    if file_extension not in supported_formats:
        print(f"错误: 不支持的文件格式 - {file_extension}")
        print(f"支持的格式: {', '.join(supported_formats)}")
        return False
    
    return True

def validate_output_folder(folder_path: str) -> bool:
    """
    验证输出文件夹是否有效
    
    Args:
        folder_path: 文件夹路径
        
    Returns:
        是否有效
    """
    # 如果文件夹不存在，尝试创建
    if not os.path.exists(folder_path):
        try:
            os.makedirs(folder_path)
            print(f"已创建输出文件夹: {folder_path}")
            return True
        except Exception as e:
            print(f"错误: 无法创建输出文件夹 - {str(e)}")
            return False
    
    # 检查是否是文件夹
    if not os.path.isdir(folder_path):
        print(f"错误: 输出路径不是一个文件夹 - {folder_path}")
        return False
    
    return True

def display_progress(result: dict):
    """
    显示处理进度和结果
    
    Args:
        result: 处理结果
    """
    print("\n" + "="*60)
    print("AI-FTV 文档到播客转换完成")
    print("="*60)
    
    print(f"\n状态: {'成功' if result['status'] == 'success' else '失败'}")
    print(f"输入文件: {result['input_file']}")
    
    if result['document_text']:
        print(f"\n文档内容摘要:")
        print(f"{result['document_text'][:200]}..." if len(result['document_text']) > 200 else result['document_text'])
    
    if result['analysis_result']:
        print(f"\n文档分析结果:")
        print(f"摘要: {result['analysis_result'].get('summary', '')}")
        print(f"关键要点: {', '.join(result['analysis_result'].get('key_points', []))}")
    
    if result['podcast_script']:
        print(f"\n播客脚本:")
        print(f"生成了 {len(result['podcast_script'])} 个对话回合")
        # 显示前两个对话
        for i, turn in enumerate(result['podcast_script'][:2]):
            print(f"  {turn['speaker']}: {turn['text'][:50]}..." if len(turn['text']) > 50 else f"  {turn['speaker']}: {turn['text']}")
        if len(result['podcast_script']) > 2:
            print(f"  ... 等 {len(result['podcast_script']) - 2} 个对话回合")
    
    if result['audio_file']:
        print(f"\n音频文件:")
        print(f"  {result['audio_file']}")
        print(f"  文件大小: {os.path.getsize(result['audio_file']) / 1024:.2f} KB")
    
    if result['error']:
        print(f"\n错误信息:")
        print(f"  {result['error']}")
    
    print("\n" + "="*60)

def parse_args():
    """
    解析命令行参数
    
    Returns:
        解析后的参数
    """
    parser = argparse.ArgumentParser(
        description='AI-FTV 文档到播客转换系统',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
示例:
  ai-ftv --input_file document.pdf --output_folder ./output
  ai-ftv --input_file report.docx --output_folder ./podcast
  ai-ftv --input_file notes.txt
        """
    )
    
    parser.add_argument(
        '--input_file',
        type=str,
        required=True,
        help='输入文档路径（支持PDF、TXT、DOCX格式）'
    )
    
    parser.add_argument(
        '--output_folder',
        type=str,
        default='./output',
        help='输出文件夹路径（默认: ./output）'
    )
    
    parser.add_argument(
        '--host_voice',
        type=str,
        default=None,
        help='主持人语音ID'
    )
    
    parser.add_argument(
        '--guest_voice',
        type=str,
        default=None,
        help='嘉宾语音ID'
    )
    
    parser.add_argument(
        '--voice_speed',
        type=float,
        default=None,
        help='语音速度（默认: 1.0）'
    )
    
    parser.add_argument(
        '--verbose',
        action='store_true',
        help='显示详细日志信息'
    )
    
    return parser.parse_args()

def main():
    """
    命令行工具主函数
    """
    # 解析命令行参数
    args = parse_args()
    
    # 设置日志级别
    if args.verbose:
        setup_logging()
    
    print("\nAI-FTV 文档到播客转换系统")
    print("正在初始化...")
    
    # 验证输入文件
    if not validate_file_path(args.input_file):
        return 1
    
    # 验证输出文件夹
    if not validate_output_folder(args.output_folder):
        return 1
    
    try:
        # 创建系统实例
        system = AIFTVSystem()
        
        # 设置语音参数
        if args.host_voice:
            system.set_voice_parameters("主持人", voice_id=args.host_voice)
        if args.guest_voice:
            system.set_voice_parameters("嘉宾", voice_id=args.guest_voice)
        if args.voice_speed is not None:
            system.set_voice_parameters("主持人", speed=args.voice_speed)
            system.set_voice_parameters("嘉宾", speed=args.voice_speed)
        
        print(f"\n开始处理: {args.input_file}")
        print(f"输出目录: {args.output_folder}")
        
        # 执行转换
        result = system.process_document_to_podcast(args.input_file, args.output_folder)
        
        # 显示结果
        display_progress(result)
        
        return 0 if result['status'] == 'success' else 1
        
    except KeyboardInterrupt:
        print("\n\n操作被用户中断")
        return 130
    except Exception as e:
        print(f"\n发生错误: {str(e)}")
        return 1

if __name__ == '__main__':
    exit_code = main()
    exit(exit_code)