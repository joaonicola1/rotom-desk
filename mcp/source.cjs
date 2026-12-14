'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { ClassicLevel } = require('classic-level');
const protocol = require('../extension/src/global-market-protocol');

const LIST = 'feira-lab:global:v1';
const HISTORY = 'feira-lab:history:v1';
const support = path.join(os.homedir(), 'Library', 'Application Support');

// Hubzy assigns an unpacked extension its Chromium ID based on the install path.
function extensionId(folder) {
  return createHash('sha256').update(folder).digest('hex').slice(0, 32)
    .replace(/./g, digit => String.fromCharCode(97 + parseInt(digit, 16)));
}

class SourceError extends Error {}

async function locate(root = support, partition = process.env.ROTOM_PARTITION) {
  const folder = path.join(root, 'Rotom Desk', 'Hubzy');
  const partitions = path.join(root, 'Hubzy', 'Partitions');
  const id = extensionId(folder);
  const sources = [];
  for (const name of await fs.readdir(partitions)) {
    if (!/^acc_[a-z0-9_-]+$/i.test(name) || (partition && name !== partition)) continue;
    const dir = path.join(partitions, name, 'Local Extension Settings', id);
    try {
      const resolved = await fs.realpath(dir);
      if (resolved === path.join(await fs.realpath(partitions), name, 'Local Extension Settings', id)
          && (await fs.stat(resolved)).isDirectory()) sources.push(resolved);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  if (sources.length > 1) throw new SourceError('Mais de uma conta com Rotom. Defina ROTOM_PARTITION no servidor MCP.');
  if (!sources.length) throw new SourceError('Cache da Rotom Desk ausente. Confira a instalação no Hubzy e a partição configurada.');
  return sources[0];
}

// Never pass the live profile to LevelDB, even for reads. Opening a DB takes
// LOCK and replays journals. Check both sides of the copy for concurrent writes.
async function manifest(dir) {
  const names = (await fs.readdir(dir))
    .filter(name => /^(CURRENT|MANIFEST-\d+|\d+\.(?:ldb|sst|log))$/.test(name)).sort();
  let total = 0;
  const files = [];
  for (const name of names) {
    const stat = await fs.lstat(path.join(dir, name));
    total += stat.size;
    if (!stat.isFile() || total > 256 * 1024 * 1024) throw new SourceError('Arquivos de cache incompatíveis.');
    files.push([name, stat.size, stat.mtimeMs, stat.ino]);
  }
  if (!names.includes('CURRENT')) throw new SourceError('Cache ainda não inicializado.');
  return files;
}

async function records(db, index, prefix, normalize) {
  if (!index) return [];
  if (!Array.isArray(index.ids) || index.ids.length > 150000) throw new SourceError('Índice incompatível.');
  const ids = new Set(index.ids.map(String));
  const result = [];
  for await (const [key, value] of db.iterator({ gte: prefix, lt: prefix + '\uffff' })) {
    if (ids.has(key.slice(prefix.length)) && value && typeof value === 'object') result.push(normalize(value));
  }
  return result;
}

// Only this path reads the account book. Never forward stored objects, names
// of other trainers, order tokens, private identifiers or raw game messages.
async function account(db, trainer, request) {
  const A = require('../hubzy/account-core');
  const now = Date.now();
  const [key, ...rest] = A.keys(trainer, now);
  const book = await db.get(key);
  if (book?.share !== true) {
    throw new SourceError('Resumo indisponível. Confira o compartilhamento em Guia → Minha conta.');
  }
  if (request) {
    if (book.strategy !== true) throw new SourceError('Relatório privado. Confira a opção de estratégia em Minha conta.');
    const R = require('../hubzy/strategy-core');
    const range = R.period(now, request.de, request.ate);
    if (!range) throw new SourceError('Intervalo inválido. Use minutos completos nos últimos sete dias, em ms Unix.');
    const keys = R.keys(trainer,now,range);
    const values = await db.getMany(keys);
    const view = R.report(Object.fromEntries(keys.map((k,i)=>[k,values[i]])),trainer,now,range);
    if (request.orcamento) {
      const {find,matrix} = require('./combat.cjs');
      const {offers,sales} = await marketData(db);
      view.investment = R.invest(view,{offers,sales,find,matrix,moves:require('./moves.json')},
        {mode:request.modo,currency:request.moeda,limit:request.orcamento});
    }
    return view;
  }
  const values = await db.getMany(rest);
  const data = Object.fromEntries(rest.map((k, i) => [k, values[i]]));
  data[key] = book;
  return A.report(data, trainer, now);
}

async function marketData(db) {
  const [list, history, collecting, collectingSales] = await db.getMany([
    LIST + ':index', HISTORY + ':index', 'feiraLab:global-enabled', 'feiraLab:history-enabled'
  ]);
  if (!list && !history) throw new SourceError('Nenhum índice da Feira encontrado. Confira a coleta no Hubzy.');
  const offers = await records(db, list, LIST + ':listing:', protocol.normalizeStoredItemRecord);
  const sales = await records(db, history, HISTORY + ':sale:', protocol.normalizeSale);
  return {
    offers, sales, gemReads: list?.gemReads ?? {}, readAt: Date.now(), collectedAt: list?.lastSuccessAt, historyAt: history?.lastSuccessAt,
    enabled: collecting === true, historyEnabled: collectingSales === true,
    missing: (list?.ids.length || 0) - offers.length + (history?.ids.length || 0) - sales.length,
    gaps: history?.gaps || 0
  };
}

async function extract(temp, trainer, request) {
  const db = new ClassicLevel(temp, { createIfMissing: false, valueEncoding: 'json' });
  try {
    await db.open();
    return trainer ? await account(db, trainer, request) : await marketData(db);
  } finally {
    await db.close();
  }
}

async function snapshot(dir, trainer, request) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'rotom-mcp-'));
    try {
      const before = await manifest(dir);
      for (const [name] of before) {
        await fs.copyFile(path.join(dir, name), path.join(temp, name), fs.constants.COPYFILE_EXCL);
      }
      if (JSON.stringify(before) !== JSON.stringify(await manifest(dir))) continue;
      return await extract(temp, trainer, request);
    } catch (e) {
      if (e instanceof SourceError) throw e;
      if (attempt === 3) throw new SourceError('Não foi possível ler uma cópia íntegra do cache da Rotom.');
    } finally {
      await fs.rm(temp, { recursive: true, force: true });
    }
  }
  throw new SourceError('O cache mudou durante as três tentativas de leitura. Consulte novamente.');
}

// Only the server's local launch configuration selects an account. A tool
// argument is an optional assertion, never permission to switch trainers.
function reader(resolve = locate, bound = process.env.ROTOM_TRAINER) {
  const pending = new Map();
  return async (expected, request) => {
    const personal = expected !== undefined || request !== undefined;
    if (personal && (!bound || bound.trim() !== bound || bound.length>64 || (expected && expected!==bound))) {
      throw new SourceError('Conta indisponível neste servidor local. Confira o vínculo ROTOM_TRAINER no cliente.');
    }
    const trainer = personal ? bound : undefined;
    const key = JSON.stringify([trainer,request]);
    if (!pending.has(key)) {
      pending.set(key, resolve().then(dir => snapshot(dir,trainer,request)).finally(() => pending.delete(key)));
    }
    return pending.get(key);
  };
}

module.exports = { extensionId, SourceError, locate, snapshot, reader };
