#!/usr/bin/env python3
"""Update only the contact label on guest pages containing the message phone.
No changes to phone digits, WhatsApp URL or other document content.
"""
from pathlib import Path
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parents[1]
pages=sorted((ROOT/'guides').rglob('index.html'))
assert len(pages)>500, f"Unexpected pages: {len(pages)}"
changed=0
found=0
target=0
for path in pages:
    raw=path.read_text(encoding="utf-8")
    if '79779865694' not in raw:
        continue
    found+=1
    soup=BeautifulSoup(raw,'html.parser')
    touched=0
    for anchor in soup.select('a[href="https://wa.me/79779865694"]'):
        p=anchor.find_parent('p')
        if not p:
            continue
        direct_texts=[n for n in p.contents if getattr(n,'name',None) is None]
        for node in direct_texts:
            v=str(node)
            if 'WhatsApp' in v and 'Telegram' not in v and 'MAX' not in v:
                node.replace_with(v.replace('WhatsApp','WhatsApp, Telegram, MAX',1))
                touched+=1
    if touched:
        updated=str(soup)
        if updated!=raw:
            path.write_text(updated,encoding='utf-8')
            changed+=1
            target+=touched
print(f'Guest pages: {len(pages)}; pages with number: {found}; changed pages: {changed}; contact labels changed: {target}')
assert changed>=60 and target==changed, f'Unexpected number of replacements: {changed}/{target}'
