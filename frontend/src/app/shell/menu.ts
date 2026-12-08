import { Me, Role } from '../core/models';

export interface MenuItem {
  label: string;
  path: string;
  icon: string;
  roles: Role[];
}

const ALL_ROLES: Role[] = ['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'];

/** Later milestones append entries here. */
export const MENU: MenuItem[] = [
  { label: 'Dashboard', path: '/', icon: 'dashboard', roles: ALL_ROLES },
  { label: 'Prices', path: '/prices', icon: 'sell', roles: ALL_ROLES },
  {
    label: 'Customers',
    path: '/customers',
    icon: 'business',
    roles: ['SALES', 'DELIVERY', 'PAYMENTS', 'MANAGEMENT'],
  },
  { label: 'Orders', path: '/orders', icon: 'receipt_long', roles: ALL_ROLES },
  { label: 'Inventory', path: '/inventory', icon: 'local_gas_station', roles: ALL_ROLES },
  { label: 'Users', path: '/users', icon: 'group', roles: ['MANAGEMENT'] },
  { label: 'Audit log', path: '/audit', icon: 'history', roles: ['MANAGEMENT'] },
];

/** MANAGEMENT counts as every role, as in AuthService.hasRole. */
export function visibleMenu(me: Me): MenuItem[] {
  const isManagement = me.roles.includes('MANAGEMENT');
  return MENU.filter((item) => isManagement || item.roles.some((r) => me.roles.includes(r)));
}
