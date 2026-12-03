"""Optional offline integrity check of a Vastbound overlay directory (standard library only)."""
from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parent
manifest=json.loads((root/'PATCH_MANIFEST.json').read_text(encoding='utf-8'))
missing=[]; changed=[]
for item in manifest['files']:
    path=root/item['path']
    if not path.is_file(): missing.append(item['path'])
    elif hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']: changed.append(item['path'])
if missing or changed:
    print('Missing:', missing, 'Changed:', changed)
    sys.exit(1)
print('PASS:',len(manifest['files']),'update files match the SHA-256 patch manifest')
