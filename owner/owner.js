'use strict';
// The page itself has no rights: the database checks the key with every call (panel functions in supabase/schema.sql).
const API = 'https://gvetwdnorcqzvhczekbh.supabase.co/rest/v1/rpc/';
const PUBLIC_KEY = 'sb_publishable_rsHSOPosQBoauOJvse5Cmg_CjJ9HLpf';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...children) => {
	const element = Object.assign(document.createElement(tag), props);
	element.append(...children);
	return element;
};
/** The browser remembers the key until "Sign out". Whoever signed in on the profile page with a key that opens the panel is already in. */
let key = localStorage.getItem('pulse-owner-key') ?? localStorage.getItem('pulse-key');

async function call(name, body = {}) {
	const headers = { apikey: PUBLIC_KEY, 'content-type': 'application/json', 'x-pulse-key': key };
	const response = await fetch(API + name, { method: 'POST', headers, body: JSON.stringify(body) }).catch(() => {
		throw new Error('The database does not answer. Check your internet and try again.');
	});
	const answer = await response.json();
	if (!response.ok) throw new Error(answer.message);
	return answer;
}

/** Runs one change and shows the new list, or the reason why it did not work. */
async function run(action) {
	$('error').textContent = $('done').textContent = '';
	try {
		show(await action());
		return true;
	} catch (error) {
		$('error').textContent = error.message;
		return false;
	}
}

// --- dates: a key works until the end of the chosen day, in the time zone of the owner ---
const toInput = (time) => (time ? new Intl.DateTimeFormat('sv').format(new Date(time)) : ''); // Swedish dates are YYYY-MM-DD
const fromInput = (text) => (text ? new Date(`${text}T23:59:59`).toISOString() : null);
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function ago(time) {
	const minutes = Math.round((time - Date.now()) / 60_000);
	if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
	if (Math.abs(minutes) < 48 * 60) return relative.format(Math.round(minutes / 60), 'hour');
	return relative.format(Math.round(minutes / 1440), 'day');
}

async function copy(button, text) {
	await navigator.clipboard.writeText(text);
	const before = button.textContent;
	button.textContent = 'Copied';
	setTimeout(() => { button.textContent = before; }, 1200);
}

const stateOf = (player) => (player.revoked ? 'off' : player.expires && player.expires < Date.now() ? 'over' : player.linked ? 'works' : 'unused');
const presence = (player) => (player.playing ? 'Playing now' : player.online ? 'Online' : player.seen ? `Last online ${ago(player.seen)}` : 'Never online');

/** A switch for one right of the player. */
function tick(player, name, label, disabled) {
	const box = make('input', { type: 'checkbox', checked: player[name], disabled, onchange: async () => {
		if (!await run(() => call('panel_change', { p_id: player.id, p_changes: { [name]: box.checked } }))) box.checked = player[name]; // never shows a right that was not really changed
	} });
	return make('label', { className: 'tick' }, box, label);
}

/** One player with their badge and coins. */
function wallet(player, main) {
	const locked = player.admin && !main;
	const coins = make('input', { type: 'number', min: 0, max: 1_000_000, step: 1, required: true, value: player.coins, disabled: locked });
	coins.setAttribute('aria-label', `Coins of ${player.name}`);
	const form = make('form', { className: 'coins', onsubmit: async (event) => {
		event.preventDefault();
		if (await run(() => call('panel_change', { p_id: player.id, p_changes: { coins: coins.valueAsNumber } }))) $('done').textContent = `${player.name} now has ${coins.value} coins.`;
	} }, coins, make('button', { className: 'primary', textContent: 'Set', disabled: locked }));
	const status = make('span', { textContent: presence(player), className: player.online ? 'good' : '' });
	return make('tr', {}, ...[player.name, player.note, status, tick(player, 'verified', 'Verified', locked), form].map((cell) => make('td', {}, cell)));
}

/** Pulse+ for so many months from today. The color of the plus comes from them. */
const MONTHS = { 1: '1 month', 3: '3 months', 6: '6 months', 12: '1 year', 24: '2 years', 48: '4 years', 1200: 'Forever' };
const months = () => Object.entries(MONTHS).map(([value, textContent]) => make('option', { value, textContent }));
$('plus').append(...months());
function plusOf(player, disabled, change) {
	const now = !player.color ? 'No Pulse+' : player.plus_until && player.plus < 1200 ? `Pulse+ until ${day.format(player.plus_until)}` : 'Pulse+ forever';
	const plus = make('select', { disabled, onchange: async () => {
		if (!await change({ plus: Number(plus.value) })) plus.value = '';
	} }, make('option', { value: '', textContent: now }), ...(player.color ? [make('option', { value: 0, textContent: 'Take it away' })] : []), ...months());
	plus.setAttribute('aria-label', 'Pulse+, from today');
	return plus;
}

/** One key. `main`: this is the main owner key, the only one that changes who has the panel. */
function row(player, main) {
	const locked = player.admin && !main;
	const change = (p_changes) => run(() => call('panel_change', { p_id: player.id, p_changes }));
	const note = make('input', { value: player.note, maxLength: 100, disabled: locked, onchange: () => change({ note: note.value }) });
	note.setAttribute('aria-label', 'For');
	const until = make('input', { type: 'date', value: toInput(player.expires), disabled: locked || player.main, onchange: () => change({ expires: fromInput(until.value) }) });
	until.setAttribute('aria-label', 'Works until, empty means forever');
	const text = player.key
		? make('button', { type: 'button', className: 'key', title: 'Copy', textContent: player.key, onclick: ({ currentTarget }) => copy(currentTarget, player.key) })
		: make('small', { textContent: player.main ? 'Main owner key' : 'Hidden' });

	const state = stateOf(player);
	const bad = { off: 'Turned off', over: 'Expired' }[state];
	const status = make('small', { textContent: bad ?? (state === 'unused' ? 'Not used yet' : presence(player)), className: bad ? 'bad' : player.online ? 'good' : '' });
	const unlink = make('button', { type: 'button', className: 'quiet', textContent: 'Unlink PC', title: 'The key can then be used on another PC', disabled: locked || !player.linked, onclick: () => change({ unlink: true }) });
	const off = make('button', { type: 'button', className: 'quiet', textContent: player.revoked ? 'Turn on' : 'Turn off', disabled: locked || player.main, onclick: () => change({ revoked: !player.revoked }) });
	const cells = [make('span', {}, note, text), make('span', {}, player.name ?? 'Nobody', status), make('span', {}, until, make('small', { textContent: player.expires ? '' : 'Forever' })),
		make('span', {}, plusOf(player, locked, change), tick(player, 'verified', 'Verified', locked), tick(player, 'admin', 'Owner panel', !main || player.main)), make('span', { className: 'buttons' }, unlink, off)];
	return make('tr', {}, ...cells.map((cell) => make('td', {}, cell)));
}

let data;
function show(answer) {
	data = answer;
	$('enter').hidden = true;
	$('panel').hidden = $('leave').hidden = false;
	$('discord-id').value = data.discord ?? '';
	$('give').hidden = !data.main;
	$('waiting').textContent = data.waiting;
	$('waiting').hidden = !data.waiting;
	draw();
}

function draw() {
	const { main, players, waiting } = data;
	const has = (input, ...texts) => texts.join('\n').toLowerCase().includes($(input).value.trim().toLowerCase());
	const or = (rows, text, columns) => (rows.length ? rows : [make('tr', {}, make('td', { colSpan: columns, textContent: text }))]);
	const people = players.filter((player) => player.name);

	const keys = players.filter((player) => has('find-key', player.note, player.name, player.key) && (!$('state').value || stateOf(player) === $('state').value));
	$('list').replaceChildren(...or(keys.map((player) => row(player, main)), 'No such keys.', 5));
	const found = people.filter((player) => has('find-player', player.note, player.name)).sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
	$('list-players').replaceChildren(...or(found.map((player) => wallet(player, main)), 'No such players.', 5));

	const numbers = [['Online now', people.filter((player) => player.online).length, 'coins'], ['Playing now', people.filter((player) => player.playing).length, 'coins'], ['Players', people.length, 'coins'],
		['Working keys', players.filter((player) => stateOf(player) === 'works').length, 'keys'], ['Keys not used yet', players.filter((player) => stateOf(player) === 'unused').length, 'keys'], ['Requests waiting', waiting, 'requests']];
	$('numbers').replaceChildren(...numbers.map(([label, number, to]) => make('a', { href: `#${to}` }, make('b', { textContent: number }), label)));
	const soon = players.filter((player) => !player.revoked && player.expires > Date.now() && player.expires < Date.now() + 7 * 86_400_000).sort((a, b) => a.expires - b.expires);
	$('soon').replaceChildren(...(soon.length ? soon.map((player) => make('p', {}, make('b', { textContent: player.name || player.note || 'No name' }), ` ${ago(player.expires)}`)) : ['No keys.']));
}
$('find-key').oninput = $('find-player').oninput = $('state').onchange = draw;

// --- the page is chosen in the sidebar and kept in the address ---
function openPage() {
	const pages = [...document.querySelectorAll('[data-page]')];
	const name = pages.some(({ dataset }) => `#${dataset.page}` === location.hash) ? location.hash : '#overview';
	for (const element of pages) element.hidden = `#${element.dataset.page}` !== name;
	for (const link of document.querySelectorAll('nav a')) link.ariaCurrent = link.hash === name ? 'page' : null;
	$('error').textContent = $('done').textContent = '';
}
addEventListener('hashchange', openPage);
openPage();

// --- requests from the website ---
let page = 0;
async function showRequests(next = 0) {
	const requests = await call('requests', { p_page: next });
	page = next;
	const rows = requests.map(request);
	if (next === 0) $('list-requests').replaceChildren(...(rows.length ? rows : ['Nobody has asked for a key.']));
	else $('list-requests').append(...rows);
	$('older').hidden = requests.length < 20;
}
$('older').onclick = () => load(() => showRequests(page + 1));

function request({ id, name, body, status, created, replies }) {
	const act = (p_action, p_expires = null) => run(async () => {
		const answer = await call('panel_request', { p_id: id, p_action, p_expires });
		await showRequests();
		return answer;
	});
	const time = make('select', {}, ...[['7 days', 7], ['30 days', 30], ['1 year', 365], ['Forever', '']].map(([textContent, value]) => make('option', { textContent, value })));
	time.setAttribute('aria-label', 'The key works for');
	const approve = make('button', { type: 'button', className: 'primary', textContent: 'Give a key', onclick: () => act('approve', time.value && fromInput(toInput(Date.now() + time.value * 86_400_000))) });
	const decline = make('button', { type: 'button', className: 'quiet', textContent: 'Decline', hidden: status === 'declined', onclick: () => act('decline') });
	const remove = make('button', { type: 'button', className: 'quiet', textContent: 'Delete', onclick: () => { if (confirm(`Delete the request from ${name}? This cannot be undone.`)) act('delete'); } });
	const answer = make('a', { className: 'quiet', href: `../requests.html#${id}`, textContent: `Answers (${replies})` });
	return make('article', { className: 'request' }, make('div', {}, make('b', { textContent: name }), make('small', { textContent: `${ago(created)}, ${{ open: 'waiting', approved: 'has a key', declined: 'declined' }[status]}` }), make('p', { textContent: body })),
		make('div', { className: 'row' }, ...(status === 'approved' ? [] : [time, approve, decline]), answer, remove));
}

// --- capes of players ---
async function showCapes(change) {
	const capes = await (change ? call('panel_cape', change) : call('panel_capes'));
	$('list-capes').replaceChildren(...(capes.length ? capes.map(cape) : ['No player sells a cape.']));
}
const cape = ({ hash, name, price, preview, blocked, by, sold }) => make('article', { className: 'cape' }, make('img', { src: `data:image/jpeg;base64,${preview}`, alt: '' }), make('b', { textContent: name }), make('small', { textContent: `By ${by}, ${price} coins, sold ${sold}` }),
	make('button', { type: 'button', className: 'quiet', textContent: blocked ? 'Allow again' : 'Take down', onclick: () => load(() => showCapes({ p_hash: hash, p_blocked: !blocked })) }));

const load = (action) => action().catch((error) => { $('error').textContent = error.message; });
/** What is not in the answer of panel(). */
function showRest() {
	load(showRequests);
	load(showCapes);
}

$('enter').onsubmit = async (event) => {
	event.preventDefault();
	key = $('key').value.trim();
	if (!await run(() => call('panel'))) return;
	localStorage.setItem('pulse-owner-key', key);
	$('key').value = '';
	showRest();
};
$('leave').onclick = () => {
	for (const name of ['pulse-owner-key', 'pulse-key']) if (localStorage.getItem(name) === key) localStorage.removeItem(name);
	location.reload();
};

for (const button of $('presets').children) {
	button.onclick = () => { $('until').value = button.dataset.days && toInput(Date.now() + button.dataset.days * 86_400_000); };
}
$('create').onsubmit = (event) => {
	event.preventDefault();
	run(async () => {
		const p_count = Number($('count').value);
		const answer = await call('panel_create', { p_note: $('note').value, p_expires: fromInput($('until').value), p_plus: Number($('plus').value), p_admin: $('admin').checked, p_count });
		$('fresh').querySelector('pre').textContent = answer.players.slice(0, p_count).map((player) => player.key).join('\n'); // the newest are first
		$('fresh').hidden = false;
		$('admin').checked = false; // the next keys do not get the panel by accident
		return answer;
	});
};
$('fresh').querySelector('button').onclick = ({ currentTarget }) => copy(currentTarget, $('fresh').querySelector('pre').textContent);
$('set-discord').onsubmit = (event) => {
	event.preventDefault();
	run(() => call('panel_discord', { p_id: $('discord-id').value }));
};

if (key) run(() => call('panel')).then((ok) => ok && showRest());
