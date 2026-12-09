const layout=document.body.className;
document.body.insertAdjacentHTML("afterbegin",`<main>
<div class="styles" id="styles">Style <button data-t="calm">Calm</button><button data-t="night">Night</button><button data-t="bold">Bold</button><button data-t="clinic">Clinic</button><a href="index.html">All layouts</a></div>
<h1>Hear it their way</h1><p class="hint" style="margin-bottom:14px">Set up a listener, then press play.</p>
<div class="grid"><div class="left">
<section class="card" id="c1"><h2 class="title"><span class="n">1</span>Their hearing<span class="sum"></span></h2>
 <div class="seg" id="kind"><button data-id="age">Age</button><button data-id="noise">Noise</button><button data-id="level">Overall</button><button data-id="custom">Custom</button></div>
 <div id="amount" hidden><input type="range" id="severity" min="0" max="3" value="1" aria-label="Amount of loss"><div class="ticks"><span>Typical</span><span>Mild</span><span>Moderate</span><span>Severe</span></div></div>
 <p class="who"><b id="name"></b><span class="hint" id="desc"></span></p>
 <div class="picture"><div class="count" aria-live="polite"><strong id="count"></strong><span>everyday sounds audible</span><div class="dots" id="dots"></div></div>
 <svg id="ag" role="img" aria-label="Everyday sounds by pitch and loudness"></svg><p class="hint">Left to right: low to high pitch. Top to bottom: quiet to loud. Faded sounds are missed.</p></div></section>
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
const theme=t=>{document.documentElement.dataset.theme=t;press($("#styles"),$(`#styles [data-t=${t}]`));history.replaceState(null,"","#"+t);};
$("#styles").onclick=e=>e.target.dataset.t&&theme(e.target.dataset.t);
theme(["calm","night","bold","clinic"].includes(location.hash.slice(1))?location.hash.slice(1):document.body.dataset.default);

/* NAL-R-like boost so the picture shows what an aid brings back */
const K=[-17,-17,-8,-3,1,1,-1,-2,-2,-2,-2];
window.boost=x=>{if(!S.aid)return 0;const i=Math.round(x),h=(S.ears.l[i]+S.ears.r[i])/2;return h<=20?0:Math.max(0,.05*(avg(2)+avg(4)+avg(6))+.31*h+K[i]);};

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
listeners.push(()=>{const p=profile(),i=SEV.indexOf(S.profile),n=THINGS.filter(heard).length;
 $("#name").textContent=p.name;$("#desc").textContent=p.desc;$("#amount").hidden=i<0;if(i>=0)$("#severity").value=i;
 press($("#kind"),$(`#kind [data-id="${i<0?S.profile:"level"}"]`));
 $("#count").textContent=`${n} of ${THINGS.length}`;$("#dots").innerHTML=THINGS.map((_,j)=>`<i class="${j<n?"":"off"}"></i>`).join("");
 $("#now").textContent=original?"Playing: the original sound":S.aid?"Playing: hearing loss with a hearing aid":"Playing: with hearing loss";
 $("#c1 .sum").textContent=layout==="steps"?`${p.name} · ${n}/${THINGS.length}`:"";
 $("#c2 .sum").textContent=layout==="steps"?SOUNDS.find(s=>s[0]===sound)[1]:"";
 $("#c3 .sum").textContent=layout==="steps"?(S.aid?"On":"Off"):"";});
if(layout==="steps"){const cards=["#c1","#c2","#c3"].map(s=>$(s));const open=c=>cards.forEach(x=>x.classList.toggle("closed",x!==c));
 cards.forEach(c=>{const t=$(".title",c);t.tabIndex=0;t.onclick=()=>open(c.classList.contains("closed")?c:null);t.onkeydown=e=>e.key==="Enter"&&t.click();});open(cards[0]);}
audiogram($("#ag"),{things:true,h:300});advanced($("#adv"));player($("#play"),on=>$("#play").textContent=on?"❚❚":"▶");changed();
