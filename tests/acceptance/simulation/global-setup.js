import { execSync } from 'node:child_process';

export default function globalSetup() {
  execSync('npm run build', { cwd: new URL('../../../', import.meta.url), stdio: 'inherit' });
}
