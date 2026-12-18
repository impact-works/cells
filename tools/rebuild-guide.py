from pathlib import Path
from lxml import html as lh
from html import escape
import re,posixpath,subprocess,csv
root=Path(__file__).resolve().parents[1]
menu=[
('The bet',[('start','Decision brief',''),('canvas','Lean Canvas','strategy/lean-canvas.md'),('direction','Product decisions','strategy/context.md'),('benefits','21 benefits','strategy/benefit-ideas.md'),('vision','Founding vision','strategy/founding-vision.md')]),
('The evidence',[('people','Who to recruit','research/personas-and-evidence.md'),('memo','Discovery memo','research/discovery-memo.md'),('stories','34 stories ↗','research/story-library.html')]),
('The next decision',[('bets','17 hypotheses','discovery/hypotheses.csv'),('tests','Experiment plan','discovery/experiments.md'),('talk','Interview guide','discovery/interview-guide.md'),('review','Working session','discovery/working-session.md'),('log','Learning log','discovery/learning-log.md')]),
('Work locally',[('agents','Brief your agents','AGENTS.md'),('site','Landing page','landing-page/README.md'),('demo','Room prototype','prototype/README.md'),('files','File guide','README.md')])]
loc={p:'#'+key for _,rows in menu for key,title,p in rows if p.endswith('.md') or p.endswith('.csv')}
loc['START-HERE.html']='#start'
def md(p):
 src=subprocess.check_output(['pandoc','--from=gfm','--to=html5','--no-highlight','--wrap=none',str(root/p)]).decode()
 doc=lh.fragment_fromstring(src,create_parent='div')
 for el in doc.xpath('//*[@href]'):
  url=el.get('href')
  if re.match('https?://',url):
   el.set('target','_blank');el.set('rel','noopener noreferrer')
  elif not url.startswith('#'):
   path,_,frag=url.partition('#')
   dest=posixpath.normpath(posixpath.join(posixpath.dirname(p),path))
   el.set('href',loc.get(dest,dest)+('#'+frag if frag else ''))
 for el in doc.xpath('//*[@id]'):
  del el.attrib['id']
 out=lh.tostring(doc,encoding='unicode')
 out=out.replace('<table>','<div class="scroll"><table>').replace('</table>','</table></div>')
 if p=='strategy/lean-canvas.md':
  out=re.sub(r'\b([SVFBCD][1-7])\b',r'<a href="research/story-library.html#\1">\1</a>',out)
  out=re.sub(r'\b(H\d\d)\b',r'<a href="#\1">\1</a>',out)
 if p=='discovery/experiments.md':
  out=re.sub(r'<h2>(E\d) ',r'<h2 id="\1">\1 ',out)
 return out
header='''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cells · Discovery handover</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="landing-page/worker/icon.svg">
<style>
@font-face{font-family:DM;src:url(landing-page/worker/dm-400.woff)}@font-face{font-family:DM;src:url(landing-page/worker/dm-700.woff);font-weight:700}
*{box-sizing:border-box}html{scroll-padding-top:20px}body{font:17px/1.55 DM,Arial,sans-serif;color:#1a203a;margin:0;--blue:#1c43ed;--line:#dce2ef;--grey:#545e78;--ink:#0e142d}
a{color:var(--blue);text-underline-offset:3px}a:hover{text-decoration-thickness:2px}button,a,select,summary{cursor:pointer}button,select,input{font:inherit}
:focus-visible{outline:3px solid #9b61ff;outline-offset:3px}
header{border-bottom:1px solid var(--line)}
.wrap{width:min(94%,1360px);margin:auto}
header .wrap,.tools,.bar,.cta{display:flex;align-items:center;justify-content:space-between;gap:16px}
header .wrap{height:83px}.brand{font-weight:bold;font-size:36px;letter-spacing:-.08em;line-height:1;color:#090d20;text-decoration:none;white-space:nowrap}
.brand img{width:.98em;margin-right:.23em;vertical-align:-.135em}.brand span{font-size:16px;padding-left:15px;margin-left:15px;font-weight:400;color:var(--grey);letter-spacing:-.025em;border-left:1px solid #c8cddd}
.tools{font-size:14px;letter-spacing:-.01em;color:var(--grey);gap:22px}.link{background:var(--ink);color:white;display:inline-block;font-weight:bold;padding:.78em 1.25em;border-radius:2em;font-size:15px;text-decoration:none}.link.blue{background:var(--blue)}.link:hover{background:#3448bb}
main{display:grid;grid-template-columns:205px minmax(0,1fr);gap:clamp(38px,5vw,86px);padding-bottom:90px}
nav{position:sticky;top:0;max-height:100vh;overflow:auto;align-self:start;padding:29px 0}
nav a{display:block;padding:5px 12px;font-size:15px;color:#37415d;text-decoration:none;letter-spacing:-.018em;border-radius:9px}
nav a:hover,nav a[aria-current]{background:#eef2ff;color:var(--blue)}nav a[aria-current]{font-weight:bold}
.kicker,nav b,.over{display:block;letter-spacing:.11em;text-transform:uppercase;font-size:11px;color:#596581;font-weight:bold}
nav b{margin:19px 0 6px 12px}nav b:first-child{margin-top:0}
article{min-width:0;padding:31px 0 32px;max-width:1000px}
.bar,.bar a,button{font-size:14px;color:var(--grey);font-weight:bold}.bar{margin-bottom:27px;flex-wrap:wrap}.bar>div{display:flex;align-items:center;gap:15px}
button{background:#fff;border:1px solid var(--line);padding:.3em .8em;border-radius:8px}button:hover{background:#f2f5fe}
h1,h2,h3{color:var(--ink);letter-spacing:-.045em;line-height:1.1;text-wrap:balance}h1{font-size:clamp(37px,4vw,58px);margin:0 0 .38em}h2{font-size:clamp(25px,2.25vw,32px);margin:1.5em 0 .5em}h3{font-size:22px;margin:1.5em 0 .7em}
p,li{max-width:79ch}p{margin:.8em 0}ul,ol{padding-left:1.25em}li+li{margin-top:.5em}
blockquote,.notice{margin:23px 0;background:#eff3ff;border-left:4px solid #4967fb;padding:10px 24px;border-radius:0 15px 15px 0}
.scroll,pre{max-width:100%;overflow:auto}table{width:100%;border-spacing:0;border-collapse:collapse;font-size:15px;line-height:1.46;margin:12px 0}
th,td{vertical-align:top;text-align:left;padding:14px 13px;border-bottom:1px solid var(--line)}th{background:#f1f4ff}td:first-child{color:var(--ink);font-weight:bold;width:21%}th:first-child{border-top-left-radius:12px}th:last-child{border-top-right-radius:12px}
code{font-size:.9em;overflow-wrap:anywhere}pre{background:#151b32;color:#bcfadf;padding:1.2em;border-radius:14px}
.splash{display:grid;grid-template-columns:1.95fr 1fr;align-items:center;padding-top:14px;gap:8px}
.splash img{max-width:100%;height:auto}.splash h1{font-size:clamp(42px,5vw,71px);letter-spacing:-.064em;line-height:1.015;margin:19px 0 23px;text-wrap:initial}
.splash p{font-size:clamp(18px,1.65vw,22px);letter-spacing:-.023em;line-height:1.43;color:#3c4461;margin-bottom:24px}
.splash span,.splash b{color:var(--blue)}.cta{justify-content:start;flex-wrap:wrap;font-size:16px;font-weight:bold;gap:25px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:42px 0 26px}
.cards a{display:block;text-decoration:none;border-radius:20px;padding:23px;background:#e5f9f1;color:var(--ink);font-size:16px;line-height:1.45}
.cards a:nth-child(2){background:#f0eaff}.cards a:nth-child(3){background:#ffeddd}
.cards a:hover{box-shadow:inset 0 0 0 2px #344aea}.cards strong{display:block;font-size:21px;letter-spacing:-.04em;line-height:1.16;margin-bottom:10px}
.cards .over{margin-bottom:17px;color:#3d4362}.filters{display:flex;gap:10px;margin:25px 0 18px;flex-wrap:wrap}.filters input{flex:1;min-width:0}.filters input,.filters select{font-size:15px;background:white;border:1px solid #adb8d4;color:var(--ink);padding:9px 14px;border-radius:9px}#num{font-size:14px;color:var(--grey)}
details{padding:16px 2px;border-bottom:1px solid var(--line)}
summary{font-size:18px;font-weight:bold;color:var(--ink);letter-spacing:-.022em}summary small{display:block;font-size:14px;font-weight:400;color:var(--grey);margin:5px 0 0 23px}
summary span{color:var(--blue);margin-right:10px}.inner{margin-left:23px;font-size:16px}.inner a{margin-right:6px}
[hidden]{display:none!important}.minor{color:var(--grey);font-size:14px}
@media(max-width:990px){main{grid-template-columns:175px minmax(0,1fr);gap:25px}.splash{grid-template-columns:1fr}.splash img{display:none}.cards{grid-template-columns:1fr}.cards a{padding:18px}.cards .over{margin-bottom:8px}}
@media(max-width:760px){.wrap{width:90%}main{display:block}header .wrap{height:72px}.brand{font-size:29px}.brand span{font-size:13px;margin-left:10px;padding-left:10px}.tools div{display:none}.tools .link{font-size:12px}nav{display:flex;width:100%;gap:5px;padding:12px 0;white-space:nowrap;background:white;border-bottom:1px solid var(--line);z-index:5}nav b{display:none}article{padding-top:20px}table{min-width:590px}.splash h1{font-size:clamp(39px,9vw,58px)}.splash{padding-top:0}.cards{margin-top:28px}.bar{gap:7px}html{scroll-padding-top:72px}body{font-size:16px}.cta{gap:16px}.filters input{flex-basis:100%}}
@media(max-width:390px){.brand span{display:none}.tools{gap:4px}}
@page{size:A4;margin:13mm}
@media print{nav,header,.bar,.filters,.cta,button{display:none!important}body{font-size:11pt;color:#111}main{display:block;padding:0}.wrap{width:100%}article{padding:0}table{min-width:0}td,th{font-size:9pt;padding:6pt}tr{break-inside:avoid}h1{font-size:24pt}h2,h3{break-after:avoid}.scroll{overflow:visible}a{color:inherit}.splash h1{font-size:32pt}#canvas td,#canvas th{font-size:9pt;padding:5pt}#canvas p{font-size:10pt}#canvas table{line-height:1.27}}
</style></head><body><header><div class="wrap"><a class="brand" href="#start"><img alt="" src="landing-page/worker/icon.svg">cells<span>Social data</span></a><div class="tools"><div>Discovery handover &nbsp; / &nbsp; 17 Dec 2026</div><a class="link" href="landing-page/preview.html">View landing page ↗</a></div></div></header>
<main class="wrap"><nav aria-label="Guide">'''
home='''<div class="splash"><div><b class="kicker">The decision in front of us</b>
<h1>Is social data worth <span>switching for?</span></h1>
<p>A supplier corrects a delivery date. The workshop replans. The customer sees a new pickup date only after approval. Would both sides give up their old routine to stay connected?</p>
<div class="cta"><a class="link blue" href="#canvas">Read the canvas</a><a href="#tests">See the next test →</a></div></div>
<img src="landing-page/worker/friends.webp" alt=""></div>
<div class="cards">
<a href="#people"><b class="over">01 &nbsp; / &nbsp; Who to find</b><strong>The first handoff</strong>Find the spreadsheet builder who just got asked to let someone else update it. Talk to both people.</a>
<a href="research/story-library.html"><b class="over">02 &nbsp; / &nbsp; What we know</b><strong>34 public accounts</strong>Across 29 sources, people describe repeated work and fragile sharing. Nine accounts show alternatives that work.</a>
<a href="#E3"><b class="over">03 &nbsp; / &nbsp; What to watch</b><strong>The second correction</strong>Give the recipient a choice between a copy and a link. See if a duplicate step stays gone next cycle.</a></div>
<h2>Start with the case against switching.</h2>
<p>One organiser found <a href="research/story-library.html#S4">protected ranges were enough</a>. A client <a href="research/story-library.html#B4">went back to approved versions</a> after trying a live feed. When a form already solves the problem, what would a continuing connection add?</p>
<p class="minor">This is desk research. Customer interviews, paid adoption and switching outcomes remain open. <a href="#agents">Start an agent session →</a></p>'''
def register():
 out='''<h1>What has to be true?</h1><p>Explore 17 bets by risk. Open one to see why we believe it, what could weaken it and how to test it. The order is a proposed starting point.</p><div class="filters"><input type="search" id="search" placeholder="Find an idea or story ID" aria-label="Find an idea or story ID"><select id="risk" aria-label="Risk"><option value="">All risks</option><option>Value</option><option>Usability</option><option>Feasibility</option><option>Business viability</option></select><select id="when" aria-label="Priority"><option value="">All priorities</option><option>First</option><option>Parallel</option><option>Next</option><option>Later</option></select><button id="clear">Reset</button></div><p id="num" aria-live="polite">17 hypotheses</p>'''
 def stories(s):return ' '.join('<a href="research/story-library.html#'+a+'">'+a+'</a>' for a in s.split()) or 'No direct case in this collection'
 rows=list(csv.reader((root/'discovery/hypotheses.csv').open()))[1:]
 for i,pri,risk,q,bet,status,basis,contra,e,observe,weaken in sorted(rows,key=lambda r:['First','Parallel','Next','Later'].index(r[1])):
  out+=f'''<details id="{i}" data-priority="{pri}" data-risk="{risk}"><summary><span>{i}</span>{escape(q)}<small>{pri} · {risk} · {escape(status)}</small></summary><div class="inner"><p>{escape(bet)}</p><p><b>Related cases</b> &nbsp; {stories(basis)}<br><b>Limits and counterexamples</b> &nbsp; {stories(contra)}</p><p><a href="#{e}">Run {e} →</a>{escape(observe)}</p><p><b>If the bet weakens</b> &nbsp; {escape(weaken)}</p></div></details>'''
 return out
nav=body=''
for group,rows in menu:
 nav+='<b>'+group+'</b>'
 for key,title,p in rows:
  href=p if key=='stories' else '#'+key
  nav+=f'<a href="{href}">{title}</a>'
  if key=='stories':continue
  raw=f'<a href="{p}">{"CSV" if key=="bets" else "Source"}</a>' if p else ''
  bar=f'<div class="bar"><span class="kicker">{group} &nbsp; / &nbsp; {title}</span><div>{raw}<button onclick="window.print()">Print</button></div></div>' if key!='start' else ''
  body+='<section id="'+key+'">'+bar+(home if key=='start' else register() if key=='bets' else md(p))+'</section>'
script='''</article></main>
<script>
const get=id=>document.getElementById(id)
const hs=[...document.querySelectorAll('#bets details')]
function filter(){
 const term=get('search').value.trim().toLowerCase(), r=get('risk').value, p=get('when').value
 let n=0
 for(const h of hs){h.hidden=!!((r&&r!==h.dataset.risk)||(p&&p!==h.dataset.priority)||!h.textContent.toLowerCase().includes(term));if(!h.hidden)n++}
 get('num').textContent=n+' of '+hs.length+' hypotheses'
}
function reset(){for(const id of ['search','risk','when'])get(id).value='';filter()}
get('clear').onclick=reset
for(const id of ['search','risk','when'])get(id).oninput=filter
function route(){
 const dest=get(location.hash.slice(1)),sec=dest?.closest('article>section')||get('start')
 document.querySelectorAll('article>section').forEach(s=>s.hidden=s!==sec)
 for(const a of document.querySelectorAll('nav a')){
  if(a.hash==='#'+sec.id&&a.getAttribute('href').startsWith('#')){a.setAttribute('aria-current','page');if(innerWidth<=760)a.parentElement.scrollLeft=a.offsetLeft-24}
  else a.removeAttribute('aria-current')
 }
 if(dest?.tagName==='DETAILS'){reset();dest.open=true}
 if(dest&&dest!==sec)dest.scrollIntoView({block:'start'})
 else window.scrollTo(0,0)
 document.title='Cells · '+(sec.querySelector('h1')?.textContent||'Discovery handover')
}
addEventListener('hashchange',route);route()
</script></body></html>'''
(root/'START-HERE.html').write_text(header+nav+'</nav><article>'+body+script)
