import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest


class PublicationReceiptBoundaryTests(unittest.TestCase):
    def test_local_or_implicit_origins_cannot_create_production_receipts(self):
        with TemporaryDirectory() as directory:
            output=Path(directory)/'receipt.json'
            for web, flags in [('http://127.0.0.1:3469',['--production']),
                               ('https://127.0.0.1',['--production']),
                               ('https://atlas.example',[])]:
                with self.subTest(web=web):
                    result=subprocess.run([sys.executable,'scripts/verify-encyclopedia-publication.py',
                        '--web',web,'--api','http://127.0.0.1:3468','--output',str(output),*flags],
                        capture_output=True,text=True)
                    self.assertEqual(result.returncode,2,result.stderr)
                    self.assertFalse(output.exists())


if __name__ == '__main__':
    unittest.main()
