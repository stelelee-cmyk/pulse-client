'use strict';
/** Secrets of the requests from this browser, by their number. Whoever has the secret gets the key. */
const secrets = JSON.parse(localStorage.getItem('pulse-requests') ?? '{}');
const NAMES = { open: 'Waiting', approved: 'Approved', declined: 'Declined' };
let page = 0;

const when = (time) => make('time', { dateTime: new Date(time).toISOString(), textContent: day.format(time) });
const status = (name) => make('span', { className: `status ${name}`, textContent: NAMES[name] });

async function loadList(next) {
	const requests = await call('requests', { p_page: next });
	const rows = requests.map(({ id, name, body, status: now, created, replies }) => make('a', { className: 'request', href: `#${id}` },
		status(now), make('b', { textContent: name + (secrets[id] ? ' (you)' : '') }), when(created), make('p', { textContent: body }),
		make('small', { textContent: `${replies} ${replies === 1 ? 'answer' : 'answers'}` })));
	page = next;
	if (next === 0) $('list').replaceChildren(...(rows.length ? rows : [make('p', { className: 'hint', textContent: 'Nobody has asked yet.' })]));
	else $('list').append(...rows);
	$('more').hidden = requests.length < 20;
}

function showThread(request) {
	$('question').replaceChildren(status(request.status), make('h1', { textContent: request.name }), when(request.created), make('p', { textContent: request.body }));
	$('given').hidden = !request.key;
	$('given-key').textContent = request.key ?? '';
	$('answers').replaceChildren(...request.answers.map(({ name, staff, body, created }) => make('article', { className: `answer ${staff ? 'staff' : ''}` },
		make('b', { textContent: staff ? `${name} (Pulse team)` : name }), when(created), make('p', { textContent: body }))));
	$('reply').hidden = !request.mine && !licenseKey();
	$('reply-hint').hidden = !$('reply').hidden;
}

/** The address has the number of the open request: requests.html#12 */
const open = () => Number(location.hash.slice(1)) || null;
function route() {
	const id = open();
	$('board').hidden = Boolean(id);
	$('thread').hidden = true;
	run(async () => {
		if (!id) return loadList(0);
		const request = await call('request', { p_id: id, p_secret: secrets[id] ?? null });
		if (open() !== id) return; // another one was opened in the meantime
		showThread(request);
		$('thread').hidden = false;
	});
}
window.onhashchange = route;

$('more').onclick = ({ currentTarget }) => run(() => loadList(page + 1), currentTarget);
$('ask').onsubmit = (event) => {
	event.preventDefault();
	run(async () => {
		const secret = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
		const { id } = await call('request_key', { p_name: $('nick').value, p_body: $('text').value, p_secret: secret });
		secrets[id] = secret;
		localStorage.setItem('pulse-requests', JSON.stringify(secrets));
		$('ask').reset();
		location.hash = id;
	}, event.submitter);
};
$('reply').onsubmit = (event) => {
	event.preventDefault();
	run(async () => {
		showThread(await call('request_reply', { p_id: open(), p_body: $('reply-text').value, p_secret: secrets[open()] ?? null }));
		$('reply').reset();
	}, event.submitter);
};
$('copy').onclick = async () => {
	await navigator.clipboard.writeText($('given-key').textContent);
	$('copy').textContent = 'Copied';
};
route();
