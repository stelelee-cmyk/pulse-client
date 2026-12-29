'use strict';
/** The face with the hat over it: 8x8 pixels of the skin. */
function drawFace(png) {
	if (!png) return;
	const skin = make('img', { onload: () => {
		const canvas = $('face').getContext('2d');
		for (const x of [8, 40]) canvas.drawImage(skin, x, 8, 8, 8, 0, 0, 8, 8);
	} });
	skin.src = `data:image/png;base64,${png}`;
}

function show(me) {
	$('enter').hidden = true;
	$('profile').hidden = false;
	const icon = (file, name) => make('img', { src: `img/${file}.png`, alt: name, title: name });
	$('name').replaceChildren(me.name ?? 'No name yet', ...(me.plus && me.badge !== 'verified' ? [icon(`cosmetics/plus${me.plus}`, `Pulse${'+'.repeat(me.plus)}`)] : []), ...(['both', 'verified'].includes(me.badge) ? [icon('verified', 'Verified')] : []));
	$('kind').textContent = [me.plus && `Pulse${'+'.repeat(me.plus)}`, me.name ? (me.premium ? 'Microsoft account' : 'Offline account') : 'Add an account in the launcher'].filter(Boolean).join('  ·  ');
	drawFace(me.skin);
	const left = me.expires && Math.ceil((me.expires - Date.now()) / 86_400_000), over = me.expires && me.expires <= Date.now();
	$('license').className = me.revoked || over ? 'bad' : '';
	$('state').textContent = me.revoked ? 'Turned off by the owner' : over ? 'Expired' : 'Your license works';
	$('until').textContent = !me.expires ? 'Forever' : `${over ? 'Until' : 'Expires'} ${day.format(me.expires)}`;
	$('left').textContent = !me.expires || me.revoked ? '' : over ? 'Ask the owner for a new one.' : left === 1 ? 'Less than a day left' : `${left} days left`;
	const facts = [['Key since', day.format(me.created)], ['PC', me.linked ? 'Linked to your PC' : 'Not used yet'], ['Last online', me.seen ? day.format(me.seen) : 'Never'], ['Friends', me.friends], ['Coins', me.coins ?? 0]];
	$('facts').replaceChildren(...facts.map(([name, value]) => make('div', {}, make('dt', { textContent: name }), make('dd', { textContent: value }))));
	$('panel').hidden = !me.admin;
}

$('enter').onsubmit = (event) => {
	event.preventDefault();
	const key = $('key').value.trim();
	run(async () => {
		show(await call('account', {}, key));
		localStorage.setItem('pulse-key', key);
		$('key').value = '';
	}, event.submitter);
};
$('leave').onclick = () => {
	localStorage.removeItem('pulse-key');
	location.reload();
};
if (licenseKey()) run(async () => show(await call('account')));
