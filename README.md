# medxpert-hcim-service

De verwerkingsdienst van de medxpert PGO, de persoonlijke gezondheidsomgeving van Zorgkluis BV. De dienst laadt het pakket [`@minvws/mgo-hcim`](https://www.npmjs.com/package/@minvws/mgo-hcim) van het ministerie van Volksgezondheid, Welzijn en Sport ongewijzigd in, en biedt het aan over een eigen koppelvlak binnen het netwerk van het platform. Het pakket hoort bij Mijn Gezondheidsoverzicht (MGO), en zet een FHIR bericht van een zorgaanbieder om naar een weergaveschema: een samenvatting en een detail per gegeven.

## Wat de dienst doet en niet doet

Hij krijgt één FHIR bundel zoals de zorgaanbieder die leverde, en geeft per gegeven de twee schema's terug zoals het pakket ze maakt, samen met de zeven pakketten van het ministerie en hun versie. Een gegeven dat het pakket niet kent, krijgt de uitkomst niet ondersteund en verdwijnt niet.

Hij bewaart niets, logt geen inhoud van een bericht, heeft geen verbinding naar buiten en voegt niets toe aan wat het pakket teruggeeft. Hij vergelijkt, kleurt, ordent en beoordeelt niet.

## Koppelvlak

Drie ingangen: `POST /v1/schemas`, `GET /v1/version` en `GET /health`. De afspraak staat in `contracts/hcim-service-api.yaml` van de besloten opslagplaats van de medxpert PGO.

## Versies

`@minvws/mgo-hcim` staat op 0.1.3. De pakketten die het meeneemt staan met `overrides` in `package.json` vast op de set die bij 0.1.3 hoort, en het lockbestand bewaakt dat; een test faalt zodra er een andere versie in staat.

## Tijdzone

Het pakket zet een tijd om in de tijdzone van het proces. Het image draait daarom op `TZ=Europe/Amsterdam`, zodat een tijd in Nederlandse tijd verschijnt, met zomer- en wintertijd; Node heeft de gegevens over de tijdzones zelf aan boord. Een test op zomertijd, wintertijd en de twee dagen waarop de klok verspringt draait in het image zelf. Versie 0.1.0 draaide op UTC: een tijd van 10:00 in de zomer verscheen daar als 08:00. Wie de dienst buiten het image draait, zet `TZ` zelf; `npm test` doet dat al.

## Draaien en testen

```bash
npm ci
npm test
npm start
```

Of als container:

```bash
docker build -t medxpert-hcim-service .
docker run --rm -p 127.0.0.1:8090:8080 medxpert-hcim-service
```

Een versie wordt gepubliceerd op `ghcr.io/zorgkluis/medxpert-hcim-service` met een tag in de vorm `v0.1.0`, gelijk aan de versie in `package.json`.

## De ophaaldienst en de testzorgaanbieder

In de map `retrieval` staan de bouwbestanden voor nog drie images, voor story PGO-58 van de medxpert PGO: het ophalen bij een zorgaanbieder via de ophaaldienst van het ministerie.

- `retrieval/dvp-proxy` bouwt de ophaaldienst [`minvws/nl-mgo-dvp-proxy`](https://github.com/minvws/nl-mgo-dvp-proxy) op commit `31366b494a0b70f7a901a9664ec187215ee63669` van 10 december 2026.
- `retrieval/dva-mock` bouwt de openbare testzorgaanbieder [`minvws/nl-mgo-dva-mock`](https://github.com/minvws/nl-mgo-dva-mock) op commit `7eb0123e864d695edfbd48363d6998217861dcdf` van 10 december 2026. Die vervangt de besloten testzorgaanbieder die de compose van de ophaaldienst als submodule noemt. Hij levert verzonnen gegevens en is alleen voor ontwikkelen en testen.
- `retrieval/certs` maakt met het script van de ophaaldienst de testcertificaten voor wederzijds TLS. Ook dit is alleen voor ontwikkelen en testen.

De code van het ministerie staat niet in deze opslagplaats en wordt niet gewijzigd: de bouw haalt haar op de vastgezette commit op en neemt dezelfde bestanden over als de Dockerfile van het ministerie. Er zijn vier verschillen. Elk basisimage staat vast op versie en digest. De ophaaldienst en de testzorgaanbieder draaien op onze eigen lijst van pakketversies (zie hieronder). De ophaaldienst maakt bij de eerste start zelf zijn sleutels, met het gereedschap van het ministerie, en overschrijft nooit een sleutel die van buiten is aangekoppeld. En de testzorgaanbieder start zonder de herlaadfunctie van de ontwikkelserver.

`retrieval/test/run.sh` bouwt de drie images, draait de tests van het ministerie op de omgeving van de ophaaldienst en van de testzorgaanbieder, start de images samen met Valkey en haalt via de ophaaldienst de patiënt van gegevensdienst 49 bij de testzorgaanbieder op. `retrieval/test/whitelist.py` controleert dat de lijst van MedMij met toegestane adressen op Valkey werkt. Daarna haalt `retrieval/test/services.py` alles op wat de testzorgaanbieder heeft: alle zoekvragen van alle gegevensdiensten, de documenten en de beelden, en vergelijkt die met de testgegevens. De pijplijn draait die test bij elk samenvoegverzoek. Een tag in de vorm `retrieval-v0.1.0`, gelijk aan `retrieval/VERSION`, publiceert de drie images op `ghcr.io/zorgkluis/medxpert-retrieval-certs`, `-dvp-proxy` en `-dva-mock`.

[Valkey](https://valkey.io) is de open afsplitsing van redis, onder de licentie BSD 3-Clause. De ophaaldienst bewaart er de lijst van MedMij in. De code van het ministerie praat ermee zoals met redis; daarom heet het onderdeel in de configuratie nog `[redis]`.

### De pakketversies van de ophaaldienst en de testzorgaanbieder

De lockbestanden van het ministerie bevatten pakketten met bekende kwetsbaarheden. Daarom bepalen wij de versies zelf (story PGO-135, besluit BES-546, en werklijst 8.361 voor de testzorgaanbieder); de code van het ministerie blijft ongewijzigd.

Beide mappen, `retrieval/dvp-proxy` en `retrieval/dva-mock`, hebben dezelfde bestanden:

- `overrides.txt` is de lijst die wij met de hand bijhouden: de versies die wij afdwingen, met de reden. Zij gaat boven de versiegrenzen van het ministerie.
- `lock.sh` maakt daaruit `requirements.lock`, met elk pakket van het image, en `requirements-test.lock`, met de testhulpmiddelen erbij. Een pakket dat niet met onze lijst samenhangt, houdt de versie van het ministerie.
- `retrieval/test/osv_check.py <image>` vraagt het image welke pakketten erin zitten en legt ze naast OSV.dev.

Is er een nieuwe kwetsbaarheid, pas dan `overrides.txt` aan, draai `lock.sh`, `run.sh` en `osv_check.py`, en verhoog `retrieval/VERSION`. Een kritieke lossen wij op binnen 7 dagen, een hoge binnen 30 dagen, de rest bij de volgende vrijgave.

Het image is alleen voor lokaal gebruik, totdat Zorgkluis BV anders beslist.

## Licentie

European Union Public Licence 1.2 (EUPL 1.2), zie `LICENSE`. Het pakket van het ministerie staat onder dezelfde licentie.
