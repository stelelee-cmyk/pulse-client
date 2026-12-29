'use strict';
function item({ id, kind, name, price, owned }, shop) {
	const worn = shop[kind] === id, kept = owned && { emote: 'In the game: B', plus: 'Always on' }[kind];
	const early = kind === 'plus' && !owned && shop.items.find((level) => level.kind === kind && !level.owned).id !== id; // every level needs the one before
	const button = make('button', { type: 'button', className: owned ? 'quiet' : 'primary', disabled: worn || kept || early || !owned && (shop.coins ?? 0) < price });
	button.textContent = worn ? 'You wear this' : kept || (owned ? 'Put on' : `${price} coins`);
	button.onclick = () => run(async () => {
		if (!owned) {
			if (!confirm(`Buy ${name} for ${price} coins?`)) return;
			show(await call('buy', { p_item: id }));
		} else {
			await call('equip', { p_kind: kind, p_item: id });
			show(await call('shop'));
		}
	}, button);
	const image = (className) => make('img', { src: `img/cosmetics/${id}.png`, alt: '', loading: 'lazy', className });
	const picture = make('span', { className: `picture ${kind}` }, ...(kind === 'wings' ? [image('left'), image('right')] : [kind === 'pet' ? make('i', {}, image('')) : image('')]));
	return make('article', { className: 'item' }, picture, make('h3', { textContent: name }), make('p', { className: 'hint', textContent: owned ? 'Yours' : early ? 'After the level before it' : '\u00a0' }), button);
}

function show(shop) {
	$('sign-in').hidden = shop.coins !== null;
	$('coins').textContent = shop.coins === null ? '' : `${shop.coins} coins`;
	for (const kind of ['plus', 'emote', 'wings', 'pet', 'hat']) $(kind).replaceChildren(...shop.items.filter((entry) => entry.kind === kind).map((entry) => item(entry, shop)));
}
run(async () => show(await call('shop')));
