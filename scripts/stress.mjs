#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Test de charge et de stabilité : N connexions simultanées pendant T secondes sur les pages publiques.
//
// Usage :
//   node scripts/stress.mjs http://127.0.0.1:8787 [--seconds 30] [--concurrency 20] [--p95 1500]
//
// Sort avec le code 1 si une réponse 5xx, une erreur réseau, une page HTML sans en-tête CSP, ou un temps de
// réponse au 95e centile au-dessus du seuil (--p95, en ms) apparaît. Ne touche qu'aux pages publiques (lecture seule).
// Le script envoie un User-Agent générique, sans donnée personnelle.

const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};
const seconds = opt('seconds', 30);
const concurrency = opt('concurrency', 20);
const p95Limit = opt('p95', 1500);

const UA = 'swamp-stress/1.0';
const LANGS = ['fr-BE,fr;q=0.9', 'en-GB,en;q=0.8', 'nl-BE,nl;q=0.9', 'de;q=0.5', 'xx;q=abc'];

async function getText(path) {
  const res = await fetch(base + path, { headers: { 'User-Agent': UA } });
  return res.text();
}

// Concerts publiés trouvés sur la page d'accueil : on les visite aussi.
const home = await getText('/');
const slugs = [...new Set([...home.matchAll(/href="\/e\/([a-z0-9-]+)"/g)].map((m) => m[1]))].slice(0, 10);

const urls = [
  '/',
  '/?lang=en',
  '/?lang=nl',
  '/cgu',
  '/cgu?lang=en',
  '/cgu?lang=nl',
  '/healthz',
  '/assets/swamp.css',
  '/assets/theme.js',
  '/assets/app.js',
  '/assets/img/the-swamp-logo.jpeg',
  '/favicon.svg',
  '/e/cette-page-nexiste-pas', // 404 attendu : doit rester une page propre
  ...slugs.map((s) => `/e/${s}`),
  ...slugs.map((s) => `/e/${s}?lang=en`),
];

const latencies = [];
const statuses = new Map();
let networkErrors = 0;
let csp = 0;
let htmlChecked = 0;
let requests = 0;
const samples = new Map(); // URL -> dernier message d'erreur réseau

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

async function worker(endAt) {
  while (Date.now() < endAt) {
    const path = pick(urls);
    const started = performance.now();
    try {
      const res = await fetch(base + path, {
        headers: { 'User-Agent': UA, 'Accept-Language': pick(LANGS) },
        redirect: 'manual',
      });
      const body = await res.arrayBuffer(); // on lit tout le corps : c'est ce que fait un navigateur
      const ms = performance.now() - started;
      requests++;
      latencies.push(ms);
      statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
      if ((res.headers.get('content-type') ?? '').includes('text/html')) {
        htmlChecked++;
        if (!res.headers.get('content-security-policy')) csp++;
      }
      if (res.status >= 500) samples.set(`${res.status} ${path}`, new Date().toISOString());
      void body;
    } catch (err) {
      networkErrors++;
      samples.set(`réseau ${path}`, String(err?.cause?.message ?? err?.message ?? err));
    }
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

console.log(`Cible : ${base}`);
console.log(`Durée : ${seconds} s · connexions simultanées : ${concurrency} · pages : ${urls.length} (dont ${slugs.length} concert(s))`);
const started = Date.now();
const endAt = started + seconds * 1000;
await Promise.all(Array.from({ length: concurrency }, () => worker(endAt)));
const elapsed = (Date.now() - started) / 1000;

const sorted = [...latencies].sort((a, b) => a - b);
const fivexx = [...statuses].filter(([s]) => s >= 500).reduce((n, [, c]) => n + c, 0);
const p95 = Math.round(percentile(sorted, 95));

console.log('');
console.log(`Requêtes : ${requests} (${(requests / elapsed).toFixed(1)} / s)`);
console.log(`Statuts : ${[...statuses].sort((a, b) => a[0] - b[0]).map(([s, c]) => `${s}×${c}`).join('  ')}`);
console.log(`Temps de réponse (ms) : médiane ${Math.round(percentile(sorted, 50))} · p90 ${Math.round(percentile(sorted, 90))} · p95 ${p95} · p99 ${Math.round(percentile(sorted, 99))} · max ${Math.round(sorted.at(-1) ?? 0)}`);
console.log(`Erreurs réseau : ${networkErrors} · réponses 5xx : ${fivexx} · pages HTML sans CSP : ${csp} / ${htmlChecked}`);
for (const [k, v] of samples) console.log(`  · ${k} → ${v}`);

const failures = [];
if (fivexx > 0) failures.push(`${fivexx} réponse(s) 5xx`);
if (networkErrors > 0) failures.push(`${networkErrors} erreur(s) réseau`);
if (csp > 0) failures.push(`${csp} page(s) HTML sans Content-Security-Policy`);
if (p95 > p95Limit) failures.push(`p95 ${p95} ms > ${p95Limit} ms`);

if (failures.length) {
  console.log(`\nÉCHEC : ${failures.join(' ; ')}`);
  process.exit(1);
}
console.log(`\nOK : aucune erreur serveur, p95 ${p95} ms (seuil ${p95Limit} ms).`);
