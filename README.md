# init

Dublin Bus CLI to fetch local bus times for a stop.

Usage

Install dependencies:

```
npm install
```

Run (global install or with npx):

```
node ./bin/dublinbus.js <STOP_ID> [-r ROUTE]
# or after `npm link` or `npm install -g`:
# dublinbus <STOP_ID> -r 46A
```

Example:

```
node ./bin/dublinbus.js 12345
```

Notes:
- This tool scrapes the public Dublin Bus site and may break if their page structure changes.
- For more reliable data consider using an official RTPI/API key if available.
