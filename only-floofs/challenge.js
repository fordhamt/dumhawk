// Entry prompts follow the three-day opening dates for the all-species challenge.
// When the verified schedule runs out, show evergreen instructions and defer to the app.
(() => {
  'use strict';
  const day = 86400000;
  const first = Date.UTC(2026, 11, 27);
  const sideEye = ['Side-eye specialists', 'The look you get when you say “bath” instead of “walk.”'];
  const mud = ['Muddy paws', 'Look for the photo you took just before you cleaned the floor.'];
  const rounds = [
    sideEye, mud,
    ['Sock thief', 'Somewhere in your camera roll is the reason none of your socks match.'],
    ['Adventure buddies', 'Two sets of paws on the trail? One little face peeking out of a backpack?'],
    ['Fetch champions', 'The best part might be the victory lap with the ball.'],
    ['Grumpy mornings', 'Find the face that says five more minutes.'],
    ['Kitten eyes', 'Any species can pull off that wide-eyed, innocent look.'],
    ['Snoot boop', 'Pick the close-up where the nose took over the whole frame.'],
    ['Garden explorers', 'Look for the little head poking out from behind the leaves.'],
    ['Nap time', 'Which sleeping position made you wonder where the rest of your pet went?'],
    ['Majestic floof', 'Every pet has a portrait that belongs above a fireplace.'],
    ['Cozy corners', 'Find the spot your pet claimed as soon as you made it comfortable.'],
    sideEye, mud,
    ['Guilty look', 'The evidence is on the floor. The suspect would like a treat.']
  ];
  const byId = id => document.getElementById(id);
  const enter = byId('enter-mode'), vote = byId('vote-mode');
  // The Android app claims the home path. A separate web path keeps the
  // prompt visible even when a messenger drops the fragment.
  const sharePath = '/only-floofs/photo-challenge/';
  const shareUrl = 'https://dumhawk.com' + sharePath;
  const friend = () => location.hash === '#challenge-friend' ||
    (location.pathname === sharePath || location.pathname === sharePath.slice(0, -1));
  const isOwner = () => location.hash === '#challenge' || (friend() && location.hash !== '#vote');
  let timer;

  function prompt() {
    clearTimeout(timer);
    if (!isOwner()) return;
    const now = Date.now();
    const i = Math.floor((now - first) / (day * 3));
    const row = rounds[i];
    const deadline = byId('round-end');
    byId('round-name').textContent = row ? row[0] : 'Pick your best photo';
    byId('round-idea').textContent = row ? row[1] : 'Check the current themes and closing time in the app.';
    deadline.hidden = !row;
    if (row) {
      const end = first + (i + 1) * day * 3;
      deadline.textContent = 'Scheduled to close ' + new Date(end).toLocaleString(undefined,
        {month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'});
      timer = setTimeout(prompt, end - now + 50);
    }
  }

  // Capture the links after the existing attribution script has applied incoming codes.
  // Preserve referrals and the dedicated editorial and YouTube campaigns in either view.
  function start() {
    const links = Array.from(document.querySelectorAll('a.appstore, .band a[href*="apps.apple.com/"], .band a[href*="play.google.com/"]'),
      a => [a,a.href]);
    function render() {
      const owner = isOwner();
      vote.setAttribute('aria-pressed', String(!owner));
      enter.setAttribute('aria-pressed', String(owner));
      byId('owner-intro').hidden = byId('round-invite').hidden = !owner;
      byId('vote-intro').hidden = owner;
      byId('round-status').textContent = '';
      byId('round-link').hidden = true;
      const campaign = friend() ? 'of_theme_friend' : 'of_theme';
      for (const [a,original] of links) {
        const url = new URL(original);
        const q = url.searchParams;
        if (owner && q.get('ct') === 'of_landing') q.set('ct',campaign);
        if (owner && q.get('utm_campaign') === 'of_landing') {
          const referrer = new URLSearchParams(q.get('referrer'));
          if (!referrer.has('ref') && referrer.get('utm_campaign') === 'of_landing') {
            q.set('utm_campaign',campaign);
            referrer.set('utm_campaign',campaign);
            q.set('referrer',referrer.toString());
          }
        }
        a.href = url.href;
      }
      prompt();
    }
    vote.addEventListener('click', () => { if (isOwner()) location.hash = '#vote'; });
    enter.addEventListener('click', () => { if (!isOwner()) location.hash = '#challenge'; });
    window.addEventListener('hashchange',render);
    window.addEventListener('pageshow',prompt);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) prompt(); });
    byId('copy-round').addEventListener('click', async () => {
      const message = byId('round-status'), field = byId('round-link');
      field.hidden = true;
      try {
        await navigator.clipboard.writeText(shareUrl);
        message.textContent = 'Copied. Your friend will see the current challenge.';
      } catch {
        if (!isOwner()) return;
        message.textContent = 'Select and copy this link.';
        field.value = shareUrl;
        field.hidden = false;
        field.focus();
        field.select();
      }
    });
    render();
    document.querySelector('.audience').hidden = false;
  }
  // Registered after the referral handler, even on a cached load.
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
