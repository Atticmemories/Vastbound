"""Package the original Vastbound sources as a static, host-ready website."""
from pathlib import Path
from shutil import copy2,copytree,rmtree
base=Path(__file__).resolve().parent
site=base/'site'
if site.exists():rmtree(site)
site.mkdir()
for filename in ('index.html','favicon.svg','manifest.webmanifest','sw.js'):
 copy2(base/filename,site/filename)
copytree(base/'src',site/'src')
copytree(base/'assets',site/'assets')
(site/'.nojekyll').write_text('')
print('Prepared /site static distribution')
