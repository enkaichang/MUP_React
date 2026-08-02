const { execSync } = require('child_process');

const args = [
  '--yes',
  '@superdesign/cli@latest',
  'execute-flow-pages',
  '--draft-id',
  'db14dcec-61c1-4502-b9b9-0d891025a239',
  '--pages',
  JSON.stringify([
    {
      "title": "Debate Page",
      "prompt": "Create a high-contrast Debate page. It should feature an active debate topic, pro/con sections, and a way for users to vote or participate. Use ONLY the fonts, colors, spacing, and component styles defined in the design system. Do not introduce any fonts, colors, or visual styles not in the design system."
    },
    {
      "title": "Login Page",
      "prompt": "Create a modern, high-contrast Login page. It should feature a clean authentication form with email and password, and an alternative SSO login option. Use ONLY the fonts, colors, spacing, and component styles defined in the design system. Do not introduce any fonts, colors, or visual styles not in the design system."
    }
  ]),
  '--context-file', '.superdesign/design-system.md',
  '--context-file', 'web/src/app/page.tsx:12:150',
  '--context-file', 'web/src/components/layout/Navbar.tsx',
  '--context-file', 'web/src/components/layout/Footer.tsx',
  '--context-file', 'web/src/app/layout.tsx',
  '--context-file', 'web/src/app/globals.css'
];

console.log("Running superdesign execute-flow-pages...");
try {
  execSync(`npx ${args.map(a => `"${a.replace(/"/g, '\\"')}"`).join(' ')}`, { stdio: 'inherit' });
} catch (e) {
  console.error("Failed to execute flow pages.");
}
