"""Local links in a Markdown article must still open the intended reader or topic."""
import json
from pathlib import Path
import subprocess
import unittest
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[3]


class ArticleLinksTest(unittest.TestCase):
    def test_deep_reader_keeps_topic_query_and_quick_fragment(self):
        manifest = json.loads((ROOT / '工程/config/article_manifest.json').read_text())
        article = next(item for item in manifest if item['id'] == 'show-20')
        subprocess.run(['node', '工程/scripts/build_articles.mjs'], cwd=ROOT,
                       check=True, capture_output=True)
        page = ROOT / article['html']
        deep = page.read_text().split('<article class="deep-content">', 1)[1]
        category = quote('../工程/pages/category.html')
        self.assertIn(f'href="{category}?category=trends"', deep)
        self.assertIn(f'href="{quote(page.name)}#chain-lab"', deep)
