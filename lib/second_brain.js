const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { pathToFileURL } = require('url');

const blocked = new Set(['node_modules', 'dist', 'build', 'archives', 'archive', 'tmp', 'audits', 'data', 'assets', 'scripts', 'tests', 'examples']);

function createSecondBrain({ aiOsDir, eaDir, outputDir }) {
  const appDir = path.join(aiOsDir, 'apps', '3d-brain');
  const manifestFile = path.join(outputDir, 'manifest.json');
  const lockFile = outputDir + '.rebuild.lock';
  let rebuilding = null;

  function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
  }

  async function acquireLock(timeoutMs = 30000) {
    const start = Date.now();
    fs.mkdirSync(path.dirname(lockFile), { recursive: true });
    while (true) {
      try {
        const fd = fs.openSync(lockFile, 'wx');
        try {
          fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), 'utf8');
        } finally {
          fs.closeSync(fd);
        }
        return () => { try { fs.unlinkSync(lockFile); } catch {} };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
        try {
          const info = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
          const age = Date.now() - (Number(info.at) || 0);
          if (age > 300000 || (info.pid && !isPidAlive(Number(info.pid)))) {
            fs.unlinkSync(lockFile);
            continue;
          }
        } catch {
          try {
            const st = fs.statSync(lockFile);
            if (Date.now() - st.mtimeMs > 300000) {
              fs.unlinkSync(lockFile);
              continue;
            }
          } catch {}
        }
        if (Date.now() - start >= timeoutMs) {
          throw new Error('Second Brain rebuild is already in progress in another process.');
        }
        await new Promise(r => setTimeout(r, 100));
      }
    }
  }

  function configuration() {
    const config = JSON.parse(fs.readFileSync(path.join(appDir, 'brain.config.json'), 'utf8'));
    config.root = path.resolve(appDir, config.root || '../..');
    const projectDir = path.join(eaDir, 'projects');
    const projects = fs.existsSync(projectDir) ? fs.readdirSync(projectDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !entry.isSymbolicLink())
      .map(entry => path.join(projectDir, entry.name, 'README.md'))
      .filter(file => fs.existsSync(file)) : [];
    config.sources = config.sources.filter(source => source.id !== 'executive-assistant');
    config.sources.push({
      id: 'executive-assistant', label: 'BENGASSEM-EA', short: 'Executive Assistant',
      color: '#A78BFA', type: 'markdown', staleDays: 90,
      blurb: 'Dated local context, decisions, project summaries, and AI Build Lab brand notes.',
      paths: [path.join(eaDir, 'context'), path.join(eaDir, 'decisions', 'log.md'),
        path.join(eaDir, 'skill-observations'), ...projects,
        path.join(eaDir, 'brand-identity', 'AI-Build-Lab', 'README.md')]
    });
    return config;
  }

  function snapshot(config) {
    const files = {};
    const warnings = [];
    function walk(file, source, base) {
      try {
        const stat = fs.lstatSync(file);
        if (stat.isSymbolicLink()) return;
        if (stat.isDirectory()) {
          for (const entry of fs.readdirSync(file).sort()) {
            if (entry.startsWith('.') || blocked.has(entry)) continue;
            const child = path.join(file, entry);
            const relative = path.relative(base, child).split(path.sep).join('/');
            if ((source.exclude || []).some(exclude => relative === exclude || relative.startsWith(exclude.replace(/\/$/, '') + '/'))) continue;
            walk(child, source, base);
          }
        } else if (stat.isFile() && /\.(md|txt)$/i.test(file) && stat.size <= 1024 * 1024) {
          files[`${source.id}:${path.resolve(file)}`] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
        }
      } catch (error) {
        warnings.push(`${file}: ${error.code || error.message}`);
      }
    }
    for (const source of config.sources) {
      for (const input of source.paths) {
        const file = input === '~' ? require('os').homedir() : /^~[/\\]/.test(input)
          ? path.resolve(require('os').homedir(), input.slice(2)) : path.resolve(config.root, input);
        walk(file, source, file);
      }
    }
    return { files, warnings, configHash: createHash('sha256').update(JSON.stringify(config)).digest('hex') };
  }

  function changes() {
    const current = snapshot(configuration());
    let previous = { files: {} };
    try { previous = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch {}
    const added = Object.keys(current.files).filter(file => !(file in previous.files));
    const modified = Object.keys(current.files).filter(file => file in previous.files && current.files[file] !== previous.files[file]);
    const removed = Object.keys(previous.files).filter(file => !(file in current.files));
    return { added, modified, removed, warnings: current.warnings,
      needsSync: current.configHash !== previous.configHash || !!(added.length + modified.length + removed.length),
      lastSyncedAt: previous.syncedAt || null };
  }

  async function rebuild() {
    if (rebuilding) return rebuilding;
    rebuilding = (async () => {
      const releaseLock = await acquireLock();
      try {
      const config = configuration();
      const before = snapshot(config);
      const uniqueTag = `${process.pid}.${Date.now()}`;
      const stage = `${outputDir}.staging.${uniqueTag}`;
      const backup = `${outputDir}.previous.${uniqueTag}`;
      fs.mkdirSync(stage, { recursive: true });
      const configFile = path.join(stage, 'brain.config.json');
      fs.writeFileSync(configFile, JSON.stringify(config));
      try {
        const { buildGraph } = await import(pathToFileURL(path.join(appDir, 'build.mjs')).href);
        const { graph, records } = await buildGraph(configFile);
        const histories = graph.inventory.navigation.filter(node =>
          node.source === 'executive-assistant' && path.basename(records.get(node.id).file) === 'log.md');
        for (const node of histories) {
          node.kind = 'history';
          node.flags = ['orphan'];
          graph.nodes.push(node);
          const inventory = graph.inventory.bySource[node.source];
          inventory.count++;
          inventory.words += node.words;
          inventory.kinds.history = (inventory.kinds.history || 0) + 1;
          inventory.flagged++;
          graph.inventory.flags.orphan.push(node.id);
        }
        graph.inventory.navigation = graph.inventory.navigation.filter(node => !histories.includes(node));
        graph.inventory.totals.nodes = graph.nodes.length;
        graph.inventory.totals.words = graph.nodes.reduce((total, node) => total + node.words, 0);
        if (!graph.nodes.length) throw new Error('No readable brain notes found; previous snapshot retained.');
        const notes = {};
        for (const node of graph.nodes) {
          const record = records.get(node.id);
          const source = config.sources.find(item => item.id === node.source);
          const sourceRoot = source.paths.map(input => path.resolve(config.root, input))
            .find(root => record.file === root || record.file.startsWith(root + path.sep));
          const relative = sourceRoot && fs.statSync(sourceRoot).isDirectory()
            ? path.relative(sourceRoot, record.file) : path.basename(record.file);
          const displayPath = `${source.label}/${relative.split(path.sep).join('/')}`;
          notes[node.id] = { id: node.id, markdown: record.body, path: displayPath };
          node.path = displayPath;
          node.relativePath = displayPath;
          node.inRepo = true;
        }
        fs.mkdirSync(path.join(stage, 'data'), { recursive: true });
        fs.mkdirSync(path.join(stage, 'dist'), { recursive: true });
        for (const file of ['style.css', 'THIRD-PARTY-NOTICES.txt', 'dist/app.js']) {
          fs.copyFileSync(path.join(appDir, file), path.join(stage, file));
        }
        let html = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
        html = html.replace('<script type="module" src="/dist/app.js"></script>', '<script src="/static-bridge.js"></script>\n  <script type="module" src="/dist/app.js"></script>');
        fs.writeFileSync(path.join(stage, 'index.html'), html);
        fs.copyFileSync(path.join(aiOsDir, 'apps', '3d-brain-site', 'static-bridge.js'), path.join(stage, 'static-bridge.js'));
        fs.appendFileSync(path.join(stage, 'style.css'), '\nbody.static-snapshot #d-reveal, body.static-snapshot #btn-rebuild { display: none !important; }\n');
        fs.writeFileSync(path.join(stage, 'data', 'graph.json'), JSON.stringify(graph));
        fs.writeFileSync(path.join(stage, 'data', 'notes.json'), JSON.stringify(notes));
        fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify({ ...before, syncedAt: graph.generatedAt }));
        fs.rmSync(backup, { recursive: true, force: true });
        if (fs.existsSync(outputDir)) fs.renameSync(outputDir, backup);
        try { fs.renameSync(stage, outputDir); } catch (error) {
          if (fs.existsSync(backup)) fs.renameSync(backup, outputDir);
          throw error;
        }
        fs.rmSync(backup, { recursive: true, force: true });
        return { ok: true, notesCount: graph.nodes.length, connectionsCount: graph.links.length,
          sourcesCount: graph.sources.length, warnings: [...before.warnings, ...graph.warnings] };
      } finally {
        fs.rmSync(stage, { recursive: true, force: true });
      }
      } finally {
        releaseLock();
      }
    })();
    try { return await rebuilding; } finally { rebuilding = null; }
  }

  return { changes, rebuild };
}

module.exports = { createSecondBrain };
