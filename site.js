'use strict';
// For all pages. A page itself has no rights: the database checks the key and the secret with every call (supabase/schema.sql).
const API = 'https://gvetwdnorcqzvhczekbh.supabase.co/rest/v1/rpc/';
const PUBLIC_KEY = 'sb_publishable_rsHSOPosQBoauOJvse5Cmg_CjJ9HLpf';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...children) => {
	const element = Object.assign(document.createElement(tag), props);
	element.append(...children);
	return element;
};
const day = new Intl.DateTimeFormat('en', { dateStyle: 'long' });
/** art/emblem.svg without the stars. */
const EMBLEM = '<path d="M61 357V186Q61 146 89.3 117.7L128.7 78.3Q157 50 197 50H315Q355 50 383.3 78.3L422.7 117.7Q451 146 451 186V357" fill="none" stroke-width="30"/><path stroke="none" d="M96 366L172.9 241Q176 236 179.4 241L210.6 287Q214 292 216.1 286.4L273.9 133.6Q276 128 279 133.2L414 366zM285.8 117A62 62 0 1 1 348 224.3zM25 366H487V378H462V390H487V402H440V414H400V426H418V438H350V450H366V462H316V474H196V462H170V450H112V438H130V426H60V414H92V402H38V390H58V378H25z"/>';
/** Our sign as a picture: the emblem in white, or with Pulse+ in violet and with a plus in the color of its months. The same is in launcher/ui/app.js. */
const sign = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 32 ${color ? 640 : 468} 446"><g fill="${color ? '#dc55ff' : '#fff'}" stroke="${color ? '#dc55ff' : '#fff'}">${EMBLEM}</g>${color ? `<path d="M577 60v150M502 135h150" stroke="${color}" stroke-width="50" stroke-linecap="round"/>` : ''}</svg>`)}`;
/** The license key. The browser remembers it until the player signs out. */
const licenseKey = () => localStorage.getItem('pulse-key');
/** A number of this browser: the launcher shows the player who uses the key, and there they can remove a browser. */
function browserNumber() {
	const number = localStorage.getItem('pulse-browser') ?? crypto.randomUUID();
	localStorage.setItem('pulse-browser', number);
	return number;
}

async function call(name, body = {}, key = licenseKey()) {
	const headers = { apikey: PUBLIC_KEY, 'content-type': 'application/json', ...(key && { 'x-pulse-key': key, 'x-pulse-browser': browserNumber() }) };
	const response = await fetch(API + name, { method: 'POST', headers, body: JSON.stringify(body) }).catch(() => {
		throw new Error('The server does not answer. Check your internet and try again.');
	});
	const answer = await response.json().catch(() => null);
	if (!response.ok) throw new Error(response.status === 404 && answer?.code === 'PGRST202' ? 'This page is not ready yet. Try again later.' : answer?.message ?? 'Something went wrong. Try again later.');
	return answer;
}

/** Runs an action of the player; an error is shown at the top, and the button waits. */
async function run(action, button) {
	$('error').textContent = '';
	if (button) button.disabled = true;
	try {
		await action();
	} catch (error) {
		$('error').textContent = error.message;
		$('error').scrollIntoView({ block: 'center' });
	}
	if (button) button.disabled = false;
}

/** At the top of every page: how many play or have the launcher open right now. Without an answer there is no number. */
call('players_online', {}, null).then((count) => {
	$('online').lastElementChild.textContent = `${count.toLocaleString('en')} online`;
	$('online').hidden = false;
}).catch(() => {});
