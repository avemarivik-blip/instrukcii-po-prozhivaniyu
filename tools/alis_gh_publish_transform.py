#!/usr/bin/env python3
"""Apply the approved Алис theme to existing Notion-export guest pages.
Keeps each guest URL, images, content and section links unchanged.
"""
from pathlib import Path
from bs4 import BeautifulSoup, NavigableString
import re
ROOT = Path(__file__).resolve().parents[1]
GLYPHS = {
 'car': '<path d="M5 17H3v-6l2-5h14l2 5v6h-2"/><path d="M5 17h14M3 11h18"/><circle cx="7.5" cy="15" r="1"/><circle cx="16.5" cy="15" r="1"/><path d="M5 17v2M19 17v2"/>',
 'key': '<circle cx="7.6" cy="16.3" r="4.2"/><path d="m10.5 13.3 9.2-9.2M15.2 8.6l2.7 2.7M18.3 5.5l2.1 2.1"/>',
 'wifi': '<path d="M2 8.5a15 15 0 0 1 20 0M5.2 12.4a10.3 10.3 0 0 1 13.6 0M8.5 16.2a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r=".8" fill="currentColor" stroke="none"/>',
 'stove': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="9.8" r="2.4"/><circle cx="16" cy="9.8" r="2.4"/><path d="M6.5 17h11"/>',
 'card': '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.8 15h4.2"/>',
 'tv': '<rect x="2.5" y="4.5" width="19" height="14" rx="2.5"/><path d="M8 21h8M12 18.5V21"/>',
 'intercom': '<rect x="6" y="2.5" width="12" height="19" rx="2.3"/><path d="M9 6h6M9 18h6"/><circle cx="12" cy="12" r="2"/>',
 'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>',
 'flame': '<path d="M12 22c4.2 0 7.5-3 7.5-7.5 0-3.3-2-6.1-4-7.9.4 3.1-1 4.9-2.7 5.7C13 8.9 11.4 5.3 8.9 2c.2 4.2-4.4 7.9-4.4 12.5 0 4.5 3.3 7.5 7.5 7.5Z"/><path d="M12.2 21.8c-2.2-.3-3.5-2-3.5-4 0-1.5.8-2.8 1.9-4.1.1 1.8 1.4 2 2.5.8-1 1-2.1.9-3.5 2.2 2 3.1 3.8 2.5 5.5-.6 2.2-1.9 3.4-3.8 3.6Z"/>',
 'curtains': '<path d="M3 4h18M5.5 4v16l6.5-5 6.5 5V4M12 4v11"/>',
 'file': '<path d="M13.5 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-11Z"/><path d="M13.5 2.5v6H20M8 13h8M8 17h8"/>',
 'heart': '<path d="M20.8 8.3c0 4.8-8.8 11-8.8 11s-8.8-6.2-8.8-11a4.9 4.9 0 0 1 8.8-2.9 4.9 4.9 0 0 1 8.8 2.9Z"/>',
 'down': '<path d="M12 3v15M6 12l6 6 6-6M5 21h14"/>',
}
def icon(kind,inline=False):
 c='alis-inline-glyph' if inline else 'alis-section-glyph'
 return f'<svg class="{c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{GLYPHS[kind]}</svg>'
def glyph_kind(label):
 t=label.casefold().replace('ё','е')
 for words,name in [(['парков','паркинг','пропуск авто'],'car'),(['ключ','замок'],'key'),(['wi-fi','wi fi','wifi','вай-фай'],'wifi'),(['плит','вароч'],'stove'),(['депозит','залог'],'card'),(['телевизор','смарт тв','smart tv','tv'],'tv'),(['домофон'],'intercom'),(['свет','освещен'],'sun'),(['камин'],'flame'),(['штор'],'curtains')]:
  if any(w in t for w in words):return name
 return 'file'
pages=sorted((ROOT/'guides').rglob('index.html'))
assert len(pages)>500, f'Unexpected page count: {len(pages)}'
page_count=0; icon_count=0
for page in pages:
 raw=page.read_text(encoding='utf-8')
 soup=BeautifulSoup(raw,'html.parser')
 if not soup.head: raise RuntimeError(f'Missing <head>: {page}')
 if not soup.select_one('link[data-alis-theme]'):
  depth=len(page.relative_to(ROOT).parts)-1
  href='../'*depth+'assets/alis-theme.css'
  link=soup.new_tag('link',attrs={'rel':'stylesheet','data-alis-theme':'','href':href})
  soup.head.append(link)
 for fig in soup.select('figure.link-to-page'):
  a=fig.find('a',recursive=False)
  if not a or a.select_one('.alis-icon-box'):continue
  old=a.select_one(':scope > .icon')
  if old:old.decompose()
  label=re.sub(r'^(?:(?:🔑|🚗|📶|🍳|📺|💳|◈)\s*)+', '',a.get_text(' ',strip=True))
  kind=glyph_kind(label)
  for child in list(a.contents):child.extract()
  box=BeautifulSoup('<span class="alis-icon-box" aria-hidden="true">'+icon(kind)+'</span>','html.parser').span
  name=soup.new_tag('span',attrs={'class':'alis-link-label'});name.string=label
  arrow=soup.new_tag('span',attrs={'class':'alis-link-arrow','aria-hidden':'true'})
  a.extend([box,name,arrow]);icon_count+=1
 body=soup.select_one('.page-body')
 if body:
  for node in list(body.descendants):
   if not isinstance(node,NavigableString) or not any(x in str(node) for x in ('❤️','⤵️')):continue
   parts=[]
   for token in re.split(r'(❤️|⤵️)',str(node)):
    if token in ('❤️','⤵️'):parts.append(BeautifulSoup(icon('heart' if token=='❤️' else 'down',True),'html.parser').svg)
    elif token:parts.append(NavigableString(token))
   for elem in parts:node.insert_before(elem)
   node.extract()
 output=str(soup)
 if output!=raw:page.write_text(output,encoding='utf-8');page_count+=1
print(f'Guest pages: {len(pages)}, transformed: {page_count}, outline links: {icon_count}')
