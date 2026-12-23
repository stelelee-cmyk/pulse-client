'use strict';
// For the profile and the requests. The page itself has no rights: the database checks the key and the secret with every call (supabase/schema.sql).
const API = 'https://gvetwdnorcqzvhczekbh.supabase.co/rest/v1/rpc/';
const PUBLIC_KEY = 'sb_publishable_rsHSOPosQBoauOJvse5Cmg_CjJ9HLpf';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...children) => {
	const element = Object.assign(document.createElement(tag), props);
	element.append(...children);
	return element;
};
const day = new Intl.DateTimeFormat('en', { dateStyle: 'long' });
/** The license key, the same one as in the owner panel; forgotten when the tab is closed. */
const licenseKey = () => sessionStorage.getItem('pulse-key');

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
