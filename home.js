'use strict';
// The newest versions, straight from GitHub. Without an answer the page only has no news.
async function news() {
	const answer = await fetch('https://api.github.com/repos/stelelee-cmyk/pulse-client/releases?per_page=4');
	if (!answer.ok) return;
	const cards = (await answer.json()).map(({ name, body, html_url, published_at }) => {
		const topics = [...body.matchAll(/^- \*\*(.+?):?\*\*/gm)].map(([, topic]) => make('li', { textContent: topic })); // every point of the notes begins with its topic in bold
		return make('a', { href: html_url }, make('time', { dateTime: published_at, textContent: day.format(new Date(published_at)) }), make('h3', { textContent: name }), make('ul', {}, ...topics.slice(0, 6)));
	});
	document.querySelector('#news div').replaceChildren(...cards);
	document.getElementById('news').hidden = !cards.length;
}
news().catch(() => {});
