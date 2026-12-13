'use strict';

const G = require('../extension/src/guide/engine');
const { dex, matrix } = require('../extension/data/dex.json');
const moves = require('./moves.json');

const catalog = new Map(dex.map(p => [G.normalize(p.name), p]));
const find = name => catalog.get(G.normalize(name));
const { calculate, stats, validIVs } = require('../hubzy/combat');
const estimate = p => calculate(p, find, moves);
module.exports = { estimate, find, matrix, stats, validIVs };
