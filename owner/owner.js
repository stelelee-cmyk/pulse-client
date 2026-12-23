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
let key = sessionStorage.getItem('pulse-key'); // forgotten when the tab is closed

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
	$('error').textContent = '';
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
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function ago(time) {
	const minutes = Math.round((time - Date.now()) / 60_000);
	if (minutes > -60) return relative.format(minutes, 'minute');
	if (minutes > -48 * 60) return relative.format(Math.round(minutes / 60), 'hour');
	return relative.format(Math.round(minutes / 1440), 'day');
}

async function copy(button, text) {
	await navigator.clipboard.writeText(text);
	const before = button.textContent;
	button.textContent = 'Copied';
	setTimeout(() => { button.textContent = before; }, 1200);
}

/** One key. `main`: this is the main owner key, the only one that changes who has the panel. */
function row(player, main) {
	const locked = player.admin && !main;
	const change = (p_changes) => run(() => call('panel_change', { p_id: player.id, p_changes }));
	const tick = (name, label, disabled) => {
		const box = make('input', { type: 'checkbox', checked: player[name], disabled, onchange: async () => {
			if (!await change({ [name]: box.checked })) box.checked = player[name]; // never shows a right that was not really changed
		} });
		box.setAttribute('aria-label', label);
		return box;
	};
	const note = make('input', { value: player.note, maxLength: 100, disabled: locked, onchange: () => change({ note: note.value }) });
	note.setAttribute('aria-label', 'For');
	const until = make('input', { type: 'date', value: toInput(player.expires), disabled: locked || player.main, onchange: () => change({ expires: fromInput(until.value) }) });
	until.setAttribute('aria-label', 'Works until, empty means forever');
	const text = player.key
		? make('button', { type: 'button', className: 'key', title: 'Copy', textContent: player.key, onclick: ({ currentTarget }) => copy(currentTarget, player.key) })
		: player.main ? 'Main owner key' : 'Hidden';

	const over = player.expires && player.expires < Date.now();
	const state = player.revoked ? 'Turned off' : over ? 'Expired' : !player.linked ? 'Not used yet' : player.playing ? 'Playing now' : player.online ? 'Online' : player.seen ? `Last online ${ago(player.seen)}` : 'Never online';
	const status = make('small', { textContent: state, className: player.revoked || over ? 'bad' : player.online ? 'good' : '' });
	const unlink = make('button', { type: 'button', className: 'quiet', textContent: 'Unlink PC', title: 'The key can then be used on another PC', disabled: locked || !player.linked, onclick: () => change({ unlink: true }) });
	const off = make('button', { type: 'button', className: 'quiet', textContent: player.revoked ? 'Turn on' : 'Turn off', disabled: locked || player.main, onclick: () => change({ revoked: !player.revoked }) });
	const cells = [note, text, make('span', {}, player.name ?? 'Nobody', status), make('span', {}, until, make('small', { textContent: player.expires ? '' : 'Forever' })),
		tick('owner', 'Yellow owner icon', locked), tick('admin', 'Owner panel access', !main || player.main), make('span', {}, unlink, off)];
	return make('tr', {}, ...cells.map((cell) => make('td', {}, cell)));
}

function show({ main, discord, players }) {
	$('enter').hidden = true;
	$('panel').hidden = $('leave').hidden = false;
	$('discord-id').value = discord ?? '';
	$('give').hidden = !main;
	$('list').replaceChildren(...players.map((player) => row(player, main)));
}

// --- requests from the website ---
let page = 0;
async function showRequests(next = 0) {
	const requests = await call('requests', { p_page: next });
	page = next;
	const rows = requests.map(request);
	if (next === 0) $('requests').replaceChildren(...(rows.length ? rows : ['Nobody has asked for a key.']));
	else $('requests').append(...rows);
	$('older').hidden = requests.length < 20;
}
$('older').onclick = () => showRequests(page + 1).catch((error) => { $('error').textContent = error.message; });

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

$('enter').onsubmit = async (event) => {
	event.preventDefault();
	key = $('key').value.trim();
	if (!await run(() => call('panel'))) return;
	sessionStorage.setItem('pulse-key', key);
	$('key').value = '';
	showRequests().catch((error) => { $('error').textContent = error.message; });
};
$('leave').onclick = () => {
	sessionStorage.removeItem('pulse-key');
	location.reload();
};

for (const button of $('presets').children) {
	button.onclick = () => { $('until').value = button.dataset.days && toInput(Date.now() + button.dataset.days * 86_400_000); };
}
$('create').onsubmit = (event) => {
	event.preventDefault();
	run(async () => {
		const p_count = Number($('count').value);
		const answer = await call('panel_create', { p_note: $('note').value, p_expires: fromInput($('until').value), p_owner: $('owner').checked, p_admin: $('admin').checked, p_count });
		$('fresh').querySelector('pre').textContent = answer.players.slice(0, p_count).map((player) => player.key).join('\n'); // the newest are first
		$('fresh').hidden = false;
		$('admin').checked = false; // the next keys do not get the panel by accident
		return answer;
	});
};
$('fresh').querySelector('button').onclick = ({ currentTarget }) => copy(currentTarget, $('fresh').querySelector('pre').textContent);
$('discord').onsubmit = (event) => {
	event.preventDefault();
	run(() => call('panel_discord', { p_id: $('discord-id').value }));
};

if (key) run(() => call('panel')).then((ok) => ok && showRequests().catch((error) => { $('error').textContent = error.message; }));
