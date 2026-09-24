const http = require('http');

function test(path) {
  return new Promise((resolve) => {
    http.get('http://127.0.0.1:3000' + path, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(d); } catch (e) {}
        resolve({ path, status: res.statusCode, data: parsed, body: d.slice(0, 150) });
      });
    }).on('error', e => resolve({ path, error: e.message }));
  });
}

async function run() {
  // Test skills list first to get a slug
  const skillsRes = await test('/api/skills');
  const sampleSkill = (skillsRes.data && skillsRes.data.skills && skillsRes.data.skills[0]) || { slug: 'audit' };
  console.log('Sample skill slug:', sampleSkill.slug);

  const skillContent = await test(`/api/skills/${sampleSkill.slug}/content`);
  console.log('Skill content test:', skillContent.status, skillContent.body);

  // Test chats list to get a chat id
  const chatsRes = await test('/api/chats');
  const sampleChat = (chatsRes.data && chatsRes.data.chats && chatsRes.data.chats[0]) || { id: 'test' };
  console.log('Sample chat id:', sampleChat.id);

  const chatContent = await test(`/api/chats/${sampleChat.id}`);
  console.log('Chat content test:', chatContent.status, chatContent.body);

  // Test cron jobs list to get a job name
  const cronRes = await test('/api/cron');
  const sampleJob = (cronRes.data && cronRes.data.jobs && cronRes.data.jobs[0]) || { name: 'test' };
  console.log('Sample job name:', sampleJob.name);

  const cronLog = await test(`/api/cron/log/${encodeURIComponent(sampleJob.name)}`);
  console.log('Cron log test:', cronLog.status, cronLog.body);
}

run();
