const { execSync } = require('child_process');

try {
  console.log('Fetching Forum...');
  execSync('npx --yes @superdesign/cli@latest get-design --draft-id 810b21cc-3970-4e25-84e4-1d9786db3190 --json --output .superdesign/forum.json', { stdio: 'inherit' });
  
  console.log('Fetching Debate...');
  execSync('npx --yes @superdesign/cli@latest get-design --draft-id 84c8b24a-e74e-42e3-834d-a4745443b2f4 --json --output .superdesign/debate.json', { stdio: 'inherit' });
  
  console.log('Fetching Login...');
  execSync('npx --yes @superdesign/cli@latest get-design --draft-id 8ebbbfcb-1006-4f43-83b8-ec9e2125d090 --json --output .superdesign/login.json', { stdio: 'inherit' });
} catch (e) {
  console.error(e);
}
