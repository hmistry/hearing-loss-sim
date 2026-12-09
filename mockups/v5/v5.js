/* Icons: Lucide (ISC) */
const ICONS={"audio-lines": "<path d=\"M2 10v3\" />\n  <path d=\"M6 6v11\" />\n  <path d=\"M10 3v18\" />\n  <path d=\"M14 8v7\" />\n  <path d=\"M18 5v13\" />\n  <path d=\"M22 10v3\" />", "users": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" />\n  <path d=\"M16 3.128a4 4 0 0 1 0 7.744\" />\n  <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\" />\n  <circle cx=\"9\" cy=\"7\" r=\"4\" />", "activity": "<path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\" />", "file-audio": "<path d=\"M4 6.835V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-.343\" />\n  <path d=\"M14 2v5a1 1 0 0 0 1 1h5\" />\n  <path d=\"M2 19a2 2 0 0 1 4 0v1a2 2 0 0 1-4 0v-4a6 6 0 0 1 12 0v4a2 2 0 0 1-4 0v-1a2 2 0 0 1 4 0\" />", "mic": "<path d=\"M12 19v3\" />\n  <path d=\"M19 10v2a7 7 0 0 1-14 0v-2\" />\n  <rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\" />", "play": "<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\" />", "pause": "<rect x=\"14\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" />\n  <rect x=\"5\" y=\"3\" width=\"5\" height=\"18\" rx=\"1\" />", "sliders-horizontal": "<path d=\"M10 5H3\" />\n  <path d=\"M12 19H3\" />\n  <path d=\"M14 3v4\" />\n  <path d=\"M16 17v4\" />\n  <path d=\"M21 12h-9\" />\n  <path d=\"M21 19h-5\" />\n  <path d=\"M21 5h-7\" />\n  <path d=\"M8 10v4\" />\n  <path d=\"M8 12H3\" />", "ear": "<path d=\"M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0\" />\n  <path d=\"M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4\" />", "leaf": "<path d=\"M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20\" />\n  <path d=\"M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13\" />", "bird": "<path d=\"M16 7h.01\" />\n  <path d=\"M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20\" />\n  <path d=\"m20 7 2 .5-2 .5\" />\n  <path d=\"M10 18v3\" />\n  <path d=\"M14 17.75V21\" />\n  <path d=\"M7 18a6 6 0 0 0 3.84-10.61\" />", "droplet": "<path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7\" />", "watch": "<path d=\"M12 10v2.2l1.6 1\" />\n  <path d=\"m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05\" />\n  <path d=\"m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05\" />\n  <circle cx=\"12\" cy=\"12\" r=\"6\" />", "baby": "<path d=\"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5\" />\n  <path d=\"M15 12h.01\" />\n  <path d=\"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1\" />\n  <path d=\"M9 12h.01\" />", "dog": "<path d=\"M11.25 16.25h1.5L12 17z\" />\n  <path d=\"M16 14v.5\" />\n  <path d=\"M4.42 11.247A13.2 13.2 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.7 11.7 0 0 0-.493-3.309\" />\n  <path d=\"M8 14v.5\" />\n  <path d=\"M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.5 7.5 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5\" />", "piano": "<path d=\"M10 13v4\" />\n  <path d=\"M14 13v4\" />\n  <path d=\"M18 13v4\" />\n  <path d=\"M2 13h20\" />\n  <path d=\"M22 11.5A3.5 3.5 0 0 0 18.5 8a3.52 3.52 0 0 1-3.173-2A7 7 0 0 0 2 9v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z\" />\n  <path d=\"M6 13v4\" />", "phone": "<path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\" />", "tractor": "<path d=\"m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20\" />\n  <path d=\"M16 18h-5\" />\n  <path d=\"M18 5a1 1 0 0 0-1 1v5.573\" />\n  <path d=\"M3 4h8.129a1 1 0 0 1 .99.863L13 11.246\" />\n  <path d=\"M4 11V4\" />\n  <path d=\"M7 15h.01\" />\n  <path d=\"M8 10.1V4\" />\n  <circle cx=\"18\" cy=\"18\" r=\"2\" />\n  <circle cx=\"7\" cy=\"15\" r=\"5\" />", "helicopter": "<path d=\"M11 17v4\" />\n  <path d=\"M14 3v8a2 2 0 0 0 2 2h5.865\" />\n  <path d=\"M17 17v4\" />\n  <path d=\"M18 17a4 4 0 0 0 4-4 8 6 0 0 0-8-6 6 5 0 0 0-6 5v3a2 2 0 0 0 2 2z\" />\n  <path d=\"M2 10v5\" />\n  <path d=\"M6 3h16\" />\n  <path d=\"M7 21h14\" />\n  <path d=\"M8 13H2\" />", "truck": "<path d=\"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2\" />\n  <path d=\"M15 18H9\" />\n  <path d=\"M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14\" />\n  <circle cx=\"17\" cy=\"18\" r=\"2\" />\n  <circle cx=\"7\" cy=\"18\" r=\"2\" />", "guitar": "<path d=\"m11.9 12.1 4.514-4.514\" />\n  <path d=\"M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z\" />\n  <path d=\"m6 16 2 2\" />\n  <path d=\"M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z\" />", "plane": "<path d=\"M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2\" />", "upload": "<path d=\"M12 3v12\" />\n  <path d=\"m17 8-5-5-5 5\" />\n  <path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />"};
const icon=(n,size=24,extra="")=>`<svg class="ic" ${extra} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
[["voice","audio-lines","Voice"],["noise","users","Voice in noise"],["sweep","activity","Tone sweep"],["file","file-audio","Your file"],["rec","mic","Record"]].forEach(([id,i,n],k)=>SOUNDS[k]=[id,n,icon(i,26)]);
const layout=document.body.className;
document.body.insertAdjacentHTML("afterbegin",`<main>
<h1>Hearing Loss Simulator</h1><p class="statement">Hear it their way</p><p class="how">Choose a hearing loss, pick a sound, then press <b>Play</b>. Switch between <b>Original</b> and <b>With hearing loss</b> to hear the difference.</p>
<p class="disclaimer">This is an illustration, not a medical or calibrated measurement. Volume changes the result, and real hearing loss can also make sound unclear.</p>
<div class="grid"><div class="left">
<section class="card" id="c1"><h2 class="title"><span class="n">1</span>Their hearing<span class="sum"></span></h2>
 <div class="seg" id="kind"><button data-id="age">Age</button><button data-id="noise">Noise</button><button data-id="level">Overall</button><button data-id="custom">Custom</button></div>
 <div id="amount" hidden><input type="range" id="severity" min="0" max="3" value="1" aria-label="Amount of loss"><div class="ticks"><span>Typical</span><span>Mild</span><span>Moderate</span><span>Severe</span></div></div>
 <p class="who"><b id="name"></b><span class="hint" id="desc"></span></p>
 <div class="seg" id="view" style="margin-top:12px"><button data-v="speech" aria-pressed="true">Speech sounds</button><button data-v="every" aria-pressed="false">Everyday sounds</button></div>
 <div class="picture"><div class="count" aria-live="polite"><strong id="count"></strong><span id="countlabel"></span><div class="dots" id="dots"></div></div>
 <svg id="pic" class="ag" role="img" aria-label="Sounds by pitch and loudness"></svg>
 <p class="hint legend"><span class="r">○ Right ear</span><span class="l">✕ Left ear</span></p>
 <p class="hint"><b>Faded sounds are not heard.</b></p>
 <p class="hint" id="lingnote">Circled: the Ling Six sounds (m, oo, ah, ee, sh, s) that audiologists use for quick hearing checks.</p></div></section>
</div><div class="right">
<section class="card" id="c2"><h2 class="title"><span class="n">2</span>The sound<span class="sum"></span></h2><div class="tiles" id="sounds"></div>
 <div class="drawer" id="recorder" hidden><button class="recbtn" id="rec" aria-label="Start recording"></button><div class="wave" id="recwave"></div><p id="rectime">0:00 / 3:00</p><p class="hint" id="rechint">Tap to record. It stays on your device.</p></div>
 <div class="drawer" id="filebox" hidden><label class="drop"><input type="file" accept="audio/*" id="file" hidden>${icon("upload",26)}<br><b id="fname">Choose a file or drop it here</b><br><span class="hint">WAV, MP3 or M4A, up to 5 minutes</span></label></div></section>
<section class="card" id="c3"><h2 class="title"><span class="n">3</span>Hearing aid<span class="sum"></span></h2><div class="seg" id="aid"><button aria-pressed="true">Without</button><button aria-pressed="false">With hearing aid</button></div><p class="hint">A hearing aid helps, but cannot restore normal hearing.</p></section>
<section class="card stage" id="stage"><h2 class="title"><span class="n">${icon("ear",16)}</span>Listen</h2><p id="now"></p><div class="wave" id="wave"></div>
 <div class="transport"><button id="play" aria-label="Play">${icon("play",32)}</button><div class="seg" id="mode" style="margin-top:8px"><button aria-pressed="false">Original</button><button aria-pressed="true" id="after">With hearing loss</button></div></div>
 <label class="vol">Volume<input type="range" value="25"></label></section>
</div></div>
<details class="card" id="more"><summary class="title"><span class="n">${icon("sliders-horizontal",16)}</span>Advanced</summary><div id="adv"></div></details>
<p class="hint made">Made with AI. It can make mistakes.</p></main>`);

const press=(box,b)=>$$("button",box).forEach(x=>x.setAttribute("aria-pressed",x===b));
document.documentElement.dataset.theme="calm";

/* Positions [label, Hz, dB HL, Ling] after the North Dakota School for the Deaf familiar-sounds chart,
   nudged sideways where letters would overlap */
const SPEECH=[["z",300,47],["v",500,36],["ee",185,41,1],["j",260,41],["oo",370,41,1],["b",530,43],["d",520,50],["m",230,53,1],["n",350,53],["ng",230,60],["ah",720,49,1],["o",1000,49],["l",520,58],["r",760,57],
 ["p",2100,36],["h",2100,43],["g",2300,50],["ch",1550,48],["sh",1550,56,1],["k",3000,38],["f",4000,32],["s",5200,38,1],["th",6200,30]];
const EVERY=[["Leaves",1000,-2,"leaf"],["Birds",4000,5,"bird"],["Tap drip",200,12,"droplet"],["Watch",2000,28,"watch"],["Baby cry",900,60,"baby"],["Dog bark",200,68,"dog"],["Piano",900,80,"piano"],["Phone",2600,82,"phone"],["Mower",260,98,"tractor"],["Helicopter",3500,100,"helicopter"],["Truck",180,110,"truck"],["Band",1000,114,"guitar"],["Plane",4000,112,"plane"]];
const BANANA=[[150,25],[300,31],[700,36],[1500,31],[3000,27],[5000,22],[7500,22],[7500,34],[5000,48],[3000,57],[1500,65],[700,66],[350,62],[200,48],[140,30]];
const lerpF=(arr,hz)=>{if(hz<=F[0])return arr[0];for(let i=1;i<F.length;i++)if(hz<=F[i]){const t=Math.log(hz/F[i-1])/Math.log(F[i]/F[i-1]);return arr[i-1]+(arr[i]-arr[i-1])*t;}return arr[10];};
const best=i=>Math.min(S.ears.l[i],S.ears.r[i]);
const gains=()=>{const x=.05*(best(2)+best(4)+best(6));return F.map((_,i)=>best(i)<=20?0:Math.max(0,Math.min(50,x+.31*best(i)+K[i])));};
const K=[-17,-17,-8,-3,1,1,-1,-2,-2,-2,-2];
const audible=([,hz,db])=>db+(S.aid?lerpF(gains(),hz):0)>lerpF(F.map((_,i)=>best(i)),hz);
let view="speech";
/* Shared chart frame: gridlines, tick labels and axis titles. Dashed lines are the in-between pitches. */
const LEFT=54,TOP=44;
function frame(W,H,lo,hi){
 const X=hz=>LEFT+Math.log2(hz/125)/6*(W-LEFT-14),Y=v=>TOP+(v-lo)/(hi-lo)*(H-TOP-12);
 let g=`<text class="axis" x="${(LEFT+W-14)/2}" y="14" text-anchor="middle">Pitch (frequency, Hz)</text><text class="axis" transform="translate(13 ${(TOP+H-12)/2}) rotate(-90)" text-anchor="middle">Loudness (dB HL)</text>`;
 for(let v=Math.ceil(lo/10)*10;v<=hi;v+=10)g+=`<line class="grid" x1="${LEFT}" x2="${W-14}" y1="${Y(v)}" y2="${Y(v)}"/>${v%20?"":`<text x="${LEFT-8}" y="${Y(v)+4}" text-anchor="end">${v}</text>`}`;
 for(const f of F){const mid=[750,1500,3000,6000].includes(f);g+=`<line class="grid ${mid?"mid":""}" x1="${X(f)}" x2="${X(f)}" y1="${Y(lo)}" y2="${Y(hi)}"/>${mid?"":`<text x="${X(f)}" y="34" text-anchor="middle">${f<1000?f:f/1000+"k"}</text>`}`;}
 return {X,Y,g};
}
/* Audiology convention: right ear red circles, left ear blue crosses */
function ears(X,Y,lo,hi,r){
 return ["r","l"].map(k=>{const pts=S.ears[k].map((v,i)=>[X(F[i]),Y(Math.max(lo,Math.min(hi,v)))]);
  return `<g class="e-${k}"><polyline points="${pts.join(" ")}"/>${pts.map(([x,y])=>k==="r"?`<circle cx="${x}" cy="${y}" r="${r}"/>`:`<path d="M${x-r*.75} ${y-r*.75}l${r*1.5} ${r*1.5}m0 ${-r*1.5}l${-r*1.5} ${r*1.5}"/>`).join("")}</g>`;}).join("");
}
/* Replaces the editable chart in Advanced */
audiogram=function(el){
 const H=380,lo=-10,hi=120;let W=500,down=false;
 const draw=()=>{W=Math.max(290,Math.round(el.clientWidth)||500);el.setAttribute("viewBox",`0 0 ${W} ${H}`);const c=frame(W,H,lo,hi);el.innerHTML=c.g+ears(c.X,c.Y,lo,hi,7);};
 const move=e=>{const b=el.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height,X=frame(W,H,lo,hi).X;
  const i=F.reduce((m,f,j)=>Math.abs(X(f)-x)<Math.abs(X(F[m])-x)?j:m,0),v=Math.max(lo,Math.min(hi,Math.round((lo+(y-TOP)/(H-TOP-12)*(hi-lo))/5)*5));
  if($("#link").checked){S.ears.l[i]=v;S.ears.r[i]=v;}else S.ears[S.ear][i]=v;S.profile="custom";changed();};
 el.classList.add("ag");el.style.touchAction="none";
 el.onpointerdown=e=>{down=true;el.setPointerCapture(e.pointerId);move(e);};el.onpointermove=e=>down&&move(e);el.onpointerup=()=>down=false;
 new ResizeObserver(draw).observe(el);listeners.push(draw);draw();
};
function picture(){const el=$("#pic"),W=Math.max(290,Math.round(el.clientWidth)||500),H=350,sp=view==="speech",lo=sp?10:-10,hi=sp?80:120,list=sp?SPEECH:EVERY;
 const c=frame(W,H,lo,hi),{X,Y}=c;let g=c.g;
 el.setAttribute("viewBox",`0 0 ${W} ${H}`);
 if(sp)g+=`<polygon class="banana" points="${BANANA.map(([f,v])=>X(f)+","+Y(v)).join(" ")}"/>`;
 const th=F.map((f,i)=>X(f)+","+Y(Math.max(lo,Math.min(hi,best(i)))));
 g+=`<path class="lost" d="M${X(125)} ${Y(lo)}L${th.join("L")}L${X(8000)} ${Y(lo)}Z"/>`+ears(X,Y,lo,hi,4.5);
 for(const t of list){const [n,hz,db,extra]=t,on=audible(t),x=Math.max(sp?LEFT+12:LEFT+38,Math.min(W-(sp?14:44),X(hz))),y=Y(db);
  g+=sp?`<g class="snd ${on?"":"gone"}">${extra?`<circle cx="${x}" cy="${y}" r="12"/>`:""}<text x="${x}" y="${y+4}" text-anchor="middle">${n}</text></g>`
   :`<g class="snd ${on?"":"gone"}">${icon(extra,16,`x="${x-(n.length*3.2+11)}" y="${y-9}"`)}<text x="${x+10}" y="${y+4}" text-anchor="middle">${n}</text></g>`;}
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
 $("#after").textContent=S.aid?"With hearing aid":"With hearing loss";
 $("#now").textContent=original?"Playing: the original sound":S.aid?"Playing: hearing loss with a hearing aid":"Playing: with hearing loss"});
$("#view").onclick=e=>{const b=e.target.closest("button");if(b){press($("#view"),b);view=b.dataset.v;picture();}};
new ResizeObserver(picture).observe($("#pic"));
advanced($("#adv"));
$$("#earseg button").forEach(b=>b.classList.add("ear-"+b.dataset.e));
/* One-line notes, and the tinnitus controls that appear when ringing is on */
const comp=$("#adv select").closest("label");
comp.insertAdjacentHTML("afterend",`<p class="hint">Compression boosts quiet sounds more than loud ones. 1 : 1 is off; higher is stronger.</p>`);
const tin=[...$$("#adv .chk")].find(l=>l.textContent.includes("tinnitus")),dl=$("#adv .plain");
tin.insertAdjacentHTML("afterend",`<p class="hint">Tinnitus is ringing that only the person hears. This adds a similar tone to the hearing loss audio.</p>
<div id="tinbox" hidden><label class="vol">Pitch<input type="range" min="1000" max="10000" step="100" value="4000"></label><label class="vol">Level<input type="range" min="-60" max="-20" value="-45"></label>
<div class="seg" id="tinear"><button aria-pressed="false">Left</button><button aria-pressed="false">Right</button><button aria-pressed="true">Both ears</button></div></div>`);
$("input",tin).onchange=e=>$("#tinbox").hidden=!e.target.checked;
$("#tinear").onclick=e=>{const b=e.target.closest("button");b&&press($("#tinear"),b);};
dl.className="outline";player($("#play"),on=>$("#play").innerHTML=icon(on?"pause":"play",32));
$$("dialog button").forEach(b=>b.textContent=b.textContent.replace("▶ ","Play "));changed();

document.documentElement.dataset.pal="sea";picture();
