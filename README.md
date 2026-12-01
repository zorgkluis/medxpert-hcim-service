# medxpert-hcim-service

De verwerkingsdienst van de medxpert PGO, de persoonlijke gezondheidsomgeving van Zorgkluis BV. De dienst laadt het pakket [`@minvws/mgo-hcim`](https://www.npmjs.com/package/@minvws/mgo-hcim) van het ministerie van Volksgezondheid, Welzijn en Sport ongewijzigd in, en biedt het aan over een eigen koppelvlak binnen het netwerk van het platform. Het pakket hoort bij Mijn Gezondheidsoverzicht (MGO), en zet een FHIR bericht van een zorgaanbieder om naar een weergaveschema: een samenvatting en een detail per gegeven.

## Wat de dienst doet en niet doet

Hij krijgt één FHIR bundel zoals de zorgaanbieder die leverde, en geeft per gegeven de twee schema's terug zoals het pakket ze maakt, samen met de zeven pakketten van het ministerie en hun versie. Een gegeven dat het pakket niet kent, krijgt de uitkomst niet ondersteund en verdwijnt niet.

Hij bewaart niets, logt geen inhoud van een bericht, heeft geen verbinding naar buiten en voegt niets toe aan wat het pakket teruggeeft. Hij vergelijkt, kleurt, ordent en beoordeelt niet.

## Koppelvlak

Drie ingangen: `POST /v1/schemas`, `GET /v1/version` en `GET /health`. De afspraak staat in `contracts/hcim-service-api.yaml` van de besloten opslagplaats van de medxpert PGO.

## Versies

`@minvws/mgo-hcim` staat op 0.1.3. De pakketten die het meeneemt staan met `overrides` in `package.json` vast op de set die bij 0.1.3 hoort, en het lockbestand bewaakt dat; een test faalt zodra er een andere versie in staat.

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

## Licentie

European Union Public Licence 1.2 (EUPL 1.2), zie `LICENSE`. Het pakket van het ministerie staat onder dezelfde licentie.
