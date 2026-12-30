import { seed, serve, stop } from './helpers/fakeDb';
import { makeSchool } from './helpers/school';
import { resolveDomainToOrgId } from '../src/middleware/publicAuth';

beforeAll(() => serve({}));
afterAll(stop);

const map = (code: string, domain: string, status = 'active') => {
  const { organizationId } = makeSchool(code).scope;
  seed('DomainMapping', { domain, domainType: 'custom', organizationId, status });
  return String(organizationId);
};

test('a school is found with or without www, however its domain was saved', async () => {
  const withWww = map('WA', 'www.alpha.edu');
  const without = map('WB', 'beta.edu');
  expect(await resolveDomainToOrgId('alpha.edu')).toBe(withWww);
  expect(await resolveDomainToOrgId('WWW.alpha.edu')).toBe(withWww);
  expect(await resolveDomainToOrgId('beta.edu')).toBe(without);
  expect(await resolveDomainToOrgId('www.beta.edu')).toBe(without);
});

test('unknown and unverified domains find no school', async () => {
  map('WC', 'www.gamma.edu', 'pending_verification');
  expect(await resolveDomainToOrgId('gamma.edu')).toBeNull();
  expect(await resolveDomainToOrgId('nobody.edu')).toBeNull();
  expect(await resolveDomainToOrgId('')).toBeNull();
});
