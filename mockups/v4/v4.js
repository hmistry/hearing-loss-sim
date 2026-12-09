const layout=document.body.className;
document.body.insertAdjacentHTML("afterbegin",`<main>
<h1>Hearing Loss Simulator</h1><p class="statement">Hear it their way</p><p class="how">Choose a hearing loss, pick a sound, then press <b>Play</b>. Switch between <b>Original</b> and <b>Processed</b> to hear the difference.</p>
<div class="grid"><div class="left">
<section class="card" id="c1"><h2 class="title"><span class="n">1</span>Their hearing<span class="sum"></span></h2>
 <div class="seg" id="kind"><button data-id="age">Age</button><button data-id="noise">Noise</button><button data-id="level">Overall</button><button data-id="custom">Custom</button></div>
 <div id="amount" hidden><input type="range" id="severity" min="0" max="3" value="1" aria-label="Amount of loss"><div class="ticks"><span>Typical</span><span>Mild</span><span>Moderate</span><span>Severe</span></div></div>
 <p class="who"><b id="name"></b><span class="hint" id="desc"></span></p>
 <div class="seg" id="view" style="margin-top:12px"><button data-v="speech" aria-pressed="true">Speech sounds</button><button data-v="every" aria-pressed="false">Everyday sounds</button></div>
 <div class="picture"><div class="count" aria-live="polite"><strong id="count"></strong><span id="countlabel"></span><div class="dots" id="dots"></div></div>
 <svg id="pic" class="ag" role="img" aria-label="Sounds by pitch and loudness"></svg>
 <p class="hint">Left to right: low to high pitch. Top to bottom: quiet to loud. <b>Faded sounds are not heard.</b></p>
 <p class="hint" id="lingnote">Circled: the Ling Six sounds (m, oo, ah, ee, sh, s) that audiologists use for quick hearing checks.</p></div></section>
</div><div class="right">
<section class="card" id="c2"><h2 class="title"><span class="n">2</span>The sound<span class="sum"></span></h2><div class="tiles" id="sounds"></div>
 <div class="drawer" id="recorder" hidden><button class="recbtn" id="rec" aria-label="Start recording"></button><div class="wave" id="recwave"></div><p id="rectime">0:00 / 3:00</p><p class="hint" id="rechint">Tap to record. It stays on your device.</p></div>
 <div class="drawer" id="filebox" hidden><label class="drop"><input type="file" accept="audio/*" id="file" hidden><b id="fname">Choose a file or drop it here</b><br><span class="hint">WAV, MP3 or M4A, up to 5 minutes</span></label></div></section>
<section class="card" id="c3"><h2 class="title"><span class="n">3</span>Hearing aid<span class="sum"></span></h2><div class="seg" id="aid"><button aria-pressed="true">Without</button><button aria-pressed="false">With hearing aid</button></div><p class="hint">A hearing aid helps, but cannot restore normal hearing.</p></section>
<section class="card stage" id="stage"><h2 class="title"><span class="n">▶</span>Listen</h2><p id="now"></p><div class="wave" id="wave"></div>
 <div class="transport"><button id="play" aria-label="Play">▶</button><div class="seg" id="mode" style="margin-top:8px"><button aria-pressed="false">Original</button><button aria-pressed="true">Processed</button></div></div>
 <label class="vol">Volume<input type="range" value="25"></label></section>
</div></div>
<details class="card" id="more"><summary class="title"><span class="n">⚙</span>Advanced</summary><div id="adv"></div></details>
<p class="hint">This is an illustration, not a medical or calibrated measurement.</p></main>`);

const press=(box,b)=>$$("button",box).forEach(x=>x.setAttribute("aria-pressed",x===b));
document.documentElement.dataset.theme="calm";

/* Positions [label, Hz, dB HL, Ling] after the North Dakota School for the Deaf familiar-sounds chart,
   nudged sideways where letters would overlap */
const SPEECH=[["z",300,47],["v",500,36],["ee",185,41,1],["j",260,41],["oo",370,41,1],["b",530,43],["d",520,50],["m",230,53,1],["n",350,53],["ng",230,60],["ah",720,49,1],["o",1000,49],["l",520,58],["r",760,57],
 ["p",2100,36],["h",2100,43],["g",2300,50],["ch",1550,48],["sh",1550,56,1],["k",3000,38],["f",4000,32],["s",5200,38,1],["th",6200,30]];
const EVERY=[["🍃 Leaves",1000,-2],["🐦 Birds",4000,5],["💧 Tap drip",200,12],["⌚ Watch tick",2000,28],["👶 Baby cry",900,60],["🐕 Dog bark",200,68],["🎹 Piano",900,80],["📞 Phone",2600,82],["🚜 Mower",260,98],["🚁 Helicopter",3500,100],["🚛 Truck",180,110],["🎸 Band",1000,114],["✈️ Plane",4000,112]];
const BANANA=[[150,25],[300,31],[700,36],[1500,31],[3000,27],[5000,22],[7500,22],[7500,34],[5000,48],[3000,57],[1500,65],[700,66],[350,62],[200,48],[140,30]];
const lerpF=(arr,hz)=>{if(hz<=F[0])return arr[0];for(let i=1;i<F.length;i++)if(hz<=F[i]){const t=Math.log(hz/F[i-1])/Math.log(F[i]/F[i-1]);return arr[i-1]+(arr[i]-arr[i-1])*t;}return arr[10];};
const gains=()=>{const x=.05*(avg(2)+avg(4)+avg(6));return F.map((_,i)=>avg(i)<=20?0:Math.max(0,Math.min(50,x+.31*avg(i)+K[i])));};
const K=[-17,-17,-8,-3,1,1,-1,-2,-2,-2,-2];
const audible=([,hz,db])=>db+(S.aid?lerpF(gains(),hz):0)>lerpF(F.map((_,i)=>avg(i)),hz);
let view="speech";
function picture(){const el=$("#pic"),W=Math.max(290,Math.round(el.clientWidth)||500),H=320,sp=view==="speech",lo=sp?10:-10,hi=sp?80:120;
 const X=hz=>40+Math.log2(hz/125)/6*(W-56),Y=v=>28+(v-lo)/(hi-lo)*(H-38),list=sp?SPEECH:EVERY;
 el.setAttribute("viewBox",`0 0 ${W} ${H}`);
 let g="";for(let v=sp?20:0;v<=hi;v+=20)g+=`<line class="grid" x1="36" x2="${W-8}" y1="${Y(v)}" y2="${Y(v)}"/><text x="28" y="${Y(v)+5}" text-anchor="end">${v}</text>`;
 for(const f of [125,250,500,1000,2000,4000,8000])g+=`<text x="${X(f)}" y="16" text-anchor="middle">${f<1000?f:f/1000+"k"}</text>`;
 if(sp)g+=`<polygon class="banana" points="${BANANA.map(([f,v])=>X(f)+","+Y(v)).join(" ")}"/>`;
 const th=F.map((f,i)=>X(f)+","+Y(Math.max(lo,Math.min(hi,avg(i)))));
 g+=`<path class="lost" d="M${X(125)} ${Y(lo)}L${th.join("L")}L${X(8000)} ${Y(lo)}Z"/><polyline class="limit" points="${th.join(" ")}"/>`;
 for(const t of list){const [n,hz,db,ling]=t,on=audible(t),x=Math.max(sp?44:92,Math.min(W-(sp?14:46),X(hz)));
  g+=`<g class="snd ${on?"":"gone"}">${ling?`<circle cx="${x}" cy="${Y(db)}" r="12"/>`:""}<text x="${x}" y="${Y(db)+5}" text-anchor="middle">${n}</text></g>`;}
 el.innerHTML=g;
 const n=list.filter(audible).length;$("#count").textContent=`${n} of ${list.length}`;$("#countlabel").textContent=sp?"speech sounds heard":"everyday sounds heard";
 $("#dots").innerHTML=list.map((_,j)=>`<i class="${j<n?"":"off"}"></i>`).join("");$("#lingnote").hidden=!sp;
}

const SEV=["normal","mild","moderate","severe"];let sound="voice",timer,secs=0;
$("#sounds").innerHTML=SOUNDS.map(([id,n,i])=>`<button data-id="${id}" aria-pressed="${id==="voice"}"><span>${i}</span>${n}</button>`).join("");
const clock=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
const stopRec=()=>{if(!timer)return;clearInterval(timer);timer=0;$("#recorder").classList.remove("recording");$("#rechint").textContent=`Recorded ${clock(secs)}. Tap to record again.`;};
$("#rec").onclick=()=>{if(timer)return stopRec();secs=0;$("#recorder").classList.add("recording");$("#rechint").textContent="Recording… tap to stop.";$("#rectime").textContent="0:00 / 3:00";
 timer=setInterval(()=>{$("#rectime").textContent=clock(++secs)+" / 3:00";if(secs>=180)stopRec();},1000);};
$("#sounds").onclick=e=>{const b=e.target.closest("button");if(!b)return;press($("#sounds"),b);sound=b.dataset.id;stopRec();$("#recorder").hidden=sound!=="rec";$("#filebox").hidden=sound!=="file";changed();};
const named=f=>{if(f)$("#fname").textContent=f.name;};
$("#file").onchange=e=>named(e.target.files[0]);
$("#filebox").ondragover=e=>e.preventDefault();$("#filebox").ondrop=e=>{e.preventDefault();named(e.dataTransfer.files[0]);};
$("#severity").oninput=e=>setProfile(SEV[+e.target.value]);
$("#kind").onclick=e=>{const id=e.target.dataset.id;if(!id)return;if(id==="custom"){S.profile="custom";$("#more").open=true;changed();$("#more").scrollIntoView({behavior:"smooth"});}else setProfile(id==="level"?SEV[+$("#severity").value]:id);};
$("#aid").onclick=e=>{const b=e.target.closest("button");if(b){press($("#aid"),b);S.aid=b!==$("#aid").firstElementChild;changed();}};
let original=false;
$("#mode").onclick=e=>{const b=e.target.closest("button");if(b){press($("#mode"),b);original=b===$("#mode").firstElementChild;changed();}};
$("#wave").innerHTML="<i></i>".repeat(28);$("#recwave").innerHTML="<i></i>".repeat(24);
listeners.push(()=>{const p=profile(),i=SEV.indexOf(S.profile);picture();
 $("#name").textContent=p.name;$("#desc").textContent=p.desc;$("#amount").hidden=i<0;if(i>=0)$("#severity").value=i;
 press($("#kind"),$(`#kind [data-id="${i<0?S.profile:"level"}"]`));
 $("#now").textContent=original?"Playing: the original sound":S.aid?"Playing: hearing loss with a hearing aid":"Playing: with hearing loss"});
$("#view").onclick=e=>{const b=e.target.closest("button");if(b){press($("#view"),b);view=b.dataset.v;picture();}};
new ResizeObserver(picture).observe($("#pic"));
advanced($("#adv"));player($("#play"),on=>$("#play").textContent=on?"❚❚":"▶");changed();
