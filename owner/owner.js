'use strict';
// The page itself has no rights: the database checks the owner key with every call (panel functions in supabase/schema.sql).
const API = 'https://gvetwdnorcqzvhczekbh.supabase.co/rest/v1/rpc/';
const PUBLIC_KEY = 'sb_publishable_rsHSOPosQBoauOJvse5Cmg_CjJ9HLpf';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...children) => {
	const element = Object.assign(document.createElement(tag), props);
	element.append(...children);
	return element;
};
let key = sessionStorage.getItem('pulse-key'); // forgotten when the tab is closed
let known = [];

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

function row(player) {
	const change = (p_changes) => run(() => call('panel_change', { p_id: player.id, p_changes }));
	const note = make('input', { value: player.note, maxLength: 100, onchange: () => change({ note: note.value }) });
	note.setAttribute('aria-label', 'For');
	const until = make('input', { type: 'date', value: toInput(player.expires), disabled: player.admin, onchange: () => change({ expires: fromInput(until.value) }) });
	until.setAttribute('aria-label', 'Works until, empty means forever');
	const owner = make('input', { type: 'checkbox', checked: player.owner, onchange: () => change({ owner: owner.checked }) });
	owner.setAttribute('aria-label', 'Yellow owner icon');
	const text = player.key
		? make('button', { type: 'button', className: 'key', title: 'Copy', textContent: player.key, onclick: ({ currentTarget }) => copy(currentTarget, player.key) })
		: 'Your main owner key';

	const over = player.expires && player.expires < Date.now();
	const state = player.revoked ? 'Turned off' : over ? 'Expired' : !player.linked ? 'Not used yet' : player.playing ? 'Playing now' : player.online ? 'Online' : player.seen ? `Last online ${ago(player.seen)}` : 'Never online';
	const status = make('small', { textContent: state, className: player.revoked || over ? 'bad' : player.online ? 'good' : '' });
	const unlink = make('button', { type: 'button', className: 'quiet', textContent: 'Unlink PC', title: 'The key can then be used on another PC', disabled: !player.linked, onclick: () => change({ unlink: true }) });
	const off = make('button', { type: 'button', className: 'quiet', textContent: player.revoked ? 'Turn on' : 'Turn off', disabled: player.admin, onclick: () => change({ revoked: !player.revoked }) });
	const cells = [note, text, make('span', {}, player.name ?? 'Nobody', status), make('span', {}, until, make('small', { textContent: player.expires ? '' : 'Forever' })), owner, make('span', {}, unlink, off)];
	return make('tr', {}, ...cells.map((cell) => make('td', {}, cell)));
}

function show({ discord, players }) {
	$('enter').hidden = true;
	$('panel').hidden = $('leave').hidden = false;
	$('discord-id').value = discord ?? '';
	$('list').replaceChildren(...players.map(row));
	const fresh = players.filter((player) => known.length && !known.includes(player.id));
	if (fresh.length) {
		$('fresh').querySelector('pre').textContent = fresh.map((player) => player.key).join('\n');
		$('fresh').hidden = false;
	}
	known = players.map((player) => player.id);
}

$('enter').onsubmit = async (event) => {
	event.preventDefault();
	key = $('key').value.trim();
	if (!await run(() => call('panel'))) return;
	sessionStorage.setItem('pulse-key', key);
	$('key').value = '';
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
	run(() => call('panel_create', { p_note: $('note').value, p_expires: fromInput($('until').value), p_owner: $('owner').checked, p_count: Number($('count').value) }));
};
$('fresh').querySelector('button').onclick = ({ currentTarget }) => copy(currentTarget, $('fresh').querySelector('pre').textContent);
$('discord').onsubmit = (event) => {
	event.preventDefault();
	run(() => call('panel_discord', { p_id: $('discord-id').value }));
};

if (key) run(() => call('panel'));
