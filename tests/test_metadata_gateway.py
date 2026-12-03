"""No developer token can escape the optional metadata gateway."""
import os, sys, io, json, unittest
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
import metadata_gateway as gw
class Response:
 def __init__(self,obj):self.obj=obj
 def __enter__(self):return self
 def __exit__(self,*args):return False
 def read(self,n):return json.dumps(self.obj).encode('utf-8')
class Tests(unittest.TestCase):
 def serve(self,q,**environ):
  status=[]
  data=b''.join(gw.application({'REQUEST_METHOD':'GET','PATH_INFO':gw.ROUTE,'QUERY_STRING':q,**environ},lambda code,headers:status.append((code,headers))))
  return status[0],json.loads(data)
 def test_restricts_parameters_and_credentials(self):
  code,_=self.serve('provider=tmdb&type=Movie&query=Jailer&page=1')
  self.assertTrue(code[0].startswith('503'))
  code,_=self.serve('provider=tmdb&type=Game&query=Jailer')
  self.assertTrue(code[0].startswith('400'))
  code,_=self.serve('provider=tmdb&type=Movie&query=Jailer&redirect=https://evil.test')
  self.assertTrue(code[0].startswith('400'))
 def test_tmdb_server_token_never_returned(self):
  requests=[]
  def upstream(request,timeout):
   requests.append(request)
   return Response({'page':1,'total_pages':1,'total_results':1,'next':'https://evil.test/?key=SECRET','results':[{'id':19,'title':'Jailer 2','poster_path':'/abcdef.jpg','overview':'A sequel','api_key':'SECRET'}]})
  with patch.dict(os.environ,{'TMDB_READ_ACCESS_TOKEN':'SECRET'}),patch.object(gw,'urlopen',upstream):
   (status,headers),data=self.serve('provider=tmdb&type=Movie&query=Jailer&page=1')
  self.assertTrue(status.startswith('200'))
  self.assertEqual(data['results'][0]['title'],'Jailer 2')
  self.assertNotIn('SECRET',str(data))
  self.assertNotIn('next',data)
  self.assertEqual(requests[0].get_header('Authorization'),'Bearer SECRET')
 def test_musicbrainz_rate_limit_and_identity(self):
  gw.MB_NEXT=0.0
  def upstream(request,timeout):
   self.assertIn('Vastbound',request.get_header('User-agent'))
   return Response({'release-group-count':1,'release-groups':[{'id':'0e31f96c-9e3e-4d45-a954-6974d6248215','title':'Moonlight','artist-credit':[{'name':'Aurora'}]}]})
  with patch.dict(os.environ,{'VASTBOUND_CONTACT_URL':'https://vastbound.example.org/contact'}),patch.object(gw,'urlopen',upstream):
   status,data=self.serve('provider=musicbrainz&type=Music&query=Moonlight')
   self.assertTrue(status[0].startswith('200'))
   status2,_=self.serve('provider=musicbrainz&type=Music&query=Moonlight')
   self.assertTrue(status2[0].startswith('429'))
   self.assertEqual(data['release-groups'][0]['title'],'Moonlight')
if __name__=='__main__':unittest.main()
