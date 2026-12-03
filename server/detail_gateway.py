"""Optional credential-preserving TMDB detail gateway.

Mount WSGI application at /api/catalog/detail with same-origin HTTPS.
Requires server-managed TMDB_READ_ACCESS_TOKEN. Does not handle user data.
This is a narrow adapter, not a production-grade authentication/rate-limit layer.
"""
import json, os, re
from urllib.parse import parse_qs
from urllib.request import urlopen,Request
from urllib.error import HTTPError,URLError

ROUTE='/api/catalog/detail'
def error(start,code,msg):
    body=json.dumps({'error':msg}).encode()
    start(code,[('Content-Type','application/json'),('Cache-Control','no-store'),('Content-Length',str(len(body)))])
    return [body]

def sanitize(data):
    def img(path,size):
        path=str(path or '')
        return 'https://image.tmdb.org/t/p/'+size+path if re.fullmatch(r'/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)',path) else ''
    crew=data.get('credits',{}).get('crew',[]) if isinstance(data.get('credits'),dict) else []
    people=data.get('credits',{}).get('cast',[]) if isinstance(data.get('credits'),dict) else []
    director=next((str(c.get('name',''))[:100] for c in crew if isinstance(c,dict) and c.get('job')=='Director'),'')
    creator=', '.join(str(c.get('name',''))[:100] for c in data.get('created_by',[])[:3] if isinstance(c,dict))
    videos=data.get('videos',{}).get('results',[]) if isinstance(data.get('videos'),dict) else []
    trailer=next((f'https://www.youtube.com/watch?v={v["key"]}' for v in videos if isinstance(v,dict) and v.get('site')=='YouTube' and v.get('type')=='Trailer' and re.fullmatch(r'[A-Za-z0-9_-]{11}',str(v.get('key','')))), '')
    images=data.get('images',{}) if isinstance(data.get('images'),dict) else {}
    gallery=[img(x.get('file_path'),'w780') for x in ((images.get('backdrops') or [])[:12]+(images.get('posters') or [])[:8]) if isinstance(x,dict)]
    companies=[str(x.get('name',''))[:100] for x in data.get('production_companies',[])[:12] if isinstance(x,dict)]
    countries=[str(x.get('name',''))[:100] for x in data.get('production_countries',[])[:12] if isinstance(x,dict)]
    writers=[str(x.get('name',''))[:100] for x in crew if isinstance(x,dict) and x.get('job') in ('Writer','Screenplay','Story')][:8]
    def cash(key):
        value=data.get(key)
        return value if isinstance(value,int) and not isinstance(value,bool) and 0<=value<=1_000_000_000_000 else None
    return {'id':data.get('id'),'title':str(data.get('title') or data.get('name') or '')[:200],
       'overview':str(data.get('overview') or '')[:4000], 'director':director,'creator':creator,
       'original_language':str(data.get('original_language') or '')[:30],
       'runtime':data.get('runtime') if isinstance(data.get('runtime'),int) and 1<=data['runtime']<=100000 else None,
       'cast':[str(c.get('name',''))[:100] for c in people[:16] if isinstance(c,dict) and c.get('name')],
       'writers':', '.join(writers)[:350], 'production_companies':', '.join(companies)[:600],
       'production_countries':', '.join(countries)[:250], 'budget':cash('budget'),'revenue':cash('revenue'),
       'trailer':trailer, 'gallery':[v for v in gallery if v][:20],
       'poster':img(data.get('poster_path'),'w500'), 'backdrop':img(data.get('backdrop_path'),'w1280')}

def application(environ,start_response):
    if environ.get('REQUEST_METHOD')!='GET':return error(start_response,'405 Method Not Allowed','GET only')
    if environ.get('PATH_INFO')!=ROUTE:return error(start_response,'404 Not Found','Unknown route')
    try:
        args=parse_qs(environ.get('QUERY_STRING',''),keep_blank_values=True)
        if set(args)!={'provider','type','id'} or any(len(v)!=1 for v in args.values()):raise ValueError()
        if args['provider'][0]!='tmdb' or args['type'][0] not in {'Movie','TV'} or not re.fullmatch(r'[1-9][0-9]{0,11}',args['id'][0]):raise ValueError()
    except ValueError:return error(start_response,'400 Bad Request','Invalid provider, type, or ID')
    token=os.environ.get('TMDB_READ_ACCESS_TOKEN','').strip()
    if not token:return error(start_response,'503 Service Unavailable','Metadata gateway not configured')
    media='movie' if args['type'][0]=='Movie' else 'tv'
    url=f'https://api.themoviedb.org/3/{media}/{args["id"][0]}?append_to_response=credits,videos,images'
    try:
        with urlopen(Request(url,headers={'Authorization':'Bearer '+token,'Accept':'application/json'}),timeout=8) as response:payload=response.read(1800001)
        if len(payload)>1800000:raise ValueError('Response too large')
        doc=json.loads(payload)
        if doc.get('id')!=int(args['id'][0]):raise ValueError('Mismatched record')
        output=json.dumps(sanitize(doc)).encode()
    except (HTTPError,URLError,TimeoutError,ValueError,TypeError,json.JSONDecodeError):return error(start_response,'502 Bad Gateway','Public title details unavailable')
    start_response('200 OK',[('Content-Type','application/json'),('Cache-Control','no-store'),('Content-Length',str(len(output)))])
    return [output]
