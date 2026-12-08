import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { roleGuard } from './core/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in',
    loadComponent: () => import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'change-password',
    title: 'Change password',
    loadComponent: () =>
      import('./features/change-password/change-password.page').then((m) => m.ChangePasswordPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'prices',
        title: 'Base price',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'])],
        loadComponent: () => import('./features/prices/prices.page').then((m) => m.PricesPage),
      },
      {
        path: 'inventory',
        title: 'Inventory',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/inventory/inventory.page').then((m) => m.InventoryPage),
      },
      {
        path: 'customers',
        title: 'Customers',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/customers/customers.page').then((m) => m.CustomersPage),
      },
      {
        path: 'customers/:id',
        title: 'Customer',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/customers/customer-detail.page').then((m) => m.CustomerDetailPage),
      },
      {
        path: 'orders',
        title: 'Orders',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'])],
        loadComponent: () => import('./features/orders/orders.page').then((m) => m.OrdersPage),
      },
      {
        path: 'orders/new',
        title: 'New order',
        canActivate: [roleGuard(['SALES', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/orders/order-form.page').then((m) => m.OrderFormPage),
      },
      {
        path: 'orders/:id',
        title: 'Order',
        canActivate: [roleGuard(['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/orders/order-detail.page').then((m) => m.OrderDetailPage),
      },
      {
        path: 'orders/:id/edit',
        title: 'Edit order',
        canActivate: [roleGuard(['SALES', 'MANAGEMENT'])],
        loadComponent: () =>
          import('./features/orders/order-form.page').then((m) => m.OrderFormPage),
      },
      {
        path: 'audit',
        title: 'Audit log',
        canActivate: [roleGuard(['MANAGEMENT'])],
        loadComponent: () => import('./features/audit/audit.page').then((m) => m.AuditPage),
      },
      {
        path: 'users',
        title: 'Users',
        canActivate: [roleGuard(['MANAGEMENT'])],
        loadComponent: () => import('./features/users/users.page').then((m) => m.UsersPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
