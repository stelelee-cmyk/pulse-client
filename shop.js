'use strict';
/** What is worn only in the launcher or in the game. */
const ELSEWHERE = { emote: 'In the game: B', cape: 'Put it on in the launcher' };
const plural = (number, thing) => `${number} ${thing}${number === 1 ? '' : 's'}`;
let shop, me, capes = [];

// --- the player with the plus ---
/** Parts of the player down to the hips: width, height, depth, the corners on the skin of the part and of its outer layer, and the middle of the part in pixels from the top of the head. The same as in launcher/ui/character.js. */
const PARTS = (arm) => [[8, 8, 8, [0, 0], [32, 0], [0, 4], 0.5], [8, 12, 4, [16, 16], [16, 32], [0, 14], 0.25], [arm, 12, 4, [40, 16], [40, 32], [-4 - arm / 2, 14], 0.25], [arm, 12, 4, [32, 48], [48, 48], [4 + arm / 2, 14], 0.25], [4, 12, 4, [0, 16], [0, 32], [-2, 26], 0.25], [4, 12, 4, [16, 48], [0, 48], [2, 26], 0.25]];
function box(skin, [w, h, d], [u, v], [x, y], grow) {
	const sides = [[u + d, v + d, w, h, `translateZ(${d / 2}em)`], [u + 2 * d + w, v + d, w, h, `rotateY(180deg) translateZ(${d / 2}em)`], [u, v + d, d, h, `rotateY(-90deg) translateZ(${w / 2}em)`],
		[u + d + w, v + d, d, h, `rotateY(90deg) translateZ(${w / 2}em)`], [u + d, v, w, d, `rotateX(90deg) translateZ(${h / 2}em)`], [u + d + w, v, w, d, `rotateX(-90deg) scaleY(-1) translateZ(${h / 2}em)`]];
	const element = make('div', {}, ...sides.map(([left, top, width, height, transform]) => {
		const side = make('i');
		Object.assign(side.style, { width: `${width}em`, height: `${height}em`, margin: `${-height / 2}em ${-width / 2}em`, transform, backgroundImage: `url("${skin}")`, backgroundPosition: `${-left}em ${-top}em` });
		return side;
	}));
	Object.assign(element.style, { left: `${x}em`, top: `${y}em`, transform: `scale3d(${1 + 2 * grow / w}, ${1 + 2 * grow / h}, ${1 + 2 * grow / d})` });
	return element;
}
function showPlayer() {
	const skin = me?.skin ? `data:image/png;base64,${me.skin}` : 'img/skin.png';
	$('figure').replaceChildren(...PARTS(me?.slim ? 3 : 4).flatMap(([w, h, d, inner, outer, middle, grow]) => [box(skin, [w, h, d], inner, middle, 0), box(skin, [w, h, d], outer, middle, grow)]));
	$('tag').replaceChildren(make('img', { alt: '' }), me?.name ?? 'Your name');
}
const showColor = (color) => { $('tag').firstChild.src = sign(color); };

/** A tile for every color: the mouse or a click shows it before the name. */
function showColors({ colors, color }) {
	showColor(color ?? colors[0].color);
	const tiles = colors.map((step) => {
		const tile = make('button', { type: 'button', className: 'step' }, make('i'), plural(step.months, 'month'));
		tile.style.color = step.color;
		tile.onmouseenter = tile.onclick = () => showColor(step.color);
		return tile;
	});
	const [left, right] = document.querySelectorAll('.steps');
	left.replaceChildren(...tiles.filter((_, i) => i % 2 === 0));
	right.replaceChildren(...tiles.filter((_, i) => i % 2));
}

// --- what is for sale ---
/** The films of capes have up to 400 KB each. They come one after another and only when they are on the screen, so that the small pictures do not wait for them. */
let films = Promise.resolve();
const onScreen = new IntersectionObserver((seen) => {
	for (const { target: film } of seen.filter((entry) => entry.isIntersecting)) {
		onScreen.unobserve(film);
		films = films.then(() => { film.src = film.dataset.file; return film.decode(); }).catch(() => {});
	}
});
function picture({ id, kind, name, months, preview, live, by }) {
	const image = (src, className = '') => make('img', { src, alt: '', loading: 'lazy', className }), file = `img/cosmetics/${id}.png`;
	if (kind === 'plus') return [image(sign(shop.colors.findLast((step) => step.months <= (shop.color ? shop.months : 0) + months).color))];
	if (kind === 'cape') {
		const still = `data:image/jpeg;base64,${preview}`;
		if (!live || by !== 'Pulse') return [image(still)];
		// a film: its pictures are one under another; without it the cape does not move
		const film = make('img', { alt: '', className: 'film' });
		film.dataset.file = `img/capes/live/${name.toLowerCase().replaceAll(' ', '_')}.jpg`;
		film.onload = () => film.style.setProperty('--pictures', Math.round(film.naturalHeight * 5 / film.naturalWidth / 8));
		film.onerror = () => film.replaceWith(image(still));
		onScreen.observe(film);
		return [make('i', { style: `background-image: url("${still}")` }, film)];
	}
	if (kind === 'wings') return [image(file, 'left'), image(file)];
	return [image(file)];
}
function item(thing) {
	const { id, kind, name, price, until, by, live } = thing, worn = shop[kind] === id, owned = thing.owned && !until; // what came with a bundle for some days can be bought
	const button = make('button', { type: 'button', className: owned ? 'quiet' : 'primary', disabled: worn || owned && kind in ELSEWHERE || !owned && (shop.coins ?? -1) < price });
	button.textContent = worn ? 'You wear this' : !owned ? price ? plural(price, 'coin') : 'Free' : ELSEWHERE[kind] ?? 'Put on';
	button.onclick = () => run(async () => {
		if (!owned) {
			if (price && !confirm(`Buy ${kind === 'plus' ? 'Pulse+ for ' : ''}${name} for ${plural(price, 'coin')}?`)) return;
			const next = await call('buy', { p_item: id, p_price: price });
			capes = capes.map((cape) => (cape.hash === id ? { ...cape, owned: true, until: null } : cape));
			show(next);
		} else {
			await call('equip', { p_kind: kind, p_item: id });
			show(await call('shop'));
		}
	}, button);
	return make('article', { className: 'item' }, make('span', { className: `picture ${kind}` }, ...picture(thing)), make('h3', { textContent: name }), make('p', { className: 'hint', textContent: [until ? `Yours until ${day.format(until)}` : owned && 'Yours', by && `By ${by}`, live && 'GIF'].filter(Boolean).join(', ') || '\u00a0' }), button);
}

/** Several things for one price. One with things for some days can be bought again, and they stay longer. */
function bundle({ id, name, price, days, until, things }) {
	const all = !days && things.every(({ owned }) => owned), some = things.filter(({ owned }) => owned).length;
	const button = make('button', { type: 'button', className: all ? 'quiet' : 'primary', disabled: all || (shop.coins ?? -1) < price, textContent: all ? 'You have all of it' : price ? plural(price, 'coin') : 'Free' });
	button.onclick = () => run(async () => {
		if (price && !confirm(`Buy ${name} for ${plural(price, 'coin')}?`)) return;
		show(await call('buy', { p_item: id, p_price: price }));
		capes = [];
		await moreCapes(); // some of them are in the bundle
	}, button);
	return make('article', { className: 'item' }, make('div', { className: 'inside' }, ...things.map((thing) => make('span', { className: `picture ${thing.kind}`, title: thing.name }, ...picture(thing)))), make('h3', { textContent: name }),
		make('p', { textContent: things.map((thing) => (thing.kind === 'plus' ? `Pulse+ for ${thing.name}` : thing.name)).join(', ') }),
		make('p', { className: 'hint', textContent: [days ? `Yours for ${plural(days, 'day')}` : 'Yours forever', until && `in the Store until ${day.format(until)}`, some && !all && `you have ${some} of them already`].filter(Boolean).join(', ') }), button);
}

const showCapes = () => $('cape').replaceChildren(...capes.map((cape) => item({ ...cape, id: cape.hash, kind: 'cape' })));
function show(next) {
	shop = next;
	$('sign-in').hidden = shop.coins !== null;
	$('coins').textContent = shop.coins === null ? '' : plural(shop.coins, 'coin');
	$('have').textContent = !shop.color ? '' : shop.until ? `You have Pulse+ until ${day.format(shop.until)}.` : 'You have Pulse+ forever.';
	showColors(shop);
	$('bundle').replaceChildren(...shop.bundles.map(bundle));
	for (const part of document.querySelectorAll('.bundles')) part.hidden = !shop.bundles.length;
	for (const kind of ['plus', 'emote', 'wings', 'pet', 'hat']) $(kind).replaceChildren(...shop.items.filter((entry) => entry.kind === kind).map(item));
	showCapes();
}
async function moreCapes() {
	const next = await call('market', { p_page: capes.length / 24, p_previews: true });
	capes.push(...next);
	$('more-capes').hidden = next.length < 24;
	showCapes();
}
$('more-capes').onclick = ({ currentTarget }) => run(moreCapes, currentTarget);
showPlayer();
run(async () => {
	show(await call('shop'));
	await moreCapes();
	document.getElementById(location.hash.slice(1))?.scrollIntoView(); // the capes came later and pushed the opened section down
	if (shop.coins === null) return;
	me = await call('account');
	showPlayer();
	showColors(shop);
});
