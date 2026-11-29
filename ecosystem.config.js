module.exports = {
  apps: [{
    name: 'agentic-os',
    script: 'server.js',
    windowsHide: true,
    watch: ['server.js', 'lib', '.env'],
    watch_delay: 1000,
    ignore_watch: [
      'node_modules',
      'data',
      'public',
      'scratch',
      'artifacts',
      'brainstorms',
      '*.log',
      '*.log.*',
      '*.pid',
      '.git',
    ],
  }],
};
