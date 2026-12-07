const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { loadTs } = require('./load-ts.cjs');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// Deterministic hook/effect fixture for exercising production screen callbacks.
// This is mocked React interaction verification, not a browser or DOM test.
function screen(file, name, client, mocks = {}, props = {}, globals = {}) {
  const slots = [], pending = [];
  let index = 0;
  const hooks = { ...React,
    useState(initial) {
      const position = index++;
      if (!(position in slots)) slots[position] = initial;
      return [slots[position], value => { slots[position] = typeof value === 'function' ? value(slots[position]) : value; }];
    },
    useRef(initial) { const position = index++; return slots[position] ||= { current: initial }; },
    useMemo(compute) { index++; return compute(); },
    useCallback(callback, deps) {
      const position = index++, previous = slots[position];
      if (!previous || deps.some((value, i) => value !== previous.deps[i])) slots[position] = { callback, deps };
      return slots[position].callback;
    },
    useId() { return `test-id-${index++}`; },
    useEffect(effect, deps) {
      const position = index++, previous = slots[position];
      if (!previous || deps.some((value, i) => value !== previous[i])) { pending.push(effect); slots[position] = deps; }
    },
  };
  const component = loadTs(file, {
    react: hooks,
    'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
    'next/navigation': { useRouter: () => ({}) },
    '@/components/ui/simple': {
      PageHeader: ({ title, children }) => React.createElement('header', null, title, children),
      Avatar: () => null,
      Chips: ({ items }) => React.createElement('span', null, items.map(item => item.name).join(', ')),
      MoreMenu: ({ children }) => React.createElement('div', null, children),
      Empty: ({ title, children }) => React.createElement('section', null, title, children),
    },
    '@/components/safety/safety-actions': { SafetyActions: () => null },
    '@/components/demo/ui': { Badge: ({ children }) => React.createElement('span', null, children) },
    '@/lib/discovery/client': client,
    ...mocks,
  }, { Error, URLSearchParams, ...globals })[name];
  let tree;
  const render = () => { index = 0; tree = component(props); return renderToStaticMarkup(tree); };
  function elements(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(elements);
    return [node, ...elements(node.props?.children)];
  }
  return { render, elements: () => elements(tree),
    find: predicate => elements(tree).find(predicate),
    async settle({ replayEffects = false } = {}) {
      while (pending.length) {
        const effect = pending.shift();
        const cleanup = effect();
        if (replayEffects) {
          cleanup?.();
          effect();
        }
      }
      await new Promise(resolve => setImmediate(resolve));
      return render();
    },
  };
}
class PublicApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const empty = reason => ({ data: [], meta: { next_cursor: null, reason } });
const { withSkillChoices } = loadTs('frontend/src/lib/discovery/client.ts');

test('signup advertises the free time credit and the account labels the grant', async () => {
  const signup = screen('frontend/src/components/auth/signup-screen.tsx', 'SignupScreen', {}, {
    './auth-frame': { AuthFrame: ({ children }) => React.createElement('main', null, children) },
    '@/lib/auth/actions': {},
  });
  assert.match(signup.render(), /Verify your email to receive one 60-minute Starter credit\./);

  const credits = screen('frontend/src/components/credits/credits.tsx', 'CreditsCard', {
    loadCredits: async () => ({ data: { available: 60, reserved: 0, awaiting: 0, activity: [
      { session_id: id(1), minutes: 60, skill: 'Starter credit', entry_type: 'starter', created_at: '2026-12-02T12:00:00Z' },
    ] } }),
  });
  credits.render();
  const html = await credits.settle();
  assert.match(html, /<dt>Available<\/dt><dd>1 credit<\/dd>/);
  assert.match(html, /Starter credit · 1 credit/);
});

for (const [component, folder, loadingText, emptyText] of [
  ['Messages', 'messages', /Loading…/, /No conversations yet/],
  ['Matches', 'matches', /Loading matches/, /No matches yet/],
]) {
  test(`${component} ignores a canceled request when the replacement is empty`, async () => {
    let requests = 0;
    const view = screen(`frontend/src/components/${folder}/${folder}.tsx`, component, {
      loadSessions: async () => ({ data: [] }),
      loadMatches(signal) {
        if (++requests > 1) return Promise.resolve({ data: [] });
        return new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Fetch is aborted')), { once: true });
        });
      },
    });
    assert.match(view.render(), loadingText);
    const html = await view.settle({ replayEffects: true });
    assert.equal(requests, 2);
    assert.match(html, emptyText);
    assert.doesNotMatch(html, /Fetch is aborted|role="alert"/);
  });
}

test('discovery screen renders loading, onboarding, true empty, provider errors and auth recovery without demo fallback', async () => {
  for (const [result, error, expected] of [
    [empty('PROFILE_REQUIRED'), null, 'Tell people a bit about you first'],
    [empty('SKILLS_REQUIRED'), null, 'Add a skill to learn or teach'],
    [empty(null), null, 'No new people right now'],
    [null, new PublicApiError(503, 'DISCOVERY_UNAVAILABLE', 'Service unavailable'), 'Service unavailable'],
    [null, new PublicApiError(401, 'UNAUTHORIZED', 'Sign in to continue.'), 'Sign in again'],
    [null, new PublicApiError(403, 'MFA_REQUIRED', 'Complete verification.'), 'Verify sign-in'],
  ]) {
    const view = screen('frontend/src/components/discover/discovery.tsx', 'Discovery', { PublicApiError,
      loadDiscovery: async () => { if (error) throw error; return result; },
      loadPublicOnboarding: async () => ({ catalog: [], selections: [] }),
      loadPendingInterests: async () => ({ data: [] }),
    });
    assert.match(view.render(), /Finding people/);
    const html = await view.settle();
    assert.ok(html.includes(expected));
    assert.doesNotMatch(html, /Maya|fictional|predefined|Start a demo conversation/i);
    if (result?.meta.reason) assert.match(html, /href="\/onboarding"/);
  }
});

test('discovery screen retries and appends real pages, preserving loaded results on a load-more failure', async () => {
  const candidate = n => ({ id: id(n), display_name: 'Real member ' + n, bio: 'Saved public bio', meeting_preference: null,
    recommendation_type: 'reciprocal', recommendation_reason: 'Can exchange Python and Guitar.', preference_compatible: true, reciprocal_skill_count: 2,
    teaches: [], learns: [], compatibility: { you_can_learn: [], you_can_teach: [] } });
  let fail = true;
  const cursors = [];
  const view = screen('frontend/src/components/discover/discovery.tsx', 'Discovery', { PublicApiError,
    loadDiscovery: async cursor => {
      cursors.push(cursor);
      if (cursor && fail) throw new PublicApiError(503, 'DISCOVERY_UNAVAILABLE', 'Temporary failure');
      return { data: [candidate(cursor ? 3 : 2)], meta: { next_cursor: cursor ? null : 'opaque-next', reason: null } };
    },
    loadPublicOnboarding: async () => ({ catalog: [], selections: [] }),
    loadPendingInterests: async () => ({ data: [] }),
  });
  view.render(); assert.match(await view.settle(), /Real member 2/);
  const button = label => view.find(node => node.type === 'button' && node.props.children === label);
  button('Show more people').props.onClick();
  let html = await view.settle();
  assert.match(html, /Temporary failure/); assert.match(html, /Real member 2/);
  fail = false; button('Try again').props.onClick();
  html = await view.settle();
  assert.match(html, /Real member 2/); assert.match(html, /Real member 3/); assert.doesNotMatch(html, /Show more people/);
  assert.deepEqual(cursors, [null, 'opaque-next', 'opaque-next']);
});

test('Discover shows browse cards before onboarding and submits a new member search', async () => {
  const requests = [];
  const view = screen('frontend/src/components/discover/discovery.tsx', 'Discovery', { PublicApiError,
    loadDiscovery: async (cursor, signal, { browse, search }) => {
      requests.push({ cursor, browse, search });
      return {
        data: search ? [] : [{
          id: id(2), display_name: 'Avery', bio: '', teaches: [{ id: id(3), name: 'Ceramics' }], learns: [],
          compatibility: { you_can_learn: [], you_can_teach: [] },
        }],
        meta: { reason: 'PROFILE_REQUIRED', next_cursor: null },
      };
    },
    loadPublicOnboarding: async () => ({ catalog: [], selections: [] }),
    loadPendingInterests: async () => ({ data: [] }),
  });
  view.render();
  const initial = await view.settle();
  assert.match(initial, /More people/);
  assert.match(initial, /Avery/);
  assert.match(initial, /Ceramics/);
  assert.doesNotMatch(initial, />Interested</);
  view.find(node => node.type === 'input' && node.props.type === 'search').props.onChange({ target: { value: ' Guitar ' } });
  view.render();
  view.find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.doesNotMatch(view.render(), /Avery/);
  assert.match(await view.settle(), /No one matches that yet/);
  assert.deepEqual(requests, [
    { cursor: null, browse: true, search: '' },
    { cursor: null, browse: true, search: 'Guitar' },
  ]);
});

test('public onboarding lets a learner publish without inventing a teaching skill and reports partial-save retry', async () => {
  const saved = [];
  let fail = true;
  const view = screen('frontend/src/components/discover/public-onboarding.tsx', 'PublicOnboarding', { PublicApiError, withSkillChoices,
    loadPublicOnboarding: async () => ({ profile: null, catalog: [{ id: id(101), name: 'Python' }, { id: id(102), name: 'Guitar' }], selections: [] }),
    savePublicOnboarding: async (profile, selections) => { saved.push({ profile, selections }); if (fail) throw new PublicApiError(503, 'DISCOVERY_UNAVAILABLE', 'Temporary failure'); },
  });
  assert.match(view.render(), /Loading your profile/);
  assert.match(await view.settle(), /Add at least one skill to learn or teach/);
  const input = () => view.find(node => node.type === 'input');
  assert.equal(input().props.value, '');
  input().props.onChange({ target: { value: 'Explicit public name' } }); view.render();
  let form = view.find(node => node.type === 'form');
  await form.props.onSubmit({ preventDefault() {} });
  assert.match(view.render(), /Choose at least one skill to learn or teach/); assert.equal(saved.length, 0);
  view.find(node => node.type === 'select' && node.props['aria-label'] === 'Add a skill to learn').props.onChange({ target: { value: id(102) } });
  view.render();
  await view.find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.match(view.render(), /Some changes may already be saved/);
  fail = false;
  await view.find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.match(view.render(), /Saved\. .*Find matches/);
  assert.deepEqual(JSON.parse(JSON.stringify(saved[1])), { profile: { display_name: 'Explicit public name', bio: '', meeting_preference: null }, selections: [
    { skill_id: id(102), direction: 'learn', level: 'beginner', goal_level: null },
  ] });
});

test('Explore keeps teach and learn searches separate and saves each skill in the selected direction', async () => {
  for (const profile of [{ display_name: 'Existing profile' }, null]) {
    const calls = [];
    const view = screen('frontend/src/components/explore/explore-home.tsx', 'ExploreHome', {
      loadPublicOnboarding: async () => ({
        profile, catalog: [
          { id: id(101), name: 'Python' }, { id: id(102), name: 'Guitar' }, { id: id(103), name: 'JavaScript' },
        ], selections: [],
      }),
      saveExploredSkills: async choices => calls.push(JSON.parse(JSON.stringify(choices))),
    }, {
      'next/navigation': { useRouter: () => ({ push: path => calls.push(path) }) },
      'motion/react': {
        AnimatePresence: ({ children }) => children,
        motion: { div: ({ children }) => React.createElement('div', null, children), span: 'span' },
      },
      '@/components/girl/girl': { Girl: () => null },
      '@/components/auth/motion-preferences': { useReducedEffects: () => true },
    });
    view.render();
    await view.settle();
    const click = text => view.find(node => node.type === 'button' && node.props.children === text).props.onClick();
    const search = () => view.find(node => node.type === 'input' && node.props.type === 'search').props;
    const choice = label => view.find(node => node.type === 'button' && node.props['aria-label'] === label)?.props;
    const typeSearch = value => { search().onChange({ target: { value } }); view.render(); };

    click('I can teach');
    view.render();
    assert.equal(search()['aria-label'], 'Search skills to teach');
    typeSearch(' PyTh ');
    assert.equal(choice('Teach JavaScript'), undefined);
    choice('Teach Python').onClick();

    click('I want to learn');
    view.render();
    assert.equal(search()['aria-label'], 'Search skills to learn');
    assert.equal(search().value, '');
    typeSearch('python');
    assert.equal(choice('Learn Python')['aria-pressed'], false);
    typeSearch('guitar');
    choice('Learn Guitar').onClick();

    click('I can teach');
    view.render();
    assert.equal(search().value, ' PyTh ');
    assert.equal(choice('Teach Python')['aria-pressed'], true);
    click('I want to learn');
    view.render();
    assert.equal(search().value, 'guitar');
    assert.equal(choice('Learn Guitar')['aria-pressed'], true);
    click('Find matches');
    await view.settle();
    assert.deepEqual(calls, profile
      ? [[{ skill_id: id(101), direction: 'teach' }, { skill_id: id(102), direction: 'learn' }], '/discover']
      : [`/onboarding?teach=${id(101)}&learn=${id(102)}`]);
  }
});

test('first-time Explore choices can publish a teaching-only profile', async () => {
  const saved = [];
  const view = screen('frontend/src/components/discover/public-onboarding.tsx', 'PublicOnboarding', {
    withSkillChoices, PublicApiError,
    loadPublicOnboarding: async () => ({ profile: null, catalog: [{ id: id(101), name: 'Python' }], selections: [] }),
    savePublicOnboarding: async (profile, selections) => saved.push(JSON.parse(JSON.stringify({ profile, selections }))),
  }, {}, { choices: [{ skill_id: id(101), direction: 'teach' }, { skill_id: id(102), direction: 'learn' }] });
  view.render();
  await view.settle();
  view.find(node => node.type === 'input').props.onChange({ target: { value: 'Teacher' } });
  view.render();
  await view.find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.deepEqual(saved, [{
    profile: { display_name: 'Teacher', bio: '', meeting_preference: null },
    selections: [{ skill_id: id(101), direction: 'teach', level: 'beginner', goal_level: null }],
  }]);
  assert.match(view.render(), /Saved\. .*Find matches/);
});

test('the notification bell refreshes an open page, accepts requests, and remembers read state per account', async () => {
  let data = [], poll, fail = false;
  const storage = new Map();
  const acceptCalls = [];
  const note = { kind: 'request', item_id: id(2), partner_name: 'Avery', occurred_at: '2026-12-07T18:00:00Z',
    match_id: null, event_time: null, avatar_url: null };
  const view = screen('frontend/src/components/layout/notifications.tsx', 'Notifications', {
    loadNotifications: async () => { if (fail) throw new Error('Unavailable'); return { data }; },
    recordSwipe: async (target, decision) => {
      acceptCalls.push([target, decision]);
      data = [{ ...note, kind: 'match', item_id: id(3), match_id: id(3) }];
      return { data: { matched: true, match_id: id(3) } };
    },
  }, { '@/components/girl/girl': { Girl: () => null } }, { userId: id(1) }, {
    window: {
      localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
      setInterval: (callback, delay) => { assert.equal(delay, 20_000); poll = callback; return 1; },
      clearInterval() {}, addEventListener() {}, removeEventListener() {},
    },
    document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
  });
  view.render();
  await view.settle();
  data = [note];
  poll();
  assert.match(await view.settle(), /Notifications, 1 new/);
  view.find(node => node.type === 'button' && node.props['aria-expanded'] === false).props.onClick();
  assert.match(await view.settle(), /Avery<\/strong> wants to connect/);
  assert.match(view.render(), /Notifications, 1 new/);
  view.find(node => node.props?.['aria-label'] === 'Accept request from Avery').props.onClick();
  assert.match(await view.settle(), /You matched with Avery/);
  assert.deepEqual(acceptCalls, [[id(2), 'like']]);
  assert.doesNotMatch(view.render(), /Accept request from Avery/);
  view.find(node => node.type === 'button' && node.props.children === 'Mark all read').props.onClick();
  assert.doesNotMatch(view.render(), /Notifications, 1 new/);
  assert.deepEqual([...storage.keys()], [`skillswap-notifications-seen:${id(1)}`]);

  fail = true;
  poll();
  assert.match(await view.settle(), /Couldn’t refresh notifications/);
  assert.match(view.render(), /matched with you/);
  fail = false;
  view.find(node => node.type === 'button' && node.props.children === 'Try again').props.onClick();
  assert.doesNotMatch(await view.settle(), /Couldn’t refresh notifications/);
});
