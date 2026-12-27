# COVID-19 in Ethiopia, 2020–2023

A historical record of reported COVID-19 cases and deaths in Ethiopia.

**[View the page](https://yelayou.github.io/ETH-Covid19-Tracker/)**

I built this in May 2020 as a daily case tracker. Its data source stopped updating in March 2023, so the page now presents the full record instead of live numbers.

## Run it locally

It is plain HTML, CSS and JavaScript, with no build step or dependencies:

```sh
python3 -m http.server
```

Then open http://localhost:8000.

## Data

`data/ethiopia.json` holds one row of running totals per day, from January 22, 2020 to March 9, 2023. It is the Ethiopia portion of [pomber/covid19](https://github.com/pomber/covid19), with dates rewritten as `YYYY-MM-DD`.

The original source is the [COVID-19 Data Repository by the Center for Systems Science and Engineering (CSSE) at Johns Hopkins University](https://github.com/CSSEGISandData/COVID-19), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- `recovered` is 0 from August 5, 2021 because the source stopped reporting recoveries. It does not mean nobody recovered.
- The figures cover reported cases only, so the true number of infections is higher.

## Credits and license

The visual design is adapted from the Evelyn template by Pasquale Vitiello, whose package file lists it as GPLv3. The code in this repository is released under the [GNU GPL v3](LICENSE).

This is an independent project, not affiliated with the Ministry of Health.
