#!/usr/bin/env python3
"""Replace apartment header and footer brand images without changing guest URLs."""
from pathlib import Path
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parents[1]
APARTMENTS=sorted((ROOT/'guides').glob('*/index.html'))
assert len(APARTMENTS)==87, f"Unexpected apartments count: {len(APARTMENTS)}"
totals=dict(cover=0,footer=0,apartments=0)
for page in APARTMENTS:
  original=page.read_text(encoding="utf-8")
  soup=BeautifulSoup(original,'html.parser')
  depth=len(page.relative_to(ROOT).parts)-1
  image='../'*depth+'assets/alis-brand-banner.webp'
  cover=soup.select_one('img.cover.alis-identity-banner')
  if cover is None: raise ValueError(f'No cover image found: {page}')
  if cover.get('src') != image:
    cover['src']=image
    cover['alt']='Апартаменты Алис — С заботой о Вашем комфорте'
    totals['cover']+=1
  old=soup.select('figure.image img[src$="ea89333b9ed4fe7d8b.jpg"]')
  if len(old)!=1: raise ValueError(f'Expected one bottom logo in {page}, found {len(old)}')
  img=old[0]; fig=img.find_parent('figure')
  if fig is None: raise ValueError('Missing footer figure')
  anchor=img.find_parent('a')
  if anchor: anchor['href']=image
  img['src']=image
  img['alt']='Апартаменты Алис — С заботой о Вашем комфорте'
  img.attrs.pop('style',None)
  fig['class']=list(dict.fromkeys(fig.get('class',[])+['alis-footer-banner']))
  totals['footer']+=1
  page.write_text(str(soup),encoding='utf-8')
  totals['apartments']+=1
print(totals)
assert totals['cover']==87 and totals['footer']==87
