"""Optional same-origin TMDB / MusicBrainz metadata search WSGI gateway.

Mount at /api/catalog/metadata on HTTPS origin. It is deliberately DISABLED
without environment configuration. This adapter does not implement production
accounts, monitoring, licensing or abuse protection; deployers must do that.
Never return upstream URLs, credentials, raw requests, or personal data.
"""
from __future__ import annotations
import json, os, re, threading, time
from urllib.parse import urlencode, parse_qs
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError

ROUTE = "/api/catalog/metadata"
MAX_BYTES = 1_500_000
MB_LOCK = threading.Lock()
MB_NEXT = 0.0


def failure(start_response, status, detail):
    blob = json.dumps({"error": detail}).encode("utf8")
    start_response(status, [("Content-Type", "application/json"), ("Cache-Control", "no-store"),
                            ("Content-Length", str(len(blob)))])
    return [blob]


def parameters(env):
    params = parse_qs(env.get("QUERY_STRING", ""), keep_blank_values=True)
    if any(k not in {"provider", "type", "query", "page"} for k in params):
        raise ValueError("Unknown query parameter")
    if any(len(values) != 1 for values in params.values()):
        raise ValueError("Duplicate query parameter")
    provider = params.get("provider", [""])[0]
    media_type = params.get("type", [""])[0]
    query = params.get("query", [""])[0].strip()
    try: page = int(params.get("page", ["1"])[0])
    except ValueError: raise ValueError("Invalid page") from None
    if provider not in {"tmdb", "musicbrainz"} or media_type not in {"Movie", "TV", "Music"}:
        raise ValueError("Unsupported provider/type")
    if provider == "tmdb" and media_type not in {"Movie", "TV"}:
        raise ValueError("TMDB only handles films and TV")
    if provider == "musicbrainz" and media_type != "Music":
        raise ValueError("MusicBrainz only handles music")
    if not 2 <= len(query) <= 100 or any(ord(c) < 32 for c in query) or not 1 <= page <= 500:
        raise ValueError("Invalid search term or page")
    return provider, media_type, query, page


def sanitize_tmdb(data, page):
    result=[]
    for x in data.get('results', [])[:20]:
        if not isinstance(x,dict):continue
        poster=str(x.get('poster_path') or '')
        if not re.fullmatch(r'/[a-zA-Z0-9_-]+\.(?:jpg|png|webp)',poster):poster=''
        result.append({'id':x.get('id'),'title':str(x.get('title') or x.get('name') or '')[:180],
          'name':str(x.get('name') or '')[:180], 'poster_path':poster,
          'release_date':str(x.get('release_date') or '')[:10], 'first_air_date':str(x.get('first_air_date') or '')[:10],
          'overview':str(x.get('overview') or '')[:300]})
    return {'page':page,'total_pages':max(0,min(int(data.get('total_pages') or 0),500)),
      'total_results':max(0,int(data.get('total_results') or 0)),'results':result}


def sanitize_musicbrainz(data):
    groups=[]
    for entry in data.get('release-groups',[])[:30]:
        if not isinstance(entry,dict):continue
        artists=[]
        for a in entry.get('artist-credit',[])[:4]:
            if isinstance(a,dict):artists.append({'name':str(a.get('name') or '')[:160]})
        groups.append({'id':str(entry.get('id') or '')[:50],'title':str(entry.get('title') or '')[:180],
         'artist-credit':artists,'first-release-date':str(entry.get('first-release-date') or '')[:10],
         'primary-type':str(entry.get('primary-type') or '')[:60]})
    return {'release-groups':groups,'release-group-count':max(0,int(data.get('release-group-count') or 0))}


def application(environ, start_response):
    if environ.get('REQUEST_METHOD')!='GET':return failure(start_response,'405 Method Not Allowed','GET only')
    if environ.get('PATH_INFO') != ROUTE:return failure(start_response,'404 Not Found','Unknown route')
    try: provider,media_type,query,page=parameters(environ)
    except ValueError as exc:return failure(start_response,'400 Bad Request',str(exc))
    headers={'Accept':'application/json'}
    global MB_NEXT
    if provider=='tmdb':
        key=os.environ.get('TMDB_READ_ACCESS_TOKEN','').strip()
        if not key:return failure(start_response,'503 Service Unavailable','TMDB administrator token not configured')
        headers['Authorization']='Bearer '+key
        url='https://api.themoviedb.org/3/search/'+('tv' if media_type=='TV' else 'movie')+'?'+urlencode({'query':query,'page':page,'include_adult':'false'})
    else:
        contact=os.environ.get('VASTBOUND_CONTACT_URL','').strip()
        if not contact.startswith('https://') or len(contact)>160:
            return failure(start_response,'503 Service Unavailable','MusicBrainz requires administrator contact URL')
        # MusicBrainz allows at most one request/second per application/IP.
        with MB_LOCK:
            now=time.monotonic()
            if now<MB_NEXT:return failure(start_response,'429 Too Many Requests','MusicBrainz gateway rate limit')
            MB_NEXT=now+1.15
        headers['User-Agent']=f'Vastbound/0.9 ({contact})'
        url='https://musicbrainz.org/ws/2/release-group/?'+urlencode({'query':query,'limit':30,'offset':(page-1)*30,'fmt':'json'})
    try:
        with urlopen(Request(url,headers=headers),timeout=10) as res:
            blob=res.read(MAX_BYTES+1)
        if len(blob)>MAX_BYTES:raise ValueError('Oversized upstream response')
        upstream=json.loads(blob)
        if not isinstance(upstream,dict):raise ValueError('Malformed upstream response')
        result=sanitize_tmdb(upstream,page) if provider=='tmdb' else sanitize_musicbrainz(upstream)
        payload=json.dumps(result,ensure_ascii=False).encode('utf8')
    except HTTPError as exc:
        return failure(start_response,'429 Too Many Requests' if exc.code==429 else '502 Bad Gateway','Catalog provider unavailable')
    except (URLError,TimeoutError,ValueError,TypeError,OverflowError,json.JSONDecodeError):
        return failure(start_response,'502 Bad Gateway','Catalog provider unavailable')
    start_response('200 OK',[('Content-Type','application/json; charset=utf-8'),
      ('Cache-Control','no-store'),('Content-Length',str(len(payload)))])
    return [payload]
