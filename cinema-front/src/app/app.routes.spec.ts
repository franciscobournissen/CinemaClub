import { routes } from './app.routes';
import { authGuard } from './guards/auth.guards';

describe('routes', () => {
  it('exposes a public /creditos page under the client layout', () => {
    const layout = routes.find(r => r.path === '' && r.children)!;
    const route = layout.children!.find(r => r.path === 'creditos')!;
    expect(route).toBeDefined();
    expect(route.canActivate).toBeUndefined();
    expect(route.loadComponent).toBeTypeOf('function');
  });

  it('exposes a public /peliculas/:id page under the client layout', () => {
    const layout = routes.find(r => r.path === '' && r.children)!;
    const route = layout.children!.find(r => r.path === 'peliculas/:id')!;
    expect(route).toBeDefined();
    expect(route.canActivate).toBeUndefined();
    expect(route.canMatch).toBeUndefined();
    expect(route.loadComponent).toBeTypeOf('function');
  });

  it('exposes /cuenta under the client layout guarded by authGuard', () => {
    const layout = routes.find(r => r.path === '' && r.children)!;
    const route = layout.children!.find(r => r.path === 'cuenta')!;
    expect(route).toBeDefined();
    expect(route.canActivate).toEqual([authGuard]);
    expect(route.loadComponent).toBeTypeOf('function');
  });
});
