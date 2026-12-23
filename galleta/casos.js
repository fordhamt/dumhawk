import {entry,nextScreen} from './perfil.js'
import {cases, root, route, score, stores} from './misterios.js'
const desk = document.querySelector('#desk')
const {state,profile} = entry(location.pathname,location.hash)
const by = id=>document.getElementById(id)
function show(markup,focus){
  desk.innerHTML=markup
  if(focus){
    const h=desk.querySelector('h1')
    h.tabIndex=-1
    h.focus({preventScroll:true})
    window.scrollTo(0,0)
  }
}
function picture([id,name,alt]){
  return '<img src="/assets/floofs/'+id+'.jpg" alt="'+alt+'" width="360" height="360">'
}
function ask(bits,focus=false){
  const n = bits.length
  const c = cases[n]
  const shared = Boolean(state.theirs)
  const cards = c.people.map((p,i)=>
    '<button type="button" class="pet"><span class="photo">'+picture(p)+
    '<b>'+String.fromCharCode(65+i)+'</b></span><strong>'+p[1]+'</strong><span class="quote">«'+p[3]+'»</span></button>').join('')
  show('<div class="label"><span>Caso 0'+(n+1)+' / 03</span>'+
    (shared?'Reto entre amigos':'Detectives de mascotas')+'</div>'+
    '<h1>'+c.title+'</h1><p class="hint">'+c.hint+'</p>'+
    '<div id="action" role="group" aria-label="Elige a quien delató la pista"><div class="cards">'+cards+'</div>'+
    '<p class="choose">Toca una foto para señalar al culpable.</p></div>'+
    '<div id="note" aria-live="polite"></div>',focus)
  const buttons = Array.from(desk.querySelectorAll('.pet'))
  for(const [index,button] of buttons.entries()){
    button.onclick=()=>{
      const nextBits=bits+index
      const won=index===c.answer
      buttons.forEach((b,i)=>{
        b.disabled=true
        b.classList.add(i===c.answer?'culprit':'other')
        b.querySelector('b').textContent=i===c.answer?'¡Ajá!':''
      })
      desk.querySelector('.choose').remove()
      const last=n===cases.length-1
      const panel=by('note')
      panel.innerHTML='<div class="note"><h2 tabindex="-1">'+(won?'¡Acertaste! ':'Se te escapó. ')+
        c.people[c.answer][1]+'</h2><p>'+c.reason+'</p><button id="next" type="button" class="go">'+
        (last?(shared?'Comparar resultados':'Ver mi resultado'):'Siguiente caso')+' <span aria-hidden="true">→</span></button></div>'
      panel.querySelector('h2').focus({preventScroll:true})
      by('next').scrollIntoView({block:'nearest'})
      by('next').onclick=()=>{
        if(n===1) return ask(nextBits,true)
        const next=last?(shared?'comparar':'veredicto'):'pistas'
        location.assign(nextScreen(profile,next,nextBits,state.theirs))
      }
    }
  }
}
function result(){
  const {mine,theirs,page}=state
  const total=score(mine)
  const shared=Boolean(theirs)
  const sendBack=page==='comparar'
  const title=shared?(['¡Empate!','¡Ganaste!','Gana tu rival'][total===score(theirs)?0:total>score(theirs)?1:2]):
    ['Te distrajo el cerdito','Un caso resuelto','¡Casi pleno!','¡Tres de tres!'][total]
  const proof=cases.map((c,i)=>{
    const p=c.people[c.answer]
    const right=Number(mine[i])===c.answer
    return '<li>'+picture(p)+'<strong>'+p[1]+'</strong><span class="'+(right?'yes':'no')+'">'+(right?'Acierto':'Fallo')+'</span></li>'
  }).join('')
  const shop=stores(shared).map(([platform,link])=>'<a href="'+link.replaceAll('&','&amp;')+'">'+platform+'</a>').join('')
  show('<div class="label"><span>03 / 03</span> Expediente cerrado</div><h1>'+title+'</h1>'+
   '<div class="score"><span>Tú <b>'+total+'/3</b></span>'+(shared?'<span>Tu rival <b>'+score(theirs)+'/3</b></span>':'')+'</div>'+
   '<ol>'+proof+'</ol><button type="button" class="go" id="share">'+(sendBack?'Devolver el resultado':'Retar a alguien')+
   ' <span aria-hidden="true">↗</span></button><p class="small">'+(sendBack?'El enlace incluye las respuestas de ambos.':'Tu enlace incluye tus respuestas. Se muestran al final.')+'</p>'+
   '<div aria-live="polite" id="copy"></div>'+
   '<section><h2>¿A quién le darías tu voto?</h2><p>En la app Only Floofs votas en duelos diarios de fotos de perros y gatos.</p>'+
   '<div class="stores">'+shop+'</div><a href="/only-floofs/es/duelos/">Probar cinco duelos en la web</a></section>'+
   '<a class="again" href="'+root+'">Volver a jugar</a>')
  const link = location.origin+(sendBack?route('respuesta',theirs,mine):route('reto',mine))
  const message = sendBack?'Ya investigué a los huskies. ¿Quién ganó?':'Tres misterios de perros y gatos. ¿Me ganas?'
  const box=by('copy')
  const share=by('share')
  function fallback(){
    box.innerHTML='<label for="link">Copia este enlace y envíalo a quien quieras</label><input id="link" readonly>'
    by('link').value=link
    by('link').onclick=()=>by('link').select()
    by('link').focus()
    by('link').select()
  }
  share.onclick=async()=>{
    share.disabled=true
    box.replaceChildren()
    try{
      if(navigator.share) await navigator.share({text:message,url:link})
      else {
        await navigator.clipboard.writeText(link)
        box.textContent='Enlace copiado. Pégalo en tu mensaje.'
      }
    }catch(e){
      if(e.name!=='AbortError') fallback()
    }finally{share.disabled=false}
  }
}
if(!state) show('<h1>Falta una pista</h1><p>Este enlace está incompleto. Pide que te lo envíen de nuevo, con todo lo que viene después de #.</p><a class="go" href="'+root+'">Jugar por mi cuenta</a>')
else if(state.mine.length===3) result()
else ask(state.mine)
window.addEventListener('hashchange',()=>location.reload())
