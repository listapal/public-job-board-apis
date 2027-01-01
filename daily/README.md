# Jobs that sponsor a visa

`update.mjs` reads the public job feeds of about 20,600 companies on Greenhouse, Ashby, Lever, Workable, Recruitee, Personio, Teamtailor and Pinpoint, and writes a list of the jobs whose ad offers a visa. Run it again any time: it only reads what's new.

```
node daily/test.mjs
COMPANIES=50 node daily/update.mjs
```

Node 22, nothing to install. It sends one request at a time to each system, with a pause in between, and only asks for full ads when a company has new jobs.

`companies.txt` is based on [ats-job-boards](https://github.com/storesignalhq/ats-job-boards) by StoreSignal and [ats-career-boards](https://github.com/7bshiup/ats-career-boards) by 7bshiup, both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with our own additions and changes.
