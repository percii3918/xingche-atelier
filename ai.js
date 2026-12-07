// 星澈閣 · AI 助手（OpenRouter，金鑰只存在本機 localStorage，不進入備份檔）
const AI_KEY='xingche-ai',AI_URL='https://openrouter.ai/api/v1'
const AI_MODELS=['anthropic/claude-sonnet-5.5','deepseek/deepseek-v4.1-flash','google/gemini-3.8-flash','anthropic/claude-opus-5.5']
const aiTools={polish:'提示詞潤飾',extract:'聊天紀錄抽取設定',audit:'語意一致性檢查',card:'角色卡補全'}
const aiTips={polish:'檢查語意重複、指令衝突與歧義，並精簡 Token，保留核心意圖與玩家角色控制權。',extract:'貼上一段 SillyTavern 聊天紀錄，整理出新人物、事件、伏筆與世界書條目，勾選後匯入為「待確認」資料。',audit:'讀懂內容後比對設定，找出規則比對抓不到的矛盾：角色失憶、時間倒退、知情範圍外洩、玩家角色被代寫。',card:'依角色卡現有內容與關聯設定，補寫背景、性格、相遇情境、開場白與範例對話，逐欄確認後存成新版本。'}
const aiKinds=['世界書條目','人物關係','勢力','地理','事件','未完成伏筆','時間線','新人物模板']
let aiTool='polish',aiSeed='',aiCtl=null,aiItems=[],aiCardNew=null,aiCardRow=null,aiBlankOnly=false
const aiCfg=()=>{try{return JSON.parse(localStorage.getItem(AI_KEY))||{}}catch{return {}}}
function aiStore(c){try{localStorage.setItem(AI_KEY,JSON.stringify(c));return true}catch{alert('無法儲存設定：瀏覽器不允許本機儲存。');return false}}
function aiOpen(t,text){aiTool=t;aiSeed=text||'';go(8)}
function aiSys(){return '你是「'+d.brand+'」的創作助手，協助 SillyTavern 長篇仙俠／修真 RPG 的提示詞、角色卡與世界書工作。\n規則：\n- 使用繁體中文與台灣慣用語。\n- 世界書觸發關鍵詞一律以半形英文逗號分隔。\n- '+guard+'\n- 嚴格區分原文已確立的內容與你的推測；推測必須標明「推測」，不得捏造原文沒有的事實。\n- 文風古雅而不晦澀、細膩而不拖沓，避免堆砌形容詞與空洞辭藻。'}

function aiUI(){
 let c=aiCfg(),models=c.models?.length?c.models:AI_MODELS,ready=!!c.key
 $('list').innerHTML=
 '<details class="card pad" '+(ready?'':'open')+'><summary><b>連線設定</b>　<span class=muted>'+(ready?'已設定金鑰 · '+esc(c.model||models[0]):'尚未設定金鑰')+'</span></summary>'+
 '<p class=muted>使用 OpenRouter：一把金鑰即可切換 Claude、DeepSeek、Gemini 等模型。到 <a href="https://openrouter.ai/keys" target=_blank rel=noopener>openrouter.ai/keys</a> 建立金鑰，費用依用量由你的帳號扣款。金鑰只存在這台裝置，不會寫入備份檔，也不會傳給 OpenRouter 以外的地方。</p>'+
 field('aiKey',ready?'更換金鑰（留空則沿用）':'OpenRouter API 金鑰','','password')+
 '<div class=two>'+field('aiTemp','溫度（0–2，越高越有變化）',c.temp??0.7,'number')+field('aiMax','單次輸出上限（tokens）',c.max??6000,'number')+'</div>'+
 field('aiModels','模型清單（每行一個 OpenRouter 模型 ID）',models.join('\n'),'area')+
 '<div class="flex wrap">'+btn('儲存設定','aiSave()','primary')+btn('測試連線','aiTest()')+(ready?btn('清除金鑰','aiForget()','plain'):'')+'</div><p id=aiNet class=muted></p></details>'+
 '<div class="flex wrap" style="margin:18px 0">'+Object.entries(aiTools).map(([k,t])=>btn(t,"aiTool='"+k+"';aiSeed='';aiUI()",k===aiTool?'primary':'')).join('')+'</div>'+
 box(title(aiTools[aiTool])+'<p class=muted>'+aiTips[aiTool]+'</p>'+aiForm()+
  '<div class=two>'+field('aiModel','使用模型',c.model||models[0],models)+'<div></div></div>'+
  '<div class="flex wrap">'+btn(ic(15)+'開始','aiRun()','primary')+btn('停止','aiStop()','plain')+'</div>')+
 box(flex(title('AI 輸出'),'<small id=aiStat></small>')+'<textarea id=aiOut style="width:100%;min-height:38vh" placeholder="結果會逐字顯示在這裡，可直接修改。"></textarea><div id=aiAct class="flex wrap"></div>')
 aiSeed=''
}
function aiRowPick(list,label){return field('aiRow',label,'',['（不帶入）',...list.map(x=>x.name)])}
function aiForm(){
 let r=rows()
 if(aiTool==='polish'){let p=r.filter(x=>x.type!==types[3]);setTimeout(()=>{let s=$('aiRow');if(s)s.onchange=()=>{let x=p[s.selectedIndex-1];if(x)$('aiIn').value=x.type===types[1]?narration(x):x.body}},0)
  return '<div class=two>'+field('aiGoal','潤飾目標','',['全面檢查（衝突、歧義、重複）','精簡 Token，保留語意','強化文風與沉浸感','改寫成適合目標模型的寫法'])+field('aiTarget','目標模型',d.models[0],d.models)+'</div>'+aiRowPick(p,'從資料庫帶入')+field('aiIn','要潤飾的提示詞',aiSeed,'area')}
 if(aiTool==='extract')return field('aiIn','聊天紀錄（可直接貼上整段）',aiSeed,'area')+'<p class=muted>匯入作品：'+esc(work||d.works[0])+'（在上方切換作品可改變）</p>'
 if(aiTool==='audit')return picks()+field('aiIn','最新聊天紀錄或摘要（選填，會一併比對）',aiSeed,'area')+'<p class=muted>未勾選時檢查目前作品的全部資料。</p>'
 let cs=r.filter(x=>x.type===types[1]);return (cs.length?field('aiRow','角色卡','',cs.map(x=>x.name)):'<p>目前作品沒有角色卡，請先建立。</p>')+field('aiMode','補全方式','',['只補空白欄位','全部提出改寫建議'])+field('aiIn','額外要求（選填）',aiSeed,'area')
}
function aiSave(){let c=aiCfg(),k=val('aiKey'),m=val('aiModels').split('\n').map(x=>x.trim()).filter(Boolean),t=Number(val('aiTemp')),mx=Math.round(Number(val('aiMax')))
 if(k)c.key=k;if(!c.key)return alert('請填入金鑰');if(!m.length)return alert('至少需要一個模型');if(!(t>=0&&t<=2))return alert('溫度需介於 0 到 2');if(!(mx>=256&&mx<=64000))return alert('輸出上限需介於 256 到 64000')
 Object.assign(c,{models:m,temp:t,max:mx});if(!m.includes(c.model))c.model=m[0];if(aiStore(c)){toast('AI 設定已儲存在這台裝置');aiUI()}}
function aiForget(){if(!confirm('從這台裝置移除金鑰？'))return;let c=aiCfg();delete c.key;aiStore(c);aiUI()}
async function aiTest(){let k=val('aiKey')||aiCfg().key,o=$('aiNet');if(!k)return alert('請先填入金鑰');o.textContent='連線中…'
 try{let r=await fetch(AI_URL+'/key',{headers:{Authorization:'Bearer '+k}});if(!r.ok)throw Error(r.status===401?'金鑰無效':'回應 '+r.status);let j=(await r.json()).data||{};o.textContent='連線成功'+(j.label?' · '+j.label:'')+(j.usage!=null?' · 已用 $'+Number(j.usage).toFixed(4):'')+(j.limit!=null?' · 額度 $'+j.limit:'')}
 catch(e){o.textContent='連線失敗：'+(e.name==='TypeError'?'無法連到 OpenRouter，請檢查網路':e.message)}}

async function aiCall(messages,onTok,signal){
 let c=aiCfg();if(!c.key)throw Error('請先在「連線設定」填入 OpenRouter API 金鑰')
 let r=await fetch(AI_URL+'/chat/completions',{method:'POST',signal,headers:{Authorization:'Bearer '+c.key,'Content-Type':'application/json','HTTP-Referer':location.origin,'X-Title':'Xingche Atelier'},body:JSON.stringify({model:val('aiModel'),messages,stream:true,temperature:c.temp??0.7,max_tokens:c.max??6000,usage:{include:true}})})
 if(!r.ok){let m='';try{m=JSON.parse(await r.text()).error?.message||''}catch{}throw Error(({400:'請求格式或模型 ID 有誤',401:'金鑰無效或已失效',402:'OpenRouter 帳戶餘額不足',403:'此內容被模型供應商拒絕',408:'模型回應逾時',429:'請求過於頻繁，請稍後再試',502:'模型暫時無法使用，可換個模型再試',503:'目前沒有可用的供應商，可換個模型再試'})[r.status]||'連線失敗（'+r.status+'）'+(m?'：'+m:''))}
 let rd=r.body.getReader(),dec=new TextDecoder(),buf='',out='',usage=null
 for(;;){let {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let ls=buf.split('\n');buf=ls.pop()
  for(let l of ls){l=l.trim();if(!l.startsWith('data:'))continue;let p=l.slice(5).trim();if(p==='[DONE]')continue;let j;try{j=JSON.parse(p)}catch{continue}
   if(j.error)throw Error(j.error.message||'模型回傳錯誤');let t=j.choices?.[0]?.delta?.content;if(t){out+=t;onTok(out)}if(j.usage)usage=j.usage}}
 return {out,usage}}
function aiStop(){aiCtl?.abort()}
const fence=t=>'"""\n'+t.replaceAll('"""','”””')+'\n"""'

function aiPrompt(){
 let t=val('aiIn')
 if(aiTool==='polish'){if(!t)throw Error('請貼上或帶入要潤飾的提示詞')
  return '任務：潤飾以下提示詞。目標：'+val('aiGoal')+'。目標模型：'+val('aiTarget')+'。\n保留原始核心意圖、重要設定與玩家角色控制權規則；檢查語意重複、指令衝突、歧義與過度約束；兼顧模型理解與 Token 效率。不要為了縮短而犧牲必要語意。\n請依此格式輸出：\n【修改後】\n（可直接複製使用的完整版本）\n【修改說明】\n（條列重點修改與理由）\n\n原文：\n'+fence(t)}
 if(aiTool==='extract'){if(!t)throw Error('請貼上聊天紀錄')
  return '從以下聊天紀錄抽取值得記錄的設定，只抽取紀錄中出現的內容。\n只輸出一個 JSON 陣列，不要任何其他文字。每個元素格式：\n{"type":"'+aiKinds.join('|')+'","name":"簡短名稱","body":"內容（世界書條目以「關鍵詞：a,b,c」開頭，使用半形逗號）","who":"相關角色，以、分隔","know":"哪些角色知道此事","certain":true 表示紀錄明確寫出、false 表示推測}\n已有資料（避免重複，若是更新請在 name 後加「（更新）」）：'+(rows().map(x=>x.name).join('、')||'無')+'\n\n聊天紀錄：\n'+fence(t)}
 if(aiTool==='audit'){let a=picked();if(!a.length)a=rows();if(!a.length)throw Error('目前作品沒有資料可檢查')
  let ctx=a.map(x=>'### '+x.name+'（'+x.type+'）\n'+report(x)).join('\n\n').slice(0,90000)
  return '請檢查下列設定資料'+(t?'與最新聊天紀錄':'')+'之間的一致性問題。檢查類別：'+d.checks.join('、')+'，以及其他邏輯或因果矛盾、角色知情範圍外洩。\n每個問題依此格式：\n■ 類別｜嚴重度（高／中／低）\n涉及：資料名稱\n問題：具體說明並引用原文\n建議：修正方式\n只是推測的請標明「推測」。沒有問題就直說，不要硬湊。最後一行寫「共 N 項」。\n\n設定資料：\n'+ctx+(t?'\n\n最新聊天紀錄：\n'+fence(t):'')}
 let x=rows().filter(y=>y.type===types[1])[$('aiRow')?.selectedIndex??-1];if(!x)throw Error('請先選擇角色卡');aiCardRow=x.id;aiBlankOnly=val('aiMode')==='只補空白欄位'
 let c;try{c=readCard(x.body).card}catch{throw Error('這張角色卡的 JSON 格式有誤，請先修正')}
 let f={description:c.description||'',personality:c.personality||'',scenario:c.scenario||'',first_mes:c.first_mes||'',mes_example:c.mes_example||''},rel=(x.links||[]).map(get).filter(Boolean).map(y=>'### '+y.name+'（'+y.type+'）\n'+report(y)).join('\n\n').slice(0,40000)
 return '角色「'+x.name+'」的 SillyTavern 角色卡需要補全。方式：'+val('aiMode')+'。'+(t?'\n額外要求：'+t:'')+'\n要求：\n- 依現有內容與關聯設定延伸，不得與之矛盾；新增的設定要合理但不過度擴張。\n- first_mes 與 mes_example 不得替 {{user}} 決定行動、台詞或內心；mes_example 以 <START> 分段，{{user}} 的句子保持簡短中性。\n'+(c.extensions?.xingche?'- description 只寫背景與外貌，不必重複身分、性格等標籤列。\n':'')+'只輸出一個 JSON 物件，鍵為 description, personality, scenario, first_mes, mes_example；'+(val('aiMode')==='只補空白欄位'?'已有內容的欄位原樣保留。':'每欄都給出改寫建議。')+'\n\n目前欄位：\n'+JSON.stringify(f,null,1)+'\n\n角色資料：\n'+report(x)+(rel?'\n\n關聯設定：\n'+rel:'')}

async function aiRun(){
 if(aiCtl)return toast('AI 正在產生中')
 let msg;try{msg=aiPrompt()}catch(e){return alert(e.message)}
 let out=$('aiOut'),st=$('aiStat'),act=$('aiAct'),tool=aiTool;out.value='';act.innerHTML='';st.textContent='產生中…';aiCtl=new AbortController();let t0=Date.now()
 try{let r=await aiCall([{role:'system',content:aiSys()},{role:'user',content:msg}],s=>{out.value=s;out.scrollTop=out.scrollHeight},aiCtl.signal)
  let u=r.usage;st.textContent='完成 · '+((Date.now()-t0)/1000).toFixed(1)+' 秒'+(u?' · 輸入 '+u.prompt_tokens+' / 輸出 '+u.completion_tokens+' tokens'+(u.cost!=null?' · $'+Number(u.cost).toFixed(4):''):'')
  if(!r.out.trim())throw Error('模型沒有回傳內容，可換個模型再試')
  aiAfter(tool,r.out)}
 catch(e){st.textContent=e.name==='AbortError'?'已停止':'';if(e.name!=='AbortError')out.value=(out.value?out.value+'\n\n':'')+'⚠ '+(e.name==='TypeError'?'無法連到 OpenRouter，請檢查網路':e.message)}
 finally{aiCtl=null}}

function aiJSON(t,open,close){let a=t.indexOf(open),b=t.lastIndexOf(close);if(a<0||b<a)throw Error('找不到 JSON');return JSON.parse(t.slice(a,b+1))}
function aiAfter(tool,t){let act=$('aiAct'),c=b=>act.innerHTML=b+btn('複製','copy("aiOut")','plain')
 if(tool==='polish')return c(btn('存成主要提示詞','aiKeep()','primary'))
 if(tool==='audit')return c(btn('存成研究筆記','aiNote()','primary'))
 if(tool==='extract'){try{aiItems=aiJSON(t,'[',']').filter(x=>x&&x.name&&x.body)}catch{return c('<p>無法解析成資料清單，可按「開始」重試，或複製內容手動整理。</p>')}
  if(!aiItems.length)return c('<p>沒有抽取到新設定。</p>')
  act.innerHTML='<div style="width:100%">'+aiItems.map((x,i)=>'<label class="card pad" style="display:block;margin:8px 0"><input type=checkbox class=aiPick value='+i+' checked> <b>'+esc(x.name)+'</b> <small>'+esc(x.type)+(x.certain===false?' · 推測':'')+'</small><br><small>'+esc(String(x.body).slice(0,160))+'</small></label>').join('')+'</div>'+btn('匯入勾選項目（標為待確認）','aiImport()','primary')+btn('複製','copy("aiOut")','plain');return}
 try{let o=aiJSON(t,'{','}'),x=get(aiCardRow),cur=readCard(x.body).card,ks=['description','personality','scenario','first_mes','mes_example'].filter(k=>typeof o[k]==='string'&&o[k].trim()&&o[k].trim()!==(cur[k]||'').trim()&&!(aiBlankOnly&&(cur[k]||'').trim()))
  if(!ks.length)return c('<p>沒有需要更新的欄位。</p>')
  aiCardNew={id:x.id,o};act.innerHTML='<div style="width:100%">'+ks.map(k=>'<div class="card pad" style="margin:8px 0"><label><input type=checkbox class=aiField value='+k+' checked> <b>'+k+'</b></label><pre style="white-space:pre-wrap;color:#a34e40">'+esc(cur[k]||'（空白）')+'</pre><pre style="white-space:pre-wrap;color:teal">'+esc(o[k])+'</pre></div>').join('')+'</div>'+btn('套用勾選欄位（存成新版本）','aiApply()','primary')+btn('複製','copy("aiOut")','plain')}
 catch{c('<p>無法解析角色卡欄位，可按「開始」重試。</p>')}}
function aiKeep(){let t=val('aiOut'),m=t.match(/【修改後】\s*([\s\S]*?)(?:【修改說明】|$)/);edit(null,0,{type:types[0],name:'AI 潤飾 · '+new Date().toLocaleDateString('zh-TW'),body:(m?m[1]:t).trim(),model:val('aiTarget')||'',note:'AI 潤飾（'+val('aiModel')+'）'})}
function aiNote(){edit(null,0,{type:'研究筆記',name:'AI 一致性檢查 · '+new Date().toLocaleDateString('zh-TW'),body:val('aiOut'),state:d.states[1]||states[1],note:'AI 檢查（'+val('aiModel')+'），請回看原文確認'})}
function aiImport(){let pick=[...document.querySelectorAll('.aiPick:checked')].map(e=>aiItems[+e.value]);if(!pick.length)return alert('請至少勾選一項')
 let w=work||d.works[0];save(()=>{pick.forEach(x=>{let t=d.types.includes(x.type)?x.type:'研究筆記';d.rows.unshift({id:uid(),name:String(x.name).slice(0,80),type:t,body:String(x.body),work:w,who:x.who||'',know:x.know||'',platform:'SillyTavern',state:d.states[1]||states[1],note:'AI 抽取（'+val('aiModel')+'）'+(x.certain===false?'，含推測':''),date:now(),hist:[],links:[]})});d.types=uniq([...d.types,...pick.map(x=>x.type).filter(t=>d.types.includes(t))])})
 setTimeout(()=>{if(page===8)toast('已匯入 '+pick.length+' 筆，標為待確認')},50)}
function aiApply(){let ks=[...document.querySelectorAll('.aiField:checked')].map(e=>e.value),x=get(aiCardNew?.id);if(!ks.length||!x)return alert('請至少勾選一個欄位')
 let {card}=readCard(x.body);ks.forEach(k=>card[k]=aiCardNew.o[k]);let p=card.extensions?.xingche;if(p){let map={description:'base',personality:'persona',scenario:'scene',first_mes:'first'};ks.forEach(k=>{if(map[k])p[map[k]]=card[k]})}
 persist({...x,body:JSON.stringify(cardV2(card),null,2),note:(x.note?x.note+'；':'')+'AI 補全 '+ks.join(',')})}
