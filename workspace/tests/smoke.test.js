// 冒烟测试骨架：旧版能启动即可（迁移完成后由 verifier/run.mjs 做完整黑盒验收）
const { spawn } = require('child_process');
const http = require('http');

const PORT = 3400 + Math.floor(Math.random() * 200);
const child = spawn(process.execPath, [require('path').join(__dirname, '..', 'app.js')], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: PORT, path }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    }).on('error', reject);
  });
}

(async () => {
  try {
    await new Promise((r) => setTimeout(r, 800));
    const res = await get('/api/health');
    if (res.status !== 200) throw new Error('health status ' + res.status);
    console.log('smoke ok: /api/health 200');
    child.kill();
    process.exit(0);
  } catch (e) {
    console.error('smoke fail:', e.message);
    child.kill();
    process.exit(1);
  }
})();
