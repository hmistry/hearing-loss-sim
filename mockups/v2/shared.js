/* Mockup-only data and widgets. No audio. */
const F=[125,250,500,750,1000,1500,2000,3000,4000,6000,8000];
const P=[
 {id:"normal",name:"Typical hearing",short:"Typical",desc:"For comparison.",t:[0,0,0,0,0,0,0,0,0,0,0]},
 {id:"age",name:"Age-related loss",short:"Age",desc:"High sounds fade, so words blur together.",t:[10,10,10,10,15,20,30,45,55,65,70]},
 {id:"noise",name:"Noise damage",short:"Noise",desc:"A dip at high pitches after loud noise.",t:[5,5,5,10,10,10,15,40,60,40,20]},
 {id:"mild",name:"Mild loss",short:"Mild",desc:"Whispers and quiet voices slip by.",t:[25,25,25,30,30,35,35,40,40,45,45]},
 {id:"moderate",name:"Moderate loss",short:"Moderate",desc:"Everyday conversation takes effort.",t:[40,40,40,45,45,50,50,55,60,60,65]},
 {id:"severe",name:"Severe loss",short:"Severe",desc:"Much of speech may be inaudible.",t:[60,65,70,70,75,75,80,80,85,90,90]}];
const SOUNDS=[["voice","Voice-like sound","🗣"],["noise","Voice in noise","👥"],["sweep","Tone sweep","〰"],["file","Your file","📄"],["rec","Record now","🎙"]];
/* [label, band index, level dB HL] */
const THINGS=[["🍃 Leaves",1.6,12],["🐦 Birds",8.4,22],["“s” “th”",9.2,32],["🤫 Whisper",5.6,28],["“m” “n”",1.2,38],["“a” “o”",3.4,48],["👶 Baby",6.4,62],["🐕 Dog",2.2,72],["📞 Phone",7.6,74],["🚛 Truck",.4,82],["🚨 Siren",4.8,96]];
const S={profile:"age",ears:{l:[...P[1].t],r:[...P[1].t]},ear:"l",aid:false};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const listeners=[];
const changed=()=>listeners.forEach(f=>f());
const profile=()=>P.find(p=>p.id===S.profile)||{id:"custom",name:"Custom audiogram",short:"Custom",desc:"Your own values."};
function setProfile(id){S.profile=id;const p=P.find(x=>x.id===id);if(p)S.ears={l:[...p.t],r:[...p.t]};changed();}
const avg=i=>(S.ears.l[i]+S.ears.r[i])/2;
const at=x=>{const i=Math.floor(x),j=Math.min(10,i+1);return avg(i)+(avg(j)-avg(i))*(x-i);};
const heard=([,x,l])=>l+(window.boost?window.boost(x):0)>at(x);
const spark=(t,w=84,h=34)=>`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><rect width="${w}" height="${h}" rx="6" fill="currentColor" opacity=".07"/><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" points="${t.map((v,i)=>(3+i*(w-6)/10)+","+(3+v*(h-6)/100)).join(" ")}"/></svg>`;

/* Audiogram: opts.things draws familiar sounds, opts.edit allows drag */
function audiogram(el,opts={}){
 let W=600;const H=opts.h||380,X=i=>44+i*(W-64)/10,Y=v=>30+(v+10)*(H-45)/130;
 const draw=()=>{W=Math.max(300,Math.round(el.clientWidth)||600);el.setAttribute("viewBox",`0 0 ${W} ${H}`);let s="";
  for(let v=0;v<=120;v+=20)s+=`<line x1="40" x2="${W-10}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="32" y="${Y(v)+5}" text-anchor="end">${v}</text>`;
  F.forEach((f,i)=>{if(i%2===0)s+=`<text x="${X(i)}" y="18" text-anchor="middle">${f<1000?f:f/1000+"k"}</text>`;});
  s+=`<path class="lost" d="M${X(0)} ${Y(-10)}${F.map((_,i)=>`L${X(i)} ${Y(avg(i))}`).join("")}L${X(10)} ${Y(-10)}Z"/>`;
  if(opts.things)for(const th of THINGS)s+=`<text class="thing ${heard(th)?"":"gone"}" x="${Math.max(78,Math.min(W-44,X(th[1])))}" y="${Y(th[2])}" text-anchor="middle">${th[0]}</text>`;
  for(const k of ["l","r"])s+=`<g class="ear ${k}"><polyline points="${S.ears[k].map((v,i)=>X(i)+","+Y(v)).join(" ")}"/>${opts.edit?S.ears[k].map((v,i)=>k==="l"?`<path d="M${X(i)-6} ${Y(v)-6}l12 12m0-12l-12 12"/>`:`<circle cx="${X(i)}" cy="${Y(v)}" r="8"/>`).join(""):""}</g>`;
  el.innerHTML=s;};
 el.classList.add("ag");new ResizeObserver(()=>draw()).observe(el);
 if(opts.edit){let down=false;
  const move=e=>{const r=el.getBoundingClientRect(),i=Math.max(0,Math.min(10,Math.round(((e.clientX-r.left)*W/r.width-44)*10/(W-64))));
   const v=Math.max(-10,Math.min(120,Math.round((((e.clientY-r.top)*H/r.height-30)*130/(H-45)-10)/5)*5));
   if($("#link")?.checked){S.ears.l[i]=v;S.ears.r[i]=v;}else S.ears[S.ear][i]=v;S.profile="custom";changed();};
  el.style.touchAction="none";
  el.onpointerdown=e=>{down=true;el.setPointerCapture(e.pointerId);move(e);};el.onpointermove=e=>down&&move(e);el.onpointerup=()=>down=false;}
 listeners.push(draw);draw();
}

function advanced(el){
 el.innerHTML=`<h3>How loud is the scene?</h3><div class="seg" id="scene"><button aria-pressed="false">Soft</button><button aria-pressed="true">Normal</button><button aria-pressed="false">Loud</button></div>
 <h3>Audiogram</h3>
 <label class="chk"><input type="checkbox" id="link" checked> Same for both ears</label>
 <div class="seg" id="earseg"><button data-e="l" aria-pressed="true">✕ Left</button><button data-e="r" aria-pressed="false">○ Right</button></div>
 <svg id="advag"></svg><p class="hint">Drag on the chart. Values in dB HL.</p><div class="bands" id="bands"></div>
 <h3>Hearing aid fit</h3><p class="hint">Automatic from the audiogram (NAL-R). A hearing aid cannot restore normal hearing.</p><div class="eq" id="eq"></div>
 <label class="chk">Compression <select><option>1 : 1</option><option>2 : 1</option><option>3 : 1</option></select></label>
 <h3>Extras</h3><label class="chk"><input type="checkbox"> Add ringing (tinnitus)</label><button class="plain">Download audio</button>`;
 $("#scene",el).onclick=e=>{const b=e.target.closest("button");b&&$$("#scene button",el).forEach(x=>x.setAttribute("aria-pressed",x===b));};
 audiogram($("#advag",el),{edit:true});
 $$("#earseg button",el).forEach(b=>b.onclick=()=>{S.ear=b.dataset.e;$$("#earseg button",el).forEach(x=>x.setAttribute("aria-pressed",x===b));changed();});
 const k=[-17,-17,-8,-3,1,1,-1,-2,-2,-2,-2];
 const draw=()=>{const h=S.ears[S.ear],x=.05*(h[2]+h[4]+h[6]),flat=h.every(v=>v<=20);
  $("#bands",el).innerHTML=F.map((f,i)=>`<label>${f}<input type="number" step="5" value="${h[i]}"></label>`).join("");
  $("#eq",el).innerHTML=F.map((f,i)=>{const g=flat?0:Math.round(Math.max(0,Math.min(50,x+.31*h[i]+k[i])));return `<label><output>${g}</output><input type="range" min="0" max="50" value="${g}" oninput="this.previousElementSibling.value=this.value">${f<1000?f:f/1000+"k"}</label>`;}).join("");};
 listeners.push(draw);draw();
}

/* Sound setup gate before first play; fake playback */
function player(btn,onState){
 let ready=false,on=false;
 const d=document.createElement("dialog");
 d.innerHTML=`<h3>Before you listen</h3><p>Turn your device volume down, then put on headphones.</p><p class="hint">This is an illustration, not a medical or calibrated measurement. Volume changes the result, and real hearing loss can also make sound unclear.</p>
 <div class="row"><button class="plain">Test left ear</button><button class="plain">Test right ear</button></div>
 <p>Set the volume until the voice sounds like someone talking next to you.</p><button class="plain">▶ Reference voice</button>
 <input type="range" value="25" aria-label="Volume"><div class="row end"><button class="plain no">Skip</button><button class="plain go">Ready</button></div>`;
 document.body.append(d);
 const set=v=>{on=v;document.body.classList.toggle("playing",on);onState(on);};
 $$(".no,.go",d).forEach(b=>b.onclick=()=>{ready=true;d.close();set(true);});
 btn.onclick=()=>ready?set(!on):d.showModal();
}
