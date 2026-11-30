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
  it('shows Home, Prices and Customers to a SALES user', () => {
    expect(visibleMenu(user(['SALES'])).map((i) => i.label)).toEqual([
      'Home',
      'Prices',
      'Customers',
      'Inventory',
    ]);
  });

  it('hides Customers from INVENTORY', () => {
    expect(visibleMenu(user(['INVENTORY'])).map((i) => i.label)).toEqual([
      'Home',
      'Prices',
      'Inventory',
    ]);
  });

  it('shows everything to MANAGEMENT', () => {
    expect(visibleMenu(user(['MANAGEMENT'])).map((i) => i.label)).toEqual([
      'Home',
      'Prices',
      'Customers',
      'Inventory',
      'Users',
    ]);
  });

  it('defines Home, Prices, Customers, Inventory and Users', () => {
    expect(MENU.map((i) => i.path)).toEqual(['/', '/prices', '/customers', '/inventory', '/users']);
  });
});
