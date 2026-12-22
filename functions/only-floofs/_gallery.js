// Shared renderer for the SEO gallery pages:
//   /only-floofs/cats, /only-floofs/dogs   — cute cat/dog pictures
//   /not-only-paws                          — the "it's not only paws" mix page
//   /only-floofs/breed/{slug}               — per-breed pages
//   /only-floofs/animals/{species}          — per-species pages (reptiles, birds, …)
// All support ?page=N pagination with crawlable prev/next. Thin route files call
// render / renderBreed / renderSpecies. "_"-prefixed = import-only (not routed).
//
// WHY: the static SPA can't be crawled and the per-pet "bite" pages are thin.
// These are real, photo-rich, keyword-targeted pages. Cat/dog galleries surface
// POPULAR-BREED chips (so breed pages are actually linked, not orphaned); the mix
// page surfaces BROWSE-BY-ANIMAL chips. Each tile links to the per-pet page, and
// pages carry CollectionPage + ItemList(ImageObject) + Breadcrumb + FAQPage JSON-LD.
//
// BRAND: "Only Floofs". We never claim "Only Paws" as a name; it's a search pun
// used only on /not-only-paws.
//
// Source of record: Only-Paws repo infra/cloudflare/...; deploy = the dumhawk repo.

import { APP_ID, APPSTORE, PLAY, discovery, discoveryCSS, discoveryScript } from "./_discovery.js";
import { predictEntry, prediction } from "./_predict.js";

const API = "https://d36iyq17my087a.cloudfront.net";
const SITE = "https://dumhawk.com";
const ICON = "https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1f/13/e1/1f13e100-24bd-728e-a871-36814f0c9526/AppIcon-0-0-1x_U007epad-0-1-85-220.png/120x120bb.jpg";
const PER = 60;        // pets per page
const CAP = 300;       // max pets fetched per species (bounds runtime)

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// SECURITY: JSON.stringify does NOT escape "<" or "/", so user-controlled strings in
// the JSON-LD (pet NAMES and BREEDS both land in the ItemList) could close the script
// tag and inject markup — a stored XSS. HTML-escaping would corrupt the JSON, so escape
// the dangerous chars as \uXXXX: valid JSON, parses back identical, can never end a
// <script>. (Same fix as the per-pet page.)
const ldJson = (o) => JSON.stringify(o)
  .replace(/</g, "\\u003c")
  .replace(/>/g, "\\u003e")
  .replace(/&/g, "\\u0026");

const slugify = (s) => String(s ?? "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const title1 = (s) => String(s ?? "").replace(/\b\w/g, (m) => m.toUpperCase());
const plural = (s) => /s$/i.test(s) ? s : `${s}s`;

const faqCat = [
  { q: "Where can I find cute cat pictures?", a: "Right here. This page is a daily-updated gallery of real cats shared by their owners on Only Floofs, with thousands more in the free app." },
  { q: "Are these real cats?", a: "Yes. Every photo is posted by the cat's owner and passes automatic moderation before it appears." },
  { q: "Can I post my own cat?", a: "Yes, and it's free. Download Only Floofs, upload a photo, and your cat can collect hearts, climb the leaderboards, and even become Pet of the Day." },
];
const faqDog = [
  { q: "Where can I find cute dog pictures?", a: "Right here. This page is a daily-updated gallery of real dogs shared by their owners on Only Floofs, with thousands more in the free app." },
  { q: "Are these real dogs?", a: "Yes. Every photo is posted by the dog's owner and passes automatic moderation before it appears." },
  { q: "Can I post my own dog?", a: "Yes, and it's free. Download Only Floofs, upload a photo, and your dog can collect hearts, climb the leaderboards, and even become Pet of the Day." },
];
const faqPaws = [
  { q: "Is Only Floofs only cats and dogs?", a: "No, it's not only paws. Alongside cats and dogs you'll find reptiles, birds, bunnies and more, all shared by their owners." },
  { q: "What does “only paws” mean here?", a: "It's our wink at the obvious: people come for the paws, but Only Floofs is the home of the internet's cutest animals, full stop." },
  { q: "Can I post any animal?", a: "Yes. Any animal is welcome in the free app, as long as the photo passes moderation." },
];

const COPY = {
  cat: {
    path: "/only-floofs/cats", emoji: "🐱", species: "cat", oneLabel: "cat", showBreeds: true,
    title: "Cute Cat Pictures · adorable cats on Only Floofs", h1: "Cute cat pictures",
    lead: "A fresh, endless gallery of the internet's cutest cats. Every kitten and cat here was shared by its owner on Only Floofs and passed photo moderation, so it's all real, all adorable, and updated every day.",
    desc: "Browse the internet's cutest cat pictures on Only Floofs. Real cats and kittens shared by their owners, updated daily. Heart your favorites and make your own cat famous.",
    kw: "cute cats, cute cat pictures, cute cat photos, kitten pictures, cute kittens, cat pics, only floofs",
    blurb: "From sleepy tabbies to wide-eyed kittens, these are real cats posted by real owners. And it's not only paws around here, tap through to meet the dogs, reptiles, birds and more too.",
    related: [{ path: "/only-floofs/dogs", label: "cute dog pictures" }, { path: "/not-only-paws", label: "reptiles, birds & more" }],
    faqs: faqCat,
  },
  dog: {
    path: "/only-floofs/dogs", emoji: "🐶", species: "dog", oneLabel: "dog", showBreeds: true,
    title: "Cute Dog Pictures · adorable dogs on Only Floofs", h1: "Cute dog pictures",
    lead: "A fresh, endless gallery of the internet's cutest dogs. Every good boy and girl here was shared by its owner on Only Floofs and passed photo moderation, so it's all real, all adorable, and updated every day.",
    desc: "Browse the internet's cutest dog pictures on Only Floofs. Real dogs and puppies shared by their owners, updated daily. Heart your favorites and make your own dog famous.",
    kw: "cute dogs, cute dog pictures, dog pics, dog pictures, cute puppies, puppy pictures, only floofs",
    blurb: "From fluffy puppies to dignified seniors, these are real dogs posted by real owners. And it's not only paws around here, tap through to meet the cats, reptiles, birds and more too.",
    related: [{ path: "/only-floofs/cats", label: "cute cat pictures" }, { path: "/not-only-paws", label: "reptiles, birds & more" }],
    faqs: faqDog,
  },
  onlypaws: {
    path: "/not-only-paws", emoji: "🐾", mix: true, oneLabel: "animal", showSpecies: true,
    title: "Not Only Paws · cats, dogs, reptiles, birds & more | Only Floofs", h1: "It's not only paws",
    lead: "You came for the paws. Good news: it's not only paws. Only Floofs is stacked with cute cats and dogs, sure, but it's also home to reptiles, birds, bunnies, and every other floof worth a double-tap. So if you searched “only paws,” congrats, you found a whole lot more than only paws.",
    desc: "It's not only paws. Only Floofs has cute cats and dogs plus reptiles, birds, bunnies and more, all shared by their owners. Heart your favorites and make your own pet famous.",
    kw: "only paws, not only paws, cute animals, cute pets, reptiles, birds, bunnies, exotic pets, cute cats, cute dogs, only floofs",
    blurb: "Paws are great. But Only Floofs was never only paws, it's the home of the internet's cutest animals, full stop. Tap any one to meet it, or get the free app to see them all.",
    related: [{ path: "/only-floofs/cats", label: "cute cat pictures" }, { path: "/only-floofs/dogs", label: "cute dog pictures" }],
    faqs: faqPaws,
  },
};

// --- Real breed information -------------------------------------------------
// WHY: a breed page whose only text is "Cute {Breed} pictures" is the same thin,
// templated content Google already refused on the per-pet pages (Search Console:
// "Discovered - currently not indexed"). Someone searching "goldendoodle pictures"
// wants photos AND to know what a goldendoodle actually is. This gives each breed
// page genuinely unique, accurate prose that no other page on the site has, which is
// what makes it worth indexing — and worth reading.
//
// Facts are deliberately conservative and true of the breed in general; for CROSSES
// we say "usually/often", because mixes vary and overclaiming would be wrong.
// Unknown breeds simply fall back to the generic copy - never invent facts.
// Query-matched hub pages (the Pinterest-board playbook): each targets a real
// search cluster. filterKind narrows by caption/name keywords; when the catalog
// is still too thin for a strict filter (< 12 matches), the page falls back to
// the full species list so it never looks empty. Copy stays query-targeted.
COPY.funny = {
  path: "/only-floofs/funny", mix: true, filterKind: "funny",
  title: "Funny Cat & Dog Pictures · the goofiest floofs on Only Floofs",
  h1: "Funny pet pictures", emoji: "😂", oneLabel: "funny pet",
  desc: "Funny cat pictures, funny dog pictures, and every goofball in between. Real pets being ridiculous on Only Floofs, updated daily.",
  kw: "funny cat pictures, funny dog pictures, funny pets, silly cats, goofy dogs, derpy animals, funny animal photos",
  lead: "The blep, the derp, the mid-zoomies freeze frame. These are the floofs the internet laughs with, fresh from the app every day.",
  blurb: "Got a pet with main-character energy? Post them in the free Only Floofs app and let the world enjoy the chaos.",
  faqs: [
    { q: "Where do these funny pet pictures come from?", a: "Every photo is a real pet posted by its owner in the Only Floofs app and cleared by automated safety checks before appearing here." },
    { q: "Can I share my funny cat or dog here?", a: "Yes. Post a photo in the free Only Floofs app; the funniest floofs rack up hearts and climb the daily leaderboards." },
  ],
  related: [
    { path: "/only-floofs/cats", label: "Cute cats" },
    { path: "/only-floofs/dogs", label: "Cute dogs" },
    { path: "/only-floofs/pet-of-the-day", label: "Pet of the Day" },
    { path: "/not-only-paws", label: "Every other animal" },
  ],
};
COPY.kittens = {
  path: "/only-floofs/kittens", species: "cat", filterKind: "kitten",
  title: "Cute Kitten Pictures · adorable kittens on Only Floofs",
  h1: "Cute kitten pictures", emoji: "🐱", oneLabel: "kitten",
  desc: "Adorable kitten pictures from real owners. Tiny paws, big eyes, maximum floof, updated daily on Only Floofs.",
  kw: "cute kitten pictures, kitten photos, adorable kittens, baby cats, tiny kittens, kitten pics",
  lead: "Tiny paws, oversized eyes, and zero self-awareness. Real kittens (and honorary baby-faced cats) posted by their owners.",
  blurb: "Have a kitten taking over your house? Post them in the free Only Floofs app and watch the hearts roll in.",
  faqs: [
    { q: "Are these real kittens?", a: "Yes. Every photo is a real pet posted by its owner in the Only Floofs app, checked by automated moderation before it goes public." },
    { q: "How do I add my kitten?", a: "Download the free Only Floofs app, post a photo, and your kitten joins the feed, the contests, and pages like this one." },
  ],
  related: [
    { path: "/only-floofs/cats", label: "All cute cats" },
    { path: "/only-floofs/puppies", label: "Cute puppies" },
    { path: "/only-floofs/pet-of-the-day", label: "Pet of the Day" },
    { path: "/only-floofs/", label: "Only Floofs" },
  ],
};
COPY.puppies = {
  path: "/only-floofs/puppies", species: "dog", filterKind: "puppy",
  title: "Cute Puppy Pictures · adorable puppies on Only Floofs",
  h1: "Cute puppy pictures", emoji: "🐶", oneLabel: "puppy",
  desc: "Adorable puppy pictures from real owners. Floppy ears, puppy eyes, and paws they have not grown into yet, updated daily.",
  kw: "cute puppy pictures, puppy photos, adorable puppies, baby dogs, puppy pics, cute pups",
  lead: "Floppy ears, puppy-dog eyes, and paws two sizes too big. Real puppies (and honorary baby-faced dogs) posted by their owners.",
  blurb: "Raising a puppy? Post them in the free Only Floofs app; puppy pictures are heart magnets.",
  faqs: [
    { q: "Are these real puppies?", a: "Yes. Every photo is a real pet posted by its owner in the Only Floofs app, cleared by automated moderation before it appears." },
    { q: "How do I add my puppy?", a: "Download the free Only Floofs app, post a photo, and your puppy joins the feed, the leaderboards, and pages like this one." },
  ],
  related: [
    { path: "/only-floofs/dogs", label: "All cute dogs" },
    { path: "/only-floofs/kittens", label: "Cute kittens" },
    { path: "/only-floofs/pet-of-the-day", label: "Pet of the Day" },
    { path: "/only-floofs/", label: "Only Floofs" },
  ],
};

const FILTERS = {
  funny: /funny|silly|goof|derp|blep|mlem|weird|chaos|drama|dramatic|crazy|zoomies|ridiculous|clown|potato|loaf|judg|guilty|caught|shame|no thoughts|unhinged|menace|feral|scream|😂|🤣|😹/i,
  kitten: /kitten|kitty|baby|tiny|little|smol|wee|newborn|foster/i,
  puppy: /pupp|\bpup\b|baby|tiny|little|smol|wee|newborn|foster/i,
};
const applyFilter = (pets, kind) => {
  const re = FILTERS[kind];
  if (!re) return pets;
  const hit = pets.filter((p) => re.test(p.caption) || re.test(p.name) || re.test(p.breed));
  return hit.length >= 12 ? hit : pets;   // thin catalog: fall back, stay generous
};

const BREED_FACTS = {
  "siberian-husky": { about: "Bred by the Chukchi people of northeastern Siberia to pull light loads over long distances, the Siberian Husky is built for endurance rather than raw power. The thick double coat sheds heavily twice a year, the eyes can be blue, brown, or one of each, and they tend to howl and 'talk' far more than they bark. They are affectionate and famously poor guard dogs, and they are determined escape artists who need real exercise.", traits: ["High energy", "Double coat", "Very vocal", "Escape artist"] },
  "husky-mix": { about: "Husky crosses usually keep the parts people notice first: the thick double coat, the talkativeness, and the energy. Coat and eye colour vary a lot depending on the other half, but most husky mixes want considerably more exercise and mental work than the average dog, and many inherit the breed's talent for getting out of a fenced yard.", traits: ["High energy", "Often vocal", "Sheds a lot"] },
  "alaskan-malamute": { about: "The Malamute is the heavier freighting cousin of the Husky, bred to haul serious weight over distance rather than run fast. Big, powerfully built, dense-coated and dignified, they are affectionate with their people and, like most northern breeds, shed spectacularly.", traits: ["Large", "Powerful", "Heavy shedder"] },
  "goldendoodle": { about: "A Golden Retriever crossed with a Poodle. The coat ranges from wavy to tightly curled and sheds less than a Retriever's, though 'low-shedding' is a tendency and not a guarantee, and that coat needs regular grooming to avoid matting. Most inherit the Golden's sociability and the Poodle's brains, which makes them easy to train and not at all keen on being left alone.", traits: ["Friendly", "Low-shedding", "Needs grooming", "Smart"] },
  "labradoodle": { about: "A Labrador Retriever crossed with a Poodle, originally bred in Australia as a guide dog for people with allergies. Coats vary from straight to curly, energy levels are typically high, and like most poodle crosses they need regular grooming.", traits: ["High energy", "Curly coat", "People-focused"] },
  "cavapoo": { about: "A Cavalier King Charles Spaniel crossed with a Poodle. Small, soft-coated and famously people-oriented, cavapoos tend to be gentle and adaptable, which is much of their appeal as companion dogs.", traits: ["Small", "Gentle", "Very affectionate"] },
  "peekapoo": { about: "A Pekingese crossed with a Poodle, one of the older 'designer' crosses. Small, affectionate lapdogs with a soft coat that sheds lightly but needs regular brushing. Like many toy breeds they bond hard to one or two people.", traits: ["Toy size", "Affectionate", "Light shedder"] },
  "german-shepherd": { about: "Developed in Germany in the late 1800s as a herding dog and quickly adopted for police and military work, the German Shepherd is one of the most capable working breeds there is: intelligent, trainable, and deeply loyal. They are happiest with a job, they shed year-round, and an under-exercised, under-stimulated Shepherd will invent its own work.", traits: ["Very smart", "Loyal", "Needs a job", "Year-round shedder"] },
  "german-shepherd-mix": { about: "German Shepherd crosses usually keep the intelligence, the loyalty and the drive to work. Size, coat and colour vary with the other half, but most want training, exercise and something to think about, and most shed more than their owners expected.", traits: ["Smart", "Loyal", "Active"] },
  "australian-cattle-dog": { about: "Also called the Blue Heeler or Red Heeler, bred to drive cattle across long distances in the Australian heat by nipping at their heels. The result is a compact, tireless, extremely intelligent dog with a mottled blue or red coat, a strong herding instinct, and almost no off switch. They are outstanding at dog sports and miserable when bored.", traits: ["Tireless", "Very smart", "Herding instinct", "Needs a job"] },
  "blue-heeler": { about: "Blue Heeler is the common name for the Australian Cattle Dog, bred to move cattle by nipping at their heels. Compact, mottled blue-grey, endlessly energetic and very intelligent, with a strong herding instinct that often shows up as gently herding the family.", traits: ["Tireless", "Very smart", "Herding instinct"] },
  "aussie-blue-heeler": { about: "An Australian Shepherd crossed with a Blue Heeler (Australian Cattle Dog), two herding breeds, so the result is usually a very intelligent, very high-drive dog. Expect strong herding instincts, real stamina, and a dog that genuinely needs a job, training or a sport rather than just a walk.", traits: ["Extremely high energy", "Very smart", "Strong herding drive"] },
  "australian-shepherd": { about: "Despite the name, the Aussie was developed largely on ranches in the western United States. It's a herding dog through and through: agile, bright, intensely bonded to its people, often merle-coated, and much happier with work to do than with a quiet afternoon.", traits: ["High energy", "Very smart", "Herding instinct"] },
  "border-collie": { about: "Widely considered the most intelligent dog breed, bred on the Anglo-Scottish border to gather sheep using an intense stare known as 'the eye'. Border Collies are athletic, obsessive, and extraordinarily trainable, and they are a poor fit for a household that can't give them mental work every single day.", traits: ["Most intelligent", "Obsessive", "Needs constant work"] },
  "cocker-spaniel": { about: "A gundog bred to flush and retrieve woodcock, which is where the name comes from. Cockers are gentle, eager to please and merry by reputation, with a silky coat and long feathered ears. Those ears trap moisture and need regular cleaning to stay healthy.", traits: ["Gentle", "Eager to please", "Feathered ears", "Needs grooming"] },
  "doberman-pinscher": { about: "Developed in 1890s Germany by a tax collector, Louis Dobermann, who wanted a protective dog to accompany him on his rounds. The modern Doberman is sleek, athletic and strikingly fast, highly intelligent, and far more affectionate with its own family than the reputation suggests. They are sensitive dogs who do badly when isolated.", traits: ["Athletic", "Very smart", "Loyal", "Protective"] },
  "labrador-retriever": { about: "Originally from Newfoundland, where it worked alongside fishermen hauling nets and retrieving fish, the Labrador is now the classic family dog for good reason: friendly, biddable, and endlessly food-motivated. The short double coat sheds more than people expect, and the appetite means weight gain is a genuine health issue for the breed.", traits: ["Friendly", "Food-motivated", "Sheds", "Great swimmer"] },
  "golden-retriever": { about: "Bred in the Scottish Highlands in the 1800s to retrieve waterfowl, the Golden is soft-mouthed, patient and famously good-natured. The long golden coat sheds heavily and needs regular brushing, and they stay playful and puppyish well into adulthood.", traits: ["Gentle", "Patient", "Heavy shedder", "Loves water"] },
  "corgi": { about: "Both Corgi breeds (Pembroke and Cardigan) are short-legged herding dogs from Wales, built low to the ground so they could nip at cattle heels and duck the kick. They are bold, chatty and much sturdier than their size suggests, and that long back means jumping off furniture is worth discouraging.", traits: ["Short-legged", "Bold", "Herding instinct", "Big bark"] },
  "shiba-inu": { about: "An ancient Japanese breed originally used to hunt small game in mountainous terrain. Shibas are famously independent, catlike in their fastidiousness, and not especially interested in pleasing you, which is precisely what their owners love. The 'Shiba scream' is real.", traits: ["Independent", "Catlike", "Strong-willed"] },
  "pomeranian": { about: "A toy-sized descendant of much larger Arctic spitz sledding dogs, bred down in size and popularised by Queen Victoria. Tiny, profusely coated and convinced they are enormous, Poms are alert, bold and vocal, and that double coat needs real brushing.", traits: ["Toy size", "Big personality", "Fluffy", "Alert barker"] },
  "dachshund": { about: "German for 'badger dog', which is the job: the long body and short legs were built to follow a badger down its tunnel. That makes them tenacious, brave and stubborn to a fault. The long spine is genuinely fragile, so stairs and furniture jumps are worth managing.", traits: ["Tenacious", "Stubborn", "Long back", "Loud for its size"] },
  "chihuahua": { about: "The smallest dog breed, named for the Mexican state where it was first documented. Chihuahuas are alert, deeply attached to one person, and entirely unaware of their size. They feel the cold and often genuinely appreciate a sweater.", traits: ["Tiniest breed", "Bold", "One-person dog", "Feels the cold"] },
  "pit-bull": { about: "'Pit bull' is not one breed but a loose label covering the American Pit Bull Terrier, Staffordshire Terriers and similar dogs, which is why the look varies so much. They are typically strong, athletic, and notably people-oriented and affectionate with their families.", traits: ["Muscular", "Affectionate", "People-oriented"] },
  "poodle": { about: "Originally a German water retriever, not a French fashion accessory. The elaborate show clip started as a practical way to keep the joints warm while swimming. Poodles are among the most intelligent breeds, and the curly coat sheds very little but must be clipped and brushed regularly.", traits: ["Very smart", "Low-shedding", "Needs clipping", "Good swimmer"] },
  "beagle": { about: "A scent hound bred to hunt rabbits in packs, which explains most beagle behaviour: the nose leads, the recall is optional, and the famous bay carries for miles. They are sociable, sturdy and cheerful, and they will follow a smell straight out of an open gate.", traits: ["Nose-driven", "Sociable", "Loud bay", "Follows scent"] },
  "maine-coon": { about: "One of the largest domesticated cat breeds and a natural breed native to the northeastern United States, built for hard winters: a shaggy water-resistant coat, tufted ears, big snowshoe paws and a magnificent long tail. Despite the size they are gentle, sociable and often described as dog-like.", traits: ["Very large", "Gentle giant", "Shaggy coat", "Sociable"] },
  "siamese": { about: "An old breed from Siam (now Thailand), instantly recognisable by the blue eyes and pointed coat. The dark points appear on the cooler parts of the body, which is why kittens are born pale. Siamese are famously talkative, intelligent and demanding of attention.", traits: ["Extremely vocal", "Smart", "Pointed coat", "Attention-seeking"] },
  "ragdoll": { about: "Named for the tendency to go limp and relaxed when picked up. Ragdolls are large, blue-eyed, semi-longhaired cats bred specifically for a docile, placid temperament, and they tend to follow their people from room to room.", traits: ["Goes limp when held", "Docile", "Large", "Follows you around"] },
  "bengal": { about: "Created by crossing domestic cats with the Asian leopard cat, which is where the spotted or marbled 'wild' coat comes from. Bengals are exceptionally athletic and busy, often fascinated by running water, and they need far more play and climbing than the average cat.", traits: ["Wild-looking coat", "Very athletic", "Loves water", "Needs stimulation"] },
  "persian": { about: "One of the oldest recognised cat breeds, known for the long flowing coat, flat face and calm, quiet temperament. That coat mats without daily brushing, and the flattened facial structure can cause breathing and tear-drainage problems worth watching for.", traits: ["Long coat", "Calm", "Daily brushing", "Flat face"] },
  "tabby": { about: "Tabby isn't a breed at all. It's a coat pattern, and it's the most common one in domestic cats. The M-shaped marking on the forehead is its signature, and it comes in classic (swirled), mackerel (striped), spotted and ticked variations across many breeds.", traits: ["A pattern, not a breed", "M on the forehead", "Very common"] },
  "domestic-shorthair": { about: "Not a breed but the term for a mixed-ancestry cat with a short coat, the feline equivalent of a mutt, and the majority of pet cats. The genetic variety tends to make them robust, and personality and colour vary enormously.", traits: ["Mixed ancestry", "Most common cat", "Hardy"] },
};
const breedFacts = (slug, display) => BREED_FACTS[slug] || null;

function normalize(p) {
  const pet = p.pet || {};
  return {
    id: p.id || p.postId || "",
    name: pet.name || p.name || "A floof",
    breed: pet.breed || p.breed || "",
    species: String(p.species || pet.species || "").toLowerCase(),
    img: p.thumbURL || p.imageURL || pet.avatarURL || "",
    caption: String(p.caption || ""),
    hearts: Number(p.hearts || 0),
    likes: Number(p.likes || 0),
    prediction: predictEntry(p),
  };
}

async function pageFeed(onBatch) {
  const PAGE = 100;
  for (let offset = 0; offset < 2000; offset += PAGE) {
    let batch;
    try {
      const r = await fetch(`${API}/feed?limit=${PAGE}&offset=${offset}`, { cf: { cacheTtl: 600 } });
      if (!r.ok) return false;
      batch = await r.json();
    } catch { return false; }
    if (!Array.isArray(batch)) return false;
    if (!batch.length) break;
    const visible = batch.filter(p => (p?.id || p?.postId) && !p.isPrivate && !p.pet?.isPrivate);
    if (onBatch(visible) === false) break;
    if (batch.length < PAGE) break;
  }
  return true;
}

// All pets of a species (up to CAP) + a breed tally for the chip row.
async function fetchSpeciesAll(species) {
  const pets = [], seen = new Set(), breeds = new Map();
  await pageFeed((batch) => {
    for (const p of batch) {
      const n = normalize(p);
      if (n.species !== species || !n.id || !n.img || seen.has(n.id)) continue;
      seen.add(n.id); pets.push(n);
      if (n.breed) { const s = slugify(n.breed); if (s) { const e = breeds.get(s) || { slug: s, label: title1(n.breed), count: 0 }; e.count++; breeds.set(s, e); } }
      if (pets.length >= CAP) return false;
    }
  });
  return { pets, breeds };
}

async function fetchBreedAll(slug) {
  const pets = [], seen = new Set();
  let display = "", species = "";
  const complete = await pageFeed((batch) => {
    for (const p of batch) {
      const n = normalize(p);
      if (!n.breed || slugify(n.breed) !== slug || !n.id || !n.img || seen.has(n.id)) continue;
      seen.add(n.id); pets.push(n);
      if (!display) display = title1(n.breed);
      if (!species) species = n.species;
      if (pets.length >= CAP) return false;
    }
  });
  return { pets, display, species, complete };
}

// Mix for /not-only-paws: non-cat/dog first, then round-robin. Also returns the
// species tally so the page can show "browse by animal" chips.
async function fetchMixAll() {
  const buckets = new Map(), seen = new Set();
  await pageFeed((batch) => {
    for (const p of batch) {
      const n = normalize(p);
      if (!n.id || !n.img || seen.has(n.id)) continue;
      seen.add(n.id);
      const sp = n.species || "other";
      if (!buckets.has(sp)) buckets.set(sp, []);
      buckets.get(sp).push(n);
    }
    if (seen.size >= CAP) return false;
  });
  const speciesTally = [...buckets.entries()].map(([sp, arr]) => ({ sp, count: arr.length }));
  const order = [...buckets.keys()].sort((a, b) =>
    ((a === "cat" || a === "dog") ? 1 : 0) - ((b === "cat" || b === "dog") ? 1 : 0));
  const work = new Map([...buckets].map(([k, v]) => [k, v.slice()]));
  const out = [];
  let added = true;
  while (added && out.length < CAP) {
    added = false;
    for (const sp of order) {
      const arr = work.get(sp);
      if (arr && arr.length) { out.push(arr.shift()); added = true; }
    }
  }
  return { pets: out, speciesTally };
}

function jsonld(c, canonical, pets) {
  const items = pets.slice(0, 30).map((p, i) => ({
    "@type": "ListItem", "position": i + 1,
    "url": `${SITE}/only-floofs/p/${encodeURIComponent(p.id)}`,
    "item": { "@type": "ImageObject", "name": `${p.name}${p.breed ? ` the ${p.breed}` : ""}`, "contentUrl": p.img, "thumbnailUrl": p.img, "creditText": "Only Floofs" },
  }));
  const out = [
    {
      "@context": "https://schema.org", "@type": "CollectionPage", "name": c.h1, "description": c.desc, "url": canonical,
      "isPartOf": { "@type": "MobileApplication", "name": "Only Floofs", "applicationCategory": "PhotoApplication", "operatingSystem": ["iOS", "Android"], "installUrl": [APPSTORE, PLAY], "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" }, "author": { "@type": "Person", "name": "Paul Fordham" }, "creator": { "@type": "Person", "name": "Paul Fordham" }, "publisher": { "@type": "Organization", "name": "dumhawk", "url": SITE, "founder": { "@type": "Person", "name": "Paul Fordham" } } },
      "mainEntity": { "@type": "ItemList", "numberOfItems": items.length, "itemListElement": items },
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Only Floofs", "item": `${SITE}/only-floofs/` },
        { "@type": "ListItem", "position": 2, "name": c.h1, "item": canonical },
      ],
    },
  ];
  if (c.faqs && c.faqs.length) out.push({ "@context": "https://schema.org", "@type": "FAQPage", "mainEntity": c.faqs.map((f) => ({ "@type": "Question", "name": f.q, "acceptedAnswer": { "@type": "Answer", "text": f.a } })) });
  return out;
}

// allPets = full fetched list; this slices to the requested page and renders.
function buildPage(c, allPets, opts = {}) {
  const page = Math.max(1, parseInt(opts.page, 10) || 1);
  const start = (page - 1) * PER;
  const pets = allPets.slice(start, start + PER);
  const hasPrev = page > 1;
  const hasNext = allPets.length > page * PER;
  const pageUrl = (n) => `${c.path}${n > 1 ? `?page=${n}` : ""}`;
  const canonical = `${SITE}${pageUrl(page)}`;
  const robots = opts.robots || "index,follow";

  const tiles = pets.map((p) => {
    const kind = p.breed ? `${p.breed} ` : (p.species ? `${p.species} ` : "");
    const alt = `Cute ${kind}named ${p.name}`;
    return `<a class="tile" href="/only-floofs/p/${esc(encodeURIComponent(p.id))}" title="${esc(p.name)}${p.breed ? esc(` the ${p.breed}`) : ""}">
      <img loading="lazy" src="${esc(p.img)}" alt="${esc(alt)}" width="300" height="300" data-pin-description="${esc(alt)} on Only Floofs">
      <span class="cap"><b>${esc(p.name)}</b>${p.breed ? `<i>${esc(p.breed)}</i>` : ""}</span></a>`;
  }).join("");
  const grid = pets.length ? `<div class="grid">${tiles}</div>` : `<p class="empty">Fresh ${c.oneLabel} pics are loading. Check back in a moment, or get the app to see them all.</p>`;

  const chips = (opts.chips && opts.chips.length)
    ? `<nav class="chips" aria-label="${esc(opts.chipsLabel || "Browse")}"><span class="chips-h">${esc(opts.chipsLabel || "Browse")}:</span>${
        opts.chips.map((ch) => `<a href="${esc(ch.path)}">${esc(ch.label)}</a>`).join("")}</nav>`
    : "";

  const pager = (hasPrev || hasNext) ? `<nav class="pager" aria-label="Pagination">${
      hasPrev ? `<a rel="prev" href="${esc(pageUrl(page - 1))}">← Newer</a>` : "<span></span>"}${
      hasNext ? `<a rel="next" href="${esc(pageUrl(page + 1))}">More cute ${esc(c.oneLabel)} pictures →</a>` : "<span></span>"}</nav>` : "";

  const relNav = c.related.map((r) => `<a href="${r.path}">${esc(r.label)}</a>`).join(" · ");
  const faq = (c.faqs && c.faqs.length) ? `<section class="faq"><h2>FAQ</h2>${c.faqs.map((f) => `<div class="qa"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join("")}</section>` : "";

  // Real breed information: the one block of text on this page that exists nowhere
  // else on the site. Rendered ABOVE the FAQ because it's the thing a searcher who
  // typed "<breed> pictures" actually wants alongside the photos.
  const about = c.facts ? `<section class="breedinfo">
    <h2>About the ${esc(c.aboutLabel || c.oneLabel)}</h2>
    <p>${esc(c.facts.about)}</p>
    ${c.facts.traits && c.facts.traits.length ? `<div class="traits">${c.facts.traits.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
  </section>` : "";
  const ld = jsonld(c, canonical, pets);
  const install = discovery("gallery", pets.length > 1);
  const heading = page > 1 ? `${c.h1} · page ${page}` : c.h1;
  const game = page === 1 && [COPY.cat, COPY.dog, COPY.onlypaws].includes(c)
    ? prediction(pets, discovery("predict", false).footer)
    : null;

  return new Response(`<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${SITE}/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${ICON}">
<title>${esc(page > 1 ? `${c.title} (page ${page})` : c.title)}</title>
<meta name="description" content="${esc(c.desc)}">
<meta name="author" content="Paul Fordham">
<meta name="keywords" content="${esc(c.kw)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${esc(canonical)}">\n<meta name="p:domain_verify" content="d3874ef349369f6d50994ee63caf7025"/>
${hasPrev ? `<link rel="prev" href="${esc(SITE + pageUrl(page - 1))}">` : ""}${hasNext ? `<link rel="next" href="${esc(SITE + pageUrl(page + 1))}">` : ""}
<meta name="apple-itunes-app" content="app-id=${APP_ID}, app-clip-bundle-id=com.onlyfloofs.app.Clip">
<meta property="og:site_name" content="Only Floofs"><meta property="og:title" content="${esc(c.h1)} on Only Floofs"><meta property="og:description" content="${esc(c.desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${esc(canonical)}">${pets[0] ? `<meta property="og:image" content="${esc(pets[0].img)}"><meta property="og:image:alt" content="${esc(`Cute ${pets[0].breed || pets[0].species || "pet"} named ${pets[0].name}`)}">` : ""}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(c.h1)} on Only Floofs"><meta name="twitter:description" content="${esc(c.desc)}">${pets[0] ? `<meta name="twitter:image" content="${esc(pets[0].img)}">` : ""}
<script type="application/ld+json">${ldJson(ld)}</script>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#f2f2f7;background:radial-gradient(1100px 600px at 50% -10%,rgba(219,62,177,.20),transparent 60%),radial-gradient(900px 520px at 50% 2%,rgba(65,182,230,.12),transparent 55%),#0b0b0f;min-height:100vh}
.wrap{max-width:1040px;margin:0 auto;padding:26px 20px 60px}
header{display:flex;align-items:center;gap:10px;margin-bottom:22px}header img{width:34px;height:34px;border-radius:9px}header a{color:#fff;font-weight:800;text-decoration:none;font-size:17px}
h1{font-size:34px;line-height:1.15;letter-spacing:-.02em;margin:6px 0 10px}.lead{color:#c9c6d4;max-width:760px;margin:0 0 18px}
${discoveryCSS}
${game?.css || ""}
.nav{color:#9a93ad;font-size:14px}.nav a,footer a,.qa a,.pager a,.chips a{color:#b9a3ff;text-decoration:none}
.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0 18px}
.chips-h{color:#9a93ad;font-size:13px;margin-right:2px}
.chips a{background:#15151b;border:1px solid rgba(255,255,255,.08);padding:5px 11px;border-radius:999px;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:18px 0}
.tile{position:relative;display:block;border-radius:16px;overflow:hidden;background:#15151b;border:1px solid rgba(255,255,255,.06);aspect-ratio:1/1}
.tile img{width:100%;height:100%;object-fit:cover;display:block}
.cap{position:absolute;left:0;right:0;bottom:0;padding:20px 10px 8px;background:linear-gradient(transparent,rgba(0,0,0,.8));display:flex;flex-direction:column;gap:1px}.cap b{font-size:13px;color:#fff}.cap i{font-size:11px;color:#cfc9da;font-style:normal}
.pager{display:flex;justify-content:space-between;gap:12px;margin:6px 0 8px;font-size:14px}
.blurb{color:#c9c6d4;max-width:760px;margin:18px 0}.empty{color:#c9c6d4}
.breedinfo{max-width:760px;margin:26px 0 0;border-top:1px solid rgba(255,255,255,.07);padding-top:18px}
.breedinfo h2{font-size:20px;margin:0 0 10px}
.breedinfo p{margin:0;color:#c9c6d4}
.traits{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.traits span{background:#15151b;border:1px solid rgba(255,255,255,.08);color:#cfc9da;padding:4px 10px;border-radius:999px;font-size:12.5px}
.faq{max-width:760px;margin:26px 0 0}.faq h2{font-size:20px;margin:0 0 10px}.qa{border-top:1px solid rgba(255,255,255,.07);padding:14px 0}.qa h3{font-size:15px;margin:0 0 4px;color:#fff}.qa p{margin:0;color:#c9c6d4;font-size:14px}
footer{margin-top:30px;color:#7d7790;font-size:13px;border-top:1px solid rgba(255,255,255,.07);padding-top:16px}
</style></head><body><div class="wrap">
<header><img src="${ICON}" alt=""><a href="/only-floofs/">Only Floofs</a></header>
<h1>${esc(heading)} ${c.emoji}</h1>
<p class="lead">${esc(c.lead)}</p>
${game?.html || ""}
${chips}
<div class="cta">${install.controls}<span class="nav">Also here: ${relNav}</span></div>
${grid}
${pager}
<p class="blurb">${esc(c.blurb)}</p>
${about}
${faq}
<footer>${esc(c.h1)} on <a href="/only-floofs/">Only Floofs</a>, the home of the internet's cutest pets. Also see ${relNav}. New photos every day. Join the community at <a href="https://www.reddit.com/r/onlyfloofs/" rel="noopener">r/onlyfloofs</a>. ${install.footer}.</footer>
${discoveryScript}
${game?.script || ""}
<script async defer data-pin-hover="true" src="https://assets.pinterest.com/js/pinit.js"></script>
</div></body></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600, s-maxage=3600" } });
}

const pageOf = (request) => {
  try { return parseInt(new URL(request.url).searchParams.get("page"), 10) || 1; } catch { return 1; }
};

export async function render(key, request) {
  const c = COPY[key];
  if (!c) return new Response("Not found", { status: 404 });
  const page = pageOf(request);
  if (c.mix) {
    let { pets, speciesTally } = await fetchMixAll();
    if (c.filterKind) pets = applyFilter(pets, c.filterKind);
    const chips = speciesTally
      .filter((t) => t.sp !== "cat" && t.sp !== "dog" && t.sp !== "other" && t.count >= 3)
      .sort((a, b) => b.count - a.count).slice(0, 12)
      .map((t) => ({ path: `/only-floofs/animals/${slugify(t.sp)}`, label: plural(title1(t.sp)) }));
    return buildPage(c, pets, { page, chips, chipsLabel: "Browse by animal" });
  }
  let { pets, breeds } = await fetchSpeciesAll(c.species);
  if (c.filterKind) pets = applyFilter(pets, c.filterKind);
  const chips = c.showBreeds
    ? [...breeds.values()].filter((b) => b.count >= 2).sort((a, b) => b.count - a.count).slice(0, 14)
        .map((b) => ({ path: `/only-floofs/breed/${b.slug}`, label: b.label }))
    : [];
  return buildPage(c, pets, { page, chips, chipsLabel: "Popular breeds" });
}

// Keep genuine missing pages out of search. A feed failure is temporary.
function galleryUnavailable(temporary = false) {
  const title = temporary ? "This gallery couldn’t load" : "This gallery has no public photos";
  const description = temporary ? "Please try again in a minute." : "See today’s featured pet or pick another gallery.";
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
  if (temporary) headers["retry-after"] = "60";
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + title + ' · Only Floofs</title>' +
    '<style>body{font:18px/1.55 system-ui,sans-serif;margin:10vh auto;padding:22px;max-width:540px;background:#100e1d;color:#faf8ff}' +
    'h1{line-height:1.12}a{color:#dfc5ff;display:inline-block;padding:10px 15px 10px 0;font-weight:750}</style></head><body>' +
    '<main><a href="/only-floofs/">Only Floofs</a><h1>' + title + '</h1><p>' + description + '</p>' +
    '<a href="/only-floofs/pet-of-the-day">Pet of the Day</a> <a href="/only-floofs/cats">Cats</a> ' +
    '<a href="/only-floofs/dogs">Dogs</a> <a href="/not-only-paws">Other pets</a></main></body></html>',
    { status: temporary ? 503 : 404, headers });
}

// /only-floofs/breed/{slug}
export async function renderBreed(slugParam, request) {
  const slug = slugify(slugParam || "");
  if (!slug) return new Response("Not found", { status: 404 });
  const { pets, display, species, complete } = await fetchBreedAll(slug);
  if (!pets.length) return galleryUnavailable(!complete);
  const sp = (species === "cat") ? "cat" : "dog";
  const facts = breedFacts(slug, display);
  // The first sentence of the real breed write-up makes the meta description unique
  // per breed instead of the same "Cute {X} pictures" template on every page.
  const firstSentence = facts ? (facts.about.match(/^.*?[.!?](?=\s|$)/) || [facts.about])[0].trim() : "";
  const c = {
    path: `/only-floofs/breed/${slug}`, emoji: sp === "cat" ? "🐱" : "🐶", oneLabel: display.toLowerCase(),
    aboutLabel: display, facts,
    title: `Cute ${display} Pictures · ${display} photos on Only Floofs`, h1: `Cute ${display} pictures`,
    lead: facts
      ? `${firstSentence} Below are real ${display}s shared by their owners on Only Floofs, updated as new ones are posted.`
      : `Real ${display}s, shared by their owners on Only Floofs and updated as new ones are posted. Every photo passed moderation, so it's all genuine ${display} cuteness, with thousands more pets in the free app.`,
    desc: facts
      ? `${firstSentence} See real ${display} pictures shared by their owners on Only Floofs.`
      : `Cute ${display} pictures on Only Floofs. Real ${display}s shared by their owners, updated regularly. Heart your favorites and make your own ${display} famous.`,
    kw: `cute ${display.toLowerCase()}, ${display.toLowerCase()} pictures, ${display.toLowerCase()} photos, cute ${sp}s, ${sp} pics, only floofs`,
    blurb: `Every ${display} here belongs to a real owner who shares it on Only Floofs. Tap any one to meet it, or post your own ${display} and watch the hearts roll in.`,
    related: [{ path: `/only-floofs/${sp}s`, label: `more cute ${sp}s` }, { path: "/not-only-paws", label: "reptiles, birds & more" }],
    faqs: [
      // Lead the FAQ with the real question people actually search ("what is a X like")
      // and answer it with real information, not a pitch.
      ...(facts ? [{ q: `What is a ${display} like?`, a: facts.about }] : []),
      { q: `Where can I find cute ${display} pictures?`, a: `Right here. This page collects real ${display}s shared by their owners on Only Floofs, and there are thousands more pets in the free app.` },
      { q: `Are these real ${display}s?`, a: `Yes. Every photo is posted by the pet's owner and passes automatic moderation before it appears.` },
      { q: `Can I add my ${display}?`, a: `Yes, and it's free. Post your ${display} in the Only Floofs app and it can collect hearts and climb the leaderboards.` },
    ],
  };
  return buildPage(c, pets, { page: pageOf(request), robots: pets.length < 3 ? "noindex,follow" : "index,follow" });
}

// /only-floofs/animals/{species} — any non-cat/dog animal category.
export async function renderSpecies(speciesParam, request) {
  const slug = slugify(speciesParam || "");
  if (!slug) return new Response("Not found", { status: 404 });
  // match on the slug of the post's species value
  const pets = [], seen = new Set();
  let display = "";
  const complete = await pageFeed((batch) => {
    for (const p of batch) {
      const n = normalize(p);
      if (!n.species || slugify(n.species) !== slug || !n.id || !n.img || seen.has(n.id)) continue;
      seen.add(n.id); pets.push(n);
      if (!display) display = title1(n.species);
      if (pets.length >= CAP) return false;
    }
  });
  if (!pets.length) return galleryUnavailable(!complete);
  const one = display.toLowerCase(), many = plural(one);
  const c = {
    path: `/only-floofs/animals/${slug}`, emoji: "🐾", oneLabel: one,
    title: `Cute ${plural(display)} · ${many} on Only Floofs`, h1: `Cute ${many}`,
    lead: `It's not only paws: meet the ${many} of Only Floofs. Real ${many} shared by their owners and updated as new ones are posted, with thousands of pets of every kind in the free app.`,
    desc: `Cute ${many} on Only Floofs. Real ${many} shared by their owners. It's not only paws, every animal is welcome.`,
    kw: `cute ${many}, ${many}, ${one} pictures, cute pets, not only paws, only floofs`,
    blurb: `Proof that it's not only paws. Every ${one} here belongs to a real owner on Only Floofs. Tap any one to meet it, or post your own.`,
    related: [{ path: "/not-only-paws", label: "every animal" }, { path: "/only-floofs/cats", label: "cute cats" }, { path: "/only-floofs/dogs", label: "cute dogs" }],
    faqs: [
      { q: `Where can I find cute ${many}?`, a: `Right here. Only Floofs isn't only paws, this page collects real ${many} shared by their owners, with more in the free app.` },
      { q: `Are these real ${many}?`, a: `Yes. Every photo is owner-submitted and passes moderation before it appears.` },
      { q: `Can I post my ${one}?`, a: `Yes, and it's free. Any animal is welcome in the Only Floofs app.` },
    ],
  };
  return buildPage(c, pets, { page: pageOf(request), robots: pets.length < 3 ? "noindex,follow" : "index,follow" });
}

// /only-floofs/in/{slug} — pets from one place (city, state, or country), built
// from the same places index that powers the app's Explore location filter.
// Thin places (< 3 photos) noindex; unknown places 404. The wire param for a
// state is "region", matching the app clients.
export async function renderPlace(slugParam, request) {
  const slug = slugify(slugParam);
  if (!slug) return new Response("Not found", { status: 404 });
  let places = [];
  try {
    const r = await fetch(`${API}/leaderboards?index=1`, { cf: { cacheTtl: 3600 } });
    if (r.ok) places = (await r.json()).places || [];
  } catch {}
  const place = places.find((p) => slugify(p.name) === slug);
  if (!place) return new Response("Not found", { status: 404 });

  const param = place.kind === "city" ? "city" : place.kind === "state" ? "region" : "country";
  const pets = [], seen = new Set();
  const PAGE = 100;
  for (let offset = 0; offset < CAP; offset += PAGE) {
    let batch;
    try {
      const r = await fetch(`${API}/feed?limit=${PAGE}&offset=${offset}&${param}=${encodeURIComponent(place.name)}`, { cf: { cacheTtl: 600 } });
      if (!r.ok) break;
      batch = await r.json();
    } catch { break; }
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const p of batch) {
      const n = normalize(p);
      if (!n.id || !n.img || seen.has(n.id)) continue;
      seen.add(n.id); pets.push(n);
    }
    if (batch.length < PAGE || pets.length >= CAP) break;
  }

  const display = place.name;
  const c = {
    path: `/only-floofs/in/${slug}`,
    title: `Cute Pets in ${display} · cats & dogs near you on Only Floofs`,
    h1: `Cute pets in ${display}`, emoji: "📍", oneLabel: `${display} pet`,
    desc: `The cutest cats, dogs, and floofs posted from ${display} on Only Floofs. Local leaderboards crown the cutest pets near you.`,
    kw: `cute pets ${display}, cute dogs ${display}, cute cats ${display}, ${display} pets, pet photos ${display}`,
    lead: `Real pets posted from ${display}. Every one competes on the app's local leaderboards, so the cutest floof in town gets the crown it deserves.`,
    blurb: `Live in ${display}? Post your pet in the free Only Floofs app and represent your city on the local charts.`,
    faqs: [
      { q: `How do I see more pets from ${display}?`, a: `The free Only Floofs app has a location filter and city leaderboards, so you can browse and vote on floofs from ${display} and anywhere else.` },
    ],
    related: [
      { path: "/only-floofs/cats", label: "Cute cats" },
      { path: "/only-floofs/dogs", label: "Cute dogs" },
      { path: "/only-floofs/top-floofs", label: "Top Floofs" },
      { path: "/only-floofs/", label: "Only Floofs" },
    ],
  };
  const page = pageOf(request);
  return buildPage(c, pets, { page, robots: pets.length < 3 ? "noindex,follow" : "index,follow" });
}
