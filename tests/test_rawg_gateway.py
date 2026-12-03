import json
import os
import sys
from io import BytesIO
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
import rawg_gateway as g


def call(query='',method='GET',path='/api/catalog/games'):
    status=[]
    def begin(s,h):status.append(s)
    with patch.dict(os.environ, {'RAWG_API_KEY':'SUPER_SECRET_123'}, clear=False):
        output=b''.join(g.application({'REQUEST_METHOD':method,'PATH_INFO':path,'QUERY_STRING':query},begin))
    return status[0],json.loads(output),output.decode()


class FakeResponse:
    def __enter__(self):return self
    def __exit__(self,*args):return False
    def read(self,n=-1):
        return json.dumps({'count':2,'next':'https://api.rawg.io/api/games?page=2&key=SUPER_SECRET_123',
          'results':[{'id':42,'name':'Outer Wilds','slug':'outer-wilds','released':'2019-01-01',
          'background_image':'https://media.rawg.io/games/outer-wilds.jpg', 'platforms':[{'platform':{'name':'PC'}}],
          'genres':[{'name':'Adventure'}], 'private_extra':'Do not relay me'}]}).encode()


with patch.object(g,'urlopen',return_value=FakeResponse()) as mock:
    status,parsed,serialized=call('page=2&page_size=30&search=Outer+Wilds&search_precise=true')
    assert status=='200 OK'
    assert parsed['next'] is True and parsed['results'][0]['slug']=='outer-wilds'
    assert 'SUPER_SECRET_123' not in serialized and 'private_extra' not in serialized
    assert 'key=SUPER_SECRET_123' in mock.call_args.args[0].full_url
    assert mock.call_args.args[0].full_url.startswith('https://api.rawg.io/api/games?')
assert call('key=abc')[0]=='400 Bad Request'
assert call('ordering=invalid')[0]=='400 Bad Request'
assert call('page=999999999')[0]=='400 Bad Request'
assert call(method='POST')[0]=='405 Method Not Allowed'
assert call(path='/api/private')[0]=='404 Not Found'
status=[]
def begin(s,h):status.append(s)
with patch.dict(os.environ, {'RAWG_API_KEY':''}):
    assert json.loads(b''.join(g.application({'REQUEST_METHOD':'GET','PATH_INFO':'/api/catalog/games','QUERY_STRING':''},begin)))['error'].startswith('Optional')
assert status[0]=='503 Service Unavailable'
print('PASS: optional RAWG server gateway hides key, sanitizes upstream payload, validates queries and fails safely')
