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
/** Our sign as a picture: white, or with Pulse+ violet and with a plus in the color of its months. The same is in launcher/ui/app.js. */
const sign = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${color ? 102 : 90} 90" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M6 47h20l10 32L50 6l12 41h22" stroke="${color ? '#dc55ff' : '#fff'}" stroke-width="11"/>${color ? `<path d="M85 6v22M74 17h22" stroke="${color}" stroke-width="10"/>` : ''}</svg>`)}`;
/** The license key. The browser remembers it until the player signs out. */
const licenseKey = () => localStorage.getItem('pulse-key');

async function call(name, body = {}, key = licenseKey()) {
	const headers = { apikey: PUBLIC_KEY, 'content-type': 'application/json', ...(key && { 'x-pulse-key': key }) };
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
