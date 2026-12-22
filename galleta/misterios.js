// These cases, choices and their order are fixed for all v1 links.
export const cases = [
  {
    title:'¿Quién se comió la última galleta?',
    hint:'La caja no decía de qué era. Solo quedan migas.',
    people:[
      ['bill-bill','Bill Bill','Perro pequeño junto a un cerdito de peluche','Yo estaba con mi cerdito.'],
      ['loki-main','Los huskies','Dos huskies junto al árbol de Navidad','Ni nos gusta el jengibre.']
    ],
    answer:1, reason:'Nadie dijo que era de jengibre. Los dos se delataron con una sola frase.'
  },
  {
    title:'¿Quién se llevó el adorno azul?',
    hint:'Falta una pieza del árbol. La cámara captó al culpable con el adorno puesto.',
    people:[
      ['calvin','Calvin','Gato blanco con una pieza azul en la frente','Busqué debajo del sofá. Nada.'],
      ['lucy','Lucy','Gatita atigrada dentro de una caja de cartón','Yo miraría entre esas dos orejas.']
    ],
    answer:0, reason:'Calvin lo lleva en la frente. Desde su punto de vista, sigue desaparecido.'
  },
  {
    title:'¿Quién pisó el cemento fresco?',
    hint:'El cemento se vertió a las doce. A las doce y veinte ya estaba seco y lleno de huellas.',
    people:[
      ['ox','Ox','Golden retriever de pie en el lago','Volví del lago a las doce y media.'],
      ['claus','Claus','Perrito blanco en la cima de una colina','Crucé a las doce menos cinco. Diez minutos después volví por ahí.']
    ],
    answer:1, reason:'Claus volvió a las doce y cinco. El cemento seguía fresco. Su obra quedó firmada.'
  }
]
export const root='/galleta/'
const pages={
  '':/^$/, reto:/^#v1\.([01]{3})$/, pistas:/^#v1\.([01])(?:\.([01]{3}))?$/,
  veredicto:/^#v1\.([01]{3})$/, comparar:/^#v1\.([01]{3})\.([01]{3})$/,
  respuesta:/^#v1\.([01]{3})\.([01]{3})$/
}
export function read(path,hash){
  const page=Object.keys(pages).find(p=>root+(p?p+'/':'')===path)
  const match=page!==undefined && hash.length<=12 && pages[page].exec(hash)
  if(!match) return null
  const [,first='',second='']=match
  return {page,mine:page==='reto'?'':first,theirs:page==='reto'?first:second}
}
export function route(page,mine,theirs=''){
  const path=root+page+'/'
  const hash='#v1.'+mine+(theirs?'.'+theirs:'')
  if (!read(path,hash)) throw new Error('Invalid case link')
  return path+hash
}
export const score=bits=>cases.reduce((n,c,i)=>n+Number(String(c.answer)===bits[i]),0)
export function stores(invited){
  const campaign=invited?'of_galleta_friend':'of_galleta'
  const source='utm_source=dumhawk&utm_medium=referral&utm_campaign='+campaign
  return [
    ['iPhone','https://apps.apple.com/app/only-floofs/id6781334218?pt=126899949&ct='+campaign+'&mt=8'],
    ['Android','https://play.google.com/store/apps/details?id=com.onlyfloofs.app&'+source+'&referrer='+encodeURIComponent(source)]
  ]
}
