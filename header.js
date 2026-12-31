'use strict';
// The bars at the top of every page and the light or dark colors. It runs before the page is drawn, so that nothing jumps.
{
	const page = location.pathname.split('/').pop() || './', github = 'https://github.com/stelelee-cmyk/pulse-client';
	document.documentElement.classList.toggle('light', localStorage.getItem('pulse-theme') === 'light');
	const icon = (shapes, more = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${more}>${shapes}</svg>`;
	const link = ([href, name]) => `<a href="${href}"${href === page ? ' aria-current="page"' : ''}>${name}</a>`;
	const first = [['./#news', 'News'], [`${github}/releases`, 'Changelog'], ['./#mods', 'Features'], ['./#staff', 'Staff'], ['requests.html', 'Support'], ['profile.html', 'Profile'], ['shop.html#plus-title', 'Pulse<i>+</i>']];
	const socials = [[github, 'GitHub'], ['https://nuga.bitpair.dev/', 'Nuga Development'], ['https://chokydev.github.io/', 'chokydev']], store = ['shop.html', 'Store'];
	document.currentScript.insertAdjacentHTML('beforebegin', `
		<header>
			<a id="brand" href="./"><img src="img/emblem.svg" alt="">Pulse Client</a>
			<span id="online" hidden>${icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>')}<span></span></span>
			<a class="icon" href="shop.html" aria-label="Store">${icon('<path d="M2 4h3l2.4 11.4a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.5-1.2L21 8.5H6"/><circle cx="9.5" cy="20.5" r="1.2"/><circle cx="17" cy="20.5" r="1.2"/>')}<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 1.5 3.2 6.8 7.3 1-5.3 5.2 1.3 7.4L12 18.3l-6.5 3.6 1.3-7.4L1.5 9.3l7.3-1z"/></svg></a>
			<button type="button" class="icon" id="theme" aria-label="Light or dark">${icon('<path d="M20.5 14.3A8.6 8.6 0 0 1 9.7 3.5a8.6 8.6 0 1 0 10.8 10.8z"/>', 'class="moon"')}${icon('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>', 'class="sun"')}</button>
			<a id="download" href="./#get">Download</a>
			<button type="button" id="open-all" popovertarget="all">${icon('<path d="M3 5.5h18M3 12h18M3 18.5h18"/>')}<span>Menu</span></button>
			<nav id="menu" aria-label="Main menu">${first.map(link).join('')}<div id="socials"><button type="button">Socials ${icon('<path d="m6 9 6 6 6-6"/>')}</button><div>${socials.map(link).join('')}</div></div>${link(store)}</nav>
		</header>
		<nav id="all" popover aria-label="All pages"><button type="button" class="icon" popovertarget="all" popovertargetaction="hide" aria-label="Close">${icon('<path d="M5 5l14 14M19 5 5 19"/>')}</button>${[['./', 'Home'], store, ...first].map(link).join('')}<h2>Socials</h2>${socials.map(link).join('')}</nav>`);
	document.getElementById('theme').onclick = () => localStorage.setItem('pulse-theme', document.documentElement.classList.toggle('light') ? 'light' : 'dark');
	const all = document.getElementById('all');
	all.onclick = ({ target }) => target.closest('a') && all.hidePopover();
}
