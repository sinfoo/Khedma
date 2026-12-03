import { test } from "node:test";
import assert from "node:assert/strict";
import { countryOf, fitsPlaces, placesToLocations, REMOTE_CODE } from "./geo";

test("countryOf maps Tunisian cities, countries and remote", () => {
  assert.equal(countryOf("Lac 2, Tunis"), "TN");
  assert.equal(countryOf("Technopole El Ghazala, Ariana"), "TN");
  assert.equal(countryOf("Paris, Île-de-France"), "FR");
  assert.equal(countryOf("Berlin, Germany"), "DE");
  assert.equal(countryOf("Montréal, QC"), "CA");
  assert.equal(countryOf("Remote - Europe"), REMOTE_CODE);
  assert.equal(countryOf("Somewhere unknown"), null);
  assert.equal(countryOf(""), null);
});

test("fitsPlaces keeps chosen countries, remote per preference, unknown locations", () => {
  const places = { countries: ["TN", "FR"], remote: "yes" as const };
  assert.ok(fitsPlaces({ location: "Sfax", remote: false }, places));
  assert.ok(fitsPlaces({ location: "Lyon", remote: false }, places));
  assert.ok(!fitsPlaces({ location: "Berlin", remote: false }, places));
  assert.ok(fitsPlaces({ location: "Berlin", remote: true }, places));
  assert.ok(fitsPlaces({ location: "", remote: false }, places));
  assert.ok(!fitsPlaces({ location: "Berlin", remote: true }, { countries: ["TN"], remote: "no" }));
  assert.ok(!fitsPlaces({ location: "Tunis", remote: false }, { countries: ["TN"], remote: "only" }));
  assert.ok(fitsPlaces({ location: "Tunis", remote: true }, { countries: ["TN"], remote: "only" }));
  assert.ok(fitsPlaces({ location: "Berlin", remote: false }, { countries: [], remote: "yes" }));
});

test("placesToLocations gives readable free-text locations", () => {
  assert.deepEqual(placesToLocations({ countries: ["TN", "FR"], cities: ["Sfax"], remote: "yes" }), ["Sfax", "France", "Remote"]);
  assert.deepEqual(placesToLocations({ countries: ["DE"], cities: [], remote: "no" }), ["Allemagne"]);
});

test("country aliases match whole words only", () => {
  assert.equal(countryOf("Milwaukee, WI, United States"), "US");
  assert.equal(countryOf("Busan, South Korea"), "KR");
  assert.equal(countryOf("Kyiv, Ukraine"), null);
  assert.equal(countryOf("Lac Léman, Genève"), "CH");
  assert.equal(countryOf("Les Berges du Lac, Tunis"), "TN");
  assert.equal(countryOf("London, UK"), "GB");
});

test("countryOf: a province or state code after the city decides, an ISO code after its own city does not", () => {
  assert.equal(countryOf("London, ON"), "CA");
  assert.equal(countryOf("Cambridge, MA"), "US");
  assert.equal(countryOf("Paris, TX"), "US");
  assert.equal(countryOf("Halifax, NS, Canada"), "CA");
  assert.equal(countryOf("Tunis, TN"), "TN");
  assert.equal(countryOf("Berlin, DE"), "DE");
  assert.equal(countryOf("Nowhereville, TN"), null);
});
