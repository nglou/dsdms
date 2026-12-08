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
  it('shows Dashboard, Prices and Customers to a SALES user', () => {
    expect(visibleMenu(user(['SALES'])).map((i) => i.label)).toEqual([
      'Dashboard',
      'Prices',
      'Customers',
      'Orders',
      'Inventory',
    ]);
  });

  it('hides Customers from INVENTORY', () => {
    expect(visibleMenu(user(['INVENTORY'])).map((i) => i.label)).toEqual([
      'Dashboard',
      'Prices',
      'Orders',
      'Inventory',
    ]);
  });

  it('shows everything to MANAGEMENT', () => {
    expect(visibleMenu(user(['MANAGEMENT'])).map((i) => i.label)).toEqual([
      'Dashboard',
      'Prices',
      'Customers',
      'Orders',
      'Inventory',
      'Users',
      'Audit log',
    ]);
  });

  it('defines Dashboard, Prices, Customers, Orders, Inventory, Users and Audit log', () => {
    expect(MENU.map((i) => i.path)).toEqual(['/', '/prices', '/customers', '/orders', '/inventory', '/users', '/audit']);
  });
});
