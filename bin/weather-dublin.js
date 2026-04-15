#!/usr/bin/env node

const axios = require('axios');
const cheerio = require('cheerio');
const yargs = require('yargs');

const argv = yargs
  .option('raw', { type: 'boolean', describe: 'Show raw fetched page (for debugging)' })
  .option('url', { type: 'string', describe: 'Override URL to fetch' })
  .help()
  .argv;

const candidates = [
  'https://www.met.ie/forecasts/locations/dublin',
  'https://www.met.ie/forecasts/locations/dublin-city',
  'https://www.met.ie/forecasts/',
  'https://www.met.ie'
];

async function fetchUrl(url) {
  try {
    const res = await axios.get(url, { timeout: 10000 });
    return res.data;
  } catch (err) {
    return null;
  }
}

function extractDublinText(html) {
  const $ = cheerio.load(html);
  const text = $('body').text();

  // Try to find short lines containing Dublin
  const lines = text.split(/\n|\r/).map(s => s.trim()).filter(Boolean);
  const matches = lines.filter(l => /Dublin/i.test(l));
  if (matches.length) {
    // Return first few matching lines joined
    return matches.slice(0, 5).join('\n');
  }

  // Fallback: look for temperature-like patterns near the word Dublin
  const body = $('body').text();
  const idx = body.search(/Dublin/i);
  if (idx >= 0) {
    const snippet = body.slice(Math.max(0, idx - 200), idx + 400);
    return snippet.replace(/\s+/g, ' ').trim();
  }

  return null;
}

(async function main() {
  const override = argv.url;
  const urls = override ? [override] : candidates;

  for (const url of urls) {
    const html = await fetchUrl(url);
    if (!html) continue;

    if (argv.raw) {
      console.log(html);
      return;
    }

    const found = extractDublinText(html);
    if (found) {
      console.log(`Source: ${url}\n`);
      console.log(found);
      return;
    }
  }

  console.error('Could not find Dublin weather on met.ie using tried pages.');
  console.error('Try running with --url <page> to point to a specific met.ie page, or run with --raw to inspect fetched HTML.');
  process.exit(2);
})();
