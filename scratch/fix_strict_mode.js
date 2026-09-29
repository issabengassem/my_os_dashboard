const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'testsprite_tests');

// All tests that need strict mode fix: scope navbtn to aside
const fixes = [
  { file: 'TC003_Start_a_new_operator_chat_and_receive_a_reply.py', views: ['chats'] },
  { file: 'TC008_Continue_an_existing_operator_chat_session.py', views: ['chats'] },
  { file: 'TC020_Switch_model_and_reasoning_effort_in_chat.py', views: ['chats'] },
  { file: 'TC026_View_activity_and_navigate_back_to_the_dashboard_home.py', views: ['activity', 'home'] },
];

for (const { file, views } of fixes) {
  const fp = path.join(dir, file);
  let content = fs.readFileSync(fp, 'utf8');
  for (const view of views) {
    // Replace bare navbtn selector with aside-scoped one to avoid strict mode violation
    const bare = `button.navbtn[data-view='${view}']`;
    const scoped = `aside button.navbtn[data-view='${view}']`;
    content = content.split(bare).join(scoped);
  }
  fs.writeFileSync(fp, content, 'utf8');
  console.log('Fixed: ' + file);
}
console.log('All strict-mode fixes applied.');
