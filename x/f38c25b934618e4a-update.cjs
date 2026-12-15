#!/usr/bin/env node
/*
  Publish the team screen's data.

  The page fetches its data file and decrypts it in the browser, so the data
  never sits in the public repo as plain text. This script takes the plain
  JSON, encrypts it with the page key, and commits it next to the page.

  usage:
    node <this-file> <plain.json> --key <page-key> [--dry-run]
                                   [--token-file <path>]

  <page-key> is the part after # in the page URL.
  The data keeps the shape the page reads:
    { "updated": "2026-12-15T09:40:00+02:00",
      "team": [ { "name": "...", "dept": "...", "status": "...",
                  "doing": "...", "eta": "..." } ] }
  status is one of: working, waiting_you, idle, done
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HERE = path.basename(process.argv[1]).replace(/-update\.(m?js|cjs)$/, '');
const DATA_NAME = HERE + '.json';
const PAGE_NAME = HERE + '.html';
const REPO = 'tntawym226-cmyk/tantawe-erp';
const DIR = 'x';
const DEFAULT_TOKEN = '/home/sandbox/.vault/tantawe-site-publishing-token-429399/password';

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const src = process.argv[2];
const key = arg('key', process.env.TEAM_KEY || '');
const dryRun = process.argv.includes('--dry-run');
const tokenFile = arg('token-file', DEFAULT_TOKEN);

if (!src || !key) {
  console.error('usage: node ' + path.basename(process.argv[1]) + ' <plain.json> --key <page-key> [--dry-run]');
  process.exit(2);
}

const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

const data = JSON.parse(fs.readFileSync(src, 'utf8'));
if (!Array.isArray(data.team)) {
  console.error('the file has no "team" array');
  process.exit(2);
}

const keyBytes = unb64u(key);
if (keyBytes.length !== 32) {
  console.error('the key is not a 32-byte key');
  process.exit(2);
}

const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', keyBytes, iv);
const body = Buffer.concat([iv, cipher.update(Buffer.from(JSON.stringify(data), 'utf8')), cipher.final(), cipher.getAuthTag()]);
const enc = b64u(body);

const out = path.join('/tmp', DATA_NAME);
fs.writeFileSync(out, enc);
console.log('encrypted ' + data.team.length + ' workstreams -> ' + out + ' (' + enc.length + ' bytes)');

if (dryRun) {
  console.log('dry run: not pushed');
  process.exit(0);
}

const token = fs.readFileSync(tokenFile, 'utf8').trim();
const api = 'https://api.github.com/repos/' + REPO;

async function gh(method, url, payload) {
  const res = await fetch(url, {
    method,
    headers: {
      'Authorization': 'token ' + token,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'team-screen-updater'
    },
    body: payload ? JSON.stringify(payload) : undefined
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(method + ' ' + url + ' -> ' + res.status + ' ' + text.slice(0, 300));
  }
  return JSON.parse(text);
}

(async () => {
  const head = await gh('GET', api + '/git/ref/heads/main');
  const headSha = head.object.sha;
  const headCommit = await gh('GET', api + '/git/commits/' + headSha);
  const baseTree = headCommit.tree.sha;

  const blob = await gh('POST', api + '/git/blobs', { content: Buffer.from(enc, 'utf8').toString('base64'), encoding: 'base64' });
  const tree = await gh('POST', api + '/git/trees', {
    base_tree: baseTree,
    tree: [{ path: DIR + '/' + DATA_NAME, mode: '100644', type: 'blob', sha: blob.sha }]
  });
  const commit = await gh('POST', api + '/git/commits', {
    message: 'desk: team data',
    tree: tree.sha,
    parents: [headSha]
  });
  await gh('PATCH', api + '/git/refs/heads/main', { sha: commit.sha, force: false });
  console.log('pushed commit ' + commit.sha);
  console.log('live: https://tntawym226-cmyk.github.io/tantawe-erp/' + DIR + '/' + DATA_NAME);
  console.log('page: https://tntawym226-cmyk.github.io/tantawe-erp/' + DIR + '/' + PAGE_NAME + '#<key>');
})().catch(err => {
  console.error(String(err.message || err));
  process.exit(1);
});
