// Keep v1 pair IDs stable. Old invitations must always describe the same five choices.
export const roots = {
  en: "/only-floofs/match/",
  es: "/only-floofs/es/duelos/",
};
export const pathFor = (lang, results) => roots[lang] + (results ? (lang === "es" ? "resultado/" : "result/") : "");
// Only published DUMHAWK promotional photos. No feed requests or app votes.
const roster = [
  ["lucy","Lucy","Tabby kitten tucked inside a cardboard box","Gatita atigrada dentro de una caja de cartón"],
  ["nala-2","Nala","Brown husky peeking through a green wreath","Husky de pelo café que asoma la cabeza entre ramas verdes"],
  ["ox","Ox","Golden retriever in the shallows","Golden retriever de pie en el agua"],
  ["claus","Claus","Small white dog on a sunny hillside","Perrito blanco en una colina soleada"],
  ["calvin","Calvin","White cat with a blue toy between his ears","Gato blanco con un juguete azul entre las orejas"],
  ["bill-bill","Bill Bill","Shaggy brown dog guarding a pink toy","Perrito peludo junto a un juguete rosa"],
  ["midi-3","Midi","Black and white collie stretched out on a sofa","Collie blanco y negro estirado en un sofá"],
  ["loki-9","Loki","Black and white husky sitting halfway up the stairs","Husky blanco y negro sentado en la escalera"],
  ["loki-main","The duo","Two huskies beside a Christmas tree","Dos huskies junto al árbol de Navidad"],
  ["loki-10","Loki","A husky on a trail under blue skies","Husky en un sendero bajo el cielo azul"],
];
const decks = [
  [[0,1,"Who’s better at hiding?","¿Quién se esconde mejor?"],
   [3,2,"Who gets to plan your day out?","¿Con quién te irías de paseo?"],
   [4,5,"Who owns that toy?","¿Quién se queda con el juguete?"],
   [7,6,"Who found the best seat?","¿Quién eligió el mejor asiento?"],
   [8,9,"Cozy night or long walk?","¿Noche en casa o caminata?"]],
  [[2,0,"Who looks more at home?","¿Quién se siente más en casa?"],
   [4,9,"Who spotted you first?","¿Quién te vio primero?"],
   [1,6,"Who needs a hug?","¿Quién necesita un abrazo?"],
   [5,8,"Who ate the last cookie?","¿Quién se comió la última galleta?"],
   [3,7,"Who gets the window seat?","¿Quién se sienta en la ventana?"]],
  [[5,4,"Who would win a staring contest?","¿Quién ganaría sin parpadear?"],
   [6,2,"A nap or a swim?","¿Una siesta o un chapuzón?"],
   [0,8,"Who would you put on a postcard?","¿A quién pondrías en una postal?"],
   [9,1,"Who gives better directions?","¿Quién conoce mejor el camino?"],
   [7,3,"Who would you take camping?","¿Con quién te irías de campamento?"]],
  [[1,3,"Who has the brighter smile?","¿Quién tiene la mejor sonrisa?"],
   [0,7,"Who’s in charge here?","¿Quién manda aquí?"],
   [9,5,"Who’s more excited for a walk?","¿Quién tiene más ganas de salir?"],
   [6,4,"Who gets the last spot on the sofa?","¿Quién se queda con el sofá?"],
   [2,8,"The lake or the tree?","¿El lago o el árbol de Navidad?"]],
];

export function photo(id, lang) {
  const [file, name, en, es] = roster[id];
  return { id, src: "/assets/floofs/" + file + ".jpg",
    name: id === 8 && lang === "es" ? "El dúo" : name, alt: lang === "es" ? es : en };
}
export function rounds(deck, lang) {
  return decks[deck].map(([a,b,en,es]) => ({
    question:lang === "es" ? es : en, cards:[photo(a,lang),photo(b,lang)]
  }));
}
export const nextDeck = id => (id + 1) % decks.length;
const valid = s => typeof s === "string" && /^[01]{5}$/.test(s) && s.length === 5;
export function code(deck, mine="", friend="") {
  if (!Number.isInteger(deck) || !decks[deck] || (mine !== "" && !valid(mine)) ||
      (friend !== "" && (!valid(mine) || !valid(friend)))) throw new Error("Invalid round");
  return "#v1." + deck + (mine ? "." + mine : "") + (friend ? "." + friend : "");
}
export function parse(hash, results) {
  if (hash === "" && !results) return {deck:0, mine:"", friend:""};
  if (typeof hash !== "string" || hash.length > 17) return null;
  const parts = /^#v1\.([0-3])(?:\.([01]{5})(?:\.([01]{5}))?)?$/.exec(hash);
  if (!parts || parts[0] !== hash || (results ? !parts[2] : !!parts[3])) return null;
  return {deck:Number(parts[1]), mine:results ? parts[2] : "",
    friend:results ? (parts[3] || "") : (parts[2] || "")};
}
export function playState(hash, results, invite) {
  // A language switch may carry up to four unfinished picks in the fragment.
  if (typeof hash !== "string" || hash.length>17) return null;
  const parts=hash.split("~");
  if (parts.length>2 || (parts.length===2 && (results || !parts[0] || !/^[01]{1,4}$/.test(parts[1]) || parts[1].includes("\n")))) return null;
  const state=parse(parts[0], results);
  if (!state || (invite && !state.friend)) return null;
  return {...state, pending:parts[1] || ""};
}
export function comparison(mine, friend) {
  if (!valid(mine) || !valid(friend)) throw new Error("Both sets need five picks");
  return [...mine].map((pick,i) => pick === friend[i]);
}
export function shareURL(lang, deck, mine, friend="") {
  if (!Object.hasOwn(roots,lang) || !valid(mine)) throw new Error("Invalid invitation");
  // A reply is read by the other player. Put that person's five photos first.
  const fragment = friend ? code(deck,friend,mine) : code(deck,mine);
  return "https://dumhawk.com" + pathFor(lang,!!friend) + "?invite=1" + fragment;
}
export function campaign(lang, friend) {
  return "of_duo_" + (lang === "es" ? "es" : "en") + (friend ? "_friend" : "");
}
