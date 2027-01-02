// Reads the public job feeds of every company in companies.txt and lists the jobs whose ad offers a visa.
// Node 22, nothing to install. The list is written to the folder you run it from: node daily/update.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { countryLabel, countryOf } from './places.mjs';
import { offer, plain } from './visa.mjs';

const AGENT = 'Mozilla/5.0 (compatible; ListapalVisaJobs/1.0; +https://github.com/listapal/visa-sponsorship-jobs)';
const STATE = '.state/jobs.json'; const DAY = 86400000; const now = Date.now(); const today = new Date(now).toISOString().slice(0, 10);
const STOP = now + Number(process.env.MINUTES ?? 120) * 60000; const LIMIT = Number(process.env.COMPANIES ?? Infinity);
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }); const enc = encodeURIComponent;
const iso = (v) => { const t = typeof v === 'number' ? v : Date.parse(v ?? ''); return Number.isFinite(t) && t > 0 && t < now + DAY ? new Date(t).toISOString().slice(0, 10) : ''; };

// One request at a time per system, with a pause in between. Slower still when a system says so.
const HOSTS = { greenhouse: 130, ashby: 260, lever: 260, workable: 2000, recruitee: 400, personio: 1000, teamtailor: 400, pinpoint: 500 };
// Some systems ask for a break after a few hundred companies, so those are read in turns, a part each day. What we read stays for two weeks at most.
const MOST = { workable: 450, personio: 1500 }; const KEEP = { workable: 14, personio: 14 };
function line(gap, why) {
    const note = (k) => { why[k] = (why[k] ?? 0) + 1; }; let next = 0; let pause = gap; let refused = 0;
    return async (url, as = 'json') => {
        for (let i = 0; i < 4; i += 1) {
            const over = () => { if (Date.now() <= STOP && refused <= 6) return false; note(refused > 6 ? 'given up' : 'out of time'); return true; };
            if (over()) return null; const at = Math.max(Date.now(), next); next = at + pause; await sleep(at - Date.now()); if (over()) return null;
            try {
                const r = await fetch(url, { headers: { 'user-agent': AGENT, accept: as === 'json' ? 'application/json' : 'application/xml, text/xml, */*' }, signal: AbortSignal.timeout(40000) });
                if (r.ok) { refused = 0; pause = Math.max(gap, pause * 0.99); return await r[as](); } if (r.status === 404 || r.status === 410) return { gone: true };
                note(r.status); if (r.status === 429 || r.status === 403) { refused += 1; pause = Math.min(pause * 1.5, 8000); const s = Number(r.headers.get('retry-after')); next = Date.now() + Math.min((s > 0 ? s : 20 * (i + 1)) * 1000, 120000); } else if (r.status < 500) return null;
            } catch (e) { const k = e.cause?.code ?? e.name; note(k); if (/ENOTFOUND|CERT|ALTNAME|EPROTO|SyntaxError/.test(k)) return null; await sleep(1500 * (i + 1)); }
        }
        return null;
    };
}

const join = (...a) => a.filter(Boolean).join(', '); const day = (s) => String(s ?? '').replace(' UTC', 'Z').replace(/^(\S+) (\S+)$/, '$1T$2');
const tag = (s, name) => { const m = s.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`)); return m ? plain(m[1].replace(/<!\[CDATA\[|\]\]>/g, '')) : null; };
// Each reader gives [id, title, places, date, link, the words that offer a visa] for the jobs that do, and the IDs of all jobs it has read.
const READ = {
    async greenhouse(get, slug, was) {
        const root = `https://boards-api.greenhouse.io/v1/boards/${enc(slug)}/jobs`; const list = await get(root); if (!list || list.gone) return list;
        const jobs = list.jobs ?? []; const known = new Set(was?.ids ?? []); const old = new Map((was?.jobs ?? []).map((j) => [j[0], j]));
        let full = null; if (jobs.some((j) => !known.has(j.id))) { full = await get(`${root}?content=true`); if (!full?.jobs) return null; }
        const words = new Map((full?.jobs ?? []).map((j) => [j.id, offer(plain(j.content), j.title)])); const out = [];
        for (const j of jobs) { const w = words.has(j.id) ? words.get(j.id) : old.get(j.id)?.[5]; if (w) out.push([j.id, j.title, [j.location?.name], iso(j.first_published ?? j.updated_at), j.absolute_url, w]); }
        return { ids: jobs.map((j) => j.id), jobs: out };
    },
    async ashby(get, slug) {
        const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${enc(slug)}`); if (!d || d.gone) return d;
        return { jobs: (d.jobs ?? []).filter((j) => j.isListed !== false).flatMap((j) => { const w = offer(j.descriptionPlain ?? plain(j.descriptionHtml), j.title); return w ? [[j.id, j.title, [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)], iso(j.publishedAt), j.jobUrl, w]] : []; }) };
    },
    async lever(get, slug, was, region) {
        const d = await get(`https://api.${region === 'eu' ? 'eu.' : ''}lever.co/v0/postings/${enc(slug)}?mode=json`); if (!Array.isArray(d)) return d?.gone ? d : null;
        return { jobs: d.flatMap((j) => { const w = offer([j.descriptionPlain, ...(j.lists ?? []).map((l) => `${l.text}\n${plain(l.content)}`), j.additionalPlain].join('\n'), j.text); return w ? [[j.id, j.text, j.categories?.allLocations ?? [j.categories?.location], iso(j.createdAt), j.hostedUrl, w]] : []; }) };
    },
    async workable(get, slug) {
        const d = await get(`https://apply.workable.com/api/v1/widget/accounts/${enc(slug)}?details=true`); if (!d || d.gone) return d;
        return { jobs: (d.jobs ?? []).flatMap((j) => { const w = offer(plain(j.description), j.title); const all = (j.locations ?? []).filter((l) => !l.hidden).map((l) => join(l.city, l.region, l.country)); return w ? [[j.shortcode, j.title, all.length ? all : [join(j.city, j.state, j.country)], iso(j.published_on ?? j.created_at), j.url, w]] : []; }) };
    },
    async recruitee(get, slug) {
        const d = await get(`https://${slug.toLowerCase()}.recruitee.com/api/offers/`); if (!d || d.gone) return d;
        return { jobs: (d.offers ?? []).flatMap((j) => { const w = offer(`${plain(j.description)}\n${plain(j.requirements)}`, j.title); const all = (j.locations ?? []).map((l) => join(l.city, l.country)); return w ? [[j.id, j.title, all.length ? all : [j.location || join(j.city, j.country)], iso(day(j.published_at ?? j.created_at)), j.careers_url, w]] : []; }) };
    },
    async personio(get, slug, was, region) {
        const root = `https://${slug}.jobs.personio.${region === 'com' ? 'com' : 'de'}`; let xml = await get(`${root}/xml?language=en`, 'text'); if (!xml || xml.gone) return xml; if (!xml.includes('<workzag-jobs')) return { gone: true };
        if (!xml.includes('<position>')) { xml = await get(`${root}/xml`, 'text'); if (!xml || xml.gone) return xml; }
        return { jobs: [...xml.matchAll(/<position>([\s\S]*?)<\/position>/g)].flatMap(([, p]) => { const head = p.replace(/<jobDescriptions>[\s\S]*?<\/jobDescriptions>/, ''); const title = tag(head, 'name'); const text = tag(head, 'jobDescriptionCombined') ?? [...p.matchAll(/<value>([\s\S]*?)<\/value>/g)].map((v) => v[1].replace(/<!\[CDATA\[|\]\]>/g, '')).join('\n'); const w = offer(plain(text), title); return w ? [[tag(head, 'id'), title, [...head.matchAll(/<office>([\s\S]*?)<\/office>/g)].map((m) => plain(m[1])), iso(tag(head, 'createdAt')), `${root}/job/${tag(head, 'id')}`, w]] : []; }) };
    },
    async teamtailor(get, slug) {
        const root = `https://${slug.includes('.') ? slug.toLowerCase() : `${slug}.teamtailor.com`}`; const all = new Map();
        for (let page = 1; page <= 20; page += 1) { const d = await get(`${root}/jobs.json?page=${page}`); if (!d || d.gone) return page === 1 ? d : null; const had = all.size; for (const j of d.items ?? []) all.set(j.id, j); if (all.size === had || (d.items ?? []).length < 100) break; }
        return { jobs: [...all.values()].flatMap((j) => { const w = offer(plain(j.content_html), j.title); const at = [j._jobposting?.jobLocation ?? []].flat().map((l) => join(l.address?.addressLocality, countryLabel(l.address?.addressCountry) ?? l.address?.addressCountry)); return w ? [[j.id, j.title, at, iso(j.date_published), j.url, w]] : []; }) };
    },
    async pinpoint(get, slug) {
        const d = await get(`https://${slug}.pinpointhq.com/postings.json`); if (!d || d.gone) return d;
        return { jobs: (d.data ?? []).flatMap((j) => { const w = offer([j.description, j.key_responsibilities, j.skills_knowledge_expertise, j.benefits].map(plain).join('\n'), j.title); return w ? [[j.id, j.title, [j.location?.name || join(j.location?.city, j.location?.province)], '', j.url, w]] : []; }) };
    },
};

const companies = readFileSync(new URL('companies.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => { const [system, slug, name] = l.split('|'); const [kind, region] = system.split('-'); return { key: `${system}|${slug}`, kind, region, slug, name: name || slug }; });
// When the rules change, every ad is read again.
const RULES = createHash('sha1').update(readFileSync(new URL('visa.mjs', import.meta.url))).digest('hex').slice(0, 8);
const saved = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}; const still = (j) => offer(String(j[5]).replace(/^… | …$/g, ''), j[1]);
const before = saved.rules === RULES ? saved.boards : Object.fromEntries(Object.entries(saved.boards ?? {}).map(([k, b]) => [k, { day: b.day, jobs: b.jobs.filter(still) }])); const after = {}; const seen = saved.seen ?? {};
const age = (d) => (d ? (now - Date.parse(d)) / DAY : 999); const count = { read: 0, kept: 0, gone: 0, failed: 0 };
await Promise.all(Object.keys(HOSTS).map(async (kind) => {
    const why = {}; const had = { read: 0, gone: 0, failed: 0 }; const get = line(HOSTS[kind], why); const began = Date.now();
    // The ones we haven't read for the longest time come first. A closed career page is tried again after two weeks.
    const turn = (c) => before[c.key]?.day ?? seen[c.key]?.[0] ?? ''; const queue = companies.filter((c) => c.kind === kind && !(seen[c.key]?.[1] === 'gone' && age(seen[c.key][0]) < 14)).sort((a, b) => turn(a).localeCompare(turn(b))).slice(0, LIMIT);
    for (const c of queue.splice(MOST[kind] ?? Infinity)) { const was = before[c.key]; if (was && age(was.day) < (KEEP[kind] ?? 7)) { after[c.key] = was; count.kept += 1; } }
    const tell = () => console.log(`${kind}: ${Math.round((Date.now() - began) / 60000)} min ${JSON.stringify(had)} ${JSON.stringify(why)}`); const clock = setInterval(tell, 300000);
    // Three readers share one line, so a slow answer doesn't hold up the rest.
    await Promise.all([0, 1, 2].map(async () => {
        for (let c = queue.shift(); c; c = queue.shift()) {
            const was = before[c.key]; let r = null; try { r = await READ[kind](get, c.slug, was, c.region); } catch (e) { console.log(`${c.key}: ${e.message}`); }
            if (r?.gone) { count.gone += 1; had.gone += 1; seen[c.key] = [today, 'gone']; continue; }
            if (r) { count.read += 1; had.read += 1; delete seen[c.key]; after[c.key] = { ...r, day: today }; } else { count.failed += 1; had.failed += 1; if (Date.now() < STOP) seen[c.key] = [today, 'failed']; if (was && age(was.day) < (KEEP[kind] ?? 7)) { after[c.key] = was; count.kept += 1; } }
            if (count.read % 500 === 0 && r) console.log(`${new Date().toISOString().slice(11, 19)} ${JSON.stringify(count)}`);
        }
    }));
    clearInterval(clock); tell();
}));
console.log(JSON.stringify(count)); if (!count.read) throw new Error('Nothing could be read');

// The same job in several cities is one row.
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim(); const rows = new Map();
for (const c of companies) for (const [, title, places, date, link, words] of after[c.key]?.jobs ?? []) {
    if (!/^https:\/\/[^\s<>()|"']+$/.test(link ?? '') || !tidy(title)) continue; const id = `${c.key}|${tidy(title).toLowerCase()}`;
    const r = rows.get(id) ?? { key: c.key, company: tidy(c.name), title: tidy(title), places: [], countries: [], posted: date, link, says: tidy(words) }; if (!rows.has(id)) rows.set(id, r);
    for (const p of places ?? []) { const t = tidy(p).slice(0, 90); if (t && !r.places.includes(t)) r.places.push(t); } if (date > r.posted) Object.assign(r, { posted: date, link });
}
for (const r of rows.values()) r.countries = [...new Set(r.places.map(countryOf).filter(Boolean))];
const all = [...rows.values()].sort((a, b) => b.posted.localeCompare(a.posted) || a.company.localeCompare(b.company));
const last = existsSync('jobs.json') ? JSON.parse(readFileSync('jobs.json', 'utf8')).length : 0; if (saved.rules === RULES && all.length < last / 2) throw new Error(`Only ${all.length} jobs, ${last} last time. Nothing was changed.`);
mkdirSync('.state', { recursive: true }); writeFileSync(STATE, JSON.stringify({ rules: RULES, boards: after, seen }));

const date = (d) => (d ? new Date(d).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(d.slice(0, 4) === today.slice(0, 4) || now - Date.parse(d) < 300 * DAY ? {} : { year: 'numeric' }) }) : '');
const en = (n) => n.toLocaleString('en-US'); const cell = (s) => tidy(s).replace(/[\\`*_[\]<>|~#]/g, (m) => `\\${m}`).replace(/@/g, '@\u200b').replace(/:\/\//g, '\u200b://');
// The words in the ad, shown when you point at the job.
const tip = (s) => tidy(s).replace(/["\\|<>`]/g, '').replace(/[[\]()]/g, ' ').replace(/@/g, '');
const place = (r, code) => { const own = code ? r.places.filter((p) => countryOf(p) === code) : r.places; const l = own.length ? own : r.places; return `${cell(l[0] ?? 'Not given')}${l.length > 1 ? ` and ${l.length - 1} more` : ''}`; };
function table(list, code, most, each) {
    const n = new Map(); const out = []; for (const r of list) { const k = (n.get(r.company) ?? 0) + 1; n.set(r.company, k); if (k > each || out.length >= most) continue; out.push(`| [${cell(r.title)}](${r.link} "${tip(r.says)}") | ${cell(r.company)} | ${place(r, code)} | ${date(r.posted)} |`); }
    return { text: ['| Job | Company | Place | Posted |', '|---|---|---|---|', ...out].join('\n'), shown: out.length };
}
const by = new Map(); for (const r of all) for (const c of r.countries.length ? r.countries : ['']) by.set(c, [...(by.get(c) ?? []), r]);
const named = [...by].filter(([c, l]) => c && l.length >= 5).sort((a, b) => b[1].length - a[1].length); const slug = (c) => countryLabel(c).toLowerCase().replace(/[^a-z]+/g, '-');
rmSync('countries', { recursive: true, force: true }); mkdirSync('countries', { recursive: true });
for (const [c, l] of named) { const t = table(l, c, 1000, 40); writeFileSync(`countries/${slug(c)}.md`, `# Visa sponsorship jobs in ${countryLabel(c) === 'United States' ? 'the United States' : countryLabel(c) === 'United Kingdom' ? 'the United Kingdom' : countryLabel(c) === 'Netherlands' ? 'the Netherlands' : countryLabel(c)}\n\n${en(l.length)} open jobs, newest first. Updated ${date(today)}, ${today.slice(0, 4)}.${t.shown < l.length ? ` This page shows ${en(t.shown)}, and [the files](../README.md#files) have all of them.` : ''}\n\n${t.text}\n\n[All countries](../README.md)\n`); }
// The companies behind the jobs, most jobs first.
const home = (key) => { const [system, id] = key.split('|'); const s = enc(id); return system === 'greenhouse' ? `https://job-boards.greenhouse.io/${s}` : system === 'ashby' ? `https://jobs.ashbyhq.com/${s}` : system === 'workable' ? `https://apply.workable.com/${s}/` : system === 'recruitee' ? `https://${s}.recruitee.com` : system.startsWith('personio') ? `https://${s}.jobs.personio.${system.endsWith('com') ? 'com' : 'de'}` : system === 'teamtailor' ? `https://${id.includes('.') ? id : `${s}.teamtailor.com`}/jobs` : system === 'pinpoint' ? `https://${s}.pinpointhq.com` : `https://jobs.${system === 'lever-eu' ? 'eu.' : ''}lever.co/${s}`; };
const groups = new Map(); for (const r of all) groups.set(r.key, [...(groups.get(r.key) ?? []), r]);
const employers = [...groups].map(([key, l]) => ({ company: l[0].company, jobs: l.length, countries: [...new Set(l.flatMap((r) => r.countries))].map(countryLabel), newest: l[0].posted, careers: home(key), says: l[0].says })).sort((a, b) => b.jobs - a.jobs || a.company.localeCompare(b.company));
const us = by.get('US') ?? []; const t = table(us, 'US', 200, 4); const firms = new Set(all.map((r) => r.company)).size;
writeFileSync('README.md', `# Visa sponsorship jobs

**${en(all.length)} open jobs at ${en(firms)} companies whose ad says they sponsor a visa.** Updated every day, last on ${date(today)}, ${today.slice(0, 4)}.

### [Search all jobs](https://listapal.pages.dev/visa-sponsorship-jobs)

Each job comes straight from the company's own career page. Point at a job to see what its ad says about the visa. Star this page to find it again tomorrow.

**By country:** ${named.map(([c, l]) => `[${countryLabel(c)}](countries/${slug(c)}.md) ${en(l.length)}`).join(', ')}

## Newest in the United States

${t.text}

[All ${en(us.length)} in the United States](countries/united-states.md)

## Files

- [jobs.csv](jobs.csv), for Excel and Google Sheets
- [companies.csv](companies.csv), the ${en(employers.length)} companies, with their career pages
- [jobs.json](jobs.json), for your own app

## How it works

Once a day, [a script](https://github.com/listapal/public-job-board-apis/tree/main/daily) reads the public job feeds of ${en(companies.length)} companies on Greenhouse, Ashby, Lever, Workable, Recruitee, Personio, Teamtailor and Pinpoint. A job is listed only when its ad clearly offers a visa. Ads that say no, maybe or "case by case" are left out, and so are ads that don't mention it. Jobs leave the list when the company closes them. Workable and Personio ask for a slower pace, so companies there are read every few days.

A company can change its mind, so read the ad before you apply. Found a mistake? [Open an issue](../../issues) with the link to the job.

## Does a company sponsor H-1B?

[Search 2,296 companies that are hiring](https://listapal.pages.dev/h1b-sponsors) and had H-1B workers approved in the official U.S. records for fiscal year 2026: new hires, transfers and renewals.

## Ask your AI assistant

Add this free connector to Claude, ChatGPT, Cursor or VS Code, then ask for the jobs you want, or whether a company sponsors H-1B. No key or sign-in.

\`\`\`
https://listapal.pages.dev/mcp/visa-jobs
\`\`\`

## Search more jobs

- [Career Site Jobs](https://apify.com/listapal/career-page-jobs-scraper/examples/visa-sponsorship-jobs) searches 1.1 million jobs at 37,000+ companies by title, place, pay and visa. Free preview.
- [What software does a company use?](https://listapal.pages.dev/company-software-lookup) Look it up before your interview. Free.

Made by [Listapal](https://listapal.pages.dev). The company list is based on [ats-job-boards](https://github.com/storesignalhq/ats-job-boards) by StoreSignal and [ats-career-boards](https://github.com/7bshiup/ats-career-boards) by 7bshiup, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with our own additions and changes.
`);
const data = all.map((r) => ({ company: r.company, title: r.title, places: r.places, at: r.places.map((p) => countryOf(p) ?? ''), countries: r.countries, posted: r.posted, link: r.link, says: r.says }));
writeFileSync('jobs.json', `[\n${data.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
const field = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
writeFileSync('jobs.csv', `\ufeffCompany,Job,Places,Countries,Posted,The ad says,Link\n${data.map((r) => [r.company, r.title, r.places.join('; '), r.countries.map(countryLabel).join('; '), r.posted, r.says, r.link].map(field).join(',')).join('\n')}\n`);
writeFileSync('companies.csv', `\ufeffCompany,Jobs that offer a visa,Countries,Newest,Career page,The ad says\n${employers.map((e) => [e.company, e.jobs, e.countries.join('; '), e.newest, e.careers, e.says].map(field).join(',')).join('\n')}\n`);
console.log(`${all.length} jobs at ${firms} companies, ${named.slice(0, 6).map(([c, l]) => `${c} ${l.length}`).join(', ')}`);
