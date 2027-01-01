// Reads what a job ad says about visas. Only a clear offer counts: a question, a "no" or a "maybe" doesn't.

const HTML = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', bull: '•' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => { if (e[0] !== '#') return HTML[e.toLowerCase()] ?? m; const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : ' '; });
/** The words of an ad, with a new line where a paragraph or a bullet ends. Greenhouse sends its HTML escaped, so it's decoded first. */
export const plain = (html) => decode(decode(String(html ?? '')).replace(/<(?:br|\/p|\/li|\/h\d|\/div|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

const TOPIC = /\bsponsor|\bvisas?\b|\bwork permits?\b|\bH-?1B\b|\bimmigration\b/i;
const ABOUT = /\b(?:visas?|H-?1B|work permits?|work authori[sz]ation|immigration|right to work|green cards?)\b/i;
const NO = /\b(?:no|not|unable|cannot|without|never|neither|nor|excluding|ineligible|unavailable|isn['’]t|aren['’]t|don['’]t|doesn['’]t|can['’]t|won['’]t|must (?:already )?(?:have|be|possess|hold)|only consider|limited to|case[- ]by[- ]case|may be (?:considered|available|able|offered|provided|possible)|might|niet|geen|nicht|keine?n?|only (?:\w+ ){0,6}(?:an )?existing)\b/i;
// "We can't sponsor visas for every role" still means that they sponsor.
const MILD = /[^.]*(?:\bnot\b|n['’]t\b|\bunable\b)[^.,;]*\b(?:for|in|to) (?:every|all|each)\b[^.]*\b(?:role|candidate|position|case|applicant)s?\b[^.]*/gi;
const MAY = /\b(?:whether|to be confirmed|potential (?:\w+ )?sponsorship|(?:sponsorship|support) (?:is )?(?:considered|possible)|sponsorship: possible|if offered|based on (?:job )?performance|may not|depending|subject to|exceptional|in some cases|certain (?:roles|positions|cases)|if eligible|where (?:possible|applicable)|for the right candidate)\b/i;
const YES = [
    /\b(?:visas?|H-?1B|work permits?|immigration)(?: (?:and|&|or|\/) ?\w+| ?\/ ?\w+)? (?:sponsorship|support|assistance)\b[^?]{0,40}\b(?:is |are )?(?:available|offered|provided|included|possible|yes)\b/i,
    /\b(?:we|company|our team)\b[^?]{0,40}\b(?:sponsors?|offers?|provides?|supports?|covers?|helps? with|assists? with|handles?)\b[^?]{0,60}\b(?:visas?|H-?1B|work permits?|immigration)\b/i,
    /\b(?:visas?|H-?1B) sponsorship\s*[:–—-]\s*(?:yes|available|offered|provided)\b/i,
    /\bsponsorship (?:is )?(?:available|offered|provided)\b/i,
    /\b(?:open|happy|willing|able) to (?:sponsor|provid(?:e|ing) sponsorship|offer(?:ing)? sponsorship)\b/i,
    /\b(?:will|can|do) sponsor\b[^?]{0,40}\b(?:visas?|H-?1B|work)\b/i,
];
// A short line of its own, as in a list of benefits: "Visa sponsorship and relocation support".
const BENEFIT = /^(?:[-•*·–—\W]*)(?:(?:full|generous|comprehensive|international|relocation|and|&|\+|assistance|support|package|with|including|,|\/) ?)*(?:visas?|H-?1B|immigration|work permit)(?:[ /&+,]+\w+){0,3} (?:sponsorship|support|assistance)\b[^?:]{0,60}$/i;

// Work on visas or staff benefits is part of these jobs, so a loose line about it says nothing about an offer.
const DUTY = /\b(?:HR|human resources|people (?:operations|ops|program|partner|support|team)|immigration|mobility|visas?)\b/i;
const calm = (s) => s.replace(/\bU\.\s?S\.(?:\s?A\.)?/g, 'US').replace(/\bU\.\s?K\.?/g, 'UK').replace(/\b(e\.g|i\.e|etc|ex|incl|approx|vs)\./gi, (m, w) => w.replace('.', ''));

const short = (s, at, size) => { const words = s.split(' '); if (words.length <= 14) return s; let n = 0; let i = 0; while (i < words.length && n + words[i].length < at) { n += words[i].length + 1; i += 1; } const from = Math.max(0, Math.min(i - 2, words.length - 14)); return `${from ? '… ' : ''}${words.slice(from, from + 14).join(' ')}${from + 14 < words.length ? ' …' : ''}`; };
/** The words that offer a visa, at most 14 of them, false for a clear "no", or null when the ad doesn't say. One "no" anywhere outweighs everything. */
export function stance(text, title = '') {
    if (!TOPIC.test(text ?? '')) return null;
    let found = null; const lines = calm(String(text ?? '')).split('\n'); const duty = DUTY.test(title);
    for (const [n, line] of lines.entries()) {
        if (!TOPIC.test(line)) continue;
        // A heading with the answer below it, and a sentence that goes on from the line above.
        if (/^\W*(?:visa |work |H-?1B )?(?:sponsorship|visas?)\W*$/i.test(line) && /^\W*(?:no\b|none|not |n\/a|unavailable|unfortunately)/i.test(lines[n + 1] ?? '')) return false;
        if (/^[a-z]/.test(line) && /[^.!?:;]$/.test(lines[n - 1] ?? '') && NO.test(lines[n - 1]) && lines[n - 1].length > 25) return false;
        const clearance = /\b(?:clearance|licen[cs]|certificat|qualification|accreditat|training|degree)/i.test(line);
        for (let s of line.split(/(?<=[.!?])\s+(?![a-z])|(?<=;)\s+/)) {
            s = s.trim(); if (!TOPIC.test(s)) continue; const mild = s.replace(MILD, ''); if (!mild.trim()) continue;
            if ((ABOUT.test(mild) || /sponsorship/i.test(mild)) && NO.test(mild)) { if (/sponsor|visa|H-?1B/i.test(mild)) return false; continue; }
            if (s.endsWith('?') || MAY.test(s) || found) continue;
            if (/\bsponsor/i.test(s) && !ABOUT.test(s) && (clearance || /\b(?:financial|study|tuition) sponsorship/i.test(s) || !/sponsorship (?:is )?(?:available|offered|provided)/i.test(s))) continue; // the sponsor of a project, a study or a team
            if (/\b(?:event|executive|brand|clinical|sports?|athlete|corporate|study|conference|partner(?:ship)?|trial) sponsor|sponsorships? (?:deals?|sales|packages?|opportunit|activation|strateg|partner)/i.test(s)) continue;
            if (/\b(?:end-to-end|processing of|expertise|navigat(?:e|ing)|immigration (?:system|law|cases?|firm)|(?:international|client) project work|first offer|business travel|advise|oversee|playbooks?|vendors?|cross-functional|team supports)\b/i.test(s)) continue; // the work itself is about visas
            const hit = YES.map((r) => r.exec(s)).find(Boolean) ?? (s.length < 110 && !duty ? BENEFIT.exec(s) : null); if (!hit) continue;
            if (/\b(?:visa (?:card|debit|checkout|inc|network|direct|gift)|visa (?:&|and) mastercard|mastercard)\b/i.test(s)) continue;
            if (/\b(?:clients?|customers?|employees?|candidates?)['’]? (?:visa|immigration)|(?:prepare|process|manage|managing|coordinate|coordinating|administer)\b[^.]{0,40}\b(?:visa|immigration|h-?1b)/i.test(s)) continue; // the work itself is about visas
            found = short(s.replace(/^[-•*·–—\s]+/, ''), hit.index, 14);
        }
    }
    return found;
}
/** Only the words of an offer, or null. */
export const offer = (text, title) => stance(text, title) || null;
