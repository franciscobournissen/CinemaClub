import { routes } from './app.routes';

describe('routes', () => {
  it('exposes a public /creditos page under the client layout', () => {
    const layout = routes.find(r => r.path === '' && r.children)!;
    const route = layout.children!.find(r => r.path === 'creditos')!;
    expect(route).toBeDefined();
    expect(route.canActivate).toBeUndefined();
    expect(route.loadComponent).toBeTypeOf('function');
  });
});
