import {nextGatherings} from './calendar-model.mjs';
import {refreshEvents} from './events.mjs';
import {parseSlashInput} from './ocs-event-commands.mjs';
import {baseurl, pythonURI, fetchOptions} from '../api/config.js';

const base = pythonURI + '/api/community';
async function request(path, method = 'GET', body) {
    const multipart = body instanceof FormData;
    const response = await fetch(base + path, {...fetchOptions, method, cache:'no-store',
        signal:AbortSignal.timeout(12000), headers: multipart ? {} : fetchOptions.headers, body: multipart ? body : JSON.stringify(body)});
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw Object.assign(new Error(data.message || 'Community service unavailable.'), {status: response.status});
    }
    return response.json();
}
export {request as communityRequest};
function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
}
function when(event) {
    return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:event.timezone})
        .format(new Date(event.starts_at_utc)) + ' · ' + event.timezone;
}
function eventCard(event) {
    const card = node('article', '', 'ocs__card ocs__stack');
    card.append(node('h3',event.title),node('p',when(event) + ' · ' + event.location),
        node('p',event.description,'ocs__description'));
    return card;
}
function photoRow(photo) {
    const figure = node('figure','','ocs__stack ocs__grid-cell');
    const img = node('img','','ocs__image-frame');
    img.src = pythonURI + photo.image; img.alt = photo.alt; img.loading = 'lazy';
    figure.append(img,node('figcaption',photo.caption + ' · ' + photo.credit));
    return figure;
}
const upcoming = () => request('/events?from=' + encodeURIComponent(new Date().toISOString()));
export async function refreshCommunity(root = document) {
    await Promise.all(Array.from(root.querySelectorAll('[data-community-feed]'), async slot => {
        try {
            const isEvents = slot.dataset.communityFeed === 'events';
            const data = isEvents ? (await upcoming()).filter(e => e.state === 'published') : await request('/photos');
            const limit = Number(slot.dataset.limit) || data.length;
            slot.replaceChildren(...data.slice(0, limit).map(isEvents ? eventCard : photoRow));
            if (isEvents) refreshEvents(slot.parentElement);
        } catch {
            slot.replaceChildren(node('p','Live updates are temporarily unavailable.','ocs__description'));
        }
    }));
}
export async function command(text, slot) {
    const parsed = parseSlashInput(text);
    const tools = document.getElementById('chat-event-tools');
    slot.replaceChildren();
    tools.hidden = true;
    if (!parsed) {
        slot.append(node('p','Use /event for gatherings or /photo for event albums.'));
        return;
    }
    if (!tools.hasChildNodes()) {
        tools.append(document.getElementById('chat-event-template').content.cloneNode(true));
    }
    tools.hidden = false;
    if (parsed.command.name === 'event') {
        let live = [];
        try { live = await upcoming(); }
        catch { slot.append(node('p','Live event updates are temporarily unavailable.')); }
        const entries = nextGatherings(live, 2);
        slot.append(...entries.map(eventCard));
        if (!entries.length) slot.append(node('p','No gatherings listed for the next 14 days.'));
    }
    const {openEventTools} = await import('./photo-manager.mjs');
    await openEventTools(parsed.rest, parsed.command.name);
    if (parsed.command.name === 'event') {
        const calendar = node('a', 'View all gatherings →');
        calendar.href = baseurl + '/events/';
        slot.append(calendar);
    }
}
