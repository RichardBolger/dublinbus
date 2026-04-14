#!/usr/bin/env node

const axios = require('axios');
const cheerio = require('cheerio');
const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');

const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 <stopId|stopUrl> [options]')
  .demandCommand(1)
  .option('route', { alias: 'r', type: 'string', describe: 'Filter by route number' })
  .option('bustimes', { type: 'boolean', describe: 'Treat argument as a bustimes.org stop URL' })
  .help()
  .argv;

const input = argv._[0];
const routeFilter = argv.route;
const forceBustimes = argv.bustimes;

function isBustimesUrl(s) {
  return typeof s === 'string' && (s.includes('bustimes.org/stops') || s.startsWith('http') && s.includes('bustimes.org'));
}

async function fetchUrl(url) {
  try {
    const res = await axios.get(url, { headers: { 'User-Agent': 'dublinbus-cli/1.0' } , timeout: 10000});
    return res.data;
  } catch (e) {
    return null;
  }
}

function parseGenericHtml(html) {
  const $ = cheerio.load(html);
  const rows = [];
  $('table tbody tr').each((i, tr) => {
    const cols = $(tr).find('td').map((i, td) => $(td).text().trim()).get();
    if (cols.length) rows.push(cols);
  });
  if (!rows.length) {
    $('ul li').each((i, li) => {
      const text = $(li).text().trim();
      if (text) rows.push([text]);
    });
  }
  return rows;
}

function parseBustimesHtml(html) {
  const $ = cheerio.load(html);
  const departures = [];

  $('#departures table tbody tr').each((i, tr) => {
    const $tr = $(tr);
    if ($tr.find('th').length) return; // skip header

    const service = $tr.find('td.nowrap a[href^="/services/"]').first().text().trim();
    if (!service) return;

    // Destination is usually in the second td
    let dest = $tr.find('td').eq(1).clone().children('div.vehicle').remove().end().text().trim();
    if (!dest) dest = $tr.find('td').eq(1).text().trim();

    const vehicle = $tr.find('div.vehicle').first().text().trim() || null;

    const scheduled = $tr.find('td').eq(2).find('a[href^="/trips/"]').first().text().trim() || null;
    const expected = $tr.find('td').eq(3).find('a[href^="/trips/"]').first().text().trim() || null;

    const times = [];
    if (scheduled) times.push('Sched ' + scheduled);
    if (expected && expected !== scheduled) times.push('Exp ' + expected);

    departures.push({ service, dest: dest || null, vehicle, scheduled, expected, times });
  });

  return departures;
}

function printBustimes(deps, sourceUrl) {
  if (!deps.length) {
    console.log('No departures parsed from ' + sourceUrl);
    return;
  }
  console.log('Live departures (parsed from ' + sourceUrl + '):\n');
  deps.forEach(d => {
    const times = d.times.join(' • ');
    const line = `${d.service} → ${d.dest || 'unknown'} (${times})`;
    if (!routeFilter || d.service.includes(routeFilter)) console.log('- ' + line);
  });
}

(async () => {
  if (forceBustimes || isBustimesUrl(input)) {
    const url = isBustimesUrl(input) ? input : ('https://bustimes.org/stops/' + encodeURIComponent(input));
    process.stdout.write('Fetching bustimes stop: ' + url + ' ... ');
    const html = await fetchUrl(url);
    if (!html) { console.log('failed'); process.exit(2); }
    const deps = parseBustimesHtml(html);
    console.log('ok\n');
    printBustimes(deps, url);
    process.exit(0);
  }

  // Fallback to original Dublin Bus scraping
  const stopId = input;
  const urls = [
    'https://www.dublinbus.ie/RTPI/Pages/RealTime.aspx?stop=' + encodeURIComponent(stopId),
    'https://www.dublinbus.ie/RTPI/Pages/Realtime.aspx?stop=' + encodeURIComponent(stopId),
    'https://www.dublinbus.ie/RTPI/Pages/LiveDepartureBoard.aspx?stopId=' + encodeURIComponent(stopId)
  ];

  for (const url of urls) {
    process.stdout.write('Trying ' + url + ' ... ');
    const html = await fetchUrl(url);
    if (!html) { console.log('failed'); continue; }
    const rows = parseGenericHtml(html);
    if (!rows.length) { console.log('no results'); continue; }
    console.log('ok\n');
    console.log('Live departures for stop ' + stopId + ' (from ' + url + '):\n');
    rows.forEach(r => {
      const line = r.join(' | ');
      if (!routeFilter || line.includes(routeFilter)) console.log('- ' + line);
    });
    process.exit(0);
  }

  console.error('\nCould not find real-time departures. Consider using the bustimes.org stop URL or adding TFI API support.');
  process.exit(2);
})();
