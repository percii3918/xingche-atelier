// 星澈閣 · 角色卡工坊：PNG 角色卡匯入／匯出、AI 一鍵生成、內嵌世界書、多組開場白
// PNG 角色卡格式：在 PNG 的 tEXt 區塊寫入 keyword "chara"，內容為 base64(UTF-8 JSON)，與 SillyTavern 相同。

// ---------- PNG 讀寫 ----------
const crcTable=(()=>{let t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})()
const crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=crcTable[(c^b[i])&255]^(c>>>8);return ~c>>>0}
const latin1=u=>new TextDecoder('latin1').decode(u),ascii=s=>Uint8Array.from(s,ch=>ch.charCodeAt(0))
function b64enc(str){let u=new TextEncoder().encode(str),s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}
const b64dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.trim()),ch=>ch.charCodeAt(0)))
function pngChunks(buf){let u=new Uint8Array(buf),v=new DataView(buf),out=[],p=8
 if(u.length<8||u[0]!==0x89||u[1]!==0x50||u[2]!==0x4e||u[3]!==0x47)throw Error('不是 PNG 檔')
 while(p+8<=u.length){let len=v.getUint32(p),type=latin1(u.subarray(p+4,p+8));out.push({type,data:u.subarray(p+8,p+8+len)});p+=12+len;if(type==='IEND')break}return out}
function pngReadCard(buf){let txt={};for(let c of pngChunks(buf)){if(c.type!=='tEXt')continue;let i=c.data.indexOf(0);if(i>0)txt[latin1(c.data.subarray(0,i)).toLowerCase()]=latin1(c.data.subarray(i+1))}
 let b=txt.ccv3||txt.chara;if(!b)throw Error('這張 PNG 沒有角色卡資料');return JSON.parse(b64dec(b))}
function pngWriteCard(buf,json){let cs=pngChunks(buf).filter(c=>!(c.type==='tEXt'&&/^(chara|ccv3)\0/i.test(latin1(c.data.subarray(0,6)))))
 let mk=(type,data)=>{let o=new Uint8Array(12+data.length),v=new DataView(o.buffer);v.setUint32(0,data.length);o.set(ascii(type),4);o.set(data,8);v.setUint32(8+data.length,crc32(o.subarray(4,8+data.length)));return o}
 let key=ascii('chara\0'),val=ascii(b64enc(JSON.stringify(json))),t=new Uint8Array(key.length+val.length);t.set(key);t.set(val,key.length)
 let parts=[Uint8Array.from([137,80,78,71,13,10,26,10])];for(let c of cs){if(c.type==='IEND')parts.push(mk('tEXt',t));parts.push(mk(c.type,c.data))}
 return new Blob(parts,{type:'image/png'})}

// ---------- 圖片 ----------
function loadImg(src){return new Promise((ok,no)=>{let i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(Error('無法讀取圖片'));i.src=src})}
async function shrinkImage(blob,max=768){let url=URL.createObjectURL(blob);try{let i=await loadImg(url),k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.9)}finally{URL.revokeObjectURL(url)}}
function placeholderArt(name){let c=document.createElement('canvas');c.width=512;c.height=768;let g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,768);gr.addColorStop(0,'#dbe9e6');gr.addColorStop(1,'#102f30');g.fillStyle=gr;g.fillRect(0,0,512,768)
 g.fillStyle='#dc967b';g.beginPath();g.arc(370,170,46,0,7);g.fill();let n=7;const r=()=>((n=n*16807%2147483647)/2147483647)
 ;['#98bab6','#7ba6a1','#467774','#214e50'].forEach((col,j)=>{g.fillStyle=col;g.beginPath();g.moveTo(0,768);for(let x=0;x<=512;x+=8)g.lineTo(x,330+j*90-60*Math.sin(x/70+j*1.7)-25*Math.cos(x/31+j)+r()*8);g.lineTo(512,768);g.fill()})
 g.fillStyle='#ead3a4';g.font='600 52px "Noto Serif TC","Songti TC",serif';g.textAlign='center';[...(name||'無名').slice(0,6)].forEach((ch,i)=>g.fillText(ch,88,120+i*62));return c}
async function cardImageCanvas(x){if(!x.avatar)return placeholderArt(x.name);let i=await loadImg(x.avatar),c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);return c}
function downloadBlob(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000)}
const safeName=s=>String(s||'角色卡').replace(/[\\/:*?"<>|]/g,'_').slice(0,60)

// ---------- 世界書內嵌 ----------
function entryKeys(x){let t=x.profile?.trigger||(String(x.body).match(/關鍵詞[：:]\s*(.+)/)||[])[1]||'';let k=t.split(/[,，、]/).map(s=>s.trim()).filter(Boolean);return k.length?k:[x.name]}
function entryContent(x){return String(x.body).replace(/^關鍵詞[：:].*\n?/,'').trim()}
function bookEntry(e,i){return {keys:e.keys,secondary_keys:[],content:e.content,comment:e.comment||'',name:e.comment||'',enabled:true,insertion_order:100,case_sensitive:false,priority:10,id:i,selective:false,constant:false,position:'before_char',extensions:{}}}
function linkedWorld(links){return (links||[]).map(get).filter(y=>y&&y.type===types[2])}
// 組出要匯出的卡：卡內原有世界書＋（可選）關聯的世界書條目；同名條目以關聯條目為準
function cardForExport(body,links,embed=true){let {card}=readCard(body),own=(card.character_book?.entries||[]).map(e=>({keys:e.keys||[],content:e.content||'',comment:e.comment||e.name||''})),add=embed?linkedWorld(links).map(y=>({keys:entryKeys(y),content:entryContent(y),comment:y.name})):[]
 let names=new Set(add.map(e=>e.comment)),all=[...own.filter(e=>!names.has(e.comment)),...add]
 if(all.length)card.character_book={...(card.character_book||{}),name:card.character_book?.name||card.name+' 的世界書',entries:all.map(bookEntry)};else delete card.character_book
 return cardV2(card)}
function cardStats(x){let c={};try{c=readCard(x.body).card}catch{}return {greet:(c.first_mes?1:0)+(c.alternate_greetings||[]).filter(Boolean).length,book:(c.character_book?.entries||[]).length,linked:linkedWorld(x.links).length,tags:c.tags||[]}}

// ---------- 匯出 ----------
async function exportCardPNG(id,fromForm){let x=fromForm?{...draft,name:val('f0'),body:val('f9'),links:[...pop.querySelectorAll('.link:checked')].map(a=>a.value)}:get(id);if(!x?.name)return alert('請先填寫名稱')
 try{if(fromForm&&$('b_preview'))syncProfile();if(fromForm)x.body=val('f9');let json=cardForExport(x.body,x.links,true),cv=await cardImageCanvas(x),png=await new Promise(ok=>cv.toBlob(ok,'image/png'))
  downloadBlob(pngWriteCard(await png.arrayBuffer(),json),safeName(x.name)+'.png');toast('已匯出 PNG 角色卡')}catch(e){alert('匯出失敗：'+(e.message||'角色卡 JSON 格式有誤'))}}
function exportCardJSON(id){let x=get(id);try{download(JSON.stringify(cardForExport(x.body,x.links,true),null,2),safeName(x.name)+'.json')}catch{alert('角色卡 JSON 格式有誤')}}

// ---------- 匯入 ----------
async function importCards(el){let files=[...el.files],ok=[],bad=[];el.value=''
 for(let f of files){try{let json,avatar=''
   if(/\.png$/i.test(f.name)||f.type==='image/png'){json=pngReadCard(await f.arrayBuffer());avatar=await shrinkImage(f)}else json=JSON.parse(await f.text())
   let c=json?.data??json;if(!c||typeof c!=='object'||!c.name&&!c.description)throw 0
   ok.push({name:String(c.name||f.name.replace(/\.\w+$/,'')).slice(0,80),body:JSON.stringify(cardV2(c),null,2),avatar})}catch{bad.push(f.name)}}
 if(ok.length)save(()=>{let w=work||d.works[0];ok.forEach(o=>d.rows.unshift({id:uid(),type:types[1],work:w,platform:'SillyTavern',state:d.states[1]||states[1],who:o.name,note:'匯入的角色卡',date:now(),hist:[],links:[],...o}))})
 setTimeout(()=>{if(ok.length)toast('已匯入 '+ok.length+' 張角色卡');if(bad.length)alert('無法讀取：'+bad.join('、')+'\n（PNG 需含角色卡資料；JSON 需為角色卡格式）')},60)}

// ---------- 頭像 ----------
async function setAvatar(el){let f=el.files[0];el.value='';if(!f)return;try{draft.avatar=await shrinkImage(f);avatarPreview()}catch(e){alert(e.message)}}
function avatarPreview(){let el=$('avatarBox');if(!el)return;el.innerHTML=(draft.avatar?'<img alt="頭像" src="'+draft.avatar+'" style="width:96px;height:144px;object-fit:cover;border-radius:10px">':'<div class=muted style="width:96px;height:144px;border:1px dashed #c9d6d2;border-radius:10px;display:grid;place-items:center;font-size:13px">無頭像</div>')+'<div class="flex wrap">'+btn('上傳頭像','avatarFile.click()')+(draft.avatar?btn('移除','draft.avatar="";avatarPreview()','plain'):'')+btn('匯出 PNG 角色卡','exportCardPNG(null,true)','primary')+'</div><input hidden id=avatarFile type=file accept="image/*" onchange="setAvatar(this)">'}

// ---------- 角色卡工坊頁 ----------
let cwTags=[],cwOut=null
function workshop(){let cs=rows().filter(x=>x.type===types[1])
 $('list').innerHTML=box(title('AI 一鍵生成')+'<p class=muted>寫一句角色概念，再點選標籤，AI 會依目前作品的世界觀產出完整角色卡（含多組開場白與內嵌世界書），可再逐項修改。</p>'+
  field('cwConcept','角色概念（例：藥谷孤女，表面溫婉，暗中追查滅門真相）','','area')+traits[0].map(([g,...a],j)=>'<small>'+esc(g)+'</small><div class="flex wrap" style="margin:4px 0 10px">'+a.map(t=>btn(esc(t),"cwFlip('"+t+"')",cwTags.includes(t)?'primary':'')).join('')+'</div>').join('')+
  '<div class=two>'+field('cwGreet','開場白數量','',['1','2','3','4','5'])+field('cwBook','內嵌世界書條數','',['0','1','2','3','4','5'])+'</div>'+
  '<label>使用模型<select id=cwModel>'+aiModelOpts()+'</select></label>'+
  '<div class="flex wrap" style="margin-top:12px">'+btn(ic(15)+'生成角色卡','cwRun()','primary')+btn('停止','aiStop()','plain')+'<small id=cwStat></small></div>'+
  '<textarea id=cwOut readonly style="width:100%;min-height:22vh;margin-top:10px" placeholder="生成內容會逐字顯示在這裡"></textarea><div id=cwAct></div>')+
 box(flex(title('角色卡（'+cs.length+'）'),'<div class="flex wrap">'+btn('匯入 PNG／JSON','cardFiles.click()')+btn(ic(9)+'新建','edit(null,1)','primary')+'</div>')+'<input hidden id=cardFiles type=file multiple accept=".png,.json,image/png,application/json" onchange="importCards(this)">'+
  '<p class=muted>PNG 角色卡可直接拖進 SillyTavern。關聯的世界書條目會在匯出時自動內嵌。</p>'+
  (cs.length?'<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px">'+cs.map(x=>{let s=cardStats(x);return '<div class=card style="overflow:hidden">'+(x.avatar?'<img alt="" src="'+x.avatar+'" style="width:100%;aspect-ratio:2/3;object-fit:cover;display:block">':'<div style="aspect-ratio:2/3;background:linear-gradient(#dbe9e6,#214e50);display:grid;place-items:center"><span style="color:#ead3a4;font:600 24px/1.3 \'Noto Serif TC\',serif;letter-spacing:.12em;text-align:center;padding:0 12px;overflow-wrap:anywhere">'+esc(x.name.slice(0,6))+'</span></div>')+
   '<div class=pad style="padding:10px"><b>'+esc(x.name)+'</b><br><small>開場 '+s.greet+' · 世界書 '+(s.book+s.linked)+'</small><div class="flex wrap" style="gap:6px;margin-top:8px">'+btn('編輯',"edit('"+x.id+"')",'plain')+btn('PNG',"exportCardPNG('"+x.id+"')",'plain')+btn('JSON',"exportCardJSON('"+x.id+"')",'plain')+'</div></div></div>'}).join('')+'</div>':'<p>這個作品還沒有角色卡。</p>'))
 if(cwOut)cwShow()}
function cwFlip(t){cwTags=cwTags.includes(t)?cwTags.filter(x=>x!==t):[...cwTags,t];let c=val('cwConcept'),g=val('cwGreet'),b=val('cwBook'),m=val('cwModel');workshop();$('cwConcept').value=c;$('cwGreet').value=g;$('cwBook').value=b;$('cwModel').value=m}
function cwContext(){let a=rows().filter(x=>[types[2],'勢力','地理','人物關係','事件'].includes(x.type)).map(x=>'- '+x.name+'（'+x.type+'）：'+entryContent(x).replace(/\s+/g,' ').slice(0,220)).join('\n');return a.slice(0,15000)}
async function cwRun(){if(aiCtl)return toast('AI 正在產生中');let concept=val('cwConcept');if(!concept&&!cwTags.length)return alert('請輸入角色概念或點選標籤')
 let ng=+val('cwGreet'),nb=+val('cwBook'),out=$('cwOut'),st=$('cwStat'),ctx=cwContext(),names=rows().filter(x=>x.type===types[1]).map(x=>x.name).join('、')
 let msg='為 SillyTavern 設計一張原創角色卡。\n作品：'+(work||d.works[0])+'\n角色概念：'+(concept||'（未填，依標籤發想）')+(cwTags.length?'\n標籤：'+cwTags.join('、'):'')+(names?'\n已有角色（不要重複）：'+names:'')+(ctx?'\n\n作品既有設定（新角色須與之相容，可建立合理關聯）：\n'+ctx:'')+
 '\n\n要求：\n- 人物的身分、立場、經歷、動機與說話方式要彼此吻合，避免臉譜化。\n- description 寫背景、外貌與秘密；personality 寫性格與說話方式；scenario 寫與 {{user}} 的相遇情境。\n- first_mes 與 alternate_greetings 共 '+ng+' 組開場，情境各不相同；只描寫 {{char}} 與環境，不得替 {{user}} 決定行動、台詞或內心。\n- mes_example 以 <START> 分段，{{user}} 的句子簡短中性。\n- character_book 給 '+nb+' 條此角色專屬的世界書條目（地點、物品、過往、組織等），keys 為觸發關鍵詞陣列。\n- tags 3 到 6 個。\n只輸出一個 JSON 物件，不要其他文字：\n{"name":"","description":"","personality":"","scenario":"","first_mes":"","alternate_greetings":['+(ng>1?'"…"':'')+'],"mes_example":"","tags":[],"creator_notes":"一句話介紹","character_book":[{"keys":["",""],"comment":"條目名稱","content":""}]}'
 out.value='';$('cwAct').innerHTML='';cwOut=null;st.textContent='生成中…';aiCtl=new AbortController();let t0=Date.now()
 try{let r=await aiCall([{role:'system',content:aiSys()},{role:'user',content:msg}],s=>{out.value=s;out.scrollTop=out.scrollHeight},aiCtl.signal,val('cwModel')),u=r.usage
  st.textContent='完成 · '+((Date.now()-t0)/1000).toFixed(1)+' 秒'+(u?.cost!=null?' · $'+Number(u.cost).toFixed(4):'')
  let o=aiJSON(r.out,'{','}');if(!o.name||!o.description)throw Error('格式不完整');cwOut=o;cwShow()}
 catch(e){st.textContent=e.name==='AbortError'?'已停止':'';if(e.name!=='AbortError')$('cwAct').innerHTML='<p>⚠ '+esc(e.name==='TypeError'?'無法連到 OpenRouter，請檢查網路':e.message==='找不到 JSON'||e instanceof SyntaxError?'無法解析成角色卡，可再按一次或換個模型':e.message)+'</p>'}
 finally{aiCtl=null}}
function cwShow(){let o=cwOut,alts=(o.alternate_greetings||[]).filter(Boolean),bk=(o.character_book||[]).filter(e=>e&&e.content)
 $('cwAct').innerHTML='<div class="card pad" style="margin-top:12px">'+title(o.name)+'<p class=muted>'+esc(o.creator_notes||'')+'</p>'+[['背景',o.description],['性格',o.personality],['相遇情境',o.scenario],['開場白 1',o.first_mes],...alts.map((a,i)=>['開場白 '+(i+2),a])].map(([k,v])=>v?'<small>'+k+'</small><pre style="white-space:pre-wrap;margin:4px 0 12px">'+esc(v)+'</pre>':'').join('')+
 (bk.length?'<small>內嵌世界書</small>'+bk.map(e=>'<pre style="white-space:pre-wrap;margin:4px 0">'+esc((e.comment||'')+'｜'+[].concat(e.keys||[]).join(',')+'\n'+e.content)+'</pre>').join(''):'')+
 '<label><input type=checkbox id=cwSplit> 世界書條目同時建立為獨立資料（可在其他角色共用）</label><div class="flex wrap" style="margin-top:10px">'+btn('建立角色卡','cwCreate()','primary')+btn('重新生成','cwRun()','plain')+'</div></div>'}
function cwCreate(){let o=cwOut;if(!o)return;let bk=(o.character_book||[]).filter(e=>e&&e.content).map(e=>({keys:[].concat(e.keys||[]).map(String).filter(Boolean),content:String(e.content),comment:String(e.comment||'')})),split=$('cwSplit').checked,w=work||d.works[0],id=uid(),model=val('cwModel')
 let card={name:String(o.name),description:o.description||'',personality:o.personality||'',scenario:o.scenario||'',first_mes:o.first_mes||'',mes_example:o.mes_example||'',alternate_greetings:(o.alternate_greetings||[]).filter(Boolean).map(String),tags:(o.tags||[]).map(String),creator_notes:o.creator_notes||''}
 if(bk.length&&!split)card.character_book={name:card.name+' 的世界書',entries:bk.map(bookEntry)}
 let wb=split?bk.map(e=>({id:uid(),type:types[2],name:e.comment||e.keys[0]||'條目',body:'關鍵詞：'+(e.keys.length?e.keys.join(','):card.name)+'\n'+e.content,work:w,who:card.name,platform:'SillyTavern',state:d.states[1]||states[1],note:'AI 生成（'+model+'）',date:now(),hist:[],links:[id]})):[]
 save(()=>{d.rows.unshift({id,type:types[1],name:card.name,body:JSON.stringify(cardV2(card),null,2),work:w,who:card.name,platform:'SillyTavern',state:d.states[1]||states[1],note:'AI 生成（'+model+'），請檢視後確立',date:now(),hist:[],links:wb.map(e=>e.id)},...wb)})
 cwOut=null;setTimeout(()=>toast('已建立「'+card.name+'」'+(wb.length?'與 '+wb.length+' 條世界書':'')),60)}

// ---------- 編輯器：AI 追加開場白 ----------
async function aiMoreGreetings(){if(aiCtl)return toast('AI 正在產生中');syncProfile();let c;try{c=readCard(val('f9')).card}catch{return alert('角色卡 JSON 格式有誤')}
 let b=$('b_alts'),st=$('altStat');st.textContent='生成中…';aiCtl=new AbortController()
 try{let r=await aiCall([{role:'system',content:aiSys()},{role:'user',content:'角色卡：\n'+JSON.stringify({name:c.name,description:c.description,personality:c.personality,scenario:c.scenario,first_mes:c.first_mes,alternate_greetings:c.alternate_greetings},null,1)+'\n\n再寫 2 組新的開場白，情境要和既有的不同；只描寫 {{char}} 與環境，不得替 {{user}} 決定行動、台詞或內心。只輸出 JSON 字串陣列。'}],()=>{},aiCtl.signal)
  let a=aiJSON(r.out,'[',']').filter(x=>typeof x==='string'&&x.trim());if(!a.length)throw Error('沒有取得開場白');b.value=[b.value.trim(),...a].filter(Boolean).join('\n===\n');syncProfile();st.textContent='已加入 '+a.length+' 組，記得儲存版本'}
 catch(e){st.textContent=e.name==='AbortError'?'已停止':'⚠ '+(e.name==='TypeError'?'無法連到 OpenRouter':e instanceof SyntaxError||e.message==='找不到 JSON'?'格式解析失敗，請再試一次':e.message)}finally{aiCtl=null}}
