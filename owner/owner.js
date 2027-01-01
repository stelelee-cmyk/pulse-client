'use strict';
// The page itself has no rights: the database checks the key with every call (panel functions in supabase/schema.sql). ../site.js has $, make, call, sign and day.
const DAY = 86_400_000;
const SHAPES = {
	overview: '<path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/>', players: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 0 1 0 8M18.5 14.5c2 1 3.5 3.5 3.5 6.5"/>',
	requests: '<path d="M3 5h18v12H9l-5 4v-4H3z"/>', store: '<path d="M4 9h16l-1 12H5z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>', bundles: '<path d="M3.5 9h17v4h-17zM5 13h14v8H5zM12 9v12M12 9C9 9 7 7.5 7 6s2-2.5 3.3-1.2S12 9 12 9s.4-2.9 1.7-4.2S17 4.5 17 6s-2 3-5 3z"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
	moon: '<path d="M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.6 8.6 0 1 0 10.8 10.8z"/>', sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>', close: '<path d="M5 5l14 14M19 5 5 19"/>',
};
/** Only for the shapes above, never for text from the database. */
function icon(name) {
	const holder = make('template', { innerHTML: `<svg viewBox="0 0 24 24" class="${name}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPES[name]}</svg>` });
	return holder.content.firstChild;
}
const button = (textContent, onclick, more) => make('button', { type: 'button', className: 'quiet', textContent, onclick, ...more });

/** The browser remembers the key until "Sign out". Whoever signed in on the profile page with a key that opens the panel is already in. */
let key = localStorage.getItem('pulse-owner-key') ?? licenseKey();
/** The last answer of panel(). */
let data;

// --- messages ---
function say(text, bad = false) {
	const line = make('p', { textContent: text, className: bad ? 'bad' : '' });
	$('says').append(line);
	if ($('says').matches(':popover-open')) $('says').hidePopover(); // shown again, it lies over a dialog that was opened in the meantime
	$('says').showPopover();
	setTimeout(() => { line.remove(); if (!$('says').firstChild) $('says').hidePopover(); }, bad ? 8000 : 3500);
}
async function tell(action) {
	try {
		return (await action()) ?? true;
	} catch (error) {
		say(error.message, true);
		return false;
	}
}
/** Runs one change of the panel and shows the new state. */
const change = (name, body, done) => tell(async () => {
	show(await call(name, body, key));
	if (done) say(done);
});
const sure = (question, yes) => new Promise((answer) => {
	$('sure').querySelector('p').textContent = question;
	$('sure').querySelector('.danger').textContent = yes;
	$('sure').returnValue = 'no';
	$('sure').onclose = () => answer($('sure').returnValue === 'yes');
	$('sure').showModal();
});
async function copy(text) {
	await navigator.clipboard.writeText(text);
	say('Copied.');
}

// --- time: a key works until the end of the chosen day, in the time zone of the owner ---
const toInput = (time) => (time ? new Intl.DateTimeFormat('sv').format(new Date(time)) : ''); // Swedish dates are YYYY-MM-DD
const fromInput = (text) => (text ? new Date(`${text}T23:59:59`).toISOString() : null);
const short = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }), relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function ago(time) {
	const minutes = Math.round((time - Date.now()) / 60_000);
	if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
	if (Math.abs(minutes) < 48 * 60) return relative.format(Math.round(minutes / 60), 'hour');
	return relative.format(Math.round(minutes / 1440), 'day');
}
const hours = (seconds) => (seconds < 3600 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 3600).toLocaleString('en')} h`);
const TIMES = { '1 day': 1, '7 days': 7, '30 days': 30, '1 year': 365 };
const MONTHS = { 1: '1 month', 3: '3 months', 6: '6 months', 12: '1 year', 24: '2 years', 48: '4 years', 1200: 'Forever' };

// --- players ---
const STATES = { works: 'Working', unused: 'Not used yet', over: 'Expired', off: 'Turned off' };
const stateOf = (player) => (player.revoked ? 'off' : player.expires && player.expires < Date.now() ? 'over' : player.linked ? 'works' : 'unused');
const presence = (player) => (player.playing ? 'Playing now' : player.online ? 'In the launcher' : player.seen ? ago(player.seen) : 'Never');
const nameOf = (player) => player.name || player.note || `Key ${player.id}`;
const plusOf = (player) => (!player.color ? 'No Pulse+' : player.plus_until && player.plus < 1200 ? `Until ${short.format(player.plus_until)}` : 'Forever');

/** Skins by their hash: they are asked for once, all that a drawn page needs together. */
const skins = new Map(), wanted = new Set();
function skin(hash, use) {
	if (!hash) return;
	if (skins.has(hash)) return skins.get(hash).then(use);
	const { promise, resolve } = Promise.withResolvers();
	skins.set(hash, promise);
	promise.then(use);
	if (!wanted.size) setTimeout(async () => {
		const p_hashes = [...wanted.keys()].map(([name]) => name), pending = [...wanted];
		wanted.clear();
		const found = await call('panel_skins', { p_hashes }, key).catch(() => ({}));
		for (const [name, ready] of pending) if (found[name]) make('img', { onload: ({ target }) => ready(target) }).src = `data:image/png;base64,${found[name]}`;
	});
	wanted.add([hash, resolve]);
}
/** Parts of the skin on a small canvas: from x, y with this size to there. */
function drawing(player, className, width, height, parts) {
	const canvas = make('canvas', { width, height, className });
	skin(player.skin, (picture) => { for (const [x, y, w, h, toX, toY] of parts(picture)) canvas.getContext('2d').drawImage(picture, x, y, w, h, toX, toY, w, h); });
	return canvas;
}
const face = (player) => drawing(player, 'face', 8, 8, () => [[8, 8, 8, 8, 0, 0], [40, 8, 8, 8, 0, 0]]);
/** The player from the front, the outer layer over it. */
const portrait = (player) => drawing(player, 'portrait', 16, 32, ({ height }) => {
	const arm = player.slim ? 3 : 4, old = height === 32; // the oldest skins have one arm and one leg
	return [[8, 8, 8, 8, 4, 0], [20, 20, 8, 12, 4, 8], [44, 20, arm, 12, 4 - arm, 8], ...(old ? [[44, 20, arm, 12, 12, 8], [4, 20, 4, 12, 8, 20]] : [[36, 52, arm, 12, 12, 8], [20, 52, 4, 12, 8, 20]]), [4, 20, 4, 12, 4, 20],
		[40, 8, 8, 8, 4, 0], ...(old ? [] : [[20, 36, 8, 12, 4, 8], [44, 36, arm, 12, 4 - arm, 8], [52, 52, arm, 12, 12, 8], [4, 36, 4, 12, 4, 20], [4, 52, 4, 12, 8, 20]])];
});
const badges = (player) => [...(player.color ? [make('img', { src: sign(player.color), alt: 'Pulse+' })] : []), ...(player.verified ? [make('img', { src: '../img/verified.png', alt: 'Verified' })] : [])];
/** Opens the player wherever they are named. */
const person = (player, under, className = '') => make('button', { type: 'button', className: 'person', onclick: () => openCard(player.id) }, face(player), make('span', {}, make('b', {}, nameOf(player), ...badges(player)), make('small', { textContent: under, className })));
const chip = (state) => make('span', { className: `chip ${state}`, textContent: STATES[state] });

// --- pages: chosen at the side and kept in the address, #players/online ---
const PAGES = { overview: ['Overview', drawOverview], players: ['Players and keys', drawPlayers], requests: ['Requests', () => {}], store: ['Store', () => {}], bundles: ['Bundles', () => {}], settings: ['Settings', drawSettings] };
$('pages').append(...Object.entries(PAGES).map(([name, [title]]) => make('a', { href: `#${name}` }, icon(name), make('span', { textContent: title }), ...(name === 'requests' ? [make('b', { id: 'waiting', hidden: true })] : []))));
const where = () => { const [name, more] = location.hash.slice(1).split('/'); return PAGES[name] ? [name, more] : ['overview']; };
function draw() {
	const [name] = where();
	for (const element of document.querySelectorAll('[data-page]')) element.hidden = element.dataset.page !== name;
	for (const link of $('pages').children) link.ariaCurrent = link.hash === `#${name}` ? 'page' : null;
	$('pages').querySelector('[aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
	$('waiting').textContent = data.waiting;
	$('waiting').hidden = !data.waiting;
	PAGES[name][1]();
}
let shownPage;
function openPage() {
	if (!data) return;
	const [name] = where(), other = name !== shownPage;
	shownPage = name;
	shownRows = 50;
	draw();
	if (other) scrollTo(0, 0);
	if (name === 'requests') tell(() => loadRequests(0));
	if (name === 'store' && !other) drawStore(); // only another filter
	else if (name === 'store' || name === 'bundles') tell(loadStore);
}
addEventListener('hashchange', openPage);

function show(answer) {
	const first = !data;
	data = answer;
	$('door').hidden = true;
	$('panel').hidden = $('new').hidden = $('leave').hidden = false;
	$('give').hidden = !data.main;
	if (first) openPage(); else draw();
	if ($('card').open) drawCard();
}

// --- overview ---
const list = (rows, empty) => (rows.length ? rows : [make('p', { className: 'hint', textContent: empty })]);
/** One row per value: the name, the value, and under them a bar as long as the value. */
function bars(rows, empty) {
	const most = Math.max(...rows.map(([, value]) => value));
	return list(rows.map(([title, value, text]) => {
		const bar = make('i', { className: 'bar' });
		bar.style.width = `${value / most * 100}%`;
		return make('div', { className: 'ranked' }, title, make('b', { textContent: text }), bar);
	}), empty);
}
/** Columns, one per day; a day without anybody is empty. The number is over the highest one, the others say theirs under the mouse. */
function dayChart(days) {
	const count = new Map(days.map(({ day: name, players }) => [name, players])), from = new Date(`${days[0].day}T12:00`);
	const length = Math.max(14, Math.min(30, Math.round((Date.now() - from) / DAY) + 1)), most = Math.max(...days.map(({ players }) => players));
	const names = Array.from({ length }, (_, i) => toInput(Date.now() - (length - 1 - i) * DAY)), top = names.findLast((name) => count.get(name) === most);
	const plot = make('div', { className: 'columns' }, ...names.map((name, i) => {
		const players = count.get(name), label = short.format(new Date(`${name}T12:00`)), column = make('i', {});
		column.style.height = `${(players ?? 0) / most * 100}%`;
		if (name === top) column.append(make('b', { textContent: players }));
		const slot = make('div', { tabIndex: 0, ariaLabel: `${label}: ${players ?? 'no'} players` }, column, make('small', { textContent: i % Math.ceil(length / 7) === 0 || i === length - 1 ? label.replace(/, \d+$/, '') : '' }));
		slot.setAttribute('role', 'img');
		slot.onpointerenter = slot.onfocus = () => tip(slot, players === undefined ? 'Nobody' : `${players} ${players === 1 ? 'player' : 'players'}`, label);
		slot.onpointerleave = slot.onblur = () => { $('tip').hidden = true; };
		return slot;
	}));
	return plot;
}
function tip(element, value, label) {
	$('tip').replaceChildren(make('b', { textContent: value }), label);
	$('tip').hidden = false;
	const { left, width, top } = element.getBoundingClientRect(), half = $('tip').offsetWidth / 2;
	$('tip').style.left = `${Math.min(Math.max(left + width / 2, half + 8), innerWidth - half - 8)}px`;
	$('tip').style.top = `${top}px`;
}

function drawOverview() {
	const { players, waiting, days, popular } = data, people = players.filter(({ name }) => name), count = (state) => players.filter((player) => stateOf(player) === state).length;
	const online = people.filter((player) => player.online).sort((a, b) => b.playing - a.playing || nameOf(a).localeCompare(nameOf(b)));
	const numbers = [['Online now', online.length, 'players/online', online.length && 'good'], ['Playing now', online.filter(({ playing }) => playing).length, 'players/online'], ['Players', people.length, 'players'],
		['With Pulse+', people.filter(({ color }) => color).length, 'players/plus'], ['Hours played', Math.floor(people.reduce((sum, { played }) => sum + played, 0) / 3600).toLocaleString('en'), 'players'], ['Requests waiting', waiting, 'requests', waiting && 'gold']];
	$('numbers').replaceChildren(...numbers.map(([label, number, to, className]) => make('a', { href: `#${to}`, className: className || '' }, make('span', { textContent: label }), make('b', { textContent: number }))));

	$('days').replaceChildren(...(days.length ? [dayChart(days)] : []), ...(days.length < 2 ? [make('p', { className: 'hint', textContent: 'The panel counts from today on, so the chart grows with every day.' })] : []));
	$('here').replaceChildren(...list(online.slice(0, 8).map((player) => person(player, presence(player), 'good')), 'Nobody is online right now.'), ...(online.length > 8 ? [make('a', { href: '#players/online', textContent: `All ${online.length}` })] : []));
	const total = players.length || 1, whole = make('div', { className: 'whole' });
	whole.append(...Object.keys(STATES).filter(count).map((state) => { const part = make('i', { className: state, title: `${STATES[state]}: ${count(state)}` }); part.style.flexGrow = count(state) / total; return part; }));
	$('keys').replaceChildren(whole, ...Object.entries(STATES).map(([state, title]) => make('a', { className: 'legend', href: `#players/${state}` }, make('i', { className: state }), title, make('b', { textContent: count(state) }))));
	const played = people.filter((player) => player.played >= 60).sort((a, b) => b.played - a.played).slice(0, 6);
	$('hours').replaceChildren(...bars(played.map((player) => [person(player, ''), player.played, hours(player.played)]), 'Nobody has played yet.'));
	$('popular').replaceChildren(...bars(popular.map(({ name, kind, players: owners }) => [make('span', {}, name, make('small', { textContent: kind })), owners, owners]), 'Nobody has bought anything yet.'));
	const soon = players.filter((player) => !player.revoked && player.expires > Date.now() && player.expires < Date.now() + 7 * DAY).sort((a, b) => a.expires - b.expires);
	$('soon').replaceChildren(...list(soon.map((player) => person(player, `Expires ${ago(player.expires)}`)), 'No key expires this week.'));
}

// --- players and keys ---
const FILTERS = { '': ['All', () => true], online: ['Online', ({ online }) => online], ...Object.fromEntries(Object.entries(STATES).map(([state, title]) => [state, [title, (player) => stateOf(player) === state]])),
	plus: ['Pulse+', ({ color }) => color], verified: ['Verified', ({ verified }) => verified], panel: ['Opens this panel', ({ admin }) => admin] };
/** Title, what it sorts by, and the cell. */
const COLUMNS = {
	player: ['Player', (player) => nameOf(player).toLowerCase(), (player) => person(player, player.name ? player.note : 'Nobody uses it yet')],
	state: ['Key', (player) => Object.keys(STATES).indexOf(stateOf(player)), (player) => chip(stateOf(player))],
	expires: ['Works until', (player) => player.expires ?? Infinity, (player) => (player.expires ? short.format(player.expires) : 'Forever')],
	plus: ['Pulse+', (player) => (player.color ? player.plus_until ?? Infinity : 0), (player) => (player.color ? plusOf(player) : '')],
	played: ['In the game', (player) => player.played, (player) => (player.played ? hours(player.played) : '')],
	coins: ['Coins', (player) => player.coins, (player) => player.coins.toLocaleString('en')],
	seen: ['Last online', (player) => (player.online ? Infinity : player.seen ?? 0), (player) => make('span', { textContent: presence(player), className: player.online ? 'good' : '' })],
};
let sorted = 'seen', down = true, shownRows = 50;
$('columns').append(...Object.entries(COLUMNS).map(([name, [title]]) => make('th', { className: name }, make('button', { type: 'button', textContent: title, onclick: () => { down = sorted === name ? !down : name !== 'player'; sorted = name; draw(); } }))));
function drawPlayers() {
	const filter = FILTERS[where()[1]] ? where()[1] : '', words = $('find').value.trim().toLowerCase(), value = COLUMNS[sorted][1];
	$('filters').replaceChildren(...filterLinks('players', FILTERS, data.players, filter));
	const found = data.players.filter((player) => FILTERS[filter][1](player) && [player.name, player.note, player.key].join('\n').toLowerCase().includes(words))
		.sort((a, b) => { const x = value(a), y = value(b); return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1) || b.id - a.id; });
	for (const head of $('columns').children) head.ariaSort = head.className !== sorted ? null : down ? 'descending' : 'ascending';
	$('list').replaceChildren(...(found.length ? found.slice(0, shownRows).map((player) => make('tr', { onclick: ({ target }) => target.closest('button') || openCard(player.id) }, ...Object.entries(COLUMNS).map(([name, [, , cell]]) => make('td', { className: name }, cell(player)))))
		: [make('tr', {}, make('td', { colSpan: 7, className: 'hint', textContent: 'No such keys.' }))]));
	$('more').hidden = found.length <= shownRows;
}
$('find').oninput = () => { shownRows = 50; drawPlayers(); };
$('more').onclick = () => { shownRows += 50; drawPlayers(); };

// --- one player ---
let opened;
function openCard(id) {
	opened = id;
	drawCard();
	if (!$('card').open) $('card').showModal();
	$('card').scrollTop = 0;
}
const part = (title, ...children) => make('section', {}, make('h3', { textContent: title }), ...children);
const row = (...children) => make('div', { className: 'row' }, ...children);
const close = () => { const element = make('button', { type: 'button', className: 'close', ariaLabel: 'Close', onclick: () => element.closest('dialog').close() }, icon('close')); return element; };
function toggle(title, hint, checked, disabled, set) {
	const box = make('input', { type: 'checkbox', checked, disabled, onchange: async () => { if (!await set(box.checked)) box.checked = checked; } }); // never shows a right that was not really changed
	box.setAttribute('role', 'switch');
	return make('label', { className: 'switch' }, box, make('span', {}, title, make('small', { textContent: hint })));
}

function drawCard() {
	const player = data.players.find(({ id }) => id === opened), name = nameOf(player), locked = player.admin && !data.main, state = stateOf(player);
	const set = (p_changes, done) => change('panel_change', { p_id: player.id, p_changes }, done);
	const note = make('input', { value: player.note, maxLength: 100, disabled: locked, onchange: () => set({ note: note.value }, 'Saved.') });
	const until = make('input', { type: 'date', value: toInput(player.expires), disabled: locked || player.main, onchange: () => set({ expires: fromInput(until.value) }, 'Saved.') });
	until.setAttribute('aria-label', 'Works until, empty means forever');
	const from = Math.max(player.expires ?? 0, Date.now()); // more time is added to what is left
	const more = Object.entries(TIMES).map(([text, days]) => button(`+${text}`, () => set({ expires: fromInput(toInput(from + days * DAY)) }, `${name}: ${text} more.`), { disabled: until.disabled }));
	const coins = make('input', { type: 'number', min: 0, max: 1_000_000, step: 1, required: true, value: player.coins, disabled: locked });
	coins.setAttribute('aria-label', 'Coins');
	const setCoins = (amount) => set({ coins: amount }, `${name} has ${amount.toLocaleString('en')} coins now.`);
	const purse = make('form', { className: 'row', onsubmit: (event) => { event.preventDefault(); setCoins(coins.valueAsNumber); } }, coins, make('button', { className: 'primary', textContent: 'Set', disabled: locked }));

	const facts = [['Last online', player.online ? 'Now' : player.seen ? `${short.format(player.seen)}, ${ago(player.seen)}` : 'Never'], ['In the game', hours(player.played)], ['Account', !player.name ? 'None yet' : player.premium ? 'Microsoft' : 'Offline'], ['Discord', player.discord ? 'Linked' : 'Not linked'], ['Key since', short.format(player.created)], ['PC', player.linked ? 'Linked' : 'Not linked']];
	$('card').replaceChildren(
		make('div', { className: 'who' }, portrait(player), make('div', {}, make('h2', { id: 'card-name' }, name, ...badges(player)), chip(state), make('p', { textContent: player.name ? presence(player) : 'Nobody uses this key yet', className: player.online ? 'good' : 'hint' })), close()),
		...(locked ? [make('p', { className: 'hint', textContent: 'This key opens the panel, so only the main owner key can change it.' })] : []),
		make('dl', {}, ...facts.map(([title, value]) => make('div', {}, make('dt', { textContent: title }), make('dd', { textContent: value })))),
		part('License key', ...(player.key ? [row(make('code', { textContent: player.key }), button('Copy', () => copy(player.key)))] : [make('p', { className: 'hint', textContent: player.main ? 'The main owner key. It is not stored, so nobody can read it here.' : 'Hidden' })]),
			make('label', {}, 'Who has it', note), make('label', {}, `Works until ${player.expires ? '' : '(forever now)'}`, until), row(...more, button('Forever', () => set({ expires: null }, `${name}: works forever.`), { disabled: until.disabled || !player.expires }))),
		part('Pulse+', make('p', { className: 'hint', textContent: `${plusOf(player)}. A new time counts from today, and the color of the plus comes from the months.` }),
			row(...Object.entries(MONTHS).map(([months, text]) => button(text, () => set({ plus: Number(months) }, `${name} has Pulse+: ${text}.`), { disabled: locked })), ...(player.color ? [button('Take it away', async () => await sure(`Take Pulse+ away from ${name}?`, 'Take it away') && set({ plus: 0 }, `${name} has no Pulse+ now.`), { disabled: locked, className: 'danger' })] : []))),
		part('Coins', purse, row(...[100, 500, 1000, 5000].map((amount) => button(`+${amount.toLocaleString('en')}`, () => setCoins(player.coins + amount), { disabled: locked || player.coins + amount > 1_000_000 })))),
		part('Rights', toggle('Verified', 'The blue badge before the name.', player.verified, locked, (verified) => set({ verified }, verified ? `${name} is verified.` : `${name} is not verified now.`)),
			toggle('Opens this panel', data.main ? 'Makes and changes keys like you, but cannot give the panel to others.' : 'Only the main owner key changes this.', player.admin, !data.main || player.main, (admin) => set({ admin }, admin ? `${name} can open the panel.` : `${name} cannot open the panel now.`))),
		part('Key and PC', row(button('Unlink the PC', async () => await sure(`The key of ${name} can then be used on another PC. Unlink it?`, 'Unlink') && set({ unlink: true }, 'The PC is unlinked.'), { disabled: locked || !player.linked }),
			player.revoked ? button('Turn the key on', () => set({ revoked: false }, 'The key works again.'), { disabled: locked, className: 'primary' })
				: button('Turn the key off', async () => await sure(`${name} cannot play with this key until you turn it on again. Turn it off?`, 'Turn off') && set({ revoked: true }, 'The key is off.'), { disabled: locked || player.main, className: 'danger' }))));
}
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click', ({ target }) => target === dialog && dialog.close()); // the click was next to it

// --- a new key ---
/** Choices as buttons, one of them is on. */
function choices(id, options, chosen) {
	$(id).append(...Object.entries(options).map(([text, value]) => make('label', {}, make('input', { type: 'radio', name: id, value, checked: text === chosen }), text)));
}
choices('time', { ...TIMES, Forever: '', 'Until a day': 'date' }, '30 days');
choices('plus', { None: 0, ...Object.fromEntries(Object.entries(MONTHS).map(([months, text]) => [text, months])) }, 'None');
const chosen = (id) => $(id).querySelector(':checked').value;
$('time').onchange = () => { $('other').hidden = chosen('time') !== 'date'; $('until').required = !$('other').hidden; };
$('new').onclick = () => { $('fresh').hidden = true; $('create').showModal(); };
$('create').querySelector('.close').replaceWith(close());
$('create').querySelector('form').onsubmit = async (event) => {
	event.preventDefault();
	const time = chosen('time'), p_count = $('count').valueAsNumber;
	if (!await change('panel_create', { p_note: $('note').value, p_expires: fromInput(time === 'date' ? $('until').value : time && toInput(Date.now() + time * DAY)), p_plus: Number(chosen('plus')), p_admin: $('admin').checked, p_count })) return;
	$('fresh').querySelector('pre').textContent = data.players.slice(0, p_count).map((player) => player.key).join('\n'); // the newest are first
	$('fresh').hidden = false;
	$('admin').checked = false; // the next keys do not get the panel by accident
	$('fresh').scrollIntoView({ block: 'nearest' });
};
$('fresh').querySelector('button').onclick = () => copy($('fresh').querySelector('pre').textContent);

// --- requests from the website ---
let page = 0;
async function loadRequests(next) {
	const requests = await call('requests', { p_page: next }, key), rows = requests.map(request);
	page = next;
	if (next === 0) $('requests').replaceChildren(...list(rows, 'Nobody has asked for a key.'));
	else $('requests').append(...rows);
	$('older').hidden = requests.length < 20;
}
$('older').onclick = () => tell(() => loadRequests(page + 1));

function request({ id, name, body, status, created, replies }) {
	const act = async (p_action, done, p_expires = null) => await change('panel_request', { p_id: id, p_action, p_expires }, done) && tell(() => loadRequests(0));
	const time = make('select', { ariaLabel: 'The key works for' }, ...Object.entries({ ...TIMES, Forever: '' }).slice(1).map(([textContent, value]) => make('option', { textContent, value, selected: value === 30 })));
	const thread = make('div', { className: 'thread', hidden: true });
	const showThread = ({ answers }) => {
		const text = make('textarea', { required: true, maxLength: 1000, rows: 2, placeholder: 'Write an answer' });
		const form = make('form', { onsubmit: (event) => { event.preventDefault(); tell(async () => showThread(await call('request_reply', { p_id: id, p_body: text.value }, key))); } }, text, make('button', { className: 'primary', textContent: 'Send' }));
		thread.replaceChildren(...answers.map((answer) => make('article', { className: `answer ${answer.staff ? 'staff' : ''}` }, make('b', { textContent: answer.staff ? `${answer.name} (Pulse team)` : answer.name }), make('time', { textContent: ago(answer.created) }), make('p', { textContent: answer.body }))), form);
		thread.hidden = false;
	};
	return make('article', { className: 'box request' }, make('div', { className: 'top' }, make('h2', { textContent: name }), make('time', { textContent: ago(created) }), make('span', { className: `status ${status}`, textContent: { open: 'Waiting', approved: 'Has a key', declined: 'Declined' }[status] })), make('p', { textContent: body }),
		row(...(status === 'approved' ? [] : [time, button('Give a key', () => act('approve', `${name} has a key now.`, time.value && fromInput(toInput(Date.now() + time.value * DAY))), { className: 'primary' })]), ...(status === 'open' ? [button('Decline', () => act('decline', 'Declined.'))] : []),
			button(replies ? `Answers (${replies})` : 'Answer', () => (thread.hidden ? tell(async () => showThread(await call('request', { p_id: id }, key))) : thread.hidden = true)),
			button('Delete', async () => await sure(`Delete the request from ${name}? This cannot be undone.`, 'Delete') && act('delete', 'Deleted.'), { className: 'danger' })), thread);
}

// --- Store: everything that is for sale, and what the owner took off ---
/** The answer of panel_store(). */
let store;
const isOff = ({ hidden, blocked }) => hidden || blocked, price = (coins) => (coins ? `${coins.toLocaleString('en')} coins` : 'Free');
const KINDS = { emote: 'Emotes', wings: 'Wings', pet: 'Pets', hat: 'Hats', plus: 'Pulse+' };
const SHELVES = { '': ['All', () => true], players: ['Capes of players', ({ by }) => by], ours: ['Our capes', ({ kind, by }) => kind === 'cape' && !by],
	...Object.fromEntries(Object.entries(KINDS).map(([kind, title]) => [kind, [title, (thing) => thing.kind === kind]])), off: ['Off the Store', isOff] };
async function loadStore() {
	store = await call('panel_store', {}, key);
	drawStore();
	drawBundles();
}
function pictureOf({ id, kind, preview }) {
	const image = (src, className = '') => make('img', { src, alt: '', loading: 'lazy', className }), file = `../img/cosmetics/${id}.png`;
	return make('span', { className: `picture ${kind}` }, ...(kind === 'plus' ? [image(sign('#ffe14d'))] : kind === 'cape' ? [image(`data:image/jpeg;base64,${preview}`)] : kind === 'wings' ? [image(file, 'left'), image(file)] : [image(file)]));
}
const nameOfThing = ({ kind, name }) => (kind === 'plus' ? `Pulse+, ${name}` : name);

function thingCard(thing) {
	const { id, name, by, sold, hidden, blocked } = thing;
	const set = (title, action, body, changes, done, className) => button(title, () => tell(async () => { await call(action, body, key); Object.assign(thing, changes); drawStore(); say(done); }), { className });
	return make('article', { className: `item ${isOff(thing) ? 'off' : ''}` }, pictureOf(thing), make('h3', { textContent: nameOfThing(thing) }),
		make('p', { className: 'hint', textContent: `${by ? `By ${by}, ` : ''}${price(thing.price)}, ${sold} ${sold === 1 ? 'player has' : 'players have'} it` }),
		...(blocked ? [] : [hidden ? set('Put it back', 'panel_thing', { p_id: id, p_hidden: false }, { hidden: false }, `${name} is in the Store again.`, 'primary') : set('Take off the Store', 'panel_thing', { p_id: id, p_hidden: true }, { hidden: true }, `${name} is off the Store.`, 'danger')]),
		...(by ? [set(blocked ? 'Allow it again' : 'Forbid it', 'panel_cape', { p_hash: id, p_blocked: !blocked }, { blocked: !blocked }, blocked ? `${name} can be worn again.` : `Nobody can wear or buy ${name} now.`, blocked ? 'primary' : 'quiet')] : []));
}
/** Links that choose what a page shows, with the number of things behind each. */
const filterLinks = (page, filters, all, now) => Object.entries(filters).map(([name, [title, is]]) => [name, title, all.filter(is).length]).filter(([name, , count]) => count || !name || name === now)
	.map(([name, title, count]) => make('a', { href: `#${page}${name && `/${name}`}`, ariaCurrent: name === now ? 'true' : null }, title, make('b', { textContent: count })));
const matches = (words) => ({ name, by }) => `${name}\n${by ?? 'Pulse'}`.toLowerCase().includes(words.trim().toLowerCase());
function drawStore() {
	if (!store) return;
	const shelf = SHELVES[where()[1]] ? where()[1] : '';
	$('shelves').replaceChildren(...filterLinks('store', SHELVES, store.things, shelf));
	$('things').replaceChildren(...list(store.things.filter(SHELVES[shelf][1]).filter(matches($('find-thing').value)).map(thingCard), 'Nothing here.'));
}
$('find-thing').oninput = drawStore;

// --- bundles: several things for one price ---
const isOver = ({ until }) => until && until < Date.now();
const changeBundles = (body, done) => tell(async () => { store.bundles = await call('panel_bundle', body, key); drawBundles(); say(done); });
function bundleCard(bundle) {
	const { id, name, things, until, days, hidden, sold } = bundle;
	return make('article', { className: `item ${hidden || isOver(bundle) ? 'off' : ''}` }, make('div', { className: 'inside' }, ...inStore(things).map(pictureOf)), make('h3', { textContent: name }), make('p', { textContent: inStore(things).map(nameOfThing).join(', ') }),
		make('p', { className: 'hint', textContent: `${price(bundle.price)}, sold ${sold} ${sold === 1 ? 'time' : 'times'}. ${hidden ? 'Off the Store' : isOver(bundle) ? `Over since ${short.format(until)}` : until ? `In the Store until ${short.format(until)}` : 'In the Store forever'}. ${days ? `The buyer has the things for ${days} days` : 'Lifetime: the buyer keeps the things'}.` }),
		row(button('Change', () => openEditor(bundle), { className: 'primary' }), button(hidden ? 'Put it back' : 'Take off the Store', () => changeBundles({ p_id: id, p_changes: { hidden: !hidden } }, hidden ? `${name} is in the Store again.` : `${name} is off the Store.`)),
			button('Delete', async () => await sure(`Delete the bundle ${name}? This cannot be undone. Whoever bought it keeps the things.`, 'Delete') && changeBundles({ p_id: id }, `${name} is deleted.`), { className: 'danger' })));
}
/** The things of a bundle in its order. */
const inStore = (ids) => ids.map((id) => store.things.find((thing) => thing.id === id)).filter(Boolean);
const drawBundles = () => store && $('bundles').replaceChildren(...list(store.bundles.map(bundleCard), 'No bundles yet.'));

/** The bundle that is being changed, or nothing for a new one; and what is in it now. */
let editing, inside = [];
/** "Forever" or a limit: its field is there only when it is chosen. */
for (const id of ['sale', 'keep']) $(id).onchange = () => { const field = $(`${id}-limit`); field.parentElement.hidden = !(field.required = chosen(id) === 'some'); };
function setLimit(id, limit) {
	$(id).querySelector(`[value="${limit ? 'some' : ''}"]`).checked = true;
	$(`${id}-limit`).value = limit ?? '';
	$(id).onchange();
}
function openEditor(bundle) {
	editing = bundle;
	inside = bundle ? [...bundle.things] : [];
	$('editor-title').textContent = bundle ? 'Change the bundle' : 'New bundle';
	$('bundle-name').value = bundle?.name ?? '';
	$('bundle-price').value = bundle?.price ?? '';
	setLimit('sale', toInput(bundle?.until));
	setLimit('keep', bundle?.days);
	$('find-part').value = '';
	drawEditor();
	$('editor').showModal();
}
function drawEditor() {
	const put = (thing) => { inside = inside.includes(thing.id) ? inside.filter((id) => id !== thing.id) : [...inside, thing.id]; drawEditor(); };
	const choice = (thing) => { const box = make('button', { type: 'button', className: 'choice', title: nameOfThing(thing), ariaPressed: inside.includes(thing.id), onclick: () => put(thing) }, pictureOf(thing), make('span', { textContent: nameOfThing(thing) })); return box; };
	const parts = inStore(inside);
	$('parts').replaceChildren(...list(parts.map(choice), 'Nothing yet. Click things to put them in.'));
	$('worth').textContent = parts.length ? `One by one they cost ${price(parts.reduce((sum, part) => sum + part.price, 0))}.` : '';
	$('choices').replaceChildren(...list(store.things.filter(({ id, by }) => !by && id !== 'week').filter(matches($('find-part').value)).map(choice), 'Nothing with that name.')); // the coins for a cape of a player would be theirs
}
$('find-part').oninput = drawEditor;
$('new-bundle').onclick = () => store && openEditor();
$('editor').querySelector('.close').replaceWith(close());
$('editor').querySelector('form').onsubmit = async (event) => {
	event.preventDefault();
	const p_changes = { name: $('bundle-name').value, price: $('bundle-price').valueAsNumber, things: inside, until: chosen('sale') ? fromInput($('sale-limit').value) : null, days: chosen('keep') ? $('keep-limit').valueAsNumber : null };
	if (await changeBundles({ p_id: editing?.id ?? null, p_changes }, `${p_changes.name} is saved.`)) $('editor').close();
};

// --- settings ---
function drawSettings() {
	if (document.activeElement !== $('discord')) $('discord').value = data.discord ?? '';
	$('who-hint').textContent = data.main ? 'Open a player and switch "Opens this panel" to give it or take it away.' : 'Only the main owner key gives the panel to others.';
	$('staff').replaceChildren(...data.players.filter(({ admin }) => admin).map((player) => person(player, player.main ? 'Main owner key' : player.name ? player.note : 'Nobody uses it yet')));
}
$('set-discord').onsubmit = (event) => {
	event.preventDefault();
	change('panel_discord', { p_id: $('discord').value }, 'Saved.');
};

// --- in and out ---
$('enter').onsubmit = async (event) => {
	event.preventDefault();
	key = $('key').value.trim();
	$('error').textContent = '';
	try {
		show(await call('panel', {}, key));
		localStorage.setItem('pulse-owner-key', key);
		$('key').value = '';
	} catch (error) {
		$('error').textContent = error.message;
	}
};
$('leave').onclick = () => {
	for (const name of ['pulse-owner-key', 'pulse-key']) if (localStorage.getItem(name) === key) localStorage.removeItem(name);
	location.reload();
};
$('theme').append(icon('moon'), icon('sun'));
$('theme').onclick = () => localStorage.setItem('pulse-theme', document.documentElement.classList.toggle('light') ? 'light' : 'dark');
document.documentElement.classList.toggle('light', localStorage.getItem('pulse-theme') === 'light');

/** The numbers stay fresh, but nothing changes under the hands of the owner. */
setInterval(async () => {
	if (!data || document.hidden || document.querySelector('dialog[open]') || document.activeElement.matches('input, textarea, select')) return;
	const answer = await call('panel', {}, key).catch(() => null);
	if (answer && !document.querySelector('dialog[open]')) show(answer);
}, 30_000);
if (key) call('panel', {}, key).then(show).catch((error) => { $('error').textContent = error.message; });
