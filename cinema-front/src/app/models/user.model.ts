import { Role } from './auth.model';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface UserCreateRequest {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface UserUpdateRequest {
  name: string;
  email: string;
  role?: Role;
  newPassword?: string;
}
