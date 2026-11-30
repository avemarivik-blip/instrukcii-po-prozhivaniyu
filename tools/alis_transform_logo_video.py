from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urlparse,parse_qs
import re
root=Path(__file__).resolve().parents[1]
count={'banner':0,'video':0,'drive':0,'youtube':0,'skipped':0}
def embed(href):
 u=urlparse(href)
 host=u.hostname or ''
 bits=u.path.strip('/').split('/')
 q=parse_qs(u.query)
 if host in ('youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtu.be'):
  if host.endswith('youtu.be'):
   ident=bits[0]
   kind='youtube'
  elif bits[0]=='playlist' and q.get('list'):
   ident=q['list'][0]
   if re.fullmatch('[A-Za-z0-9_-]{10,65}',ident): return 'https://www.youtube-nocookie.com/embed/videoseries?list='+ident,'playlist'
   return None
  else:
   ident=(q.get('v') or [''])[0] if bits[0]=='watch' else bits[1] if len(bits)>1 and bits[0] in ('shorts','embed','live') else ''
   kind='short' if bits[0]=='shorts' else 'youtube'
  if re.fullmatch('[A-Za-z0-9_-]{11}',ident): return 'https://www.youtube-nocookie.com/embed/'+ident,kind
 elif host=='drive.google.com':
  m=re.match('^/file/d/([A-Za-z0-9_-]{15,100})(?:/|$)',u.path)
  if m:return 'https://drive.google.com/file/d/'+m.group(1)+'/preview','drive'
 return None
pages=list((root/'guides').rglob('index.html'))
assert len(pages)>500
for file in pages:
 raw=file.read_text(encoding='utf-8')
 soup=BeautifulSoup(raw,'html.parser')
 cover=soup.select_one('img.cover')
 logo=soup.select_one('.site-top .alis-logo')
 if cover and logo:
  if cover.get('src')!=logo.get('src'):
   cover['src']=logo['src']; cover['alt']='Логотип Апартаменты Алис';count['banner']+=1
  cover['class']=list(dict.fromkeys(cover.get('class',[])+['alis-identity-banner']))
 for link in list(soup.select('.page-body .source > a[href]')):
  container=link.parent
  if container.name!='div' or len(container.select('a[href]'))!=1:continue
  val=embed(link['href'])
  if not val:count['skipped']+=1;continue
  url,kind=val
  block=soup.new_tag('div',attrs={'class':'alis-video alis-video-'+kind})
  label=soup.new_tag('div',attrs={'class':'alis-video-label'});label.string='Видеоинструкция' if kind!='playlist' else 'Видеоинструкции'
  frame=soup.new_tag('div',attrs={'class':'alis-video-frame'})
  iframe=soup.new_tag('iframe',attrs={'src':url,'title':'Видеоинструкция — Апартаменты Алис','loading':'lazy','allow':'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share','referrerpolicy':'strict-origin-when-cross-origin','allowfullscreen':''})
  frame.append(iframe);block.append(label);block.append(frame)
  fallback=soup.new_tag('a',attrs={'class':'alis-video-original','href':link['href'],'target':'_blank','rel':'noopener noreferrer'})
  fallback.string='Открыть видео отдельно';block.append(fallback)
  container.replace_with(block)
  count['video']+=1;count['drive' if kind=='drive' else 'youtube']+=1
 if str(soup)!=raw:file.write_text(str(soup),encoding='utf-8')
print('Applied',count)
assert count['banner']==87, 'Unexpected number of apartment cover replacements'
assert count['video']>=300, 'Unexpected number of video previews'
