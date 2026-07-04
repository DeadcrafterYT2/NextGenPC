# NextGenPC

Website (`index.html`) plus die Backend-Architektur für Multi-Supplier-Beschaffung,
Verfügbarkeitsprüfung, Kompatibilitätsprüfung und Aufschlags-Preislogik.

## Setup

```bash
npm test    # node:test Suite (keine externen Abhängigkeiten nötig)
npm run demo   # End-to-End-Durchlauf aller Module, siehe examples/demo.js
```

Erfordert Node.js >= 20 (native `fetch`, `node:test`). Es gibt keine
externen npm-Abhängigkeiten.

## Architekturüberblick (`src/`)

### `suppliers/` – Multi-Supplier-Adapter

Alle Lieferanten implementieren dieselbe Schnittstelle (`SupplierProvider`):
`searchProducts`, `getProduct`, `getAvailability`, `getPrice`, `getProductUrl`,
`getAlternatives`. Jede Methode wirft `SupplierUnavailableError`, wenn der
Lieferant keine verlässlichen Daten liefert (keine Zugangsdaten konfiguriert,
Upstream-Fehler, kein Treffer im Feed, ...).

- `DigitecProvider`, `BrackProvider` – gegen eine konfigurierbare REST-API
  (offizielle API / Partnerprogramm). Ohne `*_API_BASE_URL` / `*_API_KEY`
  schlägt jeder Aufruf sofort fehl → automatischer Fallback zum nächsten
  Lieferanten. Das bildet genau den Fall "Digitec technisch nicht
  integrierbar" ab.
- `AmazonProvider` – gegen die offizielle Product Advertising API (PA-API,
  Amazon-Partnerprogramm).
- `FeedSupplierProvider` (Basis für `AlternateProvider`, `MicrospotProvider`,
  `StegProvider`) – liest einen lokal abgelegten, regelmäßig aktualisierten
  Produkt-/Affiliate-Feed (JSON). Kein Scraping der Storefronts.
- `ManualSupplierProvider` – manuell gepflegte Bezugsquellen (`suppliers/data/manualCatalog.json`),
  letzte Stufe der Fallback-Kette, wirft nach Möglichkeit keine Fehler.

Alle Adapter dokumentieren ihre `legalBasis` (offizielle API, Partnerfeed,
manuelle Daten, ...) – keine unerlaubten Scraping-Methoden.

`SupplierRegistry` hält die Lieferanten in konfigurierbarer Prioritätsreihenfolge
und probiert sie der Reihe nach durch, bis einer eine Antwort liefert
(Standardreihenfolge: Digitec → Brack → Amazon → Alternate → manuell).

### `availability/` – Verfügbarkeit & Rollen-Sichtbarkeit

`AvailabilityStatus`: `in_stock`, `low_stock`, `available_soon`, `backorder`,
`out_of_stock`, `unknown`.

`AvailabilityService.buildView(data, role)` liefert:
- **Kunden**: nur ein neutrales Label ("Verfügbar", "Begrenzt verfügbar",
  "Auf Anfrage", "Alternative empfohlen") – nie Lieferant, Link, Einkaufspreis,
  Lieferzeit oder interne Notizen.
- **Mitarbeitende/Admins**: vollständige Daten inkl. Lieferant, Direktlink,
  Einkaufspreis, Lieferzeit, alternative Lieferanten, interne Beschaffungsnotizen.

### `procurement/` – Fallback bei Nichtverfügbarkeit

`ProcurementResolver.resolve(product)` prüft in dieser Reihenfolge:
1. gleicher Artikel bei anderem Lieferanten
2. gleichwertige Alternative (ähnliche Preisklasse, gleiche Kategorie)
3. bessere Alternative (mit Preiswarnung)
4. günstigere Alternative (mit Performance-Hinweis)

### `compatibility/` – Kompatibilitätsprüfung pro Komponente

`CompatibilityStatus`: `compatible`, `incompatible`, `compatible_with_warning`,
`unknown_pending` ("noch nicht prüfbar, weil andere Komponenten fehlen").

`CompatibilityEngine.evaluateComponent(category, candidate, build)` prüft eine
einzelne Produktkarte gegen die aktuell gewählte Konfiguration;
`evaluateBuild(build)` prüft den gesamten Build. Regeln liegen pro Kategorie in
`compatibility/rules/` (`cpu`, `mainboard`, `gpu`, `ram`, `psu`, `case`,
`cooler`, `ssd`) und decken genau die in der Anforderung genannten Prüfungen ab
(Sockel, RAM-Typ, Formfaktor, M.2-Slots, PCIe, GPU-Länge, PSU-Wattzahl/Anschlüsse,
Kühler-Höhe/Radiator, CPU-Bottleneck-Hinweis, ...).

### `pricing/` – Aufschlag & Endpreis

`MarkupEngine` berechnet einen Aufschlag zwischen 10 % und 40 % aus
gewichteten Faktoren (Komponentenanzahl, Lieferantenvielfalt,
Verfügbarkeitsrisiko, Build-Komplexität, Montageaufwand, Dringlichkeit,
Preisvolatilität, Garantieaufwand) – Gewichte liegen in
`pricing/markupRules.default.json` und sind über `updateRules(rules, Role.ADMIN)`
nur von Admins änderbar. Jede Berechnung liefert eine Begründung, z. B.:

> „Aufschlag 25 %, da Workstation-Build mit 9 Komponenten, 3 Lieferanten und
> mittlerem Beschaffungsrisiko.“

`PricingService.calculate(...)` wendet die Formel an:

```
Endpreis = Einkaufspreis × (1 + Aufschlag%) + Montagekosten + Servicekosten + Zusatzleistungen
```

`buildView(pricing, role)`:
- **Mitarbeitende/Admins**: Einkaufspreis, Aufschlag %, Aufschlag CHF,
  Verkaufspreis, Marge, Begründung.
- **Kunden**: nur Endpreis und enthaltene Leistungen.

## Einschränkungen / nächste Schritte

- Es sind (bewusst) keine echten API-Zugangsdaten hinterlegt – Digitec/Brack/
  Amazon-Adapter sind produktionsreif strukturiert, benötigen aber echte
  Partner-/API-Verträge, bevor sie live Daten liefern. Bis dahin greift der
  Fallback automatisch auf den manuell gepflegten Katalog zurück.
- Die Anbindung an die bestehende `index.html`-Konfigurator-Oberfläche
  (HTTP-API-Schicht, Auth/Rollen im Frontend) ist noch offen und wäre der
  logische nächste Schritt.
