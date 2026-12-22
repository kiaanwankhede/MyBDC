// Makes js/dbx-maps.js: outlines of countries, US states and Japanese prefectures for the map charts of SAP Databricks.
// Source: Natural Earth (https://www.naturalearthdata.com, public domain), files geojson/ne_50m_admin_0_countries.geojson (saved as c50.json)
// and geojson/ne_10m_admin_1_states_provinces.geojson (saved as s10.json) of https://github.com/nvkelso/natural-earth-vector.
// Run: npm i topojson-server@3 topojson-simplify@3 topojson-client@3 && node build.mjs <folder with the two files> <output file>
import fs from 'node:fs';
import { topology } from 'topojson-server';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile, filter, filterWeight } from 'topojson-simplify';

const [,, dir, out] = process.argv; const read = f => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
const f1 = (geometry, p) => ({ type: 'Feature', properties: p, geometry }); const ok = v => v && v !== '-99' ? v : ''; const list = t => feature(t, t.objects.g).features.filter(f => f.geometry && f.geometry.type);
// keep = share of the points that stays, small = islands below this size are left out, dots = places that would vanish get a small circle
const pack = (features, q, keep, small, dots = []) => {
  let t = presimplify(topology({ g: { type: 'FeatureCollection', features } })); t = filter(simplify(t, quantile(t, keep)), filterWeight(t, small)); const L = list(t);
  dots.forEach(d => { if (L.some(f => f.properties[1] === d.p[1])) return; const r = 0.3; L.push(f1({ type: 'Polygon', coordinates: [Array.from({ length: 9 }, (_, i) => [d.x + r * Math.cos(i * Math.PI / 4), d.y + r * Math.sin(i * Math.PI / 4)])] }, d.p)); });
  L.sort((a, b) => a.properties[1].localeCompare(b.properties[1])); t = topology({ g: { type: 'FeatureCollection', features: L } }, q);
  return { s: t.transform.scale.map(x => +x.toPrecision(8)), t: t.transform.translate.map(x => +x.toPrecision(8)), a: t.arcs.map(a => a.flat()), g: t.objects.g.geometries.map(g => ({ p: g.properties, a: g.type === 'Polygon' ? [g.arcs] : g.arcs })) };
};
const C = read('c50.json').features.filter(f => !['Antarctica', 'Indian Ocean Ter.', 'Ashmore and Cartier Is.', 'Siachen Glacier'].includes(f.properties.NAME)); const cp = p => [p.ABBREV || p.NAME, p.NAME, p.NAME_LONG, ok(p.ISO_A2_EH) || ok(p.ISO_A2), ok(p.ISO_A3_EH) || ok(p.ISO_A3), ok(p.ISO_N3_EH) || ok(p.ISO_N3), p.FORMAL_EN || ''];
const S = read('s10.json').features; const adm = (cc, f) => S.filter(x => x.properties.iso_a2 === cc).map(x => f1(x.geometry, f(x.properties)));
const US = adm('US', p => [p.postal, p.name, p.name, p.postal, p.iso_3166_2, (p.fips || '').replace('US', ''), '']); const JP = adm('JP', p => [(p.name_ja || '').replace(/[県府都]$/, ''), p.name, `${p.name} ${p.type_en || 'Prefecture'}`, (p.iso_3166_2 || '').slice(3), p.iso_3166_2, (p.iso_3166_2 || '').slice(3), p.name_ja]);
const D = { countries: pack(C.map(f => f1(f.geometry, cp(f.properties))), 5000, 0.3, 3e-9, C.map(f => ({ p: cp(f.properties), x: f.properties.LABEL_X, y: f.properties.LABEL_Y }))), usa: pack(US, 4000, 0.16, 4e-8), japan: pack(JP, 3000, 0.4, 2e-8) };
fs.writeFileSync(out, `/* Map outlines for the map charts of SAP Databricks, made by tools/maps/build.mjs from Natural Earth (https://www.naturalearthdata.com, public domain).\n   Neighbours share their border lines: s and t = scale and offset of the points, a = lines as differences,\n   g = places { p: [abbreviated name, short name, full name, code 2, code 3, number, official name], a: polygons made of lines }. */\nwindow.DXMAPS = ${JSON.stringify(D)};\n`);
for (const k in D) console.log(k, D[k].g.length, 'places', D[k].a.reduce((n, a) => n + a.length / 2, 0), 'points');
