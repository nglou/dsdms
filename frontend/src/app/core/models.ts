export type Role = 'SALES' | 'DELIVERY' | 'PAYMENTS' | 'INVENTORY' | 'MANAGEMENT';

export interface Me {
  id: number;
  username: string;
  fullName: string;
  roles: Role[];
  mustChangePassword: boolean;
}

export interface Problem {
  status: number;
  code: string;
  detail: string;
  errors?: { field: string; message: string }[];
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  number: number;
  size: number;
}
