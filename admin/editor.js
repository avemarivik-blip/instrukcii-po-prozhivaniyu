'use strict';
/* Апартаменты Алис — редактор локальных HTML-страниц и публикация в GitHub Pages.
   В статическом хостинге нет настоящей парольной защиты. Токен GitHub НЕ сохраняется. */
(()=>{
const $=id=>document.getElementById(id);
const DRAFT_STORE='alis-html-editor-v3', CAT_STORE='alis-catalog-editor-v3', REPO_STORE='alis-github-repo-v1';
let currentPath='',originalHtml='',iframeDoc=null,selectedImage=null,selectedAnchor=null,dirty=false,sourceMode=false,imageMode='add',inMemoryDrafts=new Map(),db=null,offlinePromise=null;
let catalog=JSON.parse(JSON.stringify(window.ALIS_CATALOG_OVERRIDES||{renamed:{},added:{},removed:[]}));
try { const local=localStorage.getItem(CAT_STORE); if(local) catalog=JSON.parse(local); } catch(_){}
catalog.renamed ||= {};catalog.added ||= {};catalog.removed ||= [];
if (typeof updateCatalog==='function') updateCatalog(catalog);
if (typeof render==='function' && loggedIn()) render();
const encode=new TextEncoder();
const settings={owner:'',repo:'',branch:'main'};
try{Object.assign(settings,JSON.parse(localStorage.getItem(REPO_STORE)||'{}'))}catch(_){ }

const dbReady=new Promise(resolve=>{
 try{
  const req=indexedDB.open(DRAFT_STORE,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('pages'))req.result.createObjectStore('pages')};
  req.onsuccess=()=>{db=req.result;resolve(db)};
  req.onerror=()=>resolve(null);
 }catch(_){resolve(null)}
});
async function allDrafts(){await dbReady;if(!db){try{return new Map(Object.entries(JSON.parse(localStorage.getItem(DRAFT_STORE)||'{}')))}catch(_){return new Map(inMemoryDrafts)}}
 return new Promise(resolve=>{try{const tx=db.transaction('pages','readonly'),req=tx.objectStore('pages').getAllKeys(),rs=db.transaction('pages','readonly').objectStore('pages').getAll();Promise.all([new Promise(r=>req.onsuccess=()=>r(req.result)),new Promise(r=>rs.onsuccess=()=>r(rs.result))]).then(([keys,vals])=>resolve(new Map(keys.map((k,i)=>[k,vals[i]])))).catch(()=>resolve(new Map(inMemoryDrafts)))}catch(_){resolve(new Map(inMemoryDrafts))}})
}
async function getDraft(path){await dbReady;if(db)return new Promise(resolve=>{try{const q=db.transaction('pages','readonly').objectStore('pages').get(path);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(inMemoryDrafts.get(path)||null)}catch(_){resolve(inMemoryDrafts.get(path)||null)}});try{return JSON.parse(localStorage.getItem(DRAFT_STORE)||'{}')[path]||inMemoryDrafts.get(path)||null}catch(_){return inMemoryDrafts.get(path)||null}}
async function writeDraft(path,html){await dbReady;inMemoryDrafts.set(path,html);
 if(db)return new Promise((resolve,reject)=>{try{const tx=db.transaction('pages','readwrite');tx.objectStore('pages').put(html,path);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)}catch(e){reject(e)}});
 try{const all=JSON.parse(localStorage.getItem(DRAFT_STORE)||'{}');all[path]=html;localStorage.setItem(DRAFT_STORE,JSON.stringify(all))}catch(e){throw new Error('Не удалось сохранить черновик в браузере. Скачайте ZIP с изменениями: '+e.message)}
}
async function dropDraft(path){await dbReady;inMemoryDrafts.delete(path);if(db)return new Promise(resolve=>{try{const tx=db.transaction('pages','readwrite');tx.objectStore('pages').delete(path);tx.oncomplete=resolve;tx.onerror=resolve}catch(_){resolve()}});try{const all=JSON.parse(localStorage.getItem(DRAFT_STORE)||'{}');delete all[path];localStorage.setItem(DRAFT_STORE,JSON.stringify(all))}catch(_){}}
async function unpackOffline(){if(offlinePromise)return offlinePromise;
 offlinePromise=(async()=>{if(!window.DecompressionStream)throw new Error('Ваш браузер не поддерживает чтение локальных инструкций. Откройте сайт в Chrome/Edge либо через локальный веб-сервер.');
 const s=atob(window.ALIS_OFFLINE_GZIP||'');const bytes=Uint8Array.from(s,c=>c.charCodeAt(0));const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(stream).json()})();return offlinePromise}
async function getHtml(path){const draft=await getDraft(path);if(draft && draft!=='__DELETE__')return draft;
 if(window.location.protocol==='https:'||window.location.protocol==='http:'){
  try{const res=await fetch(urlFor(path)+'?v='+Date.now(),{cache:'no-store'});if(res.ok)return await res.text()}catch(_){}}
 const offline=await unpackOffline();if(offline[path])return offline[path];
 throw new Error('Документ не найден в локальном архиве: '+path)
}
function safeUrl(url){if(!url) return null;try{const o=new URL(url,urlFor(currentPath));if(['http:','https:','mailto:'].includes(o.protocol))return url;if((url.startsWith('./')||url.startsWith('../')||!url.includes(':')) && !url.startsWith('//'))return url}catch(_){}return null}
function persistCatalog(){try{localStorage.setItem(CAT_STORE,JSON.stringify(catalog))}catch(e){toast('Не удалось сохранить структуру каталога: '+e.message)}updateCatalog(catalog);render()}
function isCatalogPending(){return JSON.stringify(catalog)!==JSON.stringify(window.ALIS_CATALOG_OVERRIDES||{renamed:{},added:{},removed:[]})}
function setEditorState(v){$('editState').textContent=v;dirty=v==='Есть несохранённые изменения'}
function markDirty(){setEditorState('Есть несохранённые изменения')}
function pageFromString(s){return new DOMParser().parseFromString(s,'text/html')}
function textFromHtml(d){return '<!doctype html>\n'+d.documentElement.outerHTML}
function cleanTitle(t){return t.replace(/\s+/g,' ').trim()}
function editorFrame(){return $('editIframe').contentDocument}
function selectPhoto(img){if(selectedImage)selectedImage.style.outline='';selectedImage=img;if(img){img.style.outline='3px solid #c2a069';selectedAnchor=img.closest('a')}else selectedAnchor=null}
function loadIframe(html,path){return new Promise((resolve,reject)=>{
  const doc=pageFromString(html);const base=doc.createElement('base');base.href=urlFor(path);doc.head.prepend(base);
  const style=doc.createElement('style');style.textContent='[contenteditable="true"]{outline:2px dashed rgba(168,128,66,.20);outline-offset:3px;min-height:1em}[contenteditable="true"]:focus{outline-color:#bc9958}.page-body{min-height:120px}img{cursor:crosshair}';doc.head.append(style);
  const frame=$('editIframe');frame.onload=()=>{try{const d=editorFrame();iframeDoc=d;
    for(const sel of ['.page-body','.site-title','.site-subtitle','.topline','.footer']){const x=d.querySelector(sel);if(x){x.setAttribute('contenteditable','true');x.setAttribute('spellcheck','true');x.addEventListener('input',markDirty)}}
    d.addEventListener('click',e=>{const a=e.target.closest('a');if(a){e.preventDefault();selectedAnchor=a}const img=e.target.closest('img');selectPhoto(img||null)},true);
    d.addEventListener('selectionchange',()=>{const sel=d.getSelection();const an=sel?.anchorNode;const el=an?.nodeType===1?an:an?.parentElement;const a=el?.closest?.('a');if(a)selectedAnchor=a});
    resolve();
  }catch(e){reject(e)}};
  frame.srcdoc=textFromHtml(doc)
})}
function setHtmlView(){const body=iframeDoc?.querySelector('.page-body');if(!body)return;
 if(sourceMode){body.innerHTML=$('htmlText').value;markDirty()}
 sourceMode=!sourceMode;$('htmlText').classList.toggle('hide',!sourceMode);$('editIframe').classList.toggle('hide',sourceMode);
 $('htmlMode').textContent=sourceMode?'◉ Визуально':'</> HTML';if(sourceMode)$('htmlText').value=body.innerHTML;
}
function sectionOrApartment(path){for(const a of DATA){if(a.path===path)return {name:a.name,ap:a,isSection:false};const sec=a.sections.find(x=>x.path===path);if(sec)return {name:sec.name,ap:a,isSection:true}}return {name:'Инструкция',ap:null,isSection:false}}
async function openEditor(path){if(!loggedIn())return toast('Сначала войдите в панель администратора');
 if(dirty&&!confirm('Предыдущие изменения не сохранены. Закрыть без сохранения?'))return;
 currentPath=path;sourceMode=false;dirty=false;selectedImage=null;selectedAnchor=null;
 $('htmlText').classList.add('hide');$('editIframe').classList.remove('hide');$('htmlMode').textContent='</> HTML';
 const meta=sectionOrApartment(path);$('editDocName').textContent=meta.name;$('editPath').textContent=path;
 $('editorModal').classList.remove('hide');$('editInfo').textContent='Текст, названия, фотографии и ссылки редактируются прямо в предпросмотре. Изменения не видны гостям до публикации.';setEditorState('Загрузка…');
 try{originalHtml=await getHtml(path);await loadIframe(originalHtml,path);setEditorState((await getDraft(path))?'Черновик открыт':'Без изменений')}
 catch(e){setEditorState('Ошибка загрузки');$('editInfo').textContent=e.message;console.error(e)}
}
function exportCurrentHtml(){if(!iframeDoc)throw new Error('Страница не загружена');if(sourceMode)iframeDoc.querySelector('.page-body').innerHTML=$('htmlText').value;
 if(selectedImage){selectedImage.style.outline='';selectedImage=null}
 const orig=pageFromString(originalHtml);
 for(const selector of ['.page-body','.site-title','.site-subtitle','.topline','.footer']){
  const from=iframeDoc.querySelector(selector),to=orig.querySelector(selector);
  if(from&&to){to.innerHTML=from.innerHTML;to.removeAttribute('contenteditable');to.removeAttribute('spellcheck')}
 }
 const title=cleanTitle(iframeDoc.querySelector('.site-title')?.textContent||'Инструкция');
 orig.title=title+' — Апартаменты Алис';
 return {html:textFromHtml(orig),title}
}
async function saveCurrent(){if(!currentPath)return;try{const {html,title}=exportCurrentHtml();await writeDraft(currentPath,html);originalHtml=html;
 const meta=sectionOrApartment(currentPath);
 if(meta.name!==title){
  if(meta.isSection && meta.ap){
   const parent=pageFromString(await getHtml(meta.ap.path));const slug=currentPath.split('/').at(-2);
   for(const a of parent.querySelectorAll('.page-body a[href]'))if(a.getAttribute('href')===slug+'/index.html'){
    const textNodes=[...a.childNodes].filter(x=>x.nodeType===3);if(textNodes.length)textNodes.at(-1).textContent=title;else a.append(document.createTextNode(title));
   }
   await writeDraft(meta.ap.path,textFromHtml(parent));
  }
  catalog.renamed[currentPath]=title;persistCatalog();$('editDocName').textContent=title
 }
 setEditorState('Черновик сохранён ✓');toast('Черновик сохранён. Для обновления сайта нажмите «Публикация в GitHub»')}
 catch(e){setEditorState('Ошибка сохранения');alert(e.message)}
}
function exitEditor(){if(dirty&&!confirm('Есть несохранённые изменения. Закрыть без сохранения?'))return;
 $('editorModal').classList.add('hide');$('editIframe').srcdoc='';iframeDoc=null;selectedImage=null;currentPath='';dirty=false;
}
function execCommand(cmd,val=null){if(!iframeDoc)return;iframeDoc.execCommand(cmd,false,val);markDirty();}
function editLink(){if(!iframeDoc)return;
 const old=selectedAnchor?.getAttribute('href')||'';const u=prompt('Введите адрес ссылки (https://... или относительный путь):',old||'https://');if(u===null)return;
 const valid=safeUrl(u.trim());if(!valid)return alert('Недопустимый адрес ссылки. Используйте https:// или локальный относительный путь.');
 if(selectedAnchor){selectedAnchor.setAttribute('href',valid);selectedAnchor.setAttribute('target','_blank');selectedAnchor.setAttribute('rel','noopener noreferrer');selectedAnchor=null;markDirty()}
 else {iframeDoc.defaultView.focus();execCommand('createLink',valid)}
}
function insertTable(){if(!iframeDoc)return;
 const table='<table class="simple-table"><tbody><tr><th>Заголовок 1</th><th>Заголовок 2</th></tr><tr><td>Текст</td><td>Текст</td></tr></tbody></table><p><br></p>';
 iframeDoc.querySelector('.page-body').insertAdjacentHTML('beforeend',table);markDirty()}
async function readImage(file){if(!file||!file.type.startsWith('image/'))throw new Error('Выберите файл изображения');if(file.size>20e6)throw new Error('Изображение больше 20 МБ. Уменьшите его перед загрузкой.');
 const url=URL.createObjectURL(file);try{const image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Не удалось прочитать изображение'));im.src=url});const can=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));can.width=Math.max(1,Math.round(image.naturalWidth*scale));can.height=Math.max(1,Math.round(image.naturalHeight*scale));can.getContext('2d').drawImage(image,0,0,can.width,can.height);return can.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(url)}}
function insertImage(src,filename){const d=iframeDoc;if(!d)return;
 if(imageMode==='replace'){
  if(!selectedImage){alert('Сначала нажмите на фотографию в инструкции, затем на «Заменить фото».');return}
  selectedImage.setAttribute('src',src);selectedImage.removeAttribute('srcset');selectedImage.setAttribute('alt',filename);
  if(selectedImage.parentElement?.tagName==='A')selectedImage.parentElement.setAttribute('href',src);
  selectedImage.style.outline='';selectedImage=null;
 }else{
  const fig=d.createElement('figure');fig.className='image';const im=d.createElement('img');im.src=src;im.alt=filename;im.style.maxWidth='100%';im.setAttribute('loading','lazy');fig.append(im);d.querySelector('.page-body').append(fig)
 }markDirty()
}
async function onImageFile(e){const f=e.target.files?.[0];if(!f)return;try{insertImage(await readImage(f),f.name)}catch(err){alert(err.message)}finally{e.target.value=''}}
function removeImage(){if(!selectedImage)return alert('Нажмите на фотографию в инструкции, которую хотите удалить.');
 const x=selectedImage;selectPhoto(null);if(x.closest('.page-body'))(x.closest('figure.image')||x).remove();else x.remove();markDirty()}
function collectCatalogScript(){return 'window.ALIS_CATALOG_OVERRIDES='+JSON.stringify(catalog)+';\n'}
// ZIP (STORE method), no third-party libraries or online CDN needed.
function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++){c^=bytes[i];for(let k=0;k<8;k++)c=(c>>>1)^(0xedb88320&-(c&1))}return (c^0xffffffff)>>>0}
function writeZip(entries){const chunks=[],central=[];let offset=0;const n=entries.length;let bodySize=0;
 for(const [path,text] of entries){const name=encode.encode(path),dat=encode.encode(text),crc=crc32(dat),local=new Uint8Array(30+name.length),dv=new DataView(local.buffer);
  dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(6,0x0800,true);dv.setUint16(8,0,true);dv.setUint32(14,crc,true);dv.setUint32(18,dat.length,true);dv.setUint32(22,dat.length,true);dv.setUint16(26,name.length,true);local.set(name,30);chunks.push(local,dat);
  const cent=new Uint8Array(46+name.length),cd=new DataView(cent.buffer);cd.setUint32(0,0x02014b50,true);cd.setUint16(4,20,true);cd.setUint16(6,20,true);cd.setUint16(8,0x0800,true);cd.setUint32(16,crc,true);cd.setUint32(20,dat.length,true);cd.setUint32(24,dat.length,true);cd.setUint16(28,name.length,true);cd.setUint32(42,offset,true);cent.set(name,46);central.push(cent);offset+=local.length+dat.length;bodySize+=local.length+dat.length}
 const cdSize=central.reduce((a,x)=>a+x.length,0),end=new Uint8Array(22),dv=new DataView(end.buffer);dv.setUint32(0,0x06054b50,true);dv.setUint16(8,n,true);dv.setUint16(10,n,true);dv.setUint32(12,cdSize,true);dv.setUint32(16,bodySize,true);return new Blob([...chunks,...central,end],{type:'application/zip'})
}
async function downloadPatches(){const drafts=await allDrafts();const entries=[];const deletions=[];
 for(const [path,data] of drafts){if(data==='__DELETE__')deletions.push(path);else entries.push([path,data])}
 if(isCatalogPending())entries.push(['admin/catalog-data.js',collectCatalogScript()]);
 const intro='АПАРТАМЕНТЫ АЛИС · ИЗМЕНЕНИЯ САЙТА\n\nЭто только обновлённые файлы, а не весь сайт.\n1. Сохраните резервную копию полного сайта.\n2. Распакуйте ZIP поверх той же папки, где находятся index.html, guides и admin.\n3. Подтвердите замену существующих файлов.\n4. Файлы из СПИСОК_УДАЛЕНИЙ.txt (если есть) удалите вручную.\n5. После проверки загрузите изменённые файлы в GitHub-репозиторий.\n\nДля автоматической публикации используйте меню «Публикация в GitHub» внутри админки.\n';
 entries.push(['КАК_ПРИМЕНИТЬ_ИЗМЕНЕНИЯ.txt',intro]);if(deletions.length)entries.push(['СПИСОК_УДАЛЕНИЙ.txt',deletions.join('\n')+'\n']);
 if(entries.length===1&&!deletions.length)return alert('Пока нет сохранённых изменений.');
 const blob=writeZip(entries),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Alis_изменённые_файлы_'+new Date().toISOString().slice(0,10)+'.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);toast('ZIP с изменениями скачан')
}
function slugify(s){return (s||'novyy-razdel').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[а-яё]/g,c=>({'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'}[c]||c)).replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,42)||'novyy-razdel'}
async function addSection(aptPath){if(!loggedIn())return;const a=DATA.find(x=>x.path===aptPath);if(!a)return;
 const name=prompt('Название нового раздела для квартиры «'+a.name+'»:','Новый раздел');if(!name||!name.trim())return;
 try{
  const slug=slugify(name)+'-'+Math.random().toString(36).slice(2,7);
  const folder=aptPath.replace(/index\.html$/,'');const path=folder+slug+'/index.html';
  // All section HTML templates share the same relative layout depth and CSS.
  const samplePath=a.sections[0]?.path||DATA.find(x=>x.sections.length)?.sections[0]?.path;
  const template=pageFromString(await getHtml(samplePath));
  template.querySelector('.site-title').textContent=name.trim();
  if(template.querySelector('.site-subtitle'))template.querySelector('.site-subtitle').textContent='Квартира '+a.name;
  template.querySelector('.page-body').innerHTML='<p>Добавьте сюда текст новой инструкции.</p>';
  template.title=name.trim()+' — Апартаменты Алис';
  await writeDraft(path,textFromHtml(template));
  const main=pageFromString(await getHtml(aptPath)),body=main.querySelector('.page-body');
  const fig=main.createElement('figure');fig.className='link-to-page';const link=main.createElement('a');link.href=slug+'/index.html';link.textContent='📄 '+name.trim();fig.append(link);body.append(fig);
  await writeDraft(aptPath,textFromHtml(main));
  (catalog.added[aptPath]||=[]).push({name:name.trim(),path});persistCatalog();toast('Раздел добавлен как черновик');await openEditor(path)
 }catch(e){alert('Не удалось создать раздел: '+e.message)}
}
async function removeSection(path){if(!loggedIn())return;const meta=sectionOrApartment(path);if(!meta.isSection||!meta.ap)return;
 if(!confirm('Удалить раздел «'+meta.name+'» из квартиры «'+meta.ap.name+'»? Ссылка на него перестанет работать после публикации.'))return;
 try{
  const aptPath=meta.ap.path,slug=path.split('/').at(-2),d=pageFromString(await getHtml(aptPath));
  for(const a of d.querySelectorAll('.page-body a[href]')){let h=a.getAttribute('href');if(h===slug+'/index.html'||h===slug+'/'){(a.closest('figure')||a).remove()}}
  await writeDraft(aptPath,textFromHtml(d));
  const added=catalog.added[aptPath]||[];if(added.some(x=>x.path===path)){catalog.added[aptPath]=added.filter(x=>x.path!==path);await dropDraft(path)}
  else{if(!catalog.removed.includes(path))catalog.removed.push(path);await writeDraft(path,'__DELETE__')}
  persistCatalog();toast('Раздел помечен к удалению. Пока гости видят старую версию.')
 }catch(e){alert(e.message)}
}
async function ghRequest(method,path,token,body){const owner=$('ghOwner').value.trim(),repo=$('ghRepo').value.trim();if(!/^[\w.-]+$/.test(owner)||!/^[\w.-]+$/.test(repo))throw new Error('Неверное название пользователя или репозитория GitHub.');
 const url='https://api.github.com/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo)+'/contents/'+path.split('/').map(encodeURIComponent).join('/');
 const res=await fetch(url+(method==='GET'?'?ref='+encodeURIComponent($('ghBranch').value.trim()||'main'):''),{method,headers:{'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2026-03-10',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(res.status===404 && method==='GET')return null;
 const json=await res.json().catch(()=>({}));if(!res.ok)throw new Error('GitHub '+res.status+': '+(json.message||'Ошибка API')+' ('+path+')');return json
}
function b64Utf8(s){const a=encode.encode(s);let out='';const block=16*1024;for(let i=0;i<a.length;i+=block)out+=String.fromCharCode(...a.subarray(i,i+block));return btoa(out)}
async function publishGithub(){const token=$('ghToken').value.trim(),owner=$('ghOwner').value.trim(),repo=$('ghRepo').value.trim(),branch=$('ghBranch').value.trim()||'main';if(!token)return alert('Укажите GitHub Personal access token.');if(!owner||!repo)return alert('Укажите владельца и название репозитория.');
 const repoSetting={owner,repo,branch};try{localStorage.setItem(REPO_STORE,JSON.stringify(repoSetting))}catch(_){ }
 const drafts=await allDrafts();const files=[...drafts.entries()];if(isCatalogPending())files.push(['admin/catalog-data.js',collectCatalogScript()]);
 if(!files.length)return alert('Пока нет сохранённых изменений.');
 if(!confirm('Опубликовать '+files.length+' изменённых файлов в репозитории '+owner+'/'+repo+' ('+branch+')? Они станут доступны гостям после обновления GitHub Pages.'))return;
 $('publishNow').disabled=true;let published=0;
 try{
  files.sort((a,b)=>(a[0]==='admin/catalog-data.js')-(b[0]==='admin/catalog-data.js'));
  for(const [path,html] of files){$('publishStatus').textContent='Загружаю '+(published+1)+' из '+files.length+': '+path;
   const remote=await ghRequest('GET',path,token);
   if(html==='__DELETE__') {if(remote?.sha)await ghRequest('DELETE',path,token,{message:'Алис: удаление раздела '+path,sha:remote.sha,branch});}
   else await ghRequest('PUT',path,token,{message:'Алис: обновление '+path,content:b64Utf8(html),...(remote?.sha?{sha:remote.sha}:{}),branch});
   published++;
  }
  for(const [path] of drafts)await dropDraft(path);
  window.ALIS_CATALOG_OVERRIDES=JSON.parse(JSON.stringify(catalog));
  try{localStorage.removeItem(CAT_STORE)}catch(_){ }
  $('ghToken').value='';$('publishStatus').textContent='Опубликовано файлов: '+published+'. Обновление GitHub Pages может занять некоторое время.';
  toast('Изменения отправлены в GitHub');
 }catch(e){$('publishStatus').textContent='Ошибка после '+published+' файлов: '+e.message;alert('Публикация не завершена. Черновики сохранены.\n'+e.message)}
 finally{$('publishNow').disabled=false}
}
function openGithubSettings(){$('ghOwner').value=settings.owner;$('ghRepo').value=settings.repo;$('ghBranch').value=settings.branch||'main';$('githubModal').classList.remove('hide')}
// Events
$('closeEditor').addEventListener('click',exitEditor);
$('saveDraft').addEventListener('click',saveCurrent);
$('editorModal').addEventListener('click',e=>{if(e.target===$('editorModal'))exitEditor()});
for(const button of document.querySelectorAll('[data-cmd]')){button.addEventListener('mousedown',e=>e.preventDefault());button.addEventListener('click',()=>execCommand(button.dataset.cmd,button.dataset.value||null))}
$('editLink').addEventListener('click',editLink);
$('htmlMode').addEventListener('click',setHtmlView);
$('insertTable').addEventListener('click',insertTable);
$('insertImage').addEventListener('click',()=>{imageMode='add';$('imagePicker').click()});
$('replaceImage').addEventListener('click',()=>{if(!selectedImage)return alert('Сначала нажмите на фото в инструкции.');imageMode='replace';$('imagePicker').click()});
$('deleteImage').addEventListener('click',removeImage);
$('imagePicker').addEventListener('change',onImageFile);
$('openGithub').addEventListener('click',openGithubSettings);
$('closeGithub').addEventListener('click',()=>{$('githubModal').classList.add('hide');$('ghToken').value='' });
$('publishNow').addEventListener('click',publishGithub);
$('downloadEdits').addEventListener('click',downloadPatches);
$('githubModal').addEventListener('click',e=>{if(e.target===$('githubModal')){$('githubModal').classList.add('hide');$('ghToken').value=''}});
window.alisEditor={open:openEditor,addSection,removeSection,save:saveCurrent,download:downloadPatches};
})();
