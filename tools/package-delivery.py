"""Package final standalone offline HTML + clean source archive for delivery."""
import hashlib
import shutil
import zipfile
from pathlib import Path

ROOT = Path(r'X:\Dental3D\revisions\dental-scope-smooth-endo')
DEST = Path(r'C:\Users\段小段\OneDrive - MSFT\文档\常规问题\DentalScope-ToothFairy3-32牙柔光版')
HTML_NAME = 'Dental-Scope-32牙柔光开髓一体版.html'
ZIP_NAME = 'Dental-Scope-32牙柔光开髓一体版源码.zip'

src_html = ROOT / 'dist-offline' / HTML_NAME
dst_html = DEST / HTML_NAME
shutil.copy2(src_html, dst_html)
html_sha = hashlib.sha256(dst_html.read_bytes()).hexdigest()
print(f'Copied HTML: {dst_html} ({dst_html.stat().st_size / 1024 / 1024:.2f} MB) sha256={html_sha[:16]}...')

dst_zip = DEST / ZIP_NAME
skip_dirs = {'node_modules', 'dist', 'dist-offline', 'test-results', 'smooth-32', 'porcelain-16', 'verify-screenshots', 'arch-beauty', '.git'}
with zipfile.ZipFile(dst_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for path in sorted(ROOT.rglob('*')):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT)
        if any(part in skip_dirs for part in rel.parts):
            continue
        zf.write(path, arcname=f'dental-scope-smooth-endo/{rel.as_posix()}')
zip_sha = hashlib.sha256(dst_zip.read_bytes()).hexdigest()
print(f'Packed ZIP:  {dst_zip} ({dst_zip.stat().st_size / 1024 / 1024:.2f} MB) sha256={zip_sha[:16]}...')

sha_file = DEST / 'SHA256SUMS-柔光开髓一体版.txt'
sha_file.write_text(f'{html_sha}  {HTML_NAME}\n{zip_sha}  {ZIP_NAME}\n', encoding='utf-8')
print(f'Wrote {sha_file}')
