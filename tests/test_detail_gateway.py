import io,json,os,sys,unittest
from unittest.mock import patch
sys.path.insert(0,os.path.abspath(os.path.join(os.path.dirname(__file__),'..','server')))
import detail_gateway as g
class Response:
 def __init__(self,p):self.payload=json.dumps(p).encode()
 def __enter__(self):return self
 def __exit__(self,*args):pass
 def read(self,n):return self.payload

def req(params):
 out=[];status=[]
 def start(s,h):status.append(s)
 out=g.application({'REQUEST_METHOD':'GET','PATH_INFO':g.ROUTE,'QUERY_STRING':params},start)
 return status[0],json.loads(out[0])
class Tests(unittest.TestCase):
 def test_invalid(self):
  for params in ['provider=tmdb&type=Movie&id=../../etc','provider=tmdb&type=Movie&id=1&id=2','provider=tmdb&type=Game&id=1','provider=tmdb&type=Movie&id=1&token=a']:
   self.assertTrue(req(params)[0].startswith('400'))
 def test_no_token(self):self.assertTrue(req('provider=tmdb&type=Movie&id=1')[0].startswith('503'))
 def test_private_credentials(self):
  doc={'id':17,'title':'Test film','overview':'A story','runtime':120,'poster_path':'/ab123.jpg','backdrop_path':'/bg456.jpg','credits':{'cast':[{'name':'Act One'}],'crew':[{'name':'Director One','job':'Director'}]}}
  urls=[]
  def fetch(request,timeout):
   urls.append((request.full_url,request.headers));return Response(doc)
  with patch.dict(os.environ,{'TMDB_READ_ACCESS_TOKEN':'SECRETVALUE'}),patch.object(g,'urlopen',side_effect=fetch):
   status,payload=req('provider=tmdb&type=Movie&id=17')
  self.assertTrue(status.startswith('200'));self.assertEqual(payload['cast'],['Act One']);self.assertEqual(payload['director'],'Director One')
  self.assertNotIn('SECRETVALUE',json.dumps(payload));self.assertNotIn('SECRETVALUE',urls[0][0]);self.assertIn('Bearer SECRETVALUE',list(urls[0][1].values()))
  self.assertEqual(payload['poster'],'https://image.tmdb.org/t/p/w500/ab123.jpg')
if __name__=='__main__':unittest.main(verbosity=2)
