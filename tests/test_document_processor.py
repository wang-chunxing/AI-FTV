import os
import unittest
from unittest.mock import patch, mock_open, MagicMock
import tempfile
import shutil

# 导入被测试的模块
from backend.core.document_processor import DocumentProcessor

class TestDocumentProcessor(unittest.TestCase):
    
    def setUp(self):
        # 创建临时目录用于测试
        self.test_dir = tempfile.mkdtemp()
        self.processor = DocumentProcessor()
    
    def tearDown(self):
        # 清理临时目录
        shutil.rmtree(self.test_dir)
    
    def test_process_document_invalid_file(self):
        """
        测试处理不存在的文件
        """
        result = self.processor.process_document("/path/to/nonexistent/file.pdf")
        self.assertIsNone(result)
    
    def test_process_document_unsupported_format(self):
        """
        测试处理不支持的文件格式
        """
        unsupported_file = os.path.join(self.test_dir, "test.xyz")
        with open(unsupported_file, "w") as f:
            f.write("This is a test")
        
        result = self.processor.process_document(unsupported_file)
        self.assertIsNone(result)
    
    @patch('PyPDF2.PdfReader')
    def test_process_pdf(self, mock_pdf_reader):
        """
        测试处理PDF文件
        """
        # 创建模拟的PDF对象
        mock_page1 = MagicMock()
        mock_page1.extract_text.return_value = "PDF Page 1 content"
        
        mock_page2 = MagicMock()
        mock_page2.extract_text.return_value = "PDF Page 2 content"
        
        mock_reader = MagicMock()
        mock_reader.pages = [mock_page1, mock_page2]
        mock_pdf_reader.return_value = mock_reader
        
        # 创建测试PDF文件
        pdf_file = os.path.join(self.test_dir, "test.pdf")
        with open(pdf_file, "wb") as f:
            f.write(b"%PDF-1.4\ntest content")  # 简单的PDF标记
        
        # 调用被测试的方法
        result = self.processor._process_pdf(pdf_file)
        
        # 验证结果
        self.assertEqual(result, "PDF Page 1 content PDF Page 2 content")
        mock_pdf_reader.assert_called_once()
    
    def test_process_txt(self):
        """
        测试处理TXT文件
        """
        # 创建测试TXT文件
        txt_file = os.path.join(self.test_dir, "test.txt")
        test_content = "This is a test text file with some content."
        
        with open(txt_file, "w", encoding="utf-8") as f:
            f.write(test_content)
        
        # 调用被测试的方法
        result = self.processor._process_txt(txt_file)
        
        # 验证结果
        self.assertEqual(result, test_content)
    
    @patch('docx.Document')
    def test_process_docx(self, mock_document):
        """
        测试处理DOCX文件
        """
        # 创建模拟的段落对象
        mock_paragraph1 = MagicMock()
        mock_paragraph1.text = "DOCX Paragraph 1"
        
        mock_paragraph2 = MagicMock()
        mock_paragraph2.text = "DOCX Paragraph 2"
        
        mock_doc = MagicMock()
        mock_doc.paragraphs = [mock_paragraph1, mock_paragraph2]
        mock_document.return_value = mock_doc
        
        # 创建测试DOCX文件
        docx_file = os.path.join(self.test_dir, "test.docx")
        with open(docx_file, "wb") as f:
            f.write(b"PK\x03\x04")  # 简单的DOCX标记
        
        # 调用被测试的方法
        result = self.processor._process_docx(docx_file)
        
        # 验证结果
        self.assertEqual(result, "DOCX Paragraph 1 DOCX Paragraph 2")
        mock_document.assert_called_once()
    
    def test_clean_text(self):
        """
        测试文本清理功能
        """
        test_cases = [
            ("  Hello   World  \n", "Hello World"),
            ("Text\twith\ttabs", "Text with tabs"),
            ("Text\r\nwith\nnewlines", "Text with newlines"),
            ("   Leading and trailing spaces   ", "Leading and trailing spaces")
        ]
        
        for input_text, expected in test_cases:
            result = self.processor._clean_text(input_text)
            self.assertEqual(result, expected)

if __name__ == '__main__':
    unittest.main()