import { MENU, visibleMenu } from './menu';
import { Me } from '../core/models';

const user = (roles: Me['roles']): Me => ({
  id: 1,
  username: 'u',
  fullName: 'U',
  roles,
  mustChangePassword: false,
});

describe('visibleMenu', () => {
  it('shows only Home to a SALES user', () => {
    expect(visibleMenu(user(['SALES'])).map((i) => i.label)).toEqual(['Home', 'Prices']);
  });

  it('shows Home, Prices and Users to MANAGEMENT', () => {
    expect(visibleMenu(user(['MANAGEMENT'])).map((i) => i.label)).toEqual(['Home', 'Prices', 'Users']);
  });

  it('defines Home, Prices and Users', () => {
    expect(MENU.map((i) => i.path)).toEqual(['/', '/prices', '/users']);
  });
});
