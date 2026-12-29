// Older Shorts already link to Quick Play. Never turn a shared invitation
// or an unrelated campaign into an app promotion.
function derbyShortMode(params) {
  if (params.get('utm_source') !== 'youtube_shorts' || params.get('utm_medium') !== 'short' ||
      [...params].length !== 3) return null;
  switch (params.get('utm_campaign')) {
    case 'v01_asmr_pick_critter': return 'pick';
    case 'v04_sumo_knockouts_9x16': return 'sumo';
    default: return null;
  }
}

// Keep the app's deep link inside referrer. Only fixed campaign pairs may
// also appear on the listing URL. No storage, callbacks or analytics requests.
function derbyPlayUrl(ref, entry) {
  const link = new URL('https://play.google.com/store/apps/details?id=com.critterderby.app');
  const source = ref.get('utm_source');
  const medium = ref.get('utm_medium');
  // The directory publishes just these two fields and drops the submitted ice challenge.
  // Keep explicit campaigns, challenges and deferred app invitations on their own routes.
  if (source === 'just1more.games' && medium === 'referral' &&
      ref.get('utm_campaign') === 'instant_race_v2' && location.pathname === '/critter-derby/play/') {
    const params = new URLSearchParams(location.search);
    if ([...params].length === 2 && params.get('utm_source') === source &&
        params.get('utm_medium') === medium) {
      ref = new URLSearchParams(ref);
      ref.set('utm_campaign', 'derby_just1more_v2');
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) link.searchParams.set(key, ref.get(key));
      link.searchParams.set('referrer', ref.toString());
      return link.href;
    }
  }
  const campaign = ref.get('utm_campaign');
  const campaigns = new Map([
    ['web_home', ['derby_home_v1']],
    ['dumhawk', ['glacier_24s_v1', 'derby_glacier_v2', 'derby_practice_v1', 'derby_catalog', 'derby_guide',
      ...['de','es','fr','ja','ko','nl','pt_br','zh_cn','zh_tw'].map(code => 'derby_locale_' + code + '_v1')]],
    ['playable', ['instant_race', 'instant_race_v2']],
    ['derby_friend', ['beat_my_time_v1', 'beat_my_time_v2', 'derby_replay_v1']],
    ['ice', ['derby_ice_v1', 'derby_ice_v2']],
    ['cup', ['derby_cup_v1', 'derby_cup_v2']],
    ['stream_guide', ['derby_stream_v1']],
    ['stream_chat', ['derby_chat_v1', 'derby_viewer_v1']],
    ['just1more', ['derby_just1more_v1']],
    ['foundplay', ['derby_foundplay_v1']],
    ['indieradar', ['derby_indieradar_v1']],
    ['youtube', ['derby_profile']],
    ['room_join', ['derby_room_v1']],
    ['friend_ref', ['derby_invite_v1']],
    ['club_invite', ['derby_club_v1']],
    ['custom_track', ['derby_track_v1']],
    ['ghost_challenge', ['derby_ghost_v1']],
    ['sticker_gift', ['derby_gift_v1']],
    ['web_settle_it', ['derby_settle_v1']],
    ['twitch', ['derby_host_v1']]
  ]);
  const clip = entry && derbyShortMode(entry) && source === 'youtube_shorts' &&
    campaign === entry.get('utm_campaign') && medium === 'short';
  if (clip || (campaigns.get(source) || []).includes(campaign)) {
    link.searchParams.set('utm_source', source);
    if (clip || ['organic', 'referral', 'social'].includes(medium)) link.searchParams.set('utm_medium', medium);
    link.searchParams.set('utm_campaign', campaign);
  }
  link.searchParams.set('referrer', ref.toString());
  return link.href;
}

// On the game and translated pages this script is deferred. Use the final
// link after the inline code has applied language, challenge and invite data.
for (const anchor of document.querySelectorAll('a[data-store], a#playStoreLink')) {
  const url = new URL(anchor.href);
  const referrer = url.searchParams.get('referrer');
  if (referrer && url.origin === 'https://play.google.com' &&
      url.pathname === '/store/apps/details' && url.searchParams.get('id') === 'com.critterderby.app') {
    anchor.href = derbyPlayUrl(new URLSearchParams(referrer));
  }
}
